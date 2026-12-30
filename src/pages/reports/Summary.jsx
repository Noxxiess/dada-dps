import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { format, parseISO } from 'date-fns'
import { fetchAll, fetchExpenseRows, weekOfMonth, sum, formatMoney } from './reportUtils.js'
import './Reports.css'
import './Summary.css'

const COLORS = ['#6c63ff', '#4facfe', '#ff5c8a', '#ffb400', '#2ecc8f', '#8a8fa8']

function day(date) { return format(date, 'yyyy-MM-dd') }

function dateRange(from, to)
{
  const year = new Date().getFullYear()
  const end = to || `${from && from.slice(0, 4) > year ? from.slice(0, 4) : year}-12-31`
  return { from: from || `${end.slice(0, 4)}-01-01`, to: end }
}

function shortMoney(value) { return `${value < 0 ? '-' : ''}₱${Math.abs(value).toLocaleString('en-PH', { notation: 'compact', maximumFractionDigits: 1 })}` }

function groupTotals(rows, getName)
{
  const totals = {}
  rows.forEach(r => { totals[getName(r)] = (totals[getName(r)] || 0) + r.amount })
  const sorted = Object.entries(totals).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1])
  if (sorted.length <= 6) return sorted
  return [...sorted.slice(0, 5), ['All other', sorted.slice(5).reduce((total, [, value]) => total + value, 0)]]
}

