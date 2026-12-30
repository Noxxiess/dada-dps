import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { supabase } from '../../lib/supabase'
import './stock.css'

const emptyForm = { name: '', discount_type: 'percent', value: '' }

export default function Discounts()
{
  const [discounts, setDiscounts] = useState([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { fetchData() }, [])

  async function fetchData()
  {
    const { data, error: loadError } = await supabase.from('discounts').select('*').order('name')
    setPageError(loadError?.message || '')
    setDiscounts(data || [])
    setLoading(false)
  }

  function openModal(discount)
  {
    setForm(discount ? { name: discount.name, discount_type: discount.discount_type, value: discount.value } : emptyForm)
    setError('')
    setModal({ discount })
  }

  async function handleSave()
  {
    const value = Number(form.value)
    if (!form.name.trim() || value <= 0) { setError('Name and a value above zero are required'); return }
    if (form.discount_type === 'percent' && value > 100) { setError('Percent cannot be more than 100'); return }
    setSaving(true)
    const payload = { name: form.name.trim(), discount_type: form.discount_type, value }
    const { error: saveError } = modal.discount
      ? await supabase.from('discounts').update(payload).eq('id', modal.discount.id)
      : await supabase.from('discounts').insert(payload)
    setSaving(false)
    if (saveError) { setError(saveError.message); return }
    setModal(null)
    fetchData()
  }

  async function toggleActive(discount)
  {
    const { error: toggleError } = await supabase.from('discounts').update({ is_active: !discount.is_active }).eq('id', discount.id)
    if (toggleError) { setPageError(toggleError.message); return }
    fetchData()
  }

  return (
    <div className="stk">
      <div className="stk-header">
        <h1 className="stk-title">Discounts</h1>
        <button className="stk-btn stk-btn--primary" onClick={() => openModal(null)}><Icon icon="mdi:plus" /> New Discount</button>
      </div>

      {pageError && <div className="stk-error">{pageError}</div>}

      <div className="stk-table-wrap">
        <table className="stk-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Value</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={4} className="stk-empty">Loading...</td></tr>}
            {!loading && discounts.length === 0 && <tr><td colSpan={4} className="stk-empty">No discounts yet</td></tr>}
            {discounts.map(d => (
              <tr key={d.id}>
                <td>{d.name}</td>
                <td className="stk-qty">{d.discount_type === 'percent' ? `${Number(d.value)}%` : `₱${Number(d.value).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`}</td>
                <td><span className={`stk-badge stk-badge--${d.is_active ? 'ok' : 'off'}`}>{d.is_active ? 'Active' : 'Inactive'}</span></td>
                <td>
                  <div className="stk-actions">
                    <button className="stk-action" title="Edit" onClick={() => openModal(d)}><Icon icon="mdi:pencil" /></button>
                    <button className="stk-action" title={d.is_active ? 'Deactivate' : 'Activate'} onClick={() => toggleActive(d)}><Icon icon={d.is_active ? 'mdi:eye-off' : 'mdi:eye'} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div className="stk-overlay" onClick={e => e.target === e.currentTarget && setModal(null)}>
          <div className="stk-modal">
            <div className="stk-modal-header">
              <span className="stk-modal-title">{modal.discount ? 'Edit Discount' : 'New Discount'}</span>
              <button className="stk-action" onClick={() => setModal(null)}><Icon icon="mdi:close" /></button>
            </div>
            {error && <div className="stk-error">{error}</div>}
            <label className="stk-field">Name<input className="stk-input" type="text" placeholder="Reseller" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></label>
            <label className="stk-field">
              Type
              <select className="stk-input" value={form.discount_type} onChange={e => setForm(f => ({ ...f, discount_type: e.target.value }))}>
                <option value="percent">Percent (%)</option>
                <option value="fixed">Fixed amount (₱)</option>
              </select>
            </label>
            <label className="stk-field">Value<input className="stk-input" type="number" min="0" step="0.01" value={form.value} onChange={e => setForm(f => ({ ...f, value: e.target.value }))} /></label>
            <button className="stk-btn stk-btn--primary" disabled={saving} onClick={handleSave}>{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </div>
      )}
    </div>
  )
}