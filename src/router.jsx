import { createBrowserRouter, Navigate } from 'react-router-dom'
import { RedirectAuthenticatedUser, RequireAdmin, RequireAuth } from './auth-context.jsx'
import App from './App'
import Achievements from './pages/Achievements'
import Admin from './pages/Admin'
import AdminLogin from './pages/AdminLogin'
import AdminLayout from './components/AdminLayout'
import AuthPage from './pages/AuthPage'
import Duel from './pages/Duel'
import Friends from './pages/Friends'
import Home from './pages/Home'
import PlayerProfile from './pages/PlayerProfile'
import Profile from './pages/Profile'
import Rating from './pages/Rating'
import SettingsPage from './pages/Settings'
import Workouts from './pages/Workouts'

const router = createBrowserRouter([
  {
    path: '/admin-login',
    element: <AdminLogin />,
  },
  {
    element: <RequireAdmin />,
    children: [
      {
        element: <AdminLayout />,
        children: [{ path: '/admin', element: <Admin /> }],
      },
    ],
  },
  {
    element: <RedirectAuthenticatedUser />,
    children: [
      { path: '/login', element: <AuthPage /> },
      { path: '/register', element: <AuthPage /> },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        path: '/',
        element: <App />,
        children: [
          { index: true, element: <Home /> },
          { path: 'rating', element: <Rating /> },
          { path: 'profile', element: <Profile /> },
          { path: 'achievements', element: <Achievements /> },
          { path: 'duel', element: <Duel /> },
          { path: 'friends', element: <Friends /> },
          { path: 'settings', element: <SettingsPage /> },
          { path: 'workouts', element: <Workouts /> },
          { path: 'player/:uid', element: <PlayerProfile /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])

export default router
