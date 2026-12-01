import { useCallback, useEffect, useMemo, useState } from 'react'
import { Ban, Check, ClipboardList, Dumbbell, RefreshCw, Save, Search, Shield, Users } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import {
  getAdminDashboard,
  saveAdminGameMode,
  setAdminAccountDisabled,
  updateAdminPlayer,
} from '../admin-api'
import { defaultExerciseModes } from '../exercise-modes'
import { useLanguage } from '../useLanguage'

function Admin() {
  const { t } = useLanguage()
  const [users, setUsers] = useState([])
  const [modes, setModes] = useState(defaultExerciseModes)
  const [audit, setAudit] = useState([])
  const [totalPlayers, setTotalPlayers] = useState(0)
  const [nextPageToken, setNextPageToken] = useState(null)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyAction, setBusyAction] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const applyDashboard = useCallback((data, pageToken) => {
    setUsers((current) => pageToken ? [...current, ...data.users] : data.users)
    setTotalPlayers(data.totalPlayers)
    setNextPageToken(data.nextPageToken)
    setModes(defaultExerciseModes.map((mode) => ({
      ...mode,
      ...data.modes.find((storedMode) => storedMode.id === mode.id),
    })))
    setAudit(data.audit)
  }, [])

  const refresh = useCallback(async (pageToken) => {
    setLoading(true)
    setError('')
    try {
      const data = await getAdminDashboard(pageToken)
      applyDashboard(data, pageToken)
    } catch (requestError) {
      console.error('Admin dashboard load failed:', requestError)
      setError(requestError.message || t('Не удалось загрузить данные панели.'))
    } finally {
      setLoading(false)
    }
  }, [applyDashboard, t])

  useEffect(() => {
    let active = true
    getAdminDashboard()
      .then((data) => {
        if (active) applyDashboard(data)
      })
      .catch((requestError) => {
        if (!active) return
        console.error('Admin dashboard load failed:', requestError)
        setError(requestError.message || t('Не удалось загрузить данные панели.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [applyDashboard, t])

  const filteredUsers = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase()
    if (!needle) return users
    return users.filter((user) => (
      user.displayName.toLocaleLowerCase().includes(needle)
      || user.email.toLocaleLowerCase().includes(needle)
      || user.uid.toLocaleLowerCase().includes(needle)
    ))
  }, [search, users])

  const savePlayer = async (event, user) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const playerStats = {
      uid: user.uid,
      xp: Number(formData.get('xp')),
      wins: Number(formData.get('wins')),
      losses: Number(formData.get('losses')),
    }

    setBusyAction(`player:${user.uid}`)
    setError('')
    setNotice('')
    try {
      await updateAdminPlayer(playerStats)
      setUsers((current) => current.map((item) => (
        item.uid === user.uid ? { ...item, ...playerStats } : item
      )))
      setNotice(t('Статистика игрока сохранена.'))
      await refresh()
    } catch (requestError) {
      console.error('Admin player update failed:', requestError)
      setError(requestError.message || t('Не удалось изменить статистику игрока.'))
    } finally {
      setBusyAction('')
    }
  }

  const toggleAccount = async (user) => {
    const nextDisabled = !user.disabled
    const confirmation = nextDisabled
      ? t('Заблокировать аккаунт {name}?').replace('{name}', user.displayName)
      : t('Разблокировать аккаунт {name}?').replace('{name}', user.displayName)
    if (!window.confirm(confirmation)) return

    setBusyAction(`account:${user.uid}`)
    setError('')
    setNotice('')
    try {
      await setAdminAccountDisabled(user.uid, nextDisabled)
      setUsers((current) => current.map((item) => (
        item.uid === user.uid ? { ...item, disabled: nextDisabled } : item
      )))
      setNotice(t(nextDisabled ? 'Аккаунт заблокирован.' : 'Аккаунт разблокирован.'))
      await refresh()
    } catch (requestError) {
      console.error('Admin account status update failed:', requestError)
      setError(requestError.message || t('Не удалось изменить статус аккаунта.'))
    } finally {
      setBusyAction('')
    }
  }

  const updateMode = (modeId, field, value) => {
    setModes((current) => current.map((mode) => (
      mode.id === modeId ? { ...mode, [field]: value } : mode
    )))
  }

  const saveMode = async (event, mode) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const payload = {
      ...mode,
      title: formData.get('title'),
      description: formData.get('description'),
      goal: formData.get('goal'),
      opponent: Number(formData.get('opponent')),
      unit: formData.get('unit'),
      durationSeconds: Number(formData.get('durationSeconds')),
    }
    setBusyAction(`mode:${mode.id}`)
    setError('')
    setNotice('')
    try {
      await saveAdminGameMode(payload)
      setNotice(t('Режим тренировки сохранён.'))
      await refresh()
    } catch (requestError) {
      console.error('Admin game mode update failed:', requestError)
      setError(requestError.message || t('Не удалось сохранить режим тренировки.'))
    } finally {
      setBusyAction('')
    }
  }

  return (
    <section className="content-page admin-page">
      <PageHeader
        eyebrow={t('УПРАВЛЕНИЕ NEXUS BATTLE')}
        title={t('Админ-панель')}
        description={t('Управляйте игроками, рейтингом и режимами тренировок.')}
      >
        <button className="subtle-button admin-refresh" type="button" onClick={() => refresh()} disabled={loading}>
          <RefreshCw size={15} /> {t('Обновить')}
        </button>
      </PageHeader>

      {error && <p className="admin-message error" role="alert">{error}</p>}
      {notice && <p className="admin-message success" role="status">{notice}</p>}

      <div className="page-stats">
        <article className="page-stat"><Users /><span>{t('Всего игроков')}</span><strong>{totalPlayers}</strong></article>
        <article className="page-stat"><Dumbbell /><span>{t('Режимы тренировок')}</span><strong>{modes.length}</strong></article>
        <article className="page-stat"><Shield /><span>{t('Последних действий')}</span><strong>{audit.length}</strong></article>
      </div>

      <section className="page-panel">
        <div className="page-panel-heading">
          <h2><Users size={18} /> {t('Игроки и аккаунты')}</h2>
          <label className="page-search admin-search">
            <Search size={16} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Найти игрока')} />
          </label>
        </div>
        <div className="admin-player-list">
          {filteredUsers.map((user) => (
            <article className="admin-player" key={user.uid}>
              <div className="admin-player-heading">
                <div>
                  <strong>{user.displayName}</strong>
                  <span>{user.email || user.uid}</span>
                </div>
                <span className={`admin-status ${user.disabled ? 'disabled' : ''}`}>
                  {t(user.disabled ? 'Заблокирован' : 'Активен')}
                </span>
              </div>
              <form className="admin-stats-form" onSubmit={(event) => savePlayer(event, user)}>
                <label>XP<input name="xp" type="number" min="0" max="10000000" defaultValue={user.xp} required /></label>
                <label>{t('Победы')}<input name="wins" type="number" min="0" max="10000000" defaultValue={user.wins} required /></label>
                <label>{t('Поражения')}<input name="losses" type="number" min="0" max="10000000" defaultValue={user.losses} required /></label>
                <button className="friend-add-button" type="submit" disabled={busyAction === `player:${user.uid}` || !user.hasProfile}>
                  <Save size={14} /> {t('Сохранить')}
                </button>
                {!user.hasProfile && <small>{t('Профиль игрока ещё не создан.')}</small>}
              </form>
              <button
                className={`subtle-button admin-account-action ${user.disabled ? 'enable' : 'disable'}`}
                type="button"
                disabled={busyAction === `account:${user.uid}`}
                onClick={() => toggleAccount(user)}
              >
                {user.disabled ? <Check size={14} /> : <Ban size={14} />}
                {t(user.disabled ? 'Разблокировать' : 'Заблокировать')}
              </button>
            </article>
          ))}
          {!loading && filteredUsers.length === 0 && <p className="empty-state">{t(search ? 'Игроки не найдены.' : 'Пока нет игроков.')}</p>}
          {loading && users.length === 0 && <p className="empty-state">{t('Загрузка...')}</p>}
        </div>
        {nextPageToken && (
          <div className="admin-load-more">
            <button className="subtle-button" type="button" onClick={() => refresh(nextPageToken)} disabled={loading}>
              {t('Загрузить ещё')}
            </button>
          </div>
        )}
      </section>

      <section className="page-panel">
        <div className="page-panel-heading">
          <h2><Dumbbell size={18} /> {t('Режимы тренировок')}</h2>
          <span>{t('Порог соперника и длительность раунда')}</span>
        </div>
        <div className="admin-mode-list">
          {modes.map((mode) => (
            <form className="admin-mode" key={mode.id} onSubmit={(event) => saveMode(event, mode)}>
              <div className="admin-mode-title">
                <strong>{mode.title}</strong>
                <label className="admin-toggle">
                  <input type="checkbox" checked={mode.active !== false} onChange={(event) => updateMode(mode.id, 'active', event.target.checked)} />
                  <span>{t(mode.active === false ? 'Выключен' : 'Включен')}</span>
                </label>
              </div>
              <label>{t('Название')}<input name="title" value={mode.title} onChange={(event) => updateMode(mode.id, 'title', event.target.value)} required maxLength="50" /></label>
              <label>{t('Описание')}<input name="description" value={mode.description} onChange={(event) => updateMode(mode.id, 'description', event.target.value)} required maxLength="160" /></label>
              <label>{t('Условие')}<input name="goal" value={mode.goal} onChange={(event) => updateMode(mode.id, 'goal', event.target.value)} required maxLength="60" /></label>
              <div className="admin-mode-numbers">
                <label>{t('Цель соперника')}<input name="opponent" type="number" min="1" max="1000" value={mode.opponent} onChange={(event) => updateMode(mode.id, 'opponent', event.target.value)} required /></label>
                <label>{t('Длительность (сек)')}<input name="durationSeconds" type="number" min="10" max="600" value={mode.durationSeconds} onChange={(event) => updateMode(mode.id, 'durationSeconds', event.target.value)} required /></label>
                <label>{t('Единица')}<input name="unit" value={mode.unit} onChange={(event) => updateMode(mode.id, 'unit', event.target.value)} required maxLength="30" /></label>
              </div>
              <button className="friend-add-button" type="submit" disabled={busyAction === `mode:${mode.id}`}>
                <Save size={14} /> {t('Сохранить режим')}
              </button>
            </form>
          ))}
        </div>
      </section>

      <section className="page-panel">
        <div className="page-panel-heading">
          <h2><ClipboardList size={18} /> {t('Журнал действий')}</h2>
          <span>{t('Последние административные изменения')}</span>
        </div>
        <div className="admin-audit-list">
          {audit.map((entry) => (
            <div className="admin-audit-entry" key={entry.id}>
              <strong>{t(entry.action)}</strong>
              <span>{entry.target}</span>
              <time>{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : t('Только что')}</time>
            </div>
          ))}
          {!audit.length && !loading && <p className="empty-state">{t('Административных действий пока нет.')}</p>}
        </div>
      </section>
    </section>
  )
}

export default Admin
