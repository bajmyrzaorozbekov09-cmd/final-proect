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
import { Navigate, Outlet } from 'react-router-dom'
import { auth } from './firebase'
import { AuthContext, useAuth } from './auth-context.js'
import { ensurePlayerProfile } from './player-data'

const persistenceReady = setPersistence(auth, browserLocalPersistence)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState(null)
  const [playerSyncError, setPlayerSyncError] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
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
            if (nextUser) {
              try {
                const token = await nextUser.getIdTokenResult()
                if (active && auth.currentUser?.uid === nextUser.uid) {
                  setIsAdmin(token.claims.admin === true)
                }
              } catch (error) {
                console.error('Firebase admin role check failed:', error)
              }
              ensurePlayerProfile(nextUser).catch((error) => {
                console.error('Firestore player profile sync failed:', error)
                setPlayerSyncError(error)
              })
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

  const register = useCallback(async (email, password) => {
    await persistenceReady
    return createUserWithEmailAndPassword(auth, email, password)
  }, [])

  const updateDisplayName = useCallback(async (displayName) => {
    await persistenceReady
    const currentUser = auth.currentUser
    if (!currentUser) throw new Error('Cannot update profile without a signed-in user.')

    await updateFirebaseProfile(currentUser, { displayName })
    await ensurePlayerProfile(currentUser)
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
    <AuthContext.Provider value={{ user, loading, authError, playerSyncError, isAdmin, signIn, register, updateDisplayName, updatePhotoURL, resetPassword, confirmResetPassword, verifyResetCode, logOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function RequireAdmin() {
  const { isAdmin, loading } = useAuth()

  if (loading) return <div className="auth-loading" role="status">Загрузка...</div>
  if (!isAdmin) return <div className="auth-loading" role="alert">Доступ запрещён. Нужна роль администратора Firebase.</div>
  return <Outlet />
}

export function RequireAuth() {
  const { user, loading, authError } = useAuth()

  if (loading) return <div className="auth-loading" role="status">Загрузка...</div>
  if (authError) return <div className="auth-loading" role="alert">Не удалось проверить сессию. Обновите страницу.</div>
  return user ? <Outlet /> : <Navigate to="/login" replace />
}

export function RedirectAuthenticatedUser() {
  const { user, loading } = useAuth()
  if (loading) return <div className="auth-loading" role="status">Загрузка...</div>
  return user ? <Navigate to="/" replace /> : <Outlet />
}
