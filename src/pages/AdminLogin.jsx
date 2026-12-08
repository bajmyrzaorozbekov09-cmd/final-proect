import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../auth-context.js'
import { requestAdminCode } from '../admin-api'
import { useLanguage } from '../useLanguage'

function getErrorMessage(error, t) {
  if (
    error?.code === 'auth/invalid-credential'
    || error?.code === 'auth/wrong-password'
    || error?.code === 'auth/user-not-found'
    || error?.code === 'auth/invalid-email'
    || error?.code === 'admin/not-admin'
  ) {
    return t('Неверный Gmail или пароль.')
  }
  if (error?.code === 'auth/too-many-requests') {
    return t('Слишком много попыток входа. Попробуйте позже.')
  }
  return t('Не удалось выполнить вход администратора.')
}

// Код можно вставить как угодно: «123 456», с переносом строки или всё сообщение из Telegram.
const extractCode = (value) => {
  const text = String(value || '')
  const exact = text.match(/(?<!\d)\d{6}(?!\d)/)
  if (exact) return exact[0]
  return text.replace(/\D/g, '').slice(0, 6)
}

function AdminLogin() {
  const { isAdmin, adminVerified, loading, signInAsAdmin, confirmAdminCode, logOut } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Пароль уже введён (администратор вошёл), но вход ещё не подтверждён кодом.
  const codeStep = isAdmin && !adminVerified

  useEffect(() => {
    if (isAdmin && adminVerified) navigate('/admin', { replace: true })
  }, [isAdmin, adminVerified, navigate])

  const sendCode = async () => {
    setError('')
    setNotice(t('Отправляем код... Сервер может просыпаться до минуты.'))
    setSubmitting(true)
    try {
      await requestAdminCode()
      setCodeSent(true)
      setNotice(t('Код отправлен в Telegram. Он действует 5 минут.'))
    } catch (sendError) {
      console.error('Admin code request failed:', sendError)
      setNotice('')
      setError(sendError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handlePasswordSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await signInAsAdmin(email.trim(), password)
      setPassword('')
    } catch (loginError) {
      console.error('Admin sign-in failed:', loginError)
      setError(getErrorMessage(loginError, t))
      setSubmitting(false)
      return
    }
    setSubmitting(false)
    await sendCode()
  }

  const handleCodeSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    // Бесплатный сервер кодов «засыпает»: первый запрос после паузы может идти до минуты.
    const slowTimer = setTimeout(() => setNotice(t('Сервер просыпается, подождите до минуты...')), 4000)
    try {
      await confirmAdminCode(code.trim())
      navigate('/admin', { replace: true })
    } catch (codeError) {
      console.error('Admin code verification failed:', codeError)
      setError(codeError.message)
    } finally {
      clearTimeout(slowTimer)
      setNotice('')
      setSubmitting(false)
    }
  }

  const cancel = async () => {
    await logOut()
    setCode('')
    setCodeSent(false)
    setError('')
    setNotice('')
  }

  if (loading) return <div className="auth-loading" role="status">{t('Загрузка...')}</div>

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link to="/login" className="auth-brand">NEXUS <span>BATTLE</span></Link>
        <p className="auth-eyebrow">{t('УПРАВЛЕНИЕ NEXUS BATTLE')}</p>
        <h1>{t(codeStep ? 'Код из Telegram' : 'Вход администратора')}</h1>

        {codeStep ? (
          <>
            <p className="auth-description">
              {t(codeSent
                ? 'Введите 6-значный код, который пришёл в Telegram.'
                : 'Для входа нужен код подтверждения из Telegram.')}
            </p>
            <form className="auth-form" onSubmit={handleCodeSubmit}>
              <label htmlFor="admin-login-code">{t('Код подтверждения')}</label>
              <input
                id="admin-login-code"
                className="auth-code-input"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                value={code}
                onChange={(event) => setCode(extractCode(event.target.value))}
                required
                autoFocus
              />
              {notice && <p className="auth-success" role="status">{notice}</p>}
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button type="submit" disabled={submitting || code.length !== 6}>
                {t(submitting ? 'Подождите...' : 'Подтвердить')}
              </button>
              <button className="auth-forgot" type="button" onClick={sendCode} disabled={submitting}>
                {t(codeSent ? 'Отправить код ещё раз' : 'Отправить код')}
              </button>
            </form>
            <p className="auth-switch">
              <button className="auth-back" type="button" onClick={cancel}>{t('Выйти и войти заново')}</button>
            </p>
          </>
        ) : (
          <>
            <p className="auth-description">{t('Введите Gmail и пароль, заданные в переменных ADMIN_LOGIN и ADMIN_PASSWORD.')}</p>
            <form className="auth-form" onSubmit={handlePasswordSubmit}>
              <label htmlFor="admin-login-email">{t('Email')}</label>
              <input
                id="admin-login-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              <label htmlFor="admin-login-password">{t('Пароль')}</label>
              <div className="auth-password-field">
                <input
                  id="admin-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  className="auth-password-toggle"
                  type="button"
                  aria-label={t(showPassword ? 'Скрыть пароль' : 'Показать пароль')}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button type="submit" disabled={submitting}>
                {t(submitting ? 'Подождите...' : 'Войти как администратор')}
              </button>
            </form>
            <p className="auth-switch"><Link to="/login">{t('Вернуться ко входу')}</Link></p>
          </>
        )}
      </section>
    </main>
  )
}

export default AdminLogin
