import { collection, onSnapshot } from 'firebase/firestore'
import { db } from './firebase'

export const defaultExerciseModes = [
  { id: 'pushups', title: 'Отжимания', description: 'Повторения для груди и рук', icon: 'Dumbbell', goal: 'За 30 секунд', opponent: 18, unit: 'повторений', tone: 'cyan', durationSeconds: 30, dailyStep: 5, active: true },
  { id: 'squats', title: 'Приседания', description: 'Техника для ног и ягодиц', icon: 'PersonStanding', goal: 'За 30 секунд', opponent: 22, unit: 'повторений', tone: 'orange', durationSeconds: 30, dailyStep: 5, active: true },
  { id: 'abs', title: 'Пресс', description: 'Укрепление мышц кора', icon: 'Activity', goal: 'За 30 секунд', opponent: 25, unit: 'повторений', tone: 'teal', durationSeconds: 30, dailyStep: 5, active: true },
  { id: 'plank', title: 'Планка', description: 'Статика для корпуса и спины', icon: 'Activity', goal: 'Максимальное время', opponent: 20, unit: 'секунд', tone: 'violet', durationSeconds: 30, dailyStep: 5, active: true },
]

// Условие режима всегда строится из длительности, чтобы текст и таймер не расходились.
export function getModeGoal(mode) {
  const seconds = Number(mode.durationSeconds) || 30
  return mode.id === 'plank' ? `Максимальное время · ${seconds} сек` : `За ${seconds} секунд`
}

// Рост сложности: каждый день, когда игрок выполнил всё задание (уровень +1),
// соперник сильнее на dailyStep. В планке растёт и время раунда — оно на 10 с больше цели.
export const PLANK_EXTRA_SECONDS = 10

export function getOpponentTarget(mode, completedDays) {
  return Math.min(1000, mode.opponent + (mode.dailyStep || 0) * Math.max(0, completedDays))
}

export function personalizeMode(mode, level) {
  const completedDays = Math.max(0, (Number.isInteger(level) ? level : 1) - 1)
  const opponent = getOpponentTarget(mode, completedDays)
  const durationSeconds = mode.id === 'plank'
    ? Math.min(600, Math.max(mode.durationSeconds, opponent + PLANK_EXTRA_SECONDS))
    : mode.durationSeconds
  return { ...mode, opponent, durationSeconds, goal: getModeGoal({ ...mode, durationSeconds }) }
}

export function mergeExerciseModes(storedModes) {
  const storedById = new Map(storedModes.map((mode) => [mode.id, mode]))
  return defaultExerciseModes
    .map((mode) => {
      const merged = { ...mode, ...storedById.get(mode.id) }
      const durationSeconds = Number(merged.durationSeconds) || mode.durationSeconds
      const opponent = Number(merged.opponent) || mode.opponent
      const stepValue = Number(merged.dailyStep)
      const dailyStep = Number.isInteger(stepValue) && stepValue >= 0 ? stepValue : mode.dailyStep
      return { ...merged, durationSeconds, opponent, dailyStep, goal: getModeGoal({ ...merged, durationSeconds }) }
    })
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

// ───── Уровень сложности (выбирается в настройках) ─────
export const DIFFICULTY_KEY = 'nexus-difficulty'
export const DIFFICULTIES = {
  easy: { label: 'Новичок', factor: 0.7, winXp: 70, lossXp: 35, countsForDaily: false },
  normal: { label: 'Средний', factor: 1, winXp: 100, lossXp: 50, countsForDaily: true },
  pro: { label: 'Профи', factor: 1.3, winXp: 100, lossXp: 70, countsForDaily: true },
}
export const getDifficulty = () => {
  const value = localStorage.getItem(DIFFICULTY_KEY)
  return DIFFICULTIES[value] ? value : 'normal'
}
export function applyDifficulty(mode, difficultyId = getDifficulty()) {
  const difficulty = DIFFICULTIES[difficultyId] || DIFFICULTIES.normal
  const opponent = Math.max(1, Math.round(mode.opponent * difficulty.factor))
  const durationSeconds = mode.id === 'plank'
    ? Math.min(600, Math.max(mode.durationSeconds - (mode.opponent - opponent), opponent + PLANK_EXTRA_SECONDS))
    : mode.durationSeconds
  return { ...mode, opponent, durationSeconds, difficulty: difficultyId, goal: getModeGoal({ ...mode, durationSeconds }) }
}
