import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { format, parseISO } from 'date-fns'
import { useConfirm } from '../../components/ConfirmModal'
import { PUNCHES, clock, worked } from './attendanceUtils'

export default function TeamAttendance()
{
  const [error, setError] = useState('')
  const [ask, modal] = useConfirm()
  const [records, setRecords] = useState([])
  const [staffList, setStaffList] = useState([])
  const [loading, setLoading] = useState(true)
  const [filterDate, setFilterDate] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [showModal, setShowModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ staff_id: '', status: 'present', notes: '' })

  useEffect(() => { fetchRecords() }, [filterDate])
  useEffect(() => { fetchStaff() }, [])

  async function fetchRecords()
  {
    setLoading(true)
    const { data, error: loadError } = await supabase.from('attendance').select('*, profiles(full_name, daily_rate)').eq('date', filterDate).order('date', { ascending: true })
    if (loadError) setError(loadError.message)
    setRecords(data || [])
    setLoading(false)
  }

  async function fetchStaff()
  {
    const { data } = await supabase.from('profiles').select('id, full_name').eq('is_active', true)
    setStaffList(data || [])
  }

  async function change(recordId, values, title)
  {
    if (!await ask({ title: `${title}?` })) return
    const { error: changeError } = await supabase.from('attendance').update(values).eq('id', recordId)
    if (changeError) { setError(changeError.message); return }
    setError('')
    fetchRecords()
  }

  function handleTimeIn(recordId)
  {
    change(recordId, { time_in: new Date().toISOString() }, 'Time in')
  }

  function handleTimeOut(recordId)
  {
    change(recordId, { time_out: new Date().toISOString() }, 'Time out')
  }

  function handleMarkDayOff(recordId)
  {
    change(recordId, { status: 'day_off' }, 'Mark as day off')
  }

  async function handleSave()
  {
    if (!form.staff_id) return
    setSaving(true)
    const { error: saveError } = await supabase.from('attendance').upsert({
      staff_id: form.staff_id,
      date: filterDate,
      status: form.status,
      notes: form.notes || null
    }, { onConflict: 'staff_id,date' })
    setSaving(false)
    setError(saveError?.message || '')
    setShowModal(false)
    fetchRecords()
  }

  const stats = {
    present: records.filter(r => r.status === 'present').length,
    absent: records.filter(r => r.status === 'absent').length,
    day_off: records.filter(r => r.status === 'day_off').length,
    holiday: records.filter(r => r.status === 'holiday').length,
  }

  return (
    <div className="att">
      <div className="att-header">
        <h1 className="att-title">Attendance</h1>
        <div className="att-filters">
          <input className="att-date" type="date" value={filterDate} onChange={e => setFilterDate(e.target.value)} />
          <button className="att-btn--add" onClick={() => { setForm({ staff_id: '', status: 'present', notes: '' }); setShowModal(true) }}>+ Log Attendance</button>
        </div>
      </div>

      {error && <div className="pay-error">{error}</div>}

      <div className="att-cards">
        <div className="att-card"><span className="att-card-label">Present</span><span className="att-card-value att-card-value--green">{stats.present}</span></div>
        <div className="att-card"><span className="att-card-label">Absent</span><span className="att-card-value att-card-value--red">{stats.absent}</span></div>
        <div className="att-card"><span className="att-card-label">Day Off</span><span className="att-card-value att-card-value--yellow">{stats.day_off}</span></div>
        <div className="att-card"><span className="att-card-label">Holiday</span><span className="att-card-value att-card-value--blue">{stats.holiday}</span></div>
    </div>

      <div className="att-table-wrap att-scroll">
        <table className="att-table">
          <thead>
            <tr>
              <th>Staff</th>
              <th>Date</th>
              <th>Status</th>
              {PUNCHES.map(p => <th key={p.key}>{p.label}</th>)}
              <th>Hours</th>
              <th>Notes</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={12} className="att-empty">Loading...</td></tr>}
            {!loading && records.length === 0 && <tr><td colSpan={12} className="att-empty">No attendance records for this date</td></tr>}
            {records.map(record => (
              <tr key={record.id}>
                <td>{record.profiles?.full_name}</td>
                <td>{format(parseISO(record.date), 'MMM d, yyyy')}</td>
                <td><span className={`att-badge att-badge--${record.status}`}>{record.status.replace('_', ' ')}</span></td>
                {PUNCHES.map(p => <td key={p.key}>{clock(record[p.key])}</td>)}
                <td>{worked(record)}</td>
                <td>{record.notes || '—'}</td>
                <td>
                  <div className="att-actions">
                    {!record.time_in && <button className="att-btn att-btn--in" onClick={() => handleTimeIn(record.id)}>Time In</button>}
                    {record.time_in && !record.time_out && <button className="att-btn att-btn--out" onClick={() => handleTimeOut(record.id)}>Time Out</button>}
                    {record.status === 'present' && <button className="att-btn att-btn--off" onClick={() => handleMarkDayOff(record.id)}>Day Off</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="att-overlay" onClick={e => e.target === e.currentTarget && setShowModal(false)}>
          <div className="att-modal">
            <div className="att-modal-header">
              <span className="att-modal-title">Log Attendance</span>
              <button className="att-modal-close" onClick={() => setShowModal(false)}>✕</button>
            </div>
            <div className="att-field">
              <label className="att-label">Staff</label>
              <select className="att-select" value={form.staff_id} onChange={e => setForm(f => ({ ...f, staff_id: e.target.value }))}>
                <option value="">Select staff</option>
                {staffList.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
              </select>
            </div>
            <div className="att-field">
              <label className="att-label">Status</label>
              <select className="att-select" value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))}>
                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="day_off">Day Off</option>
                <option value="holiday">Holiday</option>
              </select>
            </div>
            <div className="att-field">
              <label className="att-label">Notes (optional)</label>
              <input className="att-select" type="text" placeholder="Optional notes..." value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
            <div className="att-modal-footer">
              <button className="att-btn--cancel" onClick={() => setShowModal(false)}>Cancel</button>
              <button className="att-btn--save" onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}
      {modal}
    </div>
  )
}