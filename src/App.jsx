import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useLanguage } from './useLanguage'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'

function App() {
  const [mobileMenu, setMobileMenu] = useState(false)
  const [lightTheme, setLightTheme] = useState(() => localStorage.getItem('nexus-theme') === 'light')
  const { t } = useLanguage()
  const location = useLocation()

  const closeMobileMenu = useCallback(() => {
    setMobileMenu(false)
  }, [])

  useEffect(() => {
    if (!mobileMenu) return undefined

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') closeMobileMenu()
    }

    window.addEventListener('keydown', closeOnEscape)
    window.addEventListener('popstate', closeMobileMenu)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('popstate', closeMobileMenu)
    }
  }, [mobileMenu, closeMobileMenu])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  useEffect(() => {
    const theme = lightTheme ? 'light' : 'dark'
    localStorage.setItem('nexus-theme', theme)
    document.documentElement.dataset.theme = theme
  }, [lightTheme])

  return (
    <div className={`app-shell ${lightTheme ? 'light-theme' : ''}`}>
      {mobileMenu && <button className="mobile-menu-backdrop" type="button" onClick={closeMobileMenu} aria-label={t('Закрыть меню')} />}
      <button className="mobile-menu" type="button" onClick={() => setMobileMenu((current) => !current)} aria-label={t(mobileMenu ? 'Закрыть меню' : 'Открыть меню')} aria-expanded={mobileMenu}><span /><span /><span /></button>
      <div className={mobileMenu ? 'sidebar-wrap open' : 'sidebar-wrap'}>
        <Sidebar
          onNavigate={closeMobileMenu}
          lightTheme={lightTheme}
          onThemeToggle={() => setLightTheme((current) => !current)}
        />
      </div>
      <main className="main-area">
        <TopBar />
        <Outlet />
      </main>
    </div>
  )
}

export default App
