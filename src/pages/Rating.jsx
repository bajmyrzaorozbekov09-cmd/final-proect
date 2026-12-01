import { useEffect, useState } from 'react'
import { Search, Trophy } from 'lucide-react'
import Avatar from '../components/Avatar'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../auth-context.js'
import {
  getPlayerLevel,
  getVisibleLeaderboard,
  subscribeToLeaderboard,
  subscribeToPlayerProfile,
} from '../player-data'
import { useLanguage } from '../useLanguage'

function Rating() {
  const { t } = useLanguage()
  const { user, playerSyncError } = useAuth()
  const [query, setQuery] = useState('')
  const [players, setPlayers] = useState([])
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => subscribeToLeaderboard(100, (nextPlayers) => {
    setPlayers(getVisibleLeaderboard(nextPlayers))
    setLoading(false)
    setError(false)
  }, (subscriptionError) => {
    console.error('Firestore leaderboard subscription failed:', subscriptionError)
    setPlayers(getVisibleLeaderboard([]))
    setLoading(false)
    setError(true)
  }), [])

  useEffect(() => subscribeToPlayerProfile(user.uid, setProfile, (subscriptionError) => {
    console.error('Firestore player profile subscription failed:', subscriptionError)
    setError(true)
  }), [user.uid])

  const rankedPlayers = players.map((player, index) => ({ ...player, rank: index + 1 }))
  const filteredPlayers = rankedPlayers.filter((player) => (
    player.displayName.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  ))
  const playerIndex = players.findIndex((player) => player.uid === user.uid)
  const rank = playerIndex >= 0 ? `#${playerIndex + 1}` : players.length >= 100 ? '100+' : '—'

  return (
    <section className="content-page">
      <PageHeader
        eyebrow={t('СОРЕВНУЙСЯ И РАСТИ')}
        title={t('Рейтинг игроков')}
        description={t('Сравни свои результаты с лучшими игроками Nexus Battle.')}
      />
      <div className="page-stats">
        <article className="page-stat"><span>{t('Твое место')}</span><strong>{rank}</strong></article>
        <article className="page-stat"><span>{t('Твои победы')}</span><strong>{profile?.wins ?? 0}</strong></article>
        <article className="page-stat"><span>{t('Твой опыт')}</span><strong>{profile?.xp?.toLocaleString() ?? 0} XP</strong></article>
      </div>
      <section className="page-panel">
        <div className="page-panel-heading">
          <h2><Trophy size={18} /> {t('Таблица лидеров')}</h2>
          <label className="page-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('Найти игрока')} /></label>
        </div>
        <div className="ranking-table">
          <div className="ranking-row ranking-head"><span>{t('Место')}</span><span>{t('Игрок')}</span><span>{t('Уровень')}</span><span>{t('Победы')}</span><span>{t('Опыт')}</span></div>
          {filteredPlayers.map((player) => (
            <div className={`ranking-row ${player.uid === user.uid ? 'current-player' : ''}`} key={player.uid}>
              <span className="ranking-place">#{player.rank}</span>
              <span className="ranking-user">
                <Avatar photoURL={player.photoURL} name={player.displayName} small />
                <strong>{player.displayName}</strong>
              </span>
              <span>{t('Уровень {level}').replace('{level}', getPlayerLevel(player.xp))}</span>
              <span>{player.wins}</span>
              <strong>{player.xp.toLocaleString()} XP</strong>
            </div>
          ))}
          {loading && <p className="empty-state">{t('Загрузка рейтинга...')}</p>}
          {!loading && !error && filteredPlayers.length === 0 && (
            <p className="empty-state">{query ? t('Игроки не найдены.') : t('Пока нет игроков в рейтинге.')}</p>
          )}
          {(error || playerSyncError) && <p className="empty-state" role="alert">{t('Не удалось загрузить игроков. Проверьте правила Firestore.')}</p>}
        </div>
      </section>
    </section>
  )
}

export default Rating
