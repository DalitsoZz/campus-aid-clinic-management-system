import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore'
import { db } from '../firebase/config'
import { useAuth } from '../hooks/useAuth'
import EmergencyWidget from './EmergencyWidget'
import NotificationCenter from './NotificationCenter'
import {
    FaArrowRightFromBracket,
    FaBell,
    FaCalendarCheck,
    FaClipboardList,
    FaFileInvoiceDollar,
    FaGaugeHigh,
    FaHouse,
    FaIdCard,
    FaPills,
    FaShieldHalved,
    FaHeartPulse,
    FaShieldHeart,
    FaUser,
    FaUserDoctor,
    FaUserGear,
    FaUserNurse,
    FaUsers,
    FaHashtag,
    FaChartSimple,
    FaBars,
    FaXmark,
} from 'react-icons/fa6'

const NAV_ITEMS = {
    student: [
        { label: 'Dashboard', to: '/student', icon: FaGaugeHigh },
        { label: 'General Consultation', to: '/student/consultations', icon: FaClipboardList },
        { label: 'Mental Buddy', to: '/student/mental-buddy', icon: FaHeartPulse },
        { label: 'HIV Counselling', to: '/student/hiv-counselling', icon: FaShieldHeart },
        { label: 'Notifications', to: '/student/notifications', icon: FaBell },
        { label: 'Queue', to: '/student/queue', icon: FaHashtag },
        { label: 'Lab Requests', to: '/student/lab-requests', icon: FaClipboardList },
        { label: 'Profile', to: '/student/profile', icon: FaIdCard, profile: true },
    ],
    doctor: [
        { label: 'Dashboard', to: '/doctor', icon: FaGaugeHigh },
        { label: 'Consultations', to: '/doctor/consultations', icon: FaClipboardList },
        { label: 'Queue', to: '/doctor/tokens', icon: FaHashtag },
        { label: 'Prescriptions', to: '/doctor/prescriptions', icon: FaPills },
        { label: 'Lab Results', to: '/doctor/lab-results', icon: FaClipboardList },
        { label: 'Notifications', to: '#', icon: FaBell },
    ],
    receptionist: [
        { label: 'Dashboard', to: '/receptionist', icon: FaGaugeHigh },
        { label: 'Appointments', to: '/receptionist/appointments', icon: FaCalendarCheck },
        { label: 'Tokens', to: '/receptionist/tokens', icon: FaHashtag },
        { label: 'Billing', to: '/receptionist/billing', icon: FaFileInvoiceDollar },
        { label: 'Reports', to: '/receptionist/billing/reports', icon: FaChartSimple },
        { label: 'Notifications', to: '#', icon: FaBell },
    ],
    nurse: [
        { label: 'Dashboard', to: '/nurse', icon: FaGaugeHigh },
        { label: 'Queue', to: '/nurse/queue', icon: FaHashtag },
        { label: 'Consultations', to: '/nurse/consultations', icon: FaClipboardList },
        { label: 'Patients', to: '/nurse/patients', icon: FaUsers },
        { label: 'Notifications', to: '#', icon: FaBell },
    ],
    admin: [
        { label: 'Dashboard', to: '/admin', icon: FaGaugeHigh },
        { label: 'Staff', to: '/admin/staff', icon: FaUserGear },
        { label: 'Reports', to: '/admin/reports', icon: FaChartSimple },
        { label: 'Access Logs', to: '/admin/audit-logs', icon: FaShieldHalved },
        { label: 'Notifications', to: '#', icon: FaBell },
    ],
    pharmacist: [
        { label: 'Dashboard', to: '/pharmacist', icon: FaGaugeHigh },
        { label: 'Prescriptions', to: '/pharmacist', icon: FaPills },
        { label: 'Notifications', to: '#', icon: FaBell },
    ],
    labTechnician: [
        { label: 'Dashboard', to: '/lab-technician', icon: FaGaugeHigh },
        { label: 'Notifications', to: '#', icon: FaBell },
    ],
    mentalHealthCounselor: [
        { label: 'Dashboard', to: '/mental-health-counselor', icon: FaGaugeHigh },
        { label: 'Mental Buddy Requests', to: '/mental-health-counselor/requests', icon: FaHeartPulse },
        { label: 'Patients', to: '/mental-health-counselor/patients', icon: FaUsers },
        { label: 'Notifications', to: '#', icon: FaBell },
    ],
    hivProfessional: [
        { label: 'Dashboard', to: '/hiv-professional', icon: FaGaugeHigh },
        { label: 'Counselling Requests', to: '/hiv-professional/requests', icon: FaShieldHeart },
        { label: 'Patients', to: '/hiv-professional/patients', icon: FaUsers },
        { label: 'Notifications', to: '#', icon: FaBell },
    ],
}

