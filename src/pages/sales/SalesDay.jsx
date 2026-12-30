import { Icon } from '@iconify/react'
import { format, parseISO } from 'date-fns'
import { stageOf, num, formatMoney } from './SalesUtils'
import './sales.css'

function sizeOf(item)
{
  return item.pricing_type === 'area' ? `${num(item.width)} × ${num(item.height)} ${item.dimension_unit}` : ''
}

function balanceOf(sale)
{
  if (num(sale.balance) <= 0) return <span className="sales-amount">Paid</span>
  const className = sale.payment_status === 'partial' ? 'sales-legend-unpaid' : 'sales-balance'
  return <span className={className}>{formatMoney(sale.balance)}</span>
}

export default function SalesDay({ sales, loading, onEdit, onDelete })
{
  return (
    <div className="sales-table-wrap">
      <table className="sales-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Item</th>
            <th>Customer Type</th>
            <th>Date</th>
            <th>Paid</th>
            <th>Balance</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {loading && <tr><td colSpan={7} className="sales-empty">Loading...</td></tr>}
          {!loading && sales.length === 0 && <tr><td colSpan={7} className="sales-empty">No sales found</td></tr>}
          {sales.map(sale => (
            <tr key={sale.id} title="Open sale" onClick={() => onEdit(sale)}>
              <td>
                <div className="sales-stage-cell">
                  <button className="sales-action-btn">{sale.sale_no}</button>
                  {sale.is_rush && <span className="sales-legend-rush" title="Rush"><Icon icon="mdi:flag" /></span>}
                </div>
              </td>
              <td>
                {(sale.sale_items || []).map(item => (
                  <div key={item.id}>
                    <div className="sales-stage-cell">
                      <span className="sales-legend-dot" style={{ '--stage': stageOf(item.status).color }} title={stageOf(item.status).label} />
                      <strong className="sales-id">{num(item.quantity)}×</strong>
                      <strong className="sales-id">{item.product_name}</strong>
                    </div>
                    {sizeOf(item) && <div className="sales-sub">{sizeOf(item)}</div>}
                  </div>
                ))}
              </td>
              <td>{sale.customer_type}</td>
              <td><div>{format(parseISO(sale.sale_date), 'MMM d, yyyy')}</div>{sale.due_date && <div className="sales-sub">Due: {format(parseISO(sale.due_date), 'MMM d, yyyy')}</div>}</td>
              <td>{formatMoney(sale.amount_paid)}</td>
              <td>{balanceOf(sale)}</td>
              <td onClick={e => e.stopPropagation()}>
                <div className="sales-stage-cell">
                  <button className="sales-action-btn" title="Edit" onClick={() => onEdit(sale)}><Icon icon="mdi:pencil" /></button>
                  <button className="sales-action-btn sales-action-btn--delete" title="Delete" onClick={() => onDelete(sale)}><Icon icon="mdi:trash-can-outline" /></button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
} 