import { useEffect, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { MONTHS, WEEKS, YEARS, fetchExpenseRows, weekOfMonth, sum, formatMoney } from './reportUtils.js'
import './Reports.css'
import './Summary.css'

const COLORS = ['#6c63ff', '#4facfe', '#ff5c8a', '#ffb400', '#2ecc8f', '#ff7a45', '#c77dff', '#8a8fa8']

function day(date) { return format(date, 'yyyy-MM-dd') }

function periodRange(year, month)
{
  if (month === 'all') return { from: `${year}-01-01`, to: `${year}-12-31` }
  return { from: day(new Date(year, Number(month), 1)), to: day(new Date(year, Number(month) + 1, 0)) }
}

function csvCell(value)
{
  const text = String(value)
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safe.replace(/"/g, '""')}"`
}

export default function ExpensesReport()
{
  const [year, setYear] = useState(YEARS[0])
  const [month, setMonth] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [allRows, setAllRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const period = periodRange(year, month)
  const custom = dateFrom !== '' || dateTo !== ''
  const from = dateFrom || period.from
  const to = dateTo || period.to
  const validRange = from >= '2000-01-01' && to >= from && to <= '2100-12-31'

  useEffect(() =>
  {
    if (!validRange) return
    let active = true
    async function load()
    {
      setLoading(true)
      setError('')
      const firstYear = Number(from.slice(0, 4))
      const years = Array.from({ length: Number(to.slice(0, 4)) - firstYear + 1 }, (_, i) => firstYear + i)
      try
      {
        const result = await Promise.all(years.map(fetchExpenseRows))
        if (active) setAllRows(result.flat())
      }
      catch (err)
      {
        if (active)
        {
          setAllRows([])
          setError(err.message)
        }
      }
      if (active) setLoading(false)
    }
    load()
    return () => { active = false }
  }, [from, to])

  function pickPeriod(nextYear, nextMonth)
  {
    setYear(nextYear)
    setMonth(nextMonth)
    setDateFrom('')
    setDateTo('')
  }

  const rows = validRange ? allRows.filter(r => day(r.date) >= from && day(r.date) <= to) : []
  const paid = rows.filter(r => r.paid)
  const unpaid = rows.filter(r => !r.paid)
  const total = sum(paid)
  const categories = [...new Set(paid.map(r => r.category))].map(name => ({ name, total: sum(paid.filter(r => r.category === name)) })).filter(c => c.total > 0).sort((a, b) => b.total - a.total)
  const months = [...new Set(paid.map(r => format(r.date, 'yyyy-MM')))].sort()
  const mayBeDoubled = paid.some(r => r.source === 'payroll') && paid.some(r => r.source === 'expense' && r.category === 'Salary')

  let start = 0
  const stops = categories.map((c, i) =>
  {
    const end = start + c.total / total * 100
    const stop = `${COLORS[i % COLORS.length]} ${start}% ${end}%`
    start = end
    return stop
  })

  function exportCsv()
  {
    const header = ['Date', 'Week', 'Category', 'Description', 'Amount', 'Status']
    const lines = rows.map(r => [day(r.date), weekOfMonth(r.date), r.category, r.description, r.amount.toFixed(2), r.paid ? 'Paid' : 'Unpaid'])
    const csv = [header, ...lines].map(line => line.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `expenses-${from}-to-${to}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="rep-body">
      <div className="rep-filters rep-filters--fields">
        <label className="rep-field">Month<select className="rep-select" value={custom ? 'custom' : month} onChange={e => pickPeriod(year, e.target.value)}>{custom && <option value="custom">Custom dates</option>}<option value="all">All months</option>{MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}</select></label>
        <label className="rep-field">Year<select className="rep-select" value={year} onChange={e => pickPeriod(Number(e.target.value), month)}>{YEARS.map(y => <option key={y} value={y}>{y}</option>)}</select></label>
        <label className="rep-field">Date from<input className="rep-select" type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} /></label>
        <label className="rep-field">Date to<input className="rep-select" type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} /></label>
        <button className="rep-export" onClick={exportCsv} disabled={loading || rows.length === 0}>Export CSV</button>
      </div>

      {!validRange && <div className="rep-notice">Choose a start date that is not after the end date.</div>}
      {error && <div className="rep-notice rep-notice--error">Could not load the report: {error}</div>}
      {mayBeDoubled && <div className="rep-notice">Salary appears in both Payroll and Expenses for this period. Check that the same pay was not entered twice.</div>}

      {loading && <div className="rep-panel rep-empty">Loading...</div>}

      {!loading && (
        <div className="rep-split">
          <div className="rep-card sum-chart">
            <h2 className="sum-chart-title">By category</h2>
            {categories.length === 0 && <div className="rep-empty">No paid expenses for these dates</div>}
            <div className="rep-split-chart">
              {categories.length > 0 && <div className="sum-donut" style={{ background: `conic-gradient(${stops.join(', ')})` }} />}
              {categories.length > 0 && (
                <ul className="sum-legend">
                  {categories.map((c, i) => (
                    <li key={c.name}>
                      <span className="sum-dot" style={{ background: COLORS[i % COLORS.length] }} />
                      <span className="sum-name">{c.name}</span>
                      <span>{formatMoney(c.total)} ({(c.total / total * 100).toFixed(1)}%)</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="rep-split-totals">
            <div className="rep-card"><span className="rep-card-label">Total paid expenses</span><span className="rep-card-value rep-card-value--red">{formatMoney(total)}</span></div>
            <div className="rep-card"><span className="rep-card-label">Unpaid bills and payroll</span><span className="rep-card-value rep-card-value--yellow">{formatMoney(sum(unpaid))}</span></div>
          </div>
        </div>
      )}

      {!loading && months.length > 0 && (
        <div className="rep-panel">
          <h2 className="rep-subtitle">Weekly expenses</h2>
          <table className="rep-table">
            <thead>
              <tr>
                <th>Month</th>
                {WEEKS.map(w => <th key={w} className="rep-num">Week {w}</th>)}
                <th className="rep-num">Total</th>
              </tr>
            </thead>
            <tbody>
              {months.map(key =>
              {
                const monthRows = paid.filter(r => format(r.date, 'yyyy-MM') === key)
                return (
                  <tr key={key}>
                    <td>{format(parseISO(`${key}-01`), 'MMMM yyyy')}</td>
                    {WEEKS.map(w =>
                    {
                      const weekTotal = sum(monthRows.filter(r => weekOfMonth(r.date) === w))
                      return <td key={w} className="rep-num">{weekTotal ? formatMoney(weekTotal) : ''}</td>
                    })}
                    <td className="rep-num rep-total">{formatMoney(sum(monthRows))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}