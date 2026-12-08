import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore'
import { db } from './firebase'
import { demoPlayers } from './demo-players'

const playersCollection = collection(db, 'players')

export const getPlayerDisplayName = (user) => (
  user.displayName || user.email?.split('@')[0] || 'Игрок'
)

// Уровень = 1 + число дней, в которые игрок победил во всех упражнениях задания дня.
export const getPlayerLevel = (player) => (
  Number.isInteger(player?.level) && player.level > 0 ? player.level : 1
)

// ───── Задание дня ─────
export const DAILY_MODE_IDS = ['pushups', 'squats', 'abs', 'plank']
const LEVEL_UP_MIN_INTERVAL_MS = 6 * 60 * 60 * 1000

// Местная дата игрока в формате YYYY-MM-DD.
export const getDayKey = (date = new Date()) => {
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// Какие упражнения задания дня уже выиграны сегодня и выполнено ли задание.
export function getDailyProgress(profile, todayKey, requiredModeIds = DAILY_MODE_IDS) {
  const done = profile?.dailyDate === todayKey && Array.isArray(profile.dailyDone) ? profile.dailyDone : []
  const required = requiredModeIds.filter((id) => DAILY_MODE_IDS.includes(id))
  return {
    done,
    required,
    remaining: required.filter((id) => !done.includes(id)),
    completed: profile?.lastLevelUpDate === todayKey,
  }
}

// Ударный режим: сколько дней подряд выполнено всё задание дня.
// Если вчера и сегодня задание не выполнено — режим сгорел и начинается заново.
export const getYesterdayKey = (date = new Date()) => {
  const yesterday = new Date(date)
  yesterday.setDate(yesterday.getDate() - 1)
  return getDayKey(yesterday)
}

export function getStreak(profile, todayKey = getDayKey()) {
  const streak = Number.isInteger(profile?.streak) ? profile.streak : 0
  const lastDay = profile?.streakDate
  const doneToday = lastDay === todayKey
  const alive = doneToday || lastDay === getYesterdayKey(new Date(`${todayKey}T12:00:00`))
  return { days: alive ? streak : 0, doneToday }
}

// Неделя начинается в понедельник: ключ недели — дата её понедельника (YYYY-MM-DD).
export const getWeekKey = (date = new Date()) => {
  const monday = new Date(date)
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  return getDayKey(monday)
}

export const getWeekXp = (player, weekKey = getWeekKey()) => (
  player?.weekKey === weekKey && Number.isInteger(player.weekXp) ? player.weekXp : 0
)

// Награды за ударный режим: забираются отдельной кнопкой (не больше 100 XP за раз).
export const STREAK_MILESTONES = [
  { days: 3, xp: 50 },
  { days: 7, xp: 100 },
  { days: 14, xp: 100 },
  { days: 30, xp: 100 },
]

export function getStreakRewards(profile, todayKey = getDayKey()) {
  const claimed = Array.isArray(profile?.streakRewards) ? profile.streakRewards : []
  const { days } = getStreak(profile, todayKey)
  return STREAK_MILESTONES.map((milestone) => ({
    ...milestone,
    claimed: claimed.includes(milestone.days),
    available: !claimed.includes(milestone.days) && days >= milestone.days,
  }))
}

export function claimStreakReward(uid, milestoneDays) {
  const milestone = STREAK_MILESTONES.find((item) => item.days === milestoneDays)
  if (!milestone) return Promise.reject(new Error('Unknown streak milestone.'))
  const playerRef = doc(db, 'players', uid)
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(playerRef)
    if (!snapshot.exists()) throw new Error('Player profile does not exist in Firestore.')
    const profile = snapshot.data()
    const claimed = Array.isArray(profile.streakRewards) ? profile.streakRewards : []
    if (claimed.includes(milestone.days)) return false
    if (getStreak(profile).days < milestone.days) throw new Error('Streak is too short for this reward.')
    const weekKey = getWeekKey()
    transaction.update(playerRef, {
      xp: profile.xp + milestone.xp,
      weekKey,
      weekXp: getWeekXp(profile, weekKey) + milestone.xp,
      streakRewards: [...claimed, milestone.days],
      updatedAt: serverTimestamp(),
    })
    return true
  })
}

