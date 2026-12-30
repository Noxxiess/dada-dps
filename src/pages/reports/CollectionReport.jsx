import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { format, parseISO } from 'date-fns'
import { fetchAll, sum, formatMoney } from './reportUtils.js'
import './Reports.css'

function dateRange(from, to)
{
  const year = new Date().getFullYear()
  const end = to || `${from && from.slice(0, 4) > year ? from.slice(0, 4) : year}-12-31`
  return { from: from || `${end.slice(0, 4)}-01-01`, to: end }
}

const PAGE_SIZE = 25

function pageRows(rows, page) { return rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) }

function pageList(page, pages)
{
  const wanted = [...new Set([1, page - 1, page, page + 1, pages])].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b)
  return wanted.flatMap((n, i) => i > 0 && n - wanted[i - 1] > 1 ? [`gap-${n}`, n] : [n])
}

function Pager({ total, page, onChange, noun })
{
  if (total === 0) return null
  const pages = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="rep-pager">
      <span className="rep-pager-info">Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total} {noun}</span>
      <button className="rep-page" onClick={() => onChange(page - 1)} disabled={page === 1} aria-label="Previous page">‹</button>
      {pageList(page, pages).map(n => typeof n === 'string' ? <span key={n}>…</span> : <button key={n} className={n === page ? 'rep-page rep-page--active' : 'rep-page'} onClick={() => onChange(n)}>{n}</button>)}
      <button className="rep-page" onClick={() => onChange(page + 1)} disabled={page === pages} aria-label="Next page">›</button>
    </div>
  )
}

