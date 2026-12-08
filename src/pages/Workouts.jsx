import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, ListChecks, Play, Plus, Trash2, X } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../auth-context.js'
import { PLANK_EXTRA_SECONDS, defaultExerciseModes, getModeGoal, subscribeToExerciseModes } from '../exercise-modes'
import { ensurePlayerProfile, recordMatch } from '../player-data'
import { useLanguage } from '../useLanguage'
import { GameDialog } from './Home'

// Свои программы тренировок хранятся в браузере игрока.
const STORAGE_KEY = 'nexus-workouts'
const PRESETS = [
  { id: 'preset-warmup', name: 'Быстрая разминка', preset: true, steps: [{ modeId: 'squats', target: 15 }, { modeId: 'pushups', target: 10 }, { modeId: 'plank', target: 20 }] },
  { id: 'preset-full', name: 'Сила всего тела', preset: true, steps: [{ modeId: 'pushups', target: 20 }, { modeId: 'squats', target: 30 }, { modeId: 'abs', target: 25 }, { modeId: 'plank', target: 40 }] },
]

const loadWorkouts = () => {
  try {
    const items = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(items) ? items : []
  } catch {
    return []
  }
}

const stepMode = (mode, target) => {
  const durationSeconds = mode.id === 'plank'
    ? Math.min(600, Math.max(mode.durationSeconds, target + PLANK_EXTRA_SECONDS))
    : mode.durationSeconds
  return { ...mode, opponent: target, durationSeconds, goal: getModeGoal({ ...mode, durationSeconds }) }
}

