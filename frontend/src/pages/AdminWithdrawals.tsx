
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

type WithdrawalStatus = 'pending' | 'approved' | 'rejected' | 'paid'

interface WithdrawalRequest {
  withdrawal_id: string
  user_id: string
  resident_name: string
  resident_email: string
  resident_phone: string
  points_requested: number
  amount_naira: number
  bank_name: string
  account_name: string
  account_number: string
  status: WithdrawalStatus
  admin_note: string | null
  requested_at: string
  reviewed_at: string | null
}

import { API_URL } from '../services/api'

function AdminWithdrawals() {
  const navigate = useNavigate()
  const { accessToken } = useAuth()

  const [requests, setRequests] = useState<WithdrawalRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [selectedRequest, setSelectedRequest] =
    useState<WithdrawalRequest | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [adminNote, setAdminNote] = useState('')

  async function fetchRequests() {
    if (!accessToken) {
      setError('Your session has expired. Please log in again.')
      setLoading(false)
      return
    }

    try {
      const response = await fetch(
        `${API_URL}/withdrawals/admin/requests`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to load withdrawal requests.')
      }

      setRequests(data.requests || [])
      setError('')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load withdrawal requests.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchRequests()
  }, [accessToken])

  async function updateStatus(
    requestId: string,
    status: WithdrawalStatus
  ) {
    if (!accessToken) {
      setError('Please log in again.')
      return
    }

    const confirmation = window.confirm(
      `Are you sure you want to mark this request as ${status}?`
    )

    if (!confirmation) return

    setUpdatingId(requestId)
    setError('')

    try {
      const response = await fetch(
        `${API_URL}/withdrawals/admin/requests/${requestId}/status`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            status,
            admin_note: adminNote.trim() || null,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to update request.')
      }

      await fetchRequests()

      setSelectedRequest(null)
      setAdminNote('')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update withdrawal request.'
      )
    } finally {
      setUpdatingId(null)
    }
  }

  const filteredRequests = requests.filter((request) => {
    const searchText = search.toLowerCase()

    const matchesSearch =
      request.resident_name?.toLowerCase().includes(searchText) ||
      request.resident_email?.toLowerCase().includes(searchText) ||
      request.bank_name?.toLowerCase().includes(searchText) ||
      request.account_name?.toLowerCase().includes(searchText) ||
      request.withdrawal_id.toLowerCase().includes(searchText)

    const matchesFilter =
      filter === 'all' || request.status === filter

    return matchesSearch && matchesFilter
  })

  const pending = requests.filter(r => r.status === 'pending').length
  const approved = requests.filter(r => r.status === 'approved').length
  const rejected = requests.filter(r => r.status === 'rejected').length
  const paid = requests.filter(r => r.status === 'paid').length

  function formatMoney(amount: number) {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 0,
    }).format(amount)
  }

  return (
    <div className="min-h-screen bg-[#F7FAF7] p-5 md:p-8">

      <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            onClick={() => navigate('/admin/dashboard')}
            className="mb-3 text-sm font-semibold text-green-700 hover:underline"
          >
            ← Back to Admin Dashboard
          </button>

          <h1 className="text-2xl font-bold text-[#174D32]">
            Withdrawal Management
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Review and manage residents' withdrawal requests.
          </p>
        </div>

        <button
          onClick={() => {
            setLoading(true)
            fetchRequests()
          }}
          className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          Refresh Requests
        </button>
      </header>

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Statistics */}
      <section className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Pending" value={pending} />
        <StatCard title="Approved" value={approved} />
        <StatCard title="Rejected" value={rejected} />
        <StatCard title="Paid" value={paid} />
      </section>

      {/* Requests */}
      <section className="rounded-2xl bg-white p-5 shadow-sm md:p-7">

        <div className="mb-6">
          <h2 className="text-xl font-bold text-gray-800">
            Withdrawal Requests
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            {filteredRequests.length} requests found
          </p>
        </div>

        <div className="mb-6 flex flex-col gap-3 md:flex-row">
          <input
            type="text"
            placeholder="Search resident, email or bank..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full rounded-lg border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-700"
          />

          <select
            value={filter}
            onChange={e => setFilter(e.target.value)}
            className="rounded-lg border border-gray-200 px-4 py-3 text-sm md:w-52"
          >
            <option value="all">All Requests</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="paid">Paid</option>
          </select>
        </div>

        {loading ? (
          <div className="py-16 text-center text-gray-500">
            Loading withdrawal requests...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-b bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-4 py-4">Resident</th>
                  <th className="px-4 py-4">Points</th>
                  <th className="px-4 py-4">Amount</th>
                  <th className="px-4 py-4">Bank</th>
                  <th className="px-4 py-4">Date</th>
                  <th className="px-4 py-4">Status</th>
                  <th className="px-4 py-4">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {filteredRequests.map(request => (
                  <tr key={request.withdrawal_id}>
                    <td className="px-4 py-4">
                      <p className="font-semibold text-gray-800">
                        {request.resident_name || 'Unknown Resident'}
                      </p>
                      <p className="text-xs text-gray-500">
                        {request.resident_email}
                      </p>
                    </td>

                    <td className="px-4 py-4">
                      {request.points_requested.toLocaleString()}
                    </td>

                    <td className="px-4 py-4 font-semibold text-[#174D32]">
                      {formatMoney(Number(request.amount_naira))}
                    </td>

                    <td className="px-4 py-4 text-gray-600">
                      {request.bank_name}
                    </td>

                    <td className="px-4 py-4 text-gray-500">
                      {new Date(request.requested_at).toLocaleDateString('en-NG')}
                    </td>

                    <td className="px-4 py-4">
                      <StatusBadge status={request.status} />
                    </td>

                    <td className="px-4 py-4">
                      <button
                        onClick={() => {
                          setSelectedRequest(request)
                          setAdminNote(request.admin_note || '')
                        }}
                        className="rounded-md bg-green-50 px-3 py-2 text-xs font-semibold text-green-800 hover:bg-green-100"
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                ))}

                {filteredRequests.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-gray-500">
                      No withdrawal requests found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Request Details */}
      {selectedRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">

            <div className="mb-6 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase text-green-700">
                  Withdrawal Request
                </p>
                <h2 className="mt-1 text-xl font-bold text-[#174D32]">
                  Request Details
                </h2>
              </div>

              <button
                onClick={() => setSelectedRequest(null)}
                className="rounded-lg bg-gray-100 px-3 py-2 text-sm"
              >
                Close
              </button>
            </div>

            <div className="mb-5 rounded-xl bg-gray-50 p-5">
              <Detail label="Resident" value={selectedRequest.resident_name} />
              <Detail label="Email" value={selectedRequest.resident_email} />
              <Detail label="Phone" value={selectedRequest.resident_phone || 'Not provided'} />
              <Detail label="Points Requested" value={selectedRequest.points_requested.toLocaleString()} />
              <Detail label="Amount" value={formatMoney(Number(selectedRequest.amount_naira))} />
              <Detail label="Bank" value={selectedRequest.bank_name} />
              <Detail label="Account Name" value={selectedRequest.account_name} />
              <Detail label="Account Number" value={selectedRequest.account_number} />
              <Detail
                label="Date Requested"
                value={new Date(selectedRequest.requested_at).toLocaleString('en-NG')}
              />
              <Detail label="Current Status" value={selectedRequest.status.toUpperCase()} />
            </div>

            {selectedRequest.status === 'pending' && (
              <div className="mb-5">
                <label className="mb-2 block text-sm font-semibold text-gray-700">
                  Admin Note (Optional)
                </label>
                <textarea
                  value={adminNote}
                  onChange={e => setAdminNote(e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Add a note about this request..."
                  className="w-full rounded-lg border border-gray-200 p-3 text-sm outline-none focus:border-green-700"
                />
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-3">
              {selectedRequest.status === 'pending' && (
                <>
                  <button
                    onClick={() => updateStatus(selectedRequest.withdrawal_id, 'rejected')}
                    disabled={updatingId === selectedRequest.withdrawal_id}
                    className="rounded-lg border border-red-200 px-4 py-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    Reject
                  </button>

                  <button
                    onClick={() => updateStatus(selectedRequest.withdrawal_id, 'approved')}
                    disabled={updatingId === selectedRequest.withdrawal_id}
                    className="rounded-lg bg-[#174D32] px-4 py-3 text-sm font-semibold text-white hover:bg-[#103B25] disabled:opacity-50"
                  >
                    Approve Request
                  </button>
                </>
              )}

              {selectedRequest.status === 'approved' && (
                <button
                  onClick={() => updateStatus(selectedRequest.withdrawal_id, 'paid')}
                  disabled={updatingId === selectedRequest.withdrawal_id}
                  className="rounded-lg bg-[#174D32] px-5 py-3 text-sm font-semibold text-white hover:bg-[#103B25] disabled:opacity-50"
                >
                  Mark as Paid
                </button>
              )}
            </div>

            {updatingId === selectedRequest.withdrawal_id && (
              <p className="mt-3 text-right text-xs text-gray-500">
                Updating request...
              </p>
            )}
          </div>
        </div>
      )}

    </div>
  )
}

function StatCard({ title, value }: { title: string; value: number }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
      <p className="text-sm text-gray-500">{title} Requests</p>
      <h3 className="mt-3 text-3xl font-bold text-[#174D32]">{value}</h3>
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:justify-between">
      <span className="text-xs font-semibold uppercase text-gray-400">{label}</span>
      <span className="break-all text-sm text-gray-700 sm:max-w-[65%] sm:text-right">
        {value || 'Not provided'}
      </span>
    </div>
  )
}

function StatusBadge({ status }: { status: WithdrawalStatus }) {
  const styles: Record<WithdrawalStatus, string> = {
    pending: 'bg-yellow-50 text-yellow-700',
    approved: 'bg-green-50 text-green-700',
    rejected: 'bg-red-50 text-red-700',
    paid: 'bg-blue-50 text-blue-700',
  }

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${styles[status]}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  )
}

export default AdminWithdrawals
