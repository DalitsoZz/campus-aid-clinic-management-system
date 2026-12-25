import { useState, useEffect, useMemo, useRef } from 'react'
import { collection, onSnapshot, query, where, orderBy } from 'firebase/firestore'
import { db } from '../firebase/config'
import {
  Hash,
  Clock,
  User,
  AlertCircle,
  Volume2,
  VolumeX,
  Users,
  Stethoscope,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react'
import HeaderBanner from './HeaderBanner'

export default function TokenDisplay() {
  const [studentQueueDocs, setStudentQueueDocs] = useState([])
  const [appointmentDocs, setAppointmentDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedDate] = useState(new Date().toISOString().split('T')[0])
  const [currentTime, setCurrentTime] = useState(new Date().toLocaleTimeString())
  const [soundEnabled, setSoundEnabled] = useState(true)

  // Track previous serving IDs to trigger chime only on new calls
  const prevServingRef = useRef([])

  // Live Clock
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  // Web Audio chime function
  const playCallChime = () => {
    if (!soundEnabled) return
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      if (ctx.state === 'suspended') {
        ctx.resume()
      }

      const now = ctx.currentTime

      // First Tone (D5)
      const osc1 = ctx.createOscillator()
      const gain1 = ctx.createGain()
      osc1.type = 'sine'
      osc1.frequency.setValueAtTime(587.33, now)
      gain1.gain.setValueAtTime(0.2, now)
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.45)
      osc1.connect(gain1)
      gain1.connect(ctx.destination)
      osc1.start(now)
      osc1.stop(now + 0.45)

      // Second Tone (A5)
      const osc2 = ctx.createOscillator()
      const gain2 = ctx.createGain()
      osc2.type = 'sine'
      osc2.frequency.setValueAtTime(880, now + 0.22)
      gain2.gain.setValueAtTime(0.25, now + 0.22)
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.75)
      osc2.connect(gain2)
      gain2.connect(ctx.destination)
      osc2.start(now + 0.22)
      osc2.stop(now + 0.75)
    } catch {
      // Audio autoplay policy might prevent background chime without user interaction
    }
  }

  // 1. Listen to live studentQueue (Nurse triage + Student portal entries)
  useEffect(() => {
    const qQueue = query(
      collection(db, 'studentQueue'),
      orderBy('queueNumber', 'asc')
    )

    const unsubQueue = onSnapshot(qQueue, (snap) => {
      const items = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      setStudentQueueDocs(items)
      setLoading(false)
    }, (err) => {
      console.error('Error fetching student queue for display:', err)
      setLoading(false)
    })

    return () => unsubQueue()
  }, [])

  // 2. Listen to appointments (Receptionist tokens & doctor bookings)
  useEffect(() => {
    if (!selectedDate) return

    const appointmentsRef = collection(db, 'appointments')
    const qApt = query(
      appointmentsRef,
      where('appointmentDate', '==', selectedDate)
    )

    const unsubApt = onSnapshot(qApt, (snap) => {
      const items = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      setAppointmentDocs(items)
    }, (err) => {
      console.error('Error fetching appointments for display:', err)
    })

    return () => unsubApt()
  }, [selectedDate])

  // 3. Unify and deduplicate queues
  const { currentlyServing, nextInLine, upcomingQueue, totalWaitingCount } = useMemo(() => {
    const activeItems = []
    const seenKeys = new Set()

    // Process studentQueue items
    studentQueueDocs.forEach(item => {
      if (item.status === 'served') return
      const qNum = item.queueNumber
      const key = `sq_${item.studentNumber || item.studentId || item.id}`
      seenKeys.add(key)

      const isServing = item.status === 'in_progress' || item.status === 'in-consultation'
      const isWaiting = item.status === 'waiting' || !item.status

      activeItems.push({
        id: item.id,
        tokenNumber: qNum || '—',
        sortNumber: typeof qNum === 'number' ? qNum : parseInt(qNum, 10) || 9999,
        patientName: item.studentName || 'Student',
        studentNumber: item.studentNumber || '',
        doctorName: item.assignedDoctorName || 'Duty Clinician',
        status: isServing ? 'in_progress' : isWaiting ? 'waiting' : item.status,
        priority: item.triagePriority || 'normal',
        time: item.createdAt ? new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—',
        source: 'student-queue'
      })
    })

    // Process receptionist appointments that aren't already represented in studentQueue
    appointmentDocs.forEach(apt => {
      const st = (apt.status || '').toLowerCase()
      if (st === 'completed' || st === 'cancelled' || st === 'rejected') return

      const key = `apt_${apt.studentNumber || apt.studentId || apt.id}`
      if (seenKeys.has(key)) return

      const isServing = st === 'in_progress' || st === 'accepted'
      const isWaiting = st === 'token_generated' || st === 'waiting' || st === 'submitted'

      if (isServing || isWaiting) {
        const tNum = apt.queueNumber || apt.tokenNumber
        activeItems.push({
          id: apt.id,
          tokenNumber: tNum || '—',
          sortNumber: typeof tNum === 'number' ? tNum : parseInt(tNum, 10) || 9999,
          patientName: apt.patientName || apt.studentName || 'Patient',
          studentNumber: apt.studentNumber || '',
          doctorName: apt.doctorName || 'Duty Clinician',
          status: isServing ? 'in_progress' : 'waiting',
          priority: apt.triagePriority || 'normal',
          time: apt.appointmentTime || '—',
          source: 'reception-token'
        })
      }
    })

    const serving = activeItems.filter(i => i.status === 'in_progress')
    const waiting = activeItems
      .filter(i => i.status === 'waiting')
      .sort((a, b) => a.sortNumber - b.sortNumber)

    return {
      currentlyServing: serving,
      nextInLine: waiting[0] || null,
      upcomingQueue: waiting.slice(1),
      totalWaitingCount: waiting.length
    }
  }, [studentQueueDocs, appointmentDocs])

  // Trigger audio chime when a new patient is called
  useEffect(() => {
    const currentServingIds = currentlyServing.map(i => i.id)
    const hasNewCalls = currentServingIds.some(id => !prevServingRef.current.includes(id))

    if (hasNewCalls && prevServingRef.current.length > 0) {
      playCallChime()
    }

    prevServingRef.current = currentServingIds
  }, [currentlyServing])

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-cyan-400 mx-auto mb-4" />
          <p className="text-xl font-semibold text-slate-300">Connecting to Clinic Queue System…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-white">
      {/* Top Clinic Status Bar */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur-md px-6 py-4 sticky top-0 z-30">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-400">
              <Hash className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">Campus Aid Clinic</h1>
                <span className="rounded-full bg-cyan-500/20 border border-cyan-400/30 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-cyan-400 flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
                  Live Waiting Room
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {new Date(selectedDate).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Audio Toggle */}
            <button
              onClick={() => {
                setSoundEnabled(!soundEnabled)
                if (!soundEnabled) playCallChime()
              }}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                soundEnabled
                  ? 'border-cyan-500/40 bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30'
                  : 'border-slate-700 bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
              title={soundEnabled ? 'Mute announcement chime' : 'Enable announcement chime'}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              <span className="hidden sm:inline">{soundEnabled ? 'Chime On' : 'Chime Off'}</span>
            </button>

            {/* Live Clock Display */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900 px-4 py-1.5 text-center shadow-inner">
              <span className="text-xs text-slate-500 block font-semibold leading-none">Clinic Time</span>
              <span className="text-lg font-mono font-bold tracking-widest text-cyan-400">{currentTime}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Waiting Room Board */}
      <main className="mx-auto flex-1 w-full max-w-7xl p-4 sm:p-6 lg:p-8 space-y-6">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur-sm">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">In Consultation</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-3xl font-black text-cyan-400">{currentlyServing.length}</span>
              <span className="text-xs text-slate-500">patient(s) inside</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur-sm">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Waiting in Lobby</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-3xl font-black text-cyan-400">{totalWaitingCount}</span>
              <span className="text-xs text-slate-500">ticket(s) queued</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur-sm">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Next Ticket</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-3xl font-black text-sky-400">
                {nextInLine ? `#${nextInLine.tokenNumber}` : '—'}
              </span>
              <span className="text-xs text-slate-500">up next</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 backdrop-blur-sm">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Triage Status</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-sm font-black text-cyan-300 flex items-center gap-1.5 mt-2">
                <ShieldCheck className="h-4 w-4 text-cyan-400" />
                Active & Synced
              </span>
            </div>
          </div>
        </div>

        {/* SECTION 1: NOW CALLING / CURRENTLY SERVING */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-black uppercase tracking-widest text-cyan-400 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-cyan-400 animate-ping" />
              Now Calling / Currently Serving
            </h2>
            <span className="text-xs text-slate-400">Proceed to consultation room when your ticket is shown</span>
          </div>

          {currentlyServing.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
              <Clock className="mx-auto h-8 w-8 text-slate-600 mb-2" />
              <p className="text-slate-400 font-medium">No patient currently in consultation room</p>
              <p className="text-xs text-slate-600 mt-1">
                The next student ticket will be summoned shortly.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {currentlyServing.map((item) => (
                <div
                  key={item.id}
                  className="relative overflow-hidden rounded-3xl border-2 border-cyan-500/50 bg-gradient-to-br from-cyan-950/40 via-slate-900 to-slate-900 p-6 shadow-2xl shadow-cyan-950/50 ring-1 ring-cyan-500/30"
                >
                  <div className="absolute top-0 right-0 h-32 w-32 bg-cyan-500/10 rounded-full blur-2xl pointer-events-none" />

                  <div className="relative flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-cyan-600 to-cyan-400 text-3xl font-black text-white shadow-lg shadow-cyan-900/60 ring-4 ring-cyan-500/20">
                        #{item.tokenNumber}
                      </div>
                      <div>
                        <span className="inline-block rounded-full bg-cyan-500/20 border border-cyan-400/40 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-cyan-300 mb-1">
                          Please Enter
                        </span>
                        <h3 className="text-2xl font-black text-white tracking-tight">
                          {item.patientName}
                        </h3>
                        {item.studentNumber && (
                          <p className="text-xs text-slate-400 font-mono">
                            ID: {item.studentNumber}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="flex items-center gap-1.5 justify-end text-xs font-semibold text-cyan-300">
                        <Stethoscope className="h-4 w-4" />
                        <span>{item.doctorName}</span>
                      </div>
                      <span className="text-[11px] text-slate-500 block mt-1">Consultation Room</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* SECTION 2: NEXT IN LINE & UPCOMING BOARD */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Next In Line Highlight */}
          <div className="lg:col-span-1 flex flex-col">
            <h2 className="text-xs font-black uppercase tracking-widest text-sky-400 mb-3 flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5" />
              Next in Line
            </h2>

            {nextInLine ? (
              <div className="flex-1 rounded-3xl border border-sky-500/30 bg-gradient-to-b from-sky-950/30 to-slate-900 p-6 flex flex-col justify-between shadow-lg">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="rounded-full bg-sky-500/20 border border-sky-400/30 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-sky-300">
                      Prepare to be Called
                    </span>
                    <span className="text-xs text-slate-400">{nextInLine.time}</span>
                  </div>

                  <div className="flex items-center gap-4 my-2">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-sky-600 text-2xl font-black text-white shadow-md">
                      #{nextInLine.tokenNumber}
                    </div>
                    <div>
                      <h4 className="text-xl font-bold text-white">{nextInLine.patientName}</h4>
                      {nextInLine.studentNumber && (
                        <p className="text-xs text-slate-400 font-mono">ID: {nextInLine.studentNumber}</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs text-slate-400 flex items-center gap-2">
                  <Clock className="h-4 w-4 text-sky-400 shrink-0" />
                  <span>Please remain in the waiting area. Your clinician will call you next.</span>
                </div>
              </div>
            ) : (
              <div className="flex-1 rounded-3xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center flex flex-col items-center justify-center">
                <CheckCircle2 className="h-8 w-8 text-slate-600 mb-2" />
                <p className="text-slate-400 font-semibold text-sm">No Patients Waiting</p>
                <p className="text-xs text-slate-600 mt-1">The waiting line is currently clear.</p>
              </div>
            )}
          </div>

          {/* Upcoming Waiting Queue List */}
          <div className="lg:col-span-2">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-cyan-400" />
                Upcoming Queue Order ({upcomingQueue.length} following)
              </h2>
              <span className="text-xs text-slate-500">Auto-refreshed in real time</span>
            </div>

            {upcomingQueue.length === 0 ? (
              <div className="rounded-3xl border border-slate-800 bg-slate-900/30 p-8 text-center">
                <p className="text-slate-500 text-sm">No additional patients in line after next.</p>
              </div>
            ) : (
              <div className="rounded-3xl border border-slate-800 bg-slate-900/60 overflow-hidden shadow-inner">
                <div className="divide-y divide-slate-800/80">
                  {upcomingQueue.map((item, index) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between px-5 py-3.5 hover:bg-slate-800/40 transition"
                    >
                      <div className="flex items-center gap-3.5">
                        <span className="w-6 text-center text-xs font-mono font-bold text-slate-500">
                          {index + 2}
                        </span>
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-sm font-black text-cyan-300 border border-slate-700">
                          #{item.tokenNumber}
                        </div>
                        <div>
                          <div className="font-bold text-slate-200 text-sm">{item.patientName}</div>
                          {item.studentNumber && (
                            <div className="text-[11px] text-slate-500 font-mono">ID: {item.studentNumber}</div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {item.priority === 'urgent' && (
                          <span className="rounded-full bg-rose-500/20 border border-rose-400/30 px-2 py-0.5 text-[10px] font-black uppercase text-rose-300">
                            Urgent
                          </span>
                        )}
                        <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-400">
                          Waiting
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Clinic Display Instructions Footer */}
        <footer className="mt-8 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4 text-xs text-slate-400 text-center flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-cyan-400" />
            <span>Green: Proceed to Consultation Room</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-sky-400" />
            <span>Blue: Next Patient to be Called</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-slate-500" />
            <span>Gray: Waiting for Turn</span>
          </div>
          <div className="text-slate-500">
            For urgent triage assistance, notify the triage desk nurse immediately.
          </div>
        </footer>
      </main>
    </div>
  )
}
