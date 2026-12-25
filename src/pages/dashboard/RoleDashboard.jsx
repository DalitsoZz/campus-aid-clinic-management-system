import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { getRoleMeta, getRoleRoute } from '../../config/roles'
import { collection, query, where, onSnapshot, doc, setDoc, orderBy, limit } from 'firebase/firestore'
import toast from 'react-hot-toast'
import { db } from '../../firebase/config'
import { FaUsers, FaUserCheck, FaClipboardList, FaFilePdf, FaShieldHalved, FaArrowRight, FaChartLine, FaBell, FaPhone, FaLocationDot, FaClock } from 'react-icons/fa6'

const overviewStats = {
    student: ['Active consultations', 'Pending prescriptions', 'Unread notifications'],
    doctor: ['Today’s consultations', 'Pending reviews', 'Queue size'],
    pharmacist: ['Pending prescriptions', 'Dispensed today', 'Fulfillment rate'],
    labTechnician: ['Pending tests', 'Completed tests', 'Result uploads'],
    nurse: ['Queue activity', 'Consultations created', 'Patient search'],
    mentalHealthCounselor: ['Session requests', 'Assigned patients', 'New messages'],
    hivProfessional: ['HIV sessions', 'Accepted cases', 'Resources accessed'],
    receptionist: ['Frontend queue', 'Appointments', 'Billing activity'],
    admin: ['Total users', 'Consultations', 'Audit activity']
}

