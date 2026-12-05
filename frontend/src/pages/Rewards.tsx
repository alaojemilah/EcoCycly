
import { useEffect, useState } from 'react'
import DashboardLayout from '../layouts/DashboardLayout'

import { API_URL } from '../services/api'

interface RewardHistory {
  submission_id: string
  reference_code: number
  estimated_points: number
  awarded_points: number
  status: string
  submitted_at: string
  verified_at?: string | null
}

interface RewardsData {
  accumulated_cash_value: number
  approved_points: number
  pending_points: number
  approved_submissions: number
  total_submissions: number
  minimum_withdrawal_points: number
  can_withdraw: boolean
  points_to_withdraw: number
  history: RewardHistory[]
}

interface WithdrawalSummary {
  approved_points: number
  reserved_points: number
  available_points: number
  available_cash_value: number
  minimum_withdrawal_points: number
  can_withdraw: boolean
  points_needed: number
}

interface WithdrawalHistory {
  withdrawal_id: string
  points_requested: number
  amount_naira: number
  bank_name: string
  account_name: string
  status: string
  admin_note?: string | null
  requested_at: string
  reviewed_at?: string | null
}

function Rewards() {
  const [rewards, setRewards] = useState<RewardsData | null>(null)
  const [withdrawalSummary, setWithdrawalSummary] =
    useState<WithdrawalSummary | null>(null)

  const [withdrawalHistory, setWithdrawalHistory] =
    useState<WithdrawalHistory[]>([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [showWithdrawalForm, setShowWithdrawalForm] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [points, setPoints] = useState('')
  const [bankName, setBankName] = useState('')
  const [accountName, setAccountName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')

  const amountNaira = Number(points || 0)

  const getToken = () => {
    const savedAuth = localStorage.getItem('ecocycly_auth')

    if (!savedAuth) {
      throw new Error('Please log in again to continue.')
    }

    const auth = JSON.parse(savedAuth)

    if (!auth.access_token) {
      throw new Error('Your login session is invalid. Please log in again.')
    }

    return auth.access_token
  }

  const fetchWithdrawalData = async (token: string) => {
    const headers = {
      Authorization: `Bearer ${token}`,
    }

    const [summaryResponse, historyResponse] = await Promise.all([
      fetch(`${API_URL}/withdrawals/summary`, { headers }),
      fetch(`${API_URL}/withdrawals/my-requests`, { headers }),
    ])

    if (!summaryResponse.ok || !historyResponse.ok) {
      throw new Error('Unable to load your withdrawal information.')
    }

    const summaryData = await summaryResponse.json()
    const historyData = await historyResponse.json()

    setWithdrawalSummary(summaryData)
    setWithdrawalHistory(historyData.requests || [])
  }

  const fetchAllData = async () => {
    try {
      setLoading(true)
      setError('')

      const token = getToken()

      const response = await fetch(`${API_URL}/rewards/my-rewards`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) {
        throw new Error('Unable to load your rewards.')
      }

      const data = await response.json()
      setRewards(data)

      await fetchWithdrawalData(token)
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

  useEffect(() => {
    fetchAllData()
  }, [])

  const handleWithdrawal = () => {
    setFormError('')
    setSuccessMessage('')

    if (!withdrawalSummary?.can_withdraw) {
      setShowWithdrawalForm(false)
      setFormError(
        `You need ${withdrawalSummary?.points_needed ?? 300} more approved points before you can withdraw.`
      )
      return
    }

    setShowWithdrawalForm(true)
  }

  const submitWithdrawal = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    setFormError('')
    setSuccessMessage('')

    if (!withdrawalSummary?.can_withdraw) {
      setFormError('You are not eligible to withdraw yet.')
      return
    }

    const requestedPoints = Number(points)

    if (
      !Number.isInteger(requestedPoints) ||
      requestedPoints < 300
    ) {
      setFormError('Enter at least 300 points.')
      return
    }

    if (requestedPoints > withdrawalSummary.available_points) {
      setFormError('You cannot withdraw more than your available points.')
      return
    }

    if (!bankName.trim() || !accountName.trim() || !accountNumber.trim()) {
      setFormError('Please complete all your bank details.')
      return
    }

    try {
      setSubmitting(true)

      const token = getToken()

      const response = await fetch(`${API_URL}/withdrawals/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          points_requested: requestedPoints,
          bank_name: bankName.trim(),
          account_name: accountName.trim(),
          account_number: accountNumber.trim(),
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to submit withdrawal request.')
      }

      setSuccessMessage(
        `Your withdrawal request has been submitted successfully. Reference: ${data.withdrawal_id}`
      )

      setPoints('')
      setBankName('')
      setAccountName('')
      setAccountNumber('')
      setShowWithdrawalForm(false)

      await fetchAllData()
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  const getStatusStyle = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'approved':
        return 'bg-green-100 text-green-700'
      case 'paid':
        return 'bg-blue-100 text-blue-700'
      case 'rejected':
        return 'bg-red-100 text-red-700'
      default:
        return 'bg-yellow-100 text-yellow-700'
    }
  }

  const formatNaira = (amount: number) =>
    `₦${Number(amount || 0).toLocaleString()}`

  return (
    <DashboardLayout>
      <div>
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-[#174D32] md:text-3xl">
            My Rewards
          </h1>
          <p className="mt-2 text-gray-600">
            Track your recycling points and cash rewards.
          </p>
        </div>

        {loading ? (
          <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
            Loading your rewards...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700">
            {error}
            <button
              onClick={fetchAllData}
              className="ml-3 font-semibold underline"
            >
              Try again
            </button>
          </div>
        ) : rewards && withdrawalSummary ? (
          <>
            {/* REWARDS OVERVIEW */}
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-2xl bg-[#174D32] p-6 text-white shadow-sm">
                <p className="text-sm text-green-100">
                  Accumulated Cash Value
                </p>
                <h2 className="mt-3 text-3xl font-bold">
                  {formatNaira(rewards.accumulated_cash_value)}
                </h2>
                <p className="mt-2 text-xs text-green-100">
                  Your approved recycling rewards
                </p>
              </div>

              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <p className="text-sm text-gray-500">Pending Points</p>
                <h2 className="mt-3 text-3xl font-bold text-yellow-600">
                  {rewards.pending_points.toLocaleString()}
                </h2>
                <p className="mt-2 text-xs text-gray-400">
                  Awaiting verification
                </p>
              </div>

              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <p className="text-sm text-gray-500">Approved Points</p>
                <h2 className="mt-3 text-3xl font-bold text-[#174D32]">
                  {rewards.approved_points.toLocaleString()}
                </h2>
                <p className="mt-2 text-xs text-gray-400">
                  Verified recycling points
                </p>
              </div>

              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <p className="text-sm text-gray-500">Total Submissions</p>
                <h2 className="mt-3 text-3xl font-bold text-[#174D32]">
                  {rewards.total_submissions}
                </h2>
                <p className="mt-2 text-xs text-gray-400">
                  All recycling submissions
                </p>
              </div>
            </div>

            {/* WITHDRAWAL OVERVIEW */}
            <div className="mt-8 rounded-2xl bg-white p-6 shadow-sm">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-bold text-[#174D32]">
                    Cash Withdrawal
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    Minimum withdrawal: {formatNaira(
                      withdrawalSummary.minimum_withdrawal_points
                    )}
                  </p>
                </div>

                <button
                  onClick={handleWithdrawal}
                  className="rounded-xl bg-[#174D32] px-6 py-3 font-semibold text-white transition hover:bg-[#103923]"
                >
                  Request Withdrawal
                </button>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl bg-[#F7FAF7] p-4">
                  <p className="text-sm text-gray-500">Available Points</p>
                  <p className="mt-2 text-2xl font-bold text-[#174D32]">
                    {withdrawalSummary.available_points.toLocaleString()}
                  </p>
                </div>

                <div className="rounded-xl bg-[#F7FAF7] p-4">
                  <p className="text-sm text-gray-500">Available Cash</p>
                  <p className="mt-2 text-2xl font-bold text-[#174D32]">
                    {formatNaira(withdrawalSummary.available_cash_value)}
                  </p>
                </div>

                <div className="rounded-xl bg-[#F7FAF7] p-4">
                  <p className="text-sm text-gray-500">Points Reserved</p>
                  <p className="mt-2 text-2xl font-bold text-yellow-600">
                    {withdrawalSummary.reserved_points.toLocaleString()}
                  </p>
                </div>
              </div>

              {formError && !showWithdrawalForm && (
                <div className="mt-5 rounded-xl border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800">
                  {formError}
                </div>
              )}

              {successMessage && (
                <div className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
                  {successMessage}
                </div>
              )}

              {/* WITHDRAWAL FORM */}
              {showWithdrawalForm && (
                <form
                  onSubmit={submitWithdrawal}
                  className="mt-6 rounded-2xl border border-gray-100 p-5"
                >
                  <h3 className="text-lg font-bold text-[#174D32]">
                    Withdrawal Details
                  </h3>

                  <p className="mt-1 text-sm text-gray-500">
                    Enter the bank account where you want your reward sent.
                  </p>

                  <div className="mt-5 grid gap-5 sm:grid-cols-2">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-gray-700">
                        Bank Name
                      </label>
                      <input
                        type="text"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="Enter bank name"
                        required
                        className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-[#174D32]"
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-medium text-gray-700">
                        Account Name
                      </label>
                      <input
                        type="text"
                        value={accountName}
                        onChange={(e) => setAccountName(e.target.value)}
                        placeholder="Enter account name"
                        required
                        className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-[#174D32]"
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-medium text-gray-700">
                        Account Number
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={accountNumber}
                        onChange={(e) =>
                          setAccountNumber(e.target.value.replace(/\D/g, ''))
                        }
                        placeholder="Enter account number"
                        maxLength={20}
                        required
                        className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-[#174D32]"
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-medium text-gray-700">
                        Points to Withdraw
                      </label>
                      <input
                        type="number"
                        min={withdrawalSummary.minimum_withdrawal_points}
                        max={withdrawalSummary.available_points}
                        step={1}
                        value={points}
                        onChange={(e) => setPoints(e.target.value)}
                        placeholder="Enter points"
                        required
                        className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-[#174D32]"
                      />
                    </div>
                  </div>

                  <div className="mt-5 rounded-xl bg-[#F0F7F1] p-4">
                    <p className="text-sm text-gray-600">
                      Estimated withdrawal amount
                    </p>
                    <p className="mt-1 text-2xl font-bold text-[#174D32]">
                      {formatNaira(amountNaira)}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      1 point = ₦1
                    </p>
                  </div>

                  {formError && (
                    <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      {formError}
                    </div>
                  )}

                  <div className="mt-6 flex flex-wrap gap-3">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-xl bg-[#174D32] px-6 py-3 font-semibold text-white transition hover:bg-[#103923] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting ? 'Submitting...' : 'Submit Request'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowWithdrawalForm(false)
                        setFormError('')
                      }}
                      className="rounded-xl border border-gray-300 px-6 py-3 font-semibold text-gray-600 hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* REWARDS HISTORY */}
            <div className="mt-10">
              <h2 className="mb-5 text-xl font-bold text-[#174D32]">
                Rewards History
              </h2>

              {rewards.history.length === 0 ? (
                <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
                  <h3 className="font-semibold text-gray-800">
                    No rewards history yet
                  </h3>
                  <p className="mt-2 text-sm text-gray-500">
                    Your recycling submissions and earned points will appear here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-gray-600">
                      <tr>
                        <th className="px-5 py-4">Reference</th>
                        <th className="px-5 py-4">Date</th>
                        <th className="px-5 py-4">Estimated Points</th>
                        <th className="px-5 py-4">Awarded Points</th>
                        <th className="px-5 py-4">Status</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-100">
                      {rewards.history.map((item) => (
                        <tr key={item.submission_id}>
                          <td className="px-5 py-4 font-medium text-gray-800">
                            {item.reference_code || item.submission_id.slice(0, 8)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 text-gray-600">
                            {new Date(item.submitted_at).toLocaleDateString()}
                          </td>
                          <td className="px-5 py-4 text-gray-600">
                            {item.estimated_points}
                          </td>
                          <td className="px-5 py-4 font-semibold text-[#174D32]">
                            {item.awarded_points}
                          </td>
                          <td className="px-5 py-4">
                            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(item.status)}`}>
                              {item.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* WITHDRAWAL HISTORY */}
            <div className="mt-10">
              <h2 className="mb-5 text-xl font-bold text-[#174D32]">
                Withdrawal History
              </h2>

              {withdrawalHistory.length === 0 ? (
                <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
                  <h3 className="font-semibold text-gray-800">
                    No withdrawal requests yet
                  </h3>
                  <p className="mt-2 text-sm text-gray-500">
                    Your withdrawal requests will appear here after submission.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-gray-600">
                      <tr>
                        <th className="px-5 py-4">Date</th>
                        <th className="px-5 py-4">Points</th>
                        <th className="px-5 py-4">Amount</th>
                        <th className="px-5 py-4">Bank</th>
                        <th className="px-5 py-4">Status</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-100">
                      {withdrawalHistory.map((item) => (
                        <tr key={item.withdrawal_id}>
                          <td className="whitespace-nowrap px-5 py-4 text-gray-600">
                            {new Date(item.requested_at).toLocaleDateString()}
                          </td>
                          <td className="px-5 py-4 text-gray-600">
                            {item.points_requested.toLocaleString()}
                          </td>
                          <td className="px-5 py-4 font-semibold text-[#174D32]">
                            {formatNaira(item.amount_naira)}
                          </td>
                          <td className="px-5 py-4 text-gray-600">
                            {item.bank_name}
                          </td>
                          <td className="px-5 py-4">
                            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(item.status)}`}>
                              {item.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>
    </DashboardLayout>
  )
}

export default Rewards
