import { useEffect, useState } from 'react'
import { Pencil, ShieldCheck, Swords, Trophy } from 'lucide-react'
import Avatar from '../components/Avatar'
import PageHeader from '../components/PageHeader'
import { DuelHistory, ProgressChart, StreakRewards } from '../components/ProfileExtras'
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
import { isNameAllowed } from '../name-filter'
import { useToday } from '../useToday'

function Profile() {
  const { t } = useLanguage()
  const { user, updateDisplayName, updatePhotoURL, playerSyncError } = useAuth()
  const accountName = user.displayName || user.email?.split('@')[0] || t('Игрок')
  const [name, setName] = useState(accountName)
  const [draftName, setDraftName] = useState(name)
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const [profile, setProfile] = useState(null)
  const [players, setPlayers] = useState([])
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [photoSaved, setPhotoSaved] = useState(false)
  const [photoURLDraft, setPhotoURLDraft] = useState(user.photoURL || '')
  const [savingPhotoURL, setSavingPhotoURL] = useState(false)
  const [editingPhotoURL, setEditingPhotoURL] = useState(false)
  const [modes, setModes] = useState(defaultExerciseModes)
  const { todayKey } = useToday()

  useEffect(() => subscribeToExerciseModes(setModes, (error) => {
    console.error('Firestore exercise modes subscription failed:', error)
  }), [])

  useEffect(() => {
    Promise.resolve().then(() => setPhotoURLDraft(user.photoURL || ''))
  }, [user.photoURL])

  useEffect(() => subscribeToPlayerProfile(user.uid, setProfile, (error) => {
    console.error('Firestore player profile subscription failed:', error)
  }), [user.uid])

  useEffect(() => subscribeToLeaderboard(100, (nextPlayers) => {
    setPlayers(getVisibleLeaderboard(nextPlayers))
  }, (error) => {
    console.error('Firestore leaderboard subscription failed:', error)
    setPlayers(getVisibleLeaderboard([]))
  }), [])

  const level = getPlayerLevel(profile)
  const daily = getDailyProgress(profile, todayKey, modes.map((mode) => mode.id))
  const dailyDoneCount = daily.required.length - daily.remaining.length
  const dailyShare = daily.completed ? 1 : daily.required.length ? dailyDoneCount / daily.required.length : 0
  const wins = profile?.wins ?? 0
  const losses = profile?.losses ?? 0
  const matches = wins + losses
  const winRate = matches ? Math.round((wins / matches) * 100) : 0
  const playerIndex = players.findIndex((player) => player.uid === user.uid)
  const rank = playerIndex >= 0 ? `#${playerIndex + 1}` : players.length >= 100 ? '100+' : '—'

  const saveName = async (event) => {
    event.preventDefault()
    const newName = draftName.trim()
    if (!newName) return
    if (!isNameAllowed(newName)) {
      setSaveError(t('Такое имя нельзя использовать. Выберите другое.'))
      return
    }

    setSaving(true)
    setSaveError('')
    try {
      await updateDisplayName(newName)
      setName(newName)
      setEditing(false)
      setSaved(true)
    } catch (error) {
      console.error('Firebase player name update failed:', error)
      setSaveError(t('Не удалось сохранить имя. Проверьте подключение к Firebase.'))
    } finally {
      setSaving(false)
    }
  }

  const savePhotoURL = async (event) => {
    event.preventDefault()
    const photoURL = photoURLDraft.trim()
    if (!photoURL) return

    try {
      const parsedURL = new URL(photoURL)
      if (!['http:', 'https:'].includes(parsedURL.protocol)) {
        throw new Error('Invalid profile photo URL protocol.')
      }
      if (parsedURL.href.length > 2048) {
        throw new Error('Profile photo URL is too long.')
      }

      setSavingPhotoURL(true)
      setSaveError('')
      setPhotoSaved(false)
      await updatePhotoURL(parsedURL.href)
      setEditingPhotoURL(false)
      setPhotoSaved(true)
    } catch (error) {
      console.error('Firebase profile photo URL update failed:', error)
      setSaveError(t('Введите прямую ссылку на изображение (http или https).'))
    } finally {
      setSavingPhotoURL(false)
    }
  }

  return (
    <section className="content-page">
      <PageHeader eyebrow={t('ТВОЯ ИГРОВАЯ КАРТОЧКА')} title={t('Профиль')} description={t('Посмотри прогресс и настрой отображаемое имя.')} />
      <section className="profile-page-card">
        <Avatar photoURL={user.photoURL} name={name} level={level} />
        <div className="profile-page-info">
          {editing ? (
            <form className="profile-edit-form" onSubmit={saveName}>
              <label htmlFor="profile-name">{t('Имя игрока')}</label>
              <input id="profile-name" value={draftName} maxLength={20} onChange={(event) => setDraftName(event.target.value)} autoFocus />
              <button type="submit" disabled={saving}>{t(saving ? 'Подождите...' : 'Сохранить')}</button>
              <button type="button" className="subtle-button" onClick={() => { setEditing(false); setDraftName(name) }}>{t('Отмена')}</button>
            </form>
          ) : (
            <>
              <div className="profile-name-line">
                <h2>{name}</h2>
                <button
                  className="icon-action"
                  type="button"
                  aria-label={t('Изменить имя')}
                  onClick={() => {
                    setDraftName(name)
                    setEditing(true)
                    setSaved(false)
                    setSaveError('')
                  }}
                >
                  <Pencil size={16} />
                </button>
              </div>
              <p>{t('Уровень {level}').replace('{level}', level)}</p>
              {saved && <span className="saved-note" role="status">{t('Имя профиля сохранено')}</span>}
            </>
          )}
          {editingPhotoURL ? (
            <form className="profile-photo-url-form" onSubmit={savePhotoURL}>
              <label htmlFor="profile-photo-url">{t('Ссылка на фото профиля')}</label>
              <input
                id="profile-photo-url"
                type="url"
                value={photoURLDraft}
                maxLength={2048}
                placeholder="https://example.com/photo.jpg"
                onChange={(event) => {
                  setPhotoURLDraft(event.target.value)
                  setSaveError('')
                  setPhotoSaved(false)
                }}
                autoFocus
              />
              <button type="submit" disabled={savingPhotoURL}>
                {t(savingPhotoURL ? 'Подождите...' : 'Сохранить')}
              </button>
              <button
                type="button"
                className="subtle-button"
                onClick={() => {
                  setEditingPhotoURL(false)
                  setPhotoURLDraft(user.photoURL || '')
                  setSaveError('')
                }}
              >
                {t('Отмена')}
              </button>
            </form>
          ) : (
            <button
              className="subtle-button profile-photo-url-button"
              type="button"
              onClick={() => {
                setEditingPhotoURL(true)
                setSaveError('')
                setPhotoSaved(false)
              }}
            >
              {t('Указать ссылку')}
            </button>
          )}
          {photoSaved && <span className="saved-note" role="status">{t('Фото профиля обновлено')}</span>}
          {saveError && <p className="auth-error" role="alert">{saveError}</p>}
          {playerSyncError && <p className="auth-error" role="alert">{t('Не удалось сохранить профиль в Firebase. Проверьте правила Firestore.')}</p>}
        </div>
        <div className="profile-xp-block">
          <strong>
            {daily.completed
              ? t('Задание дня выполнено')
              : t('Задание дня: {done} / {total}').replace('{done}', dailyDoneCount).replace('{total}', daily.required.length)}
          </strong>
          <div className="progress"><i style={{ width: `${dailyShare * 100}%` }} /></div>
          <span>{t(daily.completed
            ? 'Новое задание — завтра'
            : 'Победи во всех упражнениях сегодня — получи +1 уровень')}</span>
        </div>
      </section>
      <div className="page-stats">
        <article className="page-stat"><Trophy /><span>{t('Место в рейтинге')}</span><strong>{rank}</strong></article>
        <article className="page-stat"><Swords /><span>{t('Победы')}</span><strong>{wins}</strong></article>
        <article className="page-stat"><ShieldCheck /><span>{t('Поражения')}</span><strong>{losses}</strong></article>
      </div>
      <section className="page-panel profile-summary">
        <h2>{t('Игровая статистика')}</h2>
        <p>{t('Сыграно матчей:')} {matches}. {t('Доля побед:')} {winRate}%.</p>
      </section>
      <ProgressChart uid={user.uid} />
      <StreakRewards uid={user.uid} profile={profile} todayKey={todayKey} />
      <DuelHistory uid={user.uid} modes={modes} />
    </section>
  )
}

export default Profile
