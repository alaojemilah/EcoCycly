
import DashboardLayout from '../layouts/DashboardLayout'
import { useAuth } from '../context/AuthContext'

function ResidentDashboard() {
  const { user } = useAuth()

  const stats = [
    {
      title: 'Total Reports',
      value: '0',
      description: 'Waste reports submitted',
    },
    {
      title: 'Recycling Submissions',
      value: '0',
      description: 'Items submitted for recycling',
    },
    {
      title: 'Eco-points',
      value: '0',
      description: 'Points earned so far',
    },
  ]

  return (
    <DashboardLayout>
      <div className="space-y-8">

        {/* Welcome Section */}
        <section>
          <p className="text-sm font-medium text-green-700">
            Tuesday, December 1, 2026
          </p>

          <h1 className="mt-2 text-3xl font-bold text-[#174D32]">
            Welcome back, {user?.full_name?.split(' ')[0] || 'Resident'}!
          </h1>

          <p className="mt-2 text-gray-500">
            Here's an overview of your environmental impact with EcoCycly.
          </p>
        </section>

        {/* Statistics Cards */}
        <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {stats.map((stat) => (
            <div
              key={stat.title}
              className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm"
            >
              <p className="font-medium text-gray-500">
                {stat.title}
              </p>

              <h2 className="mt-5 text-3xl font-bold text-[#174D32]">
                {stat.value}
              </h2>

              <p className="mt-2 text-sm text-gray-400">
                {stat.description}
              </p>
            </div>
          ))}
        </section>

        {/* Quick Actions */}
        <section>
          <h2 className="text-xl font-bold text-[#174D32]">
            Quick Actions
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            What would you like to do today?
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">

            <button className="rounded-2xl bg-[#174D32] p-6 text-left text-white transition hover:bg-[#103923]">
              <h3 className="text-lg font-semibold">
                Report Waste
              </h3>

              <p className="mt-2 text-sm text-green-100">
                Report waste around your community.
              </p>
            </button>

            <button className="rounded-2xl border border-green-200 bg-white p-6 text-left transition hover:bg-green-50">
              <h3 className="text-lg font-semibold text-[#174D32]">
                Submit Recyclables
              </h3>

              <p className="mt-2 text-sm text-gray-500">
                Turn recyclable materials into rewards.
              </p>
            </button>

          </div>
        </section>

        {/* Recent Activity */}
        <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[#174D32]">
              Recent Activity
            </h2>

            <span className="text-sm text-green-700">
              Your latest updates
            </span>
          </div>

          <div className="py-12 text-center">
            <h3 className="font-semibold text-gray-700">
              No activity yet
            </h3>

            <p className="mt-2 text-sm text-gray-500">
              Your waste reports and recycling submissions will appear here.
            </p>
          </div>
        </section>

      </div>
    </DashboardLayout>
  )
}

export default ResidentDashboard
