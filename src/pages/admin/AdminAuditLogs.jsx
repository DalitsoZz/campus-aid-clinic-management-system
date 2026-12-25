import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { collection, query, orderBy, limit, onSnapshot, where, startAfter, getDocs } from 'firebase/firestore'
import { db } from '../../firebase/config'
import {
    FaShieldHalved, FaArrowLeft, FaCircleCheck, FaTriangleExclamation,
    FaUser, FaTrash, FaUserPlus, FaKey, FaArrowsRotate,
    FaMagnifyingGlass, FaFilter, FaDownload, FaCircle
} from 'react-icons/fa6'
import HeaderBanner from '../../components/HeaderBanner'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

const ACTION_META = {
    create_staff_account:  { label: 'Account Created',   color: 'bg-cyan-100 text-cyan-800', icon: FaUserPlus },
    recover_staff_account: { label: 'Account Recovered', color: 'bg-blue-100 text-blue-800',       icon: FaArrowsRotate },
    suspend_account:       { label: 'Account Suspended', color: 'bg-amber-100 text-amber-800',      icon: FaTriangleExclamation },
    delete_account:        { label: 'Account Deleted',   color: 'bg-rose-100 text-rose-800',        icon: FaTrash },
    approve_user:          { label: 'User Approved',     color: 'bg-cyan-100 text-cyan-800',  icon: FaCircleCheck },
    login:                 { label: 'Login',             color: 'bg-slate-100 text-slate-700',      icon: FaKey },
    unknown_action:        { label: 'System Event',      color: 'bg-slate-100 text-slate-600',      icon: FaShieldHalved },
}

function getActionMeta(action) {
    return ACTION_META[action] || {
        label: action?.replace(/_/g, ' ')?.replace(/\b\w/g, c => c.toUpperCase()) || 'System Event',
        color: 'bg-slate-100 text-slate-600',
        icon: FaShieldHalved,
    }
}

