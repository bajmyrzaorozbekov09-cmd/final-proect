import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Activity,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  Circle,
  Crown,
  Dumbbell,
  Flame,
  Gift,
  PersonStanding,
  Play,
  ShieldCheck,
  Star,
  Swords,
  Trophy,
} from 'lucide-react'
import Avatar from '../components/Avatar'
import { useAuth } from '../auth-context.js'
import { DIFFICULTIES, applyDifficulty, defaultExerciseModes, getDifficulty, personalizeMode, subscribeToExerciseModes } from '../exercise-modes'
import {
  cancelDuel,
  finishDuel,
  getDuelLink,
  startDuel,
  subscribeToDuel,
  updateDuelScore,
} from '../duel-data'
import {
  ensurePlayerProfile,
  getDailyProgress,
  getPlayerLevel,
  getStreak,
  STREAK_MILESTONES,
  getVisibleLeaderboard,
  recordPlayerReward,
  recordMatch,
  subscribeToLeaderboard,
  subscribeToPlayerProfile,
  subscribeToRecentMatches,
} from '../player-data'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { computeAchievements } from '../achievements'
import { beep, speak, vibrate } from '../feedback'
import { FriendsWidget, TipWidget, WeeklyChallengeWidget, WeeklyWidget } from '../components/SideWidgets'
import { useLanguage } from '../useLanguage'
import { useToday } from '../useToday'

const modeIcons = { Dumbbell, PersonStanding, Activity }
const modePhotos = {
  pushups: '/exercises/pushups.png',
  squats: '/exercises/squats.png',
  abs: '/exercises/abs.png',
  plank: '/exercises/plank.png',
}


const poseConnections = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27],
  [27, 29], [29, 31], [27, 31], [24, 26], [26, 28],
  [28, 30], [30, 32], [28, 32],
]

const drawPoseSkeleton = (canvas, video, landmarks) => {
  if (!canvas) return
  const context = canvas.getContext('2d')
  if (!context || !video.videoWidth || !video.videoHeight) return

  const bounds = canvas.getBoundingClientRect()
  const pixelRatio = window.devicePixelRatio || 1
  const width = bounds.width
  const height = bounds.height
  const backingWidth = Math.round(width * pixelRatio)
  const backingHeight = Math.round(height * pixelRatio)
  if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
    canvas.width = backingWidth
    canvas.height = backingHeight
  }
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
  context.clearRect(0, 0, width, height)

  const scale = Math.max(width / video.videoWidth, height / video.videoHeight)
  const offsetX = (width - video.videoWidth * scale) / 2
  const offsetY = (height - video.videoHeight * scale) / 2
  const visible = (point) => point && (point.visibility ?? 1) >= 0.35
  const position = (point) => ({
    x: offsetX + point.x * video.videoWidth * scale,
    y: offsetY + point.y * video.videoHeight * scale,
  })

  context.lineWidth = 3
  context.lineCap = 'round'
  context.strokeStyle = '#54f6ff'
  context.shadowColor = '#54f6ff'
  context.shadowBlur = 12

  poseConnections.forEach(([start, end]) => {
    const first = landmarks[start]
    const second = landmarks[end]
    if (!visible(first) || !visible(second)) return

    const from = position(first)
    const to = position(second)
    context.beginPath()
    context.moveTo(from.x, from.y)
    context.lineTo(to.x, to.y)
    context.stroke()
  })

  context.shadowBlur = 8
  context.fillStyle = '#d7ffff'
  landmarks.forEach((point) => {
    if (!visible(point)) return
    const { x, y } = position(point)
    context.beginPath()
    context.arc(x, y, 4, 0, Math.PI * 2)
    context.fill()
  })
}

const clearPoseSkeleton = (canvas) => {
  const context = canvas?.getContext('2d')
  if (context) context.clearRect(0, 0, canvas.width, canvas.height)
}

const getJointAngle = (landmarks, jointIndices) => {
  const [a, b, c] = jointIndices.map((index) => landmarks[index])
  if ([a, b, c].some((point) => !point || (point.visibility ?? 1) < 0.5)) return null

  const radians = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x)
  const degrees = Math.abs((radians * 180) / Math.PI) % 360
  return degrees > 180 ? 360 - degrees : degrees
}

// Точка распознана и находится в кадре.
const isPointInFrame = (point) => Boolean(point)
  && (point.visibility ?? 1) >= 0.5
  && point.x >= 0 && point.x <= 1
  && point.y >= 0 && point.y <= 1

// Тело от шеи до колен в кадре: цепочка плечо (основание шеи) → бедро → колено
// хотя бы с одной стороны (при съёмке сбоку дальняя сторона закрыта).
// Лицо не требуем: в отжиманиях и планке оно смотрит в пол и часто не распознаётся.
// MediaPipe: 11/12 — плечи, 23/24 — бёдра, 25/26 — колени.
const isBodyInFrame = (landmarks) => {
  const sideVisible = (shoulder, hip, knee) => [shoulder, hip, knee].every((index) => isPointInFrame(landmarks[index]))
  return sideVisible(11, 23, 25) || sideVisible(12, 24, 26)
}

// Пауза включается только если тело пропало из кадра дольше ~0,5 с,
// чтобы мелкое «мигание» распознавания не сбивало подсчёт.
const OUT_OF_FRAME_PAUSE_CHECKS = 8

const getBestJointAngle = (landmarks, leftIndices, rightIndices) => {
  const leftAngle = getJointAngle(landmarks, leftIndices)
  const rightAngle = getJointAngle(landmarks, rightIndices)
  if (leftAngle === null) return rightAngle
  if (rightAngle === null) return leftAngle
  return (leftAngle + rightAngle) / 2
}

// 1 день, 2 дня, 5 дней
const dayWord = (count) => {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return 'день'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'дня'
  return 'дней'
}

