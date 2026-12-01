import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

const uid = process.argv[2]
if (!uid) {
  throw new Error('Usage: node scripts/grant-admin.mjs <firebase-auth-uid>')
}

const projectId = process.env.GCLOUD_PROJECT || 'final-d5125'
const appOptions = { projectId }
if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  appOptions.credential = applicationDefault()
}
initializeApp(appOptions)

const auth = getAuth()
const user = await auth.getUser(uid)
await auth.setCustomUserClaims(uid, { ...user.customClaims, admin: true })
console.log(`Granted admin access to ${uid}. Ask the user to sign out and sign in again.`)
