import { useEffect, useState } from 'react'
import { Award, Star } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import { useLanguage } from '../useLanguage'
import { useAuth } from '../auth-context.js'
import { subscribeToPlayerProfile } from '../player-data'
import { computeAchievements } from '../achievements'


function Achievements() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const [filter, setFilter] = useState('all')
  const [profile, setProfile] = useState(null)

  useEffect(() => subscribeToPlayerProfile(user.uid, setProfile, (error) => {
    console.error('Firestore player profile subscription failed:', error)
  }), [user.uid])

  const achievements = computeAchievements(profile)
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
        {visibleAchievements.map(({ id, title, description, progress, goal, icon: Icon, color }) => (
          <article className="achievement-card" key={id}>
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
