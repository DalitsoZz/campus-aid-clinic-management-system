import { useState, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { FaEnvelope, FaCircleCheck, FaArrowRight, FaStar, FaUserDoctor, FaBellConcierge, FaClock, FaShieldHalved, FaArrowsRotate } from 'react-icons/fa6'
import { useAuth } from '../../hooks/useAuth'
import { fetchUserRoleFromFirestore } from '../../utils/authUtils'
import toast from 'react-hot-toast'
import HeaderBanner from '../../components/HeaderBanner'

export default function VerifyEmail() {
  const location = useLocation()
  const navigate = useNavigate()
  const { currentUser, resendVerificationEmail } = useAuth()
  const [countdown, setCountdown] = useState(20)
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [isChecking, setIsChecking] = useState(false)

  // Get data from signup form or login redirect
  const { role, email, fullName, isFromLogin } = location.state || { role: 'student', email: 'user@example.com', fullName: 'User', isFromLogin: false }

  const roleMeta = {
    doctor: { title: 'Doctor', icon: FaUserDoctor, color: 'blue' },
    receptionist: { title: 'Receptionist', icon: FaBellConcierge, color: 'cyan' }
  }

  const currentRole = roleMeta[role] || { title: 'Staff', icon: FaUserDoctor, color: 'blue' }
  const IconComponent = currentRole.icon

  useEffect(() => {
    // Countdown timer
    const timer = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          setIsRedirecting(true)
          setTimeout(() => navigate('/login'), 1000)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [navigate])

  const handleManualRedirect = () => {
    setIsRedirecting(true)
    setTimeout(() => navigate('/login'), 500)
  }

  const handleResendEmail = async () => {
    setIsResending(true)
    try {
      await resendVerificationEmail()
      toast.success('Verification email resent successfully! Please check your inbox.')
    } catch (error) {
      console.error('Error resending email:', error)
      toast.error(error.message || 'Failed to resend verification email.')
    } finally {
      setIsResending(false)
    }
  }

  const handleCheckStatus = async () => {
    if (!currentUser) {
      toast.error('Session expired or user not found. Please log in again.')
      navigate('/login')
      return
    }

    setIsChecking(true)
    try {
      await currentUser.reload()

      if (currentUser.emailVerified) {
        toast.success('Email verified successfully! Redirecting to dashboard...')

        let targetRole = role
        if (!location.state || !location.state.role) {
          const fetchedRole = await fetchUserRoleFromFirestore(currentUser.uid)
          if (fetchedRole) {
            targetRole = fetchedRole
          }
        }

        setTimeout(() => {
          if (targetRole === 'doctor') {
            navigate('/doctor')
          } else if (targetRole === 'receptionist') {
            navigate('/receptionist')
          } else if (targetRole === 'nurse') {
            navigate('/nurse')
          } else if (targetRole === 'student') {
            navigate('/student')
          } else if (targetRole === 'admin') {
            navigate('/admin')
          } else {
            navigate('/')
          }
        }, 1500)
      } else {
        toast.error('Email is still not verified. Please check your inbox and click the verification link.')
      }
    } catch (error) {
      console.error('Error checking verification status:', error)
      toast.error(error.message || 'Failed to check verification status. Please try again.')
    } finally {
      setIsChecking(false)
    }
  }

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

      {/* Main Content */}
      <div className="relative z-10 mx-auto flex w-full max-w-lg flex-1 items-center justify-center px-4 py-8">
        <div className="w-full">
          <HeaderBanner
            title={isFromLogin ? "Verify Your Email" : "Verify Your Email"}
            subtitle={isFromLogin ? "Confirm your email to access your account" : "We've sent a verification link to your email"}
            icon={FaEnvelope}
          />

          {/* Main Card */}
          <div className="overflow-hidden rounded-3xl border border-white/90 bg-white/95 p-5 sm:p-8 shadow-[0_20px_60px_rgba(15,23,42,0.12)] backdrop-blur-xl">
            {/* Success Icon */}
            <div className="text-center mb-6">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-cyan-50 text-cyan-600 border border-cyan-200/80 mb-3 shadow-xs">
                <FaEnvelope className="h-8 w-8" />
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-1">
                {isFromLogin ? 'Email Verification Required' : 'Account Created!'}
              </h2>
              <p className="text-slate-600 text-xs sm:text-sm">
                {isFromLogin ? 'Please verify your email to log in' : `Welcome, ${fullName}`}
              </p>
            </div>

            {/* Email & Role Display */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 mb-4 text-center">
              <p className="text-[10px] uppercase tracking-widest text-slate-500 mb-1">Verification sent to</p>
              <p className="text-sm sm:text-base font-bold text-slate-900 break-all">{email || 'your email'}</p>
              {!isFromLogin && (
                <div className="flex items-center justify-center gap-2 pt-3 mt-3 border-t border-slate-200/80">
                  <div className="h-8 w-8 bg-cyan-100/70 rounded-lg flex items-center justify-center text-cyan-700">
                    <IconComponent className="h-4 w-4" />
                  </div>
                  <span className="text-xs sm:text-sm font-semibold text-slate-800">
                    {currentRole.title}
                  </span>
                </div>
              )}
            </div>

            {/* Countdown Timer */}
            <div className="rounded-2xl border border-cyan-200/80 bg-cyan-50/60 p-4 mb-5 text-center">
              <div className="flex items-center justify-center gap-2 mb-1 text-cyan-800 text-xs font-semibold">
                <FaClock className="h-3.5 w-3.5 text-cyan-600" />
                <span>Auto-redirect in</span>
              </div>
              <div className="text-3xl font-extrabold text-cyan-700">
                {countdown}s
              </div>
              <p className="text-slate-500 text-[11px] mt-1">
                You'll be redirected to login automatically
              </p>
            </div>

            {/* Action Buttons */}
            <div className="space-y-3">
              <button
                onClick={handleCheckStatus}
                disabled={isChecking || isRedirecting}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 text-sm sm:text-base font-bold text-white shadow-md shadow-cyan-600/20 hover:from-cyan-700 hover:to-sky-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:from-slate-300 disabled:to-slate-300 disabled:text-slate-500 transition touch-manipulation"
              >
                {isChecking ? (
                  <div className="flex items-center justify-center gap-2">
                    <FaArrowsRotate className="h-4 w-4 animate-spin" />
                    <span>Checking status...</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2">
                    <FaCircleCheck className="h-4 w-4" />
                    <span>Check Verification Status</span>
                  </div>
                )}
              </button>

              <button
                onClick={handleResendEmail}
                disabled={isResending || isChecking}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50 text-sm sm:text-base font-semibold text-cyan-700 shadow-xs hover:bg-cyan-100 active:scale-[0.99] transition touch-manipulation disabled:opacity-50"
              >
                {isResending ? (
                  <div className="flex items-center justify-center gap-2">
                    <FaArrowsRotate className="h-4 w-4 animate-spin" />
                    <span>Resending email...</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2">
                    <FaEnvelope className="h-4 w-4" />
                    <span>Resend Verification Link</span>
                  </div>
                )}
              </button>

              <button
                onClick={handleManualRedirect}
                disabled={isRedirecting || isChecking}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-sm sm:text-base font-semibold text-slate-700 shadow-xs hover:bg-slate-50 active:scale-[0.99] transition touch-manipulation"
              >
                {isRedirecting ? (
                  <div className="flex items-center justify-center gap-2">
                    <span className="h-4 w-4 border-2 border-slate-700 border-t-transparent rounded-full animate-spin" />
                    <span>Redirecting...</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2">
                    <span>Go to Login Now</span>
                    <FaArrowRight className="h-3.5 w-3.5" />
                  </div>
                )}
              </button>
            </div>

            {/* Helpful Checklist */}
            <div className="mt-6 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 text-xs text-slate-600 space-y-2">
              <div className="font-bold text-slate-800">Next steps:</div>
              <div className="flex items-center gap-2">
                <FaStar className="h-3 w-3 text-cyan-600 shrink-0" />
                <span>Check your inbox and spam folder</span>
              </div>
              <div className="flex items-center gap-2">
                <FaStar className="h-3 w-3 text-cyan-600 shrink-0" />
                <span>Click the verification link from Campus Aid</span>
              </div>
              <div className="flex items-center gap-2">
                <FaStar className="h-3 w-3 text-cyan-600 shrink-0" />
                <span>Return and sign in to access your dashboard</span>
              </div>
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