export function subscribeToWeeklyLeaderboard(playerLimit, onChange, onError) {
  const weeklyQuery = query(playersCollection, where('weekKey', '==', getWeekKey()), orderBy('weekXp', 'desc'), limit(playerLimit))
  return onSnapshot(weeklyQuery, (snapshot) => {
    onChange(snapshot.docs.map((playerDoc) => playerDoc.data()))
  }, onError)
}

export function getVisibleLeaderboard(players) {
  if (!import.meta.env.DEV) return players

  const existingUids = new Set(players.map((player) => player.uid))
  const existingNames = new Set(players.map((player) => player.displayName))
  return [
    ...players,
    ...demoPlayers.filter((player) => (
      !existingUids.has(player.uid) && !existingNames.has(player.displayName)
    )),
  ]
    .sort((left, right) => right.xp - left.xp)
}

export function ensurePlayerProfile(user, { renamed = false } = {}) {
  const playerRef = doc(db, 'players', user.uid)
  const displayName = getPlayerDisplayName(user)
  const photoURL = user.photoURL || ''

  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(playerRef)
    if (!snapshot.exists()) {
      transaction.set(playerRef, {
        uid: user.uid,
        displayName,
        photoURL,
        xp: 0,
        wins: 0,
        losses: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return
    }

    const profile = snapshot.data()
    // Ник, сброшенный администратором, не возвращается сам — только если игрок сменит его вручную.
    const keepName = profile.nameReset === true && !renamed
    const nextName = keepName ? profile.displayName : displayName
    if (profile.displayName !== nextName || profile.photoURL !== photoURL || (renamed && profile.nameReset === true)) {
      transaction.update(playerRef, {
        displayName: nextName,
        photoURL,
        ...(renamed && profile.nameReset === true ? { nameReset: false } : {}),
        updatedAt: serverTimestamp(),
      })
    }
  })
}

export function subscribeToPlayerProfile(uid, onChange, onError) {
  return onSnapshot(doc(db, 'players', uid), (snapshot) => {
    onChange(snapshot.exists() ? snapshot.data() : null)
  }, onError)
}

export function subscribeToLeaderboard(playerLimit, onChange, onError) {
  const leaderboardQuery = query(playersCollection, orderBy('xp', 'desc'), limit(playerLimit))
  return onSnapshot(leaderboardQuery, (snapshot) => {
    onChange(snapshot.docs.map((playerDoc) => playerDoc.data()))
  }, onError)
}

export function recordPlayerReward(uid, amount, outcome = null) {
  if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
    return Promise.reject(new Error('Player reward must be an integer between 1 and 100.'))
  }
  if (outcome !== null && outcome !== 'win' && outcome !== 'loss') {
    return Promise.reject(new Error('Player result must be win, loss, or null.'))
  }

  const playerRef = doc(db, 'players', uid)
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(playerRef)
    if (!snapshot.exists()) throw new Error('Player profile does not exist in Firestore.')

    const profile = snapshot.data()
    if (!Number.isInteger(profile.xp) || !Number.isInteger(profile.wins) || !Number.isInteger(profile.losses)) {
      throw new Error('Player profile has invalid leaderboard statistics.')
    }

    const weekKey = getWeekKey()
    transaction.update(playerRef, {
      xp: profile.xp + amount,
      wins: profile.wins + (outcome === 'win' ? 1 : 0),
      losses: profile.losses + (outcome === 'loss' ? 1 : 0),
      weekKey,
      weekXp: getWeekXp(profile, weekKey) + amount,
      updatedAt: serverTimestamp(),
    })
  })
}

