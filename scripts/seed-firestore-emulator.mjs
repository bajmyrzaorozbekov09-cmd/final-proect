import { initializeApp } from 'firebase/app'
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth'
import {
  connectFirestoreEmulator,
  doc,
  getDoc,
  getFirestore,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { demoPlayers } from '../src/demo-players.js'

const projectId = 'demo-nexus-battle'
const testPassword = 'NexusTest123!'
const testPlayers = demoPlayers.map((player) => ({
  ...player,
  name: player.displayName,
  email: `seed-${player.uid.slice('demo-'.length)}@example.test`,
}))

const app = initializeApp({
  apiKey: 'demo-api-key',
  authDomain: `${projectId}.firebaseapp.com`,
  projectId,
  appId: 'demo-app',
}, 'leaderboard-seeder')
const auth = getAuth(app)
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
const db = getFirestore(app)
connectFirestoreEmulator(db, '127.0.0.1', 8080)

async function getOrCreateTestAccount(player) {
  try {
    return await createUserWithEmailAndPassword(auth, player.email, testPassword)
  } catch (error) {
    if (error.code !== 'auth/email-already-in-use') throw error
    return signInWithEmailAndPassword(auth, player.email, testPassword)
  }
}

async function syncTestPlayer(player) {
  const credential = await getOrCreateTestAccount(player)
  await updateProfile(credential.user, { displayName: player.name })

  const playerRef = doc(db, 'players', credential.user.uid)
  const existingPlayer = await getDoc(playerRef)
  if (!existingPlayer.exists()) {
    await setDoc(playerRef, {
      uid: credential.user.uid,
      displayName: player.name,
      photoURL: '',
      xp: 0,
      wins: 0,
      losses: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  } else {
    await updateDoc(playerRef, {
      displayName: player.name,
      photoURL: '',
      updatedAt: serverTimestamp(),
    })
  }

  while (await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(playerRef)
    if (!snapshot.exists()) throw new Error(`Missing Firestore profile for ${player.name}.`)
    const current = snapshot.data()
    const xpIncrement = Math.min(100, Math.max(0, player.xp - current.xp))
    const winsIncrement = current.wins < player.wins ? 1 : 0
    const lossesIncrement = current.losses < player.losses ? 1 : 0

    if (!xpIncrement && !winsIncrement && !lossesIncrement) return false

    transaction.update(playerRef, {
      xp: current.xp + xpIncrement,
      wins: current.wins + winsIncrement,
      losses: current.losses + lossesIncrement,
      updatedAt: serverTimestamp(),
    })
    return true
  })) {
    // Each transaction stays within the Firestore rule limits for score updates.
  }

  console.log(`Seeded ${player.name} (${player.email})`)
}

for (const player of testPlayers) {
  await syncTestPlayer(player)
}

await auth.signOut()
console.log(`Seeded ${testPlayers.length} test players into the ${projectId} emulator.`)
