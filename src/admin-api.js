import {
  collection,
  doc,
  getCountFromServer,
  getDocs,
  getDoc,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  where,
  writeBatch,
} from 'firebase/firestore'
import { auth, db } from './firebase'
import { ADMIN_2FA_URL } from './admin-config'
import { getModeGoal } from './exercise-modes'

const PAGE_SIZE = 100

async function call2faServer(path, body) {
  const currentUser = auth.currentUser
  if (!currentUser) throw new Error('Сначала войдите как администратор.')
  const idToken = await currentUser.getIdToken()
  let response
  try {
    response = await fetch(`${ADMIN_2FA_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(body ?? {}),
    })
  } catch {
    throw new Error('Сервер кодов недоступен. Попробуйте ещё раз через минуту.')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Ошибка сервера кодов.')
  return data
}

// Отправляет 6-значный код в Telegram.
export const requestAdminCode = () => call2faServer('/send-code')

// Проверяет код; при успехе сервер записывает подтверждённую сессию в Firestore.
export const verifyAdminCode = (code) => call2faServer('/verify-code', { code })

// Подтверждён ли текущий вход кодом: журнал действий читается только с подтверждённой сессией.
export async function checkAdminSession() {
  try {
    await getDocs(query(collection(db, 'adminAudit'), limit(1)))
    return true
  } catch (error) {
    if (error?.code === 'permission-denied') return false
    throw error
  }
}
const validModeIds = new Set(['pushups', 'squats', 'abs', 'plank'])

function addAudit(batch, action, target, details = {}) {
  batch.set(doc(collection(db, 'adminAudit')), {
    adminUid: auth.currentUser.uid,
    action,
    target,
    details,
    createdAt: serverTimestamp(),
  })
}

function requireInteger(value, label, minimum, maximum) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${label}: значение вне допустимого диапазона.`)
  }
  return value
}

function requireText(value, label, maxLength) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (!text || text.length > maxLength) throw new Error(`${label}: недопустимое значение.`)
  return text
}

// pageCursor — последний документ предыдущей страницы (или undefined для первой).
export async function getAdminDashboard(pageCursor) {
  const playersQuery = pageCursor
    ? query(collection(db, 'players'), orderBy('xp', 'desc'), startAfter(pageCursor), limit(PAGE_SIZE))
    : query(collection(db, 'players'), orderBy('xp', 'desc'), limit(PAGE_SIZE))

  const [playersSnapshot, countSnapshot, modesSnapshot, auditSnapshot] = await Promise.all([
    getDocs(playersQuery),
    getCountFromServer(collection(db, 'players')),
    getDocs(collection(db, 'gameModes')),
    getDocs(query(collection(db, 'adminAudit'), orderBy('createdAt', 'desc'), limit(20))),
  ])

  const lastDoc = playersSnapshot.docs.at(-1)
  return {
    totalPlayers: countSnapshot.data().count,
    users: playersSnapshot.docs.map((snapshot) => {
      const profile = snapshot.data()
      return {
        uid: snapshot.id,
        email: '',
        displayName: profile.displayName || snapshot.id,
        disabled: profile.banned === true,
        xp: profile.xp ?? 0,
        wins: profile.wins ?? 0,
        losses: profile.losses ?? 0,
        level: profile.level,
        dailyDate: profile.dailyDate || '',
        dailyDone: profile.dailyDone || [],
        photoURL: profile.photoURL || '',
        createdAt: profile.createdAt?.toMillis?.() ?? null,
        updatedAt: profile.updatedAt?.toMillis?.() ?? null,
        hasProfile: true,
      }
    }),
    nextPageToken: playersSnapshot.docs.length === PAGE_SIZE ? lastDoc : null,
    modes: modesSnapshot.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() })),
    audit: auditSnapshot.docs.map((snapshot) => ({
      id: snapshot.id,
      ...snapshot.data(),
      createdAt: snapshot.data().createdAt?.toDate().toISOString() || null,
    })),
  }
}

export async function updateAdminPlayer({ uid, level, xp, wins, losses }) {
  const stats = {
    level: requireInteger(level, 'Уровень', 1, 100000),
    xp: requireInteger(xp, 'XP', 0, 10000000),
    wins: requireInteger(wins, 'Победы', 0, 10000000),
    losses: requireInteger(losses, 'Поражения', 0, 10000000),
  }
  const batch = writeBatch(db)
  batch.update(doc(db, 'players', uid), { ...stats, updatedAt: serverTimestamp() })
  addAudit(batch, 'player.stats.updated', uid, stats)
  await batch.commit()
}

// Без Cloud Functions нельзя отключить аккаунт в Firebase Auth,
// поэтому блокировка — это флаг banned в профиле игрока: правила Firestore
// запрещают заблокированному игроку менять профиль, получать XP и записывать матчи.
export async function setAdminAccountDisabled(uid, disabled) {
  const batch = writeBatch(db)
  batch.update(doc(db, 'players', uid), { banned: disabled, updatedAt: serverTimestamp() })
  addAudit(batch, disabled ? 'account.disabled' : 'account.enabled', uid)
  await batch.commit()
}

export async function saveAdminGameMode(mode) {
  if (!validModeIds.has(mode.id)) throw new Error('Неизвестный режим тренировки.')
  if (typeof mode.active !== 'boolean') throw new Error('Некорректный статус режима.')
  const data = {
    id: mode.id,
    title: requireText(mode.title, 'Название', 50),
    description: requireText(mode.description, 'Описание', 160),
    goal: getModeGoal(mode),
    unit: requireText(mode.unit, 'Единица', 30),
    opponent: requireInteger(mode.opponent, 'Цель соперника', 1, 1000),
    durationSeconds: requireInteger(mode.durationSeconds, 'Длительность', 10, 600),
    dailyStep: requireInteger(mode.dailyStep, 'Прибавка за день', 0, 100),
    active: mode.active,
  }
  const batch = writeBatch(db)
  batch.set(doc(db, 'gameModes', mode.id), { ...data, updatedAt: serverTimestamp() }, { merge: true })
  addAudit(batch, 'game-mode.updated', mode.id, {
    title: data.title,
    opponent: data.opponent,
    durationSeconds: data.durationSeconds,
    dailyStep: data.dailyStep,
    active: data.active,
  })
  await batch.commit()
}

