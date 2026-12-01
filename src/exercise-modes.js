import { collection, onSnapshot } from 'firebase/firestore'
import { db } from './firebase'

export const defaultExerciseModes = [
  { id: 'pushups', title: 'Отжимания', description: 'Повторения для груди и рук', icon: 'Dumbbell', goal: 'За 30 секунд', opponent: 18, unit: 'повторений', tone: 'cyan', durationSeconds: 30, active: true },
  { id: 'squats', title: 'Приседания', description: 'Техника для ног и ягодиц', icon: 'PersonStanding', goal: 'За 30 секунд', opponent: 22, unit: 'повторений', tone: 'orange', durationSeconds: 30, active: true },
  { id: 'abs', title: 'Пресс', description: 'Укрепление мышц кора', icon: 'Activity', goal: 'За 30 секунд', opponent: 25, unit: 'повторений', tone: 'teal', durationSeconds: 30, active: true },
  { id: 'plank', title: 'Планка', description: 'Статика для корпуса и спины', icon: 'Activity', goal: 'Максимальное время', opponent: 20, unit: 'секунд', tone: 'violet', durationSeconds: 30, active: true },
]

export function mergeExerciseModes(storedModes) {
  const storedById = new Map(storedModes.map((mode) => [mode.id, mode]))
  return defaultExerciseModes
    .map((mode) => ({ ...mode, ...storedById.get(mode.id) }))
    .filter((mode) => mode.active !== false)
}

export function subscribeToExerciseModes(onChange, onError) {
  return onSnapshot(collection(db, 'gameModes'), (snapshot) => {
    onChange(mergeExerciseModes(snapshot.docs.map((modeDoc) => ({
      id: modeDoc.id,
      ...modeDoc.data(),
    }))))
  }, onError)
}
