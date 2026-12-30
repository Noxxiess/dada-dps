import { useAuth } from '../../context/AuthContext'
import MyAttendance from './MyAttendance'
import TeamAttendance from './TeamAttendance'
import '../payroll/payroll.css'
import './attendance.css'
import '../../components/ui.css'

export default function Attendance()
{
  const { profile } = useAuth()
  return ['admin', 'super_admin'].includes(profile?.role) ? <TeamAttendance /> : <MyAttendance />
}
