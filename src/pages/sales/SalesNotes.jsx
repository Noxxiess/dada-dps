import { format, parseISO } from 'date-fns'
import { groupBy } from './SalesUtils'

export default function SalesNotes({ info, notes, scheme, onOpenDay })
{
  const byDate = groupBy(notes, n => n.event_date)
  const dates = Object.keys(byDate).sort()

  return (
    <aside className="sales-notes">
      <div className="sales-cats">
        {scheme.steps.map(s => <div key={s.key} className="sales-cat" style={{ '--stage': s.color }}><span>{s.label}</span><strong>{info.counts[s.key]}</strong></div>)}
        {scheme.showRush && <div className="sales-cat" style={{ '--stage': '#ff5050' }}><span>Rush</span><strong>{info.rush || ''}</strong></div>}
      </div>
      {dates.map(date => (
        <div key={date} className="sales-notes-group">
          <button className="sales-notes-date" onClick={() => onOpenDay(parseISO(date))}>{format(parseISO(date), 'EEE, MMM d')}</button>
          {byDate[date].map(n => (
            <div key={n.id} className="sales-notes-item">
              <span className={`sales-notes-dot cal-note--${n.event_type}`} />
              <div className="sales-notes-text">
                <span>{n.title}</span>
                {n.description && <small>{n.description}</small>}
              </div>
            </div>
          ))}
        </div>
      ))}
    </aside>
  )
}