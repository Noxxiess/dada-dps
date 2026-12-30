import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Login from './pages/auth/Login'
import Dashboard from './pages/dashboard/Dashboard'
import Sales from './pages/sales/Sales'
import Attendance from './pages/attendance/Attendance'
import Payroll from './pages/payroll/Payroll'
import Expenses from './pages/expenses/Expenses'
import Users from './pages/users/Users'
import Products from './pages/store/Products'
import Stock from './pages/store/Stock'
import Discounts from './pages/store/Discounts'
import Tracker from './pages/tracker/Tracker'
import ExpensesPage from './pages/reports/ExpensesPage'
import FinancialReport from './pages/reports/FinancialReport'
import CollectionReport from './pages/reports/CollectionReport'
import Summary from './pages/reports/Summary.jsx'
import Schedule from './pages/attendance/Schedule'
import ComingSoon from './pages/store/ComingSoon'
import Layout from './components/Layout'

function ProtectedRoute({ children, allowedRoles })
{
  const { user, profile, loading } = useAuth()
  if (loading) return <div className="app-loading">Loading...</div>
  if (!user) return <Navigate to="/login" replace />
  if (allowedRoles && !allowedRoles.includes(profile?.role)) return <Navigate to="/dashboard" replace />
  return children
}

function AppRoutes()
{
  const { user } = useAuth()
  const admins = ['admin', 'super_admin']
  return (
    <Routes>
      <Route path="/login" element={!user ? <Login /> : <Navigate to="/dashboard" replace />} />
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/dashboard" element={<ProtectedRoute><Layout><Dashboard /></Layout></ProtectedRoute>} />
      <Route path="/sales" element={<ProtectedRoute><Layout><Sales /></Layout></ProtectedRoute>} />
      <Route path="/tracker" element={<ProtectedRoute><Layout><Tracker /></Layout></ProtectedRoute>} />
      <Route path="/users" element={<Navigate to="/users/attendance" replace />} />
      <Route path="/users/accounts" element={<ProtectedRoute allowedRoles={['super_admin']}><Layout><Users /></Layout></ProtectedRoute>} />
      <Route path="/users/customers" element={<ProtectedRoute><Layout><ComingSoon title="Customers" /></Layout></ProtectedRoute>} />
      <Route path="/users/attendance" element={<ProtectedRoute><Layout><Attendance /></Layout></ProtectedRoute>} />
      <Route path="/users/schedule" element={<ProtectedRoute><Layout><Schedule /></Layout></ProtectedRoute>} />
      <Route path="/users/payroll" element={<ProtectedRoute allowedRoles={admins}><Layout><Payroll /></Layout></ProtectedRoute>} />
      <Route path="/users/logs" element={<ProtectedRoute allowedRoles={admins}><Layout><ComingSoon title="Logs" /></Layout></ProtectedRoute>} />
      <Route path="/store" element={<Navigate to="/store/stock" replace />} />
      <Route path="/store/stock" element={<ProtectedRoute><Layout><Stock /></Layout></ProtectedRoute>} />
      <Route path="/store/pricing" element={<ProtectedRoute allowedRoles={admins}><Layout><Products /></Layout></ProtectedRoute>} />
      <Route path="/store/discounts" element={<ProtectedRoute allowedRoles={admins}><Layout><Discounts /></Layout></ProtectedRoute>} />
      <Route path="/reports" element={<Navigate to="/reports/summary" replace />} />
      <Route path="/reports/summary" element={<ProtectedRoute allowedRoles={admins}><Layout><Summary /></Layout></ProtectedRoute>} />      <Route path="/reports/collection" element={<ProtectedRoute allowedRoles={admins}><Layout><CollectionReport /></Layout></ProtectedRoute>} />      
      <Route path="/reports/financial" element={<ProtectedRoute allowedRoles={admins}><Layout><FinancialReport /></Layout></ProtectedRoute>} />
      <Route path="/reports/expenses" element={<ProtectedRoute allowedRoles={admins}><Layout><ExpensesPage /></Layout></ProtectedRoute>} />      
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}

export default function App()
{
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  )
}