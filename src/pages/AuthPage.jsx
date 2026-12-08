import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth-context.js'
import { useLanguage } from '../useLanguage'
import { INVITE_REF_KEY } from '../social-data'

const authErrorMessages = {
  'auth/email-already-in-use': 'Этот email уже зарегистрирован.',
  'auth/invalid-email': 'Проверьте правильность email.',
  'auth/invalid-credential': 'Неверный email или пароль.',
  'auth/user-disabled': 'Этот аккаунт отключён.',
  'auth/weak-password': 'Пароль должен содержать не менее 6 символов.',
  'auth/user-not-found': 'Пользователь с таким email не найден.',
  'auth/missing-email': 'Введите email.',
  'auth/too-many-requests': 'Слишком много попыток. Попробуйте позже.',
  'auth/network-request-failed': 'Нет соединения. Проверьте интернет.',
  'auth/operation-not-allowed': 'В Firebase Console не включён вход по email и паролю.',
  'auth/expired-action-code': 'Ссылка устарела или уже была использована.',
  'auth/invalid-action-code': 'Ссылка недействительна или уже была использована.',
}

function AuthPage() {
  const { signIn, register, resetPassword, confirmResetPassword, verifyResetCode } = useAuth()
  const { t } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()
  const isRegister = location.pathname === '/register'
  const resetParams = new URLSearchParams(window.location.search)
  const initialResetCode = resetParams.get('mode') === 'resetPassword'
    ? resetParams.get('oobCode') || ''
    : ''
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [error, setError] = useState('')
  const [resetMode, setResetMode] = useState(Boolean(initialResetCode))
  const [resetSent, setResetSent] = useState(false)
  const [resetCode, setResetCode] = useState(initialResetCode)
  const [resetComplete, setResetComplete] = useState(false)
  const [linkChecked, setLinkChecked] = useState(!initialResetCode)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!resetCode) return undefined
    let active = true

    verifyResetCode(resetCode)
      .then(() => {
        if (active) setLinkChecked(true)
      })
      .catch((authError) => {
        if (!active) return
        setLinkChecked(true)
        setError(t(authErrorMessages[authError.code] || 'Ссылка для восстановления недействительна.'))
      })

    return () => {
      active = false
    }
  }, [resetCode, verifyResetCode, t])

  const handlePasswordReset = async (event) => {
    event.preventDefault()
    setError('')

    setResetSent(false)
    setSubmitting(true)

    try {
      await resetPassword(email.trim())
      setResetSent(true)
    } catch (authError) {
      console.error('Firebase password reset failed:', authError)
      setError(t(authErrorMessages[authError.code] || 'Не удалось отправить письмо для восстановления.'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmReset = async (event) => {
    event.preventDefault()
    setError('')

    if (password !== passwordConfirmation) {
      setError(t('Пароли не совпадают.'))
      return
    }

    setSubmitting(true)
    try {
      await confirmResetPassword(resetCode, password)
      setResetComplete(true)
      setPassword('')
      setPasswordConfirmation('')
      window.history.replaceState({}, '', '/login')
    } catch (authError) {
      console.error('Firebase password reset confirmation failed:', authError)
      setError(t(authErrorMessages[authError.code] || 'Не удалось сменить пароль.'))
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    if (isRegister && password !== passwordConfirmation) {
      setError(t('Пароли не совпадают.'))
      return
    }

    setSubmitting(true)
    try {
      if (isRegister) {
        await register(email.trim(), password)
      } else {
        await signIn(email.trim(), password)
      }
      navigate('/', { replace: true })
    } catch (authError) {
      console.error('Firebase authentication failed:', authError)
      setError(t(authErrorMessages[authError.code] || 'Не удалось выполнить вход. Проверьте данные и попробуйте ещё раз.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link to="/" className="auth-brand">NEXUS <span>BATTLE</span></Link>
        <p className="auth-eyebrow">{t('АККАУНТ NEXUS BATTLE')}</p>
        <h1>{t(resetComplete ? 'Пароль изменён' : resetCode ? 'Новый пароль' : resetMode ? 'Восстановление пароля' : isRegister ? 'Регистрация' : 'Вход')}</h1>
        <p className="auth-description">
          {t(resetComplete
            ? 'Теперь можно войти с новым паролем.'
            : resetCode
              ? 'Придумайте новый пароль для своего аккаунта.'
              : resetMode
                ? 'Укажите email, и мы отправим ссылку для смены пароля.'
            : isRegister
              ? 'Создай аккаунт, чтобы сохранять свой прогресс.'
              : 'Войди, чтобы продолжить игру и сохранить свой прогресс.')}
        </p>
        {!resetMode && !resetCode && !resetComplete && localStorage.getItem(INVITE_REF_KEY) && (
          <p className="auth-invite-note" role="status">{t('Тебя пригласил друг! После регистрации ему придёт твоя заявка в друзья.')}</p>
        )}
        <form className="auth-form" onSubmit={resetComplete ? (event) => event.preventDefault() : resetCode ? handleConfirmReset : resetMode ? handlePasswordReset : handleSubmit}>
          {!resetCode && !resetComplete && (
            <>
              <label htmlFor="auth-email">{t('Email')}</label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </>
          )}
          {(!resetMode || resetCode) && (
            <>
              <label htmlFor="auth-password">{t('Пароль')}</label>
              <input
                id="auth-password"
                type="password"
                autoComplete={isRegister || resetCode ? 'new-password' : 'current-password'}
                minLength={6}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </>
          )}
          {(isRegister || resetCode) && !resetComplete && (
            <>
              <label htmlFor="auth-password-confirmation">{t('Повторите пароль')}</label>
              <input
                id="auth-password-confirmation"
                type="password"
                autoComplete="new-password"
                minLength={6}
                value={passwordConfirmation}
                onChange={(event) => setPasswordConfirmation(event.target.value)}
                required
              />
            </>
          )}
          {error && <p className="auth-error" role="alert">{error}</p>}
          {resetComplete && <p className="auth-success" role="status">{t('Пароль успешно изменён. Теперь вы можете войти.')}</p>}
          {resetSent && <p className="auth-success" role="status">{t('Письмо отправлено. Проверьте почту и перейдите по ссылке.')}</p>}
          {!isRegister && !resetMode && !resetComplete && (
            <button
              className="auth-forgot"
              type="button"
              onClick={() => {
                setResetMode(true)
                setError('')
                setResetSent(false)
              }}
            >
              {t('Забыли пароль?')}
            </button>
          )}
          {!resetComplete && (
            <button type="submit" disabled={submitting || (resetCode && !linkChecked)}>
              {t(submitting
                ? 'Подождите...'
                : resetCode
                  ? 'Сменить пароль'
                  : resetMode
                    ? 'Отправить ссылку'
                    : isRegister
                      ? 'Зарегистрироваться'
                      : 'Войти')}
            </button>
          )}
        </form>
        <p className="auth-switch">
          {resetComplete ? (
            <Link to="/login">{t('Перейти ко входу')}</Link>
          ) : resetMode ? (
            <button
              className="auth-back"
              type="button"
              onClick={() => {
                setResetMode(false)
                setResetCode('')
                setError('')
                setResetSent(false)
              }}
            >
              {t('Вернуться ко входу')}
            </button>
          ) : (
            <>
              {t(isRegister ? 'Уже есть аккаунт?' : 'Нет аккаунта?')}{' '}
              <Link to={isRegister ? '/login' : '/register'}>
                {t(isRegister ? 'Войти' : 'Зарегистрироваться')}
              </Link>
              {!isRegister && <> · <Link to="/admin-login">{t('Вход администратора')}</Link></>}
            </>
          )}
        </p>
      </section>
    </main>
  )
}

export default AuthPage
