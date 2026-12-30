import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { VAT_RATE, CUSTOMER_TYPES, PAYMENT_MODES, num, round2, formatMoney, getStatus, stageOf } from './SalesUtils'
import './sales.css'

const emptyItem = () => ({ product_id: '', product_name: '', pricing_type: 'piece', dimension_unit: null, width: '', height: '', rate: 0, quantity: 1, min_quantity: 1 })
const emptyForm = initial => ({ customer_name: '', customer_type: 'Walk-In', ref_mode: 'id', or_no: '', sale_date: initial.sale_date, due_date: initial.due_date, payment_mode: 'Cash', discount_id: '', amount_paid: 0, notes: '', is_rush: false, items: [emptyItem()] })

function saleForm(sale)
{
  const items = (sale.sale_items || []).map(i => ({ ...emptyItem(), ...i, product_id: i.product_id || 'custom', width: i.width ?? '', height: i.height ?? '' }))
  return { customer_name: sale.customer_name || '', customer_type: sale.customer_type, ref_mode: sale.or_no ? 'or' : 'id', or_no: sale.or_no || '', sale_date: sale.sale_date, due_date: sale.due_date || '', payment_mode: sale.payment_mode, discount_id: sale.discount_id || '', amount_paid: sale.amount_paid, notes: sale.notes || '', is_rush: sale.is_rush, items: items.length ? items : [emptyItem()] }
}

function unitPrice(item) { return round2(item.pricing_type === 'area' ? num(item.width) * num(item.height) * num(item.rate) : num(item.rate)) }

function lineTotal(item) { return round2(unitPrice(item) * num(item.quantity)) }