function Donut({ title, data, formatValue })
{
  const total = data.reduce((s, [, value]) => s + value, 0)
  let start = 0
  const stops = data.map(([, value], i) =>
  {
    const end = start + value / total * 100
    const stop = `${COLORS[i]} ${start}% ${end}%`
    start = end
    return stop
  })

  return (
    <div className="rep-card sum-chart">
      <h2 className="sum-chart-title">{title}</h2>
      {total === 0 && <div className="rep-empty">No data</div>}
      {total > 0 && <div className="sum-donut" style={{ background: `conic-gradient(${stops.join(', ')})` }} />}
      {total > 0 && (
        <ul className="sum-legend">
          {data.map(([name, value], i) => (
            <li key={name}>
              <span className="sum-dot" style={{ background: COLORS[i] }} />
              <span className="sum-name">{name}</span>
              <span>{formatValue(value)} ({(value / total * 100).toFixed(1)}%)</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function Summary()
{
  const [draft, setDraft] = useState({ from: '', to: '' })
  const [range, setRange] = useState(() => dateRange('', ''))
  const [data, setData] = useState({ sales: [], payments: [], expenses: [], items: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() =>
  {
    let active = true
    async function load()
    {
      setLoading(true)
      setError('')
      const { from, to } = range
      const firstYear = Number(from.slice(0, 4))
      const years = Array.from({ length: Number(to.slice(0, 4)) - firstYear + 1 }, (_, i) => firstYear + i)
      try
      {
        const [sales, payments, items, expenseYears] = await Promise.all([
          fetchAll(() => supabase.from('sales').select('id, sale_date, total_amount, customer_type').gte('sale_date', from).lte('sale_date', to).order('id')),
          fetchAll(() => supabase.from('sale_payments').select('id, paid_on, amount, payment_mode').gte('paid_on', from).lte('paid_on', to).order('id')),
          fetchAll(() => supabase.from('sale_items').select('id, product_name, quantity, unit_price, subtotal, products(category), sales!inner(sale_date)').gte('sales.sale_date', from).lte('sales.sale_date', to).order('id')),
          Promise.all(years.map(fetchExpenseRows))
        ])
        if (!active) return
        setData({
          sales: sales.map(s => ({ date: parseISO(s.sale_date), amount: Number(s.total_amount), type: s.customer_type })),
          payments: payments.map(p => ({ date: parseISO(p.paid_on), amount: Number(p.amount), mode: p.payment_mode })),
          items: items.map(i => ({ category: i.products?.category || i.product_name, amount: Number(i.subtotal ?? i.quantity * i.unit_price) })),
          expenses: expenseYears.flat().filter(e => e.paid && day(e.date) >= from && day(e.date) <= to)
        })
      }
      catch (err)
      {
        if (active) setError(err.message)
      }
      if (active) setLoading(false)
    }
    load()
    return () => { active = false }
  }, [range])

  const { sales, payments, expenses, items } = data
  const net = sum(sales) - sum(expenses)
  const cards = [['Sales', sum(sales), `${sales.length} sales`], ['Collections', sum(payments), `${payments.length} payments`], ['Expenses', sum(expenses), `${expenses.length} entries`], ['Net sales', net, 'Sales minus expenses']]

  const sameMonth = range.from.slice(0, 7) === range.to.slice(0, 7)
  const label = date => sameMonth ? `Week ${weekOfMonth(date)}` : format(date, 'MMM yyyy')
  const series = [['Sales', sales], ['Collections', payments], ['Expenses', expenses]]
  const periods = [...new Map([...sales, ...payments, ...expenses].sort((a, b) => a.date - b.date).map(r => [label(r.date), true])).keys()]
  const bars = periods.map(p => ({ name: p, values: series.map(([, rows]) => sum(rows.filter(r => label(r.date) === p))) }))
  const highest = Math.max(1, ...bars.flatMap(b => b.values))
  const countByType = groupTotals(sales.map(s => ({ ...s, amount: 1 })), s => s.type)

  return (
    <div className="rep sum">
      <h1 className="rep-title">Summary</h1>
      <div className="rep-filters sum-filters">
        <label className="sum-label">Date from<input className="rep-select" type="date" value={draft.from} onChange={e => setDraft(d => ({ ...d, from: e.target.value }))} /></label>
        <label className="sum-label">Date to<input className="rep-select" type="date" value={draft.to} onChange={e => setDraft(d => ({ ...d, to: e.target.value }))} /></label>
        <button className="sum-show" onClick={() => setRange(dateRange(draft.from, draft.to))} disabled={dateRange(draft.from, draft.to).from > dateRange(draft.from, draft.to).to}>Show</button>
        <button className="rep-export" onClick={() => window.print()} disabled={loading}>Print</button>
      </div>
      <p className="sum-range">{format(parseISO(range.from), 'MMM d, yyyy')} to {format(parseISO(range.to), 'MMM d, yyyy')}</p>

      {error && <div className="rep-notice rep-notice--error">Could not load the summary: {error}</div>}
      {loading && <div className="rep-panel rep-empty">Loading...</div>}

      {!loading && !error && (
        <>
          <div className="rep-cards">
            {cards.map(([name, value, note]) => <div key={name} className="rep-card"><span className="rep-card-label">{name}</span><span className="rep-card-value">{formatMoney(value)}</span><span className="rep-card-label">{note}</span></div>)}
          </div>

          <div className="rep-card sum-chart">
            <h2 className="sum-chart-title">Sales, collections and expenses</h2>
            <div className="sum-keys">
              {series.map(([name], i) => <span key={name}><span className="sum-dot" style={{ background: COLORS[i] }} />{name}</span>)}
            </div>
            {bars.length === 0 && <div className="rep-empty">No data</div>}
            <div className="sum-bars">
              {bars.map(b => (
                <div key={b.name} className="sum-group">
                  <div className="sum-columns">
                    {b.values.map((v, i) => <div key={i} className="sum-column" title={`${series[i][0]}: ${formatMoney(v)}`}><span className="sum-value">{v !== 0 && shortMoney(v)}</span><div className="sum-bar" style={{ height: `calc((100% - 22px) * ${Math.max(0, v) / highest})`, background: COLORS[i] }} /></div>)}
                  </div>
                  <span className="rep-card-label">{b.name}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="sum-grid">
            <Donut title="Type of customer" data={countByType} formatValue={v => `${v}`} />
            <Donut title="Payment methods" data={groupTotals(payments, p => p.mode)} formatValue={formatMoney} />
            <Donut title="Expense categories" data={groupTotals(expenses, e => e.category)} formatValue={formatMoney} />
            <Donut title="Sales by category" data={groupTotals(items, i => i.category)} formatValue={formatMoney} />
          </div>
        </>
      )}
    </div>
  )
}