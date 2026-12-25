import { useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import {
  FaHospital,
  FaUserDoctor,
  FaBellConcierge,
  FaEye,
  FaEyeSlash,
  FaArrowRight,
  FaUserGroup,
  FaVial,
  FaPills,
  FaHeartPulse,
  FaUserNurse,
  FaShieldHalved,
  FaUser,
  FaEnvelope,
  FaLock,
  FaCircleCheck
} from 'react-icons/fa6'
import { useAuth } from '../../hooks/useAuth'

const STAFF_ROLES = ['doctor', 'pharmacist', 'labTechnician', 'nurse', 'mentalHealthCounselor', 'hivProfessional', 'receptionist', 'admin']
const SELF_SIGNUP_ROLES = ['student']
const ROOT_ADMIN_EMAILS = ['root@unza.zm', 'nswana.faith@cs.unza.zm']

const roleMeta = {
  student: { title: 'Student', icon: FaUserGroup, description: 'Access care, consultations, prescriptions, and health support from one portal.' },
  doctor: { title: 'Doctor', icon: FaUserDoctor, description: 'Provide care with streamlined tools for appointments and records.' },
  pharmacist: { title: 'Pharmacist', icon: FaPills, description: 'Dispense medication safely and manage prescription fulfillment.' },
  labTechnician: { title: 'Lab Technician', icon: FaVial, description: 'Process lab requests and publish diagnostic results.' },
  nurse: { title: 'Nurse', icon: FaUserNurse, description: 'Support patient intake, triage, and queue coordination.' },
  mentalHealthCounselor: { title: 'Mental Health Counselor', icon: FaHeartPulse, description: 'Provide counseling sessions and patient follow-up messaging.' },
  hivProfessional: { title: 'HIV Professional', icon: FaShieldHalved, description: 'Coordinate HIV support, resources, and session tracking.' },
  receptionist: { title: 'Receptionist', icon: FaBellConcierge, description: 'Coordinate patient intake, scheduling, and front-desk operations.' },
  admin: { title: 'Admin', icon: FaShieldHalved, description: 'Monitor system performance, access analytics, and manage users.' }
}

const SIGNUP_ROLES = SELF_SIGNUP_ROLES.map(role => roleMeta[role]).filter(Boolean)

export default function Signup() {
  const { role: initialRole } = useParams()
  const navigate = useNavigate()
  const { signup } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const selectedRole = SELF_SIGNUP_ROLES.includes(initialRole) ? initialRole : 'student'
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: ''
  })
  const [isLoading, setIsLoading] = useState(false)
  const [errors, setErrors] = useState({})

  const currentRole = roleMeta[selectedRole] || roleMeta.student

  const handleInputChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }))
    }
  }

  const validateForm = () => {
    const newErrors = {}

    if (!selectedRole) {
      newErrors.role = 'Please select a role'
    }

    if (!formData.fullName.trim()) {
      newErrors.fullName = 'Full name is required'
    }

    if (!formData.email.trim()) {
      newErrors.email = 'Email is required'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address'
    } else if (ROOT_ADMIN_EMAILS.includes(formData.email.trim().toLowerCase())) {
      newErrors.email = 'This is the reserved system administrator account. Please use the configured root admin login credentials.'
    }

    if (!formData.password) {
      newErrors.password = 'Password is required'
    } else if (formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters'
    }

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = 'Please confirm your password'
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!validateForm()) {
      return
    }

    setIsLoading(true)

    try {
      await signup(formData.email, formData.password, formData.fullName, selectedRole)

      navigate('/verify-email', {
        state: {
          role: selectedRole,
          email: formData.email,
          fullName: formData.fullName
        }
      })
    } catch (error) {
      console.error('Signup error:', error)
      let errorMessage = 'Failed to create account. Please try again.'

      if (error.code === 'auth/root-admin-forbidden') {
        errorMessage = 'The system administrator account is preconfigured and cannot be created from this form.'
      } else if (error.code === 'auth/email-already-in-use') {
        errorMessage = 'An account with this email already exists.'
      } else if (error.code === 'auth/weak-password') {
        errorMessage = 'Password should be at least 6 characters long.'
      } else if (error.code === 'auth/invalid-email') {
        errorMessage = 'Please enter a valid email address.'
      }

      setErrors(prev => ({ ...prev, general: errorMessage }))
    } finally {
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
      </div>


      {/* Main Container */}
      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-3 py-4 sm:px-6 sm:py-8 lg:py-12">
        <div className="w-full max-w-4xl overflow-hidden rounded-3xl border border-white/90 bg-white/85 shadow-[0_20px_60px_rgba(15,23,42,0.12)] backdrop-blur-xl lg:grid lg:grid-cols-[1.05fr_0.95fr]">
          
          {/* Left side - Desktop brand panel with real campus photo */}
          <div
            className="relative hidden overflow-hidden border-r border-white/10 p-8 lg:flex lg:flex-col lg:justify-between"
            style={{ backgroundImage: "url('/images/happystudentslandingpage.jpg')", backgroundSize: 'cover', backgroundPosition: 'center' }}
          >
            {/* Dark cinematic overlay */}
            <div className="absolute inset-0 bg-gradient-to-br from-cyan-950/90 via-slate-900/85 to-sky-950/90" />
            <div className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl pointer-events-none" />
            {/* Left neon accent line */}
            <div className="absolute left-0 top-16 bottom-16 w-0.5 bg-gradient-to-b from-transparent via-cyan-400/60 to-transparent" />

            <div className="relative z-10">
              <div className="flex items-center gap-2 mb-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 backdrop-blur-sm">
                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
                  Self Registration
                </span>
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">{currentRole.title} Portal</span>
              </div>

              <h1 className="flag-mask login-brand-wordmark pointer-events-none select-none text-4xl font-black tracking-tight text-white drop-shadow-lg">
                Campus Aid
              </h1>

              <h2 className="mt-4 text-2xl font-bold leading-tight tracking-tight text-white">
                Join our integrated clinic ecosystem
              </h2>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/65">
                Create your student profile to access clinic queues, secure prescriptions, medical records, and digital consultations.
              </p>

              <div className="mt-6 space-y-2.5 text-xs text-white/70">
                <div className="flex items-center gap-2">
                  <FaCircleCheck className="h-4 w-4 text-cyan-400 shrink-0" />
                  <span>Instant student queue token issuance</span>
                </div>
                <div className="flex items-center gap-2">
                  <FaCircleCheck className="h-4 w-4 text-cyan-400 shrink-0" />
                  <span>Personalized medical consultations & triage</span>
                </div>
                <div className="flex items-center gap-2">
                  <FaCircleCheck className="h-4 w-4 text-cyan-400 shrink-0" />
                  <span>Verified institutional email authentication</span>
                </div>
              </div>
            </div>

            <div className="relative z-10 mt-8 rounded-2xl border border-cyan-400/20 bg-white/10 p-3.5 shadow-sm backdrop-blur-md">
              <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/50">Security Guarantee</div>
              <p className="mt-1 text-xs text-white/60">
                All patient records and personal health data are strictly confidential and encrypted.
              </p>
            </div>
          </div>


          {/* Right side - Mobile-first & Desktop Registration Form */}
          <div className="flex flex-col justify-center bg-white/95 p-5 sm:p-8 lg:p-10">
            
            {/* Mobile Header: Clean branding */}
            <div className="mb-5 flex flex-col items-center text-center lg:hidden">
              <div className="flex items-center gap-2 mb-1">
                <h1 className="flag-mask text-2xl font-black tracking-tight text-slate-900">
                  Campus Aid
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-cyan-50 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 border border-cyan-200/70">
                  {currentRole.title} Sign Up
                </span>
              </div>
              <p className="text-xs font-medium text-slate-500">Campus Aid Health Services</p>
            </div>

            {/* Form Title */}
            <div className="mb-5 text-center lg:text-left">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                Create Account
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600">
                Fill in your details below to register for clinic access
              </p>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5 sm:space-y-4">
              
              {/* Full Name */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 sm:text-sm">
                  Full Name
                </label>
                <div className="relative flex items-center">
                  <div className="pointer-events-none absolute left-3.5 flex items-center text-slate-400">
                    <FaUser className="h-4 w-4 text-cyan-600/70" />
                  </div>
                  <input
                    type="text"
                    name="fullName"
                    autoComplete="name"
                    placeholder="e.g. Chanda Mwewa"
                    value={formData.fullName}
                    onChange={handleInputChange}
                    className={`h-12 w-full rounded-xl border bg-white pl-10 pr-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 transition shadow-xs ${errors.fullName ? 'border-red-300 focus:border-red-500 focus:ring-red-500/10' : 'border-slate-300/90 focus:border-cyan-500 focus:ring-cyan-500/10'}`}
                    required
                  />
                </div>
                {errors.fullName && <p className="text-xs text-red-600">{errors.fullName}</p>}
              </div>

              {/* Email Address */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 sm:text-sm">
                  Email Address
                </label>
                <div className="relative flex items-center">
                  <div className="pointer-events-none absolute left-3.5 flex items-center text-slate-400">
                    <FaEnvelope className="h-4 w-4 text-cyan-600/70" />
                  </div>
                  <input
                    type="email"
                    name="email"
                    inputMode="email"
                    autoCapitalize="none"
                    autoComplete="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    className={`h-12 w-full rounded-xl border bg-white pl-10 pr-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 transition shadow-xs ${errors.email ? 'border-red-300 focus:border-red-500 focus:ring-red-500/10' : 'border-slate-300/90 focus:border-cyan-500 focus:ring-cyan-500/10'}`}
                    required
                  />
                </div>
                {errors.email && <p className="text-xs text-red-600">{errors.email}</p>}
              </div>

              {/* Password */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 sm:text-sm">
                  Password
                </label>
                <div className="relative flex items-center">
                  <div className="pointer-events-none absolute left-3.5 flex items-center text-slate-400">
                    <FaLock className="h-4 w-4 text-cyan-600/70" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete="new-password"
                    placeholder="At least 6 characters"
                    value={formData.password}
                    onChange={handleInputChange}
                    className={`h-12 w-full rounded-xl border bg-white pl-10 pr-12 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 transition shadow-xs ${errors.password ? 'border-red-300 focus:border-red-500 focus:ring-red-500/10' : 'border-slate-300/90 focus:border-cyan-500 focus:ring-cyan-500/10'}`}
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
                {errors.password && <p className="text-xs text-red-600">{errors.password}</p>}
              </div>

              {/* Confirm Password */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700 sm:text-sm">
                  Confirm Password
                </label>
                <div className="relative flex items-center">
                  <div className="pointer-events-none absolute left-3.5 flex items-center text-slate-400">
                    <FaLock className="h-4 w-4 text-cyan-600/70" />
                  </div>
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    name="confirmPassword"
                    autoComplete="new-password"
                    placeholder="Repeat your password"
                    value={formData.confirmPassword}
                    onChange={handleInputChange}
                    className={`h-12 w-full rounded-xl border bg-white pl-10 pr-12 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-4 transition shadow-xs ${errors.confirmPassword ? 'border-red-300 focus:border-red-500 focus:ring-red-500/10' : 'border-slate-300/90 focus:border-cyan-500 focus:ring-cyan-500/10'}`}
                    required
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:text-cyan-700 hover:bg-slate-100 transition active:scale-95"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  >
                    {showConfirmPassword ? <FaEyeSlash className="h-4 w-4" /> : <FaEye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.confirmPassword && <p className="text-xs text-red-600">{errors.confirmPassword}</p>}
              </div>

              {/* General Error */}
              {errors.general && (
                <div className="rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-xs sm:text-sm text-red-700 shadow-xs">
                  {errors.general}
                </div>
              )}

              {/* Primary Submit CTA */}
              <button
                type="submit"
                disabled={isLoading}
                className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-800 text-sm sm:text-base font-semibold text-white transition-colors hover:bg-cyan-900 active:bg-cyan-950 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 touch-manipulation"
              >
                {isLoading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Creating account...</span>
                  </>
                ) : (
                  <>
                    <span>Create Account</span>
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
                <span className="bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Already registered?
                </span>
              </div>
            </div>

            {/* Secondary Action: Sign In */}
            <div>
              <Link
                to="/login"
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300/80 bg-white px-4 text-sm sm:text-base font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50 hover:border-slate-400 active:scale-[0.99] touch-manipulation"
              >
                <span>Sign in to your account</span>
              </Link>
            </div>

            {/* Trust and Encryption badge footer */}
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
