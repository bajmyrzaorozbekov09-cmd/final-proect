import { useEffect, useState } from 'react'
import { Bell, Eye, LockKeyhole, LogOut, Save, Dumbbell, Download, Smartphone } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../auth-context.js'
import { languageNames } from '../language-context'
import { REMINDERS_KEY } from '../components/GlobalAlerts'
import { DIFFICULTIES, DIFFICULTY_KEY, getDifficulty } from '../exercise-modes'
import { getFeedbackSettings, saveFeedbackSettings, speak } from '../feedback'
import { useLanguage } from '../useLanguage'

function SettingsPage() {
  const { language, setLanguage, t } = useLanguage()
  const { user, logOut } = useAuth()
  const [settings, setSettings] = useState({
    notifications: true,
    profileVisible: true,
    friendRequests: true,
  })
  const [saved, setSaved] = useState(false)
  const notificationsSupported = 'Notification' in window
  const [reminders, setReminders] = useState(() => localStorage.getItem(REMINDERS_KEY) === 'on'
    && notificationsSupported && Notification.permission === 'granted')
  const [reminderNote, setReminderNote] = useState('')
  const [difficulty, setDifficulty] = useState(getDifficulty)
  const [canInstall, setCanInstall] = useState(() => Boolean(window.nexusInstallPrompt))
  const installed = window.matchMedia('(display-mode: standalone)').matches
  useEffect(() => {
    const onAvailable = () => setCanInstall(true)
    window.addEventListener('nexus-install-available', onAvailable)
    return () => window.removeEventListener('nexus-install-available', onAvailable)
  }, [])
  const installApp = async () => {
    const prompt = window.nexusInstallPrompt
    if (!prompt) return
    prompt.prompt()
    await prompt.userChoice.catch(() => null)
    window.nexusInstallPrompt = null
    setCanInstall(false)
  }
  const [feedback, setFeedback] = useState(getFeedbackSettings)
  const changeDifficulty = (value) => {
    localStorage.setItem(DIFFICULTY_KEY, value)
    setDifficulty(value)
  }
  const changeFeedback = (key, value) => {
    saveFeedbackSettings({ [key]: value })
    setFeedback(getFeedbackSettings())
    if (key === 'voice' && value) speak(t('Голосовой счёт включён'))
    if (key === 'vibrate' && value && navigator.vibrate) navigator.vibrate(60)
  }

  const toggleReminders = async (enabled) => {
    setReminderNote('')
    if (!enabled) {
      localStorage.setItem(REMINDERS_KEY, 'off')
      setReminders(false)
      return
    }
    if (!notificationsSupported) {
      setReminderNote(t('Этот браузер не поддерживает уведомления.'))
      return
    }
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
    if (permission !== 'granted') {
      setReminderNote(t('Уведомления запрещены в браузере. Разрешите их в настройках сайта.'))
      return
    }
    localStorage.setItem(REMINDERS_KEY, 'on')
    localStorage.removeItem('nexus-reminded')
    setReminders(true)
    setReminderNote(t('Готово! После 18:00 придёт напоминание, если задание дня не выполнено.'))
  }
  const [logoutError, setLogoutError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)

  const updateSetting = (key, value) => {
    setSettings((current) => ({ ...current, [key]: value }))
    setSaved(false)
  }

  const handleLogOut = async () => {
    setLogoutError('')
    setLoggingOut(true)
    try {
      await logOut()
    } catch (error) {
      console.error('Firebase sign-out failed:', error)
      setLogoutError(t('Не удалось выйти из аккаунта. Попробуйте ещё раз.'))
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <section className="content-page">
      <PageHeader eyebrow={t('ПЕРСОНАЛИЗАЦИЯ')} title={t('Настройки')} description={t('Управляй уведомлениями и приватностью аккаунта.')} />
      <section className="page-panel settings-panel">
        <div className="page-panel-heading"><h2><Bell size={18} /> {t('Уведомления')}</h2></div>
        <label className="setting-row"><span><strong>{t('Напоминание о задании дня')}</strong><small>{t('Уведомление в браузере после 18:00, если ещё не всё сделано (пока сайт открыт)')}</small></span><input type="checkbox" checked={reminders} onChange={(event) => toggleReminders(event.target.checked)} /></label>
        {reminderNote && <p className="settings-note" role="status">{reminderNote}</p>}
        <label className="setting-row"><span><strong>{t('Запросы в друзья')}</strong><small>{t('Уведомлять о новых запросах')}</small></span><input type="checkbox" checked={settings.friendRequests} onChange={(event) => updateSetting('friendRequests', event.target.checked)} /></label>
      </section>
      <section className="page-panel settings-panel install-panel">
        <div className="page-panel-heading"><h2><Smartphone size={18} /> {t('Приложение на телефон')}</h2></div>
        <div className="setting-row">
          <span><strong>{t(installed ? 'Приложение уже установлено' : 'Установить Nexus Battle')}</strong><small>{t(canInstall || installed
            ? 'Иконка на главном экране, открывается без браузера'
            : 'На iPhone: «Поделиться» → «На экран „Домой“». На Android: меню браузера → «Установить приложение»')}</small></span>
          {canInstall && !installed && <button type="button" className="friend-add-button" onClick={installApp}><Download size={15} /> {t('Установить')}</button>}
        </div>
      </section>
      <section className="page-panel settings-panel">
        <div className="page-panel-heading"><h2><Dumbbell size={18} /> {t('Тренировка')}</h2></div>
        <div className="setting-row difficulty-row">
          <span><strong>{t('Уровень сложности')}</strong><small>{t(DIFFICULTIES[difficulty].countsForDaily ? 'Цель соперника и награда за тренировку' : 'На уровне «Новичок» победы не засчитываются в задание дня')}</small></span>
          <div className="segmented" role="radiogroup" aria-label={t('Уровень сложности')}>
            {Object.entries(DIFFICULTIES).map(([id, item]) => (
              <button key={id} type="button" role="radio" aria-checked={difficulty === id} className={difficulty === id ? 'active' : ''} onClick={() => changeDifficulty(id)}>
                {t(item.label)}
              </button>
            ))}
          </div>
        </div>
        <p className="settings-note">{t('Цель: ×{f} · победа +{w} XP · поражение +{l} XP').replace('{f}', DIFFICULTIES[difficulty].factor).replace('{w}', DIFFICULTIES[difficulty].winXp).replace('{l}', DIFFICULTIES[difficulty].lossXp)}</p>
        <label className="setting-row"><span><strong>{t('Голосовой счёт')}</strong><small>{t('Счёт повторений вслух, «Осталось 10 секунд!» и «Время!»')}</small></span><input type="checkbox" checked={feedback.voice} onChange={(event) => changeFeedback('voice', event.target.checked)} /></label>
        <label className="setting-row"><span><strong>{t('Звуковой сигнал')}</strong><small>{t('Короткий звук на каждое повторение')}</small></span><input type="checkbox" checked={feedback.beep} onChange={(event) => changeFeedback('beep', event.target.checked)} /></label>
        <label className="setting-row"><span><strong>{t('Вибрация')}</strong><small>{t('На телефоне: вибрация на каждое повторение')}</small></span><input type="checkbox" checked={feedback.vibrate} onChange={(event) => changeFeedback('vibrate', event.target.checked)} /></label>
      </section>
      <section className="page-panel settings-panel">
        <div className="page-panel-heading"><h2><LockKeyhole size={18} /> {t('Приватность')}</h2></div>
        <label className="setting-row"><span><strong>{t('Публичный профиль')}</strong><small>{t('Другие игроки видят твою статистику')}</small></span><input type="checkbox" checked={settings.profileVisible} onChange={(event) => updateSetting('profileVisible', event.target.checked)} /></label>
        <label className="setting-row"><span><strong>{t('Язык интерфейса')}</strong><small>{t('Язык меню и уведомлений')}</small></span><select value={language} onChange={(event) => setLanguage(event.target.value)}>{Object.entries(languageNames).map(([code, name]) => <option value={code} key={code}>{name}</option>)}</select></label>
        <div className="setting-footer">
          <span>{saved ? t('Настройки сохранены') : t('Изменения применяются к этому интерфейсу')}</span>
          <button type="button" onClick={() => setSaved(true)}><Save size={16} /> {t('Сохранить')}</button>
        </div>
      </section>
      <section className="page-panel settings-panel">
        <div className="page-panel-heading"><h2><LogOut size={18} /> {t('Аккаунт')}</h2></div>
        <div className="setting-footer">
          <span>{user.email}</span>
          <button type="button" onClick={handleLogOut} disabled={loggingOut}>
            <LogOut size={16} /> {t(loggingOut ? 'Выход...' : 'Выйти из аккаунта')}
          </button>
        </div>
        {logoutError && <p className="auth-error" role="alert">{logoutError}</p>}
      </section>
      <div className="settings-tip"><Eye size={17} /> {t('Тема интерфейса переключается кнопкой внизу бокового меню.')}</div>
    </section>
  )
}

export default SettingsPage
