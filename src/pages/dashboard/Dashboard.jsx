import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { format } from 'date-fns'
import './dashboard.css'

const ADMIN_ROLES = ['admin', 'superadmin']
const LIMIT = 5

export default function Dashboard()
{
  const [isAdmin, setIsAdmin] = useState(false)
  const [stats, setStats] = useState({ revenue: 0, collections: 0, expenses: 0, unpaid: 0 })
  const [pendings, setPendings] = useState([])
  const [recentSales, setRecentSales] = useState([])
  const [attendance, setAttendance] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showAllPendings, setShowAllPendings] = useState(false)
  const [salesCount, setSalesCount] = useState(0)
  const [pendingCount, setPendingCount] = useState(0)
  const today = format(new Date(), 'EEEE, MMMM d yyyy')
  const todayDate = format(new Date(), 'yyyy-MM-dd')

  useEffect(() => { fetchAll() }, [])

  async function fetchAll()
  {
    setLoading(true)
    setError('')
    try
    {
      const { data: { user } } = await supabase.auth.getUser()
      const { data: profile, error: profileError } = await supabase.from('profiles').select('role').eq('id', user.id).single()
      if (profileError) throw profileError
      const admin = ADMIN_ROLES.includes(String(profile.role).toLowerCase().replace(/[\s_-]/g, ''))
      setIsAdmin(admin)
      await Promise.all([fetchStats(), fetchPendings(), fetchRecentSales(), admin ? fetchAttendance() : null])
    }
    catch (err)
    {
      setError(err.message)
    }
    setLoading(false)
  }

  async function fetchStats()
  {
    const { data, error } = await supabase.rpc('dashboard_totals', { p_date: todayDate })
    if (error) throw error
    setStats(data)
  }

  async function fetchPendings()
  {
    const { data, count, error } = await supabase.from('sales').select('*', { count: 'exact' }).lte('due_date', todayDate).neq('status', 'completed').order('is_rush', { ascending: false }).order('due_date', { ascending: false })
    if (error) throw error
    setPendings(data)
    setPendingCount(count)
  }

  async function fetchRecentSales()
  {
    const { data, count, error } = await supabase.from('sales').select('*', { count: 'exact' }).order('created_at', { ascending: false }).limit(LIMIT)
    if (error) throw error
    setRecentSales(data)
    setSalesCount(count)
  }

  async function fetchAttendance()
  {
    const { data, error } = await supabase.from('attendance').select('*, profiles(full_name)').eq('date', todayDate)
    if (error) throw error
    setAttendance(data)
  }

  function formatMoney(val) { return `₱${Number(val).toLocaleString('en-PH', { minimumFractionDigits: 2 })}` }

  const cards = [
    { label: "Today's Revenue", value: stats.revenue, sub: 'Total sales today', icon: '💵', color: 'green' },
    { label: 'Collections', value: stats.collections, sub: 'Amount received today', icon: '💳', color: 'blue' },
    { label: 'Expenses', value: stats.expenses, sub: 'Total expenses today', icon: '📤', color: 'red' },
    { label: 'Unpaid', value: stats.unpaid, sub: 'Balance still to collect (all dates)', icon: '⏳', color: 'orange' }
  ]

  return (
    <div className="dash">
      <div className="dash-header">
        <h1 className="dash-title">Dashboard</h1>
        <span className="dash-date">{today}</span>
      </div>

      {error && <span className="dash-error">Couldn't load the dashboard: {error}</span>}

      <div className="dash-cards">
        {cards.map(card => (
          <div key={card.label} className="dash-card">
            <div className="dash-card-top">
              <span className="dash-card-label">{card.label}</span>
              <div className={`dash-card-icon dash-card-icon--${card.color}`}>{card.icon}</div>
            </div>
            <div className="dash-card-value">{formatMoney(card.value)}</div>
            <div className="dash-card-sub">{card.sub}</div>
          </div>
        ))}
      </div>

      <div className="dash-row">
        <div className="dash-panel">
          <span className="dash-panel-title">Today's Pendings ({pendingCount})</span>
          {loading && <span className="dash-loading">Loading...</span>}
          {!loading && !error && pendings.length === 0 && <span className="dash-empty">Nothing pending today</span>}
          {(showAllPendings ? pendings : pendings.slice(0, LIMIT)).map(sale => (
            <div key={sale.id} className="dash-sale-item">
              <div>
                <div className="dash-sale-customer">{sale.customer_name || 'Walk-in'}</div>
                <div className={`dash-sale-date ${sale.due_date < todayDate ? 'dash-sale-date--late' : ''}`}>{sale.is_rush ? 'Rush. ' : ''}{sale.due_date < todayDate ? `Overdue since ${format(new Date(`${sale.due_date}T00:00`), 'MMM d')}` : 'Due today'}, {sale.status.replaceAll('_', ' ')}</div>
              </div>
              <div className="dash-sale-right">
                <span className={`dash-status-badge dash-status-badge--${sale.payment_status}`}>{sale.payment_status}</span>
                <span className="dash-sale-amount">{formatMoney(sale.total_amount - sale.amount_paid)} balance</span>
              </div>
            </div>
          ))}
          {pendings.length > LIMIT && (
            <button type="button" className="dash-more" onClick={() => setShowAllPendings(!showAllPendings)}>{showAllPendings ? 'Show less' : `Want to see more? Click here (${pendings.length - LIMIT} more)`}</button>
          )}
        </div>

        <div className="dash-panel">
          <span className="dash-panel-title">Recent Sales</span>
          {loading && <span className="dash-loading">Loading...</span>}
          {!loading && !error && recentSales.length === 0 && <span className="dash-empty">No sales yet</span>}
          {recentSales.map(sale => (
            <div key={sale.id} className="dash-sale-item">
              <div>
                <div className="dash-sale-customer">{sale.customer_name || 'Walk-in'}</div>
                <div className="dash-sale-date">{format(new Date(sale.created_at), 'MMM d, h:mm a')}</div>
              </div>
              <div className="dash-sale-right">
                <span className={`dash-status-badge dash-status-badge--${sale.payment_status}`}>{sale.payment_status}</span>
                <span className="dash-sale-amount">{formatMoney(sale.total_amount)}</span>
              </div>
            </div>
          ))}
          {salesCount > LIMIT && <Link to="/sales" className="dash-more">Want to see more? Click here</Link>}
        </div>
      </div>

      {isAdmin && (
        <div className="dash-panel">
          <span className="dash-panel-title">Today's Attendance</span>
          {loading && <span className="dash-loading">Loading...</span>}
          {!loading && !error && attendance.length === 0 && <span className="dash-empty">No attendance logged yet</span>}
          {attendance.map(record => (
            <div key={record.id} className="dash-attendance-item">
              <div>
                <div className="dash-attendance-name">{record.profiles?.full_name}</div>
                <div className="dash-attendance-time">
                  {record.time_in ? `In: ${format(new Date(record.time_in), 'h:mm a')}` : 'Not yet in'}
                  {record.time_out ? ` · Out: ${format(new Date(record.time_out), 'h:mm a')}` : ''}
                </div>
              </div>
              <span className={`dash-status-badge dash-status-badge--${record.status === 'present' ? 'paid' : record.status === 'day_off' ? 'partial' : 'unpaid'}`}>{record.status.replace('_', ' ')}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}