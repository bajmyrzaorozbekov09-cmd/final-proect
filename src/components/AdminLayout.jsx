import { Outlet } from 'react-router-dom'

// Отдельная страница админ-панели: без боковой панели и шапки игрока.
// Шапка, навигация и переключатель темы находятся в самой странице Admin.
function AdminLayout() {
  return <Outlet />
}

export default AdminLayout
