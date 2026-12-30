import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { supabase } from '../../lib/supabase'

export const LEAVE_TYPES = { leave: 'Leave', sick: 'Sick' }
const BADGES = { pending: 'submitted', approved: 'approved', rejected: 'returned', cancelled: 'draft' }

export default function LeaveRequests({ requests, isAdmin, names, ask, reload })
{
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function open()
  {
    const today = format(new Date(), 'yyyy-MM-dd')
    setError('')
    setForm({ type: 'leave', start_date: today, end_date: today, reason: '' })
  }

  async function send()
  {
    if (!form.start_date || !form.end_date || form.end_date < form.start_date) { setError('Check the dates'); return }
    setBusy(true)
    const { error: sendError } = await supabase.from('leave_requests').insert({ ...form, reason: form.reason.trim() || null })
    setBusy(false)
    if (sendError) { setError(sendError.message); return }
    setForm(null)
    reload()
  }

  async function change(row, status, title, input)
  {
    const answer = await ask({ title, input, confirmText: status === 'cancelled' ? 'Yes, cancel it' : title.replace('?', '') })
    if (!answer) return
    const values = input ? { status, review_note: answer.text.trim() || null } : { status }
    const { error: changeError } = await supabase.from('leave_requests').update(values).eq('id', row.id)
    if (changeError) { setError(changeError.message); return }
    setError('')
    reload()
  }

  return (
    <div className="pay-section">
      {!isAdmin && <div className="pay-toolbar"><button className="pay-btn pay-btn--primary" onClick={open}>Request leave / sick</button></div>}
      {error && !form && <div className="pay-error">{error}</div>}

      <div className="pay-sheet-wrap">
        <table className="pay-sheet">
          <thead>
            <tr>
              {isAdmin && <th>Staff</th>}
              <th>Type</th>
              <th>Dates</th>
              <th>Reason</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {requests.length === 0 && <tr><td colSpan={6} className="pay-empty">No requests yet</td></tr>}
            {requests.map(row => (
              <tr key={row.id}>
                {isAdmin && <td>{names[row.staff_id] || 'Unknown'}</td>}
                <td>{LEAVE_TYPES[row.type]}</td>
                <td>{format(parseISO(row.start_date), 'MMM d')} – {format(parseISO(row.end_date), 'MMM d, yyyy')}</td>
                <td style={{ whiteSpace: 'normal' }}>{row.reason || '—'}{row.review_note && <span className="sch-note">{row.review_note}</span>}</td>
                <td><span className={`pay-badge pay-badge--${BADGES[row.status]}`}>{row.status}</span></td>
                <td>
                  <div className="pay-actions">
                    {isAdmin && row.status === 'pending' && <button className="pay-action" onClick={() => change(row, 'approved', 'Approve?')}>Approve</button>}
                    {isAdmin && row.status === 'pending' && <button className="pay-action" onClick={() => change(row, 'rejected', 'Reject?', 'Reason (optional)')}>Reject</button>}
                    {!isAdmin && row.status === 'pending' && <button className="pay-action" onClick={() => change(row, 'cancelled', 'Cancel request?')}>Cancel</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form && (
        <div className="ui-overlay" onClick={e => e.target === e.currentTarget && setForm(null)}>
          <div className="ui-modal" role="dialog" aria-modal="true">
            <h2 className="ui-modal-title">Request leave / sick</h2>
            {error && <div className="pay-error">{error}</div>}
            <label className="ui-field">Type<select className="pay-input" value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}><option value="leave">Leave</option><option value="sick">Sick</option></select></label>
            <label className="ui-field">From<input className="pay-input" type="date" value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))} /></label>
            <label className="ui-field">To<input className="pay-input" type="date" min={form.start_date} value={form.end_date} onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))} /></label>
            <label className="ui-field">Reason (optional)<input className="pay-input" type="text" value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} /></label>
            <div className="ui-modal-footer">
              <button className="pay-btn pay-btn--ghost" onClick={() => setForm(null)}>Cancel</button>
              <button className="pay-btn pay-btn--primary" disabled={busy} onClick={send}>Send request</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}