// ───── Дуэли ─────
export async function getAdminDuels() {
  const [duelsSnapshot, settingsSnapshot, totalSnapshot] = await Promise.all([
    getDocs(query(collection(db, 'duels'), orderBy('createdAt', 'desc'), limit(50))),
    getDoc(doc(db, 'settings', 'duel')),
    getCountFromServer(collection(db, 'duels')),
  ])
  return {
    total: totalSnapshot.data().count,
    settings: settingsSnapshot.exists() ? settingsSnapshot.data() : null,
    duels: duelsSnapshot.docs.map((snapshot) => {
      const data = snapshot.data()
      return {
        ...data,
        code: snapshot.id,
        createdAt: data.createdAt?.toMillis?.() ?? null,
        startedAt: data.startedAt?.toMillis?.() ?? null,
      }
    }),
  }
}

export async function saveDuelSettings({ enabled, winXp, lossXp, countdownSeconds }) {
  if (typeof enabled !== 'boolean') throw new Error('Некорректный статус дуэлей.')
  const data = {
    enabled,
    winXp: requireInteger(winXp, 'XP за победу', 1, 100),
    lossXp: requireInteger(lossXp, 'XP за поражение', 1, 100),
    countdownSeconds: requireInteger(countdownSeconds, 'Отсчёт', 1, 10),
  }
  const batch = writeBatch(db)
  batch.set(doc(db, 'settings', 'duel'), { ...data, updatedAt: serverTimestamp() })
  addAudit(batch, 'duel.settings.updated', 'settings/duel', data)
  await batch.commit()
}

export async function adminCancelDuel(code) {
  const batch = writeBatch(db)
  batch.update(doc(db, 'duels', code), { status: 'cancelled', cancelledBy: 'admin' })
  addAudit(batch, 'duel.cancelled', code)
  await batch.commit()
}

// ───── Рассылка ─────
export async function getAnnouncements() {
  const snapshot = await getDocs(query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(10)))
  return snapshot.docs.map((item) => ({
    id: item.id,
    ...item.data(),
    createdAt: item.data().createdAt?.toMillis?.() ?? null,
  }))
}

export async function publishAnnouncement(text) {
  const clean = requireText(text, 'Объявление', 500)
  const batch = writeBatch(db)
  const ref = doc(collection(db, 'announcements'))
  batch.set(ref, { text: clean, active: true, createdAt: serverTimestamp() })
  addAudit(batch, 'announcement.published', ref.id, { length: clean.length })
  await batch.commit()
}

export async function hideAnnouncement(id) {
  const batch = writeBatch(db)
  batch.update(doc(db, 'announcements', id), { active: false })
  addAudit(batch, 'announcement.hidden', id)
  await batch.commit()
}

// Отчёт отправляется в Telegram администратора через сервер 2FA.
export const requestTelegramReport = (text) => call2faServer('/send-report', { text: requireText(text, 'Отчёт', 3500) })

// ───── Аналитика: матчи за последние N дней ─────
export async function getAdminAnalytics(days = 14) {
  const since = new Date()
  since.setHours(0, 0, 0, 0)
  since.setDate(since.getDate() - (days - 1))
  const snapshot = await getDocs(query(collection(db, 'matches'), where('createdAt', '>=', since), orderBy('createdAt', 'asc'), limit(5000)))
  const byDay = new Map()
  const byMode = new Map()
  snapshot.docs.forEach((item) => {
    const data = item.data()
    const time = data.createdAt?.toDate?.()
    if (!time) return
    const key = `${time.getFullYear()}-${String(time.getMonth() + 1).padStart(2, '0')}-${String(time.getDate()).padStart(2, '0')}`
    const day = byDay.get(key) || { matches: 0, players: new Set() }
    day.matches += 1
    day.players.add(data.uid)
    byDay.set(key, day)
    const mode = data.modeId || 'other'
    byMode.set(mode, (byMode.get(mode) || 0) + 1)
  })
  const series = []
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date()
    date.setDate(date.getDate() - offset)
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const day = byDay.get(key)
    series.push({ key, date: date.getTime(), players: day ? day.players.size : 0, matches: day ? day.matches : 0 })
  }
  return { series, modes: [...byMode.entries()].map(([modeId, count]) => ({ modeId, count })).sort((a, b) => b.count - a.count), total: snapshot.size }
}

// ───── Жалобы ─────
export async function getAdminReports() {
  const snapshot = await getDocs(query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(100)))
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data(), createdAt: item.data().createdAt?.toMillis?.() ?? null }))
}

export async function dismissReport(id) {
  const batch = writeBatch(db)
  batch.delete(doc(db, 'reports', id))
  addAudit(batch, 'report.dismissed', id)
  await batch.commit()
}

// Сбрасывает оскорбительный ник на нейтральный и закрывает жалобу.
export async function resetPlayerName(uid, reportId) {
  const batch = writeBatch(db)
  batch.update(doc(db, 'players', uid), { displayName: `Игрок ${uid.slice(0, 4)}`, nameReset: true, updatedAt: serverTimestamp() })
  if (reportId) batch.delete(doc(db, 'reports', reportId))
  addAudit(batch, 'player.name.reset', uid)
  await batch.commit()
}
