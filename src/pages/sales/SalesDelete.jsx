import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import './sales.css'

export default function SalesDelete({ sale, onClose, onDeleted })
{
  const { profile } = useAuth()
  const needsPassword = !['admin', 'super_admin'].includes(profile?.role)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)

  async function handleDelete()
  {
    if (needsPassword && !password)
    {
      setError('Enter the admin password')
      return
    }
    setDeleting(true)
    setError('')
    const { data, error: deleteError } = await supabase.rpc('delete_sale', { p_sale_id: sale.id, p_password: password || null })
    if (deleteError || data)
    {
      setError(deleteError?.message || data)
      setDeleting(false)
      return
    }
    onDeleted()
  }

  return (
    <div className="sales-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="sales-modal sales-modal--sm">
        <div className="sales-modal-header">
          <span className="sales-modal-title">Delete {sale.sale_no}?</span>
        </div>
        <div className="sales-modal-body">
          <span className="sales-label">This cannot be undone.</span>
          {needsPassword && <input className="sales-input" type="password" autoComplete="new-password" placeholder="Admin password" value={password} onChange={e => setPassword(e.target.value)} />}
        </div>
        <div className="sales-modal-footer">
          <span className="sales-footer-error">{error}</span>
          <button className="sales-btn-cancel" onClick={onClose}>Cancel</button>
          <button className="sales-item-remove" onClick={handleDelete} disabled={deleting}>{deleting ? 'Deleting...' : 'Delete'}</button>
        </div>
      </div>
    </div>
  )
}