export default function RoleDashboard() {
    const { currentUser, userRole } = useAuth()
    const activeRole = userRole || 'student'
    const roleMeta = getRoleMeta(activeRole)
    const stats = overviewStats[activeRole] || overviewStats.student

    const [counts, setCounts] = useState([0, 0, 0])
    const [adminStats, setAdminStats] = useState({
        staff: 0,
        pendingApprovals: 0,
        consultations: 0,
        auditLogs: 0,
        queue: 0
    })
    const [emergencyPhone, setEmergencyPhone] = useState('')
    const [emergencyPhoneInput, setEmergencyPhoneInput] = useState('')
    const [emergencySaving, setEmergencySaving] = useState(false)
    const [emergencyError, setEmergencyError] = useState('')
    const [emergencyAlerts, setEmergencyAlerts] = useState([])

    useEffect(() => {
        if (!currentUser) return

        const unsubscribes = []

        const today = new Date().toISOString().split('T')[0]

        const listen = (q, idx, transform) => {
            const unsub = onSnapshot(q, (snap) => {
                const value = typeof transform === 'function' ? transform(snap) : snap.docs.length
                setCounts(prev => {
                    const next = [...prev]
                    next[idx] = value
                    return next
                })
            }, (err) => {
                console.error('Dashboard stat listener error:', err)
            })
            unsubscribes.push(unsub)
        }

        if (activeRole === 'doctor') {
            // Today's appointments (unresolved general consultations for this doctor or unassigned)
            listen(collection(db, 'appointments'), 0, (snap) => {
                return snap.docs.filter(d => {
                    const data = d.data()
                    const s = (data.status || '').toLowerCase()
                    const isToday = data.appointmentDate === today || (data.createdAt && data.createdAt.startsWith(today))
                    const isForDoctor = data.doctorId === currentUser.uid || !data.doctorId
                    const isGeneral = data.appointmentType !== 'mental_buddy' && data.appointmentType !== 'hiv_counselling'
                    return isToday && isForDoctor && isGeneral && !['completed', 'cancelled', 'rejected', 'discarded'].includes(s)
                }).length
            })
            // Pending prescriptions for this doctor
            listen(query(collection(db, 'prescriptions'), where('doctorId', '==', currentUser.uid), where('status', '==', 'pending')), 1)
            // Live Queue size (active patients waiting on floor in studentQueue)
            listen(collection(db, 'studentQueue'), 2, (snap) => {
                return snap.docs.filter(d => {
                    const s = (d.data().status || '').toLowerCase()
                    return s !== 'served' && s !== 'cancelled' && s !== 'rejected' && s !== 'discarded'
                }).length
            })
        } else if (activeRole === 'receptionist') {
            listen(collection(db, 'studentQueue'), 0, (snap) => snap.docs.filter(d => {
                const s = (d.data().status || '').toLowerCase()
                return s !== 'served' && s !== 'cancelled' && s !== 'rejected' && s !== 'discarded'
            }).length)
            listen(query(collection(db, 'appointments'), where('appointmentDate', '==', today)), 1)
            listen(query(collection(db, 'invoices')), 2)
        } else if (activeRole === 'admin') {
            const staffRef = collection(db, 'staffData')
            const studentRef = collection(db, 'staffData')
            const apptRef = collection(db, 'appointments')
            const auditRef = collection(db, 'auditLogs')
            const emergencyRef = doc(db, 'systemSettings', 'emergencyResponse')
            const emergencyAlertsRef = query(collection(db, 'emergencyAlerts'), orderBy('createdAt', 'desc'), limit(20))

            const settingsUnsub = onSnapshot(emergencyRef, (snap) => {
                const data = snap.data() || {}
                const value = data.emergencyPhone || ''
                setEmergencyPhone(value)
                setEmergencyPhoneInput(value)
            })

            const alertsUnsub = onSnapshot(emergencyAlertsRef, (snap) => {
                const records = snap.docs.map(docSnap => ({
                    id: docSnap.id,
                    ...docSnap.data(),
                    createdAtLabel: docSnap.data().createdAt ? new Date(docSnap.data().createdAt).toLocaleString() : 'Unknown time'
                }))
                setEmergencyAlerts(records)
            }, (err) => {
                // Suppress permission-denied errors in development
                if (err.code !== 'permission-denied') {
                    console.error('Emergency alerts listener error:', err)
                }
            })

            const staffUnsub = onSnapshot(staffRef, (snap) => {
                const staffOnly = snap.docs.filter(d => d.data().role !== 'student').length
                setAdminStats(prev => ({ ...prev, staff: staffOnly }))
            })

            const pendingUnsub = onSnapshot(studentRef, (snap) => {
                const pending = snap.docs.filter(d => d.data().role === 'student' && d.data().approved !== true).length
                setAdminStats(prev => ({ ...prev, pendingApprovals: pending }))
            })

            const consultationUnsub = onSnapshot(apptRef, (snap) => {
                setAdminStats(prev => ({ ...prev, consultations: snap.docs.length }))
            })

            const auditUnsub = onSnapshot(auditRef, (snap) => {
                setAdminStats(prev => ({ ...prev, auditLogs: snap.docs.length }))
            })

            const queueUnsub = onSnapshot(collection(db, 'studentQueue'), (snap) => {
                const queueCount = snap.docs.filter(d => {
                    const s = (d.data().status || '').toLowerCase()
                    return s !== 'served' && s !== 'cancelled' && s !== 'rejected' && s !== 'discarded'
                }).length
                setAdminStats(prev => ({ ...prev, queue: queueCount }))
            })

            unsubscribes.push(settingsUnsub, alertsUnsub, staffUnsub, pendingUnsub, consultationUnsub, auditUnsub, queueUnsub)
        } else if (activeRole === 'labTechnician') {
            listen(query(collection(db, 'labRequests'), where('status', '==', 'pending')), 0)
            listen(query(collection(db, 'labRequests'), where('status', '==', 'completed')), 1)
            listen(query(collection(db, 'labReports')), 2)
        } else {
            listen(query(collection(db, 'appointments'), where('appointmentDate', '==', today)), 0)
            listen(query(collection(db, 'prescriptions'), where('prescriptionDate', '==', today)), 1)
            listen(query(collection(db, 'notifications'), where('userId', '==', currentUser.uid)), 2)
        }

        return () => unsubscribes.forEach(u => u && u())
    }, [activeRole, currentUser])

    const adminMetricCards = [
        {
            label: 'Staff Accounts',
            value: adminStats.staff,
            icon: FaUsers,
            iconBg: 'bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-md shadow-cyan-500/25',
            bar: 'from-cyan-500 to-sky-500',
            href: '/admin/staff'
        },
        {
            label: 'Pending Approvals',
            value: adminStats.pendingApprovals,
            icon: FaUserCheck,
            iconBg: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md shadow-sky-500/25',
            bar: 'from-sky-500 to-blue-600',
            href: '/admin/staff'
        },
        {
            label: 'Consultations',
            value: adminStats.consultations,
            icon: FaClipboardList,
            iconBg: 'bg-gradient-to-br from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-600/25',
            bar: 'from-cyan-600 to-blue-600',
            href: '/doctor/consultations'
        },
        {
            label: 'Queue Activity',
            value: adminStats.queue,
            icon: FaBell,
            iconBg: 'bg-gradient-to-br from-sky-400 to-cyan-600 text-white shadow-md shadow-cyan-500/25',
            bar: 'from-sky-400 to-cyan-600',
            href: '/receptionist/tokens'
        }
    ]

    const adminActions = [
        { label: 'Staff management', description: 'Create, review, and deactivate staff accounts.', href: '/admin/staff', icon: FaUsers, iconBg: 'bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-sm shadow-cyan-500/25' },
        { label: 'Reports', description: 'View and download comprehensive system reports in PDF format.', href: '/admin/reports', icon: FaChartLine, iconBg: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-sm shadow-sky-500/25' },
        { label: 'Audit log', description: 'Review system activity and approval history.', href: '/admin/audit-logs', icon: FaShieldHalved, iconBg: 'bg-gradient-to-br from-cyan-600 to-blue-700 text-white shadow-sm shadow-cyan-600/25' },
        { label: 'Operational overview', description: 'Monitor consultations, queue flow, and service activity.', href: '/receptionist', icon: FaChartLine, iconBg: 'bg-gradient-to-br from-sky-400 to-cyan-600 text-white shadow-sm shadow-cyan-500/25' }
    ]

    const handleEmergencyPhoneSave = async (event) => {
        event.preventDefault()
        if (!currentUser || !emergencyPhoneInput.trim()) return

        const cleanPhone = emergencyPhoneInput.replace(/\s+/g, '')

        setEmergencySaving(true)
        setEmergencyError('')
        try {
            await setDoc(doc(db, 'systemSettings', 'emergencyResponse'), {
                emergencyPhone: cleanPhone,
                updatedBy: currentUser.uid,
                updatedByName: currentUser.displayName || currentUser.email || 'Admin',
                updatedAt: new Date().toISOString()
            }, { merge: true })
            setEmergencyPhone(cleanPhone)
            toast.success('Emergency number saved')
        } catch (error) {
            console.error('Error saving emergency phone:', error)
            setEmergencyError(String(error.message || error))
            toast.error('Failed to save emergency number')
        } finally {
            setEmergencySaving(false)
        }
    }

    return (
        <div className="text-slate-900">
            <div className="mx-auto max-w-6xl px-3 py-4 sm:px-4 sm:py-5 md:px-6 md:py-8">
                {activeRole === 'admin' ? (
                    <div className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-cyan-950 to-sky-900 p-5 text-white shadow-xl shadow-cyan-950/20 sm:p-7">
                        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-cyan-400/20 blur-3xl" />
                        <div className="pointer-events-none absolute -bottom-12 left-1/3 h-40 w-40 rounded-full bg-sky-400/15 blur-3xl" />
                        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                            <div>
                                <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-cyan-200 backdrop-blur-sm">
                                    <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
                                    Live System Telemetry
                                </div>
                                <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Admin Command Center</h1>
                                <p className="mt-1.5 max-w-2xl text-sm text-cyan-100/80 sm:text-base">Monitor all system activity, staff, patient flow, billing, and approval operations from one place.</p>
                            </div>
                            <div className="flex flex-wrap gap-2.5">
                                <Link to="/admin/staff" className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-cyan-500/25 transition hover:bg-cyan-400 active:scale-95 sm:text-sm">
                                    <FaUsers className="h-4 w-4" />
                                    Staff
                                </Link>
                                <Link to="/admin/audit-logs" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/20 active:scale-95 sm:text-sm">
                                    <FaShieldHalved className="h-4 w-4 text-cyan-300" />
                                    Audit Logs
                                </Link>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm sm:rounded-3xl sm:p-5 md:flex-row md:items-center md:justify-between md:p-6">
                        <div>
                            <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{`${roleMeta.label} Dashboard`}</h1>
                            <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">{roleMeta.description}</p>
                        </div>
                    </div>
                )}

                {activeRole === 'admin' ? (
                    <>
                        <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                            {adminMetricCards.map(({ label, value, icon: Icon, iconBg, bar, href }) => (
                                <Link key={label} to={href} className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-lg hover:shadow-cyan-500/10 active:scale-[0.98] sm:p-5 flex flex-col justify-between">
                                    <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${bar}`} />
                                    <div className="mb-3 flex items-center justify-between">
                                        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconBg} sm:h-11 sm:w-11`}>
                                            <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                                        </div>
                                        <FaArrowRight className="h-3.5 w-3.5 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-cyan-600 sm:h-4 sm:w-4" />
                                    </div>
                                    <div>
                                        <div className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{value}</div>
                                        <div className="mt-1 text-xs font-medium text-slate-500 sm:text-sm leading-tight">{label}</div>
                                    </div>
                                </Link>
                            ))}
                        </div>

                        <div className="mb-6 grid gap-4 md:grid-cols-2">
                            <div className="relative overflow-hidden rounded-2xl border border-cyan-200/80 bg-gradient-to-br from-cyan-50/90 via-white to-sky-50/80 p-5 shadow-sm sm:p-6">
                                <div className="mb-3 flex items-center gap-3">
                                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-sm shadow-cyan-500/25">
                                        <FaPhone className="h-4 w-4" />
                                    </div>
                                    <span className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-800 sm:text-sm">Emergency Hotline</span>
                                </div>
                                <form onSubmit={handleEmergencyPhoneSave} className="space-y-4">
                                    <label className="block text-sm font-medium text-slate-700">
                                        Hotline receiving student emergency calls
                                        <input
                                            type="tel"
                                            value={emergencyPhoneInput}
                                            onChange={(event) => setEmergencyPhoneInput(event.target.value)}
                                            placeholder="e.g. +260977123456"
                                            className="mt-2 w-full rounded-xl border border-cyan-200 bg-white px-4 py-3 text-base text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 sm:text-sm"
                                        />
                                    </label>
                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                        <div className="text-xs text-slate-600 sm:text-sm truncate">Current: <span className="font-bold text-cyan-800">{emergencyPhone || 'Not configured'}</span></div>
                                        <button
                                            type="submit"
                                            disabled={emergencySaving || !emergencyPhoneInput.trim()}
                                            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-cyan-500/25 transition hover:from-cyan-500 hover:to-sky-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            {emergencySaving ? 'Saving...' : 'Save number'}
                                        </button>
                                    </div>
                                    {emergencyError && (
                                        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{emergencyError}</div>
                                    )}
                                </form>
                            </div>

                            <Link to="/admin/reports" className="group relative flex flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-cyan-600 via-sky-600 to-blue-700 p-5 text-white shadow-lg shadow-cyan-600/20 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-cyan-600/30 sm:p-6 active:scale-[0.99]">
                                <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/10 blur-2xl" />
                                <div className="relative z-10">
                                    <div className="mb-3 flex items-center gap-3">
                                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                                            <FaFilePdf className="h-4 w-4 text-white" />
                                        </div>
                                        <span className="text-xs uppercase tracking-[0.18em] text-cyan-100 font-bold sm:text-sm">Reports</span>
                                        <FaArrowRight className="ml-auto h-4 w-4 text-cyan-200 transition-transform group-hover:translate-x-1" />
                                    </div>
                                    <div className="text-2xl font-extrabold tracking-tight text-white">Generate PDF Reports</div>
                                    <div className="mt-2 text-sm text-cyan-100/90">Download system audit logs, consultation histories, and staff directories.</div>
                                </div>
                                <div className="relative z-10 mt-5 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white">
                                    Open Report Center <FaArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
                                </div>
                            </Link>
                        </div>

                        <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4">
                            <Link to="/admin/audit-logs" className="group flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-md sm:p-5">
                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 text-cyan-400 shadow-sm">
                                    <FaShieldHalved className="h-5 w-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Audit Activity</div>
                                    <div className="text-2xl font-extrabold text-slate-900 sm:text-3xl">{adminStats.auditLogs}</div>
                                    <div className="mt-0.5 text-xs text-slate-500 hidden sm:block">Security, approval, and operational events logged</div>
                                </div>
                            </Link>

                            <Link to="/admin/staff" className="group flex items-center gap-4 rounded-2xl border border-cyan-200/70 bg-gradient-to-br from-white to-cyan-50/50 p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-md sm:p-5">
                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-sm shadow-cyan-500/25">
                                    <FaUserCheck className="h-5 w-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-700">Pending Approvals</div>
                                    <div className="text-2xl font-extrabold text-slate-900 sm:text-3xl">{adminStats.pendingApprovals}</div>
                                    <div className="mt-0.5 text-xs text-slate-500 hidden sm:block">Student registrations awaiting review</div>
                                </div>
                            </Link>
                        </div>

                        <div className="mb-6 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 md:p-6">
                            <div className="mb-4 flex items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-base font-bold text-slate-900 sm:text-xl">Emergency call log</h2>
                                    <p className="mt-1 text-xs text-slate-600 sm:text-sm">Student-triggered emergency calls with location details captured before dialing.</p>
                                </div>
                            </div>

                            {/* Mobile Card View */}
                            <div className="space-y-3 md:hidden">
                                {emergencyAlerts.length > 0 ? emergencyAlerts.map((alert) => {
                                    const coords = alert.coordinates || {}
                                    const coordinatesText = coords.latitude !== undefined && coords.longitude !== undefined
                                        ? `${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}`
                                        : 'Unavailable'

                                    return (
                                        <div key={alert.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                                            <div className="flex items-start justify-between gap-2 mb-2">
                                                <div>
                                                    <div className="font-bold text-slate-900 text-sm">{alert.studentName || alert.studentEmail || 'Unknown student'}</div>
                                                    <div className="text-[11px] text-slate-500 truncate">{alert.studentEmail || 'No email recorded'}</div>
                                                </div>
                                                <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 shrink-0">
                                                    {alert.status || 'logged'}
                                                </span>
                                            </div>
                                            <div className="mt-2 space-y-1.5 pt-2 border-t border-slate-200/60">
                                                <div className="flex items-center justify-between text-[11px]">
                                                    <span className="text-slate-500">Phone:</span>
                                                    <span className="font-semibold text-cyan-700">{alert.emergencyPhone || 'Not set'}</span>
                                                </div>
                                                <div className="flex items-center justify-between text-[11px]">
                                                    <span className="flex items-center gap-1 text-slate-500">
                                                        <FaLocationDot className="h-3 w-3 text-slate-700" /> Coords:
                                                    </span>
                                                    <span>{coordinatesText}</span>
                                                </div>
                                                <div className="flex items-center justify-between text-[11px]">
                                                    <span className="flex items-center gap-1 text-slate-500">
                                                        <FaClock className="h-3 w-3 text-slate-400" /> Time:
                                                    </span>
                                                    <span className="text-slate-600">{alert.createdAtLabel || 'Unknown'}</span>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                }) : (
                                    <div className="py-6 text-center text-sm text-slate-500">
                                        No emergency calls have been logged yet.
                                    </div>
                                )}
                            </div>

                            {/* Desktop Table View */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="min-w-full divide-y divide-slate-200">
                                    <thead>
                                        <tr className="text-left text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 sm:text-xs">
                                            <th className="pb-3 pr-4">Student</th>
                                            <th className="pb-3 pr-4">Emergency line</th>
                                            <th className="pb-3 pr-4">Coordinates</th>
                                            <th className="pb-3 pr-4">Time</th>
                                            <th className="pb-3 pr-4">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {emergencyAlerts.length > 0 ? emergencyAlerts.map((alert) => {
                                            const coords = alert.coordinates || {}
                                            const coordinatesText = coords.latitude !== undefined && coords.longitude !== undefined
                                                ? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`
                                                : 'Location unavailable'

                                            return (
                                                <tr key={alert.id} className="align-top text-xs text-slate-700 sm:text-sm">
                                                    <td className="py-3 pr-4">
                                                        <div className="font-semibold text-slate-900">{alert.studentName || alert.studentEmail || 'Unknown student'}</div>
                                                        <div className="text-[11px] text-slate-500">{alert.studentEmail || 'No email recorded'}</div>
                                                    </td>
                                                    <td className="py-3 pr-4 font-medium text-cyan-700">{alert.emergencyPhone || 'Not set'}</td>
                                                    <td className="py-3 pr-4">
                                                        <div className="flex items-center gap-2 text-slate-700">
                                                            <FaLocationDot className="h-3.5 w-3.5 text-slate-900" />
                                                            <span>{coordinatesText}</span>
                                                        </div>
                                                        {coords.accuracy ? <div className="mt-1 text-[11px] text-slate-500">Accuracy: ±{Math.round(coords.accuracy)}m</div> : null}
                                                    </td>
                                                    <td className="py-3 pr-4">
                                                        <div className="flex items-center gap-2">
                                                            <FaClock className="h-3.5 w-3.5 text-slate-400" />
                                                            <span>{alert.createdAtLabel || 'Unknown'}</span>
                                                        </div>
                                                    </td>
                                                    <td className="py-3 pr-4">
                                                        <span className="rounded-full bg-cyan-100 px-2.5 py-1 text-[10px] font-semibold text-cyan-700 sm:text-xs">{alert.status || 'logged'}</span>
                                                    </td>
                                                </tr>
                                            )
                                        }) : (
                                            <tr>
                                                <td colSpan="5" className="py-8 text-center text-sm text-slate-500">
                                                    No emergency calls have been logged yet.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
                            <div className="mb-5 flex items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-base font-extrabold text-slate-900 sm:text-xl">Admin Quick Actions</h2>
                                    <p className="text-xs text-slate-500 sm:text-sm">Jump directly to core administrative workflows</p>
                                </div>
                                <Link to="/admin/staff" className="rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-cyan-500/25 transition hover:from-cyan-500 hover:to-sky-500 sm:text-sm active:scale-95">
                                    Manage staff
                                </Link>
                            </div>

                            <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 xl:grid-cols-4">
                                {adminActions.map(({ label, description, href, icon: Icon, iconBg }) => (
                                    <Link key={label} to={href} className="group rounded-2xl border border-slate-200/80 bg-gradient-to-b from-white to-slate-50/70 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-md hover:shadow-cyan-500/10 active:scale-[0.98]">
                                        <div className="mb-3 flex items-center justify-between">
                                            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconBg}`}>
                                                <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                                            </div>
                                            <FaArrowRight className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-cyan-600" />
                                        </div>
                                        <div className="text-base font-bold text-slate-900 sm:text-lg">{label}</div>
                                        <div className="mt-1.5 text-xs text-slate-600 sm:text-sm">{description}</div>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    </>
                ) : (
                    <>
                        <div className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-3">
                            {stats.map((stat, index) => (
                                <div key={stat} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                                    <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Metric {index + 1}</div>
                                    <div className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">{counts[index] ?? '—'}</div>
                                    <div className="mt-1 text-xs text-slate-600 sm:text-sm">{stat}</div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>
        </div>
    )
}
