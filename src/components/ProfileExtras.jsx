import { useEffect, useMemo, useState } from 'react'
import { BarChart3, Flame, Gift, Swords } from 'lucide-react'
import Avatar from './Avatar'
import { getDayKey, getStreak, getStreakRewards, claimStreakReward, subscribeToRecentMatches } from '../player-data'
import { getPlayerDuels } from '../duel-data'
import { useLanguage } from '../useLanguage'

const CHART_DAYS = 14

export function StreakRewards({ uid, profile, todayKey }) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(0)
  const [message, setMessage] = useState('')
  const { days } = getStreak(profile, todayKey)
  const rewards = getStreakRewards(profile, todayKey)

  const claim = async (milestoneDays, xp) => {
    setBusy(milestoneDays)
    setMessage('')
    try {
      await claimStreakReward(uid, milestoneDays)
      setMessage(t('Награда получена: +{xp} XP').replace('{xp}', xp))
    } catch (error) {
      console.error('Streak reward claim failed:', error)
      setMessage(t('Не удалось получить награду. Попробуйте ещё раз.'))
    } finally {
      setBusy(0)
    }
  }

  return (
    <section className="page-panel profile-summary streak-rewards">
      <h2><Flame size={18} /> {t('Награды за ударный режим')}</h2>
      <p className="panel-note">{t('Сейчас: {n} дн. подряд. Выполняй задание дня каждый день, чтобы открыть награды.').replace('{n}', days)}</p>
      <div className="streak-reward-list">
        {rewards.map(({ days: milestone, xp, claimed, available }) => (
          <article className={`streak-reward ${claimed ? 'claimed' : available ? 'available' : 'locked'}`} key={milestone}>
            <Gift size={20} />
            <strong>{t('{n} дней').replace('{n}', milestone)}</strong>
            <span>+{xp} XP</span>
            {claimed ? <em>{t('Получено')}</em> : available ? (
              <button type="button" disabled={busy === milestone} onClick={() => claim(milestone, xp)}>{t('Забрать')}</button>
            ) : <em>{Math.min(days, milestone)} / {milestone}</em>}
          </article>
        ))}
      </div>
      {message && <p className="settings-note" role="status">{message}</p>}
    </section>
  )
}

