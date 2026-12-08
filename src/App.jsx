import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useLanguage } from './useLanguage'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import GlobalAlerts from './components/GlobalAlerts'

const cardSelector = '.hero-panel, .profile-card, .mode-card, .panel, .reward-panel, .page-panel, .page-stat, .profile-page-card, .achievement-overview, .achievement-card, .achievement, .auth-card, .topbar-popover, .admin-mode, .sidebar-promo'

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
    document.querySelector('.main-content')?.scrollTo(0, 0)
  }, [location.pathname])

  useEffect(() => {
    if (location.pathname === '/') return undefined

    const mainArea = document.querySelector('.main-area')
    if (!mainArea || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined
    }

    const revealSelector = `${cardSelector}, .section-heading, .modes-grid, .content-page-header, .page-stats, .achievement-cards, .profile-summary, .friend-list, .settings-panel`
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-revealed')
        revealObserver.unobserve(entry.target)
      })
    }, { threshold: 0.08, rootMargin: '0px 0px -32px 0px' })

    const observeElements = (node) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return
      if (node.matches(revealSelector) && !node.classList.contains('scroll-reveal')) {
        node.classList.add('scroll-reveal')
        revealObserver.observe(node)
      }
      node.querySelectorAll(revealSelector).forEach((element) => {
        if (element.classList.contains('scroll-reveal')) return
        element.classList.add('scroll-reveal')
        revealObserver.observe(element)
      })
    }

    observeElements(mainArea)
    const mutationObserver = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach(observeElements))
    })
    mutationObserver.observe(mainArea, { childList: true, subtree: true })

    return () => {
      mutationObserver.disconnect()
      revealObserver.disconnect()
    }
  }, [location.pathname])

  // Карточки при наведении только приподнимаются (без наклона за курсором) — см. App.css.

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
        <div className="main-content">
          <GlobalAlerts />
          <Outlet />
        </div>
      </main>
    </div>
  )
}

export default App
