import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { supabase } from '../../lib/supabase'

const TIER_COLUMNS = [
  { key: 'min_sales', label: 'Month net sales from (₱)', type: 'number' },
  { key: 'daily_fee', label: 'Fee per day (₱)', type: 'number' }
]

const ALLOWANCE_COLUMNS = [
  { key: 'name', label: 'Allowance', type: 'text' },
  { key: 'amount_per_day', label: 'Per day worked (₱)', type: 'number' }
]

const SHIFT_COLUMNS = [
  { key: 'name', label: 'Shift', type: 'text' },
  { key: 'start_time', label: 'Starts', type: 'time' },
  { key: 'end_time', label: 'Ends', type: 'time' }
]

function shown(col, value)
{
  return col.type === 'time' ? String(value ?? '').slice(0, 5) : value ?? ''
}

function RuleTable({ title, note, table, columns, rows, reload })
{
  const [drafts, setDrafts] = useState({})
  const [adding, setAdding] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function valueOf(row, col)
  {
    const draft = drafts[row.id]
    return draft && draft[col.key] !== undefined ? draft[col.key] : shown(col, row[col.key])
  }

  function edit(id, key, value)
  {
    setDrafts(d => ({ ...d, [id]: { ...d[id], [key]: value } }))
  }

  function build(source)
  {
    const out = {}
    for (const col of columns)
    {
      const raw = source[col.key]
      if (String(raw ?? '').trim() === '') return { problem: `${col.label} is required` }
      if (col.type === 'number')
      {
        if (!(Number(raw) >= 0)) return { problem: `${col.label} must be zero or more` }
        out[col.key] = Number(raw)
      }
      else out[col.key] = String(raw).trim()
    }
    return { payload: out }
  }

  function failure(saveError)
  {
    setError(saveError.code === '23505' ? 'That already exists' : saveError.message)
  }

  async function save(row)
  {
    const merged = Object.fromEntries(columns.map(c => [c.key, valueOf(row, c)]))
    const { payload, problem } = build(merged)
    if (problem) { setError(problem); return }
    setBusy(true)
    setError('')
    const { error: saveError } = await supabase.from(table).update(payload).eq('id', row.id)
    setBusy(false)
    if (saveError) { failure(saveError); return }
    setDrafts(d =>
    {
      const next = { ...d }
      delete next[row.id]
      return next
    })
    reload()
  }

  async function create()
  {
    const { payload, problem } = build(adding)
    if (problem) { setError(problem); return }
    setBusy(true)
    setError('')
    const { error: saveError } = await supabase.from(table).insert(payload)
    setBusy(false)
    if (saveError) { failure(saveError); return }
    setAdding(null)
    reload()
  }

  async function toggle(row)
  {
    const { error: toggleError } = await supabase.from(table).update({ is_active: !row.is_active }).eq('id', row.id)
    if (toggleError) { failure(toggleError); return }
    reload()
  }

  return (
    <section className="pay-section">
      <div className="pay-section-head">
        <div>
          <h2 className="pay-section-title">{title}</h2>
          <span className="pay-note">{note}</span>
        </div>
        <button className="pay-btn pay-btn--ghost" onClick={() => { setAdding(Object.fromEntries(columns.map(c => [c.key, '']))); setError('') }}><Icon icon="mdi:plus" /> Add</button>
      </div>

      {error && <div className="pay-error">{error}</div>}

      <div className="pay-sheet-wrap">
        <table className="pay-sheet">
          <thead>
            <tr>
              {columns.map(c => <th key={c.key}>{c.label}</th>)}
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id} className={row.is_active ? '' : 'pay-row--off'}>
                {columns.map(col => (
                  <td key={col.key} className="pay-cell">
                    <input className="pay-cell-input" type={col.type} min={col.type === 'number' ? 0 : undefined} step={col.type === 'number' ? '0.01' : undefined} value={valueOf(row, col)} onChange={e => edit(row.id, col.key, e.target.value)} />
                  </td>
                ))}
                <td><span className={`pay-badge pay-badge--${row.is_active ? 'on' : 'off'}`}>{row.is_active ? 'Active' : 'Inactive'}</span></td>
                <td>
                  <div className="pay-actions">
                    <button className="pay-action" disabled={busy || !drafts[row.id]} onClick={() => save(row)}>Save</button>
                    <button className="pay-action" onClick={() => toggle(row)}>{row.is_active ? 'Deactivate' : 'Activate'}</button>
                  </div>
                </td>
              </tr>
            ))}
            {adding && (
              <tr>
                {columns.map(col => (
                  <td key={col.key} className="pay-cell">
                    <input className="pay-cell-input" type={col.type} min={col.type === 'number' ? 0 : undefined} step={col.type === 'number' ? '0.01' : undefined} value={adding[col.key]} onChange={e => setAdding(a => ({ ...a, [col.key]: e.target.value }))} />
                  </td>
                ))}
                <td><span className="pay-badge pay-badge--finalized">New</span></td>
                <td>
                  <div className="pay-actions">
                    <button className="pay-action" disabled={busy} onClick={create}>Add</button>
                    <button className="pay-action" onClick={() => setAdding(null)}>Cancel</button>
                  </div>
                </td>
              </tr>
            )}
            {rows.length === 0 && !adding && <tr><td colSpan={columns.length + 2} className="pay-empty">Nothing here yet</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default function RulesTab()
{
  const [tiers, setTiers] = useState([])
  const [allowances, setAllowances] = useState([])
  const [shifts, setShifts] = useState([])
  const [view, setView] = useState('fee')
  const [error, setError] = useState('')

  useEffect(() => { load() }, [])

  async function load()
  {
    const responses = await Promise.all([
      supabase.from('service_fee_tiers').select('*').order('min_sales'),
      supabase.from('allowances').select('*').order('name'),
      supabase.from('shifts').select('*').order('sort_order')
    ])
    setError(responses.find(r => r.error)?.error?.message || '')
    setTiers(responses[0].data || [])
    setAllowances(responses[1].data || [])
    setShifts(responses[2].data || [])
  }

  return (
    <div className="pay-rules">
      {error && <div className="pay-error">{error}</div>}

      <div className="pay-toolbar">
        <div className="pay-seg">
          <button className={`pay-seg-btn ${view === 'fee' ? 'pay-seg-btn--active' : ''}`} onClick={() => setView('fee')}>Fee per day</button>
          <button className={`pay-seg-btn ${view === 'allowances' ? 'pay-seg-btn--active' : ''}`} onClick={() => setView('allowances')}>Allowances</button>
          <button className={`pay-seg-btn ${view === 'shifts' ? 'pay-seg-btn--active' : ''}`} onClick={() => setView('shifts')}>Shifts</button>
        </div>
      </div>

      {view === 'fee' && <RuleTable key="fee" title="Fee per day" note="Based on the month's net sales." table="service_fee_tiers" columns={TIER_COLUMNS} rows={tiers} reload={load} />}
      {view === 'allowances' && <RuleTable key="allowances" title="Allowances" note="Added for every day worked." table="allowances" columns={ALLOWANCE_COLUMNS} rows={allowances} reload={load} />}
      {view === 'shifts' && <RuleTable key="shifts" title="Shifts" note="Used by the Schedule page." table="shifts" columns={SHIFT_COLUMNS} rows={shifts} reload={load} />}
    </div>
  )
}