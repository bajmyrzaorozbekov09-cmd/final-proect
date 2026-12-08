// Сервер двухфакторного входа администратора NEXUS BATTLE.
// 1. POST /send-code   — проверяет Firebase ID-токен администратора и шлёт 6-значный код в Telegram.
// 2. POST /verify-code — проверяет код и записывает в Firestore подтверждённую сессию
//    (adminSessions/{uid}) от имени администратора, приложив секрет ADMIN_2FA_SESSION_SECRET.
//    Правила Firestore принимают запись только с верным секретом и пускают в админку
//    только при наличии сессии, привязанной к текущему входу (auth_time).
import { createHash, createPublicKey, randomInt, timingSafeEqual, verify } from 'node:crypto'
import { Buffer } from 'node:buffer'
import { createServer } from 'node:http'
import process from 'node:process'

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'final-d5125'
const ADMIN_UID = process.env.ADMIN_UID || 'vUgjvlCwrmaiZyeJXGhdM8JNXdk2'
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN
const CHAT_ID = process.env.CHAT_ID
const SESSION_SECRET = process.env.ADMIN_2FA_SESSION_SECRET
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS
  || 'https://final-d5125.web.app,https://final-d5125.firebaseapp.com,http://localhost:5173')
  .split(',').map((origin) => origin.trim()).filter(Boolean)

const CODE_TTL_MS = 5 * 60 * 1000
const RESEND_INTERVAL_MS = 60 * 1000
const MAX_ATTEMPTS = 5
const SESSION_HOURS = 12

for (const [name, value] of Object.entries({ TELEGRAM_BOT_TOKEN, CHAT_ID, ADMIN_2FA_SESSION_SECRET: SESSION_SECRET })) {
  if (!value) {
    console.error(`Missing environment variable ${name}`)
    process.exit(1)
  }
}

// Текущий код хранится только в памяти: { hash, authTime, expiresAt, attempts, sentAt }
let pendingCode = null

// ---------- Проверка Firebase ID-токена ----------
const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
let certCache = { certs: {}, expiresAt: 0 }

async function getCerts() {
  if (Date.now() < certCache.expiresAt) return certCache.certs
  const response = await fetch(CERTS_URL)
  if (!response.ok) throw new Error(`Cannot load Google certs: ${response.status}`)
  const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get('cache-control') || '')?.[1] || 3600)
  certCache = { certs: await response.json(), expiresAt: Date.now() + maxAge * 1000 }
  return certCache.certs
}

const decodePart = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))

async function verifyIdToken(token) {
  const parts = token.split('.')
  if (parts.length !== 3) throw new HttpError(401, 'Invalid token')
  const [headerPart, payloadPart, signaturePart] = parts
  const header = decodePart(headerPart)
  const payload = decodePart(payloadPart)
  if (header.alg !== 'RS256') throw new HttpError(401, 'Invalid token')

  const certs = await getCerts()
  const cert = certs[header.kid]
  if (!cert) throw new HttpError(401, 'Invalid token')
  const valid = verify(
    'RSA-SHA256',
    Buffer.from(`${headerPart}.${payloadPart}`),
    createPublicKey(cert),
    Buffer.from(signaturePart, 'base64url'),
  )
  const now = Math.floor(Date.now() / 1000)
  if (
    !valid
    || payload.aud !== PROJECT_ID
    || payload.iss !== `https://securetoken.google.com/${PROJECT_ID}`
    || typeof payload.sub !== 'string' || !payload.sub
    || payload.exp <= now
    || payload.iat > now + 60
    || !Number.isInteger(payload.auth_time)
  ) {
    throw new HttpError(401, 'Invalid token')
  }
  return payload
}

// ---------- Вспомогательное ----------
class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const hashCode = (code) => createHash('sha256').update(`${SESSION_SECRET}:${code}`).digest()

async function sendTelegram(text) {
  const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: CHAT_ID, text, parse_mode: 'HTML' }),
  })
  if (!response.ok) {
    console.error('Telegram error', response.status, await response.text())
    throw new HttpError(502, 'Could not send Telegram message')
  }
}

