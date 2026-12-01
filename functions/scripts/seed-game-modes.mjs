/**
 * Заполняет коллекцию gameModes в production Firestore через Admin SDK.
 *
 * Запуск (из папки final/functions):
 *   node scripts/seed-game-modes.mjs
 *
 * Требует GOOGLE_APPLICATION_CREDENTIALS или firebase-admin с уже
 * залогиненным firebase CLI (gcloud ADC).
 * Либо запустить: firebase functions:shell  — и вызвать оттуда.
 *
 * Проще всего: запустить через Firebase CLI:
 *   firebase --project final-d5125 firestore:import  (или вручную через Console)
 */
import { initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

initializeApp()
const db = getFirestore()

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
  await db.collection('gameModes').doc(mode.id).set(
    { ...mode, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  )
  console.log(`✓ gameModes/${mode.id}`)
}

console.log('\nГотово! Все 4 режима добавлены в Firestore.')
process.exit(0)
