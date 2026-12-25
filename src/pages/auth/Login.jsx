import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FaEye, FaEyeSlash, FaArrowRight, FaShieldHalved, FaEnvelope, FaLock, FaCircleCheck } from 'react-icons/fa6'
import toast from 'react-hot-toast'
import { useAuth } from '../../hooks/useAuth'
import { fetchUserRoleFromFirestore } from '../../utils/authUtils'
import { getRoleRoute } from '../../config/roles'

export default function Login() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!email || !password) {
      setError('Please enter your email and password.')
      return
    }

    setIsLoading(true)
    setError('')

    try {
      const user = await login(email, password)
      const userRole = await fetchUserRoleFromFirestore(user.uid)

      if (userRole) {
        navigate(getRoleRoute(userRole))
        return
      }

      // A verified Firebase user with no staffData/profile document is not a valid
      // routed account. Do not silently assume it is a student; that causes the
      // user to bounce between /student and /login with a null role.
      const message = user.email?.endsWith('@unza.zm')
        ? 'This staff account is not registered in the system yet. Please contact the administrator to recover it.'
        : 'Your account profile is incomplete or not yet approved. Please contact the administrator for access.'

      setError(message)
      setIsLoading(false)
      return
    } catch (error) {
      console.error('Login error:', error)

      if (error.code === 'auth/root-admin-forbidden') {
        setError('This is the reserved system administrator account. Please sign in with the configured root admin credentials.')
        setIsLoading(false)
        return
      }

      if (error.code === 'auth/email-not-verified') {
        toast.error('Please verify your email to log in. We\'ll send you a verification link.')
        navigate('/verify-email', {
          state: {
            email: error.email || email,
            fullName: error.fullName || 'User',
            isFromLogin: true
          }
        })
        setIsLoading(false)
        return
      }

      if (error.code === 'auth/not-approved') {
        setError('Your account is pending approval by an administrator. Please wait for approval.')
        setIsLoading(false)
        return
      }

      if (error.code === 'auth/account-not-registered') {
        setError('Your account profile is missing or incomplete. Please contact the administrator to recover the account.')
        setIsLoading(false)
        return
      }

      if (error.code === 'auth/first-login-password-reset') {
        navigate('/first-login-password-reset')
        setIsLoading(false)
        return
      }

      let errorMessage = 'Failed to sign in. Please try again.'

      if (error.code === 'auth/user-not-found') {
        errorMessage = 'No account found with this email address.'
      } else if (error.code === 'auth/wrong-password') {
        errorMessage = 'Incorrect password. Please try again.'
      } else if (error.code === 'auth/invalid-email') {
        errorMessage = 'Please enter a valid email address.'
      } else if (error.code === 'auth/user-disabled') {
        errorMessage = 'This account has been disabled.'
      } else if (error.message.includes('No document to update')) {
        errorMessage = 'Account setup incomplete. Please contact support.'
      }

      setError(errorMessage)
      setIsLoading(false)
    }
  }

  return (
    <div
      className="relative min-h-screen w-full overflow-x-hidden text-slate-900 flex flex-col justify-between"
      style={{
        backgroundImage: 'url("/images/happystudentslandingpage.jpg")',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed'
      }}
    >
      {/* Multi-layer cinematic overlay */}
      <div className="fixed inset-0 bg-gradient-to-br from-slate-950/75 via-cyan-950/50 to-sky-950/65 pointer-events-none" />
      <div className="fixed inset-0 bg-gradient-to-t from-slate-950/40 via-transparent to-transparent pointer-events-none" />
      {/* Neon accent borders */}
      <div className="pointer-events-none absolute inset-0 z-0 hidden lg:block">
        <div className="absolute inset-x-3 top-3 h-0.5 rounded-full bg-gradient-to-r from-cyan-500 via-sky-400 to-sky-500 opacity-60" />
        <div className="absolute inset-x-3 bottom-3 h-0.5 rounded-full bg-gradient-to-r from-cyan-500 via-sky-400 to-sky-500 opacity-60" />
        <div className="absolute inset-y-3 left-3 w-0.5 rounded-full bg-gradient-to-b from-cyan-500 via-sky-400 to-sky-500 opacity-60" />
        <div className="absolute inset-y-3 right-3 w-0.5 rounded-full bg-gradient-to-b from-cyan-500 via-sky-400 to-sky-500 opacity-60" />
      </div>


      {/* Main Container */}
      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-3 py-4 sm:px-6 sm:py-8 lg:py-12">
        <div className="w-full max-w-4xl overflow-hidden rounded-3xl border border-white/90 bg-white/85 shadow-[0_20px_60px_rgba(15,23,42,0.12)] backdrop-blur-xl lg:grid lg:grid-cols-[1.05fr_0.95fr]">
          
          {/* Left side - Desktop brand panel with campus photo and white overlay */}
          <div
            className="relative hidden overflow-hidden border-r border-slate-200/80 p-8 lg:flex lg:flex-col lg:justify-between"
            style={{ backgroundImage: "url('/images/students.jpg')", backgroundSize: 'cover', backgroundPosition: 'center' }}
          >
            {/* Thick white translucent overlay */}
            <div className="absolute inset-0 bg-white/90 backdrop-blur-[3px]" />
            <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />
            {/* Left green accent line */}
            <div className="absolute left-0 top-16 bottom-16 w-1 bg-gradient-to-b from-transparent via-[#0891b2] to-transparent rounded-r" />

            <div className="relative z-10">
              <div className="flex items-center gap-2 mb-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/90 text-[#0891b2] border border-cyan-300 shadow-2xs backdrop-blur-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0891b2] animate-pulse" />
                  Official Portal
                </span>
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#0891b2]">Campus Aid Clinic</span>
              </div>

              <h1 className="flag-mask login-brand-wordmark pointer-events-none select-none text-4xl font-black tracking-tight text-slate-900 drop-shadow-xs">
                Campus Aid
              </h1>

              <h2 className="mt-4 text-xl sm:text-2xl font-semibold leading-snug tracking-tight text-[#0891b2]">
                Welcome to your healthcare workspace
              </h2>
              <p className="mt-3 max-w-sm text-sm font-medium leading-relaxed text-slate-800">
                Seamless digital consultations, rapid queue tracking, and synchronized medical records for staff and students.
              </p>

              {/* Feature Highlights on Desktop */}
              <div className="mt-6 space-y-3 text-xs font-semibold text-[#0891b2]">
                <div className="flex items-center gap-2.5">
                  <FaCircleCheck className="h-4 w-4 text-[#0891b2] shrink-0" />
                  <span className="text-slate-800">Real-time appointment &amp; token management</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <FaCircleCheck className="h-4 w-4 text-[#0891b2] shrink-0" />
                  <span className="text-slate-800">Confidential mental buddy &amp; HIV counseling</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <FaCircleCheck className="h-4 w-4 text-[#0891b2] shrink-0" />
                  <span className="text-slate-800">Direct pharmacy &amp; lab diagnostic workflows</span>
                </div>
              </div>
            </div>

            {/* System Status Pill */}
            <div className="relative z-10 mt-8 rounded-2xl border border-cyan-200 bg-white/90 p-3.5 shadow-xs backdrop-blur-sm">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#0891b2]">System Status</div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0891b2]">
                  <span className="h-2 w-2 rounded-full bg-[#0891b2] shadow-[0_0_8px_rgba(8, 145, 178,0.6)] animate-pulse" />
                  Operational
                </span>
              </div>
            </div>
          </div>

          {/* Right side - Mobile-first & Desktop Login Form */}
          <div className="flex flex-col justify-center bg-white/95 p-5 sm:p-8 lg:p-10">
            
            {/* Mobile Header: Clean branding */}
            <div className="mb-5 flex flex-col items-center text-center lg:hidden">
              <div className="flex items-center justify-center mb-1">
                <h1 className="flag-mask text-2xl font-black tracking-tight text-slate-900">
                  Campus Aid
                </h1>
              </div>
              <p className="text-xs font-medium text-slate-500">Campus Aid Health Portal</p>
            </div>

            {/* Form Title & Greeting */}
            <div className="mb-5 text-center lg:text-left">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                Sign In
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600">
                Access your medical workspace and clinic services
              </p>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              
              {/* Email Input Field */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 sm:text-sm">
                  Email Address
                </label>
                <div className="relative flex items-center">
                  <div className="pointer-events-none absolute left-3.5 flex items-center text-slate-400">
                    <FaEnvelope className="h-4 w-4 text-cyan-600/70" />
                  </div>
                  <input
                    type="email"
                    inputMode="email"
                    autoCapitalize="none"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-12 w-full rounded-xl border border-slate-300/90 bg-white pl-10 pr-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-4 focus:ring-cyan-500/10 transition shadow-xs"
                    required
                  />
                </div>
              </div>

              {/* Password Input Field */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700 sm:text-sm">
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-cyan-700 hover:text-cyan-800 hover:underline py-0.5 transition"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative flex items-center">
                  <div className="pointer-events-none absolute left-3.5 flex items-center text-slate-400">
                    <FaLock className="h-4 w-4 text-cyan-600/70" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-12 w-full rounded-xl border border-slate-300/90 bg-white pl-10 pr-12 text-base text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-4 focus:ring-cyan-500/10 transition shadow-xs"
                    required
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:text-cyan-700 hover:bg-slate-100 transition active:scale-95"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <FaEyeSlash className="h-4 w-4" /> : <FaEye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Error Message */}
              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-xs sm:text-sm text-red-700 shadow-xs">
                  {error}
                </div>
              )}

              {/* Primary Submit Button: Executive Healthcare Formal CTA */}
              <button
                type="submit"
                disabled={isLoading}
                className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-800 text-sm sm:text-base font-semibold text-white transition-colors hover:bg-cyan-900 active:bg-cyan-950 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 touch-manipulation"
              >
                {isLoading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <FaArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </form>

            {/* Divider */}
            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-white px-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  New to Campus Aid?
                </span>
              </div>
            </div>

            {/* Secondary Action: Create Account */}
            <div>
              <Link
                to="/signup"
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:border-slate-400 active:bg-slate-100 touch-manipulation"
              >
                <FaShieldHalved className="h-4 w-4 text-cyan-700" />
                <span>Create New Account</span>
              </Link>
            </div>

            {/* Trust and Encryption badge footer on mobile */}
            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-center gap-2 text-[11px] text-slate-500">
              <FaShieldHalved className="h-3.5 w-3.5 text-cyan-600/80" />
              <span>Official Campus Aid Health Services • 256-Bit SSL Secured</span>
            </div>

          </div>
        </div>
      </div>

      {/* Subtle Mobile Page Footer */}
      <footer className="relative z-10 w-full py-3 text-center text-[11px] text-slate-500">
        &copy; {new Date().getFullYear()} Campus Aid Clinic Management System. All rights reserved.
      </footer>
    </div>
  )
}
