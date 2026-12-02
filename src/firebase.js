import { getApp, getApps, initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions'
import { connectStorageEmulator, getStorage } from 'firebase/storage'
import { getAnalytics, isSupported } from 'firebase/analytics'

const useEmulators = import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true'

const firebaseConfig = {
  apiKey: 'AIzaSyBDP5_Xszsb1BoIyvJm_yhk4ndygRDzTCc',
  authDomain: 'final-d5125.firebaseapp.com',
  projectId: 'final-d5125',
  storageBucket: 'final-d5125.firebasestorage.app',
  messagingSenderId: '729083202786',
  appId: '1:729083202786:web:d6d1208a9874da812262bb',
  measurementId: 'G-4DBJR3PCEX',
}

const activeFirebaseConfig = useEmulators
  ? {
      ...firebaseConfig,
      apiKey: 'demo-api-key',
      authDomain: 'demo-nexus-battle.firebaseapp.com',
      projectId: 'demo-nexus-battle',
      storageBucket: 'demo-nexus-battle.appspot.com',
      measurementId: '',
    }
  : firebaseConfig

export const app = getApps().length ? getApp() : initializeApp(activeFirebaseConfig)
export const auth = getAuth(app)
export const db = getFirestore(app)
export const functions = getFunctions(app)
export const storage = getStorage(app)
storage.maxUploadRetryTime = 60_000
storage.maxOperationRetryTime = 30_000

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
  connectStorageEmulator(storage, '127.0.0.1', 9199)
}

export const analyticsPromise = useEmulators
  ? Promise.resolve(null)
  : isSupported()
    .then((supported) => (supported ? getAnalytics(app) : null))
    .catch((error) => {
      console.error('Firebase Analytics initialization failed:', error)
      return null
    })
