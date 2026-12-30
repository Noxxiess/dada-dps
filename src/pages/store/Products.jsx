import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import './Products.css'

const emptyForm = { name: '', category: '', pricing_type: 'area', dimension_unit: 'ft', base_price: '', min_quantity: 1 }

export default function Products()
{
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editProduct, setEditProduct] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState(emptyForm)  
  const [sample, setSample] = useState({ w: 2, h: 3 })   
  const sampleArea = (Number(sample.w) || 0) * (Number(sample.h) || 0)
  
  useEffect(() => { fetchProducts() }, [])

  async function fetchProducts()
  {
    setLoading(true)
    const { data } = await supabase.from('products').select('*').order('name', { ascending: true })
    setProducts(data || [])
    setLoading(false)
  }

  function openCreate()
  {
    setEditProduct(null)
    setForm(emptyForm)
    setError('')
    setShowModal(true)
  }

  function openEdit(product)
  {
    setEditProduct(product)
    setForm({ name: product.name, category: product.category || '', pricing_type: product.pricing_type, dimension_unit: product.dimension_unit || 'ft', base_price: product.base_price, min_quantity: product.min_quantity || 1 })    
    setError('')
    setShowModal(true)
  }

  async function handleSave()
  {
    if (!form.name.trim() || form.base_price === '') { setError('Product name and base price are required'); return }
    setSaving(true)
    setError('')

    const isArea = form.pricing_type === 'area'
    const payload = {
      name: form.name.trim(),
      category: form.category.trim() || null,
      pricing_type: form.pricing_type,
      dimension_unit: isArea ? form.dimension_unit : null,
      unit: isArea ? `sq${form.dimension_unit}` : 'pc',
      base_price: Number(form.base_price),
      min_quantity: Number(form.min_quantity) || 1
    }

    const { error: saveError } = editProduct
      ? await supabase.from('products').update(payload).eq('id', editProduct.id)
      : await supabase.from('products').insert(payload)

    if (saveError) { setError(saveError.message); setSaving(false); return }
    setSaving(false)
    setShowModal(false)
    fetchProducts()
  }

  async function toggleActive(product)
  {
    await supabase.from('products').update({ is_active: !product.is_active }).eq('id', product.id)
    fetchProducts()
  }

  function formatMoney(val) { return `₱${Number(val).toLocaleString('en-PH', { minimumFractionDigits: 2 })}` }

  function priceLabel(p) { return p.pricing_type === 'area' ? `${formatMoney(p.base_price)} / sq ${p.dimension_unit}` : `${formatMoney(p.base_price)} / piece` }

  const filtered = products.filter(p => p.name.toLowerCase().includes(search.toLowerCase()))
  const rate = Number(form.base_price) || 0
  const isAreaForm = form.pricing_type === 'area'

  return (
    <div className="inv">
      <div className="inv-header">
        <h1 className="inv-title">Products & Pricing</h1>
        <button className="inv-btn--new" onClick={openCreate}>+ New Product</button>
      </div>

      <input className="inv-search" type="text" placeholder="Search product..." value={search} onChange={e => setSearch(e.target.value)} />

      <div className="inv-table-wrap">
        <table className="inv-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Category</th>
              <th>Type</th>
              <th>Base Price</th>
              <th>Min. Qty</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="inv-empty">Loading...</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={7} className="inv-empty">No products found</td></tr>}
            {filtered.map(product => (
              <tr key={product.id}>
                <td>{product.name}</td>
                <td>{product.category || '—'}</td>
                <td><span className={`inv-badge inv-badge--${product.pricing_type}`}>{product.pricing_type === 'area' ? `Area (${product.dimension_unit})` : 'Per piece'}</span></td>
                <td className="inv-price">{priceLabel(product)}</td>
                <td>{product.min_quantity > 1 ? `${product.min_quantity} pcs` : '—'}</td>
                <td><span className={product.is_active ? 'inv-status--active' : 'inv-status--inactive'}>{product.is_active ? 'Active' : 'Inactive'}</span></td>
                <td>
                  <div className="inv-actions">
                    <button className="inv-btn--edit" onClick={() => openEdit(product)}>Edit</button>
                    <button className={product.is_active ? 'inv-btn--off' : 'inv-btn--on'} onClick={() => toggleActive(product)}>{product.is_active ? 'Deactivate' : 'Activate'}</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="inv-overlay" onClick={e => e.target === e.currentTarget && setShowModal(false)}>
          <div className="inv-modal">
            <div className="inv-modal-header">
              <span className="inv-modal-title">{editProduct ? 'Edit Product' : 'New Product'}</span>
              <button className="inv-modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>
            {error && <div className="inv-error">{error}</div>}
            <div className="inv-field">
              <label className="inv-label">Product Name</label>
              <input className="inv-input" type="text" placeholder="Tarpaulin" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="inv-field">
              <label className="inv-label">Category (optional)</label>
              <input className="inv-input" type="text" placeholder="Large format" value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} />
            </div>
            <div className="inv-form-row">
              <div className="inv-field">
                <label className="inv-label">Pricing Type</label>
                <select className="inv-select" value={form.pricing_type} onChange={e => setForm(f => ({ ...f, pricing_type: e.target.value }))}>
                  <option value="area">Area (width × height)</option>
                  <option value="piece">Per piece</option>
                </select>
              </div>
              {isAreaForm && (
                <div className="inv-field">
                  <label className="inv-label">Unit</label>
                  <select className="inv-select" value={form.dimension_unit} onChange={e => setForm(f => ({ ...f, dimension_unit: e.target.value }))}>
                    <option value="ft">Feet (ft)</option>
                    <option value="in">Inch (in)</option>
                    <option value="cm">Centimeter (cm)</option>
                  </select>
                </div>
              )}
            </div>
            <div className="inv-field">
              <label className="inv-label">{isAreaForm ? `Base Price per sq ${form.dimension_unit} (₱)` : 'Base Price per piece (₱)'}</label>
              <input className="inv-input" type="number" min="0" step="0.01" placeholder="0.00" value={form.base_price} onChange={e => setForm(f => ({ ...f, base_price: e.target.value }))} />
            </div>
            <div className="inv-field">
              <label className="inv-label">Minimum Qty (pieces)</label>
              <input className="inv-input" type="number" min="1" step="1" placeholder="1" value={form.min_quantity} onChange={e => setForm(f => ({ ...f, min_quantity: e.target.value }))} />
            </div>
            <div className="inv-example">
              {isAreaForm ? (
                <div className="inv-try">
                  <span>Try a size:</span>
                  <input className="inv-input inv-input--sm" type="number" min="0" step="0.01" value={sample.w} onChange={e => setSample(s => ({ ...s, w: e.target.value }))} />
                  <span>×</span>
                  <input className="inv-input inv-input--sm" type="number" min="0" step="0.01" value={sample.h} onChange={e => setSample(s => ({ ...s, h: e.target.value }))} />
                  <span>{form.dimension_unit} × {formatMoney(rate)} = <strong>{formatMoney(sampleArea * rate)}</strong></span>
                </div>
              ) : <>Example: 10 pcs × {formatMoney(rate)} = <strong>{formatMoney(10 * rate)}</strong></>}
            </div>
            <div className="inv-modal-footer">
              <button className="inv-btn--cancel" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="inv-btn--save" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : editProduct ? 'Save Changes' : 'Save Product'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}