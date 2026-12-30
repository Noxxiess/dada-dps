import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { format, parseISO } from 'date-fns'
import { fetchAll, sum, formatMoney } from '../reports/reportUtils.js'
import '../reports/reports.css'
import './expenses.css'

const CATEGORIES = ['Supplies', 'Utilities', 'Rent', 'Equipment', 'Salary', 'Maintenance', 'Transportation', 'Others']
const FREQUENCIES = { one_time: 'One time', weekly: 'Weekly', monthly: 'Monthly', quarterly: 'Quarterly', semestral: 'Semestral', yearly: 'Yearly' }
const NO_FILTERS = { search: '', from: '', to: '', frequency: 'all' }
const PAGE_SIZE = 25

function pageList(page, pages)
{
  const wanted = [...new Set([1, page - 1, page, page + 1, pages])].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b)
  return wanted.flatMap((n, i) => i > 0 && n - wanted[i - 1] > 1 ? [`gap-${n}`, n] : [n])
}

function newForm() { return { expense_date: format(new Date(), 'yyyy-MM-dd'), category: 'Supplies', frequency: 'one_time', description: '', amount: '' } }

export default function Expenses()
{
  const { profile } = useAuth()
  const [expenses, setExpenses] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState(NO_FILTERS)
  const [filters, setFilters] = useState(NO_FILTERS)
  const [page, setPage] = useState(1)
  const [form, setForm] = useState(newForm)
  const [editingId, setEditingId] = useState(null)

  useEffect(() => { fetchExpenses() }, [])

  async function fetchExpenses()
  {
    setLoading(true)
    try
    {
      const data = await fetchAll(() => supabase.from('expenses').select('*, profiles(full_name)').order('expense_date', { ascending: false }).order('created_at', { ascending: false }).order('id'))
      setExpenses(data.map(e => ({ ...e, amount: Number(e.amount) })))
    }
    catch (err)
    {
      setError(err.message)
    }
    setLoading(false)
  }

  function applySearch()
  {
    setFilters(draft)
    setPage(1)
  }

  function clearSearch()
  {
    setDraft(NO_FILTERS)
    setFilters(NO_FILTERS)
    setPage(1)
  }

  function openModal()
  {
    setError('')
    setEditingId(null)
    setForm(newForm())
    setShowModal(true)
  }

  function openEdit(expense)
  {
    const { id, expense_date, category, frequency, description, amount } = expense
    setError('')
    setEditingId(id)
    setForm({ expense_date, category, frequency, description, amount: String(amount) })
    setShowModal(true)
  }

  async function handleSave()
  {
    if (!form.expense_date || !form.description || !form.amount) return
    setSaving(true)
    const values = { ...form, amount: Number(form.amount) }
    const { error: saveError } = editingId ? await supabase.from('expenses').update(values).eq('id', editingId) : await supabase.from('expenses').insert({ ...values, recorded_by: profile.id })
    setSaving(false)
    if (saveError) return setError(saveError.message)
    setShowModal(false)
    fetchExpenses()
  }

  async function handleDelete(id)
  {
    if (!confirm('Delete this expense?')) return
    const { error: deleteError } = await supabase.from('expenses').delete().eq('id', id)
    if (deleteError) return setError(deleteError.message)
    fetchExpenses()
  }

  const term = filters.search.trim().toLowerCase()
  const shown = expenses.filter(e => (!term || [e.description, e.category, e.profiles?.full_name].some(v => v?.toLowerCase().includes(term))) && (!filters.from || e.expense_date >= filters.from) && (!filters.to || e.expense_date <= filters.to) && (filters.frequency === 'all' || e.frequency === filters.frequency))
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const current = Math.min(page, pages)
  const rows = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  return (
    <div className="exp">
      <div className="exp-header">
        <h1 className="exp-title">Expenses</h1>
        <button className="exp-btn--new" onClick={openModal}>+ Add Expense</button>
      </div>

      <div className="exp-toolbar">
        <div className="exp-field exp-search"><label className="exp-label">Search</label><input className="exp-input" type="search" placeholder="Description, category or staff" value={draft.search} onChange={e => setDraft(d => ({ ...d, search: e.target.value }))} onKeyDown={e => e.key === 'Enter' && applySearch()} /></div>
        <div className="exp-field"><label className="exp-label">Date from</label><input className="exp-input" type="date" value={draft.from} onChange={e => setDraft(d => ({ ...d, from: e.target.value }))} /></div>
        <div className="exp-field"><label className="exp-label">Date to</label><input className="exp-input" type="date" value={draft.to} onChange={e => setDraft(d => ({ ...d, to: e.target.value }))} /></div>
        <div className="exp-field"><label className="exp-label">Frequency</label><select className="exp-select" value={draft.frequency} onChange={e => setDraft(d => ({ ...d, frequency: e.target.value }))}><option value="all">All frequencies</option>{Object.entries(FREQUENCIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
        <div className="exp-toolbar-buttons"><button className="exp-btn--save" onClick={applySearch}>Search</button><button className="exp-btn--cancel" onClick={clearSearch}>Clear</button></div>
        <div className="exp-toolbar-total"><span className="exp-card-label">Total Expenses</span><span className="exp-card-value exp-card-value--red">{formatMoney(sum(shown))}</span></div>
      </div>

      {error && !showModal && <div className="rep-notice rep-notice--error">{error}</div>}

      <div className="exp-table-wrap">
        <table className="exp-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Category</th>
              <th>Description</th>
              <th>Frequency</th>
              <th>Amount</th>
              <th>Recorded By</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="exp-empty">Loading...</td></tr>}
            {!loading && shown.length === 0 && <tr><td colSpan={7} className="exp-empty">No expenses found</td></tr>}
            {!loading && rows.map(expense => (
              <tr key={expense.id}>
                <td>{format(parseISO(expense.expense_date), 'MMM d, yyyy')}</td>
                <td><span className="exp-category">{expense.category}</span></td>
                <td>{expense.description}</td>
                <td>{FREQUENCIES[expense.frequency]}</td>
                <td className="exp-amount">{formatMoney(expense.amount)}</td>
                <td>{expense.profiles?.full_name || '—'}</td>
                <td>
                  <div className="exp-actions"><button className="exp-btn--edit" onClick={() => openEdit(expense)}>Edit</button><button className="exp-btn--delete" onClick={() => handleDelete(expense.id)}>Delete</button></div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length > 0 && (
          <div className="rep-pager">
            <span className="rep-pager-info">Showing {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, shown.length)} of {shown.length} expenses</span>
            <button className="rep-page" onClick={() => setPage(current - 1)} disabled={current === 1} aria-label="Previous page">‹</button>
            {pageList(current, pages).map(n => typeof n === 'string' ? <span key={n}>…</span> : <button key={n} className={n === current ? 'rep-page rep-page--active' : 'rep-page'} onClick={() => setPage(n)}>{n}</button>)}
            <button className="rep-page" onClick={() => setPage(current + 1)} disabled={current === pages} aria-label="Next page">›</button>
          </div>
        )}
      </div>

      {showModal && (
        <div className="exp-overlay" onClick={e => e.target === e.currentTarget && setShowModal(false)}>
          <div className="exp-modal">
            <div className="exp-modal-header">
              <span className="exp-modal-title">{editingId ? 'Edit Expense' : 'Add Expense'}</span>
              <button className="exp-modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>
            {error && <div className="rep-notice rep-notice--error">{error}</div>}
            <div className="exp-form-grid">
              <div className="exp-field">
                <label className="exp-label">Date</label>
                <input className="exp-input" type="date" value={form.expense_date} onChange={e => setForm(f => ({ ...f, expense_date: e.target.value }))} />
              </div>
              <div className="exp-field">
                <label className="exp-label">Frequency</label>
                <select className="exp-select" value={form.frequency} onChange={e => setForm(f => ({ ...f, frequency: e.target.value }))}>{Object.entries(FREQUENCIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
              </div>
              <div className="exp-field">
                <label className="exp-label">Category</label>
                <select className="exp-select" value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>{CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}</select>
              </div>
              <div className="exp-field">
                <label className="exp-label">Amount (₱)</label>
                <input className="exp-input" type="number" min="0" placeholder="0.00" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} />
              </div>
              <div className="exp-field exp-field--wide">
                <label className="exp-label">Description</label>
                <input className="exp-input" type="text" placeholder="What was this expense for?" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
              </div>
            </div>
            <div className="exp-modal-footer">
              <button className="exp-btn--cancel" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="exp-btn--save" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : editingId ? 'Save Changes' : 'Save Expense'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}