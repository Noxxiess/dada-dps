import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Icon } from '@iconify/react'
import { useAuth } from '../context/AuthContext'
import './sidebar.css'

const everyone = ['staff', 'admin', 'super_admin']
const admins = ['admin', 'super_admin']

const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: 'mdi:view-dashboard', roles: everyone },
  { label: 'Sales', path: '/sales', icon: 'mdi:receipt-text', roles: everyone },
  { label: 'Tracker', path: '/tracker', icon: 'mdi:view-column', roles: everyone },
  {
    label: 'Users', path: '/users', icon: 'mdi:account-group', roles: everyone, children: [
      { label: 'Accounts', path: '/users/accounts', icon: 'mdi:account-cog', roles: ['super_admin'] },
      { label: 'Customers', path: '/users/customers', icon: 'mdi:card-account-details', roles: everyone },
      { label: 'Attendance', path: '/users/attendance', icon: 'mdi:clock-outline', roles: everyone },
      { label: 'Schedule', path: '/users/schedule', icon: 'mdi:calendar-clock', roles: everyone },
      { label: 'Payroll', path: '/users/payroll', icon: 'mdi:cash-multiple', roles: admins },
      { label: 'Logs', path: '/users/logs', icon: 'mdi:history', roles: admins }
    ]
  },
  {
    label: 'Store', path: '/store', icon: 'mdi:store', roles: everyone, children: [
      { label: 'Stock', path: '/store/stock', icon: 'mdi:package-variant-closed', roles: everyone },
      { label: 'Pricing', path: '/store/pricing', icon: 'mdi:tag-text', roles: admins },
      { label: 'Discounts', path: '/store/discounts', icon: 'mdi:percent', roles: admins }
    ]
  },
  {
    label: 'Reports', path: '/reports', icon: 'mdi:chart-line', roles: admins, children: [
      { label: 'Summary', path: '/reports/summary', icon: 'mdi:chart-box', roles: admins },
      { label: 'Collection', path: '/reports/collection', icon: 'mdi:cash-check', roles: admins },
      { label: 'Financial', path: '/reports/financial', icon: 'mdi:finance', roles: admins },
      { label: 'Expenses', path: '/reports/expenses', icon: 'mdi:cash-minus', roles: admins }
    ]
  }
]

const linkClass = ({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link--active' : ''}`

export default function Sidebar()
{
  const { profile } = useAuth()
  const { pathname } = useLocation()
  const [openGroup, setOpenGroup] = useState(() => navItems.find(item => item.children && pathname.startsWith(item.path))?.path || null)

  const allowed = item => item.roles.includes(profile?.role)

  const visible = navItems
    .filter(allowed)
    .map(item => item.children ? { ...item, children: item.children.filter(allowed) } : item)
    .filter(item => !item.children || item.children.length > 0)

  function renderLink(item)
  {
    return (
      <NavLink key={item.path} to={item.path} className={linkClass}>
        <Icon className="sidebar-link-icon" icon={item.icon} />
        <span className="sidebar-link-label">{item.label}</span>
      </NavLink>
    )
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <Icon className="sidebar-brand-icon" icon="mdi:printer" />
        <div className="sidebar-brand-text">
          <span className="sidebar-brand-name">DADA DPS</span>
          <span className="sidebar-brand-sub">Digital Printing</span>
        </div>
      </div>
      <nav className="sidebar-nav">
        {visible.map(item => item.children ? (
          <div key={item.path} className="sidebar-group">
            <button type="button" className={`sidebar-link sidebar-toggle ${pathname.startsWith(item.path) ? 'sidebar-toggle--current' : ''}`} onClick={() => setOpenGroup(g => g === item.path ? null : item.path)}>
              <Icon className="sidebar-link-icon" icon={item.icon} />
              <span className="sidebar-link-label">{item.label}</span>
              <Icon className={`sidebar-chevron ${openGroup === item.path ? 'sidebar-chevron--open' : ''}`} icon="mdi:chevron-down" />
            </button>
            {openGroup === item.path && <div className="sidebar-sub">{item.children.map(renderLink)}</div>}
          </div>
        ) : renderLink(item))}
      </nav>
      <div className="sidebar-footer">
        <div className="sidebar-user">
          <div className="sidebar-user-avatar">{profile?.full_name?.charAt(0)}</div>
          <div className="sidebar-user-info">
            <span className="sidebar-user-name">{profile?.full_name}</span>
            <span className="sidebar-user-role">{profile?.role?.replace('_', ' ')}</span>
          </div>
        </div>
      </div>
    </aside>
  )
}