// Curated 4 bottom navigation tabs per role for Facebook-style thumb navigation
const BOTTOM_NAV_TABS = {
    student: [
        { label: 'Home', to: '/student', icon: FaGaugeHigh },
        { label: 'Consult', to: '/student/consultations', icon: FaClipboardList },
        { label: 'Queue', to: '/student/queue', icon: FaHashtag },
        { label: 'Profile', to: '/student/profile', icon: FaIdCard },
    ],
    doctor: [
        { label: 'Home', to: '/doctor', icon: FaGaugeHigh },
        { label: 'Consult', to: '/doctor/consultations', icon: FaClipboardList },
        { label: 'Queue', to: '/doctor/tokens', icon: FaHashtag },
        { label: 'Prescribe', to: '/doctor/prescriptions', icon: FaPills },
    ],
    receptionist: [
        { label: 'Home', to: '/receptionist', icon: FaGaugeHigh },
        { label: 'Appts', to: '/receptionist/appointments', icon: FaCalendarCheck },
        { label: 'Tokens', to: '/receptionist/tokens', icon: FaHashtag },
        { label: 'Billing', to: '/receptionist/billing', icon: FaFileInvoiceDollar },
    ],
    nurse: [
        { label: 'Home', to: '/nurse', icon: FaGaugeHigh },
        { label: 'Queue', to: '/nurse/queue', icon: FaHashtag },
        { label: 'Triage', to: '/nurse/consultations', icon: FaClipboardList },
        { label: 'Patients', to: '/nurse/patients', icon: FaUsers },
    ],
    admin: [
        { label: 'Home', to: '/admin', icon: FaGaugeHigh },
        { label: 'Staff', to: '/admin/staff', icon: FaUserGear },
        { label: 'Reports', to: '/admin/reports', icon: FaChartSimple },
        { label: 'Logs', to: '/admin/audit-logs', icon: FaShieldHalved },
    ],
}

