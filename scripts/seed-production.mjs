/**
 * Заполняет коллекцию gameModes в production Firestore.
 * Запуск: node scripts/seed-production.mjs
 */
import { initializeApp } from 'firebase/app'
import {
  doc,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore'

const firebaseConfig = {
  apiKey: 'AIzaSyBDP5_Xszsb1BoIyvJm_yhk4ndygRDzTCc',
  authDomain: 'final-d5125.firebaseapp.com',
  projectId: 'final-d5125',
  storageBucket: 'final-d5125.firebasestorage.app',
  messagingSenderId: '729083202786',
  appId: '1:729083202786:web:d6d1208a9874da812262bb',
}

const app = initializeApp(firebaseConfig)
const db = getFirestore(app)

const gameModes = [
  {
    id: 'pushups',
    title: 'Отжимания',
    description: 'Повторения для груди и рук',
    icon: 'Dumbbell',
    goal: 'За 30 секунд',
    opponent: 18,
    unit: 'повторений',
    tone: 'cyan',
    durationSeconds: 30,
    active: true,
  },
  {
    id: 'squats',
    title: 'Приседания',
    description: 'Техника для ног и ягодиц',
    icon: 'PersonStanding',
    goal: 'За 30 секунд',
    opponent: 22,
    unit: 'повторений',
    tone: 'orange',
    durationSeconds: 30,
    active: true,
  },
  {
    id: 'abs',
    title: 'Пресс',
    description: 'Укрепление мышц кора',
    icon: 'Activity',
    goal: 'За 30 секунд',
    opponent: 25,
    unit: 'повторений',
    tone: 'teal',
    durationSeconds: 30,
    active: true,
  },
  {
    id: 'plank',
    title: 'Планка',
    description: 'Статика для корпуса и спины',
    icon: 'Activity',
    goal: 'Максимальное время',
    opponent: 20,
    unit: 'секунд',
    tone: 'violet',
    durationSeconds: 30,
    active: true,
  },
]

for (const mode of gameModes) {
  const ref = doc(db, 'gameModes', mode.id)
  await setDoc(ref, { ...mode, updatedAt: serverTimestamp() }, { merge: true })
  console.log(`✓ gameModes/${mode.id}`)
}

console.log('\nГотово! Все 4 режима добавлены в Firestore.')
process.exit(0)