export default function SaleModal({ sale, initial, onClose, onSaved })
{
  const { profile } = useAuth()
  const isAdmin = ['admin', 'super_admin'].includes(profile?.role)
  const needsPassword = Boolean(sale) && !isAdmin
  const [products, setProducts] = useState([])
  const [discounts, setDiscounts] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [password, setPassword] = useState('')
  const [form, setForm] = useState(() => sale ? saleForm(sale) : emptyForm(initial))

  useEffect(() => { fetchProducts(); fetchDiscounts() }, [])

  async function fetchProducts()
  {
    const { data } = await supabase.from('products').select('*').eq('is_active', true).order('name', { ascending: true })
    setProducts(data || [])
  }

  async function fetchDiscounts()
  {
    const query = supabase.from('discounts').select('*').order('name', { ascending: true })
    const { data } = await (sale?.discount_id ? query.or(`is_active.eq.true,id.eq.${sale.discount_id}`) : query.eq('is_active', true))
    setDiscounts(data || [])
  }

  function updateItem(index, patch)
  {
    setForm(f => ({ ...f, items: f.items.map((item, i) => i === index ? { ...item, ...patch } : item) }))
  }

  function selectProduct(index, value)
  {
    if (value === 'custom') { updateItem(index, { ...emptyItem(), product_id: 'custom' }); return }
    const p = products.find(x => x.id === value)
    if (!p) { updateItem(index, emptyItem()); return }
    updateItem(index, { product_id: p.id, product_name: p.name, pricing_type: p.pricing_type, dimension_unit: p.dimension_unit, width: '', height: '', rate: p.base_price, quantity: p.min_quantity || 1, min_quantity: p.min_quantity || 1 })
  }

  function addItem() { setForm(f => ({ ...f, items: [...f.items, emptyItem()] })) }

  function removeItem(index) { setForm(f => ({ ...f, items: f.items.length > 1 ? f.items.filter((_, i) => i !== index) : f.items })) }

  const isOr = form.ref_mode === 'or'
  const subtotal = round2(form.items.reduce((sum, item) => sum + lineTotal(item), 0))
  const selectedDiscount = discounts.find(d => d.id === form.discount_id)
  const discountAmount = selectedDiscount ? round2(Math.min(subtotal, selectedDiscount.discount_type === 'percent' ? subtotal * num(selectedDiscount.value) / 100 : num(selectedDiscount.value))) : 0
  const vatAmount = isOr ? round2((subtotal - discountAmount) * VAT_RATE) : 0
  const totalAmount = round2(subtotal - discountAmount + vatAmount)
  const balance = round2(totalAmount - num(form.amount_paid))

  function validate()
  {
    if (needsPassword && !password) return 'Enter the admin password'
    if (isOr && !form.or_no.trim()) return 'Enter the OR No.'
    if (!form.due_date) return 'Due date is required (when the order should be done)'
    if (form.due_date < form.sale_date) return 'Due date cannot be before the sale date'
    for (const item of form.items)
    {
      if (!item.product_name.trim()) return 'Select a product (or enter a custom name) for every item'
      if (item.pricing_type === 'area' && (num(item.width) <= 0 || num(item.height) <= 0)) return `${item.product_name}: enter the width and height`
      if (num(item.quantity) < num(item.min_quantity)) return `${item.product_name}: minimum order is ${item.min_quantity} pcs`
      if (num(item.rate) <= 0) return `${item.product_name}: rate must be more than 0`
    }
    if (num(form.amount_paid) > totalAmount) return 'Paid amount is more than the total'
    return ''
  }

  function buildSale()
  {
    return {
      customer_name: form.customer_name.trim() || null,
      customer_type: form.customer_type,
      payment_mode: form.payment_mode,
      or_no: isOr ? form.or_no.trim() : null,
      sale_date: form.sale_date,
      due_date: form.due_date,
      subtotal: subtotal,
      discount_id: selectedDiscount ? selectedDiscount.id : null,
      discount_name: selectedDiscount ? selectedDiscount.name : null,
      discount_amount: discountAmount,
      vat_amount: vatAmount,
      total_amount: totalAmount,
      amount_paid: num(form.amount_paid),
      payment_status: getStatus(num(form.amount_paid), totalAmount),
      is_rush: form.is_rush,
      notes: form.notes.trim() || null
    }
  }

  function buildItems()
  {
    return form.items.map(item => ({
      id: item.id || null,
      product_id: item.product_id && item.product_id !== 'custom' ? item.product_id : null,
      product_name: item.product_name.trim(),
      pricing_type: item.pricing_type,
      width: item.pricing_type === 'area' ? num(item.width) : null,
      height: item.pricing_type === 'area' ? num(item.height) : null,
      dimension_unit: item.pricing_type === 'area' ? item.dimension_unit : null,
      rate: num(item.rate),
      quantity: num(item.quantity),
      unit_price: unitPrice(item)
    }))
  }

  function fail(problem)
  {
    setError(problem.code === '23505' ? 'That OR No. is already used by another sale' : problem.message)
    setSaving(false)
  }

  async function handleSave()
  {
    const problem = validate()
    if (problem) { setError(problem); return }
    setSaving(true)
    setError('')

    if (sale)
    {
      const { data, error: editError } = await supabase.rpc('edit_sale', { p_sale_id: sale.id, p_sale: buildSale(), p_items: buildItems(), p_password: password || null })
      if (editError || data) { fail(editError || { message: data }); return }
      onSaved()
      return
    }

    const { data: created, error: saleError } = await supabase.from('sales').insert({ ...buildSale(), staff_id: profile.id, status: 'line_up' }).select().single()
    if (saleError) { fail(saleError); return }
    const { error: itemsError } = await supabase.from('sale_items').insert(buildItems().map(({ id, ...item }) => ({ ...item, sale_id: created.id })))
    if (itemsError) { fail(itemsError); return }
    onSaved()
  }

  async function handleDelete()
  {
    if (needsPassword && !password) { setError('Enter the admin password'); return }
    if (!window.confirm(`Delete ${sale.sale_no}? This cannot be undone.`)) return
    setSaving(true)
    setError('')
    const { data, error: deleteError } = await supabase.rpc('delete_sale', { p_sale_id: sale.id, p_password: password || null })
    if (deleteError || data) { fail(deleteError || { message: data }); return }
    onSaved()
  }

  return (
    <div className="sales-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="sales-modal">
        <div className="sales-modal-header">
          <div className="sales-modal-heading">
            <span className="sales-modal-title">{sale ? sale.sale_no : 'New Sale'}</span>
            <span className="sales-modal-sub">{sale ? 'Check or change the order details' : 'Fill in the order details, then save'}</span>
          </div>
          <button className="sales-modal-close" onClick={onClose}><Icon icon="mdi:close" /></button>
        </div>

        <div className="sales-modal-body">
          {sale && (
            <div className="sales-card">
              <div className="sales-grid-2">
                {[
                  ['Customer', sale.customer_name || 'Walk-in'],
                  ['Staff', sale.profiles?.full_name || '—'],
                  ['Total', formatMoney(sale.total_amount)],
                  ['Stage', stageOf(sale.status).label],
                  ['Payment', sale.payment_status],
                  ['OR No.', sale.or_no || 'None']
                ].map(([label, value]) => (
                  <div key={label} className="sales-field">
                    <span className="sales-label">{label}</span>
                    <strong className="sales-total-val">{value}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="sales-card">
            <div className="sales-field">
              <label className="sales-label">Reference No.</label>
              <div className="sales-ref">
                {isAdmin && (
                  <div className="sales-ref-tabs">
                    <button className={`sales-ref-tab ${!isOr ? 'sales-ref-tab--active' : ''}`} onClick={() => setForm(f => ({ ...f, ref_mode: 'id', or_no: '' }))}>ID No.</button>
                    <button className={`sales-ref-tab ${isOr ? 'sales-ref-tab--active' : ''}`} onClick={() => setForm(f => ({ ...f, ref_mode: 'or' }))}>OR No.</button>
                  </div>
                )}
                {!isAdmin && <span className="sales-ref-static">{isOr ? 'OR No.' : 'ID No.'}</span>}
                {isOr ? <input className="sales-ref-input" type="text" placeholder="Type the OR No." value={form.or_no} disabled={!isAdmin} onChange={e => setForm(f => ({ ...f, or_no: e.target.value }))} /> : <span className="sales-ref-auto">{sale ? sale.sale_no : 'Auto-generated on save'}</span>}
                {isOr && <span className="sales-ref-chip">+{VAT_RATE * 100}% VAT</span>}
              </div>
            </div>

            <div className="sales-grid-2">
              <div className="sales-field">
                <label className="sales-label">Customer Name</label>
                <input className="sales-input" type="text" placeholder="Walk-in" value={form.customer_name} onChange={e => setForm(f => ({ ...f, customer_name: e.target.value }))} />
              </div>
              <div className="sales-field">
                <label className="sales-label">Customer Type</label>
                <select className="sales-select" value={form.customer_type} onChange={e => setForm(f => ({ ...f, customer_type: e.target.value }))}>
                  {CUSTOMER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>

            <div className="sales-grid-2">
              <div className="sales-field">
                <label className="sales-label">Date</label>
                <input className="sales-input" type="date" value={form.sale_date} onChange={e => setForm(f => ({ ...f, sale_date: e.target.value }))} />
              </div>
              <div className="sales-field">
                <label className="sales-label">Due Date <span className="sales-req">*</span> <span className="sales-label-note">when the order is done</span></label>
                <input className="sales-input" type="date" value={form.due_date} min={form.sale_date} onChange={e => setForm(f => ({ ...f, due_date: e.target.value }))} />
              </div>
            </div>

            <div className="sales-field">
              <label className="sales-label">Priority</label>
              <div className="sales-pay">
                <button className={`sales-pay-btn ${!form.is_rush ? 'sales-pay-btn--active' : ''}`} onClick={() => setForm(f => ({ ...f, is_rush: false }))}>Normal</button>
                <button className={`sales-pay-btn ${form.is_rush ? 'sales-pay-btn--active' : ''}`} onClick={() => setForm(f => ({ ...f, is_rush: true }))}>Rush</button>
              </div>
            </div>
          </div>

          <div className="sales-card">
            <span className="sales-card-title">Product List</span>

            {form.items.map((item, i) => (
              <div key={i} className="sales-item">
                <div className="sales-item-top">
                  <span className="sales-item-no">{i + 1}</span>
                  <select className="sales-select sales-select--grow" value={item.product_id} onChange={e => selectProduct(i, e.target.value)}>
                    <option value="">Select product</option>
                    {item.product_id && item.product_id !== 'custom' && !products.some(p => p.id === item.product_id) && <option value={item.product_id}>{item.product_name}</option>}
                    {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    <option value="custom">Custom item...</option>
                  </select>
                  <button className="sales-item-remove" onClick={() => removeItem(i)}><Icon icon="mdi:close" /></button>
                </div>

                {item.product_id === 'custom' && <input className="sales-input" type="text" placeholder="Item name" value={item.product_name} onChange={e => updateItem(i, { product_name: e.target.value })} />}

                {item.product_id && (
                  <div className={`sales-item-fields ${item.pricing_type === 'area' ? '' : 'sales-item-fields--2'}`}>
                    {item.pricing_type === 'area' && (
                      <div className="sales-field">
                        <label className="sales-label">Width ({item.dimension_unit})</label>
                        <input className="sales-input" type="number" min="0" step="0.01" placeholder="0" value={item.width} onChange={e => updateItem(i, { width: e.target.value })} />
                      </div>
                    )}
                    {item.pricing_type === 'area' && (
                      <div className="sales-field">
                        <label className="sales-label">Height ({item.dimension_unit})</label>
                        <input className="sales-input" type="number" min="0" step="0.01" placeholder="0" value={item.height} onChange={e => updateItem(i, { height: e.target.value })} />
                      </div>
                    )}
                    <div className="sales-field">
                      <label className="sales-label">Qty{item.min_quantity > 1 ? ` (min ${item.min_quantity})` : ''}</label>
                      <input className="sales-input" type="number" min={item.min_quantity} step="1" value={item.quantity} onChange={e => updateItem(i, { quantity: e.target.value })} />
                    </div>
                    <div className="sales-field">
                      <label className="sales-label">{item.pricing_type === 'area' ? `Rate / sq ${item.dimension_unit}` : 'Price each'} (₱)</label>
                      <input className="sales-input" type="number" min="0" step="0.01" value={item.rate} onChange={e => updateItem(i, { rate: e.target.value })} />
                    </div>
                  </div>
                )}

                {item.product_id && (
                  <div className="sales-item-calc">
                    <span className="sales-calc-text">{item.pricing_type === 'area' ? `${num(item.width)} × ${num(item.height)} ${item.dimension_unit} × ${formatMoney(num(item.rate))} = ${formatMoney(unitPrice(item))} each` : `${formatMoney(num(item.rate))} each`}</span>
                    <strong className="sales-calc-total">{`× ${num(item.quantity)} = ${formatMoney(lineTotal(item))}`}</strong>
                  </div>
                )}
              </div>
            ))}

            <button className="sales-btn-add-item" onClick={addItem}>+ Add Product</button>
          </div>

          <div className="sales-bottom">
            <div className="sales-card">
              <span className="sales-card-title">Payment</span>
              <div className="sales-field">
                <label className="sales-label">Discount</label>
                <select className="sales-select" value={form.discount_id} onChange={e => setForm(f => ({ ...f, discount_id: e.target.value }))}>
                  <option value="">No discount</option>
                  {discounts.map(d => <option key={d.id} value={d.id}>{d.name} ({d.discount_type === 'percent' ? `${d.value}%` : formatMoney(d.value)})</option>)}
                </select>
              </div>
              <div className="sales-field">
                <label className="sales-label">Mode of Payment</label>
                <div className="sales-pay">
                  {PAYMENT_MODES.map(m => <button key={m} className={`sales-pay-btn ${form.payment_mode === m ? 'sales-pay-btn--active' : ''}`} onClick={() => setForm(f => ({ ...f, payment_mode: m }))}>{m}</button>)}
                </div>
              </div>
              <div className="sales-field">
                <label className="sales-label">Notes</label>
                <input className="sales-input" type="text" placeholder="Optional notes..." value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
              </div>
            </div>

            <div className="sales-card">
              <span className="sales-card-title">Summary</span>
              <div className="sales-total-row">
                <span className="sales-total-key">Subtotal</span>
                <span className="sales-total-val">{formatMoney(subtotal)}</span>
              </div>
              <div className="sales-total-row">
                <span className="sales-total-key">Discount{selectedDiscount ? ` (${selectedDiscount.name})` : ''}</span>
                <span className="sales-total-val">{discountAmount > 0 ? `-${formatMoney(discountAmount)}` : formatMoney(0)}</span>
              </div>
              {isOr && (
                <div className="sales-total-row">
                  <span className="sales-total-key">VAT ({VAT_RATE * 100}%)</span>
                  <span className="sales-total-val">{formatMoney(vatAmount)}</span>
                </div>
              )}
              <div className="sales-total-row sales-total-row--main">
                <span className="sales-total-key">Total Amount</span>
                <span className="sales-total-val sales-total-val--green">{formatMoney(totalAmount)}</span>
              </div>
              <div className="sales-total-row">
                <span className="sales-total-key">Paid Amount</span>
                <input className="sales-input sales-input--paid" type="number" min="0" value={form.amount_paid} onChange={e => setForm(f => ({ ...f, amount_paid: e.target.value }))} />
              </div>
              <div className="sales-total-row">
                <span className="sales-total-key">Balance</span>
                <span className={`sales-total-val ${balance > 0 ? 'sales-total-val--red' : ''}`}>{formatMoney(balance)}</span>
              </div>
            </div>
          </div>

          {needsPassword && (
            <div className="sales-field">
              <label className="sales-label">Admin password (needed to save or delete)</label>
              <input className="sales-input" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
            </div>
          )}
        </div>

        <div className="sales-modal-footer">
          {sale && <button className="sales-item-remove" onClick={handleDelete} disabled={saving}>Delete</button>}
          <span className="sales-footer-error">{error}</span>
          <button className="sales-btn-cancel" onClick={onClose}>Cancel</button>
          <button className="sales-btn-save" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : sale ? 'Save Changes' : 'Save Sale'}</button>
        </div>
      </div>
    </div>
  )
}