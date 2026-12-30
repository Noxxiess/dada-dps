import { format, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth, isToday } from 'date-fns'
import './ui.css'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export default function MonthCalendar({ month, selected, onSelect, renderDay })
{
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(month)), end: endOfWeek(endOfMonth(month)) })

  return (
    <div className="cal">
      <div className="cal-head">
        {WEEKDAYS.map(d => <span key={d}>{d}</span>)}
      </div>
      <div className="cal-grid">
        {days.map(day =>
        {
          const key = format(day, 'yyyy-MM-dd')
          if (!isSameMonth(day, month)) return <div key={key} className="cal-day cal-day--blank" />
          return (
            <div key={key} className={`cal-day ${isToday(day) ? 'cal-day--today' : ''} ${selected === key ? 'cal-day--selected' : ''} ${onSelect ? 'cal-day--click' : ''}`} onClick={() => onSelect?.(key)}>
              <span className="cal-num">{format(day, 'd')}</span>
              {renderDay(key)}
            </div>
          )
        })}
      </div>
    </div>
  )
}