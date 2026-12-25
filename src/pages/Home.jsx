import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { FaArrowRight } from 'react-icons/fa6'

export default function Home() {
  const navigate = useNavigate()
  const appName = import.meta.env.VITE_APP_NAME || 'Campus Aid Clinic Management System'
  const redirectDelay = Number(import.meta.env.VITE_REDIRECT_DELAY_MS || 3000)

  useEffect(() => {
    const id = setTimeout(() => navigate('/login'), redirectDelay)
    return () => clearTimeout(id)
  }, [navigate, redirectDelay])

  useEffect(() => {
    document.title = `${appName} — Welcome`
  }, [appName])

  return (
    <div
      className="relative min-h-screen flex items-center justify-center text-slate-900 px-4 py-8"
      style={{
        backgroundImage: 'url("/images/happystudentslandingpage.jpg")',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed'
      }}
    >
      {/* Multi-layer cinematic overlay */}
      <div className="absolute inset-0 bg-gradient-to-br from-slate-950/80 via-cyan-950/60 to-sky-950/75 pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/50 via-transparent to-transparent pointer-events-none" />
      {/* Neon ambient glow spots */}
      <div className="absolute top-1/4 left-1/4 w-72 h-72 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-72 h-72 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-lg rounded-3xl border border-white/15 bg-white/10 p-6 sm:p-10 shadow-[0_20px_80px_rgba(15,23,42,0.5)] backdrop-blur-xl text-center ring-1 ring-cyan-400/20">
        {/* Neon top border accent */}
        <div className="absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-cyan-400/80 to-transparent rounded-full" />

        <div className="flex items-center justify-center gap-2 mb-1">
          <h1 className="flag-mask text-3xl sm:text-4xl font-black tracking-tight text-white drop-shadow-lg">
            Campus Aid
          </h1>
          <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-300 border border-cyan-400/30 backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
            Online
          </span>
        </div>

        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">
          Clinic Management System
        </p>

        <p className="mt-4 text-xs sm:text-sm leading-relaxed text-white/70">
          Preparing your secure healthcare workspace. You will be redirected to the clinic portal shortly.
        </p>

        <div className="mt-6 flex flex-col items-center justify-center gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-white/50">
            <div className="h-2.5 w-2.5 animate-pulse rounded-full bg-cyan-400" />
            <span>Redirecting in {Math.max(1, Math.round(redirectDelay / 1000))} seconds</span>
          </div>

          <button
            onClick={() => navigate('/login')}
            className="mt-2 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-lg shadow-cyan-500/30 hover:from-cyan-400 hover:to-sky-400 transition active:scale-95"
          >
            <span>Proceed to Login</span>
            <FaArrowRight className="h-3 w-3" />
          </button>
        </div>

        {/* Bottom neon accent */}
        <div className="absolute bottom-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-sky-400/60 to-transparent rounded-full" />
      </div>
    </div>
  )
}
