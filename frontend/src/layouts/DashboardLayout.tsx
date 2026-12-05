
import { Link, useLocation, useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'

interface DashboardLayoutProps {
  children: ReactNode
}

function DashboardLayout({ children }: DashboardLayoutProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  const navigation = [
    { name: 'Overview', path: '/resident/dashboard' },
    { name: 'Report Waste', path: '/resident/report-waste' },
    { name: 'Waste2Earn', path: '/resident/recycling' },
    { name: 'My Submissions', path: '/resident/submissions' },
    { name: 'Rewards', path: '/resident/rewards' },
  ]

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-[#F7FAF7] md:flex">
      <aside className="w-full bg-[#174D32] text-white md:min-h-screen md:w-64 md:shrink-0">
        <div className="flex items-center gap-2 border-b border-white/10 px-6 py-6">
          <img
            src="/ecocycly-logo.png"
            alt="EcoCycly"
            className="h-10 w-auto"
          />
          <span className="text-xl font-bold">EcoCycly</span>
        </div>

        <div className="px-6 py-5">
          <p className="text-sm text-green-200">Welcome,</p>
          <p className="mt-1 font-semibold">
            {user?.full_name || 'Resident'}
          </p>
        </div>

        <nav className="space-y-2 px-4 pb-6">
          {navigation.map((item) => {
            const active = location.pathname === item.path

            return (
              <Link
                key={item.path}
                to={item.path}
                className={`block rounded-xl px-4 py-3 text-sm font-medium transition ${
                  active
                    ? 'bg-white text-[#174D32]'
                    : 'text-green-100 hover:bg-white/10'
                }`}
              >
                {item.name}
              </Link>
            )
          })}

          <button
            onClick={handleLogout}
            className="mt-6 w-full rounded-xl px-4 py-3 text-left text-sm font-medium text-green-100 transition hover:bg-white/10"
          >
            Sign Out
          </button>
        </nav>
      </aside>

      <main className="min-w-0 flex-1 p-5 md:p-8 lg:p-10">
        {children}
      </main>
    </div>
  )
}

export default DashboardLayout
