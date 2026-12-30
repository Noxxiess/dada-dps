import { Fragment, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { format, parseISO } from 'date-fns'
import { MONTHS, WEEKS, YEARS, fetchAll, fetchExpenseRows, weekOfMonth, sum, formatMoney } from './reportUtils.js'
import './Reports.css'
import './Financial.css'

function tally(rows, getName)
{
  const totals = {}
  rows.forEach(r =>
  {
    const name = getName(r)
    totals[name] = totals[name] || { name, count: 0, amount: 0 }
    totals[name].count += r.quantity ?? 1
    totals[name].amount += r.amount
  })
  return Object.values(totals).sort((a, b) => b.amount - a.amount)
}

function axisTop(value)
{
  const raw = Math.max(value, 4) / 4
  const unit = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].find(n => n * unit >= raw) * unit * 4
}

function shortMoney(value) { return `${value < 0 ? '-' : ''}₱${Math.abs(value).toLocaleString('en-PH', { notation: 'compact', maximumFractionDigits: 1 })}` }

function Breakdown({ title, countLabel, rows })
{
  const total = sum(rows)

  return (
    <div className="rep-panel">
      <h2 className="rep-subtitle">{title}</h2>
      <table className="rep-table">
        <thead>
          <tr>
            <th>Name</th>
            <th className="rep-num">{countLabel}</th>
            <th className="rep-num">Amount</th>
            <th className="rep-num">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={4} className="rep-empty">No data</td></tr>}
          {rows.map(r => (
            <tr key={r.name}>
              <td>{r.name}</td>
              <td className="rep-num">{r.count.toLocaleString('en-PH')}</td>
              <td className="rep-num">{formatMoney(r.amount)}</td>
              <td className="rep-num">{total ? (r.amount / total * 100).toFixed(1) : '0.0'}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function FinancialReport()
{
  const [year, setYear] = useState(YEARS[0])
  const [sales, setSales] = useState([])
  const [expenses, setExpenses] = useState([])
  const [payments, setPayments] = useState([])
  const [items, setItems] = useState([])
  const [month, setMonth] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [target, setTarget] = useState(0)
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() =>
  {
    let active = true
    async function load()
    {
      setLoading(true)
      setError('')
      try
      {
        const [saleRows, expenseRows, targetResult, paymentRows, itemRows] = await Promise.all([
          fetchAll(() => supabase.from('sales').select('id, sale_date, total_amount, customer_type').gte('sale_date', `${year}-01-01`).lte('sale_date', `${year}-12-31`).order('sale_date').order('id')),
          fetchExpenseRows(year),
          supabase.from('sales_targets').select('target').eq('year', year).maybeSingle(),
          fetchAll(() => supabase.from('sale_payments').select('id, paid_on, amount, payment_mode').gte('paid_on', `${year}-01-01`).lte('paid_on', `${year}-12-31`).order('id')),
          fetchAll(() => supabase.from('sale_items').select('id, product_name, quantity, unit_price, subtotal, products(category), sales!inner(sale_date)').gte('sales.sale_date', `${year}-01-01`).lte('sales.sale_date', `${year}-12-31`).order('id'))
        ])
        if (targetResult.error) throw targetResult.error
        if (!active) return
        const saved = Number(targetResult.data?.target || 0)
        setSales(saleRows.map(s => ({ date: parseISO(s.sale_date), amount: Number(s.total_amount), type: s.customer_type })))
        setPayments(paymentRows.map(p => ({ date: parseISO(p.paid_on), amount: Number(p.amount), mode: p.payment_mode })))
        setItems(itemRows.map(i => ({ date: parseISO(i.sales.sale_date), quantity: Number(i.quantity), amount: Number(i.subtotal ?? i.quantity * i.unit_price), category: i.products?.category || i.product_name })))
        setExpenses(expenseRows.filter(e => e.paid))
        setTarget(saved)
        setDraft(saved ? String(saved) : '')
      }
      catch (err)
      {
        if (active) setError(err.message)
      }
      if (active) setLoading(false)
    }
    load()
    return () => { active = false }
  }, [year])

  async function saveTarget()
  {
    setSaving(true)
    setError('')
    const { error: saveError } = await supabase.from('sales_targets').upsert({ year, target: Number(draft) })
    if (saveError) setError(saveError.message)
    else setTarget(Number(draft))
    setSaving(false)
  }

  const totalSales = sum(sales)
  const totalExpenses = sum(expenses)
  const net = totalSales - totalExpenses
  const cards = [['Target net sales', target], ['Net sales so far', net], ['To go', Math.max(target - net, 0)]]

  const custom = dateFrom !== '' || dateTo !== ''
  const from = dateFrom || `${year}-01-01`
  const to = dateTo || `${year}-12-31`
  const wrongDates = from > to || !from.startsWith(`${year}-`) || !to.startsWith(`${year}-`)
  const inPeriod = r =>
  {
    if (!custom) return month === 'all' || r.date.getMonth() === Number(month)
    const day = format(r.date, 'yyyy-MM-dd')
    return day >= from && day <= to
  }
  const periodSales = sales.filter(inPeriod)
  const periodPayments = payments.filter(inPeriod)
  const periodExpenses = expenses.filter(inPeriod)
  const billing = sum(periodSales)
  const collections = sum(periodPayments)
  const costs = sum(periodExpenses)
  const income = collections - costs
  const bars = [['Net income', income, '#ff5c8a'], ['Billing', billing, '#6c63ff'], ['Collections', collections, '#ffb400'], ['Operating costs', costs, '#2ecc8f']]
  const top = axisTop(Math.max(...bars.map(b => b[1])))
  const groups = [['Billing', billing, [['Transactions', periodSales.length]]], ['Collections', collections, [['Transactions', periodPayments.length]]], ['Operating costs', costs, [['Expenses', periodExpenses.filter(e => !e.bill).length], ['Bills', periodExpenses.filter(e => e.bill).length]]]]

  return (
    <div className="rep">
      <h1 className="rep-title">Financial report</h1>
      <div className="rep-filters rep-filters--fields">
        <label className="rep-field">Year<select className="rep-select" value={year} onChange={e => { setYear(Number(e.target.value)); setDateFrom(''); setDateTo('') }}>{YEARS.map(y => <option key={y} value={y}>{y}</option>)}</select></label>
        <label className="rep-field">Month<select className="rep-select" value={custom ? 'custom' : month} onChange={e => { setMonth(e.target.value); setDateFrom(''); setDateTo('') }}>{custom && <option value="custom">Custom dates</option>}<option value="all">Whole year</option>{MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}</select></label>
        <label className="rep-field">Date from<input className="rep-select" type="date" min={`${year}-01-01`} max={`${year}-12-31`} value={dateFrom} onChange={e => setDateFrom(e.target.value)} /></label>
        <label className="rep-field">Date to<input className="rep-select" type="date" min={`${year}-01-01`} max={`${year}-12-31`} value={dateTo} onChange={e => setDateTo(e.target.value)} /></label>
      </div>

      {wrongDates && <div className="rep-notice">Choose dates within {year}, with the start date first. To see another year, change Year first.</div>}

      {error && <div className="rep-notice rep-notice--error">Something went wrong: {error}</div>}
      {loading && <div className="rep-panel rep-empty">Loading...</div>}

      {!loading && !error && (
        <>
          <div className="fin-overview">
            <div className="rep-card">
              <span className="rep-card-label">Net income</span>
              <span className="rep-card-value">{formatMoney(income)}</span>
              {groups.map(([name, amount, counts]) => (
                <div key={name} className="fin-group">
                  <h3 className="fin-group-title">{name}</h3>
                  <div className="fin-line"><span>Total amount</span><strong>{formatMoney(amount)}</strong></div>
                  {counts.map(([label, count]) => <div key={label} className="fin-line"><span>{label}</span><strong>{count}</strong></div>)}
                </div>
              ))}
            </div>
            <div className="rep-card">
              <h2 className="fin-chart-title">Financial comparison</h2>
              <div className="fin-chart">
                <div className="fin-axis">{[4, 3, 2, 1, 0].map(n => <span key={n}>{shortMoney(top / 4 * n)}</span>)}</div>
                {bars.map(([name, value, color]) => (
                  <div key={name} className="fin-column">
                    <div className="fin-plot"><span className="fin-value" style={{ bottom: `calc(${Math.max(0, value) / top * 100}% + 4px)` }}>{shortMoney(value)}</span><div className="fin-bar" title={formatMoney(value)} style={{ height: `${Math.max(0, value) / top * 100}%`, background: color }} /></div>
                    <span className="rep-card-label">{name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="fin-grid">
            <Breakdown title="Customer types" countLabel="Sales" rows={tally(periodSales, r => r.type)} />
            <Breakdown title="Payment methods" countLabel="Payments" rows={tally(periodPayments, r => r.mode)} />
          </div>
          <Breakdown title="Sales categories" countLabel="Pieces" rows={tally(items.filter(inPeriod), r => r.category)} />

          <h2 className="fin-section">Yearly target for {year}</h2>
          <div className="rep-filters">
            <input className="rep-select" type="number" min="0" placeholder="Target for this year" value={draft} onChange={e => setDraft(e.target.value)} />
            <button className="rep-export rep-export--inline" onClick={saveTarget} disabled={loading || saving || draft === ''}>{saving ? 'Saving...' : 'Save target'}</button>
          </div>
          <div className="rep-cards">
            {cards.map(([label, value]) => <div key={label} className="rep-card"><span className="rep-card-label">{label}</span><span className="rep-card-value">{formatMoney(value)}</span></div>)}
          </div>
          <div className="rep-panel">
            <h2 className="rep-subtitle">Weekly sales and expenses</h2>
            <table className="rep-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Type</th>
                  {WEEKS.map(w => <th key={w} className="rep-num">Week {w}</th>)}
                  <th className="rep-num">Total</th>
                </tr>
              </thead>
              <tbody>
                {MONTHS.map((name, m) => (
                  <Fragment key={name}>
                    {[['Sales', sales], ['Expenses', expenses]].map(([type, list], i) =>
                    {
                      const monthRows = list.filter(r => r.date.getMonth() === m)
                      return (
                        <tr key={type}>
                          {i === 0 && <td rowSpan={2}>{name}</td>}
                          <td>{type}</td>
                          {WEEKS.map(w =>
                          {
                            const total = sum(monthRows.filter(r => weekOfMonth(r.date) === w))
                            return <td key={w} className="rep-num">{total ? formatMoney(total) : ''}</td>
                          })}
                          <td className="rep-num rep-total">{formatMoney(sum(monthRows))}</td>
                        </tr>
                      )
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}