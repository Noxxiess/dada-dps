import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { parseISO, isSameMonth } from 'date-fns'
import { supabase } from '../../lib/supabase'
import SaleModal from './SalesModal'
import SalesDay from './SalesDay'
import SalesDelete from './SalesDelete'
import SalesTotals from './SalesTotals'
import SalesNotes from './SalesNotes'
import { getHolidays } from './Holidays'
import { WeekView, MonthView, YearView } from './SalesCalendar'
import { PAY_SCHEME, formatMoney, dateKey, todayStr, groupBy, summarize, getRange, shiftDate, rangeLabel } from './SalesUtils'
import './sales.css'

const VIEWS = [{ key: 'day', label: 'Day' }, { key: 'week', label: 'Week' }, { key: 'month', label: 'Month' }, { key: 'year', label: 'Year' }]

function billNote(bill)
{
  const state = bill.paid_at ? 'Paid' : bill.due_date < todayStr() ? 'Overdue' : 'Due'
  return { id: `bill-${bill.id}`, title: `${state}: ${bill.description} ${formatMoney(bill.amount)}`, description: bill.category, event_date: bill.due_date, event_type: 'bill' }
}

async function fetchAll(build)
{
  const rows = []
  for (let from = 0; ; from += 1000)
  {
    const { data, error } = await build().range(from, from + 999)
    if (error) return { error }
    rows.push(...data)
    if (data.length < 1000) return { data: rows }
  }
}

export default function Sales()
{
  const [view, setView] = useState('day')
  const [anchor, setAnchor] = useState(new Date())
  const [sales, setSales] = useState([])
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [search, setSearch] = useState('')
  const [showSale, setShowSale] = useState(false)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const isSearching = search.trim() !== ''
  const [start, end] = getRange(view, anchor).map(dateKey)

  useEffect(() => { loadData() }, [view, start, end, isSearching])

  async function loadData()
  {
    setLoading(true)
    setPageError('')
    const columns = view === 'year' && !isSearching ? 'id, sale_date, due_date, status, is_rush, payment_status, total_amount, amount_paid' : '*, profiles(full_name), sale_items(*)'

    const buildSales = () =>
    {
      const query = supabase.from('sales').select(columns).order('created_at', { ascending: false }).order('id')
      if (isSearching) return query.limit(300)
      return query.or(`and(due_date.gte.${start},due_date.lte.${end}),and(due_date.is.null,sale_date.gte.${start},sale_date.lte.${end})`)
    }

    const skipNotes = view === 'year' || isSearching

    const [salesRes, billsRes, holidays] = await Promise.all([
      isSearching ? buildSales() : fetchAll(buildSales),
      skipNotes ? { data: [] } : supabase.from('expenses').select('*').gte('due_date', start).lte('due_date', end).order('due_date'),
      skipNotes ? { data: [] } : getHolidays(start, end)
    ])

    setPageError(salesRes.error?.message || billsRes.error?.message || holidays.error || '')
    setSales(salesRes.data || [])
    setEvents([...holidays.data, ...(billsRes.data || []).map(billNote)])
    setLoading(false)
  }

  function openView(nextView, date)
  {
    setAnchor(date)
    setView(nextView)
  }

  function newSaleDefaults()
  {
    const day = dateKey(anchor)
    return { sale_date: todayStr(), due_date: day >= todayStr() ? day : '' }
  }

  function closeModal()
  {
    setShowSale(false)
    setEditing(null)
  }

  const q = search.trim().toLowerCase()
  const searchResults = sales.filter(s => [s.sale_no, s.or_no, s.customer_name || 'Walk-in'].some(v => (v || '').toLowerCase().includes(q)))
  const byDay = groupBy(sales, s => s.due_date || s.sale_date)
  const eventsByDay = groupBy(events, e => e.event_date)
  const dayKey = dateKey(anchor)
  const inPeriod = date => view !== 'month' || isSameMonth(parseISO(date), anchor)
  const totalSales = isSearching ? searchResults : view === 'day' ? byDay[dayKey] || [] : sales.filter(s => inPeriod(s.due_date || s.sale_date))
  const showNotes = !isSearching && view !== 'year'
  const periodNotes = view === 'day' ? eventsByDay[dayKey] || [] : events.filter(e => inPeriod(e.event_date))

  return (
    <div className="sales">
      <div className="sales-header">
        <h1 className="sales-title">Sales</h1>
        <button className="sales-btn-new" onClick={() => setShowSale(true)}>+ New Sale</button>
      </div>

      <div className="sales-toolbar">
        <div className="sales-views">
          {VIEWS.map(v => <button key={v.key} className={`sales-view-btn ${view === v.key ? 'sales-view-btn--active' : ''}`} onClick={() => setView(v.key)}>{v.label}</button>)}
        </div>
        <div className="sales-nav">
          <button className="sales-nav-btn" onClick={() => setAnchor(a => shiftDate(view, a, -1))}><Icon icon="mdi:chevron-left" /></button>
          <span className="sales-range">{rangeLabel(view, anchor)}</span>
          <button className="sales-nav-btn" onClick={() => setAnchor(a => shiftDate(view, a, 1))}><Icon icon="mdi:chevron-right" /></button>
        </div>
        <input className="sales-search" type="text" placeholder="Search" value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <div className="sales-overview">
        {view === 'day' && <SalesTotals sales={totalSales} loading={loading} />}
        {showNotes && <SalesNotes info={summarize(totalSales, PAY_SCHEME)} scheme={PAY_SCHEME} notes={periodNotes} onOpenDay={day => openView('day', day)} />}
      </div>

      {pageError && <div className="sales-page-error">{pageError}</div>}

      <div className={`sales-view ${loading ? 'sales-view--loading' : ''}`}>
        {isSearching && <SalesDay sales={searchResults} loading={loading} onEdit={setEditing} onDelete={setDeleting} />}

        {!isSearching && view === 'day' && <SalesDay sales={byDay[dayKey] || []} loading={loading} onEdit={setEditing} onDelete={setDeleting} />}

        {!isSearching && view === 'week' && <WeekView date={anchor} byDay={byDay} eventsByDay={eventsByDay} scheme={PAY_SCHEME} onOpenDay={day => openView('day', day)} />}
        {!isSearching && view === 'month' && <MonthView date={anchor} byDay={byDay} eventsByDay={eventsByDay} scheme={PAY_SCHEME} onOpenDay={day => openView('day', day)} onOpenWeek={day => openView('week', day)} />}
        {!isSearching && view === 'year' && <YearView date={anchor} byDay={byDay} scheme={PAY_SCHEME} onOpenDay={day => openView('day', day)} onOpenMonth={month => openView('month', month)} />}
      </div>

      {(showSale || editing) && <SaleModal key={editing?.id || 'new'} sale={editing} initial={newSaleDefaults()} onClose={closeModal} onSaved={() => { closeModal(); loadData() }} />}
      {deleting && <SalesDelete sale={deleting} onClose={() => setDeleting(null)} onDeleted={() => { setDeleting(null); loadData() }} />}
    </div>
  )
}