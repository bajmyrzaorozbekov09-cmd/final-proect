import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  Ban,
  BarChart3,
  Check,
  ChevronRight,
  ClipboardList,
  Crown,
  Dumbbell,
  Flag,
  Flame,
  LayoutGrid,
  LogOut,
  Moon,
  Megaphone,
  MoreHorizontal,
  Send,
  Pencil,
  Percent,
  PersonStanding,
  RefreshCw,
  Save,
  Search,
  Shield,
  Sun,
  Swords,
  Timer,
  Trophy,
  Users,
  X,
} from 'lucide-react'
import Avatar from '../components/Avatar'
import { AnalyticsTab, ReportsTab } from '../components/AdminExtraTabs'
import { useAuth } from '../auth-context.js'
import {
  adminCancelDuel,
  getAdminDuels,
  getAdminDashboard,
  saveDuelSettings,
  saveAdminGameMode,
  setAdminAccountDisabled,
  updateAdminPlayer,
  getAnnouncements,
  hideAnnouncement,
  publishAnnouncement,
  requestTelegramReport,
} from '../admin-api'
import { defaultExerciseModes, getModeGoal } from '../exercise-modes'
import { defaultDuelSettings } from '../duel-data'
import { getPlayerLevel } from '../player-data'
// Админ-панель всегда на русском: переводчик просто возвращает исходный текст.
const t = (text) => text

const tabs = [
  { id: 'overview', label: 'Обзор', icon: LayoutGrid },
  { id: 'players', label: 'Игроки', icon: Users },
  { id: 'modes', label: 'Режимы', icon: Dumbbell },
  { id: 'duels', label: 'Дуэли', icon: Swords },
  { id: 'analytics', label: 'Аналитика', icon: BarChart3 },
  { id: 'reports', label: 'Жалобы', icon: Flag },
  { id: 'broadcast', label: 'Рассылка', icon: Megaphone },
  { id: 'audit', label: 'Журнал', icon: ClipboardList },
]

const modeIcons = { pushups: Dumbbell, squats: PersonStanding, abs: Activity, plank: Timer }

const auditLabels = {
  'player.stats.updated': 'Изменена статистика',
  'account.disabled': 'Игрок заблокирован',
  'account.enabled': 'Игрок разблокирован',
  'game-mode.updated': 'Изменён режим',
  'duel.settings.updated': 'Изменены настройки дуэлей',
  'duel.cancelled': 'Дуэль отменена',
  'announcement.published': 'Опубликовано объявление',
  'announcement.hidden': 'Объявление снято',
  'tournament.created': 'Создан турнир',
  'tournament.finished': 'Турнир завершён',
  'report.dismissed': 'Жалоба отклонена',
  'player.name.reset': 'Сброшен ник игрока',
}

// Дата показывается на языке интерфейса (провайдер языка пишет его в <html lang>).
const numberFormat = new Intl.NumberFormat('ru-RU')
const formatNumber = (value) => numberFormat.format(value ?? 0)
const formatDate = (millis) => (millis
  ? new Date(millis).toLocaleString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—')

function getGreeting() {
  const hour = new Date().getHours()
  if (hour >= 5 && hour < 12) return 'Доброе утро'
  if (hour >= 12 && hour < 18) return 'Добрый день'
  if (hour >= 18 && hour < 23) return 'Добрый вечер'
  return 'Доброй ночи'
}

function niceMax(value) {
  if (value <= 4) return 4
  const magnitude = 10 ** Math.floor(Math.log10(value / 4))
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * magnitude * 4 >= value) * magnitude
  return step * 4
}

