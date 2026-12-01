import {
  Crown,
  Shield,
  Home,
  Moon,
  Settings,
  Star,
  Sun,
  Trophy,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../auth-context.js'
import { useLanguage } from '../useLanguage'

const navItems = [
  { label: 'Главная', icon: Home, to: '/', end: true },
  { label: 'Рейтинг', icon: Trophy, to: '/rating' },
  { label: 'Профиль', icon: UserRound, to: '/profile' },
  { label: 'Достижения', icon: Star, to: '/achievements' },
  { label: 'Друзья', icon: UsersRound, to: '/friends' },
  { label: 'Настройки', icon: Settings, to: '/settings' },
]

function Sidebar({ onNavigate, lightTheme, onThemeToggle }) {
  const { t } = useLanguage()
  const { isAdmin } = useAuth()

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><Crown /></div>
        <div><strong>NEXUS</strong><span>BATTLE</span></div>
      </div>
      <nav className="nav-list" aria-label={t('Основная навигация')}>
        {navItems.map(({ label, icon: Icon, to, end }) => (
          <NavLink
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            key={label}
            to={to}
            end={end}
            onClick={onNavigate}
          >
            <Icon size={19} />
            <span>{t(label)}</span>
          </NavLink>
        ))}
        {isAdmin && (
          <NavLink
            className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            to="/admin"
            onClick={onNavigate}
          >
            <Shield size={19} />
            <span>{t('Админ-панель')}</span>
          </NavLink>
        )}
      </nav>
      <div className="sidebar-promo">
        <Crown className="promo-crown" />
        <strong>{t('Играй. Развивайся.')}<br />{t('Побеждай!')}</strong>
      </div>
      <div className="theme-toggle">
        <Sun size={16} />
        <button
          className={lightTheme ? 'light' : ''}
          type="button"
          aria-label={t('Переключить тему')}
          aria-pressed={lightTheme}
          onClick={onThemeToggle}
        >
          <span />
        </button>
        <Moon size={16} />
      </div>
    </aside>
  )
}

export default Sidebar
