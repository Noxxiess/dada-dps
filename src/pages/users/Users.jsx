import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import './users.css'

export default function Users()
{
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editUser, setEditUser] = useState(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ full_name: '', email: '', password: '', role: 'staff', daily_rate: '' })
  const [error, setError] = useState('')

  useEffect(() => { fetchUsers() }, [])

  async function fetchUsers()
  {
    setLoading(true)
    const { data } = await supabase.from('profiles').select('*').order('created_at', { ascending: true })
    setUsers(data || [])
    setLoading(false)
  }

  function openCreate()
  {
    setEditUser(null)
    setForm({ full_name: '', email: '', password: '', role: 'staff', daily_rate: '' })
    setError('')
    setShowModal(true)
  }

  function openEdit(user)
  {
    setEditUser(user)
    setForm({ full_name: user.full_name, email: user.email, password: '', role: user.role, daily_rate: user.daily_rate })
    setError('')
    setShowModal(true)
  }

    async function handleSave() {
    if (!form.full_name || !form.email) return
    setSaving(true)
    setError('')

    if (editUser) {
        const { error } = await supabase.from('profiles').update({
        full_name: form.full_name,
        role: form.role,
        daily_rate: Number(form.daily_rate) || 0
        }).eq('id', editUser.id)
        if (error) { setError(error.message); setSaving(false); return }
    } else {
        if (!form.password) { setError('Password is required'); setSaving(false); return }

        const { data: { session } } = await supabase.auth.getSession()

        const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-user`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
            full_name: form.full_name,
            email: form.email,
            password: form.password,
            role: form.role,
            daily_rate: form.daily_rate
        })
        })

        const result = await res.json()
        if (!res.ok) { setError(result.error || 'Failed to create user'); setSaving(false); return }
    }

    setSaving(false)
    setShowModal(false)
    fetchUsers()
    }

  async function toggleActive(user)
  {
    await supabase.from('profiles').update({ is_active: !user.is_active }).eq('id', user.id)
    fetchUsers()
  }

  const total = users.length
  const admins = users.filter(u => u.role === 'admin' || u.role === 'super_admin').length
  const staff = users.filter(u => u.role === 'staff').length

  return (
    <div className="usr">
      <div className="usr-header">
        <h1 className="usr-title">Users</h1>
        <button className="usr-btn--new" onClick={openCreate}>+ Add User</button>
      </div>

      <div className="usr-cards">
        <div className="usr-card">
          <span className="usr-card-label">Total Users</span>
          <span className="usr-card-value usr-card-value--purple">{total}</span>
        </div>
        <div className="usr-card">
          <span className="usr-card-label">Admins</span>
          <span className="usr-card-value usr-card-value--blue">{admins}</span>
        </div>
        <div className="usr-card">
          <span className="usr-card-label">Staff</span>
          <span className="usr-card-value usr-card-value--green">{staff}</span>
        </div>
      </div>

      <div className="usr-table-wrap">
        <table className="usr-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Daily Rate</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} className="usr-empty">Loading...</td></tr>}
            {!loading && users.length === 0 && <tr><td colSpan={6} className="usr-empty">No users found</td></tr>}
            {users.map(user => (
              <tr key={user.id}>
                <td>
                  <div className="usr-name-cell">
                    <div className="usr-avatar">{user.full_name?.charAt(0)}</div>
                    {user.full_name}
                  </div>
                </td>
                <td>{user.email}</td>
                <td><span className={`usr-badge usr-badge--${user.role}`}>{user.role.replace('_', ' ')}</span></td>
                <td>₱{Number(user.daily_rate).toLocaleString('en-PH', { minimumFractionDigits: 2 })}</td>
                <td><span className={user.is_active ? 'usr-status--active' : 'usr-status--inactive'}>{user.is_active ? 'Active' : 'Inactive'}</span></td>
                <td>
                  <div className="usr-actions">
                    <button className="usr-btn--edit" onClick={() => openEdit(user)}>Edit</button>
                    <button className={user.is_active ? 'usr-btn--deactivate' : 'usr-btn--activate'} onClick={() => toggleActive(user)}>{user.is_active ? 'Deactivate' : 'Activate'}</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="usr-overlay" onClick={e => e.target === e.currentTarget && setShowModal(false)}>
          <div className="usr-modal">
            <div className="usr-modal-header">
              <span className="usr-modal-title">{editUser ? 'Edit User' : 'Add User'}</span>
              <button className="usr-modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>
            {error && <div style={{ background: 'rgba(255,80,80,0.1)', border: '1px solid rgba(255,80,80,0.3)', color: '#ff6b6b', padding: '10px 14px', borderRadius: '8px', fontSize: '13px' }}>{error}</div>}
            <div className="usr-form-row">
              <div className="usr-field">
                <label className="usr-label">Full Name</label>
                <input className="usr-input" type="text" placeholder="Juan Dela Cruz" value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} />
              </div>
              <div className="usr-field">
                <label className="usr-label">Email</label>
                <input className="usr-input" type="email" placeholder="email@dadaDPS.com" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} disabled={!!editUser} />
              </div>
            </div>
            {!editUser && (
              <div className="usr-field">
                <label className="usr-label">Password</label>
                <input className="usr-input" type="password" placeholder="Set a password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
              </div>
            )}
            <div className="usr-form-row">
              <div className="usr-field">
                <label className="usr-label">Role</label>
                <select className="usr-select" value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
                  <option value="staff">Staff</option>
                  <option value="admin">Admin</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              <div className="usr-field">
                <label className="usr-label">Daily Rate (₱)</label>
                <input className="usr-input" type="number" min="0" placeholder="500" value={form.daily_rate} onChange={e => setForm(f => ({ ...f, daily_rate: e.target.value }))} />
              </div>
            </div>
            {!editUser && <div className="usr-note">⚠️ After creating, the user can log in immediately using their email and password.</div>}
            <div className="usr-modal-footer">
              <button className="usr-btn--cancel" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="usr-btn--save" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : editUser ? 'Save Changes' : 'Create User'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}