export function ProgressChart({ uid }) {
  const { t } = useLanguage()
  const [matches, setMatches] = useState([])
  const [hover, setHover] = useState(null)

  useEffect(() => subscribeToRecentMatches(uid, setMatches, (error) => {
    console.error('Recent matches subscription failed:', error)
  }), [uid])

  const series = useMemo(() => {
    const byDay = new Map()
    matches.forEach((match) => {
      const time = match.createdAt?.toMillis?.()
      if (!time) return
      const key = getDayKey(new Date(time))
      const entry = byDay.get(key) || { xp: 0, games: 0 }
      entry.xp += Number(match.xpEarned) || 0
      entry.games += 1
      byDay.set(key, entry)
    })
    const days = []
    for (let offset = CHART_DAYS - 1; offset >= 0; offset -= 1) {
      const date = new Date()
      date.setDate(date.getDate() - offset)
      const key = getDayKey(date)
      days.push({ key, date, ...(byDay.get(key) || { xp: 0, games: 0 }) })
    }
    return days
  }, [matches])

  const max = Math.max(50, ...series.map((day) => day.xp))
  const niceMax = Math.ceil(max / 50) * 50
  const width = 1000
  const height = 200
  const pad = { top: 12, right: 8, bottom: 24, left: 36 }
  const plotW = width - pad.left - pad.right
  const plotH = height - pad.top - pad.bottom
  const slot = plotW / series.length
  const barW = Math.min(28, slot - 10)
  const y = (value) => pad.top + plotH - (value / niceMax) * plotH
  const totalXp = series.reduce((sum, day) => sum + day.xp, 0)
  const active = hover !== null ? series[hover] : null

  return (
    <section className="page-panel profile-summary progress-chart">
      <h2><BarChart3 size={18} /> {t('Опыт за последние 14 дней')}</h2>
      <p className="panel-note">{t('Всего: {xp} XP').replace('{xp}', totalXp.toLocaleString())}</p>
      <div className="chart-wrap" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={t('Опыт за последние 14 дней')}>
          {[0, 0.5, 1].map((share) => (
            <g key={share}>
              <line x1={pad.left} x2={width - pad.right} y1={y(niceMax * share)} y2={y(niceMax * share)} className="chart-grid" />
              <text x={pad.left - 6} y={y(niceMax * share) + 4} textAnchor="end" className="chart-axis">{Math.round(niceMax * share)}</text>
            </g>
          ))}
          {series.map((day, index) => {
            const x = pad.left + index * slot + (slot - barW) / 2
            const h = Math.max(day.xp ? 3 : 0, plotH - (y(day.xp) - pad.top))
            const top = pad.top + plotH - h
            const r = Math.min(4, h / 2, barW / 2)
            return (
              <g key={day.key} onMouseEnter={() => setHover(index)} onFocus={() => setHover(index)} tabIndex={0}>
                <rect x={pad.left + index * slot} y={pad.top} width={slot} height={plotH} fill="transparent" />
                {h > 0 && (
                  <path
                    className={`chart-bar ${hover === index ? 'active' : ''}`}
                    d={`M${x},${top + r} q0,-${r} ${r},-${r} h${barW - 2 * r} q${r},0 ${r},${r} v${h - r} h-${barW} z`}
                  />
                )}
                {(index % 2 === (series.length - 1) % 2) && (
                  <text x={x + barW / 2} y={height - 6} textAnchor="middle" className="chart-axis">{day.date.getDate()}</text>
                )}
              </g>
            )
          })}
          <line x1={pad.left} x2={width - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} className="chart-baseline" />
        </svg>
        {active && (
          <div className="chart-tooltip" style={{ left: `${((pad.left + hover * slot + slot / 2) / width) * 100}%` }}>
            <strong>{active.date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</strong>
            <span>{active.xp} XP · {t('игр: {n}').replace('{n}', active.games)}</span>
          </div>
        )}
      </div>
    </section>
  )
}

export function DuelHistory({ uid, modes }) {
  const { t } = useLanguage()
  const [duels, setDuels] = useState(null)

  useEffect(() => {
    let alive = true
    getPlayerDuels(uid)
      .then((items) => { if (alive) setDuels(items.filter((duel) => duel.status === 'finished')) })
      .catch((error) => {
        console.error('Duel history failed:', error)
        if (alive) setDuels([])
      })
    return () => { alive = false }
  }, [uid])

  const rows = (duels || []).map((duel) => {
    const me = duel.hostUid === uid ? 'host' : 'guest'
    const other = me === 'host' ? 'guest' : 'host'
    const mine = duel[`${me}Count`] ?? 0
    const theirs = duel[`${other}Count`] ?? 0
    return {
      code: duel.code,
      createdAt: duel.createdAt,
      opponentUid: duel[`${other}Uid`],
      opponentName: duel[`${other}Name`] || t('Соперник'),
      opponentPhoto: duel[`${other}Photo`] || '',
      mode: modes.find((mode) => mode.id === duel.modeId)?.title || duel.modeId,
      mine,
      theirs,
      result: mine > theirs ? 'win' : mine < theirs ? 'loss' : 'draw',
    }
  })

  const opponents = new Map()
  rows.forEach((row) => {
    const entry = opponents.get(row.opponentUid) || { name: row.opponentName, photo: row.opponentPhoto, win: 0, loss: 0, draw: 0 }
    entry[row.result] += 1
    opponents.set(row.opponentUid, entry)
  })

  const resultLabel = { win: 'Победа', loss: 'Поражение', draw: 'Ничья' }

  return (
    <section className="page-panel profile-summary duel-history">
      <h2><Swords size={18} /> {t('История дуэлей')}</h2>
      {duels === null && <p className="empty-state">{t('Загрузка...')}</p>}
      {duels && rows.length === 0 && <p className="empty-state">{t('Пока нет сыгранных дуэлей. Вызови друга!')}</p>}
      {opponents.size > 0 && (
        <div className="duel-opponents">
          {[...opponents.entries()].slice(0, 6).map(([opponentUid, entry]) => (
            <article key={opponentUid}>
              <Avatar photoURL={entry.photo} name={entry.name} small />
              <strong>{entry.name}</strong>
              <span>{t('{w} побед · {l} поражений').replace('{w}', entry.win).replace('{l}', entry.loss)}</span>
            </article>
          ))}
        </div>
      )}
      {rows.length > 0 && (
        <ul className="duel-history-list">
          {rows.slice(0, 10).map((row) => (
            <li key={row.code + row.createdAt}>
              <span className={`duel-result ${row.result}`}>{t(resultLabel[row.result])}</span>
              <span>{t(row.mode)} · {t('против')} <strong>{row.opponentName}</strong></span>
              <strong>{row.mine} : {row.theirs}</strong>
              <small>{row.createdAt ? new Date(row.createdAt).toLocaleDateString() : ''}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
