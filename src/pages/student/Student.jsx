import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import HeaderBanner from '../../components/HeaderBanner'
import { db } from '../../firebase/config'
import { collection, doc, onSnapshot, orderBy, query, updateDoc, where, addDoc, getDoc } from 'firebase/firestore'
import { FaUser, FaClipboardList, FaBell, FaArrowRight, FaIdCard, FaBrain, FaHeartPulse, FaPhone, FaLocationDot, FaFlask } from 'react-icons/fa6'

export default function Student() {
    const { currentUser } = useAuth()
    const [studentId, setStudentId] = useState('')
    const [editingId, setEditingId] = useState(false)
    const [savingId, setSavingId] = useState(false)
    const [emergencyNumber, setEmergencyNumber] = useState('')
    const [copiedNumber, setCopiedNumber] = useState(false)
    const [locationStatus, setLocationStatus] = useState('')
    const [geoLoading, setGeoLoading] = useState(false)
    const [stats, setStats] = useState({
        consultations: 0,
        mentalBuddy: 0,
        hivCounselling: 0,
        pending: 0,
        notifications: 0,
        loading: true
    })
    const [recentNotifications, setRecentNotifications] = useState([])
    const [activeLabNotice, setActiveLabNotice] = useState(null)
    const [queuePanel, setQueuePanel] = useState({
        loading: true,
        queueNumber: null,
        status: '',
        hasEntry: false
    })

    useEffect(() => {
        if (!currentUser?.uid) return

        const userDocRef = doc(db, 'staffData', currentUser.uid)
        const unsubUser = onSnapshot(userDocRef, (snapshot) => {
            const data = snapshot.data() || {}
            setStudentId((data.studentId || data.studentNumber || '').trim())
        })

        const emergencySettingsRef = doc(db, 'systemSettings', 'emergencyResponse')
        const unsubEmergency = onSnapshot(emergencySettingsRef, (snapshot) => {
            const data = snapshot.data() || {}
            setEmergencyNumber(data.emergencyPhone || '')
        })

        const q = query(
            collection(db, 'appointments'),
            where('createdBy', '==', currentUser.uid)
        )

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const appointments = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
                .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
            const pending = appointments.filter((item) => item.status === 'submitted' || item.status === 'pending').length
            const mentalBuddy = appointments.filter((item) => item.appointmentType === 'mental_buddy').length
            const hivCounselling = appointments.filter((item) => item.appointmentType === 'hiv_counselling').length

            setStats({
                consultations: appointments.length,
                mentalBuddy,
                hivCounselling,
                pending,
                notifications: appointments.filter((item) => item.status === 'submitted' || item.status === 'in_progress').length,
                loading: false
            })
        }, (error) => {
            console.error('Error fetching student consultations:', error)
            setStats({ consultations: 0, mentalBuddy: 0, hivCounselling: 0, pending: 0, notifications: 0, loading: false })
        })

        const notificationQuery = query(
            collection(db, 'notifications'),
            where('userId', '==', currentUser.uid)
        )

        const unsubscribeNotifications = onSnapshot(notificationQuery, (snapshot) => {
            const notifications = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
                .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
            const unreadCount = notifications.filter((item) => !item.read).length

            setRecentNotifications(notifications.slice(0, 3))
            setStats((prev) => ({
                ...prev,
                notifications: unreadCount,
                loading: false
            }))
        }, (error) => {
            console.error('Error fetching student notifications:', error)
            setRecentNotifications([])
            setStats((prev) => ({ ...prev, notifications: 0, loading: false }))
        })

        return () => {
            unsubUser()
            unsubEmergency()
            unsubscribe()
            unsubscribeNotifications()
        }
    }, [currentUser])

    useEffect(() => {
        if (!currentUser?.uid) return

        let unsubs = []
        const labMap = new Map()

        const evaluateLabNotice = () => {
            const activeList = Array.from(labMap.values()).filter(l => 
                l.status === 'in_lab' || l.status === 'assigned' || l.status === 'pending'
            ).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))

            if (activeList.length === 0) {
                setActiveLabNotice(null)
                return
            }

            const latest = activeList[0]
            setActiveLabNotice({
                id: latest.id,
                testName: latest.testName || 'Lab test',
                doctorName: latest.doctorName || 'Doctor',
                status: latest.status,
                isSummoned: latest.status === 'in_lab' || latest.status === 'assigned',
                summonedAt: latest.summonedAt || latest.updatedAt
            })
        }

        // Listen by studentUid
        const qUid = query(
            collection(db, 'labRequests'),
            where('studentUid', '==', currentUser.uid)
        )
        const unsubUid = onSnapshot(qUid, (snap) => {
            snap.docs.forEach(d => labMap.set(d.id, { id: d.id, ...d.data() }))
            evaluateLabNotice()
        }, (err) => console.warn('Error listening to labRequests on student dashboard:', err))
        unsubs.push(unsubUid)

        // Listen by studentId/studentNumber if available
        if (studentId) {
            const qNum = query(
                collection(db, 'labRequests'),
                where('studentNumber', '==', studentId)
            )
            const unsubNum = onSnapshot(qNum, (snap) => {
                snap.docs.forEach(d => labMap.set(d.id, { id: d.id, ...d.data() }))
                evaluateLabNotice()
            }, (err) => console.warn('Error listening to labRequests by num on student dashboard:', err))
            unsubs.push(unsubNum)

            const qId = query(
                collection(db, 'labRequests'),
                where('studentId', '==', studentId)
            )
            const unsubId = onSnapshot(qId, (snap) => {
                snap.docs.forEach(d => labMap.set(d.id, { id: d.id, ...d.data() }))
                evaluateLabNotice()
            }, (err) => console.warn('Error listening to labRequests by studentId on student dashboard:', err))
            unsubs.push(unsubId)
        }

        return () => {
            unsubs.forEach(u => u())
        }
    }, [currentUser, studentId])

    useEffect(() => {
        if (!currentUser?.uid) {
            setQueuePanel({ loading: false, queueNumber: null, status: '', hasEntry: false, isCalled: false })
            return
        }

        let queueDoc = null
        let aptDoc = null

        const updateQueueWidget = () => {
            const active = queueDoc || aptDoc

            if (!active) {
                setQueuePanel({ loading: false, queueNumber: null, status: '', hasEntry: false, isCalled: false })
                return
            }

            const rawNum = active.queueNumber
            const parsedNum = (typeof rawNum === 'number' && rawNum > 0)
                ? rawNum
                : (parseInt(rawNum, 10) > 0 ? parseInt(rawNum, 10) : 1)

            const st = (active.status || 'waiting').toLowerCase()
            const isCalled = st === 'in_progress' || st === 'in-consultation'

            setQueuePanel({
                loading: false,
                queueNumber: parsedNum,
                status: active.status || 'waiting',
                hasEntry: true,
                isCalled,
                assignedDoctorName: active.assignedDoctorName || active.doctorName || ''
            })
        }

        // 1. Listen to studentQueue
        const queueQuery = query(
            collection(db, 'studentQueue'),
            where('studentUid', '==', currentUser.uid)
        )
        const unsubQueue = onSnapshot(queueQuery, (snap) => {
            const entries = snap.docs.map(d => ({ id: d.id, ...d.data() }))
                .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
            queueDoc = entries.find(e => e.status !== 'served' && e.status !== 'cancelled' && e.status !== 'rejected')
            updateQueueWidget()
        }, () => {
            queueDoc = null
            updateQueueWidget()
        })

        // 2. Listen to appointments (if submitted without separate studentQueue record)
        const aptQuery = query(
            collection(db, 'appointments'),
            where('createdBy', '==', currentUser.uid)
        )
        const unsubApt = onSnapshot(aptQuery, (snap) => {
            const entries = snap.docs.map(d => ({ id: d.id, ...d.data() }))
                .filter(d => d.appointmentType !== 'mental_buddy' && d.appointmentType !== 'hiv_counselling')
                .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
            aptDoc = entries.find(e => ['submitted', 'waiting', 'in_progress', 'accepted'].includes((e.status || '').toLowerCase()))
            updateQueueWidget()
        }, () => {
            aptDoc = null
            updateQueueWidget()
        })

        return () => {
            unsubQueue()
            unsubApt()
        }
    }, [currentUser])

    const handleStudentIdSave = async () => {
        if (!currentUser?.uid || !studentId.trim()) return

        setSavingId(true)
        try {
            const trimmed = studentId.trim()
            await updateDoc(doc(db, 'staffData', currentUser.uid), {
                studentId: trimmed,
                studentNumber: trimmed
            })
            setEditingId(false)
        } catch (error) {
            console.error('Error saving student ID:', error)
        } finally {
            setSavingId(false)
        }
    }

    const captureEmergencyLocation = async () => {
        if (!currentUser?.uid) return null

        setGeoLoading(true)
        setLocationStatus('Getting your location...')

        const getLocation = () => new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject(new Error('Geolocation is not supported in this browser'))
                return
            }

            navigator.geolocation.getCurrentPosition(
                (position) => {
                    resolve({
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude,
                        accuracy: position.coords.accuracy
                    })
                },
                (error) => {
                    reject(error)
                },
                {
                    enableHighAccuracy: true,
                    timeout: 15000,
                    maximumAge: 0
                }
            )
        })

        try {
            const coords = await getLocation()
            const studentDoc = await getDoc(doc(db, 'staffData', currentUser.uid))
            const studentData = studentDoc.data() || {}

            const record = {
                studentId: currentUser.uid,
                studentName: studentData.fullName || currentUser.displayName || currentUser.email || 'Student',
                studentEmail: currentUser.email || '',
                emergencyPhone: emergencyNumber || '',
                coordinates: coords,
                status: 'logged',
                createdAt: new Date().toISOString(),
                source: 'web_app'
            }

            await addDoc(collection(db, 'emergencyAlerts'), record)
            setLocationStatus('Location shared with emergency desk.')
            return coords
        } catch (error) {
            console.error('Error capturing emergency location:', error)
            setLocationStatus('Location unavailable — emergency call still attempted.')
            return null
        } finally {
            setGeoLoading(false)
        }
    }

    const handleEmergencyCall = async () => {
        if (!emergencyNumber) {
            alert('The emergency number has not been configured by the admin yet.')
            return
        }

        const coordinates = await captureEmergencyLocation()

        const cleanNumber = emergencyNumber.replace(/\s+/g, '')
        const telHref = `tel:${cleanNumber}`

        if (window && typeof window !== 'undefined') {
            try {
                window.location.href = telHref
            } catch (error) {
                console.error('Emergency call failed:', error)
            }
        }

        if (coordinates) {
            console.log('Emergency coordinates captured before call:', coordinates)
        }
    }

    const handleEmergencyCopy = async () => {
        try {
            await navigator.clipboard.writeText(emergencyNumber)
            setCopiedNumber(true)
            setTimeout(() => setCopiedNumber(false), 1800)
        } catch (error) {
            console.error('Could not copy emergency number:', error)
        }
    }

    return (
        <div className="text-slate-900">
            <HeaderBanner title="Student Health Portal" subtitle={`Welcome, ${currentUser?.displayName || currentUser?.email || 'Student'}`} icon={FaUser} image="/images/students.jpg" />

            <main className="mx-auto max-w-7xl px-3 py-4 sm:px-4 sm:py-5 md:px-6 md:py-8">
                <div className="relative mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-cyan-950 to-sky-900 p-4 text-white shadow-xl shadow-cyan-950/20 sm:mb-6 sm:p-6">
                    <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-cyan-400/20 blur-3xl" />
                    <div className="pointer-events-none absolute -bottom-12 left-1/4 h-36 w-36 rounded-full bg-rose-500/15 blur-3xl" />
                    <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div>
                            <div className="inline-flex items-center gap-2 rounded-full border border-rose-400/30 bg-rose-500/20 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-rose-200 backdrop-blur-sm">
                                <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-ping" />
                                Emergency Support
                            </div>
                            <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-white sm:text-2xl">Need urgent help?</h2>
                            <p className="mt-1 text-sm text-cyan-100/80 hidden sm:block">Call the student emergency desk immediately for medical or crisis support.</p>
                            {locationStatus && (
                                <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/15 px-3 py-1 text-xs font-semibold text-cyan-200 backdrop-blur-sm">
                                    <FaLocationDot className="h-3.5 w-3.5 text-cyan-300" />
                                    {geoLoading ? 'Locating...' : locationStatus}
                                </div>
                            )}
                        </div>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto">
                            <button
                                type="button"
                                onClick={handleEmergencyCall}
                                disabled={!emergencyNumber || geoLoading}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-rose-600/30 transition hover:from-rose-500 hover:to-red-500 disabled:cursor-not-allowed disabled:opacity-60 min-h-[48px] active:scale-[0.98]"
                                aria-label="Call student emergency number"
                            >
                                <FaPhone className="h-4 w-4 flex-shrink-0 animate-bounce" />
                                <span>{geoLoading ? 'Locating...' : emergencyNumber ? `Call ${emergencyNumber}` : 'No emergency number'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={handleEmergencyCopy}
                                disabled={!emergencyNumber}
                                className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs sm:text-sm font-bold text-white backdrop-blur-sm transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50 min-h-[48px]"
                            >
                                {copiedNumber ? 'Copied!' : 'Copy number'}
                            </button>
                        </div>
                    </div>
                </div>

                {activeLabNotice && (
                    <div className={`mb-4 sm:mb-5 rounded-2xl border p-4 shadow-sm transition-all ${
                        activeLabNotice.isSummoned
                            ? 'border-amber-400 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-100/60 text-amber-950 shadow-amber-200/50 ring-2 ring-amber-400/50'
                            : 'border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50/60 text-blue-950 shadow-blue-50'
                    }`}>
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                            <div className="flex items-start sm:items-center gap-3">
                                <div className={`h-11 w-11 rounded-xl flex items-center justify-center flex-shrink-0 ${
                                    activeLabNotice.isSummoned
                                        ? 'bg-amber-500 text-white shadow-md animate-pulse'
                                        : 'bg-blue-600 text-white'
                                }`}>
                                    <FaFlask className="h-5 w-5" />
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                            activeLabNotice.isSummoned ? 'bg-amber-200 text-amber-900' : 'bg-blue-200 text-blue-900'
                                        }`}>
                                            {activeLabNotice.isSummoned ? '🚨 Action Required: Summoned to Lab' : '📋 Lab Investigation In Progress'}
                                        </span>
                                    </div>
                                    <h3 className="text-sm sm:text-base font-bold mt-1">
                                        {activeLabNotice.isSummoned
                                            ? `Please report to the Laboratory Desk immediately for: ${activeLabNotice.testName}`
                                            : `Lab Order: ${activeLabNotice.testName}`}
                                    </h3>
                                    <p className="text-xs opacity-80 mt-0.5">
                                        Ordered by {activeLabNotice.doctorName} • Present your student ID to the lab technician.
                                    </p>
                                </div>
                            </div>
                            <Link
                                to="/student/lab-requests"
                                className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold shadow-sm transition min-h-[40px] flex-shrink-0 ${
                                    activeLabNotice.isSummoned
                                        ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-300'
                                        : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-200'
                                }`}
                            >
                                <span>{activeLabNotice.isSummoned ? 'Proceed to Lab' : 'View Lab Details'}</span>
                                <FaArrowRight className="h-3.5 w-3.5" />
                            </Link>
                        </div>
                    </div>
                )}

                <div className="relative mb-5 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 md:p-6">
                    <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-600" />
                    <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between md:gap-3">
                        <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-700">Student Account</p>
                            <h2 className="mt-1 text-lg font-extrabold text-slate-900 sm:text-xl">Your clinic access</h2>
                        </div>
                        <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-[11px] font-bold text-cyan-700 w-fit">
                            <span className="h-2 w-2 rounded-full bg-cyan-500 animate-pulse" />
                            Active Portal
                        </div>
                    </div>

                    <div className="mt-4 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4 md:grid-cols-[1.2fr_0.8fr]">
                        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 sm:p-4">
                            <div className="mb-2.5 flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-sm shadow-cyan-500/25">
                                    <FaIdCard className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Student ID</p>
                                    <p className="text-xs text-slate-600 hidden sm:block">Use this ID for clinic access and queue tracking</p>
                                </div>
                            </div>

                            {editingId ? (
                                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                                    <input
                                        type="text"
                                        value={studentId}
                                        onChange={(e) => setStudentId(e.target.value)}
                                        className="flex-1 rounded-xl border border-cyan-200 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 transition min-h-[44px]"
                                        placeholder="e.g. STU-2025-001"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleStudentIdSave}
                                        disabled={savingId}
                                        className="min-h-[44px] rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm shadow-cyan-500/25 transition hover:from-cyan-500 hover:to-sky-500 disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                        {savingId ? 'Saving...' : 'Save'}
                                    </button>
                                </div>
                            ) : (
                                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 min-h-[44px] shadow-2xs">
                                    <div className="min-w-0 truncate font-bold text-slate-900 text-sm sm:text-base">{studentId || 'Not set yet'}</div>
                                    <button
                                        type="button"
                                        onClick={() => setEditingId(true)}
                                        className="shrink-0 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-bold text-cyan-700 transition hover:bg-cyan-100 min-h-[36px]"
                                    >
                                        Edit
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="rounded-2xl border border-cyan-200/70 bg-gradient-to-br from-cyan-50/80 via-white to-sky-50/60 p-3.5 sm:p-4">
                            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-700">Quick Summary</p>
                            <div className="mt-2.5 space-y-2 text-xs text-slate-700 sm:mt-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="min-w-0 break-words">Queue status</span>
                                    {queuePanel.loading ? (
                                        <span className="font-bold text-slate-900">Loading...</span>
                                    ) : queuePanel.hasEntry ? (
                                        <Link to="/student/queue" className={`font-bold flex items-center gap-1.5 hover:underline ${queuePanel.isCalled ? 'text-cyan-700 font-black animate-pulse' : 'text-cyan-700'}`}>
                                            <span className={`inline-block w-2 h-2 rounded-full ${queuePanel.isCalled ? 'bg-cyan-500 animate-ping' : 'bg-cyan-500'}`} />
                                            <span>#{queuePanel.queueNumber || '-'} • {queuePanel.isCalled ? 'Doctor Calling!' : queuePanel.status}</span>
                                        </Link>
                                    ) : (
                                        <Link to="/student/consultations" className="font-semibold text-slate-500 hover:text-cyan-700 hover:underline">
                                            Not in queue
                                        </Link>
                                    )}
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="min-w-0 break-words">Pending requests</span>
                                    <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-[11px] font-bold text-cyan-800">{stats.loading ? '...' : stats.pending}</span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="min-w-0 break-words">Lab tracking</span>
                                    <span className="font-bold text-cyan-700"><Link to="/student/lab-requests" className="hover:underline">Open →</Link></span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="min-w-0 break-words">Consultation queue</span>
                                    <span className="font-bold text-cyan-700"><Link to="/student/queue" className="hover:underline">View →</Link></span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="min-w-0 break-words">Profile</span>
                                    <span className="font-bold text-cyan-700"><Link to="/student/profile" className="hover:underline">View →</Link></span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                    <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-lg hover:shadow-cyan-500/10">
                        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-500 to-sky-500" />
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-sm shadow-cyan-500/25">
                                <FaClipboardList className="h-4 w-4" />
                            </div>
                            <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">Visits</span>
                        </div>
                        <div className="text-2xl font-extrabold text-slate-900 sm:text-3xl">{stats.loading ? '...' : stats.consultations}</div>
                        <p className="mt-1 text-xs font-medium text-slate-500 truncate">Total requests</p>
                    </div>

                    <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-lg hover:shadow-cyan-500/10">
                        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-sky-500 to-blue-600" />
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/25">
                                <FaBrain className="h-4 w-4" />
                            </div>
                            <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">Buddy</span>
                        </div>
                        <div className="text-2xl font-extrabold text-slate-900 sm:text-3xl">{stats.loading ? '...' : stats.mentalBuddy}</div>
                        <p className="mt-1 text-xs font-medium text-slate-500 truncate">Mental health</p>
                    </div>

                    <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-lg hover:shadow-cyan-500/10">
                        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-600 to-blue-600" />
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-sm shadow-rose-500/25">
                                <FaHeartPulse className="h-4 w-4" />
                            </div>
                            <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">HIV</span>
                        </div>
                        <div className="text-2xl font-extrabold text-slate-900 sm:text-3xl">{stats.loading ? '...' : stats.hivCounselling}</div>
                        <p className="mt-1 text-xs font-medium text-slate-500 truncate">Check-ins</p>
                    </div>

                    <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-lg hover:shadow-cyan-500/10">
                        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-sky-400 to-cyan-600" />
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-sm shadow-amber-500/25">
                                <FaBell className="h-4 w-4" />
                            </div>
                            <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">Alerts</span>
                        </div>
                        <div className="text-2xl font-extrabold text-slate-900 sm:text-3xl">{stats.loading ? '...' : stats.notifications}</div>
                        <p className="mt-1 text-xs font-medium text-slate-500 truncate">Unread updates</p>
                    </div>
                </div>

                <div className="mb-5 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5 md:p-6">
                    <div className="mb-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-700">Recent alerts</p>
                            <h3 className="mt-1 text-lg font-extrabold text-slate-900">Latest clinic updates</h3>
                        </div>
                        <Link to="/student/notifications" className="rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-bold text-cyan-700 transition hover:bg-cyan-100">
                            View all
                        </Link>
                    </div>

                    {recentNotifications.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-cyan-200 bg-cyan-50/40 p-5 text-center text-sm text-slate-600 break-words">
                            No notifications yet. You will see doctor and lab updates here.
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {recentNotifications.map((item) => (
                                <div key={item.id} className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 transition hover:border-cyan-200 hover:bg-cyan-50/30">
                                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-xs">
                                        <FaBell className="h-3.5 w-3.5" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="truncate text-sm font-bold text-slate-900">{item.title || 'Clinic update'}</p>
                                            {!item.read && (
                                                <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.2em] text-cyan-700">
                                                    New
                                                </span>
                                            )}
                                        </div>
                                        <p className="mt-1 text-xs text-slate-600 break-words">{item.message}</p>
                                        <p className="mt-2 text-[9px] uppercase tracking-[0.2em] text-slate-400">
                                            {item.createdAt ? new Date(item.createdAt).toLocaleString() : 'Just now'}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                    <Link to="/student/consultations" className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-cyan-600 via-sky-600 to-blue-700 p-5 text-white shadow-lg shadow-cyan-600/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-cyan-600/30 sm:p-6">
                        <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/15 blur-2xl" />
                        <div className="relative z-10 flex items-center justify-between gap-2">
                            <h3 className="text-lg font-extrabold text-white">Consultation hub</h3>
                            <FaArrowRight className="h-4 w-4 text-cyan-100 transition-transform group-hover:translate-x-1" />
                        </div>
                        <p className="relative z-10 mt-2 text-xs text-cyan-100/90 break-words sm:text-sm">Schedule visits, track submissions, and review your health records.</p>
                    </Link>

                    <Link to="/student/profile" className="group rounded-2xl border border-cyan-200/80 bg-gradient-to-br from-white via-cyan-50/40 to-sky-50/70 p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-md sm:p-6">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-lg font-extrabold text-slate-900">My profile</h3>
                            <FaArrowRight className="h-4 w-4 text-cyan-600 transition-transform group-hover:translate-x-1" />
                        </div>
                        <p className="mt-2 text-xs text-slate-600 break-words sm:text-sm">Manage your details, student ID, and clinic preferences.</p>
                    </Link>
                </div>
            </main>
        </div>
    )
}
