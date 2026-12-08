// Звук, голос и вибрация во время тренировки. Настройки хранятся в браузере.
const KEY = 'nexus-feedback'
export const defaultFeedback = { voice: true, beep: false, vibrate: true }

export function getFeedbackSettings() {
  try {
    return { ...defaultFeedback, ...JSON.parse(localStorage.getItem(KEY) || '{}') }
  } catch {
    return { ...defaultFeedback }
  }
}

export function saveFeedbackSettings(settings) {
  localStorage.setItem(KEY, JSON.stringify({ ...getFeedbackSettings(), ...settings }))
}

const speechLang = () => ({ ru: 'ru-RU', en: 'en-US', ky: 'ru-RU' })[document.documentElement.lang] || 'ru-RU'

export function speak(text, { interrupt = true } = {}) {
  if (!getFeedbackSettings().voice || !window.speechSynthesis) return
  try {
    if (interrupt) window.speechSynthesis.cancel()
    const utterance = new window.SpeechSynthesisUtterance(String(text))
    utterance.lang = speechLang()
    utterance.rate = 1.1
    window.speechSynthesis.speak(utterance)
  } catch {
    // голос недоступен — молча пропускаем
  }
}

let audioContext = null
export function beep(frequency = 880, duration = 0.15) {
  if (!getFeedbackSettings().beep) return
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)()
    if (audioContext.state === 'suspended') audioContext.resume()
    const oscillator = audioContext.createOscillator()
    const gain = audioContext.createGain()
    oscillator.connect(gain)
    gain.connect(audioContext.destination)
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime)
    oscillator.frequency.exponentialRampToValueAtTime(frequency / 2, audioContext.currentTime + duration)
    gain.gain.setValueAtTime(0.3, audioContext.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration)
    oscillator.start()
    oscillator.stop(audioContext.currentTime + duration)
  } catch {
    // звук недоступен
  }
}

export function vibrate(pattern = 40) {
  if (!getFeedbackSettings().vibrate || !navigator.vibrate) return
  try { navigator.vibrate(pattern) } catch { /* нет вибрации */ }
}