export default function CollectionReport()
{
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [search, setSearch] = useState('')
  const [staff, setStaff] = useState('all')
  const [mode, setMode] = useState('all')
  const [staffList, setStaffList] = useState([])
  const [payments, setPayments] = useState([])
  const [unpaid, setUnpaid] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [view, setView] = useState('payments')
  const [paidPage, setPaidPage] = useState(1)
  const [unpaidPage, setUnpaidPage] = useState(1)

  useEffect(() =>
  {
    setPaidPage(1)
    setUnpaidPage(1)
  }, [from, to, search, staff, mode])

  useEffect(() =>
  {
    let active = true
    async function load()
    {
      setLoading(true)
      setError('')
      const range = dateRange(from, to)
      try
      {
        const [paymentRows, unpaidRows, staffRows] = await Promise.all([
          fetchAll(() => supabase.from('sale_payments').select('id, paid_on, amount, payment_mode, is_backfill, sales(sale_no, or_no, customer_name, staff_id, profiles(full_name))').gte('paid_on', range.from).lte('paid_on', range.to).order('paid_on').order('id')),
          fetchAll(() => supabase.from('sales').select('id, sale_no, or_no, sale_date, due_date, customer_name, balance, staff_id, profiles(full_name)').gt('balance', 0).order('sale_date').order('id')),
          fetchAll(() => supabase.from('profiles').select('id, full_name').order('full_name').order('id'))
        ])
        if (!active) return
        setStaffList(staffRows)
        setPayments(paymentRows.map(p => ({ ...p, amount: Number(p.amount) })))
        setUnpaid(unpaidRows.map(s => ({ ...s, amount: Number(s.balance) })))
      }
      catch (err)
      {
        if (active) setError(err.message)
      }
      if (active) setLoading(false)
    }
    load()
    return () => { active = false }
  }, [from, to])

  const term = search.trim().toLowerCase()
  const matches = sale => (staff === 'all' || sale?.staff_id === staff) && (!term || [sale?.sale_no, sale?.or_no, sale?.customer_name].some(v => v?.toLowerCase().includes(term)))
  const shown = payments.filter(p => matches(p.sales) && (mode === 'all' || p.payment_mode === mode))
  const shownUnpaid = unpaid.filter(matches)
  const modeOptions = [...new Set([...payments.map(p => p.payment_mode), ...(mode === 'all' ? [] : [mode])])].sort()
  const shownModes = [...new Set(shown.map(p => p.payment_mode))]
  const cards = [['Total collected', sum(shown)], ...shownModes.map(m => [m, sum(shown.filter(p => p.payment_mode === m))]), ['Unpaid balances (all dates)', sum(shownUnpaid)]]
  const staffName = sale => sale?.profiles?.full_name || 'No staff'

  function clearFilters()
  {
    setSearch('')
    setStaff('all')
    setMode('all')
    setFrom('')
    setTo('')
  }

  return (
    <div className="rep">
      <h1 className="rep-title">Collection report</h1>
      <div className="rep-filters rep-filters--fields">
        <label className="rep-field">Search<input className="rep-select" type="search" placeholder="Customer, sale no. or OR no." value={search} onChange={e => setSearch(e.target.value)} /></label>
        <label className="rep-field">Staff<select className="rep-select" value={staff} onChange={e => setStaff(e.target.value)}><option value="all">All staff</option>{staffList.map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></label>
        <label className="rep-field">Payment type<select className="rep-select" value={mode} onChange={e => setMode(e.target.value)}><option value="all">All types</option>{modeOptions.map(m => <option key={m} value={m}>{m}</option>)}</select></label>
        <label className="rep-field">Date from<input className="rep-select" type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
        <label className="rep-field">Date to<input className="rep-select" type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
        <button className="rep-export" onClick={clearFilters}>Clear filters</button>
      </div>

      {error && <div className="rep-notice rep-notice--error">Could not load the report: {error}</div>}
      {payments.some(p => p.is_backfill) && <div className="rep-notice">Entries marked * are older records. Their payment date is assumed to be the sale date.</div>}
      {loading && <div className="rep-panel rep-empty">Loading...</div>}

      {!loading && !error && (
        <>
          <div className="rep-cards">
            {cards.map(([label, value]) => <div key={label} className="rep-card"><span className="rep-card-label">{label}</span><span className="rep-card-value">{formatMoney(value)}</span></div>)}
          </div>

          <div className="rep-panel">
            <div className="rep-tabs rep-tabs--panel">
              <button className={view === 'payments' ? 'rep-tab rep-tab--active' : 'rep-tab'} onClick={() => setView('payments')}>Payments received ({shown.length})</button>
              <button className={view === 'unpaid' ? 'rep-tab rep-tab--active' : 'rep-tab'} onClick={() => setView('unpaid')}>Unpaid balances ({shownUnpaid.length})</button>
            </div>
            {view === 'payments' && (
              <>
                <table className="rep-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Sale no.</th>
                      <th>OR no.</th>
                      <th>Customer</th>
                      <th>Staff</th>
                      <th>Mode</th>
                      <th className="rep-num">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.length === 0 && <tr><td colSpan={7} className="rep-empty">No payments found</td></tr>}
                    {pageRows(shown, paidPage).map(p => (
                      <tr key={p.id}>
                        <td>{format(parseISO(p.paid_on), 'MMM d, yyyy')}{p.is_backfill ? ' *' : ''}</td>
                        <td>{p.sales?.sale_no}</td>
                        <td>{p.sales?.or_no || '—'}</td>
                        <td>{p.sales?.customer_name || 'Walk-In'}</td>
                        <td>{staffName(p.sales)}</td>
                        <td>{p.payment_mode}</td>
                        <td className="rep-num">{formatMoney(p.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Pager total={shown.length} page={paidPage} onChange={setPaidPage} noun="payments" />
              </>
            )}
            {view === 'unpaid' && (
              <>
                <table className="rep-table">
                  <thead>
                    <tr>
                      <th>Sale date</th>
                      <th>Due date</th>
                      <th>Sale no.</th>
                      <th>Customer</th>
                      <th>Staff</th>
                      <th className="rep-num">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownUnpaid.length === 0 && <tr><td colSpan={6} className="rep-empty">No unpaid balances</td></tr>}
                    {pageRows(shownUnpaid, unpaidPage).map(s => (
                      <tr key={s.id}>
                        <td>{format(parseISO(s.sale_date), 'MMM d, yyyy')}</td>
                        <td>{s.due_date ? format(parseISO(s.due_date), 'MMM d, yyyy') : '—'}</td>
                        <td>{s.sale_no}</td>
                        <td>{s.customer_name || 'Walk-In'}</td>
                        <td>{staffName(s)}</td>
                        <td className="rep-num">{formatMoney(s.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Pager total={shownUnpaid.length} page={unpaidPage} onChange={setUnpaidPage} noun="balances" />
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}