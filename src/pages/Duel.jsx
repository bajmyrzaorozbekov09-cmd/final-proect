import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Eye, Link2, Swords, Timer, Trophy } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../auth-context.js'
import { defaultExerciseModes, subscribeToExerciseModes } from '../exercise-modes'
import {
  createDuel,
  defaultDuelSettings,
  joinDuel,
  normalizeDuelCode,
  subscribeToDuelSettings,
} from '../duel-data'
import { ensurePlayerProfile, recordMatch } from '../player-data'
import { useLanguage } from '../useLanguage'
import { GameDialog } from './Home'

const steps = [
  { icon: Swords, title: 'Создайте комнату', text: 'Выберите упражнение и получите код из 6 символов.' },
  { icon: Link2, title: 'Позовите друга', text: 'Отправьте ему ссылку или код — он войдёт в вашу комнату.' },
  { icon: Eye, title: 'Соревнуйтесь вживую', text: 'Общий таймер, счёт соперника обновляется сразу.' },
]

function Duel() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [modes, setModes] = useState(defaultExerciseModes)
  const [duel, setDuel] = useState(null) // { code, role, modeId, durationSeconds }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [pick, setPick] = useState(() => searchParams.get('mode') || '')
  const [settings, setSettings] = useState(defaultDuelSettings)
  const settingsRef = useRef(defaultDuelSettings)
  const [sessionSettings, setSessionSettings] = useState(defaultDuelSettings)
  useEffect(() => { settingsRef.current = settings }, [settings])

  useEffect(() => subscribeToDuelSettings(setSettings, (settingsError) => {
    console.error('Duel settings subscription failed:', settingsError)
  }), [])

  useEffect(() => subscribeToExerciseModes(setModes, (subscriptionError) => {
    console.error('Firestore exercise modes subscription failed:', subscriptionError)
  }), [])

  const activeModeKey = modes.map((mode) => mode.id).join(',')
  const saveMatch = useCallback(async (match) => {
    await ensurePlayerProfile(user)
    return recordMatch(user.uid, match, activeModeKey.split(','))
  }, [user, activeModeKey])

  const enterDuel = useCallback(async (rawCode) => {
    const code = normalizeDuelCode(rawCode)
    if (!settingsRef.current.enabled) {
      setError(t('Дуэли временно выключены администратором.'))
      return
    }
    if (code.length !== 6) {
      setError(t('Код комнаты — 6 символов.'))
      return
    }
    setBusy(true)
    setError('')
    try {
      await ensurePlayerProfile(user)
      const joined = await joinDuel(user, code)
      setSessionSettings(settingsRef.current)
      setDuel({ code, ...joined })
      setJoinCode('')
    } catch (joinError) {
      console.error('Duel join failed:', joinError)
      const known = joinError?.message?.startsWith('Комната') || joinError?.message?.startsWith('В этой')
      setError(t(known ? joinError.message : 'Не удалось войти в комнату.'))
    } finally {
      setBusy(false)
    }
  }, [user, t])

  // Вход по ссылке-приглашению /duel?duel=КОД (код сохраняется и при переходе через страницу входа).
  const linkCode = searchParams.get('duel')
  useEffect(() => {
    const pending = linkCode || sessionStorage.getItem('nexus-pending-duel')
    if (!pending) return
    sessionStorage.removeItem('nexus-pending-duel')
    if (linkCode) setSearchParams({}, { replace: true })
    Promise.resolve().then(() => enterDuel(pending))
  }, [linkCode, setSearchParams, enterDuel])

  const modeId = [pick, modes[0]?.id].find((id) => id && modes.some((mode) => mode.id === id)) || ''

  // Вызов конкретного друга: /duel?invite=UID&name=Имя (со страницы «Друзья» или реванш).
  const [invite, setInvite] = useState(() => (searchParams.get('invite')
    ? { uid: searchParams.get('invite'), name: searchParams.get('name') || '' }
    : null))

  const createRoom = async (invited = invite, chosenModeId = modeId) => {
    const mode = modes.find((item) => item.id === chosenModeId)
    if (!mode) return
    if (!settings.enabled) {
      setError(t('Дуэли временно выключены администратором.'))
      return
    }
    setBusy(true)
    setError('')
    try {
      await ensurePlayerProfile(user)
      const code = await createDuel(user, mode, invited)
      setSessionSettings(settingsRef.current)
      setDuel({ code, role: 'host', modeId: mode.id, durationSeconds: mode.durationSeconds, invitedName: invited?.name || '' })
      setInvite(null)
    } catch (createError) {
      console.error('Duel create failed:', createError)
      setError(t('Не удалось создать комнату. Попробуйте ещё раз.'))
    } finally {
      setBusy(false)
    }
  }

  const duelMode = useMemo(() => {
    if (!duel) return null
    const base = modes.find((mode) => mode.id === duel.modeId) || defaultExerciseModes.find((mode) => mode.id === duel.modeId)
    return base ? { ...base, durationSeconds: duel.durationSeconds || base.durationSeconds } : null
  }, [duel, modes])
  // Настройки фиксируются при входе в комнату, чтобы их изменение не сбило идущий раунд.
  const duelSession = useMemo(() => (duel ? {
    code: duel.code,
    role: duel.role,
    invitedName: duel.invitedName || '',
    winXp: sessionSettings.winXp,
    lossXp: sessionSettings.lossXp,
    countdownSeconds: sessionSettings.countdownSeconds,
  } : null), [duel, sessionSettings])

  return (
    <section className="content-page">
      <PageHeader
        eyebrow={t('ИГРАЙ С ДРУГОМ')}
        title={t('Дуэль')}
        description={t('Соревнуйтесь с другом в реальном времени: каждый видит счёт соперника во время раунда.')}
      />

      {!settings.enabled && (
        <p className="duel-disabled" role="status">{t('Дуэли временно выключены администратором.')}</p>
      )}

      {invite && (
        <p className="duel-invite-note" role="status">
          <Swords size={16} /> {t('Вызов для {name}: выберите упражнение и нажмите «Вызвать». Друг получит приглашение.').replace('{name}', invite.name || t('друга'))}
          <button type="button" onClick={() => setInvite(null)}>{t('Отменить')}</button>
        </p>
      )}

      <section className="duel-panel" aria-label={t('Дуэль с другом')}>
        <div className="duel-panel-body">
          <div className="duel-panel-part">
            <label htmlFor="duel-mode">{t('Создать комнату')}</label>
            <div className="duel-panel-row">
              <select id="duel-mode" value={modeId} onChange={(event) => setPick(event.target.value)}>
                {modes.map((mode) => (
                  <option key={mode.id} value={mode.id}>{mode.title} · {mode.durationSeconds} {t('сек')}</option>
                ))}
              </select>
              <button type="button" onClick={() => createRoom()} disabled={busy || !modeId || !settings.enabled}>
                <Swords size={15} /> {t(busy ? 'Создание...' : invite ? 'Вызвать' : 'Создать')}
              </button>
            </div>
            <small>{t('Появится код — отправьте его другу.')}</small>
          </div>
          <form className="duel-panel-part" onSubmit={(event) => { event.preventDefault(); enterDuel(joinCode) }}>
            <label htmlFor="duel-code">{t('Войти по коду друга')}</label>
            <div className="duel-panel-row">
              <input
                id="duel-code"
                value={joinCode}
                onChange={(event) => setJoinCode(normalizeDuelCode(event.target.value))}
                placeholder="ABC123"
                maxLength={6}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck="false"
              />
              <button type="submit" disabled={busy || joinCode.length !== 6 || !settings.enabled}>{t('Войти')}</button>
            </div>
            <small>{t('Код из 6 символов, который прислал друг.')}</small>
          </form>
        </div>
        {error && <p className="duel-join-error" role="alert">{error}</p>}
      </section>

      <section className="page-panel">
        <div className="page-panel-heading"><h2>{t('Как играть')}</h2><span><Timer size={14} /> {t('Общий таймер для обоих')}</span></div>
        <ol className="duel-steps">
          {[...steps, {
            icon: Trophy,
            title: t('Победитель получает {xp} XP').replace('{xp}', settings.winXp),
            text: t('Проигравший — {xp} XP. Победа засчитывается в задание дня.').replace('{xp}', settings.lossXp),
          }].map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <span className="duel-steps-icon"><Icon size={18} /></span>
              <strong>{t(title)}</strong>
              <p>{t(text)}</p>
            </li>
          ))}
        </ol>
      </section>

      {duel && duelMode && (
        <GameDialog
          key={duel.code}
          mode={duelMode}
          duel={duelSession}
          onClose={() => setDuel(null)}
          onRematch={(opponent) => {
            setDuel(null)
            createRoom(opponent, duel.modeId)
          }}
          onSaveResult={saveMatch}
        />
      )}
    </section>
  )
}

export default Duel
