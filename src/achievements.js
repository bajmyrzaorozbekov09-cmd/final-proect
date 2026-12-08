import { getPlayerLevel } from './player-data'
import { Award, Crown, Dumbbell, Flame, Medal, ShieldCheck, Star, Swords, Timer, Trophy, Zap } from 'lucide-react'

const total = (profile, modeId) => Number(profile?.totals?.[modeId]) || 0

const bestStreak = (profile) => Math.max(
  Number.isInteger(profile?.streak) ? profile.streak : 0,
  ...((Array.isArray(profile?.streakRewards) ? profile.streakRewards : []).map((days) => Number(days) || 0)),
)


// Достижения считаются из настоящего профиля игрока (без отдельного хранения).
export const ACHIEVEMENTS = [
  { id: 'first-win', title: 'Первая победа', description: 'Выиграй 1 матч', goal: 1, icon: Trophy, color: 'gold', value: (p) => p?.wins ?? 0 },
  { id: 'wins-10', title: 'Победитель', description: 'Выиграй 10 матчей', goal: 10, icon: Trophy, color: 'gold', value: (p) => p?.wins ?? 0 },
  { id: 'wins-50', title: 'Чемпион', description: 'Выиграй 50 матчей', goal: 50, icon: Crown, color: 'gold', value: (p) => p?.wins ?? 0 },
  { id: 'pushups-100', title: 'Сильные руки', description: 'Сделай 100 отжиманий', goal: 100, icon: Dumbbell, color: 'pink', value: (p) => total(p, 'pushups') },
  { id: 'pushups-1000', title: 'Железный', description: 'Сделай 1000 отжиманий', goal: 1000, icon: Medal, color: 'pink', value: (p) => total(p, 'pushups') },
  { id: 'squats-100', title: 'Крепкие ноги', description: 'Сделай 100 приседаний', goal: 100, icon: Zap, color: 'blue', value: (p) => total(p, 'squats') },
  { id: 'abs-100', title: 'Пресс из стали', description: 'Сделай 100 упражнений на пресс', goal: 100, icon: ShieldCheck, color: 'blue', value: (p) => total(p, 'abs') },
  { id: 'plank-300', title: 'Терпение', description: 'Простой в планке 300 секунд суммарно', goal: 300, icon: Timer, color: 'pink', value: (p) => total(p, 'plank') },
  { id: 'streak-3', title: 'Разогрев', description: 'Ударный режим 3 дня подряд', goal: 3, icon: Flame, color: 'gold', value: bestStreak },
  { id: 'streak-7', title: 'Неделя силы', description: 'Ударный режим 7 дней подряд', goal: 7, icon: Flame, color: 'gold', value: bestStreak },
  { id: 'streak-30', title: 'Несокрушимый', description: 'Ударный режим 30 дней подряд', goal: 30, icon: Flame, color: 'pink', value: bestStreak },
  { id: 'duel-1', title: 'Дуэлянт', description: 'Выиграй 1 дуэль', goal: 1, icon: Swords, color: 'blue', value: (p) => p?.duelWins ?? 0 },
  { id: 'duel-10', title: 'Мастер дуэлей', description: 'Выиграй 10 дуэлей', goal: 10, icon: Swords, color: 'blue', value: (p) => p?.duelWins ?? 0 },
  { id: 'level-5', title: 'Опытный', description: 'Достигни 5 уровня', goal: 5, icon: Star, color: 'gold', value: getPlayerLevel },
  { id: 'level-10', title: 'Легенда', description: 'Достигни 10 уровня', goal: 10, icon: Award, color: 'pink', value: getPlayerLevel },
]

export function computeAchievements(profile) {
  return ACHIEVEMENTS.map(({ value, ...achievement }) => {
    const progress = Math.max(0, Math.floor(value(profile) || 0))
    return { ...achievement, progress, earned: progress >= achievement.goal }
  })
}