// Ударный режим: пламя, число дней, последние 7 дней и путь до следующей награды.
function StreakCard({ streak }) {
  const { t } = useLanguage()
  const { days, doneToday } = streak
  const state = doneToday ? 'done' : days > 0 ? 'active' : 'idle'
  const lastStreakDay = doneToday ? 0 : 1 // сколько дней назад был последний засчитанный день
  const locale = document.documentElement.lang || 'ru'
  const week = Array.from({ length: 7 }, (_, index) => {
    const back = 6 - index
    const date = new Date()
    date.setDate(date.getDate() - back)
    const filled = back >= lastStreakDay && back < lastStreakDay + days
    return {
      key: back,
      label: date.toLocaleDateString(locale, { weekday: 'narrow' }),
      filled,
      today: back === 0,
    }
  })
  const next = STREAK_MILESTONES.find((milestone) => milestone.days > days)
  const previous = [...STREAK_MILESTONES].reverse().find((milestone) => milestone.days <= days)?.days ?? 0
  const share = next ? (days - previous) / (next.days - previous) : 1

  return (
    <div className={`streak-card ${state}`} title={t('Выполняйте все упражнения задания дня каждый день. Пропустите день — режим начнётся заново.')}>
      <div className="streak-top">
        <div className="streak-flame" aria-hidden="true">
          <span className="streak-flame-glow" />
          <Flame className="streak-flame-back" />
          <Flame className="streak-flame-front" />
        </div>
        <div className="streak-count">
          <strong>{days}</strong>
          <span>{t(dayWord(days))}</span>
        </div>
        <div className="streak-text">
          <small>{t('Ударный режим')}</small>
          <em>{doneToday ? t('Сегодня ✓') : days > 0 ? t('Сделай всё сегодня!') : t('Начни сегодня')}</em>
        </div>
      </div>
      <ol className="streak-week" aria-label={t('Последние 7 дней')}>
        {week.map((day) => (
          <li key={day.key} className={`${day.filled ? 'on' : ''} ${day.today ? 'today' : ''}`}>
            <i>{day.filled ? <Flame size={10} /> : null}</i>
            <span>{day.label}</span>
          </li>
        ))}
      </ol>
      <div className="streak-goal">
        <div className="streak-goal-bar"><i style={{ width: `${Math.min(share, 1) * 100}%` }} /></div>
        <span>{next
          ? t('До награды +{xp} XP: {n} из {goal}').replace('{xp}', next.xp).replace('{n}', days).replace('{goal}', next.days)
          : t('Все награды открыты!')}</span>
      </div>
    </div>
  )
}

function ProfileCard({ profile, rank, daily, streak }) {
  const { t } = useLanguage()
  const { user } = useAuth()
  const displayName = user.displayName || user.email?.split('@')[0] || t('Игрок')
  const xp = profile?.xp ?? 0
  const level = getPlayerLevel(profile)
  const doneCount = daily.required.length - daily.remaining.length
  const dailyShare = daily.completed ? 1 : daily.required.length ? doneCount / daily.required.length : 0

  return (
    <section className="profile-card">
      <div className="profile-main">
        <div className="profile-avatar"><Avatar photoURL={user.photoURL} name={displayName} level={level} /></div>
        <div className="profile-info">
          <strong>{displayName}</strong>
          <span>{t('Уровень {level}').replace('{level}', level)}</span>
          <div className="progress" title={t('Задание дня')}><i style={{ width: `${dailyShare * 100}%` }} /></div>
        </div>
      </div>
      <div className="profile-xp">
        {daily.completed
          ? t('Задание дня выполнено')
          : t('Задание дня: {done} / {total}').replace('{done}', doneCount).replace('{total}', daily.required.length)}
        {' · '}{xp.toLocaleString()} XP
      </div>
      <div className="profile-stats">
        <div><Trophy /><strong>{rank ? `#${rank}` : '—'}</strong><span>{t('Рейтинг')}</span></div>
        <div><Swords /><strong>{profile?.wins ?? 0}</strong><span>{t('Победы')}</span></div>
        <div><ShieldCheck /><strong>{profile?.losses ?? 0}</strong><span>{t('Поражения')}</span></div>
      </div>
      <StreakCard streak={streak} />
    </section>
  )
}

const HERO_SLIDE_MS = 4000

