import { useState } from 'react'
import ExpensesReport from './ExpensesReport'
import './reports.css'

const TABS = ['Summary', 'Collection', 'Financial', 'Expenses']

export default function Reports()
{
  const [tab, setTab] = useState('Expenses')

  return (
    <div className="rep">
      <h1 className="rep-title">Reports</h1>
      <div className="rep-tabs">
        {TABS.map(t => <button key={t} className={t === tab ? 'rep-tab rep-tab--active' : 'rep-tab'} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      {tab === 'Expenses' ? <ExpensesReport /> : <div className="rep-panel rep-empty">{tab} report is coming soon</div>}
    </div>
  )
}