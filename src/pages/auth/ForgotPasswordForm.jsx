import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FaEnvelope, FaArrowLeft, FaCircleCheck, FaTriangleExclamation, FaArrowRight, FaShieldHalved } from 'react-icons/fa6'
import { useAuth } from '../../hooks/useAuth'

export default function ForgotPasswordForm() {
  const { resetPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!email.trim()) {
      setError('Please enter your email address')
      return
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email.trim())) {
      setError('Please enter a valid email address')
      return
    }

    setIsLoading(true)
    setError('')

    try {
      await resetPassword(email.trim())
      setIsSubmitted(true)
    } catch (error) {
      console.error('Password reset error:', error)

      let errorMessage = error.message || 'Failed to send reset email. Please try again.'

      if (error.code === 'auth/user-not-found') {
        errorMessage = 'No account found with this email address.'
      } else if (error.code === 'auth/invalid-email') {
        errorMessage = 'Please enter a valid email address.'
      } else if (error.code === 'auth/too-many-requests') {
        errorMessage = 'Too many requests. Please try again later.'
      }

      setError(errorMessage)
    } finally {
      setIsLoading(false)
    }
  }

  // Success state
  if (isSubmitted) {
    return (
      <div
        className="relative min-h-screen w-full overflow-x-hidden bg-slate-50 text-slate-900 flex flex-col justify-between"
        style={{
          backgroundImage: 'linear-gradient(135deg, rgba(255,255,255,0.88), rgba(255,255,255,0.4)), url("/images/unzaclinicposter.jpg")',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundAttachment: 'fixed'
        }}
      >
        <div className="fixed inset-0 bg-white/15 backdrop-blur-[2px] pointer-events-none" />

        <div className="relative z-10 mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-4 py-8">
          <div className="w-full overflow-hidden rounded-3xl border border-white/90 bg-white/95 p-6 sm:p-8 shadow-[0_20px_60px_rgba(15,23,42,0.12)] backdrop-blur-xl">
            <div className="text-center pb-4">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-cyan-50 text-cyan-600 border border-cyan-200/80 mb-4 shadow-xs">
                <FaCircleCheck className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 mb-2">
                Check Your Email
              </h2>
              <p className="text-sm text-slate-600">
                If an account with <strong className="text-slate-900 break-all">{email}</strong> exists, we've sent a password reset link.
              </p>
            </div>

            <div className="space-y-4 mt-2">
              <div className="rounded-2xl border border-cyan-200/80 bg-cyan-50/70 p-4 text-xs text-cyan-800 space-y-1.5">
                <div className="font-bold text-cyan-900">What to do next:</div>
                <div>• Check your inbox and spam/junk folder</div>
                <div>• Click the secure reset link in the message</div>
                <div>• Set your new password and sign in</div>
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSubmitted(false)}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition active:scale-[0.99]"
                >
                  <FaEnvelope className="h-4 w-4 text-cyan-600" />
                  <span>Resend Email</span>
                </button>
                <Link
                  to="/login"
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 text-sm font-bold text-white shadow-md shadow-cyan-600/20 hover:from-cyan-700 hover:to-sky-700 transition active:scale-[0.99]"
                >
                  <FaArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to Sign In</span>
                </Link>
              </div>
            </div>
          </div>
        </div>

        <footer className="relative z-10 w-full py-3 text-center text-[11px] text-slate-500">
          &copy; {new Date().getFullYear()} Campus Aid Clinic Management System.
        </footer>
      </div>
    )
  }

  // Main form
  return (
    <div
      className="relative min-h-screen w-full overflow-x-hidden bg-slate-50 text-slate-900 flex flex-col justify-between"
      style={{
        backgroundImage: 'linear-gradient(135deg, rgba(255,255,255,0.88), rgba(255,255,255,0.4)), url("/images/unzaclinicposter.jpg")',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed'
      }}
    >
      <div className="fixed inset-0 bg-white/15 backdrop-blur-[2px] pointer-events-none" />

      <div className="relative z-10 mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-4 py-8">
        <div className="w-full overflow-hidden rounded-3xl border border-white/90 bg-white/95 p-6 sm:p-8 shadow-[0_20px_60px_rgba(15,23,42,0.12)] backdrop-blur-xl">
          
          {/* Header */}
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="flex items-center gap-2 mb-1">
              <h1 className="flag-mask text-2xl font-black tracking-tight text-slate-900">
                Campus Aid
              </h1>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 mt-2">
              Forgot Your Password?
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 max-w-sm">
              Enter your registered email and we'll send you a secure link to reset your credentials.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-xs font-semibold text-slate-700 sm:text-sm">
                Email Address
              </label>
              <div className="relative flex items-center">
                <div className="pointer-events-none absolute left-3.5 flex items-center text-slate-400">
                  <FaEnvelope className="h-4 w-4 text-cyan-600/70" />
                </div>
                <input
                  id="email"
                  type="email"
                  inputMode="email"
                  autoCapitalize="none"
                  autoComplete="email"
                  placeholder="student@unza.zm or user@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-12 w-full rounded-xl border border-slate-300/90 bg-white pl-10 pr-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-4 focus:ring-cyan-500/10 transition shadow-xs"
                  disabled={isLoading}
                  required
                />
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-xs sm:text-sm text-red-700 shadow-xs">
                <FaTriangleExclamation className="h-4 w-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 via-cyan-600 to-sky-600 text-base font-bold text-white shadow-md shadow-cyan-600/25 transition-all hover:from-cyan-700 hover:to-sky-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:from-slate-300 disabled:to-slate-300 disabled:text-slate-500 disabled:shadow-none touch-manipulation"
            >
              {isLoading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>Sending reset link...</span>
                </>
              ) : (
                <>
                  <span>Send Reset Link</span>
                  <FaArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-700 hover:text-cyan-800 hover:underline transition"
            >
              <FaArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Sign In</span>
            </Link>
          </div>

          <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-slate-500">
            <FaShieldHalved className="h-3.5 w-3.5 text-cyan-600/80" />
            <span>Official Campus Aid Health Services • 256-Bit SSL Secured</span>
          </div>

        </div>
      </div>

      <footer className="relative z-10 w-full py-3 text-center text-[11px] text-slate-500">
        &copy; {new Date().getFullYear()} University of Zambia Health Services.
      </footer>
    </div>
  )
}
