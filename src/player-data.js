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

export const getPlayerLevel = (xp) => Math.floor(xp / 1500) + 1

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

export function ensurePlayerProfile(user) {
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
    if (profile.displayName !== displayName || profile.photoURL !== photoURL) {
      transaction.update(playerRef, {
        displayName,
        photoURL,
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

    transaction.update(playerRef, {
      xp: profile.xp + amount,
      wins: profile.wins + (outcome === 'win' ? 1 : 0),
      losses: profile.losses + (outcome === 'loss' ? 1 : 0),
      updatedAt: serverTimestamp(),
    })
  })
}

export function recordMatch(uid, { exerciseTitle, outcome, xpEarned }) {
  if (!Number.isInteger(xpEarned) || xpEarned < 1 || xpEarned > 100) {
    return Promise.reject(new Error('Match reward must be an integer between 1 and 100.'))
  }
  if (outcome !== 'win' && outcome !== 'loss') {
    return Promise.reject(new Error('Match result must be win or loss.'))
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

    transaction.update(playerRef, {
      xp: profile.xp + xpEarned,
      wins: profile.wins + (outcome === 'win' ? 1 : 0),
      losses: profile.losses + (outcome === 'loss' ? 1 : 0),
      updatedAt: serverTimestamp(),
    })
    transaction.set(matchRef, {
      uid,
      exerciseTitle,
      outcome,
      xpEarned,
      createdAt: serverTimestamp(),
    })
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
