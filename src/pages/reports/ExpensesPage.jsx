import { useState } from 'react'
import Expenses from '../expenses/Expenses'
import ExpensesReport from './ExpensesReport'
import './Reports.css'

const TABS = ['Report', 'Records']

export default function ExpensesPage()
{
  const [tab, setTab] = useState('Report')

  return (
    <div className="rep">
      <div className="rep-tabs">
        {TABS.map(t => <button key={t} className={t === tab ? 'rep-tab rep-tab--active' : 'rep-tab'} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      {tab === 'Report' && <h1 className="rep-title">Expenses report</h1>}
      {tab === 'Report' ? <ExpensesReport /> : <Expenses />}
    </div>
  )
}