export default function AppShell({ children }) {
    const { currentUser, userRole, logout } = useAuth()
    const location = useLocation()
    const navigate = useNavigate()
    const [avatar, setAvatar] = useState('')
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
    const [notificationPanelOpen, setNotificationPanelOpen] = useState(false)
    const [unreadCount, setUnreadCount] = useState(0)

    // Load avatar from localStorage when user changes
    useEffect(() => {
        if (!currentUser?.uid) {
            setAvatar('')
            return
        }
        try {
            const saved = localStorage.getItem(`profile_photo_${currentUser.uid}`)
            setAvatar(saved || '')
        } catch {
            setAvatar('')
        }
    }, [currentUser?.uid])

    useEffect(() => {
        if (!currentUser?.uid) {
            setUnreadCount(0)
            return
        }

        const q = query(
            collection(db, 'notifications'),
            where('userId', '==', currentUser.uid),
            orderBy('createdAt', 'desc')
        )

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const notifications = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
            setUnreadCount(notifications.filter((item) => !item.read).length)
        }, (error) => {
            console.error('Error fetching notifications for shell:', error)
            setUnreadCount(0)
        })

        return () => unsubscribe()
    }, [currentUser])

    const safeRole = userRole || 'student'
    const navItems = NAV_ITEMS[safeRole] || NAV_ITEMS.student
    const bottomTabs = BOTTOM_NAV_TABS[safeRole] || navItems.slice(0, 4)
    const displayName = currentUser?.displayName || currentUser?.email?.split('@')[0] || 'User'

    const handleLogout = async () => {
        try {
            await logout()
        } catch (error) {
            console.error('Logout error:', error)
        }
    }

    const handleAvatar = (event) => {
        const file = event.target.files?.[0]
        if (!file) return

        const reader = new FileReader()
        reader.onload = () => {
            const result = String(reader.result || '')
            setAvatar(result)
            try {
                localStorage.setItem(`profile_photo_${currentUser.uid}`, result)
            } catch {
                // ignore storage issues
            }
        }
        reader.readAsDataURL(file)
    }

    const handleOpenNotifications = () => setNotificationPanelOpen(true)
    const handleCloseNotifications = () => setNotificationPanelOpen(false)

    return (
        <div
            className="relative min-h-screen overflow-x-hidden bg-slate-50 text-slate-900 flex flex-col"
            style={{
                backgroundImage: 'linear-gradient(135deg, rgba(255,255,255,0.88), rgba(255,255,255,0.4)), url("/images/unzaclinicposter.jpg")',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundAttachment: 'fixed'
            }}
        >
            {/* Desktop ambient decorative borders */}
            <div className="pointer-events-none fixed inset-0 z-0 hidden md:block">
                <div className="absolute inset-0 border-[3px] border-transparent" style={{ boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.45)' }} />
                <div className="absolute inset-2 rounded-[24px] border border-white/40" />
                <div className="absolute inset-x-3 top-3 h-1 rounded-full bg-gradient-to-r from-cyan-500 via-sky-400 to-sky-500 opacity-80" />
                <div className="absolute inset-x-3 bottom-3 h-1 rounded-full bg-gradient-to-r from-cyan-500 via-sky-400 to-sky-500 opacity-80" />
                <div className="absolute inset-y-3 left-3 w-1 rounded-full bg-gradient-to-b from-cyan-500 via-sky-400 to-sky-500 opacity-80" />
                <div className="absolute inset-y-3 right-3 w-1 rounded-full bg-gradient-to-b from-cyan-500 via-sky-400 to-sky-500 opacity-80" />
            </div>

            <div className="fixed inset-0 bg-white/10 backdrop-blur-[1px] pointer-events-none" />

            {/* Mobile Drawer Backdrop */}
            {mobileMenuOpen && (
                <div
                    className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm transition-opacity md:hidden"
                    onClick={() => setMobileMenuOpen(false)}
                />
            )}

            {/* Mobile Navigation Drawer */}
            <div className={`fixed inset-y-0 left-0 z-50 w-[80vw] max-w-[300px] transform bg-white shadow-2xl transition-transform duration-300 ease-out md:hidden ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                <div className="flex h-full flex-col justify-between overflow-y-auto">
                    <div>
                        {/* Drawer Header */}
                        <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/80 p-4">
                            <div className="flex items-center gap-3">
                                <label className="relative flex h-11 w-11 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-cyan-500 bg-cyan-50 text-cyan-700 shadow-xs">
                                    {avatar ? (
                                        <img src={avatar} alt="Avatar" className="h-full w-full object-cover" />
                                    ) : (
                                        <FaUser className="h-5 w-5" />
                                    )}
                                    <input type="file" accept="image/*" className="hidden" onChange={handleAvatar} />
                                </label>
                                <div className="min-w-0">
                                    <div className="truncate text-sm font-bold text-slate-900">{displayName}</div>
                                    <div className="text-[11px] font-medium capitalize text-cyan-700">{safeRole}</div>
                                </div>
                            </div>
                            <button
                                onClick={() => setMobileMenuOpen(false)}
                                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70"
                                aria-label="Close menu"
                            >
                                <FaXmark className="h-5 w-5" />
                            </button>
                        </div>

                        {/* Drawer Navigation List */}
                        <nav className="space-y-1 p-3">
                            {navItems.map(({ label, to, icon: Icon, profile }) => {
                                const active = location.pathname === to || (profile && location.pathname.startsWith('/student'))
                                const isNotifications = to === '#'

                                return (
                                    <button
                                        key={label}
                                        type="button"
                                        onClick={() => {
                                            if (isNotifications) {
                                                handleOpenNotifications()
                                                setMobileMenuOpen(false)
                                                return
                                            }
                                            navigate(to)
                                            setMobileMenuOpen(false)
                                        }}
                                        className={[
                                            'flex w-full items-center gap-3.5 rounded-xl px-3.5 py-3 text-left text-sm font-semibold transition',
                                            isNotifications || active
                                                ? 'bg-cyan-50 text-cyan-700 border border-cyan-200/80'
                                                : 'text-slate-700 hover:bg-slate-100/80 active:bg-slate-200/60'
                                        ].join(' ')}
                                    >
                                        <Icon className="h-4.5 w-4.5 text-cyan-600 shrink-0" />
                                        <span className="truncate">{label}</span>
                                    </button>
                                )
                            })}
                        </nav>
                    </div>

                    {/* Drawer Footer with Log out */}
                    <div className="border-t border-slate-200/80 p-4">
                        <button
                            onClick={handleLogout}
                            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-100 text-sm font-bold text-slate-700 transition hover:bg-red-50 hover:text-red-700 active:scale-98"
                        >
                            <FaArrowRightFromBracket className="h-4 w-4" />
                            <span>Log out</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* Mobile Sticky Top Header (Facebook App style) */}
            <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/95 px-3 py-2.5 shadow-xs backdrop-blur-md md:hidden">
                <div className="flex items-center gap-2.5">
                    <div>
                        <div className="flex items-center gap-1.5">
                            <span className="flag-mask text-base font-black tracking-tight text-slate-900">Campus Aid</span>
                            <span className="rounded-full bg-cyan-50 px-1.5 py-0.2 text-[9px] font-bold uppercase text-cyan-700 border border-cyan-200">
                                {safeRole}
                            </span>
                        </div>
                        <div className="truncate text-[11px] font-medium text-slate-500 max-w-[140px]">
                            {displayName}
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={handleOpenNotifications}
                        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-700 shadow-xs active:scale-95"
                        aria-label="Open notifications"
                    >
                        <FaBell className="h-4 w-4 text-cyan-700" />
                        {unreadCount > 0 && (
                            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-black text-white shadow-xs">
                                {unreadCount}
                            </span>
                        )}
                    </button>
                    <button
                        onClick={() => setMobileMenuOpen(true)}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-700 shadow-xs active:scale-95"
                        aria-label="Open menu"
                    >
                        <FaBars className="h-4 w-4" />
                    </button>
                </div>
            </header>

            {/* Main Content Area */}
            <div className="relative z-10 w-full flex-1 px-2.5 py-3 sm:px-4 sm:py-4 md:px-5 md:py-5 pb-20 md:pb-6">
                <div className="flex w-full flex-col gap-3 md:flex-row md:gap-5">

                    {/* Desktop Fixed Sidebar */}
                    <aside className={`fixed top-5 bottom-5 hidden flex-col rounded-3xl border border-slate-200/90 bg-white/90 p-3 shadow-lg shadow-slate-200/40 backdrop-blur-md md:flex md:shrink-0 z-20 overflow-y-auto ${sidebarCollapsed ? 'w-20' : 'w-60 lg:w-64'} transition-all duration-200`}>
                        <div className="mb-4 flex items-center justify-between gap-2">
                            <div className={`flex items-center gap-2.5 ${sidebarCollapsed ? 'justify-center w-full' : ''}`}>
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-600 shadow-xs">
                                    <FaHeartPulse className="h-5 w-5" />
                                </div>
                                {!sidebarCollapsed && (
                                    <div>
                                        <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-700">Campus Aid</div>
                                        <div className="text-sm font-extrabold text-slate-900">Clinic</div>
                                    </div>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => setSidebarCollapsed((value) => !value)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-600 hover:bg-slate-100"
                                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                            >
                                {sidebarCollapsed ? '→' : '←'}
                            </button>
                        </div>

                        {!sidebarCollapsed && (
                            <div className="mb-4 flex items-center gap-3 rounded-2xl border border-cyan-100 bg-cyan-50/60 p-3">
                                <label className="relative flex h-11 w-11 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-cyan-300 bg-white text-cyan-700 shadow-xs">
                                    {avatar ? (
                                        <img src={avatar} alt="Avatar" className="h-full w-full object-cover" />
                                    ) : (
                                        <FaUser className="h-5 w-5" />
                                    )}
                                    <input type="file" accept="image/*" className="hidden" onChange={handleAvatar} />
                                </label>
                                <div className="min-w-0">
                                    <div className="truncate text-xs font-semibold text-slate-900">{displayName}</div>
                                    <div className="text-[10px] font-medium capitalize text-cyan-700">{safeRole}</div>
                                </div>
                            </div>
                        )}

                        {/* Desktop Navigation */}
                        <nav className="flex-1 space-y-1.5 overflow-y-auto pr-1">
                            {navItems.map(({ label, to, icon: Icon, profile }) => {
                                const active = location.pathname === to || (profile && location.pathname.startsWith('/student'))
                                const isNotifications = to === '#'

                                return (
                                    <button
                                        key={label}
                                        type="button"
                                        onClick={() => {
                                            if (isNotifications) {
                                                handleOpenNotifications()
                                                return
                                            }
                                            navigate(to)
                                        }}
                                        className={[
                                            'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition',
                                            sidebarCollapsed ? 'justify-center' : '',
                                            isNotifications || active
                                                ? 'bg-cyan-600 text-white shadow-sm'
                                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                        ].join(' ')}
                                        title={label}
                                    >
                                        <Icon className="h-4 w-4 shrink-0" />
                                        {!sidebarCollapsed && <span className="truncate">{label}</span>}
                                    </button>
                                )
                            })}
                        </nav>

                        {/* Desktop Logout Button */}
                        <div className="mt-3 border-t border-slate-200 pt-3">
                            <button
                                onClick={handleLogout}
                                className={`flex w-full items-center gap-2 rounded-xl bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-red-50 hover:text-red-700 justify-center`}
                            >
                                <FaArrowRightFromBracket className="h-3.5 w-3.5" />
                                {!sidebarCollapsed && <span>Log out</span>}
                            </button>
                        </div>
                    </aside>

                    {/* Spacer so content doesn't go under fixed sidebar */}
                    <div className={`hidden md:block shrink-0 transition-all duration-200 ${sidebarCollapsed ? 'w-20' : 'w-60 lg:w-64'}`} />

                    {/* Content View Container */}
                    <main className="w-full flex-1 overflow-x-hidden">
                        <div className="relative w-full rounded-2xl sm:rounded-3xl border border-white/80 bg-white/90 p-2 sm:p-4 md:p-5 shadow-sm backdrop-blur-md">

                            {/* Desktop Top Status Actions (Hidden on Mobile) */}
                            <div className="mb-3 hidden md:flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={handleOpenNotifications}
                                    className="relative inline-flex items-center gap-2 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-700 shadow-xs transition hover:bg-cyan-100"
                                >
                                    <FaBell className="h-3.5 w-3.5" />
                                    <span>Notifications</span>
                                    {unreadCount > 0 && (
                                        <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-cyan-600 px-1 text-[10px] font-bold text-white">
                                            {unreadCount}
                                        </span>
                                    )}
                                </button>
                                <button
                                    onClick={handleLogout}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
                                >
                                    <FaArrowRightFromBracket className="h-3.5 w-3.5" />
                                    <span>Log out</span>
                                </button>
                            </div>

                            {children}
                        </div>
                    </main>
                </div>
            </div>

            {/* Facebook-style Mobile Bottom Navigation Tab Bar */}
            <nav className="fixed bottom-0 inset-x-0 z-40 flex items-center justify-around border-t border-slate-200/90 bg-white/95 px-1 py-1.5 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur-md safe-bottom md:hidden">
                {bottomTabs.map(({ label, to, icon: Icon }) => {
                    const active = location.pathname === to
                    const isNotifications = to === '#'

                    return (
                        <button
                            key={label}
                            type="button"
                            onClick={() => {
                                if (isNotifications) {
                                    handleOpenNotifications()
                                    return
                                }
                                navigate(to)
                            }}
                            className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1 transition active:scale-95 ${active ? 'text-cyan-600 font-bold' : 'text-slate-500 font-medium'}`}
                        >
                            <div className="relative">
                                <Icon className={`h-4.5 w-4.5 ${active ? 'text-cyan-600' : 'text-slate-500'}`} />
                                {isNotifications && unreadCount > 0 && (
                                    <span className="absolute -top-1 -right-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-red-600 px-0.5 text-[8px] font-bold text-white">
                                        {unreadCount}
                                    </span>
                                )}
                            </div>
                            <span className="text-[10px] tracking-tight">{label}</span>
                        </button>
                    )
                })}

                {/* 5th Mobile Bottom Tab: Menu */}
                <button
                    type="button"
                    onClick={() => setMobileMenuOpen(true)}
                    className="flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-slate-500 font-medium transition active:scale-95"
                >
                    <FaBars className="h-4.5 w-4.5 text-slate-500" />
                    <span className="text-[10px] tracking-tight">Menu</span>
                </button>
            </nav>

            <NotificationCenter open={notificationPanelOpen} onClose={handleCloseNotifications} />
            {safeRole === 'student' && <EmergencyWidget />}
        </div>
    )
}
