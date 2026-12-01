import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './App.css'
import './firebase'
import './index.css'
import { AuthProvider } from './auth-context.jsx'
import { LanguageProvider } from './i18n.jsx'
import router from './router.jsx'

document.documentElement.dataset.theme = localStorage.getItem('nexus-theme') === 'light' ? 'light' : 'dark'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LanguageProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </LanguageProvider>
  </StrictMode>,
)
