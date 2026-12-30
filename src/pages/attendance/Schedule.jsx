import { useEffect, useRef, useState } from 'react'
import { format, parseISO, addDays, addMonths, startOfMonth, endOfMonth, eachDayOfInterval } from 'date-fns'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../components/ConfirmModal'
import MonthCalendar from '../../components/MonthCalendar'
import { formatTime } from '../payroll/payrollUtils'
import LeaveRequests, { LEAVE_TYPES } from './LeaveRequests'
import '../payroll/payroll.css'
import '../../components/ui.css'

const SHIFT_COLORS = ['#ffd23f', '#4facfe', '#a89cff', '#2dd4bf', '#ff9f43']
const STATUS_LABELS = { draft: 'Not submitted', submitted: 'Waiting for approval', approved: 'Approved', returned: 'Returned' }
const dayOf = date => format(date, 'yyyy-MM-dd')

export default function Schedule()
{
  const { profile } = useAuth()
  const isAdmin = ['admin', 'super_admin'].includes(profile?.role)
  const [month, setMonth] = useState(startOfMonth(new Date()))
  const [tab, setTab] = useState('calendar')
  const [person, setPerson] = useState(isAdmin ? 'all' : profile.id)
  const [shifts, setShifts] = useState([])
  const [staff, setStaff] = useState([])
  const [entries, setEntries] = useState({})
  const [months, setMonths] = useState({})
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ask, modal] = useConfirm()
  const request = useRef(0)
  const from = dayOf(month)
  const to = dayOf(endOfMonth(month))

  useEffect(() => { load() }, [from])

  async function load()
  {
    const id = ++request.current
    setLoading(true)
    let people = supabase.from('profiles').select('id, full_name').eq('is_active', true).order('full_name')
    let scheduled = supabase.from('schedules').select('staff_id, date, shift_id').gte('date', from).lte('date', to)
    let submitted = supabase.from('month_submissions').select('staff_id, status, note').eq('month', from)
    let leaves = supabase.from('leave_requests').select('*').order('start_date', { ascending: false })
    if (!isAdmin)
    {
      people = people.eq('id', profile.id)
      scheduled = scheduled.eq('staff_id', profile.id)
      submitted = submitted.eq('staff_id', profile.id)
      leaves = leaves.eq('staff_id', profile.id)
    }
    const responses = await Promise.all([supabase.from('shifts').select('*').eq('is_active', true).order('sort_order'), people, scheduled, submitted, leaves])
    if (id !== request.current) return
    setError(responses.find(r => r.error)?.error?.message || '')
    setShifts(responses[0].data || [])
    setStaff(responses[1].data || [])
    setEntries(Object.fromEntries((responses[2].data || []).map(r => [`${r.staff_id}|${r.date}`, r.shift_id])))
    setMonths(Object.fromEntries((responses[3].data || []).map(r => [r.staff_id, r])))
    setRequests(responses[4].data || [])
    setLoading(false)
  }

  function colorOf(shiftId)
  {
    return SHIFT_COLORS[Math.max(0, shifts.findIndex(s => s.id === shiftId)) % SHIFT_COLORS.length]
  }

  function leaveOn(staffId, day)
  {
    return requests.find(r => r.staff_id === staffId && (r.status === 'approved' || r.status === 'pending') && day >= r.start_date && day <= r.end_date)
  }

  async function setShift(staffId, day, shiftId)
  {
    const mapKey = `${staffId}|${day}`
    setEntries(current => ({ ...current, [mapKey]: shiftId || undefined }))
    let result
    if (isAdmin) result = shiftId ? await supabase.from('schedules').upsert({ staff_id: staffId, date: day, shift_id: shiftId }, { onConflict: 'staff_id,date' }) : await supabase.from('schedules').delete().eq('staff_id', staffId).eq('date', day)
    else result = await supabase.rpc('set_my_shift', { p_date: day, p_shift_id: shiftId || null })
    if (result.error)
    {
      await load()
      setError(result.error.message)
    }
  }

  async function run(calls)
  {
    setBusy(true)
    const results = await Promise.all(calls)
    setBusy(false)
    await load()
    setError(results.find(r => r.error)?.error?.message || '')
  }

  async function submit()
  {
    if (!await ask({ title: `Submit ${format(month, 'MMMM')}?`, message: 'You cannot change it after.', confirmText: 'Submit' })) return
    run([supabase.rpc('submit_month', { p_month: from })])
  }

  function review(staffId, status, note = null)
  {
    return supabase.from('month_submissions').upsert({ staff_id: staffId, month: from, status, note, updated_at: new Date().toISOString() }, { onConflict: 'staff_id,month' })
  }

  async function approve()
  {
    if (!await ask({ title: `Approve ${format(month, 'MMMM')}?`, message: names[person], confirmText: 'Approve' })) return
    run([review(person, 'approved')])
  }

  async function sendBack(title)
  {
    const answer = await ask({ title: `${title} ${format(month, 'MMMM')}?`, message: names[person], input: 'Reason (optional)', confirmText: title })
    if (answer) run([review(person, 'returned', answer.text.trim() || null)])
  }

  async function approveAll()
  {
    if (!await ask({ title: `Approve ${waiting.length} submitted schedules?`, message: waiting.map(s => s.full_name).join(', '), confirmText: 'Approve all' })) return
    run(waiting.map(s => review(s.id, 'approved')))
  }

  async function repeatLastWeek()
  {
    const who = person === 'all' ? 'everyone' : names[person]
    if (!await ask({ title: 'Repeat last week?', message: `The last week of ${format(addMonths(month, -1), 'MMMM')} is repeated across ${format(month, 'MMMM')} for ${who}. Shifts on the same days are replaced.`, confirmText: 'Copy' })) return
    let query = supabase.from('schedules').select('staff_id, date, shift_id').gte('date', dayOf(addDays(month, -7))).lte('date', dayOf(addDays(month, -1)))
    if (person !== 'all') query = query.eq('staff_id', person)
    const { data, error: loadError } = await query
    if (loadError) { setError(loadError.message); return }
    if (!data.length) { setError('That week has no schedule to copy'); return }
    const rows = eachDayOfInterval({ start: month, end: endOfMonth(month) }).flatMap(day => data.filter(r => parseISO(r.date).getDay() === day.getDay()).map(r => ({ staff_id: r.staff_id, date: dayOf(day), shift_id: r.shift_id })))
    run([supabase.from('schedules').upsert(rows, { onConflict: 'staff_id,date' })])
  }

  const names = Object.fromEntries(staff.map(s => [s.id, s.full_name]))
  const waiting = staff.filter(s => months[s.id]?.status === 'submitted')
  const pending = requests.filter(r => r.status === 'pending').length
  const status = months[person]?.status || 'draft'
  const open = status === 'draft' || status === 'returned'
  const editable = !loading && person !== 'all' && (isAdmin || open)

  function renderDay(day)
  {
    if (person === 'all') return staff.map(s =>
    {
      const leave = leaveOn(s.id, day)
      const shift = shifts.find(x => x.id === entries[`${s.id}|${day}`])
      if (leave?.status === 'approved') return <span key={s.id} className="cal-chip" style={{ '--shift': '#ff6b6b' }}>{s.full_name} · {LEAVE_TYPES[leave.type]}</span>
      return shift ? <span key={s.id} className="cal-chip" title={shift.name} style={{ '--shift': colorOf(shift.id) }}>{s.full_name}</span> : null
    })
    const shiftId = entries[`${person}|${day}`] || ''
    const shift = shifts.find(s => s.id === shiftId)
    const leave = leaveOn(person, day)
    return (
      <>
        {editable && <select className="cal-select" style={{ '--shift': shiftId ? colorOf(shiftId) : '#8d8da6' }} value={shiftId} onChange={e => setShift(person, day, e.target.value)}><option value="">Off</option>{shifts.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
        {!editable && shift && <span className="cal-chip" style={{ '--shift': colorOf(shiftId) }}>{shift.name}</span>}
        {leave && <span className="cal-chip" style={{ '--shift': leave.status === 'approved' ? '#ff6b6b' : '#ffb400' }}>{LEAVE_TYPES[leave.type]}{leave.status === 'pending' ? ' (pending)' : ''}</span>}
      </>
    )
  }

  return (
    <div className="pay">
      <div className="pay-header">
        <h1 className="pay-title">Schedule</h1>
        <div className="pay-seg">
          <button className={`pay-seg-btn ${tab === 'calendar' ? 'pay-seg-btn--active' : ''}`} onClick={() => setTab('calendar')}>Calendar</button>
          <button className={`pay-seg-btn ${tab === 'requests' ? 'pay-seg-btn--active' : ''}`} onClick={() => setTab('requests')}>Leave / sick{pending > 0 ? ` (${pending})` : ''}</button>
        </div>
      </div>

      {error && <div className="pay-error">{error}</div>}

      {tab === 'requests' && <LeaveRequests requests={requests} isAdmin={isAdmin} names={names} ask={ask} reload={load} />}

      {tab === 'calendar' && (
        <>
          <div className="pay-toolbar">
            <button className="pay-btn pay-btn--ghost" onClick={() => setMonth(m => addMonths(m, -1))}>‹</button>
            <span className="pay-meta">{format(month, 'MMMM yyyy')}</span>
            <button className="pay-btn pay-btn--ghost" onClick={() => setMonth(m => addMonths(m, 1))}>›</button>
            <button className="pay-btn pay-btn--ghost" onClick={() => setMonth(startOfMonth(new Date()))}>Today</button>
            {isAdmin && <select className="pay-input" value={person} onChange={e => setPerson(e.target.value)}><option value="all">All staff</option>{staff.map(s => <option key={s.id} value={s.id}>{s.full_name} — {STATUS_LABELS[months[s.id]?.status || 'draft']}</option>)}</select>}
            {person !== 'all' && <span className={`pay-badge pay-badge--${status}`}>{STATUS_LABELS[status]}</span>}
            <div className="pay-toolbar-end">
              {!isAdmin && open && <button className="pay-btn pay-btn--primary" disabled={busy || loading} onClick={submit}>Submit month</button>}
              {isAdmin && person !== 'all' && status !== 'approved' && <button className="pay-btn pay-btn--primary" disabled={busy} onClick={approve}>Approve</button>}
              {isAdmin && person !== 'all' && status === 'submitted' && <button className="pay-btn pay-btn--ghost" disabled={busy} onClick={() => sendBack('Return')}>Return</button>}
              {isAdmin && person !== 'all' && status === 'approved' && <button className="pay-btn pay-btn--ghost" disabled={busy} onClick={() => sendBack('Reopen')}>Reopen</button>}
              {isAdmin && waiting.length > 0 && <button className="pay-btn pay-btn--primary" disabled={busy} onClick={approveAll}>Approve all ({waiting.length})</button>}
              {isAdmin && <button className="pay-btn pay-btn--ghost" disabled={busy} onClick={repeatLastWeek}>Repeat last week</button>}
            </div>
          </div>

          <div className="sch-legend">
            {shifts.map(s => <span key={s.id} className="sch-legend-item"><span className="sch-dot" style={{ '--shift': colorOf(s.id) }} />{s.name} {formatTime(s.start_time)} – {formatTime(s.end_time)}</span>)}
          </div>

          {!isAdmin && status === 'returned' && months[person]?.note && <div className="pay-warn">Returned: {months[person].note}</div>}

          <MonthCalendar month={month} renderDay={renderDay} />
        </>
      )}
      {modal}
    </div>
  )
}