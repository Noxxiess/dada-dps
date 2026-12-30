import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import './stock.css'

export default function Customer()
{
  const { profile } = useAuth()
  const isAdmin = ['admin', 'super_admin'].includes(profile?.role)
  const [customers, setCustomers] = useState([])
  const [types, setTypes] = useState([])
  const [discounts, setDiscounts] = useState([])
  const [tab, setTab] = useState('customers')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const isTypes = tab === 'types'

  useEffect(() => { fetchData() }, [])

  async function fetchData()
  {
    const [customersRes, typesRes, discountsRes] = await Promise.all([
      supabase.from('customers').select('*, customer_types(name)').order('name'),
      supabase.from('customer_types').select('*, discounts(name)').order('name'),
      supabase.from('discounts').select('*').order('name')
    ])
    setPageError(customersRes.error?.message || typesRes.error?.message || discountsRes.error?.message || '')
    setCustomers(customersRes.data || [])
    setTypes(typesRes.data || [])
    setDiscounts(discountsRes.data || [])
    setLoading(false)
  }

  function openModal(row)
  {
    setForm({ name: row?.name || '', contact: row?.contact || '', customer_type_id: row?.customer_type_id || '', discount_id: row?.discount_id || '' })
    setError('')
    setModal({ row })
  }

  async function handleSave()
  {
    if (!form.name.trim()) { setError('Name is required'); return }
    setSaving(true)
    const table = isTypes ? 'customer_types' : 'customers'
    const payload = isTypes
      ? { name: form.name.trim(), discount_id: form.discount_id || null }
      : { name: form.name.trim(), contact: form.contact.trim() || null, customer_type_id: form.customer_type_id || null }
    const { error: saveError } = modal.row
      ? await supabase.from(table).update(payload).eq('id', modal.row.id)
      : await supabase.from(table).insert(payload)
    setSaving(false)
    if (saveError) { setError(saveError.message); return }
    setModal(null)
    fetchData()
  }

  async function toggleType(type)
  {
    const { error: toggleError } = await supabase.from('customer_types').update({ is_active: !type.is_active }).eq('id', type.id)
    if (toggleError) { setPageError(toggleError.message); return }
    fetchData()
  }

  const rows = isTypes ? types : customers.filter(c => c.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="stk">
      <div className="stk-header">
        <h1 className="stk-title">Customers</h1>
        {(!isTypes || isAdmin) && <button className="stk-btn stk-btn--primary" onClick={() => openModal(null)}><Icon icon="mdi:plus" /> {isTypes ? 'New Type' : 'New Customer'}</button>}
      </div>

      <div className="stk-toolbar">
        <div className="stk-tabs">
          <button className={`stk-tab ${!isTypes ? 'stk-tab--active' : ''}`} onClick={() => setTab('customers')}>Customers</button>
          <button className={`stk-tab ${isTypes ? 'stk-tab--active' : ''}`} onClick={() => setTab('types')}>Types</button>
        </div>
        {!isTypes && <input className="stk-input stk-search" type="text" placeholder="Search customer..." value={search} onChange={e => setSearch(e.target.value)} />}
      </div>

      {pageError && <div className="stk-error">{pageError}</div>}

      <div className="stk-table-wrap">
        <table className="stk-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>{isTypes ? 'Discount' : 'Contact'}</th>
              <th>{isTypes ? 'Status' : 'Type'}</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={4} className="stk-empty">Loading...</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={4} className="stk-empty">Nothing here yet</td></tr>}
            {rows.map(row => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td>{(isTypes ? row.discounts?.name : row.contact) || '—'}</td>
                <td>{isTypes ? <span className={`stk-badge stk-badge--${row.is_active ? 'ok' : 'off'}`}>{row.is_active ? 'Active' : 'Inactive'}</span> : row.customer_types?.name || '—'}</td>
                <td>
                  <div className="stk-actions">
                    {(!isTypes || isAdmin) && <button className="stk-action" title="Edit" onClick={() => openModal(row)}><Icon icon="mdi:pencil" /></button>}
                    {isTypes && isAdmin && <button className="stk-action" title={row.is_active ? 'Deactivate' : 'Activate'} onClick={() => toggleType(row)}><Icon icon={row.is_active ? 'mdi:eye-off' : 'mdi:eye'} /></button>}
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
              <span className="stk-modal-title">{modal.row ? 'Edit' : 'New'} {isTypes ? 'Type' : 'Customer'}</span>
              <button className="stk-action" onClick={() => setModal(null)}><Icon icon="mdi:close" /></button>
            </div>
            {error && <div className="stk-error">{error}</div>}
            <label className="stk-field">Name<input className="stk-input" type="text" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></label>
            {isTypes ? (
              <label className="stk-field">
                Discount
                <select className="stk-input" value={form.discount_id} onChange={e => setForm(f => ({ ...f, discount_id: e.target.value }))}>
                  <option value="">None</option>
                  {discounts.filter(d => d.is_active || d.id === form.discount_id).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </label>
            ) : (
              <>
                <label className="stk-field">Contact (optional)<input className="stk-input" type="text" value={form.contact} onChange={e => setForm(f => ({ ...f, contact: e.target.value }))} /></label>
                <label className="stk-field">
                  Type
                  <select className="stk-input" value={form.customer_type_id} onChange={e => setForm(f => ({ ...f, customer_type_id: e.target.value }))}>
                    <option value="">Select type</option>
                    {types.filter(t => t.is_active || t.id === form.customer_type_id).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
              </>
            )}
            <button className="stk-btn stk-btn--primary" disabled={saving} onClick={handleSave}>{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </div>
      )}
    </div>
  )
}