// requiredModeIds — активные упражнения задания дня (выключенные админом режимы не требуются).
// Возвращает { leveledUp, level }.
export function recordMatch(uid, { modeId, exerciseTitle, outcome, xpEarned, repetitions, resultUnit, duel = false, countsForDaily = true }, requiredModeIds = DAILY_MODE_IDS) {
  if (!Number.isInteger(xpEarned) || xpEarned < 1 || xpEarned > 100) {
    return Promise.reject(new Error('Match reward must be an integer between 1 and 100.'))
  }
  if (outcome !== 'win' && outcome !== 'loss') {
    return Promise.reject(new Error('Match result must be win or loss.'))
  }
  if (!Number.isInteger(repetitions) || repetitions < 0 || repetitions > 10000) {
    return Promise.reject(new Error('Match repetitions must be an integer between 0 and 10000.'))
  }
  if (typeof resultUnit !== 'string' || resultUnit.trim().length === 0 || resultUnit.length > 30) {
    return Promise.reject(new Error('Match result unit is invalid.'))
  }

  const playerRef = doc(db, 'players', uid)
  const matchRef = doc(collection(db, 'matches'))
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(playerRef)
    if (!snapshot.exists()) throw new Error('Player profile does not exist in Firestore.')

    const profile = snapshot.data()
    if (!Number.isInteger(profile.xp) || !Number.isInteger(profile.wins) || !Number.isInteger(profile.losses)) {
      throw new Error('Player profile has invalid leaderboard statistics.')
    }

    // Задание дня: засчитываются только победы.
    const today = getDayKey()
    const daily = getDailyProgress(profile, today, requiredModeIds)
    const dailyDone = [...daily.done]
    if (countsForDaily && outcome === 'win' && DAILY_MODE_IDS.includes(modeId) && !dailyDone.includes(modeId)) {
      dailyDone.push(modeId)
    }
    const allDone = daily.required.length > 0 && daily.required.every((id) => dailyDone.includes(id))
    // Ударный режим растёт на 1 в первый раз за день, когда выполнено всё задание.
    const streakUpdate = allDone && profile.streakDate !== today
      ? { streak: (profile.streakDate === getYesterdayKey() ? (Number.isInteger(profile.streak) ? profile.streak : 0) : 0) + 1, streakDate: today }
      : {}
    // Правила Firestore разрешают +1 уровень не чаще раза в 6 часов; запас 10 минут на расхождение часов.
    const lastLevelUpMs = profile.lastLevelUpAt?.toMillis?.() ?? 0
    const levelUpAllowed = Date.now() - lastLevelUpMs >= LEVEL_UP_MIN_INTERVAL_MS + 10 * 60 * 1000
    const leveledUp = allDone && !daily.completed && levelUpAllowed
    const level = getPlayerLevel(profile) + (leveledUp ? 1 : 0)
    // Недельный рейтинг и счётчики для достижений.
    const weekKey = getWeekKey()
    const weekUpdate = { weekKey, weekXp: getWeekXp(profile, weekKey) + xpEarned }
    const totals = profile.totals && typeof profile.totals === 'object' ? profile.totals : {}
    const weekTotals = profile.weekKey === weekKey && profile.weekTotals && typeof profile.weekTotals === 'object' ? profile.weekTotals : {}

    transaction.update(playerRef, {
      xp: profile.xp + xpEarned,
      wins: profile.wins + (outcome === 'win' ? 1 : 0),
      losses: profile.losses + (outcome === 'loss' ? 1 : 0),
      dailyDate: today,
      dailyDone,
      ...(leveledUp ? { level, lastLevelUpDate: today, lastLevelUpAt: serverTimestamp() } : {}),
      ...streakUpdate,
      ...weekUpdate,
      ...(DAILY_MODE_IDS.includes(modeId) ? {
        totals: { ...totals, [modeId]: (totals[modeId] || 0) + repetitions },
        weekTotals: { ...weekTotals, [modeId]: (weekTotals[modeId] || 0) + repetitions },
      } : {}),
      ...(duel && outcome === 'win' ? { duelWins: (Number.isInteger(profile.duelWins) ? profile.duelWins : 0) + 1 } : {}),
      updatedAt: serverTimestamp(),
    })
    transaction.set(matchRef, {
      uid,
      ...(modeId ? { modeId } : {}),
      exerciseTitle,
      outcome,
      xpEarned,
      repetitions,
      resultUnit,
      ...(duel ? { duel: true } : {}),
      createdAt: serverTimestamp(),
    })
    return { leveledUp, level, streak: streakUpdate.streak ?? null }
  })
}

