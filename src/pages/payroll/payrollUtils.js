import { format, parseISO, endOfMonth, subMonths } from 'date-fns'
import { num } from '../sales/SalesUtils'

const key = date => format(date, 'yyyy-MM-dd')

export function feeFor(netSales, tiers)
{
  let fee = 0
  tiers
    .filter(t => t.is_active)
    .sort((a, b) => num(a.min_sales) - num(b.min_sales))
    .forEach(t =>
    {
      if (num(netSales) >= num(t.min_sales)) fee = num(t.daily_fee)
    })
  return fee
}

export function periodOf(month, half)
{
  const first = parseISO(`${month}-01`)
  const last = endOfMonth(first)
  const year = first.getFullYear()
  const m = first.getMonth()
  const base = { monthStart: key(first), monthEnd: key(last), firstEnd: key(new Date(year, m, 15)) }
  if (half === 1) return { ...base, start: key(first), end: key(new Date(year, m, 15)), pay: key(new Date(year, m, 15)) }
  return { ...base, start: key(new Date(year, m, 16)), end: key(last), pay: key(new Date(year, m, Math.min(30, last.getDate()))) }
}

export function previousMonth(month)
{
  return format(subMonths(parseISO(`${month}-01`), 1), 'yyyy-MM')
}

export function formatTime(value)
{
  const [h, m] = String(value).split(':')
  const hour = Number(h)
  return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`
}