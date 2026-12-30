import { useEffect, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { format, isSameMonth, parseISO, startOfDay } from 'date-fns'
import { supabase } from '../../lib/supabase'
import SaleModal from '../sales/SalesModal'
import { getHolidays } from '../sales/Holidays'
import { WeekView, MonthView, YearView } from '../sales/SalesCalendar'
import { STAGES, STAGE_SCHEME, stageOf, num, formatMoney, dateKey, todayStr, groupBy, getRange, shiftDate, rangeLabel } from '../sales/SalesUtils'
import '../sales/sales.css'
import './tracker.css'

const VIEWS = [{ key: 'day', label: 'Day' }, { key: 'week', label: 'Week' }, { key: 'month', label: 'Month' }, { key: 'year', label: 'Year' }]
const PAGE = 100
const ITEM_FIELDS = 'id, sale_id, product_name, quantity, status, stage_changed_at, pricing_type, width, height, dimension_unit'
const SALE_FIELDS = 'id, sale_no, customer_name, customer_type, due_date, sale_date, is_rush, payment_status, balance, notes, profiles(full_name)'

const COLUMNS = [
  { key: 'sale_no', label: 'ID', first: 'asc' },
  { key: 'customer', label: 'Customer', first: 'asc' },
  { key: 'item', label: 'Item', first: 'asc' },
  { key: 'qty', label: 'Qty', first: 'desc' },
  { key: 'due', label: 'Due', first: 'desc' },
  { key: 'staff', label: 'Staff', first: 'asc' },
  { key: 'notes', label: 'Notes' },
  { key: 'balance', label: 'Balance', first: 'desc' },
  { key: 'rush', label: 'Rush', first: 'desc' },
  { key: 'stage', label: 'Stage', first: 'asc' }
]

const SORTERS = {
  sale_no: i => i.sale_no || '',
  customer: i => (i.customer_name || 'Walk-in').toLowerCase(),
  item: i => (i.product_name || '').toLowerCase(),
  qty: i => num(i.quantity),
  due: i => dayOf(i) || '',
  rush: i => (i.is_rush ? 1 : 0),
  staff: i => (i.staff || '').toLowerCase(),
  balance: i => num(i.balance),
  stage: i => STAGES.findIndex(s => s.key === i.status)
}

function flatten(item, sale)
{
  return { ...item, sale_no: sale.sale_no, customer_name: sale.customer_name, customer_type: sale.customer_type, due_date: sale.due_date, sale_date: sale.sale_date, is_rush: sale.is_rush, payment_status: sale.payment_status, balance: sale.balance, notes: sale.notes, staff: sale.profiles?.full_name }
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

async function loadRange(from, to)
{
  const build = () => supabase.from('sales').select(`${SALE_FIELDS}, sale_items(${ITEM_FIELDS})`).or(`and(due_date.gte.${from},due_date.lte.${to}),and(due_date.is.null,sale_date.gte.${from},sale_date.lte.${to})`).order('created_at', { ascending: false }).order('id')
  const { data, error } = await fetchAll(build)
  if (error) return { error }
  return { data: data.flatMap(sale => (sale.sale_items || []).map(item => flatten(item, sale))) }
}

async function loadRecent()
{
  const { data, error } = await supabase.from('sales').select(`${SALE_FIELDS}, sale_items(${ITEM_FIELDS})`).order('created_at', { ascending: false }).order('id').limit(300)
  if (error) return { error }
  return { data: data.flatMap(sale => (sale.sale_items || []).map(item => flatten(item, sale))) }
}

async function loadCarried()
{
  const today = todayStr()
  const build = () => supabase.from('sale_items').select(`${ITEM_FIELDS}, sales!inner(${SALE_FIELDS})`).or(`status.neq.completed,stage_changed_at.gte.${startOfDay(new Date()).toISOString()}`).or(`due_date.lt.${today},and(due_date.is.null,sale_date.lt.${today})`, { referencedTable: 'sales' }).order('id')
  const { data, error } = await fetchAll(build)
  if (error) return { error }
  return { data: data.map(({ sales: sale, ...item }) => flatten(item, sale)) }
}

async function loadDay(day)
{
  const key = dateKey(day)
  const results = await Promise.all([loadRange(key, key), key === todayStr() ? loadCarried() : { data: [] }])
  const failed = results.find(r => r.error)
  if (failed) return failed
  return { data: [...new Map(results.flatMap(r => r.data).map(i => [i.id, i])).values()] }
}

function dayOf(item) { return item.due_date || item.sale_date }

function isLate(item) { return item.status !== 'completed' && dayOf(item) < todayStr() }

function isCarried(item)
{
  if (!dayOf(item) || dayOf(item) >= todayStr()) return false
  return item.status !== 'completed' || dateKey(new Date(item.stage_changed_at)) === todayStr()
}

function balanceOf(item)
{
  if (num(item.balance) <= 0) return <span className="sales-amount">Paid</span>
  const className = item.payment_status === 'partial' ? 'sales-legend-unpaid' : 'sales-balance'
  return <span className={className}>{formatMoney(item.balance)}</span>
}

function owes(item) { return num(item.balance) > 0 }

function sizeOf(item) { return item.pricing_type === 'area' ? `${num(item.width)} × ${num(item.height)} ${item.dimension_unit}` : '' }

function dueLabel(item)
{
  const day = dayOf(item)
  if (!day) return { text: 'No due date', className: '' }
  if (isLate(item)) return { text: `Overdue · ${format(parseISO(day), 'MMM d')}`, className: 'trk-due--late' }
  if (day === todayStr() && item.status !== 'completed') return { text: 'Today', className: 'trk-due--today' }
  return { text: format(parseISO(day), 'MMM d, yyyy'), className: '' }
}

function sorter(sort)
{
  const get = SORTERS[sort.key]
  const dir = sort.dir === 'asc' ? 1 : -1
  return (a, b) =>
  {
    const x = get(a)
    const y = get(b)
    if (x < y) return -dir
    if (x > y) return dir
    return (a.sale_no || '').localeCompare(b.sale_no || '')
  }
}

export default function Tracker()
{
  const [view, setView] = useState('day')
  const [anchor, setAnchor] = useState(new Date())
  const [items, setItems] = useState([])
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState('all')
  const [onlyRush, setOnlyRush] = useState(false)
  const [onlyLate, setOnlyLate] = useState(false)
  const [onlyUnpaid, setOnlyUnpaid] = useState(false)
  const [sort, setSort] = useState({ key: 'due', dir: 'desc' })
  const [limit, setLimit] = useState(PAGE)
  const [editing, setEditing] = useState(null)
  const request = useRef(0)
  const isSearching = search.trim() !== ''
  const isSheet = isSearching || view === 'day'
  const dayKey = dateKey(anchor)
  const [start, end] = getRange(view, anchor).map(dateKey)

  useEffect(() => { loadData() }, [view, start, end, isSearching])

  useEffect(() => { setLimit(PAGE) }, [stageFilter, search, onlyRush, onlyLate, onlyUnpaid, sort, view, dayKey])

  async function loadData()
  {
    const id = ++request.current
    setLoading(true)
    setPageError('')
    const load = isSearching ? loadRecent() : view === 'day' ? loadDay(anchor) : loadRange(start, end)
    const [result, holidays] = await Promise.all([load, isSearching || view === 'year' ? { data: [] } : getHolidays(start, end)])
    if (id !== request.current) return
    setPageError(result.error?.message || holidays.error || '')
    setItems(result.data || [])
    setEvents(holidays.data || [])
    setLoading(false)
  }

  async function openSale(item)
  {
    const { data, error } = await supabase.from('sales').select('*, profiles(full_name), sale_items(*)').eq('id', item.sale_id).single()
    if (error) setPageError(error.message)
    else setEditing(data)
  }

  async function moveItem(item, status)
  {
    if (status === item.status) return
    if (status === 'completed' && owes(item))
    {
      setPageError(`${item.sale_no} still has a balance of ${formatMoney(item.balance)}. Settle it before completing.`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    setPageError('')
    setItems(list => list.map(i => i.id === item.id ? { ...i, status, stage_changed_at: new Date().toISOString() } : i))
    const { error: moveError } = await supabase.rpc('update_item_stage', { p_item_id: item.id, p_status: status })
    if (moveError)
    {
      setPageError(moveError.message)
      loadData()
    }
  }

  async function toggleRush(item)
  {
    const next = !item.is_rush
    setItems(list => list.map(i => i.sale_id === item.sale_id ? { ...i, is_rush: next } : i))
    const { error: rushError } = await supabase.rpc('set_sale_rush', { p_sale_id: item.sale_id, p_is_rush: next })
    if (rushError)
    {
      setPageError(rushError.message)
      loadData()
    }
  }

  function openView(nextView, date)
  {
    setAnchor(date)
    setView(nextView)
  }

  function sortBy(col)
  {
    if (!SORTERS[col.key]) return
    setSort(s => s.key === col.key ? { key: col.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: col.key, dir: col.first || 'asc' })
  }

  const q = search.trim().toLowerCase()
  const base = items.filter(i =>
  {
    if (q && ![i.sale_no, i.customer_name || 'Walk-in', i.product_name].some(v => (v || '').toLowerCase().includes(q))) return false
    if (onlyRush && !i.is_rush) return false
    if (onlyLate && !isLate(i)) return false
    if (onlyUnpaid && i.payment_status === 'paid') return false
    return true
  })
  const inStage = i => stageFilter === 'all' || (stageFilter === 'open' ? i.status !== 'completed' : i.status === stageFilter)
  const byDay = groupBy(base, dayOf)
  const eventsByDay = groupBy(events, e => e.event_date)
  const inView = i => isSearching || (view === 'day' ? dayOf(i) === dayKey || (dayKey === todayStr() && isCarried(i)) : view !== 'month' || (dayOf(i) && isSameMonth(parseISO(dayOf(i)), anchor)))
  const scope = base.filter(inView)
  const sorted = scope.filter(i => stageFilter === 'all' || i.status === stageFilter).sort(sorter(sort))
  const shown = sorted.slice(0, limit)
  const open = scope.filter(i => i.status !== 'completed')
  const doneUnpaid = scope.filter(i => i.status === 'completed' && i.payment_status !== 'paid').length
  const counts = { all: scope.length }
  STAGES.forEach(s => { counts[s.key] = scope.filter(i => i.status === s.key).length })

  return (
    <div className="sales tracker">
      <div className="sales-header">
        <h1 className="sales-title">Tracker</h1>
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

      <div className="trk-stats">
        <span className="trk-stat"><strong>{open.length}</strong>open</span>
        <span className="trk-stat trk-stat--warn"><strong>{open.filter(i => i.is_rush).length}</strong>rush</span>
        <span className="trk-stat trk-stat--warn"><strong>{open.filter(isLate).length}</strong>overdue</span>
        <span className="trk-stat trk-stat--money"><strong>{doneUnpaid}</strong>done, not fully paid</span>
      </div>

      <div className="trk-filters">
        <button className={`trk-chip ${onlyRush ? 'trk-chip--on' : ''}`} onClick={() => setOnlyRush(v => !v)}><Icon icon="mdi:flag" /> Rush</button>
        <button className={`trk-chip ${onlyLate ? 'trk-chip--on' : ''}`} onClick={() => setOnlyLate(v => !v)}><Icon icon="mdi:alert-circle-outline" /> Overdue</button>
        <button className={`trk-chip ${onlyUnpaid ? 'trk-chip--on' : ''}`} onClick={() => setOnlyUnpaid(v => !v)}><Icon icon="mdi:cash-clock" /> Not fully paid</button>
      </div>

      {isSheet && (
        <div className="trk-filters">
          <button className={`trk-chip ${stageFilter === 'all' ? 'trk-chip--on' : ''}`} onClick={() => setStageFilter('all')}>All <strong>{counts.all}</strong></button>
          {STAGES.map(s => (
            <button key={s.key} className={`trk-chip ${stageFilter === s.key ? 'trk-chip--on' : ''}`} onClick={() => setStageFilter(s.key)}>
              <span className="sales-legend-dot" style={{ '--stage': s.color }} />
              {s.label} <strong>{counts[s.key]}</strong>
            </button>
          ))}
        </div>
      )}

      {pageError && <div className="sales-page-error">{pageError}</div>}

      <div className={`sales-view ${loading ? 'sales-view--loading' : ''}`}>
        {!isSearching && view === 'day' && eventsByDay[dayKey] && (
          <div className="cal-notes-row">
            {eventsByDay[dayKey].map(n => <div key={n.id} className={`cal-note cal-note--${n.event_type}`}><span>{n.title}</span></div>)}
          </div>
        )}

        {isSheet && (
          <div className="trk-sheet-wrap">
            <table className="trk-sheet">
              <thead>
                <tr>
                  {COLUMNS.map(col => (
                    <th key={col.key} className={SORTERS[col.key] ? 'trk-sortable' : ''} onClick={() => sortBy(col)}>
                      {col.label}
                      {sort.key === col.key && <Icon className="trk-sort-icon" icon={sort.dir === 'asc' ? 'mdi:arrow-up' : 'mdi:arrow-down'} />}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!loading && sorted.length === 0 && <tr><td colSpan={COLUMNS.length} className="trk-empty-row">{isSearching ? 'No sales found' : 'Nothing due this day'}</td></tr>}
                {shown.map(item =>
                {
                  const due = dueLabel(item)
                  return (
                    <tr key={item.id} className={item.status === 'completed' ? 'trk-row--done' : ''}>
                      <td>
                        <button className="sales-action-btn" onClick={() => openSale(item)}>{item.sale_no}</button>
                      </td>
                      <td>
                        <div>{item.customer_name || 'Walk-in'}</div>
                        <div className="sales-sub">{item.customer_type}</div>
                      </td>
                      <td>
                        <div>{item.product_name}</div>
                        {sizeOf(item) && <div className="sales-sub">{sizeOf(item)}</div>}
                      </td>
                      <td className="trk-num">{num(item.quantity)}</td>
                      <td className={due.className}>{due.text}</td>
                      <td>{item.staff || '—'}</td>
                      <td className="trk-notes" title={item.notes || ''}>{item.notes || '—'}</td>
                      <td>{balanceOf(item)}</td>
                      <td className="trk-flag-cell"><button className={`trk-flag ${item.is_rush ? 'trk-flag--on' : ''}`} title="Rush" onClick={() => toggleRush(item)}><Icon icon="mdi:flag" /></button></td>
                      <td className="trk-stage-cell" style={{ '--stage': stageOf(item.status).color }}>
                        <select className="trk-stage" value={item.status} onChange={e => moveItem(item, e.target.value)}>
                          {STAGES.map(s => <option key={s.key} value={s.key} disabled={s.key === 'completed' && item.status !== 'completed' && owes(item)}>{s.key === 'completed' && item.status !== 'completed' && owes(item) ? `${s.label} (has balance)` : s.label}</option>)}
                        </select>
                      </td>
                    </tr>
                  )
                })}
                {sorted.length > limit && <tr><td colSpan={COLUMNS.length} className="trk-more-cell"><button className="trk-more" onClick={() => setLimit(l => l + PAGE)}>Show more ({sorted.length - limit} left)</button></td></tr>}
              </tbody>
            </table>
          </div>
        )}

        {!isSearching && view === 'week' && <WeekView date={anchor} byDay={byDay} eventsByDay={eventsByDay} scheme={STAGE_SCHEME} onOpenDay={day => openView('day', day)} />}
        {!isSearching && view === 'month' && <MonthView date={anchor} byDay={byDay} eventsByDay={eventsByDay} scheme={STAGE_SCHEME} onOpenDay={day => openView('day', day)} onOpenWeek={day => openView('week', day)} />}
        {!isSearching && view === 'year' && <YearView date={anchor} byDay={byDay} scheme={STAGE_SCHEME} onOpenDay={day => openView('day', day)} onOpenMonth={month => openView('month', month)} />}
      </div>

      {editing && <SaleModal key={editing.id} sale={editing} initial={{}} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); loadData() }} />}
    </div>
  )
}