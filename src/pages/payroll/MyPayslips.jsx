import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { formatMoney, num } from '../sales/SalesUtils'
import PayDetails, { periodLabel, stateOf } from './PayDetails'
import '../../components/ui.css'

export default function MyPayslips()
{
  const { profile } = useAuth()
  const [slips, setSlips] = useState([])
  const [openId, setOpenId] = useState(null)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { load() }, [])

  useEffect(() =>
  {
    if (!file) { setPreview(''); return }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  async function load()
  {
    const { data, error: loadError } = await supabase.from('payslips').select('*').eq('staff_id', profile.id).order('period_start', { ascending: false })
    setError(loadError?.message || '')
    setSlips(data || [])
    setLoading(false)
  }

  function open(id)
  {
    setOpenId(id)
    setFile(null)
    setError('')
  }

  async function send(slip)
  {
    if (!file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) { setError('Use an image up to 5 MB'); return }
    setBusy(true)
    setError('')
    const path = `${profile.id}/${slip.id}-${Date.now()}.${file.name.split('.').pop().toLowerCase()}`
    const { error: uploadError } = await supabase.storage.from('pay-proofs').upload(path, file)
    if (uploadError) { setError(uploadError.message); setBusy(false); return }
    const { error: confirmError } = await supabase.rpc('confirm_receipt', { p_payslip: slip.id, p_path: path })
    setBusy(false)
    if (confirmError) { setError(confirmError.message); return }
    setFile(null)
    load()
  }

  const opened = slips.find(s => s.id === openId)

  return (
    <div className="pay">
      <div className="pay-header">
        <h1 className="pay-title">My pay</h1>
      </div>

      {error && !opened && <div className="pay-error">{error}</div>}

      <div className="pay-sheet-wrap">
        <table className="pay-sheet">
          <thead>
            <tr>
              <th>Period</th>
              <th>Take-home pay</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {slips.length === 0 && <tr><td colSpan={4} className="pay-empty">{loading ? 'Loading...' : 'No payslips yet'}</td></tr>}
            {slips.map(slip => (
              <tr key={slip.id}>
                <td>{periodLabel(slip)}</td>
                <td className="pay-total">{formatMoney(num(slip.net_pay))}</td>
                <td><span className={`pay-badge pay-badge--${stateOf(slip).badge}`}>{stateOf(slip).label}</span></td>
                <td><button className="pay-action" onClick={() => open(slip.id)}>{slip.status === 'paid' && !slip.received_at ? 'Confirm received' : 'View'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {opened && (
        <div className="ui-overlay" onClick={e => e.target === e.currentTarget && open(null)}>
          <div className="ui-modal" role="dialog" aria-modal="true">
            <h2 className="ui-modal-title">Payslip</h2>
            <PayDetails slip={opened} />
            {opened.status === 'paid' && !opened.received_at && <label className="ui-field">Screenshot showing you received it<input className="pay-file" type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setFile(e.target.files[0] || null)} /></label>}
            {preview && <img className="pay-proof" src={preview} alt="Selected screenshot" />}
            {error && <div className="pay-error">{error}</div>}
            <div className="ui-modal-footer">
              <button className="pay-btn pay-btn--ghost" onClick={() => open(null)}>Close</button>
              {opened.status === 'paid' && !opened.received_at && <button className="pay-btn pay-btn--primary" disabled={!file || busy} onClick={() => send(opened)}>{busy ? 'Sending...' : 'I received it'}</button>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}