async function writeAdminSession(idToken, authTime) {
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600 * 1000).toISOString()
  // Отдельный документ на каждый вход (UID + auth_time), чтобы входы не сбрасывали друг друга.
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/adminSessions/${ADMIN_UID}_${authTime}`
  const response = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({
      fields: {
        authTime: { integerValue: String(authTime) },
        expiresAt: { timestampValue: expiresAt },
        proof: { stringValue: SESSION_SECRET },
      },
    }),
  })
  if (!response.ok) {
    console.error('Firestore error', response.status, await response.text())
    throw new HttpError(502, 'Could not save admin session')
  }
  return expiresAt
}

async function readJson(request) {
  let body = ''
  for await (const chunk of request) {
    body += chunk
    if (body.length > 10_000) throw new HttpError(413, 'Body too large')
  }
  try {
    return body ? JSON.parse(body) : {}
  } catch {
    throw new HttpError(400, 'Invalid JSON')
  }
}

async function requireAdmin(request) {
  const match = /^Bearer (.+)$/.exec(request.headers.authorization || '')
  if (!match) throw new HttpError(401, 'Missing token')
  const payload = await verifyIdToken(match[1])
  if (payload.sub !== ADMIN_UID) throw new HttpError(403, 'Not an administrator')
  return { payload, idToken: match[1] }
}

// ---------- Обработчики ----------
async function handleSendCode(request) {
  const { payload } = await requireAdmin(request)
  const now = Date.now()
  if (pendingCode && now - pendingCode.sentAt < RESEND_INTERVAL_MS) {
    const wait = Math.ceil((RESEND_INTERVAL_MS - (now - pendingCode.sentAt)) / 1000)
    throw new HttpError(429, `Подождите ${wait} сек. перед повторной отправкой кода.`)
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  pendingCode = { hash: hashCode(code), authTime: payload.auth_time, expiresAt: now + CODE_TTL_MS, attempts: 0, sentAt: now }
  await sendTelegram(
    `🔐 <b>NEXUS BATTLE</b>\nКод входа в админ-панель: <code>${code}</code>\n`
    + `Действует 5 минут. Если это были не вы — смените пароль администратора.`,
  )
  return { ok: true, expiresInSeconds: CODE_TTL_MS / 1000 }
}

async function handleVerifyCode(request) {
  const { payload, idToken } = await requireAdmin(request)
  const { code } = await readJson(request)
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new HttpError(400, 'Введите 6 цифр.')
  if (!pendingCode || pendingCode.authTime !== payload.auth_time) {
    throw new HttpError(400, 'Код не запрошен. Отправьте код ещё раз.')
  }
  if (Date.now() > pendingCode.expiresAt) {
    pendingCode = null
    throw new HttpError(400, 'Срок действия кода истёк. Отправьте код ещё раз.')
  }
  pendingCode.attempts += 1
  if (!timingSafeEqual(hashCode(code), pendingCode.hash)) {
    if (pendingCode.attempts >= MAX_ATTEMPTS) {
      pendingCode = null
      await sendTelegram('⚠️ NEXUS BATTLE: 5 неверных попыток ввода кода администратора. Код сброшен.').catch(() => {})
      throw new HttpError(429, 'Слишком много неверных попыток. Отправьте новый код.')
    }
    throw new HttpError(400, 'Неверный код.')
  }
  pendingCode = null
  const expiresAt = await writeAdminSession(idToken, payload.auth_time)
  await sendTelegram('✅ NEXUS BATTLE: выполнен вход в админ-панель.').catch(() => {})
  return { ok: true, expiresAt }
}

const escapeHtml = (value) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
let lastReportAt = 0

// Отчёт из админ-панели: отправляется только в чат администратора.
async function handleSendReport(request) {
  await requireAdmin(request)
  const { text } = await readJson(request)
  if (typeof text !== 'string' || !text.trim() || text.length > 3500) throw new HttpError(400, 'Некорректный текст отчёта.')
  const now = Date.now()
  if (now - lastReportAt < 30_000) throw new HttpError(429, 'Отчёт можно отправлять не чаще раза в 30 секунд.')
  lastReportAt = now
  await sendTelegram(escapeHtml(text.trim()))
  return { ok: true }
}

const routes = {
  'POST /send-code': handleSendCode,
  'POST /verify-code': handleVerifyCode,
  'POST /send-report': handleSendReport,
}

createServer(async (request, response) => {
  const origin = request.headers.origin
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin)
    response.setHeader('Vary', 'Origin')
    response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  }
  if (request.method === 'OPTIONS') {
    response.writeHead(204).end()
    return
  }
  const path = new URL(request.url, 'http://localhost').pathname
  if (request.method === 'GET' && (path === '/' || path === '/health')) {
    response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}')
    return
  }
  const handler = routes[`${request.method} ${path}`]
  if (!handler) {
    response.writeHead(404, { 'Content-Type': 'application/json' }).end('{"error":"Not found"}')
    return
  }
  try {
    const result = await handler(request)
    response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result))
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500
    if (status === 500) console.error(error)
    response.writeHead(status, { 'Content-Type': 'application/json' })
      .end(JSON.stringify({ error: status === 500 ? 'Internal error' : error.message }))
  }
}).listen(Number(process.env.PORT) || 3000, () => {
  console.log('admin-2fa-server listening')
})
