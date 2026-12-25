import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { collection, getDocs, query, where, orderBy } from 'firebase/firestore'
import { db } from '../../firebase/config'
import { FaArrowLeft, FaUsers, FaMagnifyingGlass, FaIdCard, FaPhone, FaEnvelope } from 'react-icons/fa6'
import HeaderBanner from '../../components/HeaderBanner'

export default function NursePatients() {
    const [patients, setPatients] = useState([])
    const [loading, setLoading] = useState(true)
    const [search, setSearch] = useState('')

    useEffect(() => {
        const load = async () => {
            try {
                const snap = await getDocs(query(
                    collection(db, 'staffData'),
                    where('role', '==', 'student')
                ))
                const data = snap.docs.map(d => ({ id: d.id, ...d.data() }))
                data.sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''))
                setPatients(data)
            } catch (e) {
                console.error('Patients load error:', e)
            }
            setLoading(false)
        }
        load()
    }, [])

    const filtered = patients.filter(p => {
        const q = search.toLowerCase()
        return !q || [p.fullName, p.studentNumber, p.email, p.programme, p.phone]
            .some(f => f?.toLowerCase().includes(q))
    })

    return (
        <div className="min-h-screen bg-slate-50 pb-24 md:pb-8">
            {/* Header Banner */}
            <HeaderBanner
                title="Patients"
                subtitle={`${patients.length} registered students`}
                icon={FaUsers}
                image="/images/students.jpg"
                badge="Student Directory"
            >
                <Link to="/nurse" className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 active:scale-95 backdrop-blur-sm transition">
                    <FaArrowLeft className="h-3.5 w-3.5" />
                    <span>Nurse Portal</span>
                </Link>
            </HeaderBanner>

            <div className="mx-auto max-w-2xl space-y-4 px-4 pt-4 sm:px-6">
                {/* Search */}
                <div className="relative">
                    <FaMagnifyingGlass className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Search name, student number, programme…"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-4 text-base text-slate-800 shadow-xs placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                    />
                </div>

                {/* Stats */}
                <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-3 text-center shadow-xs">
                        <div className="text-2xl font-bold text-slate-800">{patients.filter(p => p.approved).length}</div>
                        <div className="text-[11px] text-slate-500">Approved</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3 text-center shadow-xs">
                        <div className="text-2xl font-bold text-amber-600">{patients.filter(p => !p.approved).length}</div>
                        <div className="text-[11px] text-slate-500">Pending Approval</div>
                    </div>
                </div>

                {/* Patient list */}
                {loading ? (
                    <div className="space-y-2">
                        {[...Array(6)].map((_, i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-200" />)}
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center shadow-xs">
                        <FaUsers className="mx-auto mb-2 h-9 w-9 text-slate-300" />
                        <p className="font-semibold text-slate-500">No patients found</p>
                    </div>
                ) : (
                    <div className="space-y-2">
                        {filtered.map(p => (
                            <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                                <div className="flex items-start gap-3">
                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cyan-50 text-lg font-black text-cyan-700 border border-cyan-200">
                                        {(p.fullName || '?')[0].toUpperCase()}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-bold text-slate-900">{p.fullName || 'Unknown'}</span>
                                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.approved ? 'bg-cyan-100 text-cyan-700' : 'bg-amber-100 text-amber-700'}`}>
                                                {p.approved ? 'Active' : 'Pending'}
                                            </span>
                                        </div>
                                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500">
                                            {p.studentNumber && (
                                                <span className="flex items-center gap-1">
                                                    <FaIdCard className="h-3 w-3" />
                                                    {p.studentNumber}
                                                </span>
                                            )}
                                            {p.email && (
                                                <span className="flex items-center gap-1 truncate max-w-[180px]">
                                                    <FaEnvelope className="h-3 w-3 shrink-0" />
                                                    {p.email}
                                                </span>
                                            )}
                                            {p.phone && (
                                                <span className="flex items-center gap-1">
                                                    <FaPhone className="h-3 w-3" />
                                                    {p.phone}
                                                </span>
                                            )}
                                        </div>
                                        {p.programme && (
                                            <div className="mt-0.5 text-xs text-slate-400">{p.programme}</div>
                                        )}
                                    </div>
                                </div>
                                {p.emergencyContact?.name && (
                                    <div className="mt-2 rounded-xl border border-rose-100 bg-rose-50 px-3 py-1.5 text-xs text-rose-700">
                                        🚨 Emergency: {p.emergencyContact.name} · {p.emergencyContact.phone}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}
