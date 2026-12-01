import { useState } from 'react'
import { Search, UserPlus, UsersRound } from 'lucide-react'
import Avatar from '../components/Avatar'
import PageHeader from '../components/PageHeader'
import { useLanguage } from '../useLanguage'

const initialFriends = [
  { name: 'ShadowKing', level: 45, online: true, color: 'coral' },
  { name: 'ProGamer', level: 42, online: true, color: 'cyan' },
  { name: 'Dreamer', level: 38, online: false, color: 'violet' },
]
const suggestions = [
  { name: 'NexusMaster', level: 40, online: true, color: 'pink' },
  { name: 'PixelLegend', level: 36, online: false, color: 'blue' },
]

function Friends() {
  const { t } = useLanguage()
  const [friends, setFriends] = useState(initialFriends)
  const [query, setQuery] = useState('')
  const friendNames = new Set(friends.map((friend) => friend.name))
  const visibleFriends = friends.filter((friend) => friend.name.toLowerCase().includes(query.toLowerCase()))
  const visibleSuggestions = suggestions.filter((friend) => (
    !friendNames.has(friend.name) && friend.name.toLowerCase().includes(query.toLowerCase())
  ))

  const addFriend = (friend) => setFriends((current) => [...current, friend])
  const removeFriend = (name) => setFriends((current) => current.filter((friend) => friend.name !== name))

  return (
    <section className="content-page">
      <PageHeader eyebrow={t('ИГРАЙ ВМЕСТЕ')} title={t('Друзья')} description={t('Находи игроков и приглашай их в свои матчи.')}>
        <span className="friends-count"><UsersRound size={17} /> {t('{count} друга').replace('{count}', friends.length)}</span>
      </PageHeader>
      <label className="page-search friends-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('Поиск друзей')} /></label>
      <section className="page-panel">
        <div className="page-panel-heading"><h2>{t('Мои друзья')}</h2><span>{t('{count} игрока').replace('{count}', visibleFriends.length)}</span></div>
        <div className="friend-list">
          {visibleFriends.map((friend) => (
            <article className="friend-row" key={friend.name}>
              <div className="friend-avatar"><Avatar color={friend.color} small /><i className={friend.online ? 'online' : ''} /></div>
              <div className="friend-details"><strong>{friend.name}</strong><span>{t('Уровень {level}').replace('{level}', friend.level)} · {t(friend.online ? 'В сети' : 'Не в сети')}</span></div>
              <button type="button" className="subtle-button" onClick={() => removeFriend(friend.name)}>{t('Удалить')}</button>
            </article>
          ))}
          {visibleFriends.length === 0 && <p className="empty-state">{t('Друзья не найдены.')}</p>}
        </div>
      </section>
      <section className="page-panel">
        <div className="page-panel-heading"><h2>{t('Может быть интересно')}</h2></div>
        <div className="friend-list">
          {visibleSuggestions.map((friend) => (
            <article className="friend-row" key={friend.name}>
              <Avatar color={friend.color} small />
              <div className="friend-details"><strong>{friend.name}</strong><span>{t('Уровень {level}').replace('{level}', friend.level)}</span></div>
              <button type="button" className="friend-add-button" onClick={() => addFriend(friend)}><UserPlus size={15} /> {t('Добавить')}</button>
            </article>
          ))}
          {visibleSuggestions.length === 0 && <p className="empty-state">{t('Новых рекомендаций нет.')}</p>}
        </div>
      </section>
    </section>
  )
}

export default Friends
