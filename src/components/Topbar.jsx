import { Icon } from '@iconify/react'
import { useAuth } from '../context/AuthContext'
import { useNavigate } from 'react-router-dom'
import './topbar.css'

export default function Topbar()
{
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut()
  {
    await signOut()
    navigate('/login')
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <span className="topbar-greeting">
          Welcome back, <strong>{profile?.full_name}</strong> <Icon icon="mdi:hand-wave" />
        </span>
      </div>
      <div className="topbar-right">
        <span className="topbar-role-badge">{profile?.role?.replace('_', ' ')}</span>
        <button className="topbar-signout" onClick={handleSignOut}>Sign Out</button>
      </div>
    </header>
  )
}