import { useState } from 'react'
import { Bell, Eye, LockKeyhole, LogOut, Save } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../auth-context.js'
import { languageNames } from '../language-context'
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
        <label className="setting-row"><span><strong>{t('Игровые уведомления')}</strong><small>{t('Новости матчей и наград')}</small></span><input type="checkbox" checked={settings.notifications} onChange={(event) => updateSetting('notifications', event.target.checked)} /></label>
        <label className="setting-row"><span><strong>{t('Запросы в друзья')}</strong><small>{t('Уведомлять о новых запросах')}</small></span><input type="checkbox" checked={settings.friendRequests} onChange={(event) => updateSetting('friendRequests', event.target.checked)} /></label>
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