/* ───────── График: победы и поражения топ-игроков ───────── */
function WinLossChart({ players, t }) {
  const data = players.slice(0, 8)
  const max = niceMax(Math.max(0, ...data.map((player) => player.wins + player.losses)))
  const ticks = [4, 3, 2, 1, 0].map((index) => (max / 4) * index)

  if (!data.length) return <p className="adm-empty">{t('Пока нет игроков.')}</p>

  return (
    <div className="adm-chart">
      <div className="adm-chart-legend" aria-hidden="true">
        <span><i className="wins" /> {t('Победы')}</span>
        <span><i className="losses" /> {t('Поражения')}</span>
      </div>
      <div className="adm-chart-plot" role="img" aria-label={t('Победы и поражения топ-игроков')}>
        <div className="adm-chart-grid">
          {ticks.map((tick) => (
            <div key={tick}><span>{formatNumber(tick)}</span></div>
          ))}
        </div>
        <div className="adm-chart-bars">
          {data.map((player) => {
            const total = player.wins + player.losses
            return (
              <div className="adm-chart-column" key={player.uid} tabIndex={0}>
                <div className="adm-chart-stack" style={{ height: `${(total / max) * 100}%` }}>
                  {player.losses > 0 && <div className="losses" style={{ flexGrow: player.losses }} />}
                  {player.wins > 0 && <div className="wins" style={{ flexGrow: player.wins }} />}
                  <div className="adm-chart-tooltip" role="tooltip">
                    <strong>{player.displayName}</strong>
                    <span><i className="wins" /> {t('Победы')}: {formatNumber(player.wins)}</span>
                    <span><i className="losses" /> {t('Поражения')}: {formatNumber(player.losses)}</span>
                    <span>XP: {formatNumber(player.xp)}</span>
                  </div>
                </div>
                <span className="adm-chart-label">{player.displayName}</span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/* ───────── Таблица игроков ───────── */
function PlayersTable({ players, onEdit, t }) {
  if (!players.length) return <p className="adm-empty">{t('Игроки не найдены.')}</p>
  return (
    <div className="adm-table-wrap">
      <table className="adm-table">
        <thead>
          <tr>
            <th>{t('Игрок')}</th>
            <th>{t('Уровень')}</th>
            <th>XP</th>
            <th>{t('Победы')}</th>
            <th>{t('Поражения')}</th>
            <th>{t('Статус')}</th>
            <th>{t('Обновлён')}</th>
            <th aria-label={t('Действия')} />
          </tr>
        </thead>
        <tbody>
          {players.map((player) => (
            <tr key={player.uid}>
              <td>
                <div className="adm-player-cell">
                  <Avatar small name={player.displayName} photoURL={player.photoURL} />
                  <div>
                    <strong>{player.displayName}</strong>
                    <span>{player.uid.slice(0, 10)}…</span>
                  </div>
                </div>
              </td>
              <td>{getPlayerLevel(player)}</td>
              <td className="adm-num">{formatNumber(player.xp)}</td>
              <td className="adm-num">{formatNumber(player.wins)}</td>
              <td className="adm-num">{formatNumber(player.losses)}</td>
              <td>
                <span className={`adm-status ${player.disabled ? 'banned' : 'active'}`}>
                  {player.disabled ? <Ban size={11} /> : <Check size={11} />}
                  {t(player.disabled ? 'Заблокирован' : 'Активен')}
                </span>
              </td>
              <td className="adm-muted">{formatDate(player.updatedAt)}</td>
              <td>
                <button className="adm-icon-button" type="button" onClick={() => onEdit(player)} aria-label={t('Изменить игрока {name}').replace('{name}', player.displayName)}>
                  <MoreHorizontal size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ───────── Окно редактирования игрока ───────── */
function PlayerDialog({ player, busy, onClose, onSave, onToggleBan, t }) {
  useEffect(() => {
    const closeOnEscape = (event) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <div className="adm-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="adm-dialog" role="dialog" aria-modal="true" aria-labelledby="adm-dialog-title">
        <header>
          <div className="adm-player-cell">
            <Avatar small name={player.displayName} photoURL={player.photoURL} />
            <div>
              <strong id="adm-dialog-title">{player.displayName}</strong>
              <span>{player.uid}</span>
            </div>
          </div>
          <button className="adm-icon-button" type="button" onClick={onClose} aria-label={t('Закрыть')}><X size={16} /></button>
        </header>
        <form onSubmit={(event) => onSave(event, player)}>
          <div className="adm-dialog-fields">
            <label>{t('Уровень')}<input name="level" type="number" min="1" max="100000" defaultValue={getPlayerLevel(player)} required /></label>
            <label>XP<input name="xp" type="number" min="0" max="10000000" defaultValue={player.xp} required /></label>
            <label>{t('Победы')}<input name="wins" type="number" min="0" max="10000000" defaultValue={player.wins} required /></label>
            <label>{t('Поражения')}<input name="losses" type="number" min="0" max="10000000" defaultValue={player.losses} required /></label>
          </div>
          <div className="adm-dialog-actions">
            <button className={`adm-button ${player.disabled ? 'ghost' : 'danger'}`} type="button" disabled={busy} onClick={() => onToggleBan(player)}>
              {player.disabled ? <Check size={15} /> : <Ban size={15} />}
              {t(player.disabled ? 'Разблокировать' : 'Заблокировать')}
            </button>
            <button className="adm-button primary" type="submit" disabled={busy}>
              <Save size={15} /> {t('Сохранить')}
            </button>
          </div>
          {player.disabled && <p className="adm-hint">{t('Заблокированный игрок не может получать XP, менять профиль и записывать матчи.')}</p>}
        </form>
      </section>
    </div>
  )
}

/* ───────── Дуэли ───────── */
const duelStatusLabels = {
  waiting: 'Ждёт друга',
  ready: 'Оба в комнате',
  playing: 'Идёт',
  finished: 'Завершена',
  cancelled: 'Отменена',
}

function DuelsTab({ t, modeTitles, onError, onNotice }) {
  const [data, setData] = useState(null)
  const [form, setForm] = useState(defaultDuelSettings)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const load = useCallback(async () => {
    const next = await getAdminDuels()
    setData(next)
    setForm({ ...defaultDuelSettings, ...(next.settings || {}) })
    setDirty(false)
  }, [])

  useEffect(() => {
    let active = true
    getAdminDuels()
      .then((next) => {
        if (!active) return
        setData(next)
        setForm({ ...defaultDuelSettings, ...(next.settings || {}) })
      })
      .catch((error) => { if (active) onError(error, t('Не удалось загрузить дуэли.')) })
    return () => { active = false }
  }, [onError, t])

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }))
    setDirty(true)
  }

  const saveSettings = async (event) => {
    event.preventDefault()
    setBusy('settings')
    try {
      await saveDuelSettings({
        enabled: form.enabled,
        winXp: Number(form.winXp),
        lossXp: Number(form.lossXp),
        countdownSeconds: Number(form.countdownSeconds),
      })
      onNotice(t('Настройки дуэлей сохранены. Новые комнаты будут играть по ним.'))
      await load()
    } catch (error) {
      onError(error, t('Не удалось сохранить настройки дуэлей.'))
    } finally {
      setBusy('')
    }
  }

  const cancelRoom = async (code) => {
    if (!window.confirm(t('Отменить дуэль {code}? Игроки увидят, что её отменил администратор.').replace('{code}', code))) return
    setBusy(code)
    try {
      await adminCancelDuel(code)
      onNotice(t('Дуэль {code} отменена.').replace('{code}', code))
      await load()
    } catch (error) {
      onError(error, t('Не удалось отменить дуэль.'))
    } finally {
      setBusy('')
    }
  }

  const duels = data?.duels || []
  const counts = duels.reduce((sum, duel) => ({ ...sum, [duel.status]: (sum[duel.status] || 0) + 1 }), {})
  const live = (counts.waiting || 0) + (counts.ready || 0) + (counts.playing || 0)
  const visible = statusFilter === 'all'
    ? duels
    : statusFilter === 'live'
      ? duels.filter((duel) => ['waiting', 'ready', 'playing'].includes(duel.status))
      : duels.filter((duel) => duel.status === statusFilter)
  const tiles = [
    { label: 'Всего дуэлей', value: formatNumber(data?.total), icon: Swords, caption: t('за всё время'), featured: true },
    { label: 'Сейчас активны', value: formatNumber(live), icon: Flame, caption: t('ждут, готовы или играют') },
    { label: 'Завершены', value: formatNumber(counts.finished), icon: Trophy, caption: t('из последних {n}').replace('{n}', duels.length) },
    { label: 'Отменены', value: formatNumber(counts.cancelled), icon: X, caption: t('из последних {n}').replace('{n}', duels.length) },
  ]

  return (
    <div className="adm-duels">
      <section className="adm-tiles adm-tiles-4">
        {tiles.map(({ label, value, icon: Icon, caption, featured }) => (
          <article className={`adm-tile ${featured ? 'featured' : ''}`} key={label}>
            <div className="adm-tile-head"><span>{t(label)}</span><i><Icon size={15} /></i></div>
            <strong>{data ? value : '—'}</strong>
            <span className="adm-tile-caption">{caption}</span>
          </article>
        ))}
      </section>

      <form className={`adm-card adm-mode-form adm-duel-settings ${dirty ? 'dirty' : ''}`} onSubmit={saveSettings}>
        <div className="adm-card-head">
          <h2><Swords size={16} /> {t('Настройки дуэлей')}</h2>
          {dirty && <span className="adm-dirty">{t('Не сохранено')}</span>}
          <label className="adm-switch">
            <input type="checkbox" checked={form.enabled} onChange={(event) => updateField('enabled', event.target.checked)} />
            <span>{t(form.enabled ? 'Дуэли включены' : 'Дуэли выключены')}</span>
          </label>
        </div>
        <div className="adm-mode-numbers">
          <label>{t('XP за победу')}<input type="number" min="1" max="100" value={form.winXp} onChange={(event) => updateField('winXp', event.target.value)} required /></label>
          <label>{t('XP за поражение')}<input type="number" min="1" max="100" value={form.lossXp} onChange={(event) => updateField('lossXp', event.target.value)} required /></label>
          <label>{t('Отсчёт перед стартом (сек)')}<input type="number" min="1" max="10" value={form.countdownSeconds} onChange={(event) => updateField('countdownSeconds', event.target.value)} required /></label>
        </div>
        <p className="adm-hint">
          {form.enabled
            ? t('Игроки могут создавать комнаты и входить по коду. Время раунда берётся из настроек режима.')
            : t('Новые дуэли создать нельзя, на странице «Дуэль» игроки увидят, что дуэли выключены. Идущие раунды доигрываются.')}
        </p>
        <button className="adm-button primary" type="submit" disabled={busy === 'settings'}>
          <Save size={15} /> {t(busy === 'settings' ? 'Сохранение...' : 'Сохранить настройки')}
        </button>
      </form>

      <section className="adm-card">
        <div className="adm-card-head">
          <h2><ClipboardList size={16} /> {t('Последние дуэли')}</h2>
          <select className="adm-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label={t('Фильтр по статусу')}>
            <option value="all">{t('Все')}</option>
            <option value="live">{t('Активные')}</option>
            <option value="finished">{t('Завершены')}</option>
            <option value="cancelled">{t('Отменены')}</option>
          </select>
        </div>
        {visible.length ? (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>{t('Код')}</th>
                  <th>{t('Упражнение')}</th>
                  <th>{t('Игроки')}</th>
                  <th>{t('Счёт')}</th>
                  <th>{t('Статус')}</th>
                  <th>{t('Создана')}</th>
                  <th aria-label={t('Действия')} />
                </tr>
              </thead>
              <tbody>
                {visible.map((duel) => {
                  const hostWon = duel.status === 'finished' && duel.hostCount > duel.guestCount
                  const guestWon = duel.status === 'finished' && duel.guestCount > duel.hostCount
                  return (
                    <tr key={duel.code}>
                      <td><b className="adm-code">{duel.code}</b></td>
                      <td>{modeTitles.get(duel.modeId) || duel.modeId} <span className="adm-muted">· {duel.durationSeconds} {t('сек')}</span></td>
                      <td>
                        <span className={hostWon ? 'adm-winner' : ''}>{duel.hostName}</span>
                        <span className="adm-muted"> {t('vs')} </span>
                        <span className={guestWon ? 'adm-winner' : ''}>{duel.guestName || t('ждём…')}</span>
                      </td>
                      <td className="adm-num">{duel.hostCount} : {duel.guestCount}</td>
                      <td>
                        <span className={`adm-status duel-${duel.status}`}>
                          {t(duelStatusLabels[duel.status] || duel.status)}
                          {duel.cancelledBy === 'admin' && ` · ${t('админ')}`}
                        </span>
                      </td>
                      <td className="adm-muted">{formatDate(duel.createdAt)}</td>
                      <td>
                        {['waiting', 'ready', 'playing'].includes(duel.status) && (
                          <button className="adm-button ghost adm-button-sm" type="button" disabled={busy === duel.code} onClick={() => cancelRoom(duel.code)}>
                            <X size={14} /> {t('Отменить')}
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="adm-empty">{t(data ? 'Дуэлей пока нет.' : 'Загрузка...')}</p>
        )}
      </section>
    </div>
  )
}

/* ───────── Страница ───────── */
function BroadcastTab({ t, report, onError, onNotice }) {
  const [items, setItems] = useState(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState('')

  const load = useCallback(() => getAnnouncements()
    .then(setItems)
    .catch((error) => onError(error, t('Не удалось загрузить объявления.'))), [onError, t])

  useEffect(() => {
    let active = true
    getAnnouncements()
      .then((next) => { if (active) setItems(next) })
      .catch((error) => { if (active) onError(error, t('Не удалось загрузить объявления.')) })
    return () => { active = false }
  }, [onError, t])

  const publish = async (event) => {
    event.preventDefault()
    setBusy('publish')
    try {
      await publishAnnouncement(text)
      setText('')
      onNotice(t('Объявление опубликовано. Игроки увидят его сверху страницы.'))
      await load()
    } catch (error) {
      onError(error, t('Не удалось опубликовать объявление.'))
    } finally {
      setBusy('')
    }
  }

  const hide = async (id) => {
    setBusy(id)
    try {
      await hideAnnouncement(id)
      onNotice(t('Объявление снято.'))
      await load()
    } catch (error) {
      onError(error, t('Не удалось снять объявление.'))
    } finally {
      setBusy('')
    }
  }

  const sendReport = async () => {
    setBusy('report')
    try {
      await requestTelegramReport(report)
      onNotice(t('Отчёт отправлен в Telegram.'))
    } catch (error) {
      onError(error, t('Не удалось отправить отчёт в Telegram.'))
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="adm-broadcast">
      <section className="adm-card">
        <div className="adm-card-head">
          <h2><Megaphone size={16} /> {t('Объявление для всех игроков')}</h2>
          <span className="adm-muted">{t('Показывается баннером сверху сайта, пока вы его не снимете')}</span>
        </div>
        <form className="adm-broadcast-form" onSubmit={publish}>
          <textarea value={text} maxLength={500} rows={4} onChange={(event) => setText(event.target.value)} placeholder={t('Например: В субботу турнир по отжиманиям!')} />
          <div className="adm-broadcast-row">
            <span className="adm-muted">{text.trim().length} / 500</span>
            <button className="adm-button primary" type="submit" disabled={!text.trim() || busy === 'publish'}>
              <Megaphone size={15} /> {t(busy === 'publish' ? 'Публикация...' : 'Опубликовать')}
            </button>
          </div>
        </form>
        {items === null ? <p className="adm-muted">{t('Загрузка...')}</p> : items.length === 0 ? (
          <p className="adm-muted">{t('Объявлений ещё не было.')}</p>
        ) : (
          <ul className="adm-announcements">
            {items.map((item) => (
              <li key={item.id}>
                <p>{item.text}</p>
                <span className="adm-muted">{formatDate(item.createdAt)}</span>
                {item.active ? (
                  <button className="adm-button" type="button" disabled={busy === item.id} onClick={() => hide(item.id)}><X size={14} /> {t('Снять')}</button>
                ) : <span className="adm-status banned">{t('Снято')}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="adm-card">
        <div className="adm-card-head">
          <h2><Send size={16} /> {t('Отчёт в Telegram')}</h2>
          <span className="adm-muted">{t('Сводка отправится в чат администратора')}</span>
        </div>
        <pre className="adm-report-preview">{report}</pre>
        <button className="adm-button primary" type="button" disabled={busy === 'report'} onClick={sendReport}>
          <Send size={15} /> {t(busy === 'report' ? 'Отправка...' : 'Отправить отчёт в Telegram')}
        </button>
      </section>
    </div>
  )
}

function Admin() {
  const { user, logOut } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = tabs.some((tab) => tab.id === searchParams.get('tab')) ? searchParams.get('tab') : 'overview'
  const openedModeId = activeTab === 'modes' ? searchParams.get('mode') : null

  const [lightTheme, setLightTheme] = useState(() => localStorage.getItem('nexus-theme') === 'light')
  const [users, setUsers] = useState([])
  const [modes, setModes] = useState(defaultExerciseModes)
  const [audit, setAudit] = useState([])
  const [totalPlayers, setTotalPlayers] = useState(0)
  const [nextPageToken, setNextPageToken] = useState(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('xp')
  const [loading, setLoading] = useState(true)
  const [busyAction, setBusyAction] = useState('')
  const [editingUid, setEditingUid] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loadedAt, setLoadedAt] = useState(0)
  const [sessionLost, setSessionLost] = useState(false)
  const [dirtyModes, setDirtyModes] = useState([])
  // Несохранённые правки режимов не должны пропадать при перезагрузке данных панели.
  const dirtyModesRef = useRef([])
  useEffect(() => { dirtyModesRef.current = dirtyModes }, [dirtyModes])

  // permission-denied почти всегда значит, что подтверждение входа кодом истекло.
  const showError = useCallback((requestError, fallback) => {
    if (requestError?.code === 'permission-denied') {
      setSessionLost(true)
      setError(t('Подтверждение входа больше не действует (истекло или вы вышли). Войдите заново с кодом из Telegram.'))
      return
    }
    setError(requestError?.message || fallback)
  }, [])

  useEffect(() => {
    const theme = lightTheme ? 'light' : 'dark'
    localStorage.setItem('nexus-theme', theme)
    document.documentElement.dataset.theme = theme
  }, [lightTheme])

  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(() => setNotice(''), 3500)
    return () => clearTimeout(timer)
  }, [notice])

  const applyDashboard = useCallback((data, pageToken) => {
    setUsers((current) => pageToken ? [...current, ...data.users] : data.users)
    setTotalPlayers(data.totalPlayers)
    setNextPageToken(data.nextPageToken)
    setModes((current) => defaultExerciseModes.map((mode) => {
      const edited = dirtyModesRef.current.includes(mode.id) && current.find((item) => item.id === mode.id)
      return edited || { ...mode, ...data.modes.find((storedMode) => storedMode.id === mode.id) }
    }))
    setAudit(data.audit)
    setLoadedAt(Date.now())
  }, [])

  const refresh = useCallback(async (pageToken) => {
    setLoading(true)
    setError('')
    try {
      applyDashboard(await getAdminDashboard(pageToken), pageToken)
    } catch (requestError) {
      console.error('Admin dashboard load failed:', requestError)
      showError(requestError, t('Не удалось загрузить данные панели.'))
    } finally {
      setLoading(false)
    }
  }, [applyDashboard, showError])

  useEffect(() => {
    let active = true
    getAdminDashboard()
      .then((data) => { if (active) applyDashboard(data) })
      .catch((requestError) => {
        if (!active) return
        console.error('Admin dashboard load failed:', requestError)
        showError(requestError, t('Не удалось загрузить данные панели.'))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [applyDashboard, showError])

  const setTab = (tabId) => setSearchParams(tabId === 'overview' ? {} : { tab: tabId })
  const openedMode = modes.find((mode) => mode.id === openedModeId) || null
  const openMode = (modeId) => setSearchParams({ tab: 'modes', mode: modeId })

  /* ── Сводные показатели ── */
  const stats = useMemo(() => {
    const weekAgo = loadedAt - 7 * 24 * 3600 * 1000
    const totals = users.reduce((sum, player) => ({
      xp: sum.xp + player.xp,
      wins: sum.wins + player.wins,
      losses: sum.losses + player.losses,
      banned: sum.banned + (player.disabled ? 1 : 0),
      newThisWeek: sum.newThisWeek + (player.createdAt && player.createdAt > weekAgo ? 1 : 0),
    }), { xp: 0, wins: 0, losses: 0, banned: 0, newThisWeek: 0 })
    const matches = totals.wins + totals.losses
    return {
      ...totals,
      matches,
      winRate: matches ? Math.round((totals.wins / matches) * 100) : 0,
      activeModes: modes.filter((mode) => mode.active !== false).length,
    }
  }, [users, modes, loadedAt])

  const topPlayers = useMemo(() => [...users].sort((a, b) => b.xp - a.xp), [users])
  const telegramReport = [
    `📊 ${t('Отчёт Nexus Battle')} — ${new Date().toLocaleDateString('ru-RU')}`,
    '',
    `👥 ${t('Игроков')}: ${totalPlayers} (+${stats.newThisWeek} ${t('новых за 7 дней')})`,
    `⚔️ ${t('Матчей')}: ${stats.matches} · ${t('Винрейт')}: ${stats.winRate}%`,
    `🔥 ${t('Всего XP')}: ${stats.xp}`,
    `🚫 ${t('заблокировано')}: ${stats.banned}`,
    '',
    `🏆 ${t('Топ-5 игроков')}:`,
    ...topPlayers.slice(0, 5).map((player, index) => `${index + 1}. ${player.displayName} — ${player.xp} XP`),
  ].join('\n')

  const recentPlayers = useMemo(
    () => [...users].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)).slice(0, 6),
    [users],
  )
  const playerNames = useMemo(() => new Map(users.map((player) => [player.uid, player.displayName])), [users])

  const filteredPlayers = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase()
    const sorters = {
      xp: (a, b) => b.xp - a.xp,
      updated: (a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0),
      name: (a, b) => a.displayName.localeCompare(b.displayName),
    }
    return users
      .filter((player) => statusFilter === 'all' || (statusFilter === 'banned') === player.disabled)
      .filter((player) => !needle
        || player.displayName.toLocaleLowerCase().includes(needle)
        || player.uid.toLocaleLowerCase().includes(needle))
      .sort(sorters[sortBy])
  }, [search, statusFilter, sortBy, users])

  const editingPlayer = users.find((player) => player.uid === editingUid) || null

  /* ── Действия ── */
  const savePlayer = async (event, player) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const playerStats = {
      uid: player.uid,
      level: Number(formData.get('level')),
      xp: Number(formData.get('xp')),
      wins: Number(formData.get('wins')),
      losses: Number(formData.get('losses')),
    }
    setBusyAction(`player:${player.uid}`)
    setError('')
    try {
      await updateAdminPlayer(playerStats)
      setEditingUid(null)
      setNotice(t('Статистика игрока сохранена.'))
      await refresh()
    } catch (requestError) {
      console.error('Admin player update failed:', requestError)
      showError(requestError, t('Не удалось изменить статистику игрока.'))
    } finally {
      setBusyAction('')
    }
  }

  const toggleBan = async (player) => {
    const nextDisabled = !player.disabled
    const confirmation = t(nextDisabled ? 'Заблокировать аккаунт {name}?' : 'Разблокировать аккаунт {name}?')
      .replace('{name}', player.displayName)
    if (!window.confirm(confirmation)) return
    setBusyAction(`player:${player.uid}`)
    setError('')
    try {
      await setAdminAccountDisabled(player.uid, nextDisabled)
      setNotice(t(nextDisabled ? 'Аккаунт заблокирован.' : 'Аккаунт разблокирован.'))
      await refresh()
    } catch (requestError) {
      console.error('Admin account status update failed:', requestError)
      showError(requestError, t('Не удалось изменить статус аккаунта.'))
    } finally {
      setBusyAction('')
    }
  }

  const updateMode = (modeId, field, value) => {
    setModes((current) => current.map((mode) => (mode.id === modeId ? { ...mode, [field]: value } : mode)))
    setDirtyModes((current) => (current.includes(modeId) ? current : [...current, modeId]))
  }

  const saveMode = async (event, mode) => {
    event.preventDefault()
    setBusyAction(`mode:${mode.id}`)
    setError('')
    try {
      await saveAdminGameMode({
        ...mode,
        opponent: Number(mode.opponent),
        durationSeconds: Number(mode.durationSeconds),
        dailyStep: Number(mode.dailyStep),
      })
      setDirtyModes((current) => current.filter((id) => id !== mode.id))
      setNotice(t('Режим «{mode}» сохранён: {goal}. Игроки увидят изменения сразу.')
        .replace('{mode}', mode.title)
        .replace('{goal}', getModeGoal(mode)))
      await refresh()
    } catch (requestError) {
      console.error('Admin game mode update failed:', requestError)
      showError(requestError, t('Не удалось сохранить режим тренировки.'))
    } finally {
      setBusyAction('')
    }
  }

  const handleLogOut = async () => {
    await logOut()
    navigate('/admin-login', { replace: true })
  }

  /* ── Разметка ── */
  const statTiles = [
    { label: 'Всего XP', value: formatNumber(stats.xp), icon: Flame, caption: t('у {n} игроков').replace('{n}', users.length), featured: true },
    { label: 'Победы', value: formatNumber(stats.wins), icon: Trophy, caption: t('из {n} матчей').replace('{n}', formatNumber(stats.matches)) },
    { label: 'Поражения', value: formatNumber(stats.losses), icon: Swords, caption: t('из {n} матчей').replace('{n}', formatNumber(stats.matches)) },
    { label: 'Винрейт', value: `${stats.winRate}%`, icon: Percent, caption: t('доля побед') },
  ]

  const activeShare = users.length ? Math.round(((users.length - stats.banned) / users.length) * 100) : 0

  const playersPanel = (compact) => (
    <section className="adm-card adm-players">
      <div className="adm-card-head">
        <h2>{t(compact ? 'Последняя активность' : 'Все игроки')}</h2>
        <div className="adm-toolbar">
          {compact ? (
            <button className="adm-link" type="button" onClick={() => setTab('players')}>
              {t('Все игроки')} <ChevronRight size={14} />
            </button>
          ) : (
            <>
              <label className="adm-search">
                <Search size={15} />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Поиск')} aria-label={t('Найти игрока')} />
              </label>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label={t('Фильтр по статусу')}>
                <option value="all">{t('Все статусы')}</option>
                <option value="active">{t('Активные')}</option>
                <option value="banned">{t('Заблокированные')}</option>
              </select>
              <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} aria-label={t('Сортировка')}>
                <option value="xp">{t('По XP')}</option>
                <option value="updated">{t('По активности')}</option>
                <option value="name">{t('По имени')}</option>
              </select>
            </>
          )}
        </div>
      </div>
      {loading && !users.length
        ? <p className="adm-empty">{t('Загрузка...')}</p>
        : <PlayersTable players={compact ? recentPlayers : filteredPlayers} onEdit={(player) => setEditingUid(player.uid)} t={t} />}
      {!compact && nextPageToken && (
        <div className="adm-load-more">
          <button className="adm-button ghost" type="button" onClick={() => refresh(nextPageToken)} disabled={loading}>{t('Загрузить ещё')}</button>
        </div>
      )}
    </section>
  )

  return (
    <div className="adm-shell rail-open">
      {/* Левая панель с подписями, закреплена при прокрутке */}
      <aside className="adm-rail">
        <div className="adm-rail-toggle">
          <span className="adm-brand-mark"><Crown size={17} /></span>
          <span className="adm-rail-label adm-rail-brand">NEXUS <b>BATTLE</b></span>
        </div>
        <nav className="adm-rail-group" aria-label={t('Разделы админ-панели')}>
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`adm-rail-button ${activeTab === id ? 'current' : ''}`} type="button" onClick={() => setTab(id)} aria-current={activeTab === id ? 'page' : undefined} aria-label={t(label)} title={t(label)}>
              <Icon size={17} />
              <span className="adm-rail-label">{t(label)}</span>
            </button>
          ))}
        </nav>
        <div className="adm-rail-group adm-rail-themes">
          <button className={`adm-rail-button ${!lightTheme ? 'active' : ''}`} type="button" onClick={() => setLightTheme(false)} aria-label={t('Тёмная тема')} title={t('Тёмная тема')} aria-pressed={!lightTheme}><Moon size={17} /><span className="adm-rail-label">{t('Тёмная тема')}</span></button>
          <button className={`adm-rail-button ${lightTheme ? 'active' : ''}`} type="button" onClick={() => setLightTheme(true)} aria-label={t('Светлая тема')} title={t('Светлая тема')} aria-pressed={lightTheme}><Sun size={17} /><span className="adm-rail-label">{t('Светлая тема')}</span></button>
        </div>
        <div className="adm-rail-group adm-rail-bottom">
          <button className="adm-rail-button" type="button" onClick={() => refresh()} disabled={loading} aria-label={t('Обновить')} title={t('Обновить')}><RefreshCw size={17} className={loading ? 'adm-spin' : ''} /><span className="adm-rail-label">{t('Обновить')}</span></button>
          <button className="adm-rail-button" type="button" onClick={handleLogOut} aria-label={t('Выйти')} title={t('Выйти')}><LogOut size={17} /><span className="adm-rail-label">{t('Выйти')}</span></button>
        </div>
      </aside>

      <div className="adm-frame">
        {/* Верхняя панель */}
        <header className="adm-topbar">
          <strong className="adm-topbar-title">{t(tabs.find((tab) => tab.id === activeTab)?.label || 'Обзор')}</strong>
          <div className="adm-account">
            <div className="adm-account-mark"><Shield size={16} /></div>
            <div>
              <strong>{t('Администратор')}</strong>
              <span>{user?.email}</span>
            </div>
          </div>
        </header>

        <main className="adm-main">
          <div className="adm-greeting">
            <div>
              <h1>{t(getGreeting())}, {t('Администратор')}</h1>
              <p>{t('Следите за игроками, рейтингом и режимами тренировок NEXUS BATTLE.')}</p>
            </div>
          </div>

          {error && (
            <div className="adm-message error" role="alert">
              <span>{error}</span>
              {sessionLost && (
                <button className="adm-button primary" type="button" onClick={handleLogOut}>{t('Войти заново')}</button>
              )}
            </div>
          )}
          {notice && <p className="adm-message success" role="status">{notice}</p>}

          {activeTab === 'overview' && (
            <>
              <div className="adm-row adm-row-top">
                {/* Всего игроков */}
                <section className="adm-card adm-balance">
                  <span className="adm-label">{t('Всего игроков')}</span>
                  <strong className="adm-hero-number">{formatNumber(totalPlayers)}</strong>
                  <span className="adm-delta">
                    <b>+{stats.newThisWeek}</b> {t('новых за 7 дней')}
                  </span>
                  <div className="adm-balance-actions">
                    <button className="adm-button primary" type="button" onClick={() => setTab('players')}><Users size={15} /> {t('Игроки')}</button>
                    <button className="adm-button ghost" type="button" onClick={() => setTab('modes')}><Dumbbell size={15} /> {t('Режимы')}</button>
                  </div>
                  <div className="adm-leaders">
                    <span className="adm-label">{t('Лидеры')} · {t('топ 3')}</span>
                    <div className="adm-leader-list">
                      {topPlayers.slice(0, 3).map((player, index) => (
                        <button className="adm-leader" type="button" key={player.uid} onClick={() => setEditingUid(player.uid)}>
                          <span className="adm-leader-head">
                            <Avatar small name={player.displayName} photoURL={player.photoURL} />
                            <b>#{index + 1}</b>
                          </span>
                          <strong>{formatNumber(player.xp)} XP</strong>
                          <span className="adm-leader-name">{player.displayName}</span>
                          <span className={`adm-leader-status ${player.disabled ? 'banned' : ''}`}>{t(player.disabled ? 'Заблокирован' : 'Активен')}</span>
                        </button>
                      ))}
                      {!topPlayers.length && <p className="adm-empty">{t(loading ? 'Загрузка...' : 'Пока нет игроков.')}</p>}
                    </div>
                  </div>
                </section>

                {/* Плитки показателей */}
                <section className="adm-tiles">
                  {statTiles.map(({ label, value, icon: Icon, caption, featured }) => (
                    <article className={`adm-tile ${featured ? 'featured' : ''}`} key={label}>
                      <div className="adm-tile-head">
                        <span>{t(label)}</span>
                        <i><Icon size={15} /></i>
                      </div>
                      <strong>{value}</strong>
                      <span className="adm-tile-caption">{caption}</span>
                    </article>
                  ))}
                </section>

                {/* График */}
                <section className="adm-card adm-chart-card">
                  <div className="adm-card-head stacked">
                    <h2>{t('Победы и поражения')}</h2>
                    <span>{t('Топ-8 игроков по XP')}</span>
                  </div>
                  <WinLossChart players={topPlayers} t={t} />
                </section>
              </div>

              <div className="adm-row adm-row-bottom">
                <div className="adm-column">
                  {/* Доля активных */}
                  <section className="adm-card adm-limit">
                    <h2>{t('Активные игроки')}</h2>
                    <div className="adm-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={activeShare}>
                      <span style={{ width: `${activeShare}%` }} />
                    </div>
                    <div className="adm-limit-foot">
                      <span><b>{formatNumber(users.length - stats.banned)}</b> {t('активны')}</span>
                      <span>{formatNumber(stats.banned)} {t('заблокировано')}</span>
                    </div>
                  </section>

                  {/* Режимы */}
                  <section className="adm-card adm-mode-cards">
                    <div className="adm-card-head">
                      <h2><Dumbbell size={16} /> {t('Режимы тренировок')}</h2>
                      <button className="adm-link" type="button" onClick={() => setTab('modes')}>{t('Изменить')} <ChevronRight size={14} /></button>
                    </div>
                    <div className="adm-mode-strip">
                      {modes.map((mode, index) => (
                        <button type="button" className={`adm-mode-card ${index === 0 ? 'accent' : ''}`} key={mode.id} onClick={() => openMode(mode.id)}>
                          <span className={`adm-pill ${mode.active === false ? 'off' : ''}`}>{t(mode.active === false ? 'Выключен' : 'Активен')}</span>
                          <strong>{mode.title}</strong>
                          <span className="adm-mode-meta">
                            <span>{t('Соперник')}<b>{mode.opponent}</b></span>
                            <span>{t('Время')}<b>{mode.durationSeconds} {t('сек')}</b></span>
                          </span>
                        </button>
                      ))}
                    </div>
                    <p className="adm-hint">{t('Активно {n} из {m} режимов').replace('{n}', stats.activeModes).replace('{m}', modes.length)}</p>
                  </section>
                </div>

                {playersPanel(true)}
              </div>
            </>
          )}

          {activeTab === 'players' && playersPanel(false)}

          {activeTab === 'modes' && !openedMode && (
            <section className="adm-card">
              <div className="adm-card-head">
                <h2><Dumbbell size={16} /> {t('Режимы тренировок')}</h2>
                <span className="adm-muted">{t('Нажмите на карточку, чтобы изменить режим')}</span>
              </div>
              <div className="adm-mode-grid">
                {modes.map((mode) => {
                  const Icon = modeIcons[mode.id] || Dumbbell
                  return (
                    <button type="button" className={`adm-mode-tile ${mode.active === false ? 'off' : ''}`} key={mode.id} onClick={() => openMode(mode.id)}>
                      <span className="adm-mode-tile-top">
                        <span className="adm-mode-tile-icon"><Icon size={22} /></span>
                        <span className={`adm-pill ${mode.active === false ? 'off' : ''}`}>{t(mode.active === false ? 'Выключен' : 'Активен')}</span>
                      </span>
                      <strong>{mode.title}</strong>
                      <span className="adm-mode-tile-desc">{mode.description}</span>
                      <span className="adm-mode-meta">
                        <span>{t('Соперник')}<b>{mode.opponent} {t(mode.unit)}</b></span>
                        <span>{t('Время')}<b>{mode.durationSeconds} {t('сек')}</b></span>
                        <span>{t('Прибавка за день')}<b>+{mode.dailyStep ?? 5}</b></span>
                      </span>
                      <span className="adm-mode-tile-edit">
                        {dirtyModes.includes(mode.id) ? t('Не сохранено') : t('Изменить')} <Pencil size={13} />
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          {openedMode && (
            <div className="adm-mode-page">
              <button className="adm-button ghost adm-back" type="button" onClick={() => setTab('modes')}>
                <ArrowLeft size={15} /> {t('Все режимы')}
              </button>
              <form className={`adm-card adm-mode-form ${dirtyModes.includes(openedMode.id) ? 'dirty' : ''}`} onSubmit={(event) => saveMode(event, openedMode)}>
                <div className="adm-card-head">
                  <h2>{openedMode.title}</h2>
                  {dirtyModes.includes(openedMode.id) && <span className="adm-dirty">{t('Не сохранено')}</span>}
                  <label className="adm-switch">
                    <input type="checkbox" checked={openedMode.active !== false} onChange={(event) => updateMode(openedMode.id, 'active', event.target.checked)} />
                    <span>{t(openedMode.active === false ? 'Выключен' : 'Включен')}</span>
                  </label>
                </div>
                <label>{t('Название')}<input value={openedMode.title} onChange={(event) => updateMode(openedMode.id, 'title', event.target.value)} required maxLength="50" /></label>
                <label>{t('Описание')}<input value={openedMode.description} onChange={(event) => updateMode(openedMode.id, 'description', event.target.value)} required maxLength="160" /></label>
                <div className="adm-mode-numbers">
                  <label>{t('Цель соперника')}<input type="number" min="1" max="1000" value={openedMode.opponent} onChange={(event) => updateMode(openedMode.id, 'opponent', event.target.value)} required /></label>
                  <label>{t('Длительность (сек)')}<input type="number" min="10" max="600" value={openedMode.durationSeconds} onChange={(event) => updateMode(openedMode.id, 'durationSeconds', event.target.value)} required /></label>
                  <label>{t('Единица')}<input value={openedMode.unit} onChange={(event) => updateMode(openedMode.id, 'unit', event.target.value)} required maxLength="30" /></label>
                </div>
                <label className="adm-step-field">
                  {t('Прибавка за день')}
                  <input type="number" min="0" max="100" value={openedMode.dailyStep ?? 5} onChange={(event) => updateMode(openedMode.id, 'dailyStep', event.target.value)} required />
                </label>
                <p className="adm-hint">
                  {t('Каждый день, когда игрок выполнил всё задание, его соперник становится сильнее на это число. 0 — без роста.')}{' '}
                  <b>
                    {t('Новичок: {base} {unit} → через 7 дней: {later} {unit}.')
                      .replace('{base}', Number(openedMode.opponent) || 0)
                      .replace('{later}', Math.min(1000, (Number(openedMode.opponent) || 0) + (Number(openedMode.dailyStep) || 0) * 7))
                      .replaceAll('{unit}', t(openedMode.unit))}
                  </b>
                  {openedMode.id === 'plank' && <> {t('В планке растёт и время раунда: оно всегда на 10 секунд больше цели.')}</>}
                </p>
                <p className="adm-hint">{t('Игроки увидят условие:')} <b>{getModeGoal(openedMode)}</b></p>
                <button className="adm-button primary" type="submit" disabled={busyAction === `mode:${openedMode.id}`}>
                  <Save size={15} /> {t(busyAction === `mode:${openedMode.id}` ? 'Сохранение...' : 'Сохранить режим')}
                </button>
              </form>
            </div>
          )}

          {activeTab === 'duels' && (
            <DuelsTab
              t={t}
              modeTitles={new Map(modes.map((mode) => [mode.id, mode.title]))}
              onError={showError}
              onNotice={setNotice}
            />
          )}

          {activeTab === 'analytics' && <AnalyticsTab t={t} modes={modes} onError={showError} />}
          {activeTab === 'reports' && <ReportsTab t={t} onError={showError} onNotice={setNotice} />}

          {activeTab === 'broadcast' && (
            <BroadcastTab t={t} report={telegramReport} onError={showError} onNotice={setNotice} />
          )}

          {activeTab === 'audit' && (
            <section className="adm-card">
              <div className="adm-card-head">
                <h2><ClipboardList size={16} /> {t('Журнал действий')}</h2>
                <span className="adm-muted">{t('Последние 20 административных изменений')}</span>
              </div>
              {audit.length ? (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>{t('Действие')}</th>
                        <th>{t('Объект')}</th>
                        <th>{t('Детали')}</th>
                        <th>{t('Дата')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {audit.map((entry) => (
                        <tr key={entry.id}>
                          <td><span className={`adm-status ${entry.action === 'account.disabled' ? 'banned' : 'active'}`}>{t(auditLabels[entry.action] || entry.action)}</span></td>
                          <td>{playerNames.get(entry.target) || entry.target}</td>
                          <td className="adm-muted">
                            {Object.entries(entry.details || {}).map(([key, value]) => `${key}: ${value}`).join(' · ') || '—'}
                          </td>
                          <td className="adm-muted">{formatDate(entry.createdAt ? Date.parse(entry.createdAt) : null)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="adm-empty">{t(loading ? 'Загрузка...' : 'Административных действий пока нет.')}</p>
              )}
            </section>
          )}
        </main>
      </div>

      {editingPlayer && (
        <PlayerDialog
          player={editingPlayer}
          busy={busyAction === `player:${editingPlayer.uid}`}
          onClose={() => setEditingUid(null)}
          onSave={savePlayer}
          onToggleBan={toggleBan}
          t={t}
        />
      )}
    </div>
  )
}

export default Admin
