import { useEffect, useRef, useState } from 'react'
import { format, parseISO, differenceInCalendarDays } from 'date-fns'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../components/ConfirmModal'
import { formatMoney, num, round2 } from '../sales/SalesUtils'
import { feeFor, periodOf, previousMonth } from './payrollUtils'
import { PUNCHES, clock, worked } from '../attendance/attendanceUtils'
import '../../components/ui.css'

export default function PayslipsTab()
{
  const { profile } = useAuth()
  const [month, setMonth] = useState(format(new Date(), 'yyyy-MM'))
  const [half, setHalf] = useState(new Date().getDate() <= 15 ? 1 : 2)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [openId, setOpenId] = useState(null)
  const [daysOf, setDaysOf] = useState(null)
  const [edits, setEdits] = useState({})
  const [busy, setBusy] = useState(false)
  const [ask, modal] = useConfirm()
  const request = useRef(0)
  const period = periodOf(month, half)

  useEffect(() => { load() }, [month, half])

  async function load()
  {
    const id = ++request.current
    setLoading(true)
    setPageError('')
    setOpenId(null)
    setDaysOf(null)
    setEdits({})
    const p = periodOf(month, half)
    const prev = periodOf(previousMonth(month), 1)
    const responses = await Promise.all([
      supabase.from('service_fee_tiers').select('*').eq('is_active', true),
      supabase.from('allowances').select('*').eq('is_active', true).order('name'),
      supabase.from('profiles').select('id, full_name, role').order('full_name'),
      supabase.from('attendance').select('*').eq('status', 'present').not('time_in', 'is', null).gte('date', p.start).lte('date', p.end).order('date'),
      supabase.from('payslips').select('*').eq('period_start', p.start).eq('period_end', p.end),
      half === 2 ? supabase.from('payslips').select('staff_id, daily_fee, days_worked').eq('period_start', p.monthStart).eq('period_end', p.firstEnd) : Promise.resolve({ data: [] }),
      supabase.rpc('get_net_sales', { p_from: p.monthStart, p_to: p.monthEnd }),
      supabase.rpc('get_net_sales', { p_from: prev.monthStart, p_to: prev.monthEnd })
    ])
    if (id !== request.current) return
    const [tiers, allowances, profiles, attendance, slips, first, monthSales, prevSales] = responses
    const records = {}
    for (const row of attendance.data || []) records[row.staff_id] = [...(records[row.staff_id] || []), row]
    const present = Object.fromEntries(Object.entries(records).map(([staffId, list]) => [staffId, list.length]))
    const firstHalf = {}
    for (const row of first.data || []) firstHalf[row.staff_id] = row
    setPageError(responses.find(r => r.error)?.error?.message || '')
    setData({ tiers: tiers.data || [], allowances: allowances.data || [], profiles: profiles.data || [], present, records, slips: slips.data || [], firstHalf, monthSales: num(monthSales.data), prevSales: num(prevSales.data) })
    setLoading(false)
  }

  function edit(staffId, key, value)
  {
    setEdits(e => ({ ...e, [staffId]: { ...e[staffId], [key]: value } }))
  }

  if (!data) return <div className="pay-body">{pageError ? <div className="pay-error">{pageError}</div> : <div className="pay-empty">Loading...</div>}</div>

  const slips = data.slips
  const stored = slips.length > 0
  const profilesById = Object.fromEntries(data.profiles.map(p => [p.id, p]))
  const allowPerDay = data.allowances.reduce((sum, a) => sum + num(a.amount_per_day), 0)
  const sourceSales = half === 2 ? data.monthSales : data.prevSales
  const suggestedFee = feeFor(sourceSales, data.tiers)
  const fee = stored ? num(slips[0].daily_fee) : suggestedFee
  const daysInPeriod = differenceInCalendarDays(parseISO(period.end), parseISO(period.start)) + 1

  const rows = stored
    ? slips.map(s => ({ id: s.id, staffId: s.staff_id, name: profilesById[s.staff_id]?.full_name || 'Unknown', days: num(s.days_worked), service: num(s.service_fee), adjustment: num(s.adjustment), allowance: num(s.allowance_total), bonus: num(s.bonus), deductions: num(s.deductions), net: num(s.net_pay), status: s.status, fee: num(s.daily_fee), breakdown: s.allowance_breakdown || [] }))
    : data.profiles.filter(p => data.present[p.id]).map(p =>
    {
      const e = edits[p.id] || {}
      const baseDays = data.present[p.id]
      const days = e.days !== undefined ? num(e.days) : baseDays
      const bonus = num(e.bonus)
      const deductions = num(e.deductions)
      const service = round2(days * fee)
      const first = data.firstHalf[p.id]
      const adjustment = half === 2 && first ? round2((fee - num(first.daily_fee)) * num(first.days_worked)) : 0
      const allowance = round2(days * allowPerDay)
      return { id: p.id, staffId: p.id, name: p.full_name, edit: e, baseDays, days, service, adjustment, allowance, bonus, deductions, net: round2(service + adjustment + allowance + bonus - deductions), fee, breakdown: data.allowances.map(a => ({ name: a.name, amount: num(a.amount_per_day) })) }
    })

  const total = round2(rows.reduce((sum, r) => sum + r.net, 0))
  const unpaidIds = stored ? rows.filter(r => r.status === 'finalized').map(r => r.id) : []
  const monthLabel = format(parseISO(`${month}-01`), 'MMMM yyyy')
  const prevLabel = format(parseISO(`${previousMonth(month)}-01`), 'MMMM')
  const opened = rows.find(r => r.id === openId)

  async function finalize()
  {
    const payable = rows.filter(r => r.days > 0)
    if (payable.length === 0) { setPageError('No staff have worked days in this period'); return }
    if (fee <= 0) { setPageError('Add a fee per day in Rules first'); return }
    const bad = payable.find(r => r.days > daysInPeriod || r.net < 0)
    if (bad) { setPageError(`${bad.name}: check the days (0 to ${daysInPeriod}) and the take-home pay`); return }
    if (!await ask({ title: 'Finalize payslips?', message: `${payable.length} payslips for ${monthLabel}, ${half === 1 ? '1st to 15th' : '16th to end'}.`, confirmText: 'Finalize' })) return
    setBusy(true)
    setPageError('')
    const breakdown = data.allowances.map(a => ({ name: a.name, amount: num(a.amount_per_day) }))
    const payload = payable.map(r => ({ staff_id: r.staffId, period_start: period.start, period_end: period.end, pay_date: period.pay, month_net_sales: data.monthSales, days_worked: r.days, daily_fee: fee, service_fee: r.service, adjustment: r.adjustment, allowance_total: r.allowance, allowance_breakdown: breakdown, bonus: r.bonus, deductions: r.deductions, net_pay: r.net, created_by: profile.id }))
    const { error: insertError } = await supabase.from('payslips').insert(payload)
    setBusy(false)
    if (insertError) { setPageError(insertError.message); return }
    load()
  }

  async function markPaid(ids)
  {
    if (!await ask({ title: 'Mark as paid?', message: `${ids.length} payslip${ids.length > 1 ? 's' : ''}. A paid period cannot be reopened.`, confirmText: 'Mark paid' })) return
    setBusy(true)
    const { error: paidError } = await supabase.from('payslips').update({ status: 'paid', paid_at: new Date().toISOString() }).in('id', ids)
    setBusy(false)
    if (paidError) { setPageError(paidError.message); return }
    load()
  }

  async function reopen()
  {
    if (slips.some(s => s.status === 'paid')) { setPageError('Some payslips are already paid, so this period cannot be reopened'); return }
    if (!await ask({ title: 'Reopen period?', message: 'This deletes these payslips and recalculates the period.', confirmText: 'Reopen' })) return
    setBusy(true)
    const { error: deleteError } = await supabase.from('payslips').delete().eq('period_start', period.start).eq('period_end', period.end)
    setBusy(false)
    if (deleteError) { setPageError(deleteError.message); return }
    load()
  }

  return (
    <div className={`pay-body ${loading ? 'pay-body--loading' : ''}`}>
      <div className="pay-toolbar">
        <input className="pay-input" type="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} />
        <div className="pay-seg">
          <button className={`pay-seg-btn ${half === 1 ? 'pay-seg-btn--active' : ''}`} onClick={() => setHalf(1)}>1st – 15th</button>
          <button className={`pay-seg-btn ${half === 2 ? 'pay-seg-btn--active' : ''}`} onClick={() => setHalf(2)}>16th – end</button>
        </div>
        <span className="pay-meta">{format(parseISO(period.start), 'MMM d')} – {format(parseISO(period.end), 'MMM d, yyyy')} · paid {format(parseISO(period.pay), 'MMM d')}</span>
        <div className="pay-toolbar-end">
          {!stored && <button className="pay-btn pay-btn--primary" disabled={busy || rows.length === 0} onClick={finalize}>Finalize payslips</button>}
          {stored && unpaidIds.length > 0 && <button className="pay-btn pay-btn--primary" disabled={busy} onClick={() => markPaid(unpaidIds)}>Mark all paid</button>}
          {stored && <button className="pay-btn pay-btn--ghost" disabled={busy} onClick={reopen}>Reopen</button>}
        </div>
      </div>

      <div className="pay-summary">Fee per day <strong>{formatMoney(fee)}</strong>, from {half === 2 ? monthLabel : prevLabel} net sales of {formatMoney(sourceSales)}</div>

      {pageError && <div className="pay-error">{pageError}</div>}

      <div className="pay-sheet-wrap">
        <table className="pay-sheet">
          <thead>
            <tr>
              <th>Staff</th>
              <th>Days worked</th>
              <th>Take-home pay</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={4} className="pay-empty">No one has timed in for this period</td></tr>}
            {rows.map(row => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td>{row.days}</td>
                <td className="pay-total">{formatMoney(row.net)}</td>
                <td>
                  <div className="pay-actions">
                    <button className="pay-action" onClick={() => setOpenId(row.id)}>{stored ? 'View' : 'View / add deduction'}</button>
                    <button className="pay-action" onClick={() => setDaysOf(row)}>View days</button>
                    {stored && row.status !== 'paid' && <button className="pay-action" disabled={busy} onClick={() => markPaid([row.id])}>Mark paid</button>}
                    {row.status === 'paid' && <span className="pay-badge pay-badge--paid">Paid</span>}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length > 0 && (
              <tr className="pay-total-row">
                <td colSpan={2}>Total</td>
                <td>{formatMoney(total)}</td>
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {opened && (
        <div className="ui-overlay" onClick={e => e.target === e.currentTarget && setOpenId(null)}>
          <div className="ui-modal" role="dialog" aria-modal="true">
            <h2 className="ui-modal-title">{opened.name}</h2>
            {!stored && <label className="ui-field">Days worked<input className="pay-input" type="number" min="0" max={daysInPeriod} step="0.5" value={opened.edit.days ?? opened.baseDays} onChange={e => edit(opened.staffId, 'days', e.target.value)} /></label>}
            {!stored && <label className="ui-field">Bonus<input className="pay-input" type="number" min="0" step="0.01" placeholder="0" value={opened.edit.bonus ?? ''} onChange={e => edit(opened.staffId, 'bonus', e.target.value)} /></label>}
            {!stored && <label className="ui-field">Deduction<input className="pay-input" type="number" min="0" step="0.01" placeholder="0" value={opened.edit.deductions ?? ''} onChange={e => edit(opened.staffId, 'deductions', e.target.value)} /></label>}
            <div className="pay-line"><span>Days: {opened.days} × {formatMoney(opened.fee)}</span><span>{formatMoney(opened.service)}</span></div>
            {opened.breakdown.map(a => <div key={a.name} className="pay-line"><span>{a.name} ({opened.days} × {formatMoney(a.amount)})</span><span>{formatMoney(round2(opened.days * a.amount))}</span></div>)}
            {opened.adjustment !== 0 && <div className="pay-line"><span>Fee correction for 1st – 15th</span><span>{formatMoney(opened.adjustment)}</span></div>}
            {opened.bonus > 0 && <div className="pay-line"><span>Bonus</span><span>{formatMoney(opened.bonus)}</span></div>}
            {opened.deductions > 0 && <div className="pay-line"><span>Deduction</span><span>-{formatMoney(opened.deductions)}</span></div>}
            <div className="pay-line pay-line--total"><span>Take-home pay</span><span>{formatMoney(opened.net)}</span></div>
            <div className="ui-modal-footer">
              <button className="pay-btn pay-btn--primary" onClick={() => setOpenId(null)}>Done</button>
            </div>
          </div>
        </div>
      )}
      {daysOf && (
        <div className="ui-overlay" onClick={e => e.target === e.currentTarget && setDaysOf(null)}>
          <div className="ui-modal pay-days" role="dialog" aria-modal="true">
            <h2 className="ui-modal-title">{daysOf.name}</h2>
            <div className="pay-sheet-wrap">
              <table className="pay-sheet">
                <thead>
                  <tr>
                    <th>Date</th>
                    {PUNCHES.map(c => <th key={c.key}>{c.label}</th>)}
                    <th>Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {!data.records[daysOf.staffId] && <tr><td colSpan={8} className="pay-empty">No days on record</td></tr>}
                  {(data.records[daysOf.staffId] || []).map(record => (
                    <tr key={record.id}>
                      <td>{format(parseISO(record.date), 'EEE, MMM d')}</td>
                      {PUNCHES.map(c => <td key={c.key}>{c.key === 'time_out' && !record.time_out && record.date < format(new Date(), 'yyyy-MM-dd') ? <span className="pay-missing">No time out</span> : clock(record[c.key])}</td>)}
                      <td>{worked(record)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ui-modal-footer">
              <button className="pay-btn pay-btn--primary" onClick={() => setDaysOf(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
      {modal}
    </div>
  )
}