import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { formatMoney, num } from '../sales/SalesUtils'
import { useConfirm } from '../../components/ConfirmModal'
import PayDetails, { periodLabel, stateOf, stamp } from './PayDetails'
import '../../components/ui.css'

export default function RecordsTab()
{
  const [slips, setSlips] = useState([])
  const [names, setNames] = useState({})
  const [openId, setOpenId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [ask, modal] = useConfirm()

  useEffect(() => { load() }, [])

  async function load()
  {
    const responses = await Promise.all([
      supabase.from('payslips').select('*').eq('status', 'paid').order('period_start', { ascending: false }),
      supabase.from('profiles').select('id, full_name')
    ])
    setError(responses.find(r => r.error)?.error?.message || '')
    setSlips(responses[0].data || [])
    setNames(Object.fromEntries((responses[1].data || []).map(p => [p.id, p.full_name])))
    setLoading(false)
  }

  async function askAgain(slip)
  {
    if (!await ask({ title: 'Ask for a new screenshot?', message: `${names[slip.staff_id]} will need to upload it again.`, confirmText: 'Ask again' })) return
    const { error: resetError } = await supabase.from('payslips').update({ proof_path: null, received_at: null }).eq('id', slip.id)
    if (resetError) { setError(resetError.message); return }
    setOpenId(null)
    load()
  }

  const opened = slips.find(s => s.id === openId)

  return (
    <div className="pay-body">
      {error && <div className="pay-error">{error}</div>}

      <div className="pay-sheet-wrap">
        <table className="pay-sheet">
          <thead>
            <tr>
              <th>Staff</th>
              <th>Period</th>
              <th>Take-home pay</th>
              <th>Paid on</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {slips.length === 0 && <tr><td colSpan={6} className="pay-empty">{loading ? 'Loading...' : 'No payments yet'}</td></tr>}
            {slips.map(slip => (
              <tr key={slip.id}>
                <td>{names[slip.staff_id] || 'Unknown'}</td>
                <td>{periodLabel(slip)}</td>
                <td>{formatMoney(num(slip.net_pay))}</td>
                <td>{stamp(slip.paid_at)}</td>
                <td><span className={`pay-badge pay-badge--${stateOf(slip).badge}`}>{stateOf(slip).label}</span></td>
                <td><button className="pay-action" onClick={() => setOpenId(slip.id)}>View details</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {opened && (
        <div className="ui-overlay" onClick={e => e.target === e.currentTarget && setOpenId(null)}>
          <div className="ui-modal" role="dialog" aria-modal="true">
            <h2 className="ui-modal-title">{names[opened.staff_id] || 'Unknown'}</h2>
            <PayDetails slip={opened} />
            <div className="ui-modal-footer">
              {opened.received_at && <button className="pay-btn pay-btn--ghost" onClick={() => askAgain(opened)}>Ask again</button>}
              <button className="pay-btn pay-btn--primary" onClick={() => setOpenId(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
      {modal}
    </div>
  )
}