import { createBrowserRouter, Navigate } from 'react-router-dom'
import { RedirectAuthenticatedUser, RequireAdmin, RequireAuth } from './auth-context.jsx'
import App from './App'
import Achievements from './pages/Achievements'
import Admin from './pages/Admin'
import AuthPage from './pages/AuthPage'
import Friends from './pages/Friends'
import Home from './pages/Home'
import Profile from './pages/Profile'
import Rating from './pages/Rating'
import SettingsPage from './pages/Settings'

const router = createBrowserRouter([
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
          { path: 'friends', element: <Friends /> },
          { path: 'settings', element: <SettingsPage /> },
          {
            element: <RequireAdmin />,
            children: [{ path: 'admin', element: <Admin /> }],
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])

export default router