function timeAgo(dateStr) {
    if (!dateStr) return 'Unknown time'
    const diff = Date.now() - new Date(dateStr).getTime()
    const s = Math.floor(diff / 1000)
    if (s < 60) return `${s}s ago`
    const m = Math.floor(s / 60)
    if (m < 60) return `${m}m ago`
    const h = Math.floor(m / 60)
    if (h < 24) return `${h}h ago`
    return new Date(dateStr).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

const PAGE_SIZE = 50

export default function AdminAuditLogs() {
    const [logs, setLogs] = useState([])
    const [loading, setLoading] = useState(true)
    const [liveCount, setLiveCount] = useState(0)
    const [search, setSearch] = useState('')
    const [filterAction, setFilterAction] = useState('all')
    const [filterRole, setFilterRole] = useState('all')
    const [exporting, setExporting] = useState(false)
    const unsubRef = useRef(null)

    // Live Firestore listener — last PAGE_SIZE entries ordered by newest first
    useEffect(() => {
        setLoading(true)
        const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(PAGE_SIZE))
        unsubRef.current = onSnapshot(q, snap => {
            const data = snap.docs.map(d => ({ id: d.id, ...d.data() }))
            setLogs(data)
            setLiveCount(prev => (prev === 0 ? data.length : prev < data.length ? data.length : prev))
            setLoading(false)
        }, err => {
            console.error('Audit log listener error:', err)
            setLoading(false)
        })
        return () => unsubRef.current?.()
    }, [])

    // Derived: filter locally
    const filtered = logs.filter(log => {
        const q = search.toLowerCase()
        const matchSearch = !q || [log.action, log.performedBy, log.targetRole, log.details, log.performedByEmail]
            .some(f => f?.toLowerCase().includes(q))
        const matchAction = filterAction === 'all' || log.action === filterAction
        const matchRole = filterRole === 'all' || log.targetRole === filterRole
        return matchSearch && matchAction && matchRole
    })

    // Unique action types and roles for filters
    const actionTypes = [...new Set(logs.map(l => l.action).filter(Boolean))]
    const roleTypes = [...new Set(logs.map(l => l.targetRole).filter(Boolean))]

    const exportPDF = async () => {
        setExporting(true)
        try {
            // Fetch all audit logs for export (not just last 50)
            const snap = await getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc')))
            const all = snap.docs.map(d => ({ id: d.id, ...d.data() }))

            const doc = new jsPDF()
            const pageWidth = doc.internal.pageSize.getWidth()
            doc.setFontSize(18); doc.setTextColor(8, 145, 178)
            doc.text('CAMPUS AID CLINIC — Audit Log', pageWidth / 2, 18, { align: 'center' })
            doc.setFontSize(10); doc.setTextColor(100, 100, 100)
            doc.text(`Exported: ${new Date().toLocaleString()} · ${all.length} total events`, pageWidth / 2, 26, { align: 'center' })
            doc.setDrawColor(217, 31, 38); doc.line(20, 30, pageWidth - 20, 30)

            autoTable(doc, {
                startY: 36,
                head: [['Time', 'Action', 'Performed By', 'Target Role', 'Details']],
                body: all.map(l => [
                    l.createdAt ? new Date(l.createdAt).toLocaleString() : 'N/A',
                    getActionMeta(l.action).label,
                    l.performedBy || l.performedByEmail || 'System',
                    l.targetRole || '—',
                    l.details || '—',
                ]),
                theme: 'grid',
                headStyles: { fillColor: [31, 138, 76], textColor: 255, fontSize: 9 },
                bodyStyles: { fontSize: 8 },
                alternateRowStyles: { fillColor: [245, 247, 250] },
                columnStyles: { 0: { cellWidth: 35 }, 4: { cellWidth: 55 } },
            })
            doc.save(`audit-log-${new Date().toISOString().split('T')[0]}.pdf`)
        } catch (e) {
            console.error('Export failed:', e)
        }
        setExporting(false)
    }

    return (
        <div className="min-h-screen bg-slate-50 pb-20 md:pb-8">

            {/* Header Banner */}
            <HeaderBanner
                title="Access & Audit Logs"
                subtitle="Live system activity feed"
                icon={FaShieldHalved}
                image="/images/unzaclinicposter.jpg"
                badge="Security Audit"
            >
                <div className="flex items-center gap-2.5">
                    <Link to="/admin" className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 active:scale-95 backdrop-blur-sm transition">
                        <FaArrowLeft className="h-3.5 w-3.5" />
                        <span>Admin</span>
                    </Link>
                    <div className="flex items-center gap-1.5 rounded-full bg-cyan-500/20 border border-cyan-400/30 px-3 py-1 text-xs font-semibold text-cyan-300 backdrop-blur-sm">
                        <span className="relative flex h-2 w-2">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400" />
                        </span>
                        LIVE
                    </div>
                </div>
            </HeaderBanner>

            <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-4">

                {/* Stats strip */}
                <div className="mb-4 grid grid-cols-3 gap-3">
                    {[
                        { label: 'Total Events', value: logs.length, color: 'text-slate-800' },
                        { label: 'Filtered', value: filtered.length, color: 'text-cyan-700' },
                        { label: 'Live Feed', value: 'On', color: 'text-cyan-600' },
                    ].map(s => (
                        <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-3 text-center shadow-xs">
                            <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
                            <div className="text-[11px] text-slate-500">{s.label}</div>
                        </div>
                    ))}
                </div>

                {/* Search + Filters */}
                <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="relative flex-1">
                        <FaMagnifyingGlass className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search actions, users, roles…"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-4 text-base text-slate-800 shadow-xs placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                        />
                    </div>
                    <div className="flex gap-2">
                        <select
                            value={filterAction}
                            onChange={e => setFilterAction(e.target.value)}
                            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-xs focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                        >
                            <option value="all">All Actions</option>
                            {actionTypes.map(a => (
                                <option key={a} value={a}>{getActionMeta(a).label}</option>
                            ))}
                        </select>
                        <select
                            value={filterRole}
                            onChange={e => setFilterRole(e.target.value)}
                            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-xs focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                        >
                            <option value="all">All Roles</option>
                            {roleTypes.map(r => (
                                <option key={r} value={r}>{r}</option>
                            ))}
                        </select>
                        <button
                            onClick={exportPDF}
                            disabled={exporting}
                            className="flex h-11 items-center gap-2 rounded-xl bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-cyan-700 active:scale-[0.98] disabled:opacity-60"
                        >
                            <FaDownload className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">{exporting ? 'Exporting…' : 'Export PDF'}</span>
                        </button>
                    </div>
                </div>

                {/* Log Feed */}
                {loading ? (
                    <div className="space-y-3">
                        {[...Array(8)].map((_, i) => (
                            <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-200" />
                        ))}
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center shadow-xs">
                        <FaShieldHalved className="mx-auto mb-3 h-10 w-10 text-slate-300" />
                        <p className="font-semibold text-slate-500">No audit events found</p>
                        <p className="text-sm text-slate-400">Try adjusting your search or filters</p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {filtered.map((log, idx) => {
                            const meta = getActionMeta(log.action)
                            const Icon = meta.icon
                            const isNew = idx < 3
                            return (
                                <div
                                    key={log.id}
                                    className={`flex items-start gap-3 rounded-2xl border bg-white p-4 shadow-xs transition ${isNew ? 'border-cyan-200 ring-1 ring-cyan-100' : 'border-slate-200'}`}
                                >
                                    {/* Icon */}
                                    <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.color}`}>
                                        <Icon className="h-4 w-4" />
                                    </div>

                                    {/* Content */}
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.color}`}>
                                                {meta.label}
                                            </span>
                                            {log.targetRole && (
                                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                                    {log.targetRole}
                                                </span>
                                            )}
                                            {isNew && (
                                                <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-cyan-600">
                                                    New
                                                </span>
                                            )}
                                        </div>
                                        <p className="mt-1 text-sm font-medium text-slate-800 leading-snug">
                                            {log.details || meta.label}
                                        </p>
                                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                                            <span>
                                                <span className="font-medium text-slate-700">By:</span>{' '}
                                                {log.performedBy || log.performedByEmail || 'System'}
                                            </span>
                                            <span>·</span>
                                            <span>{timeAgo(log.createdAt)}</span>
                                            {log.ipAddress && <><span>·</span><span>IP: {log.ipAddress}</span></>}
                                        </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                )}

                {logs.length >= PAGE_SIZE && (
                    <p className="mt-4 text-center text-xs text-slate-400">
                        Showing live feed of last {PAGE_SIZE} events. Use Export PDF to download the full log.
                    </p>
                )}
            </div>
        </div>
    )
}
