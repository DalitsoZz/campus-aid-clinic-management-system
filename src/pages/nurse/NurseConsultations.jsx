import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy, updateDoc, doc } from 'firebase/firestore'
import { db } from '../../firebase/config'
import { useAuth } from '../../hooks/useAuth'
import {
    FaArrowLeft, FaClipboardList, FaMagnifyingGlass,
    FaClock, FaCircleCheck, FaHourglass, FaSpinner
} from 'react-icons/fa6'
import HeaderBanner from '../../components/HeaderBanner'

const STATUS_META = {
    submitted:   { label: 'Pending',    color: 'bg-amber-100 text-amber-800' },
    'in-progress': { label: 'In Progress', color: 'bg-blue-100 text-blue-800' },
    completed:   { label: 'Completed',  color: 'bg-cyan-100 text-cyan-800' },
    cancelled:   { label: 'Cancelled',  color: 'bg-rose-100 text-rose-800' },
}

function timeAgo(ts) {
    if (!ts) return '—'
    const diff = Date.now() - new Date(ts).getTime()
    const m = Math.floor(diff / 60000)
    if (m < 1) return 'just now'
    if (m < 60) return `${m}m ago`
    const h = Math.floor(m / 60)
    if (h < 24) return `${h}h ago`
    return new Date(ts).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
}

export default function NurseConsultations() {
    const { currentUser } = useAuth()
    const [consultations, setConsultations] = useState([])
    const [loading, setLoading] = useState(true)
    const [search, setSearch] = useState('')
    const [filterStatus, setFilterStatus] = useState('all')
    const [updatingId, setUpdatingId] = useState(null)

    useEffect(() => {
        const q = query(collection(db, 'appointments'), orderBy('createdAt', 'desc'))
        const unsub = onSnapshot(q, snap => {
            setConsultations(snap.docs.map(d => ({ id: d.id, ...d.data() })))
            setLoading(false)
        }, err => {
            console.error('Consultations error:', err)
            setLoading(false)
        })
        return () => unsub()
    }, [])

    const filtered = consultations.filter(c => {
        const q = search.toLowerCase()
        const matchSearch = !q || [c.patientName, c.studentName, c.studentNumber, c.appointmentType, c.doctorName]
            .some(f => f?.toLowerCase().includes(q))
        const matchStatus = filterStatus === 'all' || (c.status || 'submitted') === filterStatus
        return matchSearch && matchStatus
    })

    const updateStatus = async (id, status) => {
        setUpdatingId(id)
        try {
            await updateDoc(doc(db, 'appointments', id), {
                status,
                updatedAt: new Date().toISOString(),
                updatedBy: currentUser?.displayName || currentUser?.email || 'Nurse',
            })
        } catch (e) {
            console.error('Update status error:', e)
        }
        setUpdatingId(null)
    }

    return (
        <div className="min-h-screen bg-slate-50 pb-24 md:pb-8">
            {/* Header Banner */}
            <HeaderBanner
                title="Consultations"
                subtitle="Triage · Monitor · Update"
                icon={FaClipboardList}
                image="/images/unzaclinicposter.jpg"
                badge="Nurse Station"
            >
                <Link to="/nurse" className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 active:scale-95 backdrop-blur-sm transition">
                    <FaArrowLeft className="h-3.5 w-3.5" />
                    <span>Nurse Portal</span>
                </Link>
            </HeaderBanner>

            <div className="mx-auto max-w-2xl space-y-4 px-4 pt-4 sm:px-6">
                {/* Stats */}
                <div className="grid grid-cols-3 gap-3">
                    {[
                        { label: 'Pending', value: consultations.filter(c => !c.status || c.status === 'submitted').length, color: 'text-amber-600' },
                        { label: 'In Progress', value: consultations.filter(c => c.status === 'in-progress').length, color: 'text-blue-600' },
                        { label: 'Completed', value: consultations.filter(c => c.status === 'completed').length, color: 'text-cyan-600' },
                    ].map(s => (
                        <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-3 text-center shadow-xs">
                            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
                            <div className="text-[11px] text-slate-500">{s.label}</div>
                        </div>
                    ))}
                </div>

                {/* Search + Filter */}
                <div className="flex gap-2">
                    <div className="relative flex-1">
                        <FaMagnifyingGlass className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search patient, type, doctor…"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-4 text-base text-slate-800 shadow-xs placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                        />
                    </div>
                    <select
                        value={filterStatus}
                        onChange={e => setFilterStatus(e.target.value)}
                        className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 shadow-xs focus:border-cyan-500 focus:outline-none"
                    >
                        <option value="all">All</option>
                        <option value="submitted">Pending</option>
                        <option value="in-progress">In Progress</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                    </select>
                </div>

                {/* List */}
                {loading ? (
                    <div className="space-y-2">
                        {[...Array(5)].map((_, i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-200" />)}
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center shadow-xs">
                        <FaClipboardList className="mx-auto mb-2 h-9 w-9 text-slate-300" />
                        <p className="font-semibold text-slate-500">No consultations found</p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {filtered.map(c => {
                            const status = c.status || 'submitted'
                            const meta = STATUS_META[status] || STATUS_META.submitted
                            return (
                                <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="font-bold text-slate-900 truncate">{c.patientName || c.studentName || 'Unknown'}</span>
                                                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${meta.color}`}>{meta.label}</span>
                                            </div>
                                            <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-slate-500">
                                                {c.appointmentType && <span>{c.appointmentType}</span>}
                                                {c.doctorName && <><span>·</span><span>Dr. {c.doctorName}</span></>}
                                                <span>·</span>
                                                <span className="flex items-center gap-1"><FaClock className="h-3 w-3" />{timeAgo(c.createdAt)}</span>
                                            </div>
                                        </div>
                                    </div>
                                    {/* Action buttons */}
                                    {status !== 'completed' && status !== 'cancelled' && (
                                        <div className="mt-3 flex gap-2">
                                            {status === 'submitted' && (
                                                <button
                                                    onClick={() => updateStatus(c.id, 'in-progress')}
                                                    disabled={updatingId === c.id}
                                                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-50 py-2.5 text-xs font-semibold text-blue-700 border border-blue-200 transition hover:bg-blue-100 disabled:opacity-60"
                                                >
                                                    {updatingId === c.id ? <FaSpinner className="h-3.5 w-3.5 animate-spin" /> : <FaHourglass className="h-3.5 w-3.5" />}
                                                    Start Triage
                                                </button>
                                            )}
                                            <button
                                                onClick={() => updateStatus(c.id, 'completed')}
                                                disabled={updatingId === c.id}
                                                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-50 py-2.5 text-xs font-semibold text-cyan-700 border border-cyan-200 transition hover:bg-cyan-100 disabled:opacity-60"
                                            >
                                                {updatingId === c.id ? <FaSpinner className="h-3.5 w-3.5 animate-spin" /> : <FaCircleCheck className="h-3.5 w-3.5" />}
                                                Complete
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>
        </div>
    )
}
