import { useEffect, useRef, useState } from 'react'
import { Bell, ChevronRight, Search, ArrowLeft } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import Avatar from './Avatar'
import { useAuth } from '../auth-context.js'
import { defaultExerciseModes, subscribeToExerciseModes } from '../exercise-modes'
import {
  getDailyProgress,
  getPlayerLevel,
  getVisibleLeaderboard,
  subscribeToLeaderboard,
  subscribeToPlayerProfile,
} from '../player-data'
import { useLanguage } from '../useLanguage'
import { useToday } from '../useToday'

function TopBar() {
  const [query, setQuery] = useState('')
  const [modes, setModes] = useState(defaultExerciseModes)
  const [seenReminderKey, setSeenReminderKey] = useState('')
  const [accountOpen, setAccountOpen] = useState(false)
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [playerProfile, setPlayerProfile] = useState(null)
  const [leaderboardPlayers, setLeaderboardPlayers] = useState([])
  const [scrolled, setScrolled] = useState(false)
  const actionsRef = useRef(null)
  const { t } = useLanguage()
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const displayName = user.displayName || user.email?.split('@')[0] || t('Игрок')
  const xp = playerProfile?.xp ?? 0
  const level = getPlayerLevel(playerProfile)
  const { todayKey, minutesLeft } = useToday()
  const daily = getDailyProgress(playerProfile, todayKey, modes.map((mode) => mode.id))
  const dailyDoneCount = daily.required.length - daily.remaining.length
  const remainingTitles = modes.filter((mode) => daily.remaining.includes(mode.id)).map((mode) => mode.title)
  // Напоминание считается новым, пока игрок не открыл уведомления при текущем прогрессе.
  const reminderKey = daily.completed ? '' : `${todayKey}:${daily.remaining.join(',')}`
  const notifications = reminderKey && reminderKey !== seenReminderKey ? daily.remaining.length : 0
  const playerIndex = leaderboardPlayers.findIndex((player) => player.uid === user.uid)
  const rank = playerIndex >= 0 ? `#${playerIndex + 1}` : leaderboardPlayers.length >= 100 ? '100+' : '—'
  const searchResults = query.trim()
    ? leaderboardPlayers.filter((player) => player.displayName.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    : []

  useEffect(() => {
    const updateScrollState = () => setScrolled(window.scrollY > 8)
    updateScrollState()
    window.addEventListener('scroll', updateScrollState, { passive: true })
    return () => window.removeEventListener('scroll', updateScrollState)
  }, [])

  useEffect(() => subscribeToPlayerProfile(user.uid, setPlayerProfile, (error) => {
    console.error('Firestore player profile subscription failed:', error)
  }), [user.uid])

  useEffect(() => subscribeToExerciseModes(setModes, (error) => {
    console.error('Firestore exercise modes subscription failed:', error)
  }), [])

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
    <header className={`topbar ${location.pathname !== '/' ? 'with-mobile-back' : ''} ${scrolled ? 'is-scrolled' : ''}`}>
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
            setSeenReminderKey(reminderKey)
            setNotificationOpen((current) => !current)
          }}
        >
          <Bell size={20} />
          {notifications > 0 && <b>{notifications}</b>}
        </button>
        {notificationOpen && (
          <div className="topbar-popover notifications-popover">
            <strong>{t('Уведомления')}</strong>
            {daily.required.length === 0 ? (
              <span>{t('Новых уведомлений нет')}</span>
            ) : daily.completed ? (
              <span>✅ {t('Задание дня выполнено! Уровень {level}. Новое задание — завтра.').replace('{level}', level)}</span>
            ) : (
              <>
                <span>
                  ⚠️ {t('Задание дня: {done} / {total}').replace('{done}', dailyDoneCount).replace('{total}', daily.required.length)}.{' '}
                  {t('Осталось: {list}.').replace('{list}', remainingTitles.join(', '))}
                </span>
                <span>
                  {t('Победи во всех упражнениях до конца дня ({time}), чтобы получить уровень {level}.')
                    .replace('{time}', minutesLeft >= 60
                      ? t('{h} ч {m} мин').replace('{h}', Math.floor(minutesLeft / 60)).replace('{m}', minutesLeft % 60)
                      : t('{m} мин').replace('{m}', minutesLeft))
                    .replace('{level}', level + 1)}
                </span>
                {location.pathname !== '/' && (
                  <button type="button" onClick={() => { setNotificationOpen(false); navigate('/') }}>{t('К заданию')}</button>
                )}
              </>
            )}
          </div>
        )}
        <button className="account" type="button" aria-expanded={accountOpen} onClick={() => setAccountOpen((current) => !current)}>
          <Avatar photoURL={user.photoURL} name={displayName} />
          <div><strong>{displayName}</strong><span>{t('Уровень {level}').replace('{level}', level)}</span></div>
          <ChevronRight size={16} />
        </button>
        {accountOpen && (
          <div className="topbar-popover account-popover profile-popover">
            <div className="profile-popover-header">
              <Avatar photoURL={user.photoURL} name={displayName} />
              <div><strong>{displayName}</strong><span>{user.email || ''}</span></div>
            </div>
            <div className="profile-popover-level">
              <span>{t('Уровень {level}').replace('{level}', level)}</span>
              <strong>{xp.toLocaleString()} XP</strong>
              <div className="progress" title={t('Задание дня')}>
                <i style={{ width: `${(daily.completed ? 1 : daily.required.length ? dailyDoneCount / daily.required.length : 0) * 100}%` }} />
              </div>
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
