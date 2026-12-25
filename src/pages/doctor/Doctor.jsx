import { useState, useEffect } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { Link } from 'react-router-dom'
import EmailVerificationStatus from '../../components/EmailVerificationStatus'
import { FaUserDoctor, FaPills, FaFileLines, FaPlus, FaHashtag, FaClipboardList } from 'react-icons/fa6'
import HeaderBanner from '../../components/HeaderBanner'
import { collection, query, where, onSnapshot, doc, getDoc } from 'firebase/firestore'
import { db } from '../../firebase/config'

export default function Doctor() {
  const { currentUser, userRole } = useAuth()
  const [stats, setStats] = useState({
    todayAppointments: 0,
    waitingPatients: 0,
    weeklyPrescriptions: 0,
    loading: true
  })
  const [doctorName, setDoctorName] = useState('')

  useEffect(() => {
    if (!currentUser) return

    const fetchDoctorName = async () => {
      try {
        const userDocRef = doc(db, 'staffData', currentUser.uid)
        const userDoc = await getDoc(userDocRef)

        if (userDoc.exists()) {
          const userData = userDoc.data()
          const name = userData.fullName || currentUser.displayName || 'Unknown Doctor'
          setDoctorName(name)
        } else {
          setDoctorName(currentUser.displayName || 'Unknown Doctor')
        }
      } catch (error) {
        console.error('Error fetching doctor name:', error)
        setDoctorName(currentUser.displayName || 'Unknown Doctor')
      }
    }

    fetchDoctorName()
  }, [currentUser])

  useEffect(() => {
    if (!currentUser) return

    const today = new Date().toISOString().split('T')[0]
    const weekStart = new Date()
    weekStart.setDate(weekStart.getDate() - 7)

    let queueDocs = []
    let aptDocs = []
    let weeklyPrescriptionCount = 0

    const updateStatsState = () => {
      // Gather active waiting patients across studentQueue AND appointments (deduplicated)
      const seenPatients = new Set()
      let waitingCount = 0

      // 1. From studentQueue
      queueDocs.forEach(d => {
        const data = d.data()
        const st = (data.status || 'waiting').toLowerCase()
        if (st !== 'served' && st !== 'cancelled' && st !== 'rejected' && st !== 'discarded') {
          const key = (data.studentNumber || data.studentId || d.id || '').toString().trim()
          seenPatients.add(key)
          waitingCount++
        }
      })

      // 2. From appointments (general consultations awaiting doctor)
      aptDocs.forEach(d => {
        const data = d.data()
        const st = (data.status || '').toLowerCase()
        const isGeneral = data.appointmentType !== 'mental_buddy' && data.appointmentType !== 'hiv_counselling'
        const isWaiting = ['submitted', 'waiting', 'in_progress', 'accepted'].includes(st)
        if (isGeneral && isWaiting) {
          const key = (data.studentNumber || data.studentId || data.createdBy || d.id || '').toString().trim()
          if (!seenPatients.has(key)) {
            seenPatients.add(key)
            waitingCount++
          }
        }
      })

      // Count today's appointments
      const todayCount = aptDocs.filter(d => {
        const data = d.data()
        const dateMatch = data.appointmentDate === today || (data.createdAt && data.createdAt.startsWith(today))
        const isGeneral = data.appointmentType !== 'mental_buddy' && data.appointmentType !== 'hiv_counselling'
        const notCancelled = !['cancelled', 'rejected', 'discarded'].includes((data.status || '').toLowerCase())
        return dateMatch && isGeneral && notCancelled
      }).length

      setStats({
        todayAppointments: todayCount,
        waitingPatients: waitingCount,
        weeklyPrescriptions: weeklyPrescriptionCount,
        loading: false
      })
    }

    // 1. Live listener on studentQueue
    const unsubscribeQueue = onSnapshot(collection(db, 'studentQueue'), (snap) => {
      queueDocs = snap.docs
      updateStatsState()
    }, (err) => {
      console.warn('Error reading studentQueue for doctor stats:', err)
    })

    // 2. Live listener on appointments
    const unsubscribeApt = onSnapshot(collection(db, 'appointments'), (snap) => {
      aptDocs = snap.docs
      updateStatsState()
    }, (err) => {
      console.warn('Error reading appointments for doctor stats:', err)
    })

    // 3. Weekly prescriptions
    const weeklyPrescriptionsRef = collection(db, 'prescriptions')
    const weeklyQuery = query(
      weeklyPrescriptionsRef,
      where('doctorId', '==', currentUser.uid)
    )

    const unsubscribeWeekly = onSnapshot(weeklyQuery, (snapshot) => {
      weeklyPrescriptionCount = snapshot.docs.filter(doc => {
        const data = doc.data()
        const createdAt = new Date(data.createdAt)
        return createdAt >= weekStart
      }).length
      updateStatsState()
    })

    return () => {
      unsubscribeQueue()
      unsubscribeApt()
      unsubscribeWeekly()
    }
  }, [currentUser])

  const infoItems = [
    { label: 'Email', value: currentUser?.email || 'Not available' },
    { label: 'Role', value: userRole ? userRole.replace(/_/g, ' ') : 'Doctor', accent: 'capitalize text-cyan-700' },
    { label: 'Full Name', value: doctorName || currentUser?.displayName || 'Doctor' },
    { label: 'Email Verified', value: <EmailVerificationStatus /> }
  ]

  return (
    <div className="text-slate-900">
      <HeaderBanner
        title="Doctor Clinical Workspace"
        subtitle={`Welcome back, ${doctorName || currentUser?.displayName || 'Doctor'} · University Consultation Desk`}
        icon={FaUserDoctor}
        image="/images/unzaclinicposter.jpg"
        badge="Active Consultations"
      />

      <main className="mx-auto w-full max-w-7xl flex-1 overflow-x-hidden px-3 py-4 sm:px-4 sm:py-5 md:px-6 md:py-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Link to="/doctor/consultations" className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-cyan-950 to-sky-900 p-5 text-white shadow-xl shadow-cyan-950/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-2xl active:scale-[0.98] sm:p-6">
            <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-cyan-400/20 blur-2xl" />
            <div className="relative z-10 mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-sky-500 text-slate-950 shadow-md shadow-cyan-500/25">
                  <FaHashtag className="h-4 w-4" />
                </span>
                <h3 className="text-lg font-extrabold tracking-tight text-white">Clinical Patient Queue</h3>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-cyan-200 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
                Live Triage Sync
              </span>
            </div>
            {stats.loading ? (
              <div className="relative z-10 flex items-center gap-2 text-cyan-200">
                <div className="h-5 w-5 animate-spin rounded-full border-b-2 border-cyan-400" />
                <span className="text-sm">Loading...</span>
              </div>
            ) : (
              <div className="relative z-10">
                <p className="text-4xl font-black tracking-tight text-white">{stats.waitingPatients}</p>
                <p className="mt-1 text-sm text-cyan-100/80">
                  {stats.waitingPatients === 0 ? 'No patients waiting' : stats.waitingPatients === 1 ? 'student waiting for consultation' : 'students waiting for consultation'}
                </p>
              </div>
            )}
            <p className="relative z-10 mt-4 text-xs font-bold uppercase tracking-wider text-cyan-300 group-hover:text-cyan-200">Open consultation queue →</p>
          </Link>

          <Link to="/doctor/prescriptions" className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-cyan-600 via-sky-600 to-blue-700 p-5 text-white shadow-lg shadow-cyan-600/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-cyan-600/30 active:scale-[0.98] sm:p-6">
            <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/15 blur-2xl" />
            <div className="relative z-10 mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 text-white backdrop-blur-sm">
                  <FaPills className="h-4 w-4" />
                </span>
                <h3 className="text-lg font-extrabold tracking-tight text-white">Prescriptions</h3>
              </div>
              <span className="rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-cyan-100 backdrop-blur-sm">
                This Week
              </span>
            </div>
            {stats.loading ? (
              <div className="relative z-10 flex items-center gap-2 text-cyan-100">
                <div className="h-5 w-5 animate-spin rounded-full border-b-2 border-white" />
                <span className="text-sm">Loading...</span>
              </div>
            ) : (
              <div className="relative z-10">
                <p className="text-4xl font-black tracking-tight text-white">{stats.weeklyPrescriptions}</p>
                <p className="mt-1 text-sm text-cyan-100/90">
                  {stats.weeklyPrescriptions === 0 ? 'No prescriptions this week' : 'prescriptions this week'}
                </p>
              </div>
            )}
            <p className="relative z-10 mt-4 text-xs font-bold uppercase tracking-wider text-white">Manage prescriptions →</p>
          </Link>
        </div>

        <div className="mt-7">
          <h2 className="mb-3.5 text-base font-extrabold text-slate-900 sm:text-xl">Quick Actions</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <Link to="/doctor/prescriptions/create" className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-lg hover:shadow-cyan-500/10 active:scale-[0.98] flex flex-col justify-between">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-500 to-sky-500" />
              <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-sm shadow-cyan-500/25 shrink-0">
                  <FaPlus className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base leading-snug">New Prescription</h3>
                  <p className="mt-1 text-xs text-slate-500 hidden sm:block">Create for a patient</p>
                </div>
              </div>
            </Link>

            <Link to="/doctor/prescriptions" className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-lg hover:shadow-cyan-500/10 active:scale-[0.98] flex flex-col justify-between">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-sky-500 to-blue-600" />
              <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/25 shrink-0">
                  <FaFileLines className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base leading-snug">Prescriptions</h3>
                  <p className="mt-1 text-xs text-slate-500 hidden sm:block">Manage all entries</p>
                </div>
              </div>
            </Link>

            <Link to="/doctor/prescriptions/medicines" className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-lg hover:shadow-cyan-500/10 active:scale-[0.98] flex flex-col justify-between">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-600 to-blue-600" />
              <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-600 to-blue-600 text-white shadow-sm shadow-cyan-600/25 shrink-0">
                  <FaPills className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base leading-snug">Medicines</h3>
                  <p className="mt-1 text-xs text-slate-500 hidden sm:block">Inventory and stock</p>
                </div>
              </div>
            </Link>

            <Link to="/doctor/consultations" className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-lg hover:shadow-cyan-500/10 active:scale-[0.98] flex flex-col justify-between">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-sky-400 to-cyan-600" />
              <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-cyan-600 text-white shadow-sm shadow-cyan-500/25 shrink-0">
                  <FaClipboardList className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm sm:text-base leading-snug">Consultations</h3>
                  <p className="mt-1 text-xs text-slate-500 hidden sm:block">Student follow-ups</p>
                </div>
              </div>
            </Link>
          </div>
        </div>

        <div className="relative mt-7 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-600" />
          <h2 className="mb-4 text-base font-extrabold text-slate-900 sm:text-xl">Account Information</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {infoItems.map((item) => (
              <div key={item.label} className="rounded-2xl border border-cyan-100 bg-gradient-to-br from-cyan-50/50 to-white p-3.5 sm:p-4">
                <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.18em] text-cyan-700">{item.label}</p>
                {typeof item.value === 'string' ? (
                  <p className={`mt-1.5 text-xs sm:text-sm font-bold text-slate-900 truncate ${item.accent || ''}`}>{item.value}</p>
                ) : (
                  <div className="mt-1.5">{item.value}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}