export function subscribeToRecentMatches(uid, onChange, onError) {
  const q = query(
    collection(db, 'matches'),
    where('uid', '==', uid),
  )
  return onSnapshot(q, (snapshot) => {
    const matches = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
    matches.sort((left, right) => (
      (right.createdAt?.toMillis?.() ?? 0) - (left.createdAt?.toMillis?.() ?? 0)
    ))
    onChange(matches)
  }, onError)
}

// ───── Задание недели ─────
// Каждую неделю — своё упражнение (по кругу) и большая цель; награда +100 XP.
const WEEKLY_TARGETS = { pushups: 150, squats: 150, abs: 150, plank: 300 }
export const WEEKLY_CHALLENGE_XP = 100

export function getWeeklyChallenge(profile, weekKey = getWeekKey()) {
  const weekIndex = Math.floor(new Date(`${weekKey}T12:00:00`).getTime() / (7 * 86400000))
  const modeId = DAILY_MODE_IDS[((weekIndex % DAILY_MODE_IDS.length) + DAILY_MODE_IDS.length) % DAILY_MODE_IDS.length]
  const target = WEEKLY_TARGETS[modeId]
  const progress = profile?.weekKey === weekKey ? Number(profile?.weekTotals?.[modeId]) || 0 : 0
  return {
    modeId,
    target,
    progress: Math.min(progress, target),
    completed: progress >= target,
    claimed: profile?.weeklyChallengeWeek === weekKey,
    xp: WEEKLY_CHALLENGE_XP,
  }
}

export function claimWeeklyChallenge(uid) {
  const playerRef = doc(db, 'players', uid)
  return runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(playerRef)
    if (!snapshot.exists()) throw new Error('Player profile does not exist in Firestore.')
    const profile = snapshot.data()
    const weekKey = getWeekKey()
    const challenge = getWeeklyChallenge(profile, weekKey)
    if (challenge.claimed) return false
    if (!challenge.completed) throw new Error('Weekly challenge is not completed yet.')
    transaction.update(playerRef, {
      xp: profile.xp + WEEKLY_CHALLENGE_XP,
      weekKey,
      weekXp: getWeekXp(profile, weekKey) + WEEKLY_CHALLENGE_XP,
      weeklyChallengeWeek: weekKey,
      updatedAt: serverTimestamp(),
    })
    return true
  })
}

// Публичный профиль другого игрока.
export function subscribeToPlayer(uid, onChange, onError) {
  return onSnapshot(doc(db, 'players', uid), (snapshot) => {
    onChange(snapshot.exists() ? { uid: snapshot.id, ...snapshot.data() } : null)
  }, onError)
}

// Лента друзей: последние матчи игроков из списка (до 30 uid за запрос).
export function subscribeToFriendsFeed(uids, onChange, onError) {
  const list = [...new Set(uids)].slice(0, 30)
  if (list.length === 0) {
    onChange([])
    return () => {}
  }
  const feedQuery = query(collection(db, 'matches'), where('uid', 'in', list), orderBy('createdAt', 'desc'), limit(20))
  return onSnapshot(feedQuery, (snapshot) => {
    onChange(snapshot.docs.map((matchDoc) => ({ id: matchDoc.id, ...matchDoc.data() })))
  }, onError)
}