function Hero({ modes, playersCount, level, streakDays, onStart, onDuel }) {
  const { t } = useLanguage()
  const slides = modes.filter((mode) => modePhotos[mode.id])
  const [slide, setSlide] = useState(0)
  const [paused, setPaused] = useState(false)
  const current = slides.length ? slides[slide % slides.length] : null

  useEffect(() => {
    if (paused || slides.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const timer = setInterval(() => setSlide((value) => (value + 1) % slides.length), HERO_SLIDE_MS)
    return () => clearInterval(timer)
  }, [paused, slides.length])

  const active = slide % (slides.length || 1)
  const number = (value) => String(value).padStart(2, '0')

  return (
    <section className="hero-panel hero-poster">
      <div className="poster-photo" aria-hidden="true">
        {slides.map((mode, index) => (
          <img key={mode.id} className={index === active ? 'shown' : ''} src={modePhotos[mode.id]} alt="" />
        ))}
      </div>
      <div className="poster-copy">
        <span className="poster-kicker">{current ? `${number(active + 1)} / ${number(slides.length)} · ${t(current.title)}` : 'Nexus Battle'}</span>
        <h1>Nexus<br /><span>Battle</span></h1>
        <p>{t('Покажи свои навыки')} {t('и стань лучшим в рейтинге!')}</p>
        <div className="poster-actions">
          <button type="button" className="poster-cta" onClick={() => onStart(current?.id)}><Play size={15} /> {t('Начать тренировку')}</button>
          <button type="button" className="poster-link" onClick={onDuel}><Swords size={15} /> {t('Дуэль с другом')}</button>
        </div>
        <dl className="poster-stats">
          <div><dt>{t('игроков')}</dt><dd>{playersCount}</dd></div>
          <div><dt><Crown size={11} /> {t('Уровень')}</dt><dd>{level}</dd></div>
          <div className={streakDays > 0 ? 'hot' : ''}><dt><Flame size={11} /> {t(dayWord(streakDays))}</dt><dd>{streakDays}</dd></div>
        </dl>
      </div>
      {slides.length > 1 && (
        <div className={`poster-tabs ${paused ? 'paused' : ''}`} role="tablist" aria-label={t('Упражнения')} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
          {slides.map((mode, index) => (
            <button key={mode.id} type="button" role="tab" aria-selected={index === active} className={index === active ? 'active' : ''} onClick={() => setSlide(index)}>
              <i key={index === active ? slide : 'idle'} style={{ animationDuration: `${HERO_SLIDE_MS}ms` }} />
              <small>{number(index + 1)}</small> {t(mode.title)}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

function ModeCard({ mode, selected, onSelect }) {
  const { t } = useLanguage()
  const Icon = modeIcons[mode.icon] || Activity
  const photo = modePhotos[mode.id]
  return (
    <button
      className={`mode-card ${mode.tone} ${selected ? 'selected' : ''}`}
      type="button"
      onClick={() => onSelect(mode.id)}
    >
      <div className="mode-art">
        {photo ? <img className="mode-photo" src={photo} alt="" loading="lazy" decoding="async" /> : <Icon />}
      </div>
      <h3>{mode.title}</h3>
      <p>{t(mode.description)}</p>
      <div className="mode-footer">
        <span>{t('Победи: {n} {unit}').replace('{n}', mode.opponent).replace('{unit}', t(mode.unit))} · {mode.goal}</span>
        <span className="mode-arrow" aria-hidden="true"><ChevronRight /></span>
      </div>
    </button>
  )
}

// duel — { code, role } для дуэли с другом в реальном времени; без него — игра против бота.
export function GameDialog({ mode, onClose, onSaveResult, duel = null, onRematch = null }) {
  const { t } = useLanguage()
  const exercise = mode
  const difficulty = DIFFICULTIES[mode.difficulty] || DIFFICULTIES.normal
  const videoRef = useRef(null)
  const skeletonCanvasRef = useRef(null)
  const poseLandmarkerRef = useRef(null)
  const animationFrameRef = useRef(null)
  const movementPhaseRef = useRef('idle')
  const lastRepAtRef = useRef(0)
  const lastPoseAtRef = useRef(0)
  const plankTimeRef = useRef(0)
  const repetitionsRef = useRef(0)
  const smoothedAngleRef = useRef(null)   // EMA-сглаженный угол
  const outOfFrameChecksRef = useRef(0)   // сколько проверок подряд тело не в кадре

  // Голос, звук и вибрация на каждое засчитанное повторение (настраивается в «Настройках»).
  const playRepSound = useCallback((count) => {
    speak(count)
    beep()
    vibrate(35)
  }, [])
  const [cameraError, setCameraError] = useState('')
  const [cameraReady, setCameraReady] = useState(false)
  const [trackingStatus, setTrackingStatus] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [starting, setStarting] = useState(false)
  const [seconds, setSeconds] = useState(exercise.durationSeconds)
  // Длительность фиксируется при старте раунда, чтобы изменение режима в админке не сбило идущий раунд.
  const roundDurationRef = useRef(exercise.durationSeconds)
  const [repetitions, setRepetitions] = useState(0)
  const [rewarded, setRewarded] = useState(false)
  const [savingResult, setSavingResult] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [levelUp, setLevelUp] = useState(null)
  const [streakUp, setStreakUp] = useState(null)

  /* ── Дуэль ── */
  const [room, setRoom] = useState(null)
  const [roomError, setRoomError] = useState('')
  const [countdown, setCountdown] = useState(null)
  const [poseReady, setPoseReady] = useState(false)
  const [duelFinished, setDuelFinished] = useState(false)
  const [waitTimedOut, setWaitTimedOut] = useState(false)
  const [duelOutcome, setDuelOutcome] = useState(null) // 'win' | 'loss' | 'draw'
  const [linkCopied, setLinkCopied] = useState(false)
  const duelStartedRef = useRef(false)
  const duelSavedRef = useRef(false)
  const opponentRole = duel?.role === 'host' ? 'guest' : 'host'
  const opponentName = room?.[`${opponentRole}Name`] || t('Соперник')
  const opponentPhoto = room?.[`${opponentRole}Photo`] || ''
  const opponentCount = room?.[`${opponentRole}Count`] ?? 0
  const opponentDone = room?.[`${opponentRole}Done`] === true
  const unitLabel = exercise.id === 'plank' ? t('секунд') : t('повторений')

  useEffect(() => {
    if (!duel) return undefined
    return subscribeToDuel(duel.code, (nextRoom) => {
      setRoom(nextRoom)
      if (nextRoom?.status === 'cancelled') {
        // Дуэль отменили (игрок вышел или администратор) — останавливаем раунд без записи результата.
        if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current)
        animationFrameRef.current = null
        clearPoseSkeleton(skeletonCanvasRef.current)
        setIsRecording(false)
        setCountdown(null)
      }
      if (!nextRoom) setRoomError(t('Комната не найдена.'))
    }, (error) => {
      console.error('Duel subscription failed:', error)
      setRoomError(t('Нет связи с комнатой. Проверьте интернет.'))
    })
  }, [duel, t])

  useEffect(() => {
    let stream
    let active = true

    navigator.mediaDevices?.getUserMedia({ video: true, audio: false })
      .then((cameraStream) => {
        if (!active) {
          cameraStream.getTracks().forEach((track) => track.stop())
          return
        }
        stream = cameraStream
        if (videoRef.current) {
          videoRef.current.srcObject = cameraStream
          videoRef.current.onloadedmetadata = () => {
            if (active) setCameraReady(true)
          }
        }
      })
      .catch(() => {
        if (active) setCameraError('Разрешите доступ к камере')
      })

    return () => {
      active = false
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  useEffect(() => () => {
    poseLandmarkerRef.current?.close()
  }, [])

  const finishRecording = useCallback(async () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }
    clearPoseSkeleton(skeletonCanvasRef.current)
    setIsRecording(false)

    const reps = repetitionsRef.current
    if (duel) {
      // В дуэли итог считается, когда закончат оба (или соперник пропадёт).
      setDuelFinished(true)
      finishDuel(duel.code, duel.role, reps).catch((error) => console.error('Duel finish failed:', error))
      return
    }
    if (reps < 1 || rewarded) return

    const won = reps >= exercise.opponent
    setSavingResult(true)
    setSaveError('')
    try {
      const result = await onSaveResult({
        modeId: exercise.id,
        exerciseTitle: exercise.title,
        outcome: won ? 'win' : 'loss',
        xpEarned: won ? difficulty.winXp : difficulty.lossXp,
        countsForDaily: difficulty.countsForDaily,
        repetitions: reps,
        resultUnit: exercise.unit,
      })
      if (result?.leveledUp) setLevelUp(result.level)
      if (result?.streak) setStreakUp(result.streak)
      setRewarded(true)
    } catch (error) {
      console.error('Firebase game result save failed:', error)
      const errorCode = typeof error?.code === 'string' ? error.code : ''
      setSaveError(t(errorCode.endsWith('permission-denied')
        ? 'Firebase запретил сохранение результата. Опубликуйте актуальные правила Firestore.'
        : 'Не удалось сохранить результат в Firebase. Попробуйте ещё раз.'))
    } finally {
      setSavingResult(false)
    }
  }, [rewarded, duel, exercise.id, exercise.opponent, exercise.title, exercise.unit, onSaveResult, t, difficulty])

  useEffect(() => {
    if (!isRecording) return undefined

    const trackPose = () => {
      const video = videoRef.current
      const landmarker = poseLandmarkerRef.current
      if (!video || !landmarker || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        animationFrameRef.current = requestAnimationFrame(trackPose)
        return
      }

      const now = performance.now()
      if (now - lastPoseAtRef.current >= 60) {
        const elapsed = Math.min((now - lastPoseAtRef.current) / 1000, 0.2)
        lastPoseAtRef.current = now
        const result = landmarker.detectForVideo(video, now)
        const landmarks = result.landmarks[0]

        const bodyInFrame = Boolean(landmarks) && isBodyInFrame(landmarks)
        outOfFrameChecksRef.current = bodyInFrame ? 0 : outOfFrameChecksRef.current + 1

        if (landmarks && !bodyInFrame) {
          // Не считаем, пока тело не видно от шеи до колен.
          drawPoseSkeleton(skeletonCanvasRef.current, video, landmarks)
          if (outOfFrameChecksRef.current >= OUT_OF_FRAME_PAUSE_CHECKS) {
            // Тело пропало надолго: незаконченное повторение сбрасываем,
            // чтобы оно не засчиталось, когда игрок вернётся в кадр.
            movementPhaseRef.current = 'idle'
            smoothedAngleRef.current = null
            setTrackingStatus(t('Подсчёт на паузе: отойдите, чтобы камера видела тело от шеи до колен'))
          }
        } else if (landmarks) {
          drawPoseSkeleton(skeletonCanvasRef.current, video, landmarks)
          setTrackingStatus(t('Автоматический подсчёт включён'))
          let angle
          if (exercise.id === 'squats') {
            angle = getBestJointAngle(landmarks, [23, 25, 27], [24, 26, 28])
          } else if (exercise.id === 'abs') {
            angle = getBestJointAngle(landmarks, [11, 23, 25], [12, 24, 26])
          } else if (exercise.id === 'plank') {
            angle = getBestJointAngle(landmarks, [11, 23, 27], [12, 24, 28])
            if (angle !== null && angle >= 150) {
              plankTimeRef.current += elapsed
              const plankSeconds = Math.floor(plankTimeRef.current)
              setRepetitions((current) => {
                if (current === plankSeconds) return current
                repetitionsRef.current = plankSeconds
                if (plankSeconds % 5 === 0 && plankSeconds > 0) playRepSound(plankSeconds)
                return plankSeconds
              })
            }
          } else {
            angle = getBestJointAngle(landmarks, [11, 13, 15], [12, 14, 16])
          }

          if (exercise.id !== 'plank' && angle !== null) {
            // EMA сглаживание: α=0.6 — быстро реагирует но убирает резкие скачки от тряски
            const alpha = 0.6
            smoothedAngleRef.current = smoothedAngleRef.current === null
              ? angle
              : alpha * angle + (1 - alpha) * smoothedAngleRef.current
            const smoothed = smoothedAngleRef.current

            const thresholds = exercise.id === 'squats'
              ? { down: 115, up: 150 }
              : exercise.id === 'abs'
                ? { down: 125, up: 150 }
                : { down: 115, up: 150 }

            if (smoothed <= thresholds.down) {
              movementPhaseRef.current = 'down'
            }
            if (
              smoothed >= thresholds.up
              && movementPhaseRef.current === 'down'
              && now - lastRepAtRef.current >= 400
            ) {
              movementPhaseRef.current = 'up'
              lastRepAtRef.current = now
              setRepetitions((current) => {
                if (current + 1 > roundDurationRef.current * 3) return current
                repetitionsRef.current = current + 1
                playRepSound(current + 1)
                return current + 1
              })
            }
          }
        } else {
          clearPoseSkeleton(skeletonCanvasRef.current)
          setTrackingStatus(t('Встаньте так, чтобы камера видела всё тело'))
        }
      }
      animationFrameRef.current = requestAnimationFrame(trackPose)
    }

    animationFrameRef.current = requestAnimationFrame(trackPose)
    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }
  }, [isRecording, mode, mode.id, exercise.id, t, playRepSound])

  useEffect(() => {
    if (!isRecording) return undefined

    speak(t('Начали!'))
    const timer = window.setInterval(() => {
      setSeconds((current) => {
        const next = Math.max(current - 1, 0)
        if (next === 10) speak(t('Осталось 10 секунд!'), { interrupt: false })
        if (next > 0 && next <= 3) { beep(660, 0.1); vibrate(20) }
        if (next === 0) { speak(t('Время!')); vibrate([80, 60, 80]) }
        return next
      })
    }, 1000)
    const stopTimer = window.setTimeout(finishRecording, roundDurationRef.current * 1000)

    return () => {
      window.clearInterval(timer)
      window.clearTimeout(stopTimer)
    }
  }, [isRecording, finishRecording, t])
  const loadPoseModel = useCallback(async () => {
    if (poseLandmarkerRef.current) return true
    setTrackingStatus(t('Загрузка автоматического подсчёта...'))
    try {
      if (!poseLandmarkerRef.current) {
        const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision')
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm',
        )
        poseLandmarkerRef.current = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5,
        })
      }
    } catch (error) {
      console.error('Pose detection initialization failed:', error)
      setTrackingStatus(t('Не удалось загрузить автоматический подсчёт. Проверьте интернет и попробуйте снова.'))
      return false
    }
    setPoseReady(true)
    return true
  }, [t])

  const beginRound = useCallback((durationSeconds) => {
    repetitionsRef.current = 0
    setRepetitions(0)
    roundDurationRef.current = durationSeconds
    setSeconds(durationSeconds)
    setRewarded(false)
    setLevelUp(null)
    setStreakUp(null)
    setSaveError('')
    movementPhaseRef.current = 'idle'
    lastRepAtRef.current = 0
    lastPoseAtRef.current = 0
    plankTimeRef.current = 0
    smoothedAngleRef.current = null
    outOfFrameChecksRef.current = 0
    setIsRecording(true)
  }, [])

  const startRecording = async () => {
    if (!videoRef.current?.srcObject) {
      setCameraError('Камера ещё не подключена')
      return
    }
    setStarting(true)
    const loaded = await loadPoseModel()
    setStarting(false)
    if (loaded) beginRound(exercise.durationSeconds)
  }

  // Дуэль: модель подсчёта загружаем заранее, пока ждём друга.
  useEffect(() => {
    if (!duel || !cameraReady) return
    Promise.resolve().then(loadPoseModel)
  }, [duel, cameraReady, loadPoseModel])

  // Дуэль: оба игрока начинают по сигналу хозяина — общий отсчёт 3-2-1.
  const roomStatus = room?.status
  const roomDuration = room?.durationSeconds
  useEffect(() => {
    if (!duel || roomStatus !== 'playing' || duelStartedRef.current) return
    duelStartedRef.current = true
    const duration = roomDuration || exercise.durationSeconds
    let remaining = (duel.countdownSeconds || 3) + 1
    let timer = null
    const tick = () => {
      remaining -= 1
      if (remaining > 0) {
        setCountdown(remaining)
        return
      }
      window.clearInterval(timer)
      setCountdown(null)
      loadPoseModel().then((loaded) => {
        if (loaded) beginRound(duration)
        else finishDuel(duel.code, duel.role, 0).catch(() => {})
      })
    }
    window.setTimeout(tick, 0)
    timer = window.setInterval(tick, 1000)
  }, [duel, roomStatus, roomDuration, exercise.durationSeconds, loadPoseModel, beginRound])

  // Дуэль: свой счёт сразу отправляем сопернику.
  useEffect(() => {
    if (!duel || !isRecording || repetitions < 1) return
    updateDuelScore(duel.code, duel.role, repetitions).catch((error) => console.error('Duel score update failed:', error))
  }, [duel, isRecording, repetitions])

  // Дуэль: если соперник пропал и не закончил, через 15 с подводим итог по его последнему счёту.
  useEffect(() => {
    if (!duelFinished) return undefined
    const timer = window.setTimeout(() => setWaitTimedOut(true), 15000)
    return () => window.clearTimeout(timer)
  }, [duelFinished])

  // Дуэль: итог и запись результата.
  useEffect(() => {
    if (!duel || !duelFinished || duelSavedRef.current) return
    if (!(roomStatus === 'finished' || opponentDone || waitTimedOut)) return
    duelSavedRef.current = true
    const mine = repetitionsRef.current
    const outcome = mine > opponentCount ? 'win' : mine < opponentCount ? 'loss' : 'draw'
    setDuelOutcome(outcome)
    if (outcome === 'draw' || mine < 1) {
      setRewarded(true)
      return
    }
    setSavingResult(true)
    onSaveResult({
      modeId: exercise.id,
      exerciseTitle: `${exercise.title} · ${t('дуэль')}`.slice(0, 60),
      outcome,
      xpEarned: outcome === 'win' ? (duel.winXp || 100) : (duel.lossXp || 50),
      repetitions: mine,
      resultUnit: exercise.unit,
      duel: true,
    })
      .then((result) => { if (result?.leveledUp) setLevelUp(result.level)
      if (result?.streak) setStreakUp(result.streak) })
      .catch((error) => {
        console.error('Duel result save failed:', error)
        setSaveError(t('Не удалось сохранить результат в Firebase. Попробуйте ещё раз.'))
      })
      .finally(() => {
        setSavingResult(false)
        setRewarded(true)
      })
  }, [duel, duelFinished, roomStatus, opponentDone, opponentCount, waitTimedOut, exercise.id, exercise.title, exercise.unit, onSaveResult, t])

  const handleClose = () => {
    if (duel && room) {
      if (room.status === 'waiting' || room.status === 'ready') {
        cancelDuel(duel.code).catch(() => {})
      } else if (room.status === 'playing' && !room[`${duel.role}Done`]) {
        finishDuel(duel.code, duel.role, repetitionsRef.current).catch(() => {})
      }
    }
    onClose()
  }

  const copyDuelLink = async () => {
    try {
      await navigator.clipboard.writeText(getDuelLink(duel.code))
      setLinkCopied(true)
      window.setTimeout(() => setLinkCopied(false), 2000)
    } catch {
      setLinkCopied(false)
    }
  }

  const shareDuelLink = () => {
    const link = getDuelLink(duel.code)
    if (navigator.share) {
      navigator.share({ title: 'NEXUS BATTLE', text: t('Дуэль: {mode}. Код: {code}').replace('{mode}', exercise.title).replace('{code}', duel.code), url: link }).catch(() => {})
    } else {
      copyDuelLink()
    }
  }

  const inLobby = Boolean(duel) && !isRecording && !duelFinished && countdown === null
  const roomClosed = Boolean(duel) && room?.status === 'cancelled' && !duelFinished
  const myName = room?.[`${duel?.role}Name`] || t('Вы')
  const myPhoto = room?.[`${duel?.role}Photo`] || ''

  return createPortal(
    <div className={`exercise-fullscreen ${duel ? 'duel' : ''}`} role="dialog" aria-modal="true" aria-labelledby="game-title">
      {/* Видео на весь экран */}
      <video ref={videoRef} autoPlay muted playsInline />
      <canvas ref={skeletonCanvasRef} className="pose-skeleton-overlay" aria-hidden="true" />

      {/* Верхняя панель */}
      <div className="exercise-fs-top">
        <div className="exercise-fs-top-left">
          <span className="exercise-fs-title" id="game-title">
            {exercise.title}{duel ? ` · ${t('Дуэль')}` : ''}
          </span>
          {isRecording && (
            <>
              <span className="recording-badge">● {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
              <span className="exercise-counter">{repetitions} {unitLabel}</span>
            </>
          )}
          {!isRecording && !duel && (
            <span className="exercise-fs-opponent">
              {t('Соперник:')} <b>{exercise.opponent}</b> {t(exercise.unit)} · {t('Время:')} <b>{exercise.durationSeconds}</b> {t('сек')}
            </span>
          )}
          {!isRecording && duel && (
            <span className="exercise-fs-opponent">
              {t('Время:')} <b>{room?.durationSeconds || exercise.durationSeconds}</b> {t('сек')} · {t('Код:')} <b>{duel.code}</b>
            </span>
          )}
        </div>
        {duel && room?.[`${opponentRole}Uid`] && (
          <div className="duel-live" aria-live="polite">
            <Avatar photoURL={opponentPhoto} name={opponentName} small />
            <div>
              <span>{opponentName}</span>
              <b>{opponentCount}</b>
            </div>
            {opponentDone && <i>{t('закончил')}</i>}
          </div>
        )}
        <button className="exercise-fs-close" type="button" onClick={handleClose} aria-label={t('Закрыть')}>×</button>
      </div>

      {/* Статус камеры */}
      {!isRecording && !cameraError && !cameraReady && !inLobby && (
        <div className="exercise-fs-status">{t('Включение камеры...')}</div>
      )}
      {cameraError && !inLobby && <div className="exercise-fs-status error">{t(cameraError)}</div>}
      {isRecording && trackingStatus && (
        <div className="exercise-fs-tracking">{trackingStatus}</div>
      )}

      {/* Дуэль: комната ожидания */}
      {inLobby && !roomClosed && (
        <div className="duel-lobby">
          {cameraError && <p className="duel-error">{t(cameraError)}</p>}
          {roomError ? (
            <p className="duel-error">{roomError}</p>
          ) : !room ? (
            <p>{t('Подключение к комнате...')}</p>
          ) : room.status === 'waiting' ? (
            <>
              <span className="duel-lobby-label">{t('Код комнаты')}</span>
              <strong className="duel-code">{duel.code}</strong>
              <p>
                {duel.invitedName
                  ? t('Приглашение отправлено: {name}. Можно также отправить ссылку или код.').replace('{name}', duel.invitedName)
                  : t('Отправьте другу ссылку или код. Дуэль начнётся, когда он войдёт.')}
              </p>
              <div className="duel-lobby-actions">
                <button type="button" onClick={copyDuelLink}>{linkCopied ? t('Ссылка скопирована') : t('Скопировать ссылку')}</button>
                <button type="button" onClick={shareDuelLink}>{t('Поделиться')}</button>
              </div>
              <span className="duel-waiting">{t('Ждём друга...')}</span>
            </>
          ) : (
            <>
              <div className="duel-versus">
                <div><Avatar photoURL={myPhoto} name={myName} /><span>{myName}</span></div>
                <b>VS</b>
                <div><Avatar photoURL={opponentPhoto} name={opponentName} /><span>{opponentName}</span></div>
              </div>
              <p>
                {duel.role === 'host'
                  ? t('Друг в комнате! Встаньте перед камерой и нажмите «Начать дуэль».')
                  : t('Ждём, когда {name} начнёт дуэль. Встаньте перед камерой.').replace('{name}', opponentName)}
              </p>
              {!cameraReady && !cameraError && <span className="duel-waiting">{t('Включение камеры...')}</span>}
              {cameraReady && !poseReady && <span className="duel-waiting">{trackingStatus || t('Загрузка автоматического подсчёта...')}</span>}
            </>
          )}
        </div>
      )}
      {roomClosed && (
        <div className="duel-lobby">
          <p>{room?.cancelledBy === 'admin' ? t('Дуэль отменена администратором.') : t('Дуэль отменена: игрок вышел из комнаты.')}</p>
        </div>
      )}

      {/* Дуэль: отсчёт */}
      {countdown !== null && <div className="duel-countdown" aria-live="assertive">{countdown}</div>}

      {/* Дуэль: ждём соперника */}
      {duelFinished && !duelOutcome && (
        <div className="exercise-fs-status">
          {t('Ждём, когда {name} закончит...').replace('{name}', opponentName)}<br />
          {t('Сейчас у соперника: {count}').replace('{count}', opponentCount)}
        </div>
      )}

      {/* Результат */}
      {rewarded && !duel && (
        <div className={`exercise-fs-result ${repetitions >= exercise.opponent ? 'correct' : 'incorrect'}`}>
          <strong>{repetitions >= exercise.opponent ? t('Ты победил соперника!') : t('Соперник оказался сильнее')}</strong>
          <p>{exercise.id === 'plank'
            ? t('Твой результат: {count} секунд').replace('{count}', repetitions)
            : t('Твой результат: {count} повторений').replace('{count}', repetitions)}</p>
          {levelUp && (
            <p className="exercise-fs-levelup">🎉 {t('Задание дня выполнено! Новый уровень: {level}').replace('{level}', levelUp)}</p>
          )}
          {streakUp && (
            <p className="exercise-fs-levelup">🔥 {t('Ударный режим: {days} {word} подряд!').replace('{days}', streakUp).replace('{word}', t(dayWord(streakUp)))}</p>
          )}
        </div>
      )}
      {rewarded && duel && duelOutcome && (
        <div className={`exercise-fs-result ${duelOutcome === 'win' ? 'correct' : duelOutcome === 'loss' ? 'incorrect' : ''}`}>
          <strong>
            {duelOutcome === 'win'
              ? t('Ты победил {name}!').replace('{name}', opponentName)
              : duelOutcome === 'loss'
                ? t('{name} победил').replace('{name}', opponentName)
                : t('Ничья!')}
          </strong>
          <p>{t('Ты')}: <b>{repetitions}</b> · {opponentName}: <b>{opponentCount}</b> {unitLabel}</p>
          {!opponentDone && room?.status !== 'finished' && <p>{t('Соперник не закончил раунд — засчитан его последний счёт.')}</p>}
          {levelUp && (
            <p className="exercise-fs-levelup">🎉 {t('Задание дня выполнено! Новый уровень: {level}').replace('{level}', levelUp)}</p>
          )}
          {streakUp && (
            <p className="exercise-fs-levelup">🔥 {t('Ударный режим: {days} {word} подряд!').replace('{days}', streakUp).replace('{word}', t(dayWord(streakUp)))}</p>
          )}
        </div>
      )}
      {savingResult && <div className="exercise-fs-status">{t('Сохранение...')}</div>}
      {saveError && <div className="exercise-fs-status error">{saveError}</div>}

      {/* Нижняя кнопка */}
      <div className="exercise-fs-bottom">
        {rewarded || roomClosed ? (
          <div className="exercise-fs-actions">
            {duel && rewarded && onRematch && room?.[`${opponentRole}Uid`] && (
              <button
                className="exercise-fs-btn"
                type="button"
                onClick={() => onRematch({ uid: room[`${opponentRole}Uid`], name: opponentName })}
              >
                {t('Реванш')}
              </button>
            )}
            <button className={`exercise-fs-btn ${duel && rewarded && onRematch ? 'secondary' : ''}`} type="button" onClick={onClose}>
              {t('Закрыть')}
            </button>
          </div>
        ) : isRecording ? (
          <button className="exercise-fs-btn stop" type="button" onClick={finishRecording}>
            {t('Завершить')}
          </button>
        ) : duel ? (
          duel.role === 'host' && room?.status === 'ready' && countdown === null && (
            <button
              className="exercise-fs-btn"
              type="button"
              onClick={() => startDuel(duel.code).catch((error) => {
                console.error('Duel start failed:', error)
                setRoomError(t('Не удалось начать дуэль. Попробуйте ещё раз.'))
              })}
              disabled={!cameraReady || !poseReady}
            >
              {t('Начать дуэль')}
            </button>
          )
        ) : (
          <button
            className="exercise-fs-btn"
            type="button"
            onClick={startRecording}
            disabled={starting || !cameraReady}
          >
            {starting
              ? t('Загрузка...')
              : !cameraReady
                ? t('Включение камеры...')
                : t('Начать')}
          </button>
        )}
      </div>
    </div>,
    document.body,
  )
}

function Leaders({ players, loading, error }) {
  const { t } = useLanguage()
  const [showAll, setShowAll] = useState(false)
  const visibleLeaders = showAll ? players : players.slice(0, 5)

  return (
    <section className="panel leaders-panel">
      <div className="panel-heading">
        <h2><Trophy /> {t('Топ игроков')}</h2>
        <button type="button" onClick={() => setShowAll((current) => !current)}>
          {t(showAll ? 'Скрыть' : 'Все')} <ChevronRight />
        </button>
      </div>
      <div className="leader-list">
        {visibleLeaders.map((leader, index) => (
          <div className="leader" key={leader.uid}>
            <span className="leader-place">{index + 1}</span>
            <Avatar photoURL={leader.photoURL} name={leader.displayName} small level={getPlayerLevel(leader)} />
            <div><Link to={`/player/${leader.uid}`} className="player-link"><strong>{leader.displayName}</strong></Link><span>{t('Уровень {level}').replace('{level}', getPlayerLevel(leader))}</span></div>
            <b>{leader.xp.toLocaleString()} XP</b>
          </div>
        ))}
        {loading && <p className="empty-state">{t('Загрузка рейтинга...')}</p>}
        {!loading && !error && visibleLeaders.length === 0 && <p className="empty-state">{t('Пока нет игроков в рейтинге.')}</p>}
        {error && <p className="empty-state" role="alert">{t('Не удалось загрузить игроков. Проверьте правила Firestore.')}</p>}
      </div>
    </section>
  )
}

function RecentMatches({ uid }) {
  const { t } = useLanguage()
  const [matches, setMatches] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [selectedMatch, setSelectedMatch] = useState(null)

  useEffect(() => {
    return subscribeToRecentMatches(uid, (data) => {
      setMatches(data)
      setLoading(false)
      setLoadError(false)
    }, (error) => {
      console.error('Firestore matches subscription failed:', error)
      setLoadError(true)
      setLoading(false)
    })
  }, [uid])

  const visibleMatches = showAll ? matches : matches.slice(0, 5)

  const formatTime = (createdAt) => {
    if (!createdAt?.toDate) return ''
    return createdAt.toDate().toLocaleString(undefined, {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  return (
    <section className="panel matches-panel">
      <div className="panel-heading">
        <h2><Swords /> {t('Последние матчи')}</h2>
        {matches.length > 5 && (
          <button type="button" onClick={() => setShowAll((c) => !c)}>
            {t(showAll ? 'Скрыть' : 'Все')} <ChevronRight />
          </button>
        )}
      </div>
      {loading && <p className="empty-state">{t('Загрузка...')}</p>}
      {!loading && loadError && (
        <p className="empty-state" role="alert">
          {t('Не удалось загрузить историю матчей. Проверьте правила Firestore.')}
        </p>
      )}
      {!loading && !loadError && matches.length === 0 && (
        <p className="empty-state">{t('Матчей пока нет. Начни тренировку!')}</p>
      )}
      {!loadError && visibleMatches.map((match) => (
        <button
          className="match"
          type="button"
          key={match.id}
          onClick={() => setSelectedMatch(match)}
        >
          <span className={match.outcome === 'win' ? 'match-win' : 'match-loss'}>
            {match.outcome === 'win' ? t('Победа') : t('Поражение')}
          </span>
          <Avatar small />
          <span><b>{match.exerciseTitle}</b></span>
          <strong>+{match.xpEarned} XP</strong>
          <small>{formatTime(match.createdAt)}</small>
          <ChevronRight />
        </button>
      ))}
      {selectedMatch && (
        <div className="game-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedMatch(null)
        }}>
          <section className="game-dialog" role="dialog" aria-modal="true" aria-labelledby="match-title">
            <button className="game-close" type="button" onClick={() => setSelectedMatch(null)} aria-label={t('Закрыть результат')}>×</button>
            <span className="game-eyebrow">{t('ИСТОРИЯ СОСТЯЗАНИЙ')}</span>
            <h2 id="match-title">
              {selectedMatch.outcome === 'win' ? t('Победа') : t('Поражение')} — {selectedMatch.exerciseTitle}
            </h2>
            <p>{formatTime(selectedMatch.createdAt)} · +{selectedMatch.xpEarned} XP</p>
            {Number.isInteger(selectedMatch.repetitions) && (
              <p>{selectedMatch.resultUnit === 'секунд'
                ? t('Твой результат: {count} секунд').replace('{count}', selectedMatch.repetitions)
                : t('Твой результат: {count} повторений').replace('{count}', selectedMatch.repetitions)}</p>
            )}
            <button className="game-form-button" type="button" onClick={() => setSelectedMatch(null)}>{t('Понятно')}</button>
          </section>
        </div>
      )}
    </section>
  )
}

function Achievements({ profile }) {
  const { t } = useLanguage()
  const [showAll, setShowAll] = useState(false)
  const all = computeAchievements(profile)
  // Сначала полученные, затем самые близкие к получению.
  const sorted = [...all].sort((left, right) => (
    Number(right.earned) - Number(left.earned) || (right.progress / right.goal) - (left.progress / left.goal)
  ))
  const renderItem = ({ id, title, color, icon: Icon, progress, goal, earned }) => (
    <div className={`achievement ${color} ${earned ? '' : 'locked'}`} key={id} title={t(title)}>
      <div><Icon /></div>
      <strong>{t(title)}</strong>
      <span>{earned ? '✓' : `${Math.min(progress, goal)}/${goal}`}</span>
    </div>
  )

  return (
    <section className="panel achievements-panel">
      <div className="panel-heading">
        <h2><Star /> {t('Ваши достижения')}</h2>
        <button type="button" onClick={() => setShowAll((current) => !current)}>
          {t(showAll ? 'Скрыть' : 'Все')} <ChevronRight />
        </button>
      </div>
      <div className="achievement-list">{sorted.slice(0, 3).map(renderItem)}</div>
      {showAll && <div className="achievement-list extra-achievements">{sorted.slice(3, 9).map(renderItem)}</div>}
    </section>
  )
}

function formatTimeLeft(minutes, t) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours > 0
    ? t('{h} ч {m} мин').replace('{h}', hours).replace('{m}', rest)
    : t('{m} мин').replace('{m}', rest)
}

function DailyQuest({ modes, daily, level, minutesLeft, onStart }) {
  const { t } = useLanguage()
  const questModes = modes.filter((mode) => daily.required.includes(mode.id))
  const remainingTitles = questModes.filter((mode) => daily.remaining.includes(mode.id)).map((mode) => mode.title)
  const urgent = !daily.completed && minutesLeft <= 180

  return (
    <section className={`daily-quest ${daily.completed ? 'completed' : ''} ${urgent ? 'urgent' : ''}`}>
      <div className="daily-quest-head">
        <h2><CalendarCheck size={17} /> {t('Задание дня')}</h2>
        <span className="daily-quest-reward">
          {daily.completed
            ? t('Уровень {level}').replace('{level}', level)
            : t('Награда: уровень {level}').replace('{level}', level + 1)}
        </span>
      </div>

      {daily.completed ? (
        <p className="daily-quest-message">
          {t('Задание выполнено! Ты победил во всех упражнениях сегодня. Новое задание — завтра.')}
        </p>
      ) : (
        <p className="daily-quest-message" role={urgent ? 'alert' : undefined}>
          ⚠️ {t('Победи сегодня во всех упражнениях, чтобы поднять уровень.')}{' '}
          <b>{t('Осталось: {list}.').replace('{list}', remainingTitles.join(', '))}</b>{' '}
          {t('До конца дня {time}.').replace('{time}', formatTimeLeft(minutesLeft, t))}
        </p>
      )}

      <div className="daily-quest-list">
        {questModes.map((mode) => {
          const done = daily.done.includes(mode.id)
          return (
            <button
              type="button"
              key={mode.id}
              className={`daily-quest-item ${done ? 'done' : ''}`}
              onClick={() => onStart(mode.id)}
              disabled={done}
              aria-label={done
                ? t('{mode}: выполнено').replace('{mode}', mode.title)
                : t('Начать: {mode}').replace('{mode}', mode.title)}
            >
              {done ? <CheckCircle2 size={18} /> : <Circle size={18} />}
              <span>{mode.title}</span>
              <small>{done ? t('Победа') : t('Победи: {n} {unit}').replace('{n}', mode.opponent).replace('{unit}', t(mode.unit))}</small>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function DailyReward({ onReward }) {
  const { t } = useLanguage()
  const [received, setReceived] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const claimReward = async () => {
    setSaving(true)
    setError('')
    try {
      await onReward(50)
      setReceived(true)
    } catch (saveError) {
      console.error('Firebase daily reward save failed:', saveError)
      setError(t('Не удалось сохранить результат в Firebase. Попробуйте ещё раз.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="reward-panel">
      <div className="gift-art"><Gift /></div>
      <div>
        <h3>{t(received ? 'Бонус получен!' : 'Ежедневный бонус!')}</h3>
        <p>{t(received ? 'Ты получил 50 EXP.' : 'Забери награду уже сегодня и получи 50 EXP.')}</p>
        {error && <p role="alert">{error}</p>}
        <button type="button" disabled={received || saving} onClick={claimReward}>
          <Gift size={15} /> {t(saving ? 'Подождите...' : received ? 'Получено' : 'Получить')}
        </button>
      </div>
    </section>
  )
}

function Home() {
  const { t } = useLanguage()
  const { user, playerSyncError } = useAuth()
  const [baseModes, setModes] = useState(defaultExerciseModes)
  const [selectedMode, setSelectedMode] = useState('')
  const [gameMode, setGameMode] = useState('')
  const [profile, setProfile] = useState(null)
  const [players, setPlayers] = useState([])
  const [playersLoading, setPlayersLoading] = useState(true)
  const [playersError, setPlayersError] = useState(false)
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  useEffect(() => subscribeToExerciseModes(setModes, (error) => {
    console.error('Firestore exercise modes subscription failed:', error)
  }), [])

  useEffect(() => subscribeToPlayerProfile(user.uid, setProfile, (error) => {
    console.error('Firestore player profile subscription failed:', error)
  }), [user.uid])

  useEffect(() => subscribeToLeaderboard(100, (nextPlayers) => {
    setPlayers(getVisibleLeaderboard(nextPlayers))
    setPlayersLoading(false)
    setPlayersError(false)
  }, (error) => {
    console.error('Firestore leaderboard subscription failed:', error)
    setPlayers(getVisibleLeaderboard([]))
    setPlayersLoading(false)
    setPlayersError(true)
  }), [])

  // Соперник растёт вместе с уровнем: каждый выполненный день — сильнее на шаг режима.
  const playerLevel = getPlayerLevel(profile)
  const [difficultyId] = useState(getDifficulty)
  const modes = useMemo(() => baseModes.map((mode) => applyDifficulty(personalizeMode(mode, playerLevel), difficultyId)), [baseModes, playerLevel, difficultyId])

  const rank = players.findIndex((player) => player.uid === user.uid) + 1
  const { todayKey, minutesLeft } = useToday()
  const activeModeIds = modes.map((mode) => mode.id)
  const daily = getDailyProgress(profile, todayKey, activeModeIds)

  const rewardPlayer = useCallback(async (amount, outcome = null) => {
    await ensurePlayerProfile(user)
    return recordPlayerReward(user.uid, amount, outcome)
  }, [user])

  const activeModeKey = activeModeIds.join(',')
  const savePlayerMatch = useCallback(async (match) => {
    await ensurePlayerProfile(user)
    return recordMatch(user.uid, match, activeModeKey.split(','))
  }, [user, activeModeKey])

  // Старые ссылки-приглашения /?duel=КОД и вход после логина ведут на страницу дуэли.
  const linkCode = searchParams.get('duel')
  useEffect(() => {
    const pending = linkCode || sessionStorage.getItem('nexus-pending-duel')
    if (pending) navigate(`/duel?duel=${encodeURIComponent(pending)}`, { replace: true })
  }, [linkCode, navigate])

  const startMode = (modeId) => {
    setSelectedMode(modeId)
    setGameMode(modeId)
  }

  const startCompetition = (preferredModeId) => {
    const modeId = (typeof preferredModeId === 'string' && modes.some((mode) => mode.id === preferredModeId) ? preferredModeId : null) || selectedMode || modes[0]?.id
    if (!modeId) return
    setSelectedMode(modeId)
    setGameMode(modeId)
  }

  const showAllModes = () => {
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    document.querySelector('.modes-grid')?.scrollIntoView({ behavior, block: 'center' })
  }

  return (
    <div className="dashboard">
      <div className="dashboard-main">
        <div className="hero-and-profile"><Hero modes={modes} playersCount={players.length} level={getPlayerLevel(profile)} streakDays={getStreak(profile, todayKey).days} onStart={startCompetition} onDuel={() => navigate('/duel')} /><ProfileCard profile={profile} rank={rank || null} daily={daily} streak={getStreak(profile, todayKey)} /></div>
        {daily.required.length > 0 && (
          <DailyQuest
            modes={modes}
            daily={daily}
            level={getPlayerLevel(profile)}
            minutesLeft={minutesLeft}
            onStart={startMode}
          />
        )}
        <section className="modes-section">
          <div className="section-heading"><h2><Dumbbell /> {t('Тренировки')}</h2><button type="button" onClick={showAllModes}>{t('Все тренировки')} <ChevronRight /></button></div>
          {selectedMode && (
            <div className="selected-mode-row">
              <p className="selected-mode">{t('Выбран режим: {mode}').replace('{mode}', modes.find((mode) => mode.id === selectedMode)?.title || '')}</p>
              <div className="selected-mode-actions">
                <button className="selected-mode-start" type="button" onClick={startCompetition}>
                  {t('Начать тренировку')} <ChevronRight />
                </button>
                <button className="selected-mode-start duel" type="button" onClick={() => navigate(`/duel?mode=${selectedMode}`)}>
                  <Swords size={16} /> {t('Играть с другом')}
                </button>
              </div>
            </div>
          )}
          <div className="modes-grid">
            {modes.map((mode) => (
              <ModeCard
                mode={mode}
                selected={selectedMode === mode.id}
                onSelect={setSelectedMode}
                key={mode.id}
              />
            ))}
          </div>
        </section>
        <div className="lower-grid"><RecentMatches uid={user.uid} /><Achievements profile={profile} /></div>
      </div>
      <aside className="dashboard-side">
        <Leaders players={players} loading={playersLoading} error={playersError || Boolean(playerSyncError)} />
        <DailyReward onReward={rewardPlayer} />
        <WeeklyChallengeWidget uid={user.uid} profile={profile} />
        <WeeklyWidget uid={user.uid} profile={profile} />
        <FriendsWidget uid={user.uid} />
        <TipWidget />
      </aside>
      {gameMode && modes.some((mode) => mode.id === gameMode) && (
        <GameDialog
          mode={modes.find((mode) => mode.id === gameMode)}
          onClose={() => setGameMode('')}
          onSaveResult={savePlayerMatch}
        />
      )}
    </div>
  )
}

export default Home
