import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  query,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from './firebase'
import { getPlayerDisplayName } from './player-data'

// Дуэль двух игроков в реальном времени по приглашению.
// Документ duels/{КОД}: хозяин создаёт комнату, друг входит по коду,
// во время раунда каждый пишет свой счёт, а соперник видит его сразу.
// Статусы: waiting (ждём друга) → ready (оба в комнате) → playing → finished | cancelled.

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const DUEL_CODE_LENGTH = 6

const randomCode = () => {
  const values = crypto.getRandomValues(new Uint32Array(DUEL_CODE_LENGTH))
  return Array.from(values, (value) => CODE_ALPHABET[value % CODE_ALPHABET.length]).join('')
}

export const normalizeDuelCode = (value) => String(value || '')
  .toUpperCase()
  .replace(/[^A-Z0-9]/g, '')
  .slice(0, DUEL_CODE_LENGTH)

export const getDuelLink = (code) => `${window.location.origin}/duel?duel=${code}`

const duelRef = (code) => doc(db, 'duels', code)

// Настройки дуэлей меняет администратор (документ settings/duel).
export const defaultDuelSettings = { enabled: true, winXp: 100, lossXp: 50, countdownSeconds: 3 }

export const subscribeToDuelSettings = (onChange, onError) => onSnapshot(
  doc(db, 'settings', 'duel'),
  (snapshot) => onChange({ ...defaultDuelSettings, ...(snapshot.exists() ? snapshot.data() : {}) }),
  onError,
)

// invited — { uid, name } друга, которого вызывают на дуэль (или null для комнаты по коду).
export async function createDuel(user, mode, invited = null) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = randomCode()
    const created = await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(duelRef(code))
      if (snapshot.exists()) return false
      transaction.set(duelRef(code), {
        code,
        modeId: mode.id,
        durationSeconds: mode.durationSeconds,
        hostUid: user.uid,
        hostName: getPlayerDisplayName(user).slice(0, 50),
        hostPhoto: user.photoURL || '',
        guestUid: null,
        guestName: '',
        guestPhoto: '',
        status: 'waiting',
        hostCount: 0,
        guestCount: 0,
        hostDone: false,
        guestDone: false,
        createdAt: serverTimestamp(),
        startedAt: null,
        invitedUid: invited?.uid || null,
        invitedName: invited ? String(invited.name || '').slice(0, 50) : '',
      })
      return true
    })
    if (created) return code
  }
  throw new Error('Не удалось создать комнату. Попробуйте ещё раз.')
}

// Возвращает { role: 'host' | 'guest', modeId, durationSeconds }.
export async function joinDuel(user, code) {
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(duelRef(code))
    if (!snapshot.exists()) throw new Error('Комната с таким кодом не найдена.')
    const duel = snapshot.data()
    const info = { modeId: duel.modeId, durationSeconds: duel.durationSeconds }
    if (duel.hostUid === user.uid) return { ...info, role: 'host' }
    if (duel.guestUid === user.uid) return { ...info, role: 'guest' }
    if (duel.status !== 'waiting' || duel.guestUid) throw new Error('В этой комнате уже играют или она закрыта.')
    transaction.update(duelRef(code), {
      guestUid: user.uid,
      guestName: getPlayerDisplayName(user).slice(0, 50),
      guestPhoto: user.photoURL || '',
      status: 'ready',
    })
    return { ...info, role: 'guest' }
  })
}

export const subscribeToDuel = (code, onChange, onError) => onSnapshot(
  duelRef(code),
  (snapshot) => onChange(snapshot.exists() ? snapshot.data() : null),
  onError,
)

export const startDuel = (code) => updateDoc(duelRef(code), { status: 'playing', startedAt: serverTimestamp() })

export const updateDuelScore = (code, role, count) => updateDoc(duelRef(code), { [`${role}Count`]: count })

// Отмечает, что игрок закончил раунд. Последний закончивший закрывает дуэль.
export async function finishDuel(code, role, count) {
  const opponent = role === 'host' ? 'guest' : 'host'
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(duelRef(code))
    if (!snapshot.exists()) return
    const duel = snapshot.data()
    if (duel.status !== 'playing' || duel[`${role}Done`]) return
    transaction.update(duelRef(code), {
      [`${role}Count`]: Math.max(count, duel[`${role}Count`]),
      [`${role}Done`]: true,
      ...(duel[`${opponent}Done`] ? { status: 'finished' } : {}),
    })
  })
}

export const cancelDuel = (code) => updateDoc(duelRef(code), { status: 'cancelled' })

// Вызовы на дуэль, адресованные игроку (комнаты, которые ждут именно его).
export const subscribeToDuelInvites = (uid, onChange, onError) => onSnapshot(
  query(collection(db, 'duels'), where('invitedUid', '==', uid), where('status', '==', 'waiting')),
  (snapshot) => onChange(snapshot.docs.map((duelDoc) => duelDoc.data())),
  onError,
)

export const declineDuelInvite = (code) => updateDoc(duelRef(code), { status: 'cancelled' })

// История дуэлей игрока (как хозяина и как гостя).
export async function getPlayerDuels(uid) {
  const [asHost, asGuest] = await Promise.all([
    getDocs(query(collection(db, 'duels'), where('hostUid', '==', uid))),
    getDocs(query(collection(db, 'duels'), where('guestUid', '==', uid))),
  ])
  return [...asHost.docs, ...asGuest.docs]
    .map((duelDoc) => {
      const data = duelDoc.data()
      return { ...data, createdAt: data.createdAt?.toMillis?.() ?? 0 }
    })
    .sort((a, b) => b.createdAt - a.createdAt)
}
