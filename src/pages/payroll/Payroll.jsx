import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import PayslipsTab from './PayslipsTab'
import RecordsTab from './RecordsTab'
import RulesTab from './RulesTab'
import MyPayslips from './MyPayslips'
import './payroll.css'

const TABS = [{ key: 'payslips', label: 'Payslips' }, { key: 'records', label: 'Records' }, { key: 'rules', label: 'Rules' }]

export default function Payroll()
{
  const { profile } = useAuth()
  const [tab, setTab] = useState('payslips')

  if (!['admin', 'super_admin'].includes(profile?.role)) return <MyPayslips />

  return (
    <div className="pay">
      <div className="pay-header">
        <h1 className="pay-title">Payroll</h1>
        <div className="pay-seg">
          {TABS.map(t => <button key={t.key} className={`pay-seg-btn ${tab === t.key ? 'pay-seg-btn--active' : ''}`} onClick={() => setTab(t.key)}>{t.label}</button>)}
        </div>
      </div>
      {tab === 'payslips' && <PayslipsTab />}
      {tab === 'records' && <RecordsTab />}
      {tab === 'rules' && <RulesTab />}
    </div>
  )
}