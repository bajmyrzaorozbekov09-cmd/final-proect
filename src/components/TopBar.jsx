import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronRight, Search, ArrowLeft } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import Avatar from './Avatar'
import { useAuth } from '../auth-context.js'
import {
  getPlayerLevel,
  getVisibleLeaderboard,
  subscribeToLeaderboard,
  subscribeToPlayerProfile,
} from '../player-data'
import { useLanguage } from '../useLanguage'

function TopBar() {
  const [query, setQuery] = useState('')
  const [notifications, setNotifications] = useState(3)
  const [accountOpen, setAccountOpen] = useState(false)
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [playerProfile, setPlayerProfile] = useState(null)
  const [leaderboardPlayers, setLeaderboardPlayers] = useState([])
  const actionsRef = useRef(null)
  const { t } = useLanguage()
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const displayName = user.displayName || user.email?.split('@')[0] || t('Игрок')
  const xp = playerProfile?.xp ?? 0
  const playerIndex = leaderboardPlayers.findIndex((player) => player.uid === user.uid)
  const rank = playerIndex >= 0 ? `#${playerIndex + 1}` : leaderboardPlayers.length >= 100 ? '100+' : '—'
  const searchResults = query.trim()
    ? leaderboardPlayers.filter((player) => player.displayName.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    : []

  useEffect(() => subscribeToPlayerProfile(user.uid, setPlayerProfile, (error) => {
    console.error('Firestore player profile subscription failed:', error)
  }), [user.uid])

  useEffect(() => subscribeToLeaderboard(100, (nextPlayers) => {
    setLeaderboardPlayers(getVisibleLeaderboard(nextPlayers))
  }, (error) => {
    console.error('Firestore leaderboard subscription failed:', error)
    setLeaderboardPlayers(getVisibleLeaderboard([]))
  }), [])

  useEffect(() => {
    const closePopovers = (event) => {
      if (event.type === 'pointerdown' && actionsRef.current?.contains(event.target)) return
      setAccountOpen(false)
      setNotificationOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setAccountOpen(false)
        setNotificationOpen(false)
      }
    }

    document.addEventListener('pointerdown', closePopovers)
    document.addEventListener('keydown', closeOnEscape)

    return () => {
      document.removeEventListener('pointerdown', closePopovers)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [])

  return (
    <header className={`topbar ${location.pathname !== '/' ? 'with-mobile-back' : ''}`}>
      {location.pathname !== '/' && (
        <button
          className="mobile-back"
          type="button"
          aria-label={t('Назад')}
          onClick={() => navigate(window.history.state?.idx > 0 && location.key !== 'default' ? -1 : '/')}
        >
          <ArrowLeft size={20} />
        </button>
      )}
      <label className="search">
        <Search size={18} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('Поиск игроков...')}
          aria-label={t('Поиск игроков')}
        />
      </label>
      {searchResults.length > 0 && (
        <div className="search-results">
          {searchResults.map((player) => (
            <button type="button" key={player.uid} onClick={() => setQuery(player.displayName)}>
              <Avatar photoURL={player.photoURL} name={player.displayName} small />
              <span>{player.displayName}</span>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
      )}
      <div className="topbar-actions" ref={actionsRef}>
        <button
          className="notification"
          type="button"
          aria-label={t('Уведомления')}
          onClick={() => {
            setNotifications(0)
            setNotificationOpen((current) => !current)
          }}
        >
          <Bell size={20} />
          {notifications > 0 && <b>{notifications}</b>}
        </button>
        {notificationOpen && (
          <div className="topbar-popover notifications-popover">
            <strong>{t('Уведомления')}</strong>
            <span>{t('Новых уведомлений нет')}</span>
          </div>
        )}
        <button className="account" type="button" aria-expanded={accountOpen} onClick={() => setAccountOpen((current) => !current)}>
          <Avatar photoURL={user.photoURL} name={displayName} />
          <div><strong>{displayName}</strong><span>{t('Уровень {level}').replace('{level}', getPlayerLevel(xp))}</span></div>
          <ChevronRight size={16} />
        </button>
        {accountOpen && (
          <div className="topbar-popover account-popover profile-popover">
            <div className="profile-popover-header">
              <Avatar photoURL={user.photoURL} name={displayName} />
              <div><strong>{displayName}</strong><span>{user.email || ''}</span></div>
            </div>
            <div className="profile-popover-level">
              <span>{t('Уровень {level}').replace('{level}', getPlayerLevel(xp))}</span>
              <strong>{xp.toLocaleString()} XP</strong>
              <div className="progress"><i style={{ width: `${(xp % 1500 / 1500) * 100}%` }} /></div>
            </div>
            <div className="profile-popover-stats">
              <span>{t('Рейтинг')} <b>{rank}</b></span>
              <span>{t('Победы')} <b>{playerProfile?.wins ?? 0}</b></span>
              <span>{t('Поражения')} <b>{playerProfile?.losses ?? 0}</b></span>
            </div>
            <button type="button" onClick={() => { setAccountOpen(false); navigate('/profile') }}>
              {t('Открыть профиль')}
            </button>
          </div>
        )}
      </div>
    </header>
  )
}

export default TopBar
