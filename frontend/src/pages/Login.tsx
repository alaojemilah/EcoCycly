
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()

  const registrationMessage = (
    location.state as { message?: string } | null
  )?.message

  const [formData, setFormData] = useState({
    email: '',
    password: '',
  })

  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    })
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const result = await login(
        formData.email,
        formData.password
      )

      if (result.user.role === 'admin') {
        navigate('/admin/dashboard', { replace: true })
      } else {
        navigate('/resident/dashboard', { replace: true })
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Login failed. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7FAF7] px-5 py-12">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-lg md:p-10">

        <Link to="/" className="flex justify-center">
          <img
            src="/ecocycly-logo.png"
            alt="EcoCycly"
            className="h-16 w-auto"
          />
        </Link>

        <h1 className="mt-8 text-center text-3xl font-bold text-[#174D32]">
          Welcome Back
        </h1>

        <p className="mt-3 text-center text-gray-500">
          Sign in to continue your EcoCycly journey.
        </p>

        {registrationMessage && (
          <p className="mt-5 rounded-xl bg-green-50 p-3 text-sm text-green-700">
            {registrationMessage}
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">

          <div>
            <label className="mb-2 block font-medium">
              Email Address
            </label>

            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="Enter your email"
              className="w-full rounded-xl border border-gray-200 px-4 py-3 outline-none focus:border-green-700"
              required
            />
          </div>

          <div>
            <label className="mb-2 block font-medium">
              Password
            </label>

            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="Enter your password"
              className="w-full rounded-xl border border-gray-200 px-4 py-3 outline-none focus:border-green-700"
              required
            />
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#174D32] py-4 font-semibold text-white hover:bg-[#103923] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Signing In...' : 'Sign In'}
          </button>

        </form>

        <p className="mt-6 text-center text-sm text-gray-600">
          Don't have an account?{' '}
          <Link to="/register" className="font-bold text-green-800">
            Create Account
          </Link>
        </p>

        <Link
          to="/"
          className="mt-6 block text-center text-sm text-gray-500"
        >
          ← Back to Home
        </Link>

      </div>
    </div>
  )
}

export default Login
