import { Fragment } from 'react'
import { Icon } from '@iconify/react'
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isToday } from 'date-fns'
import { STAGE_SCHEME, stepOf, dateKey, todayStr, summarize } from './SalesUtils'
import './sales.css'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function dayState(day, list, scheme)
{
  const info = summarize(list, scheme)
  return { info, late: info.open > 0 && dateKey(day) < todayStr() }
}

function Notes({ notes, limit })
{
  return (
    <>
      {notes.slice(0, limit).map(n => <div key={n.id} className={`cal-note cal-note--${n.event_type}`} title={n.description || n.title}><span>{n.title}</span></div>)}
      {notes.length > limit && <div className="cal-more">+{notes.length - limit} more</div>}
    </>
  )
}

export function WeekView({ date, byDay, eventsByDay, onOpenDay, scheme = STAGE_SCHEME })
{
  const days = eachDayOfInterval({ start: startOfWeek(date), end: endOfWeek(date) })
  const order = item => scheme.steps.findIndex(s => s.key === scheme.stateOf(item))

  return (
    <div className="cal-week">
      {days.map(day => {
        const key = dateKey(day)
        const list = [...(byDay[key] || [])].sort((a, b) => order(a) - order(b))
        const { info, late } = dayState(day, list, scheme)
        return (
          <div key={key} className={`cal-col ${isToday(day) ? 'cal-col--today' : ''} ${info.done ? 'cal-col--done' : ''} ${late ? 'cal-col--late' : ''}`}>
            <button className="cal-col-head" onClick={() => onOpenDay(day)}>
              <span>{format(day, 'EEE')}</span>
              <strong>{format(day, 'd')}</strong>
              {info.done && <Icon icon="mdi:check-circle" />}
            </button>
            <Notes notes={eventsByDay[key] || []} limit={4} />
            {list.map(s => (
              <button key={s.id} className="cal-chip" style={{ '--stage': stepOf(scheme, s).color }} title={stepOf(scheme, s).label} onClick={() => onOpenDay(day)}>
                {scheme.showRush && s.is_rush && <Icon className="cal-chip-rush" icon="mdi:flag" />}
                <span className="cal-chip-name">{scheme.chipText(s)}</span>
                {scheme.showUnpaid && s.payment_status !== 'paid' && <Icon className="cal-chip-unpaid" icon="mdi:cash-clock" />}
              </button>
            ))}
            {list.length === 0 && <span className="cal-empty">Nothing due</span>}
          </div>
        )
      })}
    </div>
  )
}

export function MonthView({ date, byDay, eventsByDay, onOpenDay, onOpenWeek, scheme = STAGE_SCHEME })
{
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(date)), end: endOfWeek(endOfMonth(date)) })

  return (
    <div className="cal-grid-wrap">
      <div className="cal-grid cal-grid--head">
        <div className="cal-day-header" />
        {WEEKDAYS.map(d => <div key={d} className="cal-day-header">{d}</div>)}
      </div>
      <div className="cal-grid">
        {days.map((day, i) => {
          const key = dateKey(day)
          const { info, late } = dayState(day, byDay[key] || [], scheme)
          const classes = ['cal-cell', !isSameMonth(day, date) && 'cal-cell--outside', isToday(day) && 'cal-cell--today', info.total > 0 && !info.done && 'cal-cell--open', info.done && 'cal-cell--done', late && 'cal-cell--late'].filter(Boolean).join(' ')
          return (
            <Fragment key={key}>
              {i % 7 === 0 && <button className="cal-weekbtn" title="Open this week" onClick={() => onOpenWeek(day)}>W{format(day, 'w')}</button>}
              <div className={classes} style={{ '--stage': info.earliest ? info.earliest.color : '#6c63ff' }} onClick={() => onOpenDay(day)}>
                <div className="cal-cell-num">{format(day, 'd')}</div>
                <Notes notes={eventsByDay[key] || []} limit={2} />
                {info.done && <div className="cal-done"><Icon icon="mdi:check-circle" /> {scheme.doneLabel} ({info.total})</div>}
                {info.total > 0 && !info.done && (
                  <div className="cal-counts">
                    {scheme.steps.filter(s => info.counts[s.key]).map(s => <span key={s.key} className="cal-count" style={{ '--stage': s.color }} title={s.label}>{info.counts[s.key]}</span>)}
                    {info.rush > 0 && <span className="cal-count cal-count--rush"><Icon icon="mdi:flag" />{info.rush}</span>}
                  </div>
                )}
              </div>
            </Fragment>
          )
        })}
      </div>
    </div>
  )
}

export function YearView({ date, byDay, onOpenMonth, onOpenDay, scheme = STAGE_SCHEME })
{
  const months = Array.from({ length: 12 }, (_, i) => new Date(date.getFullYear(), i, 1))

  return (
    <div className="cal-year">
      {months.map(month => (
        <div key={month.getMonth()} className="cal-mini">
          <button className="cal-mini-title" onClick={() => onOpenMonth(month)}>{format(month, 'MMMM')}</button>
          <div className="cal-mini-grid">
            {eachDayOfInterval({ start: startOfWeek(month), end: endOfWeek(endOfMonth(month)) }).map(day => {
              const key = dateKey(day)
              const inMonth = isSameMonth(day, month)
              const { info, late } = dayState(day, inMonth ? byDay[key] || [] : [], scheme)
              const classes = ['cal-mini-day', !inMonth && 'cal-mini-day--blank', info.total > 0 && !info.done && 'cal-mini-day--open', info.done && 'cal-mini-day--done', late && 'cal-mini-day--late', inMonth && isToday(day) && 'cal-mini-day--today'].filter(Boolean).join(' ')
              return <button key={key} className={classes} style={{ '--stage': info.earliest ? info.earliest.color : '#6c63ff' }} disabled={!inMonth} title={info.total ? `${info.open} open of ${info.total}` : ''} onClick={() => onOpenDay(day)}>{inMonth ? format(day, 'd') : ''}</button>
            })}
          </div>
        </div>
      ))}
    </div>
  )
}