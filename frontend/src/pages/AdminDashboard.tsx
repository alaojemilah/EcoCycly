
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

type ReportStatus = 'Pending' | 'Approved' | 'Rejected'
type RecyclingStatus = 'pending' | 'approved' | 'rejected'

interface WasteReport {
  report_id: number
  problem_type: string
  area: string
  description: string | null
  resident_name: string
  resident_email: string
  resident_phone: string
  created_at: string
  status: ReportStatus
  image_url: string | null
  latitude: number | null
  longitude: number | null
}

interface RecyclingSubmission {
  submission_id: string
  reference_code?: number
  user_id?: string
  category_name?: string
  confidence_score?: number
  quantity: number
  quantity_unit: string
  estimated_points: number
  awarded_points: number
  status: RecyclingStatus | string
  submitted_at: string
  resident_name?: string
  resident_email?: string
  resident_phone?: string
  resident?: {
    full_name?: string
    email?: string
    phone?: string
  }
}

import { API_URL } from '../services/api'


// ==========================================
// RECYCLING IMAGE - LOAD ONLY WHEN VISIBLE
// ==========================================

function RecyclingImage({
  submissionId,
  accessToken,
}: {
  submissionId: string
  accessToken: string
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [imageUrl, setImageUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const requestedRef = useRef(false)

  useEffect(() => {
    const container = containerRef.current

    if (!container || !accessToken) return

    let cancelled = false

    async function loadImage() {
      if (requestedRef.current) return

      requestedRef.current = true
      setLoading(true)

      try {
        const response = await fetch(
          `${API_URL}/recycling/admin/submissions/${submissionId}/image-url`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          }
        )

        const data = await response.json()

        if (!response.ok) {
          throw new Error(data.detail || 'Unable to load image.')
        }

        if (!cancelled) {
          setImageUrl(data.image_url || '')
          if (!data.image_url) setError(true)
        }
      } catch {
        if (!cancelled) setError(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    if (!('IntersectionObserver' in window)) {
      void loadImage()
      return () => {
        cancelled = true
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          observer.disconnect()
          void loadImage()
        }
      },
      {
        rootMargin: '200px',
      }
    )

    observer.observe(container)

    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [submissionId, accessToken])

  return (
    <div
      ref={containerRef}
      className="flex h-44 w-full items-center justify-center overflow-hidden rounded-lg bg-gray-100"
    >
      {imageUrl ? (
        <a
          href={imageUrl}
          target="_blank"
          rel="noreferrer"
          className="block h-full w-full"
        >
          <img
            src={imageUrl}
            alt="Recycling submission"
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </a>
      ) : loading ? (
        <p className="text-sm text-gray-400">Loading image...</p>
      ) : error ? (
        <p className="px-3 text-center text-sm text-gray-400">
          Image unavailable
        </p>
      ) : (
        <p className="text-sm text-gray-400">Image loads when visible</p>
      )}
    </div>
  )
}


function AdminDashboard() {
  const navigate = useNavigate()
  const { user, accessToken, logout } = useAuth()

  // Waste report states
  const [reports, setReports] = useState<WasteReport[]>([])
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')
  const [loading, setLoading] = useState(true)
  const [selectedReport, setSelectedReport] = useState<WasteReport | null>(null)
  const [updatingId, setUpdatingId] = useState<number | null>(null)

  // Recycling states
  const [recyclingSubmissions, setRecyclingSubmissions] =
    useState<RecyclingSubmission[]>([])
  const [recyclingLoading, setRecyclingLoading] = useState(true)
  const [recyclingUpdatingId, setRecyclingUpdatingId] =
    useState<string | null>(null)

  // Messages
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')


  // ==========================================
  // FETCH WASTE REPORTS
  // ==========================================

  async function fetchReports() {
    if (!accessToken) {
      setError('Your session has expired. Please log in again.')
      setLoading(false)
      return
    }

    try {
      const response = await fetch(
        `${API_URL}/reports/admin/reports`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      )

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? 'Your session is invalid. Please log in again.'
            : 'Unable to load waste reports.'
        )
      }

      const data = await response.json()
      setReports(data.reports || [])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load waste reports.'
      )
    } finally {
      setLoading(false)
    }
  }


  // ==========================================
  // FETCH RECYCLING SUBMISSIONS
  // ==========================================

  async function fetchRecyclingSubmissions() {
    if (!accessToken) {
      setRecyclingLoading(false)
      return
    }

    setRecyclingLoading(true)

    try {
      const response = await fetch(
        `${API_URL}/recycling/admin/submissions`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      )

      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(
          data.detail || 'Unable to load recycling submissions.'
        )
      }

      const data = await response.json()

      setRecyclingSubmissions(
        Array.isArray(data) ? data : data.submissions || []
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load recycling submissions.'
      )
    } finally {
      setRecyclingLoading(false)
    }
  }


  // Load both sections when the page opens
  useEffect(() => {
    void fetchReports()
    void fetchRecyclingSubmissions()
  }, [accessToken])


  // ==========================================
  // UPDATE WASTE REPORT STATUS
  // ==========================================

  async function updateStatus(
    reportId: number,
    status: ReportStatus
  ) {
    if (!accessToken) {
      setError('Please log in again.')
      return
    }

    setUpdatingId(reportId)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(
        `${API_URL}/reports/admin/reports/${reportId}/status`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to update report status.')
      }

      setReports((previous) =>
        previous.map((report) =>
          report.report_id === reportId
            ? { ...report, status }
            : report
        )
      )

      setSelectedReport((previous) =>
        previous?.report_id === reportId
          ? { ...previous, status }
          : previous
      )

      setSuccess(
        `Waste report #${reportId} has been ${status.toLowerCase()}.`
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update waste report.'
      )
    } finally {
      setUpdatingId(null)
    }
  }


  // ==========================================
  // APPROVE OR REJECT RECYCLING
  // ==========================================

  async function updateRecyclingStatus(
    submissionId: string,
    status: 'approved' | 'rejected'
  ) {
    if (!accessToken) {
      setError('Please log in again.')
      return
    }

    setRecyclingUpdatingId(submissionId)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(
        `${API_URL}/recycling/admin/submissions/${submissionId}/status`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || 'Unable to update recycling submission.'
        )
      }

      // Update the existing card without fetching everything again
      setRecyclingSubmissions((previous) =>
        previous.map((item) =>
          item.submission_id === submissionId
            ? {
                ...item,
                status,
                awarded_points: data.awarded_points ?? 0,
              }
            : item
        )
      )

      if (status === 'approved') {
        setSuccess(
          `Recycling submission approved. ${data.awarded_points ?? 0} points awarded.`
        )
      } else {
        setSuccess(
          'Recycling submission rejected. No points have been awarded.'
        )
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update recycling submission.'
      )
    } finally {
      setRecyclingUpdatingId(null)
    }
  }


  function handleLogout() {
    logout()
    navigate('/login')
  }


  // ==========================================
  // FILTER WASTE REPORTS
  // ==========================================

  const filteredReports = reports.filter((report) => {
    const searchText = search.toLowerCase()

    const matchesSearch =
      String(report.report_id).includes(searchText) ||
      (report.problem_type || '').toLowerCase().includes(searchText) ||
      (report.area || '').toLowerCase().includes(searchText) ||
      (report.resident_name || '').toLowerCase().includes(searchText) ||
      (report.resident_email || '').toLowerCase().includes(searchText)

    const matchesFilter =
      filter === 'All' || report.status === filter

    return matchesSearch && matchesFilter
  })


  // ==========================================
  // STATISTICS
  // ==========================================

  const totalReports = reports.length

  const pendingReports = reports.filter(
    (report) => report.status === 'Pending'
  ).length

  const approvedReports = reports.filter(
    (report) => report.status === 'Approved'
  ).length

  const rejectedReports = reports.filter(
    (report) => report.status === 'Rejected'
  ).length

  const pendingRecycling = recyclingSubmissions.filter(
    (item) => item.status.toLowerCase() === 'pending'
  ).length

  const approvedRecycling = recyclingSubmissions.filter(
    (item) => item.status.toLowerCase() === 'approved'
  ).length

  const rejectedRecycling = recyclingSubmissions.filter(
    (item) => item.status.toLowerCase() === 'rejected'
  ).length


  return (
    <div className="min-h-screen bg-[#F7FAF7] md:flex">

      {/* SIDEBAR */}
      <aside className="flex w-full flex-col bg-[#174D32] text-white md:min-h-screen md:w-64">

        <div className="border-b border-white/10 px-6 py-7">
          <h1 className="text-2xl font-bold">EcoCycly</h1>
          <p className="mt-1 text-xs text-green-200">
            Administration Portal
          </p>
        </div>

        <nav className="flex flex-wrap gap-2 p-4 md:flex-col">
          <button
            onClick={() =>
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }
            className="rounded-lg bg-white/15 px-4 py-3 text-left text-sm font-medium"
          >
            Overview
          </button>

          <button
            onClick={() =>
              document.getElementById('reports')?.scrollIntoView({
                behavior: 'smooth',
              })
            }
            className="rounded-lg px-4 py-3 text-left text-sm text-green-100 hover:bg-white/10"
          >
            Waste Reports
          </button>

          <button
            onClick={() =>
              document.getElementById('recycling')?.scrollIntoView({
                behavior: 'smooth',
              })
            }
            className="rounded-lg px-4 py-3 text-left text-sm text-green-100 hover:bg-white/10"
          >
            Recycling Submissions
          </button>

          <button
            onClick={() => navigate('/resident/dashboard')}
            className="rounded-lg px-4 py-3 text-left text-sm text-green-100 hover:bg-white/10"
          >
            Resident Dashboard
          </button>
        </nav>

        <div className="mt-auto hidden border-t border-white/10 p-5 md:block">
          <p className="text-sm font-semibold">
            {user?.full_name || 'Administrator'}
          </p>

          <p className="mt-1 break-all text-xs text-green-200">
            {user?.email}
          </p>

          <button
            onClick={handleLogout}
            className="mt-5 w-full rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10"
          >
            Sign Out
          </button>
        </div>

        <div className="p-4 md:hidden">
          <button
            onClick={handleLogout}
            className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10"
          >
            Sign Out
          </button>
        </div>
      </aside>


      {/* MAIN CONTENT */}
      <main className="min-w-0 flex-1 p-5 md:p-8">

        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-[#174D32]">
              Admin Overview
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Monitor and manage community waste reports and recycling submissions.
            </p>
          </div>

          <div className="rounded-lg bg-white px-4 py-3 text-sm text-gray-600 shadow-sm">
            {new Date().toLocaleDateString('en-NG', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </div>
        </header>


        {/* NOTIFICATIONS */}
        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            {success}
          </div>
        )}


        {/* WASTE REPORT STATISTICS */}
        <section className="mb-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Reports"
            value={totalReports}
            description="All submitted reports"
          />

          <StatCard
            title="Pending Reports"
            value={pendingReports}
            description="Awaiting review"
          />

          <StatCard
            title="Approved Reports"
            value={approvedReports}
            description="Accepted reports"
          />

          <StatCard
            title="Rejected Reports"
            value={rejectedReports}
            description="Declined reports"
          />
        </section>


        {/* WASTE REPORTS */}
        <section
          id="reports"
          className="rounded-2xl bg-white p-5 shadow-sm md:p-7"
        >
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold text-gray-800">
                Waste Reports
              </h3>
              <p className="mt-1 text-sm text-gray-500">
                Review and manage ordinary waste reports.
              </p>
            </div>

            <span className="rounded-full bg-green-50 px-3 py-1 text-sm font-medium text-green-800">
              {filteredReports.length} reports
            </span>
          </div>

          <div className="mb-6 flex flex-col gap-3 md:flex-row">
            <input
              type="text"
              placeholder="Search by problem, area or resident..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-lg border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-700"
            />

            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="rounded-lg border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-700 md:w-48"
            >
              <option value="All">All Reports</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          {loading ? (
            <div className="py-16 text-center text-gray-500">
              Loading waste reports...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="border-b border-gray-100 bg-gray-50 text-gray-500">
                  <tr>
                    <th className="px-4 py-4 font-semibold">Report ID</th>
                    <th className="px-4 py-4 font-semibold">Problem</th>
                    <th className="px-4 py-4 font-semibold">Location</th>
                    <th className="px-4 py-4 font-semibold">Resident</th>
                    <th className="px-4 py-4 font-semibold">Date</th>
                    <th className="px-4 py-4 font-semibold">Status</th>
                    <th className="px-4 py-4 font-semibold">Details</th>
                    <th className="px-4 py-4 font-semibold">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredReports.map((report) => (
                    <tr
                      key={report.report_id}
                      className="hover:bg-gray-50"
                    >
                      <td className="px-4 py-4 font-medium text-gray-700">
                        #{report.report_id}
                      </td>

                      <td className="px-4 py-4 text-gray-700">
                        {report.problem_type}
                      </td>

                      <td className="px-4 py-4 text-gray-600">
                        {report.area}
                      </td>

                      <td className="px-4 py-4 text-gray-600">
                        {report.resident_name}
                      </td>

                      <td className="px-4 py-4 text-gray-500">
                        {new Date(report.created_at).toLocaleDateString(
                          'en-NG',
                          {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          }
                        )}
                      </td>

                      <td className="px-4 py-4">
                        <StatusBadge status={report.status} />
                      </td>

                      <td className="px-4 py-4">
                        <button
                          onClick={() => setSelectedReport(report)}
                          className="rounded-md bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          View Details
                        </button>
                      </td>

                      <td className="px-4 py-4">
                        {report.status === 'Pending' ? (
                          <div className="flex gap-2">
                            <button
                              onClick={() =>
                                updateStatus(report.report_id, 'Approved')
                              }
                              disabled={updatingId === report.report_id}
                              className="rounded-md bg-green-50 px-3 py-2 text-xs font-semibold text-green-700 hover:bg-green-100 disabled:opacity-50"
                            >
                              {updatingId === report.report_id
                                ? 'Saving...'
                                : 'Approve'}
                            </button>

                            <button
                              onClick={() =>
                                updateStatus(report.report_id, 'Rejected')
                              }
                              disabled={updatingId === report.report_id}
                              className="rounded-md bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">
                            Reviewed
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}

                  {filteredReports.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-10 text-center text-gray-500"
                      >
                        {reports.length === 0
                          ? 'No waste reports have been submitted yet.'
                          : 'No reports match your search.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>


        {/* RECYCLING SUBMISSIONS */}
        <section
          id="recycling"
          className="mt-8 rounded-2xl bg-white p-5 shadow-sm md:p-7"
        >
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold text-[#174D32]">
                Recycling Submissions
              </h3>
              <p className="mt-1 text-sm text-gray-500">
                Review AI-identified recyclable materials and award points.
              </p>
            </div>

            <button
              onClick={fetchRecyclingSubmissions}
              disabled={recyclingLoading}
              className="rounded-lg border border-[#174D32] px-4 py-2 text-sm font-semibold text-[#174D32] hover:bg-green-50 disabled:opacity-50"
            >
              {recyclingLoading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>


          {/* RECYCLING STATISTICS */}
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-gray-50 p-4">
              <p className="text-sm text-gray-500">
                Total Submissions
              </p>
              <h3 className="mt-2 text-2xl font-bold text-[#174D32]">
                {recyclingSubmissions.length}
              </h3>
            </div>

            <div className="rounded-xl bg-yellow-50 p-4">
              <p className="text-sm text-yellow-700">
                Pending Review
              </p>
              <h3 className="mt-2 text-2xl font-bold text-yellow-700">
                {pendingRecycling}
              </h3>
            </div>

            <div className="rounded-xl bg-green-50 p-4">
              <p className="text-sm text-green-700">
                Approved
              </p>
              <h3 className="mt-2 text-2xl font-bold text-green-700">
                {approvedRecycling}
              </h3>
            </div>
          </div>

          <div className="mb-5 flex flex-wrap gap-3 text-xs text-gray-500">
            <span>{rejectedRecycling} rejected</span>
            <span>•</span>
            <span>50 points per approved kilogram</span>
          </div>


          {recyclingLoading ? (
            <div className="py-12 text-center text-gray-500">
              Loading recycling submissions...
            </div>
          ) : recyclingSubmissions.length === 0 ? (
            <div className="rounded-xl bg-gray-50 p-10 text-center">
              <p className="font-semibold text-gray-700">
                No recycling submissions yet.
              </p>
              <p className="mt-2 text-sm text-gray-500">
                Resident recycling submissions will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {recyclingSubmissions.map((item) => {
                const status = item.status.toLowerCase()

                const residentName =
                  item.resident_name ||
                  item.resident?.full_name ||
                  'Not available'

                const residentEmail =
                  item.resident_email ||
                  item.resident?.email ||
                  'Not available'

                const residentPhone =
                  item.resident_phone ||
                  item.resident?.phone ||
                  'Not available'

                return (
                  <div
                    key={item.submission_id}
                    className="rounded-xl border border-gray-200 p-4 md:p-5"
                  >
                    <div className="grid gap-5 md:grid-cols-[180px_1fr]">

                      {/* IMAGE LOADS WHEN VISIBLE */}
                      <div>
                        <RecyclingImage
                          submissionId={item.submission_id}
                          accessToken={accessToken || ''}
                        />

                        <p className="mt-2 text-xs text-green-700">
                          Click the image to view full size
                        </p>
                      </div>


                      {/* SUBMISSION DETAILS */}
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <h4 className="text-lg font-bold text-[#174D32]">
                            {item.category_name || 'Recyclable material'}
                          </h4>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              status === 'approved'
                                ? 'bg-green-100 text-green-700'
                                : status === 'rejected'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-yellow-100 text-yellow-700'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>

                        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                          <p>
                            <span className="text-gray-400">Resident:</span>{' '}
                            <strong>{residentName}</strong>
                          </p>

                          <p>
                            <span className="text-gray-400">Email:</span>{' '}
                            {residentEmail}
                          </p>

                          <p>
                            <span className="text-gray-400">Phone:</span>{' '}
                            {residentPhone}
                          </p>

                          <p>
                            <span className="text-gray-400">Quantity:</span>{' '}
                            <strong>
                              {item.quantity} {item.quantity_unit}
                            </strong>
                          </p>

                          <p>
                            <span className="text-gray-400">AI Confidence:</span>{' '}
                            <strong>
                              {item.confidence_score != null
                                ? `${(item.confidence_score * 100).toFixed(2)}%`
                                : 'Not available'}
                            </strong>
                          </p>

                          <p>
                            <span className="text-gray-400">Estimated Points:</span>{' '}
                            <strong>{item.estimated_points ?? 0}</strong>
                          </p>

                          <p>
                            <span className="text-gray-400">Awarded Points:</span>{' '}
                            <strong className="text-green-700">
                              {item.awarded_points ?? 0}
                            </strong>
                          </p>
                        </div>

                        <p className="mt-4 text-xs text-gray-400">
                          Reference:{' '}
                          {item.reference_code ||
                            item.submission_id.slice(0, 8)}
                        </p>

                        <p className="mt-1 text-xs text-gray-400">
                          Submitted:{' '}
                          {new Date(item.submitted_at).toLocaleString('en-NG')}
                        </p>


                        {/* APPROVAL ACTIONS */}
                        {status === 'pending' && (
                          <div className="mt-5 flex flex-wrap gap-3">
                            <button
                              onClick={() =>
                                updateRecyclingStatus(
                                  item.submission_id,
                                  'approved'
                                )
                              }
                              disabled={
                                recyclingUpdatingId === item.submission_id
                              }
                              className="rounded-lg bg-green-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                            >
                              {recyclingUpdatingId === item.submission_id
                                ? 'Processing...'
                                : 'Approve & Award Points'}
                            </button>

                            <button
                              onClick={() =>
                                updateRecyclingStatus(
                                  item.submission_id,
                                  'rejected'
                                )
                              }
                              disabled={
                                recyclingUpdatingId === item.submission_id
                              }
                              className="rounded-lg border border-red-200 px-5 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <p className="mt-8 text-center text-xs text-gray-400">
          EcoCycly Administration Portal
        </p>
      </main>


      {/* WASTE REPORT DETAILS WINDOW */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSelectedReport(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl md:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-green-700">
                  Waste Report
                </p>

                <h2 className="mt-1 text-2xl font-bold text-[#174D32]">
                  Report #{selectedReport.report_id}
                </h2>
              </div>

              <button
                onClick={() => setSelectedReport(null)}
                className="rounded-full bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-200"
              >
                Close
              </button>
            </div>

            <div className="mb-6 flex items-center justify-between gap-3">
              <StatusBadge status={selectedReport.status} />

              <span className="text-sm text-gray-500">
                {new Date(selectedReport.created_at).toLocaleString('en-NG')}
              </span>
            </div>


            {/* REPORT INFORMATION */}
            <div className="rounded-xl bg-gray-50 p-5">
              <h3 className="mb-4 font-bold text-gray-800">
                Report Information
              </h3>

              <DetailRow
                label="Problem Type"
                value={selectedReport.problem_type}
              />

              <DetailRow
                label="Location / Area"
                value={selectedReport.area}
              />

              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold uppercase text-gray-400">
                  Description
                </p>

                <p className="whitespace-pre-wrap text-sm leading-6 text-gray-700">
                  {selectedReport.description || 'No description provided.'}
                </p>
              </div>

              {selectedReport.latitude != null &&
                selectedReport.longitude != null && (
                  <a
                    href={`https://www.google.com/maps?q=${selectedReport.latitude},${selectedReport.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 inline-block text-sm font-semibold text-green-700 underline"
                  >
                    View location on Google Maps
                  </a>
                )}
            </div>


            {/* RESIDENT INFORMATION */}
            <div className="mt-5 rounded-xl bg-gray-50 p-5">
              <h3 className="mb-4 font-bold text-gray-800">
                Resident Information
              </h3>

              <DetailRow
                label="Full Name"
                value={selectedReport.resident_name || 'Not provided'}
              />

              <DetailRow
                label="Email Address"
                value={selectedReport.resident_email || 'Not provided'}
              />

              <DetailRow
                label="Phone Number"
                value={selectedReport.resident_phone || 'Not provided'}
              />
            </div>


            {/* UPLOADED IMAGE */}
            <div className="mt-5">
              <h3 className="mb-3 font-bold text-gray-800">
                Uploaded Waste Image
              </h3>

              {selectedReport.image_url ? (
                <a
                  href={selectedReport.image_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <img
                    src={selectedReport.image_url}
                    alt="Waste report"
                    loading="lazy"
                    className="max-h-80 w-full rounded-xl bg-gray-100 object-contain"
                  />

                  <p className="mt-2 text-xs text-green-700">
                    Click image to view full size
                  </p>
                </a>
              ) : (
                <div className="rounded-xl bg-gray-50 py-10 text-center text-sm text-gray-400">
                  No image was uploaded with this report.
                </div>
              )}
            </div>


            {/* ADMIN ACTIONS */}
            {selectedReport.status === 'Pending' && (
              <div className="mt-7 flex flex-wrap justify-end gap-3 border-t border-gray-100 pt-5">
                <button
                  onClick={() =>
                    updateStatus(selectedReport.report_id, 'Rejected')
                  }
                  disabled={updatingId === selectedReport.report_id}
                  className="rounded-lg border border-red-200 px-5 py-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  Reject Report
                </button>

                <button
                  onClick={() =>
                    updateStatus(selectedReport.report_id, 'Approved')
                  }
                  disabled={updatingId === selectedReport.report_id}
                  className="rounded-lg bg-[#174D32] px-5 py-3 text-sm font-semibold text-white hover:bg-[#103B25] disabled:opacity-50"
                >
                  {updatingId === selectedReport.report_id
                    ? 'Saving...'
                    : 'Approve Report'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}


// ==========================================
// REUSABLE COMPONENTS
// ==========================================

function DetailRow({
  label,
  value,
}: {
  label: string
  value: string
}) {
  return (
    <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:justify-between">
      <span className="text-xs font-semibold uppercase text-gray-400">
        {label}
      </span>

      <span className="break-all text-sm text-gray-700 sm:max-w-[65%] sm:text-right">
        {value}
      </span>
    </div>
  )
}


function StatCard({
  title,
  value,
  description,
}: {
  title: string
  value: number
  description: string
}) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
      <p className="text-sm font-medium text-gray-500">{title}</p>

      <h3 className="mt-3 text-3xl font-bold text-[#174D32]">
        {value}
      </h3>

      <p className="mt-2 text-xs text-gray-400">
        {description}
      </p>
    </div>
  )
}


function StatusBadge({ status }: { status: ReportStatus }) {
  const styles = {
    Pending: 'bg-yellow-50 text-yellow-700',
    Approved: 'bg-green-50 text-green-700',
    Rejected: 'bg-red-50 text-red-700',
  }

  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-semibold ${styles[status]}`}
    >
      {status}
    </span>
  )
}


export default AdminDashboard
