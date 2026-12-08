import {
  Crown,
  Home,
  Moon,
  Settings,
  Star,
  Sun,
  Swords,
  ListChecks,
  Trophy,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useLanguage } from '../useLanguage'

const navItems = [
  { label: 'Главная', icon: Home, to: '/', end: true },
  { label: 'Дуэль', icon: Swords, to: '/duel' },
  { label: 'Тренировки', icon: ListChecks, to: '/workouts' },
  { label: 'Рейтинг', icon: Trophy, to: '/rating' },
  { label: 'Профиль', icon: UserRound, to: '/profile' },
  { label: 'Достижения', icon: Star, to: '/achievements' },
  { label: 'Друзья', icon: UsersRound, to: '/friends' },
  { label: 'Настройки', icon: Settings, to: '/settings' },
]

function Sidebar({ onNavigate, lightTheme, onThemeToggle }) {
  const { t } = useLanguage()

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
