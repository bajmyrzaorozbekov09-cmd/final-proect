import { useCallback, useEffect, useState } from 'react'
import {
  browserLocalPersistence,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updateProfile as updateFirebaseProfile,
  verifyPasswordResetCode,
} from 'firebase/auth'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { auth } from './firebase'
import { AuthContext, useAuth } from './auth-context.js'
import { ensurePlayerProfile } from './player-data'
import { isAdminUser } from './admin-config'
import { checkAdminSession, verifyAdminCode } from './admin-api'

const persistenceReady = setPersistence(auth, browserLocalPersistence)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState(null)
  const [playerSyncError, setPlayerSyncError] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [adminVerified, setAdminVerified] = useState(false)
  useEffect(() => {
    let active = true
    let unsubscribe

    persistenceReady
      .then(() => {
        if (!active) return
        unsubscribe = onAuthStateChanged(
          auth,
          async (nextUser) => {
            setUser(nextUser)
            setPlayerSyncError(null)
            setIsAdmin(false)
            setAdminVerified(false)
            if (nextUser) {
              const adminUser = isAdminUser(nextUser)
              setIsAdmin(adminUser)
              if (adminUser) {
                // Проверяем, подтверждён ли этот вход кодом из Telegram.
                try {
                  const verified = await checkAdminSession()
                  if (active && auth.currentUser?.uid === nextUser.uid) setAdminVerified(verified)
                } catch (error) {
                  console.error('Admin session check failed:', error)
                }
              } else {
                ensurePlayerProfile(nextUser).catch((error) => {
                  console.error('Firestore player profile sync failed:', error)
                  setPlayerSyncError(error)
                })
              }
            }
            if (active) setLoading(false)
          },
          (error) => {
            console.error('Firebase Auth state listener failed:', error)
            setAuthError(error)
            setLoading(false)
          },
        )
      })
      .catch((error) => {
        if (!active) return
        console.error('Firebase Auth initialization failed:', error)
        setAuthError(error)
        setLoading(false)
      })

    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  const signIn = useCallback(async (email, password) => {
    await persistenceReady
    return signInWithEmailAndPassword(auth, email, password)
  }, [])

  const signInAsAdmin = useCallback(async (email, password) => {
    await persistenceReady
    const credential = await signInWithEmailAndPassword(auth, email, password)
    if (!isAdminUser(credential.user)) {
      await signOut(auth)
      const error = new Error('This account is not an administrator.')
      error.code = 'admin/not-admin'
      throw error
    }
    setUser(credential.user)
    setIsAdmin(true)
    setAdminVerified(false)
    return credential
  }, [])

  const confirmAdminCode = useCallback(async (code) => {
    await verifyAdminCode(code)
    setAdminVerified(true)
  }, [])

  const register = useCallback(async (email, password) => {
    await persistenceReady
    return createUserWithEmailAndPassword(auth, email, password)
  }, [])

  const updateDisplayName = useCallback(async (displayName) => {
    await persistenceReady
    const currentUser = auth.currentUser
    if (!currentUser) throw new Error('Cannot update profile without a signed-in user.')

    await updateFirebaseProfile(currentUser, { displayName })
    await ensurePlayerProfile(currentUser, { renamed: true })
    setUser({
      uid: currentUser.uid,
      displayName: currentUser.displayName,
      email: currentUser.email,
      photoURL: currentUser.photoURL,
    })
  }, [])

  const updatePhotoURL = useCallback(async (photoURL) => {
    await persistenceReady
    const currentUser = auth.currentUser
    if (!currentUser) throw new Error('Cannot update profile without a signed-in user.')

    await updateFirebaseProfile(currentUser, { photoURL })
    setUser({
      uid: currentUser.uid,
      displayName: currentUser.displayName,
      email: currentUser.email,
      photoURL: currentUser.photoURL,
    })
    await ensurePlayerProfile(currentUser)
  }, [])

  const logOut = useCallback(() => signOut(auth), [])
  const resetPassword = useCallback(async (email) => {
    await persistenceReady
    return sendPasswordResetEmail(auth, email, {
      url: `${window.location.origin}/login`,
      handleCodeInApp: true,
    })
  }, [])
  const confirmResetPassword = useCallback(async (code, newPassword) => {
    await persistenceReady
    return confirmPasswordReset(auth, code, newPassword)
  }, [])
  const verifyResetCode = useCallback(async (code) => {
    await persistenceReady
    return verifyPasswordResetCode(auth, code)
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, authError, playerSyncError, isAdmin, adminVerified, signIn, signInAsAdmin, confirmAdminCode, register, updateDisplayName, updatePhotoURL, resetPassword, confirmResetPassword, verifyResetCode, logOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function RequireAdmin() {
  const { isAdmin, adminVerified, loading } = useAuth()

  if (loading) return <div className="auth-loading" role="status">Загрузка...</div>
  if (!isAdmin || !adminVerified) return <Navigate to="/admin-login" replace />
  return <Outlet />
}

export function RequireAuth() {
  const { user, loading, authError } = useAuth()
  const location = useLocation()
  // Ссылка-приглашение на дуэль должна сработать и после входа в аккаунт.
  const pendingDuel = new URLSearchParams(location.search).get('duel')
  useEffect(() => {
    if (!user && pendingDuel) sessionStorage.setItem('nexus-pending-duel', pendingDuel)
  }, [user, pendingDuel])

  if (loading) return <div className="auth-loading" role="status">Загрузка...</div>
  if (authError) return <div className="auth-loading" role="alert">Не удалось проверить сессию. Обновите страницу.</div>
  return user ? <Outlet /> : <Navigate to="/login" replace />
}

export function RedirectAuthenticatedUser() {
  const { user, loading } = useAuth()
  if (loading) return <div className="auth-loading" role="status">Загрузка...</div>
  return user ? <Navigate to="/" replace /> : <Outlet />
}
