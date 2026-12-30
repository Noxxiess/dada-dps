import { supabase } from '../../lib/supabase'
import { parseISO } from 'date-fns'

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const WEEKS = [1, 2, 3, 4, 5, 6]
const THIS_YEAR = new Date().getFullYear()
export const YEARS = Array.from({ length: 5 }, (_, i) => THIS_YEAR - i)

export async function fetchAll(buildQuery)
{
  const rows = []
  for (let from = 0; ; from += 1000)
  {
    const { data, error } = await buildQuery().range(from, from + 999)
    if (error) throw error
    rows.push(...data)
    if (data.length < 1000) return rows
  }
}

export function weekOfMonth(date)
{
  const firstDay = new Date(date.getFullYear(), date.getMonth(), 1).getDay()
  return Math.ceil((date.getDate() + firstDay) / 7)
}

export function sum(rows) { return rows.reduce((total, r) => total + r.amount, 0) }

export function formatMoney(val) { return `₱${Number(val).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` }

export async function fetchExpenseRows(year)
{
  const start = `${year}-01-01`
  const end = `${year}-12-31`
  const [expenses, payroll] = await Promise.all([
    fetchAll(() => supabase.from('expenses').select('id, expense_date, category, description, amount, due_date, paid_at').gte('expense_date', start).lte('expense_date', end).order('expense_date').order('id')),
    fetchAll(() => supabase.from('payroll').select('id, date, daily_rate, deductions, net_pay, is_paid, profiles(full_name)').gte('date', start).lte('date', end).order('date').order('id'))
  ])
  const fromExpenses = expenses.map(e => ({ id: e.id, date: parseISO(e.expense_date), category: e.category, description: e.description, amount: Number(e.amount), paid: !e.due_date || !!e.paid_at, source: 'expense', bill: !!e.due_date }))
  const fromPayroll = payroll.map(p => ({ id: p.id, date: parseISO(p.date), category: 'Salary', description: `Payroll: ${p.profiles?.full_name || 'Staff'}`, amount: Number(p.net_pay ?? p.daily_rate - p.deductions), paid: p.is_paid, source: 'payroll' }))
  return [...fromExpenses, ...fromPayroll].sort((a, b) => a.date - b.date)
}