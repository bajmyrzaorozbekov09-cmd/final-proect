import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'

initializeApp()

const auth = getAuth()
const db = getFirestore()
const validModeIds = new Set(['pushups', 'squats', 'abs', 'plank'])

function requireAdmin(request) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in to continue.')
  }
  if (request.auth.token.admin !== true) {
    throw new HttpsError('permission-denied', 'Administrator access is required.')
  }
}

function requireString(value, label, maxLength) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > maxLength) {
    throw new HttpsError('invalid-argument', `${label} is invalid.`)
  }
  return value.trim()
}

function requireInteger(value, label, minimum, maximum) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new HttpsError('invalid-argument', `${label} is outside the allowed range.`)
  }
  return value
}

function requirePlayerUid(uid) {
  return requireString(uid, 'Player UID', 128)
}

async function writeAudit(batch, adminUid, action, target, details) {
  const entry = db.collection('adminAudit').doc()
  batch.set(entry, {
    adminUid,
    action,
    target,
    details,
    createdAt: FieldValue.serverTimestamp(),
  })
}

export const adminGetDashboard = onCall(async (request) => {
  requireAdmin(request)
  const pageToken = request.data?.pageToken
  if (pageToken !== undefined && typeof pageToken !== 'string') {
    throw new HttpsError('invalid-argument', 'Invalid page token.')
  }

  const [userPage, countSnapshot, modesSnapshot, auditSnapshot] = await Promise.all([
    auth.listUsers(100, pageToken),
    db.collection('players').count().get(),
    db.collection('gameModes').get(),
    db.collection('adminAudit').orderBy('createdAt', 'desc').limit(20).get(),
  ])
  const profileSnapshots = userPage.users.length
    ? await db.getAll(...userPage.users.map((user) => db.collection('players').doc(user.uid)))
    : []
  const profilesByUid = new Map(
    profileSnapshots.map((snapshot) => [snapshot.id, snapshot.exists ? snapshot.data() : null]),
  )

  return {
    totalPlayers: countSnapshot.data().count,
    users: userPage.users.map((user) => {
      const profile = profilesByUid.get(user.uid)
      return {
        uid: user.uid,
        email: user.email || '',
        displayName: profile?.displayName || user.displayName || user.email || user.uid,
        disabled: user.disabled,
        xp: profile?.xp ?? 0,
        wins: profile?.wins ?? 0,
        losses: profile?.losses ?? 0,
        hasProfile: Boolean(profile),
      }
    }),
    nextPageToken: userPage.pageToken || null,
    modes: modesSnapshot.docs.map((snapshot) => {
      const mode = snapshot.data()
      return {
        id: snapshot.id,
        title: mode.title,
        description: mode.description,
        goal: mode.goal,
        opponent: mode.opponent,
        unit: mode.unit,
        durationSeconds: mode.durationSeconds,
        active: mode.active,
      }
    }),
    audit: auditSnapshot.docs.map((snapshot) => ({
      id: snapshot.id,
      ...snapshot.data(),
      createdAt: snapshot.data().createdAt?.toDate().toISOString() || null,
    })),
  }
})

export const adminUpdatePlayer = onCall(async (request) => {
  requireAdmin(request)
  const uid = requirePlayerUid(request.data?.uid)
  const xp = requireInteger(request.data?.xp, 'XP', 0, 10000000)
  const wins = requireInteger(request.data?.wins, 'Wins', 0, 10000000)
  const losses = requireInteger(request.data?.losses, 'Losses', 0, 10000000)
  const playerRef = db.collection('players').doc(uid)
  const playerSnapshot = await playerRef.get()
  if (!playerSnapshot.exists) {
    throw new HttpsError('not-found', 'Player profile does not exist.')
  }

  const batch = db.batch()
  batch.update(playerRef, { xp, wins, losses, updatedAt: FieldValue.serverTimestamp() })
  await writeAudit(batch, request.auth.uid, 'player.stats.updated', uid, { xp, wins, losses })
  await batch.commit()
  return { success: true }
})

export const adminSetAccountDisabled = onCall(async (request) => {
  requireAdmin(request)
  const uid = requirePlayerUid(request.data?.uid)
  const disabled = request.data?.disabled
  if (typeof disabled !== 'boolean') {
    throw new HttpsError('invalid-argument', 'Disabled must be a boolean.')
  }
  if (uid === request.auth.uid) {
    throw new HttpsError('failed-precondition', 'You cannot disable your own account.')
  }

  const targetUser = await auth.getUser(uid)
  if (targetUser.customClaims?.admin === true) {
    throw new HttpsError('failed-precondition', 'Administrator accounts cannot be changed here.')
  }
  await auth.updateUser(uid, { disabled })
  await db.collection('adminAudit').add({
    adminUid: request.auth.uid,
    action: disabled ? 'account.disabled' : 'account.enabled',
    target: uid,
    details: {},
    createdAt: FieldValue.serverTimestamp(),
  })
  return { success: true }
})

export const adminSaveGameMode = onCall(async (request) => {
  requireAdmin(request)
  const id = requireString(request.data?.id, 'Mode ID', 32)
  if (!validModeIds.has(id)) {
    throw new HttpsError('invalid-argument', 'Unknown game mode.')
  }
  const title = requireString(request.data?.title, 'Title', 50)
  const description = requireString(request.data?.description, 'Description', 160)
  const goal = requireString(request.data?.goal, 'Goal', 60)
  const unit = requireString(request.data?.unit, 'Unit', 30)
  const opponent = requireInteger(request.data?.opponent, 'Opponent score', 1, 1000)
  const durationSeconds = requireInteger(request.data?.durationSeconds, 'Duration', 10, 600)
  const active = request.data?.active
  if (typeof active !== 'boolean') {
    throw new HttpsError('invalid-argument', 'Active must be a boolean.')
  }

  const modeRef = db.collection('gameModes').doc(id)
  const batch = db.batch()
  batch.set(modeRef, {
    id,
    title,
    description,
    goal,
    opponent,
    unit,
    durationSeconds,
    active,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true })
  await writeAudit(batch, request.auth.uid, 'game-mode.updated', id, {
    title,
    opponent,
    durationSeconds,
    active,
  })
  await batch.commit()
  return { success: true }
})
