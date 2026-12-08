import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './App.css'
import './firebase'
import './index.css'
import { AuthProvider } from './auth-context.jsx'
import { LanguageProvider } from './i18n.jsx'
import router from './router.jsx'
import { rememberInviteRef } from './social-data'

rememberInviteRef()

// Кнопка «Установить приложение» в настройках использует сохранённое событие браузера.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  window.nexusInstallPrompt = event
  window.dispatchEvent(new Event('nexus-install-available'))
})

// Приложение на телефон (PWA): service worker только в собранной версии сайта.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => console.error('Service worker registration failed:', error))
  })
}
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
