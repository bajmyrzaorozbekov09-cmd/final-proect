import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  ChevronRight,
  Crown,
  Dumbbell,
  Flame,
  Gift,
  PersonStanding,
  ShieldCheck,
  Star,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react'
import Avatar from '../components/Avatar'
import { useAuth } from '../auth-context.js'
import { defaultExerciseModes, subscribeToExerciseModes } from '../exercise-modes'
import {
  ensurePlayerProfile,
  getPlayerLevel,
  getVisibleLeaderboard,
  recordPlayerReward,
  recordMatch,
  subscribeToLeaderboard,
  subscribeToPlayerProfile,
  subscribeToRecentMatches,
} from '../player-data'
import { useLanguage } from '../useLanguage'

const modeIcons = { Dumbbell, PersonStanding, Activity }

const extraAchievements = [
  { title: 'Мастер', type: 'pink', icon: Zap, count: '×3' },
  { title: 'Чемпион', type: 'gold', icon: Trophy, count: '×2' },
  { title: 'Элитный', type: 'blue', icon: Crown, count: '×1' },
]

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

const getBestJointAngle = (landmarks, leftIndices, rightIndices) => {
  const leftAngle = getJointAngle(landmarks, leftIndices)
  const rightAngle = getJointAngle(landmarks, rightIndices)
  if (leftAngle === null) return rightAngle
  if (rightAngle === null) return leftAngle
  return (leftAngle + rightAngle) / 2
}

function ProfileCard({ profile, rank }) {
  const { t } = useLanguage()
  const { user } = useAuth()
  const displayName = user.displayName || user.email?.split('@')[0] || t('Игрок')
  const xp = profile?.xp ?? 0
  const level = getPlayerLevel(xp)
  const currentLevelXp = xp % 1500

  return (
    <section className="profile-card">
      <div className="profile-main">
        <div className="profile-avatar"><Avatar photoURL={user.photoURL} name={displayName} /></div>
        <div className="profile-info">
          <strong>{displayName}</strong>
          <span>{t('Уровень {level}').replace('{level}', level)}</span>
          <div className="progress"><i style={{ width: `${(currentLevelXp / 1500) * 100}%` }} /></div>
        </div>
      </div>
      <div className="profile-xp">{currentLevelXp} / 1500 XP</div>
      <div className="profile-stats">
        <div><Trophy /><strong>{rank ? `#${rank}` : '—'}</strong><span>{t('Рейтинг')}</span></div>
        <div><Swords /><strong>{profile?.wins ?? 0}</strong><span>{t('Победы')}</span></div>
        <div><ShieldCheck /><strong>{profile?.losses ?? 0}</strong><span>{t('Поражения')}</span></div>
      </div>
      <div className="streak"><span><Flame size={16} /> {t('Серия побед: 5')} <b>🔥</b></span><strong>+30 EXP</strong></div>
    </section>
  )
}

function Hero() {
  const { t } = useLanguage()
  return (
    <section className="hero-panel">
      <div className="hero-grid" />
      <div className="hero-copy">
        <div className="status"><i /> {t('Онлайн соревнования')}</div>
        <h1>NEXUS<br /><em>BATTLE</em></h1>
        <p>{t('Покажи свои навыки')}<br />{t('и стань лучшим в рейтинге!')}</p>
      </div>
      <div className="hero-character" aria-hidden="true"><div className="character-glow" /><Crown /><div className="sword" /></div>
    </section>
  )
}

function ModeCard({ mode, selected, onSelect }) {
  const { t } = useLanguage()
  const Icon = modeIcons[mode.icon] || Activity
  return (
    <button
      className={`mode-card ${mode.tone} ${selected ? 'selected' : ''}`}
      type="button"
      onClick={() => onSelect(mode.id)}
    >
      <div className="mode-art">
        <Icon />
        <span className="exercise-play" aria-hidden="true">▶</span>
      </div>
      <h3>{mode.title}</h3>
      <p>{t(mode.description)}</p>
      <div className="mode-footer">
        <span>{t('Задание:')} {mode.goal}</span>
        <span className="mode-arrow" aria-hidden="true"><ChevronRight /></span>
      </div>
    </button>
  )
}

