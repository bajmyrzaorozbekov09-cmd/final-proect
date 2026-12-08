import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Activity, Check, Copy, Link2, Search, Send, Share2, Swords, UserMinus, UserPlus, UsersRound, X } from 'lucide-react'
import Avatar from '../components/Avatar'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../auth-context.js'
import { getPlayerLevel, subscribeToFriendsFeed, subscribeToLeaderboard } from '../player-data'
import {
  acceptFriendRequest,
  getInviteLink,
  removeFriendship,
  sendFriendRequest,
  subscribeToFriendships,
} from '../social-data'
import { useLanguage } from '../useLanguage'

function Friends() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [players, setPlayers] = useState([])
  const [links, setLinks] = useState([])
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  useEffect(() => subscribeToLeaderboard(200, setPlayers, (subscriptionError) => {
    console.error('Players subscription failed:', subscriptionError)
  }), [])

  useEffect(() => subscribeToFriendships(user.uid, setLinks, (subscriptionError) => {
    console.error('Friendships subscription failed:', subscriptionError)
    setError(t('Не удалось загрузить друзей.'))
  }), [user.uid, t])

  const friendIdsKey = links.filter((link) => link.status === 'accepted').map((link) => link.otherUid).sort().join(',')
  const [feed, setFeed] = useState([])
  useEffect(() => subscribeToFriendsFeed(friendIdsKey ? friendIdsKey.split(',') : [], setFeed, (feedError) => {
    console.error('Friends feed failed:', feedError)
  }), [friendIdsKey])

  const playersById = useMemo(() => new Map(players.map((player) => [player.uid, player])), [players])
  const linkedIds = new Set(links.map((link) => link.otherUid))
  const needle = query.trim().toLocaleLowerCase()
  const matches = (name) => !needle || String(name || '').toLocaleLowerCase().includes(needle)

  const friends = links.filter((link) => link.status === 'accepted' && matches(link.otherName))
  const incoming = links.filter((link) => link.status === 'pending' && !link.outgoing)
  const outgoing = links.filter((link) => link.status === 'pending' && link.outgoing)
  const suggestions = players
    .filter((player) => player.uid !== user.uid && !linkedIds.has(player.uid) && matches(player.displayName))
    .slice(0, needle ? 20 : 6)

  const run = async (key, action) => {
    setBusy(key)
    setError('')
    try {
      await action()
    } catch (actionError) {
      console.error('Friend action failed:', actionError)
      setError(t('Не получилось. Попробуйте ещё раз.'))
    } finally {
      setBusy('')
    }
  }

  const describe = (uid) => {
    const player = playersById.get(uid)
    return player
      ? `${t('Уровень {level}').replace('{level}', getPlayerLevel(player))} · ${player.xp.toLocaleString()} XP`
      : t('Игрок')
  }

  const inviteLink = getInviteLink(user.uid)
  const inviteText = t('Давай тренироваться вместе в Nexus Battle! Регистрируйся по ссылке:')
  const [copied, setCopied] = useState(false)
  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink)
    } catch {
      window.prompt(t('Скопируйте ссылку'), inviteLink)
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  const shareInvite = () => navigator.share({ title: 'Nexus Battle', text: inviteText, url: inviteLink }).catch(() => {})
  const encoded = encodeURIComponent(inviteLink)
  const encodedText = encodeURIComponent(inviteText)

  const challenge = (link) => navigate(`/duel?invite=${encodeURIComponent(link.otherUid)}&name=${encodeURIComponent(link.otherName || '')}`)

  return (
    <section className="content-page">
      <PageHeader eyebrow={t('ИГРАЙ ВМЕСТЕ')} title={t('Друзья')} description={t('Добавляй игроков в друзья и вызывай их на дуэль.')}>
        <span className="friends-count"><UsersRound size={17} /> {t('Друзей: {count}').replace('{count}', links.filter((link) => link.status === 'accepted').length)}</span>
      </PageHeader>
      <label className="page-search friends-search">
        <Search size={16} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('Поиск игроков по имени')} />
      </label>
      {error && <p className="auth-error" role="alert">{error}</p>}

      <section className="page-panel invite-panel">
        <div className="invite-panel-copy">
          <h2><UserPlus size={18} /> {t('Пригласить друга')}</h2>
          <p>{t('Отправь ссылку другу. Когда он зарегистрируется, тебе придёт его заявка в друзья — останется только принять.')}</p>
        </div>
        <div className="invite-link-row">
          <span className="invite-link"><Link2 size={15} /><input readOnly value={inviteLink} onFocus={(event) => event.target.select()} aria-label={t('Ссылка-приглашение')} /></span>
          <button type="button" className="friend-add-button" onClick={copyInvite}><Copy size={15} /> {t(copied ? 'Ссылка скопирована' : 'Скопировать ссылку')}</button>
        </div>
        <div className="invite-share">
          {typeof navigator.share === 'function' && (
            <button type="button" className="subtle-button" onClick={shareInvite}><Share2 size={15} /> {t('Поделиться')}</button>
          )}
          <a className="subtle-button" href={`https://t.me/share/url?url=${encoded}&text=${encodedText}`} target="_blank" rel="noreferrer"><Send size={15} /> Telegram</a>
          <a className="subtle-button" href={`https://wa.me/?text=${encodedText}%20${encoded}`} target="_blank" rel="noreferrer">WhatsApp</a>
        </div>
      </section>

      {incoming.length > 0 && (
        <section className="page-panel">
          <div className="page-panel-heading"><h2>{t('Заявки в друзья')}</h2><span>{incoming.length}</span></div>
          <div className="friend-list">
            {incoming.map((link) => (
              <article className="friend-row" key={link.id}>
                <Avatar photoURL={link.otherPhoto} name={link.otherName} small />
                <div className="friend-details"><strong>{link.otherName}</strong><span>{describe(link.otherUid)}</span></div>
                <div className="friend-actions">
                  <button type="button" className="friend-add-button" disabled={busy === link.id} onClick={() => run(link.id, () => acceptFriendRequest(link.id))}><Check size={15} /> {t('Принять')}</button>
                  <button type="button" className="subtle-button" disabled={busy === link.id} onClick={() => run(link.id, () => removeFriendship(link.id))}><X size={15} /> {t('Отклонить')}</button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {friendIdsKey && (
        <section className="page-panel friends-feed">
          <div className="page-panel-heading"><h2><Activity size={17} /> {t('Лента друзей')}</h2></div>
          {feed.length === 0 ? <p className="empty-state">{t('Друзья пока не тренировались.')}</p> : (
            <ul>
              {feed.slice(0, 10).map((item) => {
                const friend = links.find((link) => link.otherUid === item.uid)
                const when = item.createdAt?.toMillis?.()
                return (
                  <li key={item.id}>
                    <Avatar photoURL={friend?.otherPhoto} name={friend?.otherName} small />
                    <span>
                      <Link to={`/player/${item.uid}`} className="player-link"><strong>{friend?.otherName || t('Игрок')}</strong></Link>{' '}
                      {t('сделал(а)')} <b>{item.repetitions ?? 0} {t(item.resultUnit || '')}</b> — {t(item.exerciseTitle)} {item.outcome === 'win' ? '🔥' : '💪'}
                    </span>
                    <small>{when ? new Date(when).toLocaleString(document.documentElement.lang || 'ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</small>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      <section className="page-panel">
        <div className="page-panel-heading"><h2>{t('Мои друзья')}</h2><span>{friends.length}</span></div>
        <div className="friend-list">
          {friends.map((link) => (
            <article className="friend-row" key={link.id}>
              <Avatar photoURL={link.otherPhoto || playersById.get(link.otherUid)?.photoURL} name={link.otherName} small />
              <div className="friend-details"><strong>{playersById.get(link.otherUid)?.displayName || link.otherName}</strong><span>{describe(link.otherUid)}</span></div>
              <div className="friend-actions">
                <button type="button" className="friend-add-button" onClick={() => challenge(link)}><Swords size={15} /> {t('Вызвать на дуэль')}</button>
                <button type="button" className="subtle-button" aria-label={t('Удалить из друзей')} title={t('Удалить из друзей')} disabled={busy === link.id} onClick={() => run(link.id, () => removeFriendship(link.id))}><UserMinus size={15} /></button>
              </div>
            </article>
          ))}
          {friends.length === 0 && <p className="empty-state">{t(needle ? 'Друзья не найдены.' : 'Пока нет друзей. Найдите игроков ниже и отправьте заявку.')}</p>}
        </div>
      </section>

      {outgoing.length > 0 && (
        <section className="page-panel">
          <div className="page-panel-heading"><h2>{t('Отправленные заявки')}</h2><span>{outgoing.length}</span></div>
          <div className="friend-list">
            {outgoing.map((link) => (
              <article className="friend-row" key={link.id}>
                <Avatar photoURL={link.otherPhoto} name={link.otherName} small />
                <div className="friend-details"><strong>{link.otherName}</strong><span>{t('Ждёт ответа')}</span></div>
                <button type="button" className="subtle-button" disabled={busy === link.id} onClick={() => run(link.id, () => removeFriendship(link.id))}>{t('Отменить')}</button>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="page-panel">
        <div className="page-panel-heading"><h2>{t(needle ? 'Найденные игроки' : 'Может быть интересно')}</h2></div>
        <div className="friend-list">
          {suggestions.map((player) => (
            <article className="friend-row" key={player.uid}>
              <Avatar photoURL={player.photoURL} name={player.displayName} small />
              <div className="friend-details"><Link to={`/player/${player.uid}`} className="player-link"><strong>{player.displayName}</strong></Link><span>{describe(player.uid)}</span></div>
              <button type="button" className="friend-add-button" disabled={busy === player.uid} onClick={() => run(player.uid, () => sendFriendRequest(user, player))}>
                <UserPlus size={15} /> {t('Добавить')}
              </button>
            </article>
          ))}
          {suggestions.length === 0 && <p className="empty-state">{t(needle ? 'Игроки не найдены.' : 'Новых рекомендаций нет.')}</p>}
        </div>
      </section>
    </section>
  )
}

export default Friends
