import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, ChevronRight, Gift, Lightbulb, Swords, Target, UserPlus, UsersRound } from 'lucide-react'
import Avatar from './Avatar'
import { claimWeeklyChallenge, getDayKey, getWeeklyChallenge, getWeekXp, subscribeToWeeklyLeaderboard } from '../player-data'
import { defaultExerciseModes } from '../exercise-modes'
import { subscribeToFriendships } from '../social-data'
import { useLanguage } from '../useLanguage'

export function FriendsWidget({ uid }) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [links, setLinks] = useState(null)

  useEffect(() => subscribeToFriendships(uid, setLinks, (error) => {
    console.error('Friendships subscription failed:', error)
    setLinks([])
  }), [uid])

  const friends = (links || []).filter((link) => link.status === 'accepted')
  const incoming = (links || []).filter((link) => link.status === 'pending' && !link.outgoing).length

  return (
    <section className="panel side-widget">
      <div className="panel-heading">
        <h2><UsersRound /> {t('Друзья')}</h2>
        <button type="button" onClick={() => navigate('/friends')}>{t('Все')} <ChevronRight /></button>
      </div>
      {incoming > 0 && (
        <button type="button" className="side-notice" onClick={() => navigate('/friends')}>
          <UserPlus size={14} /> {t('Новых заявок: {n}').replace('{n}', incoming)}
        </button>
      )}
      {links === null ? <p className="empty-state">{t('Загрузка...')}</p> : friends.length === 0 ? (
        <div className="side-empty">
          <p>{t('Тренироваться с друзьями веселее!')}</p>
          <button type="button" className="side-button" onClick={() => navigate('/friends')}><UserPlus size={14} /> {t('Пригласить друга')}</button>
        </div>
      ) : (
        <ul className="side-friends">
          {friends.slice(0, 4).map((link) => (
            <li key={link.id}>
              <Avatar photoURL={link.otherPhoto} name={link.otherName} small />
              <strong>{link.otherName}</strong>
              <button
                type="button"
                aria-label={t('Вызвать на дуэль')}
                title={t('Вызвать на дуэль')}
                onClick={() => navigate(`/duel?invite=${encodeURIComponent(link.otherUid)}&name=${encodeURIComponent(link.otherName || '')}`)}
              >
                <Swords size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function WeeklyWidget({ uid, profile }) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [players, setPlayers] = useState(null)

  useEffect(() => subscribeToWeeklyLeaderboard(3, (next) => {
    setPlayers(next.filter((player) => getWeekXp(player) > 0))
  }, (error) => {
    console.error('Weekly leaderboard failed:', error)
    setPlayers([])
  }), [])

  const myXp = getWeekXp(profile)
  const medals = ['gold', 'silver', 'bronze']

  return (
    <section className="panel side-widget">
      <div className="panel-heading">
        <h2><CalendarDays /> {t('Лидеры недели')}</h2>
        <button type="button" onClick={() => navigate('/rating')}>{t('Все')} <ChevronRight /></button>
      </div>
      {players === null ? <p className="empty-state">{t('Загрузка...')}</p> : players.length === 0 ? (
        <p className="empty-state">{t('На этой неделе ещё никто не играл. Будь первым!')}</p>
      ) : (
        <ol className="side-weekly">
          {players.map((player, index) => (
            <li key={player.uid} className={player.uid === uid ? 'me' : ''}>
              <span className={`medal ${medals[index]}`}>{index + 1}</span>
              <Avatar photoURL={player.photoURL} name={player.displayName} small />
              <strong>{player.displayName}</strong>
              <b>{getWeekXp(player)} XP</b>
            </li>
          ))}
        </ol>
      )}
      <div className="side-my-week">{t('Твой опыт за неделю')}: <b>{myXp} XP</b></div>
    </section>
  )
}

const TIPS = [
  'Держи спину прямой во время отжиманий — так засчитывается каждое повторение.',
  'Перед тренировкой сделай короткую разминку 2–3 минуты.',
  'В приседании опускайся до параллели бёдер с полом.',
  'В планке не поднимай таз — тело должно быть прямой линией.',
  'Пей воду: даже лёгкое обезвоживание снижает выносливость.',
  'Встань так, чтобы камера видела тебя от шеи до колен.',
  'Сон 7–9 часов помогает мышцам восстанавливаться.',
  'Дыши ровно: выдох на усилии, вдох при расслаблении.',
  'Лучше меньше повторений, но с правильной техникой.',
  'Каждый день без пропусков — и ударный режим принесёт награды!',
]

export function TipWidget() {
  const { t } = useLanguage()
  const dayIndex = Math.floor(new Date(`${getDayKey()}T12:00:00`).getTime() / 86400000)
  const tip = TIPS[dayIndex % TIPS.length]

  return (
    <section className="panel side-widget tip-widget">
      <div className="panel-heading"><h2><Lightbulb /> {t('Совет дня')}</h2></div>
      <p>{t(tip)}</p>
    </section>
  )
}

export function WeeklyChallengeWidget({ uid, profile }) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const challenge = getWeeklyChallenge(profile)
  const mode = defaultExerciseModes.find((item) => item.id === challenge.modeId)
  const share = challenge.progress / challenge.target

  const claim = async () => {
    setBusy(true)
    try {
      await claimWeeklyChallenge(uid)
      setMessage(t('Награда получена: +{xp} XP').replace('{xp}', challenge.xp))
    } catch (error) {
      console.error('Weekly challenge claim failed:', error)
      setMessage(t('Не удалось получить награду. Попробуйте ещё раз.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={`panel side-widget weekly-challenge ${challenge.completed ? 'complete' : ''}`}>
      <div className="panel-heading"><h2><Target /> {t('Задание недели')}</h2><span className="weekly-reward">+{challenge.xp} XP</span></div>
      <div className="weekly-challenge-body">
        <strong>{t('{mode}: {n} {unit} за неделю').replace('{mode}', t(mode?.title || '')).replace('{n}', challenge.target).replace('{unit}', t(mode?.unit || ''))}</strong>
        <div className="weekly-bar"><i style={{ width: `${share * 100}%` }} /></div>
        <span>{challenge.progress} / {challenge.target}</span>
        {challenge.claimed ? <em className="weekly-done">✓ {t('Награда получена')}</em> : challenge.completed ? (
          <button type="button" className="side-button" disabled={busy} onClick={claim}><Gift size={14} /> {t('Забрать')}</button>
        ) : null}
        {message && <small role="status">{message}</small>}
      </div>
    </section>
  )
}
