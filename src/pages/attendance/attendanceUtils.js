import { format, differenceInMinutes } from 'date-fns'

export const PUNCHES = [
  { key: 'time_in', label: 'Time in' },
  { key: 'break1_out', label: 'Break 1 out' },
  { key: 'break1_in', label: 'Break 1 in' },
  { key: 'break2_out', label: 'Break 2 out' },
  { key: 'break2_in', label: 'Break 2 in' },
  { key: 'time_out', label: 'Time out' }
]

export function clock(ts)
{
  return ts ? format(new Date(ts), 'h:mm a') : '—'
}

export function breakCount(record)
{
  return [record?.break1_out, record?.break2_out].filter(Boolean).length
}

export function worked(record)
{
  if (!record?.time_in || !record?.time_out) return '—'
  let minutes = differenceInMinutes(new Date(record.time_out), new Date(record.time_in))
  if (record.break1_out && record.break1_in) minutes -= differenceInMinutes(new Date(record.break1_in), new Date(record.break1_out))
  if (record.break2_out && record.break2_in) minutes -= differenceInMinutes(new Date(record.break2_in), new Date(record.break2_out))
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}