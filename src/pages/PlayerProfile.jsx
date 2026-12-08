import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Flag, Flame, ShieldCheck, Star, Swords, Trophy, UserPlus } from 'lucide-react'
import Avatar from '../components/Avatar'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../auth-context.js'
import { computeAchievements } from '../achievements'
import { getPlayerLevel, getStreak, subscribeToPlayer } from '../player-data'
import { sendFriendRequest, subscribeToFriendships } from '../social-data'
import { REPORT_REASONS, sendReport } from '../report-data'
import { useLanguage } from '../useLanguage'


function PlayerProfile() {
  const { t } = useLanguage()
  const { uid } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [player, setPlayer] = useState(undefined)
  const [links, setLinks] = useState([])
  const [reportOpen, setReportOpen] = useState(false)
  const [reason, setReason] = useState(REPORT_REASONS[0])
  const [comment, setComment] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => subscribeToPlayer(uid, setPlayer, () => setPlayer(null)), [uid])
  useEffect(() => subscribeToFriendships(user.uid, setLinks, () => setLinks([])), [user.uid])

  if (uid === user.uid) return <Navigate to="/profile" replace />
  if (player === undefined) return <section className="content-page"><p className="empty-state">{t('Загрузка...')}</p></section>
  if (player === null) {
    return (
      <section className="content-page">
        <p className="empty-state">{t('Игрок не найден.')}</p>
        <Link className="subtle-button" to="/rating"><ArrowLeft size={15} /> {t('К рейтингу')}</Link>
      </section>
    )
  }

  const level = getPlayerLevel(player)
  const link = links.find((item) => item.otherUid === uid)
  const achievements = computeAchievements(player).filter((item) => item.earned)
  const matches = (player.wins ?? 0) + (player.losses ?? 0)
  const winRate = matches ? Math.round(((player.wins ?? 0) / matches) * 100) : 0
  const streak = getStreak(player).days

  const addFriend = async () => {
    try {
      await sendFriendRequest(user, { uid, displayName: player.displayName, photoURL: player.photoURL })
      setNote(t('Заявка в друзья отправлена.'))
    } catch {
      setNote(t('Не получилось. Попробуйте ещё раз.'))
    }
  }

  const submitReport = async (event) => {
    event.preventDefault()
    try {
      await sendReport(user, { uid, displayName: player.displayName }, reason, comment)
      setReportOpen(false)
      setComment('')
      setNote(t('Жалоба отправлена. Администратор её рассмотрит.'))
    } catch {
      setNote(t('Вы уже отправляли жалобу на этого игрока.'))
    }
  }

  return (
    <section className="content-page">
      <PageHeader eyebrow={t('ПРОФИЛЬ ИГРОКА')} title={player.displayName} description={t('Статистика и награды игрока.')} />
      <section className="profile-page-card public-profile-card">
        <Avatar photoURL={player.photoURL} name={player.displayName} level={level} />
        <div className="profile-page-info">
          <h2>{player.displayName}</h2>
          <p>{t('Уровень {level}').replace('{level}', level)} · {(player.xp ?? 0).toLocaleString()} XP</p>
          {streak > 0 && <span className="public-streak"><Flame size={14} /> {t('Ударный режим')}: {streak}</span>}
        </div>
        <div className="public-actions">
          {link?.status === 'accepted' ? (
            <button type="button" className="friend-add-button" onClick={() => navigate(`/duel?invite=${encodeURIComponent(uid)}&name=${encodeURIComponent(player.displayName || '')}`)}>
              <Swords size={15} /> {t('Вызвать на дуэль')}
            </button>
          ) : link ? (
            <span className="subtle-button">{t('Заявка отправлена')}</span>
          ) : (
            <button type="button" className="friend-add-button" onClick={addFriend}><UserPlus size={15} /> {t('Добавить в друзья')}</button>
          )}
          <button type="button" className="subtle-button" onClick={() => setReportOpen((value) => !value)}><Flag size={15} /> {t('Пожаловаться')}</button>
        </div>
      </section>
      {note && <p className="settings-note" role="status">{note}</p>}
      {reportOpen && (
        <form className="page-panel report-form" onSubmit={submitReport}>
          <h2><Flag size={16} /> {t('Жалоба на игрока')}</h2>
          <label>{t('Причина')}
            <select value={reason} onChange={(event) => setReason(event.target.value)}>
              {REPORT_REASONS.map((item) => <option key={item} value={item}>{t(item)}</option>)}
            </select>
          </label>
          <label>{t('Комментарий (необязательно)')}
            <textarea rows={3} maxLength={300} value={comment} onChange={(event) => setComment(event.target.value)} />
          </label>
          <div className="report-actions">
            <button type="submit" className="friend-add-button">{t('Отправить')}</button>
            <button type="button" className="subtle-button" onClick={() => setReportOpen(false)}>{t('Отмена')}</button>
          </div>
        </form>
      )}
      <div className="page-stats">
        <article className="page-stat"><Trophy /><span>{t('Победы')}</span><strong>{player.wins ?? 0}</strong></article>
        <article className="page-stat"><ShieldCheck /><span>{t('Поражения')}</span><strong>{player.losses ?? 0}</strong></article>
        <article className="page-stat"><Swords /><span>{t('Доля побед:')}</span><strong>{winRate}%</strong></article>
      </div>
      <section className="page-panel profile-summary">
        <h2><Star size={18} /> {t('Достижения')} · {achievements.length}</h2>
        {achievements.length === 0 ? <p>{t('Пока нет достижений.')}</p> : (
          <div className="public-achievements">
            {achievements.map(({ id, title, icon: Icon, color }) => (
              <span key={id} className={`public-achievement ${color}`}><Icon size={16} /> {t(title)}</span>
            ))}
          </div>
        )}
      </section>
    </section>
  )
}


export default PlayerProfile
