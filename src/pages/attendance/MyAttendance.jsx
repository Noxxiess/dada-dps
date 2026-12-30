import { useEffect, useRef, useState } from 'react'
import { format, parseISO, addMonths, startOfMonth, endOfMonth } from 'date-fns'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../components/ConfirmModal'
import MonthCalendar from '../../components/MonthCalendar'
import { PUNCHES, clock, breakCount, worked } from './attendanceUtils'

export default function MyAttendance()
{
  const { profile } = useAuth()
  const [month, setMonth] = useState(startOfMonth(new Date()))
  const [selected, setSelected] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [records, setRecords] = useState({})
  const [todayRecord, setTodayRecord] = useState(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [ask, modal] = useConfirm()
  const request = useRef(0)

  useEffect(() => { load() }, [month])

  async function load()
  {
    const id = ++request.current
    setBusy(true)
    const today = format(new Date(), 'yyyy-MM-dd')
    const [list, current] = await Promise.all([
      supabase.from('attendance').select('*').eq('staff_id', profile.id).gte('date', format(month, 'yyyy-MM-dd')).lte('date', format(endOfMonth(month), 'yyyy-MM-dd')),
      supabase.from('attendance').select('*').eq('staff_id', profile.id).eq('date', today).maybeSingle()
    ])
    if (id !== request.current) return
    setError(list.error?.message || current.error?.message || '')
    setRecords(Object.fromEntries((list.data || []).map(r => [r.date, r])))
    setTodayRecord(current.data)
    setBusy(false)
  }

  async function punch(action, title)
  {
    if (!await ask({ title: `${title}?`, message: `It is ${format(new Date(), 'h:mm a')}. You cannot edit this after.`, confirmText: title })) return
    setBusy(true)
    const { error: punchError } = await supabase.rpc('punch', { p_action: action })
    if (punchError) { setError(punchError.message); setBusy(false); return }
    setSelected(format(new Date(), 'yyyy-MM-dd'))
    load()
  }

  function move(step)
  {
    const next = addMonths(month, step)
    setMonth(next)
    setSelected(format(next, 'yyyy-MM-dd'))
  }

  function goToday()
  {
    setMonth(startOfMonth(new Date()))
    setSelected(format(new Date(), 'yyyy-MM-dd'))
  }

  const t = todayRecord
  const onBreak = Boolean((t?.break1_out && !t?.break1_in) || (t?.break2_out && !t?.break2_in))
  const working = Boolean(t?.time_in && !t?.time_out)
  const record = records[selected]

  return (
    <div className="pay">
      <div className="pay-header">
        <h1 className="pay-title">Attendance</h1>
        <div className="att-punch">
          {!t?.time_in && <button className="pay-btn pay-btn--primary" disabled={busy} onClick={() => punch('time_in', 'Time in')}>Time in</button>}
          {working && !onBreak && breakCount(t) < 2 && <button className="pay-btn pay-btn--ghost" disabled={busy} onClick={() => punch('break_start', `Start break ${breakCount(t) + 1}`)}>Start break {breakCount(t) + 1}</button>}
          {working && onBreak && <button className="pay-btn pay-btn--primary" disabled={busy} onClick={() => punch('break_end', `End break ${breakCount(t)}`)}>End break {breakCount(t)}</button>}
          {working && !onBreak && <button className="pay-btn pay-btn--primary" disabled={busy} onClick={() => punch('time_out', 'Time out')}>Time out</button>}
          {t?.time_out && <span className="pay-meta">Done for today</span>}
        </div>
      </div>

      <div className="pay-toolbar">
        <button className="pay-btn pay-btn--ghost" onClick={() => move(-1)}>‹</button>
        <span className="pay-meta">{format(month, 'MMMM yyyy')}</span>
        <button className="pay-btn pay-btn--ghost" onClick={() => move(1)}>›</button>
        <button className="pay-btn pay-btn--ghost" onClick={goToday}>Today</button>
      </div>

      {error && <div className="pay-error">{error}</div>}

      <div className="att-split">
        <MonthCalendar month={month} selected={selected} onSelect={setSelected} renderDay={key =>
        {
          const r = records[key]
          if (!r) return null
          if (!r.time_in) return <span className="cal-chip" style={{ '--shift': '#ffb400' }}>{r.status.replace('_', ' ')}</span>
          return (
            <>
              <span className="cal-chip" style={{ '--shift': '#00c878' }}>{clock(r.time_in)}</span>
              {r.time_out && <span className="cal-chip" style={{ '--shift': '#ff6b6b' }}>{clock(r.time_out)}</span>}
            </>
          )
        }} />

        <div className="att-detail">
          <strong>{format(parseISO(selected), 'EEEE, MMM d')}</strong>
          {!record && <span className="pay-note">No attendance for this day</span>}
          {record && (
            <>
              <div className="att-line"><span>Status</span><span>{record.status.replace('_', ' ')}</span></div>
              {PUNCHES.map(p => <div key={p.key} className="att-line"><span>{p.label}</span><span>{clock(record[p.key])}</span></div>)}
              <div className="att-line"><span>Breaks taken</span><span>{breakCount(record)}</span></div>
              <div className="att-line"><span>Hours worked</span><span>{worked(record)}</span></div>
              {record.notes && <span className="pay-note">{record.notes}</span>}
            </>
          )}
        </div>
      </div>
      {modal}
    </div>
  )
}