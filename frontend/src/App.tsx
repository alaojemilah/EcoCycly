
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'

import ProtectedRoute from './components/ProtectedRoute'

import Login from './pages/Login'
import Register from './pages/Register'
import ResidentDashboard from './pages/ResidentDashboard'
import AdminDashboard from './pages/AdminDashboard'
import AdminWithdrawals from './pages/AdminWithdrawals'
import MySubmissions from './pages/MySubmissions'
import Rewards from './pages/Rewards'
import ReportWaste from './pages/ReportWaste'
import Recycling from './pages/Recycling'

function HomePage() {
  return (
    <div className="min-h-screen bg-white text-gray-800">

      {/* Navigation */}
      <nav className="flex items-center justify-between px-6 md:px-16 py-5 bg-white shadow-sm">
        <Link to="/">
          <img
            src="/ecocycly-logo.png"
            alt="EcoCycly"
            className="h-14 w-auto object-contain"
          />
        </Link>

        <div className="flex items-center gap-3">
          <Link
            to="/login"
            className="px-5 py-2 text-[#174D32] font-semibold hover:text-green-700"
          >
            Login
          </Link>

          <Link
            to="/register"
            className="bg-[#174D32] text-white px-5 py-3 rounded-lg font-semibold hover:bg-green-800"
          >
            Get Started
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="bg-gradient-to-br from-[#F0F7F1] to-white px-6 md:px-16 py-20 md:py-28">
        <div className="max-w-7xl mx-auto grid md:grid-cols-2 gap-12 items-center">

          <div>
            <p className="text-[#26834A] font-bold uppercase tracking-widest mb-4">
              Welcome to EcoCycly
            </p>

            <h1 className="text-4xl md:text-6xl font-extrabold text-[#174D32] leading-tight">
              A Cleaner Kwara Starts With You
            </h1>

            <p className="text-2xl md:text-3xl font-bold text-[#26834A] mt-5">
              Turn Your Waste Into Worth.
            </p>

            <p className="text-gray-600 text-lg leading-relaxed mt-6 max-w-xl">
              EcoCycly makes waste management smarter and more rewarding.
              Report waste, participate in recycling and earn rewards while
              helping create a cleaner environment.
            </p>

            <div className="flex flex-wrap gap-4 mt-9">
              <Link
                to="/register"
                className="bg-[#174D32] text-white px-7 py-4 rounded-lg font-bold hover:bg-green-800"
              >
                Get Started
              </Link>

              <Link
                to="/login"
                className="border-2 border-[#174D32] text-[#174D32] px-7 py-4 rounded-lg font-bold hover:bg-green-50"
              >
                Login to Your Account
              </Link>
            </div>
          </div>

          <div className="bg-[#174D32] rounded-3xl p-8 md:p-12 text-white shadow-xl">
            <div className="text-7xl mb-6 text-center">♻️</div>

            <h2 className="text-3xl font-bold text-center">
              Waste Is Not the End.
            </h2>

            <p className="text-green-100 text-center mt-4 text-lg leading-relaxed">
              It is an opportunity to create value, protect our environment
              and build a sustainable future.
            </p>

            <div className="grid grid-cols-3 gap-3 mt-10 text-center">
              <div className="bg-white/10 rounded-xl p-4">
                <p className="text-2xl font-bold">01</p>
                <p className="text-sm mt-2">Report</p>
              </div>

              <div className="bg-white/10 rounded-xl p-4">
                <p className="text-2xl font-bold">02</p>
                <p className="text-sm mt-2">Recycle</p>
              </div>

              <div className="bg-white/10 rounded-xl p-4">
                <p className="text-2xl font-bold">03</p>
                <p className="text-sm mt-2">Earn</p>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* About Section */}
      <section className="px-6 md:px-16 py-20">
        <div className="max-w-5xl mx-auto text-center">
          <p className="text-[#26834A] font-bold uppercase tracking-widest">
            About EcoCycly
          </p>

          <h2 className="text-3xl md:text-4xl font-extrabold text-[#174D32] mt-3">
            Making Waste Management Work for Everyone
          </h2>

          <p className="text-gray-600 text-lg leading-relaxed mt-6">
            EcoCycly is a smart waste management and recycling platform
            designed to encourage responsible waste disposal, improve
            recycling participation and reward residents for taking
            environmental action.
          </p>

          <p className="text-gray-600 text-lg leading-relaxed mt-4">
            By connecting residents, waste reporting and recycling rewards,
            EcoCycly is working towards cleaner communities and a more
            sustainable Kwara State.
          </p>
        </div>
      </section>

      {/* How It Works */}
      <section className="bg-[#F4F8F4] px-6 md:px-16 py-20">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <p className="text-[#26834A] font-bold uppercase tracking-widest">
              Simple Process
            </p>

            <h2 className="text-3xl md:text-4xl font-extrabold text-[#174D32] mt-3">
              How It Works
            </h2>

            <p className="text-gray-600 mt-4">
              Take a few simple steps towards a cleaner environment.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">

            <div className="bg-white p-8 rounded-2xl shadow-sm">
              <div className="text-4xl mb-5">📍</div>
              <h3 className="text-xl font-bold text-[#174D32]">
                Report Waste
              </h3>
              <p className="text-gray-600 mt-3 leading-relaxed">
                Identify and report waste around your community to encourage
                proper waste management and collection.
              </p>
            </div>

            <div className="bg-white p-8 rounded-2xl shadow-sm">
              <div className="text-4xl mb-5">♻️</div>
              <h3 className="text-xl font-bold text-[#174D32]">
                Identify & Recycle
              </h3>
              <p className="text-gray-600 mt-3 leading-relaxed">
                Participate in recycling by submitting recyclable materials
                for verification and processing.
              </p>
            </div>

            <div className="bg-white p-8 rounded-2xl shadow-sm">
              <div className="text-4xl mb-5">🎁</div>
              <h3 className="text-xl font-bold text-[#174D32]">
                Earn Rewards
              </h3>
              <p className="text-gray-600 mt-3 leading-relaxed">
                Earn points from approved recyclable submissions and track
                your rewards through your resident dashboard.
              </p>
            </div>

          </div>
        </div>
      </section>

      {/* Waste2Earn Section */}
      <section className="px-6 md:px-16 py-20">
        <div className="max-w-6xl mx-auto bg-[#174D32] rounded-3xl p-9 md:p-16 text-white text-center">
          <p className="text-green-200 font-bold uppercase tracking-widest">
            Waste2Earn
          </p>

          <h2 className="text-3xl md:text-5xl font-extrabold mt-4">
            Your Waste Has Value.
          </h2>

          <p className="text-green-100 text-lg max-w-2xl mx-auto mt-6 leading-relaxed">
            Turn recyclable waste into rewards. Submit your recyclable
            materials, get them verified and earn points that contribute
            towards your withdrawal balance.
          </p>

          <Link
            to="/register"
            className="inline-block mt-9 bg-white text-[#174D32] px-8 py-4 rounded-lg font-bold hover:bg-green-100"
          >
            Start Earning
          </Link>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-[#F0F7F1] px-6 py-20 text-center">
        <h2 className="text-3xl md:text-4xl font-extrabold text-[#174D32]">
          Be Part of a Cleaner Tomorrow.
        </h2>

        <p className="text-gray-600 mt-5 text-lg">
          Join EcoCycly and make every action count.
        </p>

        <Link
          to="/register"
          className="inline-block mt-8 bg-[#174D32] text-white px-8 py-4 rounded-lg font-bold hover:bg-green-800"
        >
          Join EcoCycly Today
        </Link>
      </section>

      {/* Footer */}
      <footer className="bg-[#123B27] text-white px-6 md:px-16 py-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-5">
          <img
            src="/ecocycly-logo.png"
            alt="EcoCycly"
            className="h-12 w-auto object-contain"
          />

          <p className="text-green-100 text-sm text-center">
            Building cleaner communities, one action at a time.
          </p>

          <p className="text-green-100 text-sm">
            © {new Date().getFullYear()} EcoCycly
          </p>
        </div>
      </footer>

    </div>
  )
}

function App() {
  return (
    <BrowserRouter>
      <Routes>

        {/* Public pages */}
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Resident pages */}
        <Route element={<ProtectedRoute allowedRole="user" />}>
          <Route
            path="/resident/dashboard"
            element={<ResidentDashboard />}
          />

          <Route
            path="/resident/submissions"
            element={<MySubmissions />}
          />

          <Route
            path="/resident/rewards"
            element={<Rewards />}
          />

          <Route
            path="/resident/report-waste"
            element={<ReportWaste />}
          />

          <Route
            path="/resident/recycling"
            element={<Recycling />}
          />
        </Route>

        {/* Admin pages */}
        <Route element={<ProtectedRoute allowedRole="admin" />}>
          <Route
            path="/admin/dashboard"
            element={<AdminDashboard />}
          />

          <Route
            path="/admin/withdrawals"
            element={<AdminWithdrawals />}
          />
        </Route>

      </Routes>
    </BrowserRouter>
  )
}

export default App
