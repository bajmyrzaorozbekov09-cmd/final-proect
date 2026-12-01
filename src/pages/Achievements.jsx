import { useState } from 'react'
import { Award, Crown, Flame, Gamepad2, ShieldCheck, Star, Trophy, Zap } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import { useLanguage } from '../useLanguage'

const achievements = [
  { title: 'Победитель', description: 'Выиграй 10 матчей', progress: 10, goal: 10, icon: Trophy, color: 'gold' },
  { title: 'Скорость', description: 'Заверши 5 раундов Speed Typing', progress: 3, goal: 5, icon: Zap, color: 'pink' },
  { title: 'Легенда', description: 'Достигни 10 уровня', progress: 1, goal: 1, icon: Crown, color: 'blue' },
  { title: 'На высоте', description: 'Выиграй 3 матча подряд', progress: 2, goal: 3, icon: Flame, color: 'gold' },
  { title: 'Защитник', description: 'Сыграй 20 матчей', progress: 20, goal: 20, icon: ShieldCheck, color: 'blue' },
  { title: 'Исследователь', description: 'Попробуй каждый режим', progress: 2, goal: 4, icon: Gamepad2, color: 'pink' },
]

function Achievements() {
  const { t } = useLanguage()
  const [filter, setFilter] = useState('all')
  const visibleAchievements = achievements.filter((achievement) => (
    filter === 'all' || (filter === 'earned' ? achievement.progress >= achievement.goal : achievement.progress < achievement.goal)
  ))
  const earnedCount = achievements.filter((achievement) => achievement.progress >= achievement.goal).length

  return (
    <section className="content-page">
      <PageHeader eyebrow={t('НАГРАДЫ ЗА ТВОИ УСИЛИЯ')} title={t('Достижения')} description={t('Выполняй задания и открывай новые награды.')} />
      <div className="achievement-overview">
        <div className="achievement-overview-icon"><Award /></div>
        <div><strong>{t('{earned} из {total}').replace('{earned}', earnedCount).replace('{total}', achievements.length)}</strong><span>{t('достижений получено')}</span></div>
        <div className="achievement-progress"><i style={{ width: `${(earnedCount / achievements.length) * 100}%` }} /></div>
      </div>
      <div className="page-filter-tabs" role="group" aria-label={t('Фильтр достижений')}>
        {[['all', 'Все'], ['earned', 'Получены'], ['progress', 'В процессе']].map(([value, label]) => (
          <button className={filter === value ? 'active' : ''} type="button" key={value} onClick={() => setFilter(value)}>{t(label)}</button>
        ))}
      </div>
      <div className="achievement-cards">
        {visibleAchievements.map(({ title, description, progress, goal, icon: Icon, color }) => (
          <article className="achievement-card" key={title}>
            <div className={`achievement-icon ${color}`}><Icon /></div>
            <div className="achievement-card-copy"><h2>{t(title)}</h2><p>{t(description)}</p></div>
            <Star className={progress >= goal ? 'achievement-earned' : 'achievement-locked'} size={18} />
            <div className="achievement-card-progress"><div><i style={{ width: `${Math.min((progress / goal) * 100, 100)}%` }} /></div><span>{Math.min(progress, goal)} / {goal}</span></div>
          </article>
        ))}
        {visibleAchievements.length === 0 && <p className="empty-state">{t('В этой категории пока нет достижений.')}</p>}
      </div>
    </section>
  )
}

export default Achievements
