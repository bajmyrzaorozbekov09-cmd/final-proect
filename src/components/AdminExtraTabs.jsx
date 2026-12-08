import { useCallback, useEffect, useState } from 'react'
import { BarChart3, Ban, Check, Flag, RefreshCw, UserX } from 'lucide-react'
import {
  dismissReport,
  getAdminAnalytics,
  getAdminReports,
  resetPlayerName,
  setAdminAccountDisabled,
} from '../admin-api'

const formatDate = (millis) => (millis ? new Date(millis).toLocaleString('ru-RU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—')

// ───── Аналитика ─────
function BarChart({ series, field, label, t }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(1, ...series.map((day) => day[field]))
  const niceMax = max <= 5 ? 5 : Math.ceil(max / 5) * 5
  const width = 1100
  const height = 220
  const padBox = { top: 10, right: 6, bottom: 22, left: 30 }
  const plotW = width - padBox.left - padBox.right
  const plotH = height - padBox.top - padBox.bottom
  const slot = plotW / series.length
  const barW = Math.min(24, slot - 6)
  const y = (value) => padBox.top + plotH - (value / niceMax) * plotH
  const active = hover !== null ? series[hover] : null

  return (
    <div className="adm-chart" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
        {[0, 0.5, 1].map((share) => (
          <g key={share}>
            <line x1={padBox.left} x2={width - padBox.right} y1={y(niceMax * share)} y2={y(niceMax * share)} className="chart-grid" />
            <text x={padBox.left - 5} y={y(niceMax * share) + 4} textAnchor="end" className="chart-axis">{Math.round(niceMax * share)}</text>
          </g>
        ))}
        {series.map((day, index) => {
          const value = day[field]
          const h = value ? Math.max(3, (value / niceMax) * plotH) : 0
          const x = padBox.left + index * slot + (slot - barW) / 2
          const top = padBox.top + plotH - h
          const r = Math.min(4, h / 2)
          return (
            <g key={day.key} onMouseEnter={() => setHover(index)}>
              <rect x={padBox.left + index * slot} y={padBox.top} width={slot} height={plotH} fill="transparent" />
              {h > 0 && <path className={`chart-bar ${hover === index ? 'active' : ''}`} d={`M${x},${top + r} q0,-${r} ${r},-${r} h${barW - 2 * r} q${r},0 ${r},${r} v${h - r} h-${barW} z`} />}
              {index % 2 === (series.length - 1) % 2 && <text x={x + barW / 2} y={height - 6} textAnchor="middle" className="chart-axis">{new Date(day.date).getDate()}</text>}
            </g>
          )
        })}
        <line x1={padBox.left} x2={width - padBox.right} y1={padBox.top + plotH} y2={padBox.top + plotH} className="chart-baseline" />
      </svg>
      {active && (
        <div className="chart-tooltip" style={{ left: `${((padBox.left + hover * slot + slot / 2) / width) * 100}%` }}>
          <strong>{new Date(active.date).toLocaleDateString(document.documentElement.lang || 'ru', { day: 'numeric', month: 'short' })}</strong>
          <span>{label}: {active[field]}</span>
        </div>
      )}
      <span className="sr-only">{t('Данные за 14 дней')}</span>
    </div>
  )
}

export function AnalyticsTab({ t, modes, onError }) {
  const [data, setData] = useState(null)

  useEffect(() => {
    let active = true
    getAdminAnalytics(14)
      .then((next) => { if (active) setData(next) })
      .catch((error) => { if (active) onError(error, t('Не удалось загрузить аналитику.')) })
    return () => { active = false }
  }, [onError, t])

  if (!data) return <section className="adm-card"><p className="adm-muted">{t('Загрузка...')}</p></section>
  const modeMax = Math.max(1, ...data.modes.map((item) => item.count))
  const avgPlayers = Math.round(data.series.reduce((sum, day) => sum + day.players, 0) / data.series.length * 10) / 10

  return (
    <div className="adm-broadcast">
      <div className="adm-analytics-kpis">
        <section className="adm-card"><span className="adm-muted">{t('Матчей за 14 дней')}</span><strong className="adm-hero-number">{data.total}</strong></section>
        <section className="adm-card"><span className="adm-muted">{t('Игроков в день (в среднем)')}</span><strong className="adm-hero-number">{avgPlayers}</strong></section>
        <section className="adm-card"><span className="adm-muted">{t('Сегодня играли')}</span><strong className="adm-hero-number">{data.series.at(-1)?.players ?? 0}</strong></section>
      </div>
      <section className="adm-card">
        <div className="adm-card-head"><h2><BarChart3 size={16} /> {t('Игроков в день')}</h2><span className="adm-muted">{t('Уникальные игроки, сыгравшие хотя бы один матч')}</span></div>
        <BarChart series={data.series} field="players" label={t('Игроков')} t={t} />
      </section>
      <section className="adm-card">
        <div className="adm-card-head"><h2><BarChart3 size={16} /> {t('Матчей в день')}</h2></div>
        <BarChart series={data.series} field="matches" label={t('Матчей')} t={t} />
      </section>
      <section className="adm-card">
        <div className="adm-card-head"><h2><BarChart3 size={16} /> {t('Популярность упражнений')}</h2><span className="adm-muted">{t('Матчей за 14 дней')}</span></div>
        {data.modes.length === 0 ? <p className="adm-muted">{t('Пока нет матчей.')}</p> : (
          <ul className="adm-mode-bars">
            {data.modes.map((item) => (
              <li key={item.modeId}>
                <span>{t(modes.find((mode) => mode.id === item.modeId)?.title || (item.modeId === 'other' ? 'Другое' : item.modeId))}</span>
                <div><i style={{ width: `${(item.count / modeMax) * 100}%` }} /></div>
                <b>{item.count}</b>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

// ───── Жалобы ─────
export function ReportsTab({ t, onError, onNotice }) {
  const [items, setItems] = useState(null)
  const [busy, setBusy] = useState('')

  const load = useCallback(() => getAdminReports()
    .then(setItems)
    .catch((error) => onError(error, t('Не удалось загрузить жалобы.'))), [onError, t])

  useEffect(() => {
    let active = true
    getAdminReports()
      .then((next) => { if (active) setItems(next) })
      .catch((error) => { if (active) onError(error, t('Не удалось загрузить жалобы.')) })
    return () => { active = false }
  }, [onError, t])

  const act = async (key, action, notice) => {
    setBusy(key)
    try {
      await action()
      onNotice(notice)
      await load()
    } catch (error) {
      onError(error, t('Действие не выполнено.'))
    } finally {
      setBusy('')
    }
  }

  return (
    <section className="adm-card">
      <div className="adm-card-head"><h2><Flag size={16} /> {t('Жалобы игроков')}</h2><button className="adm-button" type="button" onClick={load}><RefreshCw size={14} /> {t('Обновить')}</button></div>
      {items === null ? <p className="adm-muted">{t('Загрузка...')}</p> : items.length === 0 ? <p className="adm-muted">{t('Жалоб нет.')}</p> : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead><tr><th>{t('На кого')}</th><th>{t('Причина')}</th><th>{t('От кого')}</th><th>{t('Дата')}</th><th>{t('Действия')}</th></tr></thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td><a href={`/player/${item.target}`} target="_blank" rel="noreferrer"><b>{item.targetName || item.target}</b></a></td>
                  <td>{t(item.reason)}{item.comment && <><br /><span className="adm-muted">«{item.comment}»</span></>}</td>
                  <td className="adm-muted">{item.fromName}</td>
                  <td className="adm-muted">{formatDate(item.createdAt)}</td>
                  <td>
                    <div className="adm-actions">
                      <button className="adm-button" type="button" disabled={busy === item.id} title={t('Сбросить ник')} onClick={() => act(item.id, () => resetPlayerName(item.target, item.id), t('Ник игрока сброшен.'))}><UserX size={14} /> {t('Сбросить ник')}</button>
                      <button className="adm-button danger" type="button" disabled={busy === item.id} onClick={() => window.confirm(t('Заблокировать игрока?')) && act(item.id, async () => { await setAdminAccountDisabled(item.target, true); await dismissReport(item.id) }, t('Игрок заблокирован.'))}><Ban size={14} /> {t('Заблокировать')}</button>
                      <button className="adm-button" type="button" disabled={busy === item.id} onClick={() => act(item.id, () => dismissReport(item.id), t('Жалоба отклонена.'))}><Check size={14} /> {t('Отклонить')}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
