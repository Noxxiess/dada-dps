import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear, addDays, addWeeks, addMonths, addYears } from 'date-fns'

export const VAT_RATE = 0.03
export const CUSTOMER_TYPES = ['Walk-In', 'Jobber', 'MarketPlace', 'Messenger', 'Page']
export const PAYMENT_MODES = ['GCash', 'Cash']

export const STAGES = [
  { key: 'for_layout', label: 'For Layout', color: '#4facfe' },
  { key: 'waiting_approval', label: 'Waiting for Approval', color: '#a89cff' },
  { key: 'line_up', label: 'Line Up', color: '#2dd4bf' },
  { key: 'for_print', label: 'For Print', color: '#ff9f43' },
  { key: 'in_progress', label: 'In Progress', color: '#ffd23f' },
  { key: 'completed', label: 'Completed', color: '#00c878' }
]

export const PAY_STATES = [
  { key: 'unpaid', label: 'Unpaid', color: '#ff9f43' },
  { key: 'partial', label: 'Partial', color: '#ffd23f' },
  { key: 'paid', label: 'Paid', color: '#00c878' }
]

export const NOTE_TYPES = [
  { key: 'event', label: 'Event' },
  { key: 'holiday', label: 'Holiday' },
  { key: 'day_off', label: 'Day Off' },
  { key: 'bill', label: 'Bill' },
  { key: 'reminder', label: 'Reminder' }
]

export const STAGE_SCHEME = {
  steps: STAGES,
  doneKey: 'completed',
  doneLabel: 'All done',
  showRush: true,
  showUnpaid: true,
  stateOf: item => item.status,
  chipText: item => `${item.product_name || 'Item'} · ${item.customer_name || 'Walk-in'}`
}

export const PAY_SCHEME = {
  steps: PAY_STATES,
  doneKey: 'paid',
  doneLabel: 'All paid',
  showRush: false,
  showUnpaid: false,
  stateOf: item => item.payment_status,
  chipText: item => item.customer_name || 'Walk-in'
}

export const stageOf = key => STAGES.find(s => s.key === key) || STAGES[0]
export const stepOf = (scheme, item) => scheme.steps.find(s => s.key === scheme.stateOf(item)) || scheme.steps[0]
export const num = v => Number(v) || 0
export const round2 = v => Math.round((v + Number.EPSILON) * 100) / 100
export const dateKey = date => format(date, 'yyyy-MM-dd')
export const todayStr = () => dateKey(new Date())
export const formatMoney = val => `₱${Number(val).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`

export function getStatus(paid, total)
{
  if (paid <= 0) return 'unpaid'
  if (paid >= total) return 'paid'
  return 'partial'
}

export function groupBy(list, getKey)
{
  const groups = {}
  list.forEach(item =>
  {
    const key = getKey(item)
    if (!groups[key]) groups[key] = []
    groups[key].push(item)
  })
  return groups
}

export function summarize(list, scheme = STAGE_SCHEME)
{
  const counts = {}
  let rush = 0
  list.forEach(item =>
  {
    const state = scheme.stateOf(item)
    counts[state] = (counts[state] || 0) + 1
    if (scheme.showRush && item.is_rush && state !== scheme.doneKey) rush++
  })
  const open = list.filter(item => scheme.stateOf(item) !== scheme.doneKey).length
  const earliest = scheme.steps.find(s => s.key !== scheme.doneKey && counts[s.key])
  return { total: list.length, open, rush, counts, earliest, done: list.length > 0 && open === 0 }
}

export function getRange(view, date)
{
  if (view === 'day') return [date, date]
  if (view === 'week') return [startOfWeek(date), endOfWeek(date)]
  if (view === 'month') return [startOfWeek(startOfMonth(date)), endOfWeek(endOfMonth(date))]
  return [startOfYear(date), endOfYear(date)]
}

export function shiftDate(view, date, direction)
{
  const step = { day: addDays, week: addWeeks, month: addMonths, year: addYears }[view]
  return step(date, direction)
}

export function rangeLabel(view, date)
{
  if (view === 'day') return format(date, 'EEEE, MMMM d, yyyy')
  if (view === 'week') return `${format(startOfWeek(date), 'MMM d')} – ${format(endOfWeek(date), 'MMM d, yyyy')}`
  if (view === 'month') return format(date, 'MMMM yyyy')
  return format(date, 'yyyy')
}