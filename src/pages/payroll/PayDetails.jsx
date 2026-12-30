import { useEffect, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { supabase } from '../../lib/supabase'
import { formatMoney, num, round2 } from '../sales/SalesUtils'

export function periodLabel(slip)
{
  return `${format(parseISO(slip.period_start), 'MMM d')} – ${format(parseISO(slip.period_end), 'MMM d, yyyy')}`
}

export function stateOf(slip)
{
  if (slip.received_at) return { label: 'Received', badge: 'approved' }
  if (slip.status === 'paid') return { label: 'Waiting for proof', badge: 'submitted' }
  return { label: 'Not paid yet', badge: 'draft' }
}

export function stamp(value)
{
  return value ? format(new Date(value), 'MMM d, yyyy h:mm a') : '—'
}

export default function PayDetails({ slip })
{
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')

  useEffect(() =>
  {
    setUrl('')
    setError('')
    if (!slip.proof_path) return
    supabase.storage.from('pay-proofs').createSignedUrl(slip.proof_path, 3600).then(({ data, error: urlError }) =>
    {
      if (urlError) setError(urlError.message)
      else setUrl(data.signedUrl)
    })
  }, [slip.proof_path])

  const days = num(slip.days_worked)

  return (
    <>
      <div className="pay-line"><span>Period</span><span>{periodLabel(slip)}</span></div>
      <div className="pay-line"><span>Days: {days} × {formatMoney(num(slip.daily_fee))}</span><span>{formatMoney(num(slip.service_fee))}</span></div>
      {(slip.allowance_breakdown || []).map(a => <div key={a.name} className="pay-line"><span>{a.name} ({days} × {formatMoney(num(a.amount))})</span><span>{formatMoney(round2(days * num(a.amount)))}</span></div>)}
      {num(slip.adjustment) !== 0 && <div className="pay-line"><span>Fee correction for 1st – 15th</span><span>{formatMoney(num(slip.adjustment))}</span></div>}
      {num(slip.bonus) > 0 && <div className="pay-line"><span>Bonus</span><span>{formatMoney(num(slip.bonus))}</span></div>}
      {num(slip.deductions) > 0 && <div className="pay-line"><span>Deduction</span><span>-{formatMoney(num(slip.deductions))}</span></div>}
      <div className="pay-line pay-line--total"><span>Take-home pay</span><span>{formatMoney(num(slip.net_pay))}</span></div>
      <div className="pay-line"><span>Paid on</span><span>{stamp(slip.paid_at)}</span></div>
      <div className="pay-line"><span>Received on</span><span>{stamp(slip.received_at)}</span></div>
      {error && <div className="pay-error">{error}</div>}
      {url && <a href={url} target="_blank" rel="noreferrer"><img className="pay-proof" src={url} alt="Proof of payment" /></a>}
    </>
  )
}