function GameDialog({ mode, onClose, onSaveResult }) {
  const { t } = useLanguage()
  const exercise = mode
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
  const audioContextRef = useRef(null)

  const playRepSound = useCallback((count) => {
    try {
      // Произносим число вслух
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel()
        const utter = new window.SpeechSynthesisUtterance(String(count))
        utter.lang = 'ru-RU'
        utter.rate = 1.1
        utter.pitch = 1
        utter.volume = 1
        window.speechSynthesis.speak(utter)
        return
      }

      // Fallback — короткий бип если речь недоступна
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)()
      }
      const ctx = audioContextRef.current
      if (ctx.state === 'suspended') ctx.resume()
      const oscillator = ctx.createOscillator()
      const gainNode = ctx.createGain()
      oscillator.connect(gainNode)
      gainNode.connect(ctx.destination)
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(880, ctx.currentTime)
      oscillator.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.12)
      gainNode.gain.setValueAtTime(0.35, ctx.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18)
      oscillator.start(ctx.currentTime)
      oscillator.stop(ctx.currentTime + 0.18)
    } catch {
      // молча игнорируем
    }
  }, [])
  const [cameraError, setCameraError] = useState('')
  const [cameraReady, setCameraReady] = useState(false)
  const [trackingStatus, setTrackingStatus] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [starting, setStarting] = useState(false)
  const [seconds, setSeconds] = useState(30)
  const [repetitions, setRepetitions] = useState(0)
  const [rewarded, setRewarded] = useState(false)
  const [savingResult, setSavingResult] = useState(false)
  const [saveError, setSaveError] = useState('')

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
    if (reps < 1 || rewarded) return

    const won = reps >= exercise.opponent
    setSavingResult(true)
    setSaveError('')
    try {
      await onSaveResult({
        exerciseTitle: exercise.title,
        outcome: won ? 'win' : 'loss',
        xpEarned: won ? 100 : 50,
      })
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
  }, [rewarded, exercise.opponent, exercise.title, onSaveResult, t])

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

        if (landmarks) {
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

    const timer = window.setInterval(() => {
      setSeconds((current) => Math.max(current - 1, 0))
    }, 1000)
    const stopTimer = window.setTimeout(finishRecording, exercise.durationSeconds * 1000)

    return () => {
      window.clearInterval(timer)
      window.clearTimeout(stopTimer)
    }
  }, [isRecording, finishRecording, exercise.durationSeconds])

  const startRecording = async () => {
    const stream = videoRef.current?.srcObject
    if (!stream) {
      setCameraError('Камера ещё не подключена')
      return
    }

    setStarting(true)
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
      setStarting(false)
      return
    }

    repetitionsRef.current = 0
    setRepetitions(0)
    setSeconds(exercise.durationSeconds)
    setRewarded(false)
    setSaveError('')
    movementPhaseRef.current = 'idle'
    lastRepAtRef.current = 0
    lastPoseAtRef.current = 0
    plankTimeRef.current = 0
    smoothedAngleRef.current = null

    setIsRecording(true)
    setStarting(false)
  }

  return (
    <div className="exercise-fullscreen" role="dialog" aria-modal="true" aria-labelledby="game-title">
      {/* Видео на весь экран */}
      <video ref={videoRef} autoPlay muted playsInline />
      <canvas ref={skeletonCanvasRef} className="pose-skeleton-overlay" aria-hidden="true" />

      {/* Верхняя панель */}
      <div className="exercise-fs-top">
        <div className="exercise-fs-top-left">
          <span className="exercise-fs-title">{exercise.title}</span>
          {isRecording && (
            <>
              <span className="recording-badge">● {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
              <span className="exercise-counter">
                {exercise.id === 'plank'
                  ? `${repetitions} ${t('секунд')}`
                  : `${repetitions} ${t('повторений')}`}
              </span>
            </>
          )}
          {!isRecording && (
            <span className="exercise-fs-opponent">
              {t('Соперник:')} <b>{exercise.opponent}</b> {t(exercise.unit)}
            </span>
          )}
        </div>
        <button className="exercise-fs-close" type="button" onClick={onClose} aria-label={t('Закрыть')}>×</button>
      </div>

      {/* Статус камеры */}
      {!isRecording && !cameraError && !cameraReady && (
        <div className="exercise-fs-status">{t('Включение камеры...')}</div>
      )}
      {cameraError && <div className="exercise-fs-status error">{t(cameraError)}</div>}
      {isRecording && trackingStatus && (
        <div className="exercise-fs-tracking">{trackingStatus}</div>
      )}

      {/* Результат */}
      {rewarded && (
        <div className={`exercise-fs-result ${repetitions >= exercise.opponent ? 'correct' : 'incorrect'}`}>
          <strong>{repetitions >= exercise.opponent ? t('Ты победил соперника!') : t('Соперник оказался сильнее')}</strong>
          <p>{exercise.id === 'plank'
            ? t('Твой результат: {count} секунд').replace('{count}', repetitions)
            : t('Твой результат: {count} повторений').replace('{count}', repetitions)}</p>
        </div>
      )}
      {savingResult && <div className="exercise-fs-status">{t('Сохранение...')}</div>}
      {saveError && <div className="exercise-fs-status error">{saveError}</div>}

      {/* Нижняя кнопка */}
      <div className="exercise-fs-bottom">
        {rewarded ? (
          <button className="exercise-fs-btn" type="button" onClick={onClose}>
            {t('Закрыть')}
          </button>
        ) : !isRecording ? (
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
        ) : (
          <button className="exercise-fs-btn stop" type="button" onClick={finishRecording}>
            {t('Завершить')}
          </button>
        )}
      </div>
    </div>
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
            <span className="leader-place">{index === 0 ? '★' : index + 1}</span>
            <Avatar photoURL={leader.photoURL} name={leader.displayName} small />
            <div><strong>{leader.displayName}</strong><span>{t('Уровень {level}').replace('{level}', getPlayerLevel(leader.xp))}</span></div>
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
            <button className="game-form-button" type="button" onClick={() => setSelectedMatch(null)}>{t('Понятно')}</button>
          </section>
        </div>
      )}
    </section>
  )
}

