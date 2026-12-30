import { num, round2, formatMoney } from './SalesUtils'

export default function SalesTotals({ sales, loading })
{
  const total = round2(sales.reduce((sum, s) => sum + num(s.total_amount), 0))

  return (
    <div className="sales-totals">
      <span className="sales-totals-key">Total Sales</span>
      <strong className="sales-totals-val">{loading ? '...' : formatMoney(total)}</strong>
    </div>
  )
}