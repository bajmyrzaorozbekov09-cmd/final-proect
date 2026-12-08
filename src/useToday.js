import { useEffect, useState } from 'react'
import { getDayKey } from './player-data'

// Текущая дата (YYYY-MM-DD) и минуты до полуночи; обновляется раз в 30 секунд,
// чтобы задание дня сбрасывалось в полночь без перезагрузки страницы.
function readClock() {
  const now = new Date()
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  return { todayKey: getDayKey(now), minutesLeft: Math.ceil((midnight - now) / 60000) }
}

export function useToday() {
  const [clock, setClock] = useState(readClock)
  useEffect(() => {
    const timer = setInterval(() => setClock(readClock()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return clock
}