function Achievements() {
  const { t } = useLanguage()
  const [showAll, setShowAll] = useState(false)

  return (
    <section className="panel achievements-panel">
      <div className="panel-heading">
        <h2><Star /> {t('Ваши достижения')}</h2>
        <button type="button" onClick={() => setShowAll((current) => !current)}>
          {t(showAll ? 'Скрыть' : 'Все')} <ChevronRight />
        </button>
      </div>
      <div className="achievement-list">
        <div className="achievement gold"><div><Trophy /></div><strong>{t('Победитель')}</strong><span>×10</span></div>
        <div className="achievement pink"><div><Zap /></div><strong>{t('Скорость')}</strong><span>×5</span></div>
        <div className="achievement blue"><div><Crown /></div><strong>{t('Легенда')}</strong><span>×1</span></div>
      </div>
      {showAll && (
        <div className="achievement-list extra-achievements">
          {extraAchievements.map(({ title, type, icon: Icon, count }) => (
            <div className={`achievement ${type}`} key={title}>
              <div><Icon /></div>
              <strong>{t(title)}</strong>
              <span>{count}</span>
            </div>
          ))}
        </div>
      )}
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
  const [modes, setModes] = useState(defaultExerciseModes)
  const [selectedMode, setSelectedMode] = useState('')
  const [gameMode, setGameMode] = useState('')
  const [profile, setProfile] = useState(null)
  const [players, setPlayers] = useState([])
  const [playersLoading, setPlayersLoading] = useState(true)
  const [playersError, setPlayersError] = useState(false)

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

  const rank = players.findIndex((player) => player.uid === user.uid) + 1

  const rewardPlayer = useCallback(async (amount, outcome = null) => {
    await ensurePlayerProfile(user)
    return recordPlayerReward(user.uid, amount, outcome)
  }, [user])

  const savePlayerMatch = useCallback(async (match) => {
    await ensurePlayerProfile(user)
    return recordMatch(user.uid, match)
  }, [user])

  const startCompetition = () => {
    const modeId = selectedMode || modes[0]?.id
    if (!modeId) return
    setSelectedMode(modeId)
    setGameMode(modeId)
  }

  const showAllModes = () => {
    document.querySelector('.modes-grid')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <div className="dashboard">
      <div className="dashboard-main">
        <div className="hero-and-profile"><Hero /><ProfileCard profile={profile} rank={rank || null} /></div>
        <section className="modes-section">
          <div className="section-heading"><h2><Dumbbell /> {t('Тренировки')}</h2><button type="button" onClick={showAllModes}>{t('Все тренировки')} <ChevronRight /></button></div>
          {selectedMode && (
            <div className="selected-mode-row">
              <p className="selected-mode">{t('Выбран режим: {mode}').replace('{mode}', modes.find((mode) => mode.id === selectedMode)?.title || '')}</p>
              <button className="selected-mode-start" type="button" onClick={startCompetition}>
                {t('Начать тренировку')} <ChevronRight />
              </button>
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
        <div className="lower-grid"><RecentMatches uid={user.uid} /><Achievements /></div>
      </div>
      <aside className="dashboard-side">
        <Leaders players={players} loading={playersLoading} error={playersError || Boolean(playerSyncError)} />
        <DailyReward onReward={rewardPlayer} />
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
