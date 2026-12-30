import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import './stock.css'

const emptyItem = { name: '', category: '', unit: 'roll', reorder_level: 0, unit_cost: 0, notes: '' }
const units = ['roll', 'pc', 'pack', 'ream', 'bottle', 'liter']
const moves = {
  in: { title: 'Stock In', label: 'Quantity received' },
  out: { title: 'Use Stock', label: 'Quantity used' },
  waste: { title: 'Record Waste', label: 'Quantity wasted' },
  adjust: { title: 'Recount', label: 'Actual count on hand' }
}

export default function Stock()
{
  const { profile } = useAuth()
  const isAdmin = ['admin', 'super_admin'].includes(profile?.role)
  const [items, setItems] = useState([])
  const [history, setHistory] = useState([])
  const [tab, setTab] = useState('items')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState(emptyItem)
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { fetchData() }, [])

  async function fetchData()
  {
    const [itemsRes, historyRes] = await Promise.all([
      supabase.from('inventory_items').select('*').order('name'),
      supabase.from('stock_movements').select('*, inventory_items(name, unit), profiles(full_name)').order('created_at', { ascending: false }).limit(100)
    ])
    setPageError(itemsRes.error?.message || historyRes.error?.message || '')
    setItems(itemsRes.data || [])
    setHistory(historyRes.data || [])
    setLoading(false)
  }

  function openItem(item)
  {
    setForm(item ? { name: item.name, category: item.category || '', unit: item.unit, reorder_level: item.reorder_level, unit_cost: item.unit_cost, notes: item.notes || '' } : emptyItem)
    setError('')
    setModal({ type: 'item', item })
  }

  function openMove(type, item)
  {
    setQty('')
    setNote('')
    setError('')
    setModal({ type, item })
  }

  async function saveItem()
  {
    if (!form.name.trim()) { setError('Item name is required'); return }
    setSaving(true)
    const payload = { name: form.name.trim(), category: form.category.trim() || null, unit: form.unit, reorder_level: Number(form.reorder_level) || 0, unit_cost: Number(form.unit_cost) || 0, notes: form.notes.trim() || null }
    const { error: saveError } = modal.item
      ? await supabase.from('inventory_items').update(payload).eq('id', modal.item.id)
      : await supabase.from('inventory_items').insert(payload)
    finish(saveError)
  }

  async function saveMove()
  {
    if (qty === '' || Number(qty) < 0) { setError('Enter a valid quantity'); return }
    const amount = modal.type === 'adjust' ? Number(qty) - Number(modal.item.quantity) : Number(qty)
    if (amount === 0) { setError(modal.type === 'adjust' ? 'Count is the same as the current stock' : 'Quantity must be more than zero'); return }
    setSaving(true)
    const { error: moveError } = await supabase.rpc('record_stock_movement', { p_item_id: modal.item.id, p_type: modal.type, p_qty: amount, p_notes: note.trim() || null })
    finish(moveError)
  }

  function finish(failed)
  {
    setSaving(false)
    if (failed) { setError(failed.message); return }
    setModal(null)
    fetchData()
  }

  async function toggleActive(item)
  {
    const { error: toggleError } = await supabase.from('inventory_items').update({ is_active: !item.is_active }).eq('id', item.id)
    if (toggleError) { setPageError(toggleError.message); return }
    fetchData()
  }

  function status(item)
  {
    if (!item.is_active) return { key: 'off', text: 'Inactive' }
    if (Number(item.quantity) <= 0) return { key: 'out', text: 'Out of stock' }
    if (Number(item.quantity) <= Number(item.reorder_level)) return { key: 'low', text: 'Low stock' }
    return { key: 'ok', text: 'In stock' }
  }

  const filtered = items.filter(i => i.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="stk">
      <div className="stk-header">
        <h1 className="stk-title">Stock</h1>
        {isAdmin && <button className="stk-btn stk-btn--primary" onClick={() => openItem(null)}><Icon icon="mdi:plus" /> New Item</button>}
      </div>

      <div className="stk-toolbar">
        <div className="stk-tabs">
          <button className={`stk-tab ${tab === 'items' ? 'stk-tab--active' : ''}`} onClick={() => setTab('items')}>Items</button>
          <button className={`stk-tab ${tab === 'history' ? 'stk-tab--active' : ''}`} onClick={() => setTab('history')}>History</button>
        </div>
        {tab === 'items' && <input className="stk-input stk-search" type="text" placeholder="Search item..." value={search} onChange={e => setSearch(e.target.value)} />}
      </div>

      {pageError && <div className="stk-error">{pageError}</div>}

      <div className="stk-table-wrap">
        {tab === 'items' ? (
          <table className="stk-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Category</th>
                <th>On Hand</th>
                <th>Reorder At</th>
                {isAdmin && <th>Unit Cost</th>}
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={7} className="stk-empty">Loading...</td></tr>}
              {!loading && filtered.length === 0 && <tr><td colSpan={7} className="stk-empty">No items found</td></tr>}
              {filtered.map(item => (
                <tr key={item.id}>
                  <td>{item.name}</td>
                  <td>{item.category || '—'}</td>
                  <td className="stk-qty">{Number(item.quantity)} {item.unit}</td>
                  <td>{Number(item.reorder_level)}</td>
                  {isAdmin && <td>₱{Number(item.unit_cost).toLocaleString('en-PH', { minimumFractionDigits: 2 })}</td>}
                  <td><span className={`stk-badge stk-badge--${status(item).key}`}>{status(item).text}</span></td>
                  <td>
                    <div className="stk-actions">
                      {item.is_active && isAdmin && <button className="stk-action" onClick={() => openMove('in', item)}><Icon icon="mdi:tray-arrow-down" /> In</button>}
                      {item.is_active && <button className="stk-action" onClick={() => openMove('out', item)}><Icon icon="mdi:tray-arrow-up" /> Use</button>}
                      {item.is_active && <button className="stk-action" onClick={() => openMove('waste', item)}><Icon icon="mdi:delete-outline" /> Waste</button>}
                      {item.is_active && isAdmin && <button className="stk-action" title="Recount" onClick={() => openMove('adjust', item)}><Icon icon="mdi:clipboard-check-outline" /></button>}
                      {isAdmin && <button className="stk-action" title="Edit" onClick={() => openItem(item)}><Icon icon="mdi:pencil" /></button>}
                      {isAdmin && <button className="stk-action" title={item.is_active ? 'Deactivate' : 'Activate'} onClick={() => toggleActive(item)}><Icon icon={item.is_active ? 'mdi:eye-off' : 'mdi:eye'} /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="stk-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Item</th>
                <th>Type</th>
                <th>Change</th>
                <th>By</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 && <tr><td colSpan={6} className="stk-empty">No movements yet</td></tr>}
              {history.map(move => (
                <tr key={move.id}>
                  <td>{new Date(move.created_at).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                  <td>{move.inventory_items?.name}</td>
                  <td>{moves[move.movement_type].title}</td>
                  <td className={Number(move.quantity_change) > 0 ? 'stk-plus' : 'stk-minus'}>{Number(move.quantity_change) > 0 ? '+' : ''}{Number(move.quantity_change)} {move.inventory_items?.unit}</td>
                  <td>{move.profiles?.full_name || '—'}</td>
                  <td>{move.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal && (
        <div className="stk-overlay" onClick={e => e.target === e.currentTarget && setModal(null)}>
          <div className="stk-modal">
            <div className="stk-modal-header">
              <span className="stk-modal-title">{modal.type === 'item' ? (modal.item ? 'Edit Item' : 'New Item') : `${moves[modal.type].title}: ${modal.item.name}`}</span>
              <button className="stk-action" onClick={() => setModal(null)}><Icon icon="mdi:close" /></button>
            </div>
            {error && <div className="stk-error">{error}</div>}
            {modal.type === 'item' ? (
              <>
                <label className="stk-field">Item Name<input className="stk-input" type="text" placeholder="Tarpaulin roll 3ft" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></label>
                <label className="stk-field">Category (optional)<input className="stk-input" type="text" value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} /></label>
                <label className="stk-field">
                  Unit
                  <select className="stk-input" value={form.unit} disabled={!!modal.item} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}>
                    {units.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </label>
                <label className="stk-field">Reorder Level<input className="stk-input" type="number" min="0" value={form.reorder_level} onChange={e => setForm(f => ({ ...f, reorder_level: e.target.value }))} /></label>
                <label className="stk-field">Unit Cost (₱)<input className="stk-input" type="number" min="0" step="0.01" value={form.unit_cost} onChange={e => setForm(f => ({ ...f, unit_cost: e.target.value }))} /></label>
                <label className="stk-field">Notes (optional)<input className="stk-input" type="text" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} /></label>
              </>
            ) : (
              <>
                <span className="stk-hint">Current: {Number(modal.item.quantity)} {modal.item.unit}</span>
                <label className="stk-field">{moves[modal.type].label}<input className="stk-input" type="number" min="0" step={modal.item.unit === 'roll' ? 1 : 0.01} value={qty} onChange={e => setQty(e.target.value)} /></label>
                <label className="stk-field">Notes (optional)<input className="stk-input" type="text" value={note} onChange={e => setNote(e.target.value)} /></label>
              </>
            )}
            <button className="stk-btn stk-btn--primary" disabled={saving} onClick={modal.type === 'item' ? saveItem : saveMove}>{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </div>
      )}
    </div>
  )
}