
import { useEffect, useState } from 'react'

import { API_URL } from '../services/api'

interface WasteReport {
  report_id: number
  problem_type: string
  area: string
  description: string
  status: string
  created_at: string
  image_url?: string | null
  latitude?: number | null
  longitude?: number | null
}

function MySubmissions() {
  const [reports, setReports] = useState<WasteReport[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const fetchSubmissions = async () => {
      try {
        const savedAuth = localStorage.getItem('ecocycly_auth')

        if (!savedAuth) {
          throw new Error('Please log in again to view your submissions.')
        }

        const auth = JSON.parse(savedAuth)
        const token = auth.access_token

        if (!token) {
          throw new Error('Your login session is invalid. Please log in again.')
        }

        const response = await fetch(
          `${API_URL}/reports/my-submissions`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        )

        if (!response.ok) {
          throw new Error('Unable to load your submissions.')
        }

        const data = await response.json()

        const submissions = Array.isArray(data)
          ? data
          : data.submissions || data.reports || []

        setReports(submissions)
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Something went wrong. Please try again.'
        )
      } finally {
        setLoading(false)
      }
    }

    fetchSubmissions()
  }, [])

  const getStatusStyle = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'approved':
        return 'bg-green-100 text-green-700'
      case 'rejected':
        return 'bg-red-100 text-red-700'
      default:
        return 'bg-yellow-100 text-yellow-700'
    }
  }

  return (
    <div className="min-h-screen bg-[#F7FAF7] p-5 md:p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[#174D32] md:text-3xl">
          My Submissions
        </h1>
        <p className="mt-2 text-gray-600">
          View and track the waste reports you have submitted.
        </p>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
          <p className="text-gray-600">Loading your submissions...</p>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700">
          {error}
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-gray-800">
            No submissions yet
          </h2>
          <p className="mt-2 text-gray-500">
            Your waste reports will appear here when you submit them.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <p className="text-sm text-gray-600">
            You have submitted {reports.length}{' '}
            {reports.length === 1 ? 'report' : 'reports'}.
          </p>

          {reports.map((report) => (
            <div
              key={report.report_id}
              className="overflow-hidden rounded-2xl bg-white shadow-sm"
            >
              <div className="flex flex-col gap-5 p-5 md:flex-row md:p-6">
                {report.image_url && (
                  <img
                    src={report.image_url}
                    alt="Waste report"
                    className="h-48 w-full rounded-xl object-cover md:h-40 md:w-48"
                  />
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-lg font-bold text-[#174D32]">
                      {report.problem_type}
                    </h2>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(report.status)}`}
                    >
                      {report.status || 'Pending'}
                    </span>
                  </div>

                  <p className="mt-3 text-sm text-gray-600">
                    {report.description || 'No description provided.'}
                  </p>

                  <div className="mt-4 space-y-2 text-sm text-gray-500">
                    <p>
                      <span className="font-semibold text-gray-700">
                        Reference:
                      </span>{' '}
                      #{report.report_id}
                    </p>

                    <p>
                      <span className="font-semibold text-gray-700">
                        Location:
                      </span>{' '}
                      {report.area}
                    </p>

                    <p>
                      <span className="font-semibold text-gray-700">
                        Submitted:
                      </span>{' '}
                      {new Date(report.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default MySubmissions