function Workouts() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const [modes, setModes] = useState(defaultExerciseModes)
  const [custom, setCustom] = useState(loadWorkouts)
  const [draftName, setDraftName] = useState('')
  const [draftSteps, setDraftSteps] = useState([{ modeId: 'pushups', target: 15 }])
  const [run, setRun] = useState(null) // { workout, index, results: [] , open }

  useEffect(() => subscribeToExerciseModes(setModes, () => {}), [])
  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(custom)) }, [custom])

  const modesById = useMemo(() => new Map(modes.map((mode) => [mode.id, mode])), [modes])
  const workouts = [...PRESETS, ...custom]
  const unitOf = (modeId) => t(modesById.get(modeId)?.unit || '')

  const saveDraft = (event) => {
    event.preventDefault()
    const name = draftName.trim()
    if (!name || draftSteps.length === 0) return
    setCustom((items) => [...items, { id: `w${Date.now()}`, name: name.slice(0, 40), steps: draftSteps }])
    setDraftName('')
    setDraftSteps([{ modeId: 'pushups', target: 15 }])
  }

  const updateStep = (index, patch) => setDraftSteps((steps) => steps.map((step, i) => (i === index ? { ...step, ...patch } : step)))

  const start = (workout) => setRun({ workout, index: 0, results: [], open: true })
  const current = run ? run.workout.steps[run.index] : null
  const currentMode = current && modesById.get(current.modeId) ? stepMode(modesById.get(current.modeId), current.target) : null
  const finished = run && run.index >= run.workout.steps.length

  const saveResult = async (match) => {
    await ensurePlayerProfile(user)
    const result = await recordMatch(user.uid, { ...match, countsForDaily: false })
    setRun((state) => ({ ...state, results: [...state.results, { modeId: match.modeId, reps: match.repetitions, win: match.outcome === 'win' }] }))
    return result
  }

  const closeDialog = () => setRun((state) => {
    const done = state.results.length > state.index
    return { ...state, open: false, index: done ? state.index + 1 : state.index }
  })

  return (
    <section className="content-page">
      <PageHeader eyebrow={t('ТВОЯ ПРОГРАММА')} title={t('Тренировки')} description={t('Собери программу из упражнений и пройди её подряд с камерой.')} />

      {run && (
        <section className="page-panel workout-run">
          <div className="workout-run-head">
            <h2><ListChecks size={18} /> {t(run.workout.name)}</h2>
            <button type="button" className="subtle-button" onClick={() => setRun(null)}><X size={15} /> {t('Завершить')}</button>
          </div>
          <ol className="workout-steps">
            {run.workout.steps.map((step, index) => {
              const result = run.results[index]
              return (
                <li key={index} className={index === run.index ? 'current' : result ? 'done' : ''}>
                  <span className="workout-step-num">{result ? <CheckCircle2 size={16} /> : index + 1}</span>
                  <strong>{t(modesById.get(step.modeId)?.title || step.modeId)}</strong>
                  <span>{t('цель')}: {step.target} {unitOf(step.modeId)}</span>
                  {result && <em className={result.win ? 'win' : 'loss'}>{result.reps} {unitOf(step.modeId)}</em>}
                </li>
              )
            })}
          </ol>
          {finished ? (
            <p className="workout-finished">🎉 {t('Программа пройдена! Выполнено целей: {n} из {total}.')
              .replace('{n}', run.results.filter((item) => item.win).length).replace('{total}', run.workout.steps.length)}</p>
          ) : (
            <button type="button" className="hero-cta" onClick={() => setRun((state) => ({ ...state, open: true }))}>
              <Play size={15} /> {t(run.index === 0 && run.results.length === 0 ? 'Начать' : 'Следующее упражнение')}: {t(modesById.get(current.modeId)?.title || '')}
            </button>
          )}
        </section>
      )}

      <div className="workout-grid">
        {workouts.map((workout) => (
          <article className="page-panel workout-card" key={workout.id}>
            <div className="workout-card-head">
              <h2>{t(workout.name)}</h2>
              {!workout.preset && (
                <button type="button" className="icon-action" aria-label={t('Удалить')} onClick={() => setCustom((items) => items.filter((item) => item.id !== workout.id))}><Trash2 size={15} /></button>
              )}
            </div>
            <ul>
              {workout.steps.map((step, index) => (
                <li key={index}>{t(modesById.get(step.modeId)?.title || step.modeId)} — {step.target} {unitOf(step.modeId)}</li>
              ))}
            </ul>
            <button type="button" className="friend-add-button" onClick={() => start(workout)} disabled={Boolean(run && !finished)}><Play size={15} /> {t('Начать')}</button>
          </article>
        ))}
      </div>

      <form className="page-panel workout-builder" onSubmit={saveDraft}>
        <h2><Plus size={18} /> {t('Новая программа')}</h2>
        <input value={draftName} maxLength={40} onChange={(event) => setDraftName(event.target.value)} placeholder={t('Название, например «Утренняя зарядка»')} />
        {draftSteps.map((step, index) => (
          <div className="workout-builder-row" key={index}>
            <select value={step.modeId} onChange={(event) => updateStep(index, { modeId: event.target.value })}>
              {modes.map((mode) => <option key={mode.id} value={mode.id}>{t(mode.title)}</option>)}
            </select>
            <input type="number" min={1} max={300} value={step.target} onChange={(event) => updateStep(index, { target: Math.max(1, Math.min(300, Number(event.target.value) || 1)) })} />
            <span>{unitOf(step.modeId)}</span>
            <button type="button" className="icon-action" aria-label={t('Удалить')} disabled={draftSteps.length === 1} onClick={() => setDraftSteps((steps) => steps.filter((_, i) => i !== index))}><X size={14} /></button>
          </div>
        ))}
        <div className="report-actions">
          <button type="button" className="subtle-button" disabled={draftSteps.length >= 8} onClick={() => setDraftSteps((steps) => [...steps, { modeId: 'squats', target: 20 }])}><Plus size={14} /> {t('Добавить упражнение')}</button>
          <button type="submit" className="friend-add-button" disabled={!draftName.trim()}>{t('Сохранить программу')}</button>
        </div>
        <p className="settings-note">{t('Тренировки по программе дают XP, но не засчитываются в задание дня.')}</p>
      </form>

      {run?.open && currentMode && (
        <GameDialog key={run.index} mode={currentMode} onClose={closeDialog} onSaveResult={saveResult} />
      )}
    </section>
  )
}

export default Workouts
