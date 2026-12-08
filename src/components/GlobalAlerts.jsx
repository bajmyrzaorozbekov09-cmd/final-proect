import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Megaphone, Swords, UserPlus, X } from 'lucide-react'
import Avatar from './Avatar'
import { useAuth } from '../auth-context.js'
import { declineDuelInvite, subscribeToDuelInvites } from '../duel-data'
import { defaultExerciseModes, subscribeToExerciseModes } from '../exercise-modes'
import { getDailyProgress, getDayKey, subscribeToPlayerProfile } from '../player-data'
import { applyInviteRef, subscribeToLatestAnnouncement } from '../social-data'
import { useLanguage } from '../useLanguage'

export const REMINDERS_KEY = 'nexus-reminders'
const REMINDER_HOUR = 18
const DISMISSED_KEY = 'nexus-dismissed-announcement'

const notify = (title, body) => {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  try {
    new Notification(title, { body, icon: '/icon-192.png', lang: document.documentElement.lang })
  } catch {
    // На некоторых телефонах уведомления доступны только через service worker — молча пропускаем.
  }
}

// Общие оповещения для всех страниц: объявление администратора, вызовы на дуэль
// и напоминание о задании дня (браузерное уведомление, пока сайт открыт).
function GlobalAlerts() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [announcement, setAnnouncement] = useState(null)
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED_KEY) || '')
  const [invites, setInvites] = useState([])
  const [profile, setProfile] = useState(null)
  const [modes, setModes] = useState(defaultExerciseModes)
  const seenInvitesRef = useRef(new Set())
  const [inviterName, setInviterName] = useState('')

  useEffect(() => {
    applyInviteRef(user)
      .then((name) => { if (name) setInviterName(name) })
      .catch((error) => console.error('Invite link handling failed:', error))
  }, [user])

  useEffect(() => subscribeToLatestAnnouncement(setAnnouncement, (error) => {
    console.error('Announcement subscription failed:', error)
  }), [])

  useEffect(() => subscribeToDuelInvites(user.uid, (next) => {
    setInvites(next)
    next.forEach((invite) => {
      if (seenInvitesRef.current.has(invite.code)) return
      seenInvitesRef.current.add(invite.code)
      if (document.hidden) notify('NEXUS BATTLE', t('{name} вызывает тебя на дуэль!').replace('{name}', invite.hostName))
    })
  }, (error) => {
    console.error('Duel invites subscription failed:', error)
  }), [user.uid, t])

  useEffect(() => subscribeToPlayerProfile(user.uid, setProfile, () => {}), [user.uid])
  useEffect(() => subscribeToExerciseModes(setModes, () => {}), [])

  // Напоминание: после 18:00, если задание дня не выполнено, — одно уведомление в день.
  useEffect(() => {
    const check = () => {
      if (localStorage.getItem(REMINDERS_KEY) !== 'on' || !profile) return
      const today = getDayKey()
      if (localStorage.getItem('nexus-reminded') === today || new Date().getHours() < REMINDER_HOUR) return
      const daily = getDailyProgress(profile, today, modes.map((mode) => mode.id))
      if (daily.completed || daily.required.length === 0) return
      localStorage.setItem('nexus-reminded', today)
      notify(
        t('Задание дня ещё не выполнено'),
        t('Осталось упражнений: {n}. Выполни всё до полуночи, чтобы не потерять ударный режим.').replace('{n}', daily.remaining.length),
      )
    }
    check()
    const timer = window.setInterval(check, 10 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [profile, modes, t])

  const modeTitle = (modeId) => modes.find((mode) => mode.id === modeId)?.title || modeId
  const showAnnouncement = announcement?.active && announcement.id !== dismissed

  if (!showAnnouncement && invites.length === 0 && !inviterName) return null

  return (
    <div className="global-alerts">
      {inviterName && (
        <div className="announcement-banner" role="status">
          <UserPlus size={18} />
          <p>{t('Заявка в друзья отправлена игроку {name}, который тебя пригласил!').replace('{name}', inviterName)}</p>
          <button type="button" aria-label={t('Закрыть')} onClick={() => setInviterName('')}><X size={16} /></button>
        </div>
      )}
      {showAnnouncement && (
        <div className="announcement-banner" role="status">
          <Megaphone size={18} />
          <p>{announcement.text}</p>
          <button
            type="button"
            aria-label={t('Скрыть объявление')}
            onClick={() => {
              localStorage.setItem(DISMISSED_KEY, announcement.id)
              setDismissed(announcement.id)
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {invites.map((invite) => (
        <div className="duel-invite-toast" role="alert" key={invite.code}>
          <Avatar photoURL={invite.hostPhoto} name={invite.hostName} small />
          <p>
            <b>{invite.hostName}</b> {t('вызывает тебя на дуэль')}: {modeTitle(invite.modeId)} · {invite.durationSeconds} {t('сек')}
          </p>
          <button type="button" className="accept" onClick={() => navigate(`/duel?duel=${invite.code}`)}>
            <Swords size={15} /> {t('Принять')}
          </button>
          <button type="button" onClick={() => declineDuelInvite(invite.code).catch(() => {})}>{t('Отклонить')}</button>
        </div>
      ))}
    </div>
  )
}

export default GlobalAlerts
