import { useEffect, useState, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import { collection, doc, onSnapshot, query, where, getDoc } from 'firebase/firestore'
import { db } from '../../firebase/config'
import { useAuth } from '../../hooks/useAuth'
import {
    ArrowLeft,
    Clock3,
    Hash,
    UserRound,
    CheckCircle2,
    HeartPulse,
    AlertCircle,
    BellRing,
    Stethoscope,
    Users,
    Sparkles,
    CalendarDays
} from 'lucide-react'

export default function StudentQueue() {
    const { currentUser } = useAuth()
    const [queueEntry, setQueueEntry] = useState(null)
    const [allActiveQueue, setAllActiveQueue] = useState([])
    const [studentProfile, setStudentProfile] = useState(null)
    const [loading, setLoading] = useState(true)
    const [hasChimed, setHasChimed] = useState(false)
    const prevStatusRef = useRef(null)

    // Play gentle audio chime when called by doctor
    const playChime = () => {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)()
            const osc = ctx.createOscillator()
            const gain = ctx.createGain()
            osc.type = 'sine'
            osc.frequency.setValueAtTime(587.33, ctx.currentTime) // D5
            osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15) // A5
            gain.gain.setValueAtTime(0.15, ctx.currentTime)
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6)
            osc.connect(gain)
            gain.connect(ctx.destination)
            osc.start()
            osc.stop(ctx.currentTime + 0.6)
        } catch (e) {
            console.log('Audio notification prevented or not supported:', e)
        }
    }

    // 1. Fetch student's profile data (student ID, name)
    useEffect(() => {
        if (!currentUser?.uid) return

        const userDocRef = doc(db, 'staffData', currentUser.uid)
        const unsubscribe = onSnapshot(userDocRef, (snap) => {
            if (snap.exists()) {
                setStudentProfile(snap.data())
            }
        })

        return () => unsubscribe()
    }, [currentUser])

    // 2. Listen to student's own queue entries
    useEffect(() => {
        if (!currentUser?.uid) return

        const q = query(
            collection(db, 'studentQueue'),
            where('studentUid', '==', currentUser.uid)
        )

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const entries = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
                .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))

            // Prefer active (non-served) entry, else latest
            const active = entries.find(e => e.status !== 'served' && e.status !== 'cancelled')
            const latest = active || entries[0] || null

            // Detect transition to in_progress (called by doctor)
            if (latest && latest.status === 'in_progress' && prevStatusRef.current !== 'in_progress') {
                playChime()
                setHasChimed(true)
            }
            if (latest) {
                prevStatusRef.current = latest.status
            }

            setQueueEntry(latest)
            setLoading(false)
        }, (error) => {
            console.error('Error fetching student queue:', error)
            setQueueEntry(null)
            setLoading(false)
        })

        return () => unsubscribe()
    }, [currentUser])

    // 3. Listen to all active queue entries to calculate position and wait time
    useEffect(() => {
        const qAll = query(
            collection(db, 'studentQueue')
        )

        const unsubscribe = onSnapshot(qAll, (snapshot) => {
            const items = snapshot.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .filter(d => d.status !== 'served' && d.status !== 'cancelled')
                .sort((a, b) => (Number(a.queueNumber) || 0) - (Number(b.queueNumber) || 0))

            setAllActiveQueue(items)
        }, (err) => {
            console.warn('Could not read full queue list (rules restricted):', err)
        })

        return () => unsubscribe()
    }, [])

    // Compute queue calculations
    const { patientsAhead, estimatedWaitMins, currentlyServingNumber } = useMemo(() => {
        if (!queueEntry || queueEntry.status === 'served') {
            return { patientsAhead: 0, estimatedWaitMins: 0, currentlyServingNumber: null }
        }

        const myNum = Number(queueEntry.queueNumber) || 0
        const waitingAhead = allActiveQueue.filter(item => {
            const num = Number(item.queueNumber) || 0
            return num < myNum && item.status !== 'served' && item.status !== 'cancelled'
        })

        const inProgress = allActiveQueue.find(item => item.status === 'in_progress' || item.status === 'in-consultation')

        const aheadCount = waitingAhead.length
        const waitMins = Math.max(5, aheadCount * 10)

        return {
            patientsAhead: aheadCount,
            estimatedWaitMins: waitMins,
            currentlyServingNumber: inProgress ? inProgress.queueNumber : (allActiveQueue[0]?.queueNumber || null)
        }
    }, [queueEntry, allActiveQueue])

    const studentNumber = studentProfile?.studentNumber || studentProfile?.studentId || queueEntry?.studentNumber || queueEntry?.studentId || ''
    const isCalled = queueEntry?.status === 'in_progress' || queueEntry?.status === 'in-consultation'
    const isServed = queueEntry?.status === 'served'
    const isWaiting = queueEntry?.status === 'waiting' || queueEntry?.status === 'submitted'

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
            {/* Header */}
            <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
                <div className="mx-auto flex max-w-5xl items-center justify-between px-4 sm:px-6 py-4">
                    <div className="flex items-center gap-3">
                        <Link
                            to="/student"
                            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 active:scale-[0.98] transition"
                        >
                            <ArrowLeft className="h-4 w-4" />
                            <span>Back to Portal</span>
                        </Link>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-lg sm:text-xl font-bold text-slate-900">Clinical Consultation Queue</h1>
                                <span className="relative flex h-2.5 w-2.5">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500"></span>
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 hidden sm:block">Live position tracking & consultation desk sync</p>
                        </div>
                    </div>

                    <Link
                        to="/queue"
                        target="_blank"
                        className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-bold text-cyan-800 hover:bg-cyan-100 transition"
                    >
                        <Sparkles className="h-3.5 w-3.5 text-cyan-600" />
                        <span>Public TV Board</span>
                    </Link>
                </div>
            </header>

            <main className="mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-8 space-y-5">
                {/* DOCTOR CALLING YOU BANNER (PULSING HIGH-PRIORITY ALERT) */}
                {isCalled && (
                    <div className="rounded-3xl border-2 border-cyan-400 bg-gradient-to-r from-cyan-500 to-cyan-600 p-5 sm:p-6 text-white shadow-xl shadow-cyan-600/20 animate-pulse">
                        <div className="flex items-start gap-4">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-md">
                                <BellRing className="h-6 w-6 text-white animate-bounce" />
                            </div>
                            <div className="flex-1">
                                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-0.5 text-xs font-black uppercase tracking-wider text-white mb-1">
                                    Your Turn Now
                                </div>
                                <h2 className="text-xl sm:text-2xl font-black text-white">
                                    Doctor is Ready For You!
                                </h2>
                                <p className="text-sm text-cyan-100 mt-1 font-medium">
                                    Please proceed into the consultation room immediately.
                                    {queueEntry.assignedDoctorName && (
                                        <strong> Dr. {queueEntry.assignedDoctorName} is waiting for you.</strong>
                                    )}
                                </p>
                            </div>
                        </div>
                    </div>
                )}

                {loading ? (
                    <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center shadow-xs">
                        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-cyan-600 mx-auto mb-3"></div>
                        <p className="text-slate-500 text-sm font-semibold">Connecting to live clinic queue...</p>
                    </div>
                ) : !queueEntry ? (
                    /* NOT IN QUEUE EMPTY STATE */
                    <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 sm:p-14 text-center shadow-xs">
                        <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-cyan-50 text-cyan-600 mb-4 shadow-xs">
                            <Stethoscope className="w-10 h-10" />
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-2">You Are Not in the Queue</h2>
                        <p className="text-slate-600 text-sm max-w-md mx-auto mb-6">
                            You currently do not have an active consultation ticket. You can submit a consultation request directly from the portal or visit clinic triage in person.
                        </p>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                            <Link
                                to="/student/consultations"
                                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-cyan-700 transition active:scale-95"
                            >
                                <Stethoscope className="h-4 w-4" />
                                <span>Request Consultation</span>
                            </Link>
                            <Link
                                to="/student"
                                className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition"
                            >
                                Back to Dashboard
                            </Link>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-5">
                        {/* HERO TICKET CARD */}
                        <div className={`rounded-3xl border p-6 sm:p-8 shadow-sm transition ${
                            isCalled
                                ? 'border-cyan-300 bg-cyan-50/50'
                                : isServed
                                ? 'border-slate-200 bg-slate-50'
                                : 'border-cyan-200 bg-gradient-to-br from-cyan-50 via-white to-sky-50'
                        }`}>
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="text-xs font-black uppercase tracking-widest text-cyan-700">
                                            Your Queue Ticket
                                        </span>
                                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-extrabold uppercase ${
                                            isCalled
                                                ? 'bg-cyan-100 text-cyan-800 animate-pulse'
                                                : isServed
                                                ? 'bg-slate-200 text-slate-700'
                                                : 'bg-amber-100 text-amber-800'
                                        }`}>
                                            {isCalled ? 'Doctor Calling' : isServed ? 'Served' : 'Waiting in Line'}
                                        </span>
                                    </div>
                                    <div className="text-6xl sm:text-7xl font-black text-cyan-800 tracking-tight">
                                        #{queueEntry.queueNumber && queueEntry.queueNumber !== 0 ? queueEntry.queueNumber : '1'}
                                    </div>
                                    <p className="text-xs sm:text-sm text-slate-600 mt-2 font-medium">
                                        {isCalled
                                            ? 'Please walk into the consultation room now!'
                                            : isServed
                                            ? 'Your consultation has been completed.'
                                            : `There are ${patientsAhead === 0 ? 'no other patients' : `${patientsAhead} patient${patientsAhead > 1 ? 's' : ''}`} ahead of you.`}
                                    </p>
                                </div>

                                <div className="space-y-2 self-start sm:self-auto sm:text-right">
                                    <div className="rounded-2xl border border-cyan-200/70 bg-white/90 p-4 shadow-xs min-w-[200px]">
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                            Student Identifier
                                        </span>
                                        <div className="font-extrabold text-slate-900 text-base sm:text-lg">
                                            {studentNumber || queueEntry.studentName || 'Student'}
                                        </div>
                                        <div className="text-xs text-slate-500 mt-0.5">
                                            {queueEntry.studentName || currentUser?.displayName || 'Registered Student'}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* STATS & WAITING METRICS ROW */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                                <div className="flex items-center gap-2 mb-2">
                                    <div className="rounded-xl bg-cyan-100 p-2 text-cyan-700">
                                        <Users className="h-4 w-4" />
                                    </div>
                                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                        Line Position
                                    </span>
                                </div>
                                <div className="text-2xl font-black text-slate-900">
                                    {isServed ? 'Done' : isCalled ? 'Now' : `${patientsAhead} ahead`}
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {isServed ? 'Finished' : isCalled ? 'Your turn!' : 'Patients before you'}
                                </p>
                            </div>

                            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                                <div className="flex items-center gap-2 mb-2">
                                    <div className="rounded-xl bg-amber-100 p-2 text-amber-700">
                                        <Clock3 className="h-4 w-4" />
                                    </div>
                                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                        Estimated Wait
                                    </span>
                                </div>
                                <div className="text-2xl font-black text-slate-900">
                                    {isServed ? '0 mins' : isCalled ? '0 mins' : `~${estimatedWaitMins} mins`}
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Based on current room pacing
                                </p>
                            </div>

                            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                                <div className="flex items-center gap-2 mb-2">
                                    <div className="rounded-xl bg-sky-100 p-2 text-sky-700">
                                        <Stethoscope className="h-4 w-4" />
                                    </div>
                                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                        Currently Serving
                                    </span>
                                </div>
                                <div className="text-2xl font-black text-sky-800">
                                    {currentlyServingNumber ? `#${currentlyServingNumber}` : '—'}
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Active ticket with clinician
                                </p>
                            </div>
                        </div>

                        {/* VITALS CARD (IF TRIAGED BY NURSE) */}
                        {queueEntry.vitals && (
                            <div className="rounded-3xl border border-cyan-200 bg-white p-5 sm:p-6 shadow-xs">
                                <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-3">
                                    <div className="flex items-center gap-2">
                                        <div className="rounded-xl bg-rose-100 p-2 text-rose-600">
                                            <HeartPulse className="h-4 w-4" />
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-sm sm:text-base text-slate-900">
                                                Clinical Triage Vitals
                                            </h3>
                                            <p className="text-xs text-slate-500">
                                                Recorded by {queueEntry.vitals.recordedBy || 'Nursing Staff'}
                                            </p>
                                        </div>
                                    </div>
                                    {queueEntry.triagePriority === 'urgent' && (
                                        <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-black uppercase text-rose-700">
                                            Urgent Priority
                                        </span>
                                    )}
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                                    <div className="rounded-2xl bg-slate-50 p-3 text-center border border-slate-100">
                                        <span className="text-[10px] text-slate-400 block font-bold uppercase">Blood Pressure</span>
                                        <strong className="text-slate-800 text-sm sm:text-base">
                                            {queueEntry.vitals.bloodPressure || '—'} mmHg
                                        </strong>
                                    </div>
                                    <div className="rounded-2xl bg-slate-50 p-3 text-center border border-slate-100">
                                        <span className="text-[10px] text-slate-400 block font-bold uppercase">Temperature</span>
                                        <strong className="text-slate-800 text-sm sm:text-base">
                                            {queueEntry.vitals.temperature || '—'} °C
                                        </strong>
                                    </div>
                                    <div className="rounded-2xl bg-slate-50 p-3 text-center border border-slate-100">
                                        <span className="text-[10px] text-slate-400 block font-bold uppercase">Pulse</span>
                                        <strong className="text-slate-800 text-sm sm:text-base">
                                            {queueEntry.vitals.pulse || '—'} bpm
                                        </strong>
                                    </div>
                                    <div className="rounded-2xl bg-slate-50 p-3 text-center border border-slate-100">
                                        <span className="text-[10px] text-slate-400 block font-bold uppercase">SpO2 Oxygen</span>
                                        <strong className="text-slate-800 text-sm sm:text-base">
                                            {queueEntry.vitals.spo2 || '—'} %
                                        </strong>
                                    </div>
                                    <div className="rounded-2xl bg-slate-50 p-3 text-center border border-slate-100 col-span-2 sm:col-span-1">
                                        <span className="text-[10px] text-slate-400 block font-bold uppercase">BMI</span>
                                        <strong className="text-slate-800 text-sm sm:text-base">
                                            {queueEntry.vitals.bmi || '—'}
                                        </strong>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* COMPLAINT / NOTES CARD */}
                        {queueEntry.chiefComplaint && (
                            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
                                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-1">
                                    Chief Complaint / Symptoms
                                </span>
                                <p className="text-slate-800 text-sm sm:text-base font-medium">
                                    {queueEntry.chiefComplaint}
                                </p>
                            </div>
                        )}

                        {/* COMPLETED CONSULTATION BANNER */}
                        {isServed && (
                            <div className="rounded-3xl border border-cyan-200 bg-cyan-50 p-6 shadow-xs text-center space-y-2">
                                <CheckCircle2 className="h-10 w-10 text-cyan-600 mx-auto" />
                                <h3 className="text-lg font-bold text-cyan-900">Consultation Complete</h3>
                                <p className="text-xs sm:text-sm text-cyan-800 max-w-md mx-auto">
                                    Your consultation has been completed. Any lab orders and medication prescriptions can be checked in your student portal.
                                </p>
                                <div className="pt-2">
                                    <Link
                                        to="/student/consultations"
                                        className="inline-flex items-center gap-2 rounded-xl bg-cyan-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-cyan-800 transition"
                                    >
                                        Request Another Consultation
                                    </Link>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </main>
        </div>
    )
}
