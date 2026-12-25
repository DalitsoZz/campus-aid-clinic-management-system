import { useEffect, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { doc, getDoc, collection, onSnapshot, query, where, getDocs } from 'firebase/firestore'
import { db } from '../../firebase/config'
import { useAuth } from '../../hooks/useAuth'
import {
    ArrowLeft,
    ClipboardCheck,
    FlaskConical,
    Stethoscope,
    UserRound,
    FileText,
    Calendar,
    Clock
} from 'lucide-react'

const statusMeta = {
    pending: { label: 'Pending', tone: 'bg-slate-100 text-slate-700 border border-slate-200' },
    accepted: { label: 'Accepted', tone: 'bg-cyan-100 text-cyan-700 border border-cyan-200' },
    assigned: { label: 'Assigned to lab', tone: 'bg-amber-100 text-amber-700 border border-amber-200' },
    in_lab: { label: 'In lab processing', tone: 'bg-violet-100 text-violet-700 border border-violet-200' },
    results_ready: { label: 'Results ready', tone: 'bg-cyan-100 text-cyan-700 border border-cyan-200' },
    completed: { label: 'Completed', tone: 'bg-cyan-100 text-cyan-700 border border-cyan-200' }
}

export default function DoctorLabRequestDetail() {
    const { id } = useParams()
    const navigate = useNavigate()
    const { currentUser } = useAuth()
    const [labRequest, setLabRequest] = useState(null)
    const [labReport, setLabReport] = useState(null)
    const [loading, setLoading] = useState(true)
    const [loadingReport, setLoadingReport] = useState(false)
    const [activeTab, setActiveTab] = useState('info')

    useEffect(() => {
        if (!id) return

        const fetchLabRequest = async () => {
            try {
                setLoading(true)
                
                // Fetch the lab report directly by ID
                const reportDoc = await getDoc(doc(db, 'labReports', id))
                if (reportDoc.exists()) {
                    const reportData = { id: reportDoc.id, ...reportDoc.data() }
                    setLabReport(reportData)
                    // Try to fetch the lab request using the requestId from the report
                    if (reportData.requestId) {
                        const requestDoc = await getDoc(doc(db, 'labRequests', reportData.requestId))
                        if (requestDoc.exists()) {
                            setLabRequest({ id: requestDoc.id, ...requestDoc.data() })
                        }
                    }
                }
                
                setLoading(false)
            } catch (error) {
                console.error('Error fetching lab request:', error)
                setLoading(false)
            }
        }

        fetchLabRequest()
    }, [id])

    useEffect(() => {
        if (!labRequest?.reportId && !labReport) return

        setLoadingReport(true)
        const reportId = labRequest?.reportId || labReport?.id
        if (!reportId) {
            setLoadingReport(false)
            return
        }

        const reportRef = doc(db, 'labReports', reportId)
        const unsubscribe = onSnapshot(reportRef, (snapshot) => {
            if (snapshot.exists()) {
                setLabReport({ id: snapshot.id, ...snapshot.data() })
            }
            setLoadingReport(false)
        }, (error) => {
            console.error('Error fetching lab report:', error)
            setLoadingReport(false)
        })

        return () => unsubscribe()
    }, [labRequest?.reportId, labReport?.id])

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <div className="text-slate-500">Loading lab request details...</div>
            </div>
        )
    }

    if (!labRequest) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <div className="text-center">
                    <p className="text-slate-500">Lab request not found</p>
                    <Link to="/doctor/lab-results" className="text-cyan-600 hover:underline mt-2 block">
                        Back to Lab Results
                    </Link>
                </div>
            </div>
        )
    }

    const profile = labReport?.profile || {}
    const results = labReport?.results || []

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <header className="border-b border-slate-200 bg-white/90 backdrop-blur-xl">
                <div className="mx-auto flex max-w-5xl items-center justify-between px-4 sm:px-6 py-4">
                    <div className="flex items-center gap-3">
                        <Link to="/doctor/lab-results" className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-100 active:scale-[0.98] transition">
                            <ArrowLeft className="h-4 w-4" />
                            Back
                        </Link>
                        <div>
                            <h1 className="text-xl font-bold text-slate-900">Lab Request Details</h1>
                            <p className="text-sm text-slate-500 hidden sm:block">View complete lab request and results</p>
                        </div>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-8">
                <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                        <div>
                            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Lab request</div>
                            <h2 className="mt-1 text-2xl font-bold text-slate-900">ID: {labRequest.id.slice(0, 8)}...</h2>
                            <div className="text-sm text-slate-600">{labRequest.testName || 'Lab Test'}</div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold ${statusMeta[labRequest.status]?.tone || statusMeta.pending.tone}`}>
                                {statusMeta[labRequest.status]?.label || 'Pending'}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="border-b border-slate-200 overflow-x-auto no-scrollbar mb-6">
                    <div className="flex items-center gap-2 min-w-max pb-1">
                        {[
                            { id: 'info', label: 'Request Info' },
                            { id: 'intake', label: 'Medical Intake' },
                            { id: 'results', label: 'Lab Results' },
                            { id: 'summary', label: 'Summary & Recs' }
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`px-3.5 py-2 text-sm font-semibold rounded-xl transition-all whitespace-nowrap min-h-[40px] ${activeTab === tab.id ? 'bg-cyan-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'}`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="space-y-4">
                    {activeTab === 'info' && (
                        <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3 md:grid-cols-3">
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500"><UserRound className="h-3.5 w-3.5 text-cyan-600" />Student</div>
                                <div className="font-semibold text-slate-900">{labRequest.studentName || 'Student'}</div>
                                <div className="text-sm text-slate-600 hidden sm:block">ID: {labRequest.id.slice(0, 8)}...</div>
                                <div className="text-xs text-slate-500">{labRequest.studentNumber || 'No student number'}</div>
                            </div>

                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500"><ClipboardCheck className="h-3.5 w-3.5 text-cyan-600" />Doctor</div>
                                <div className="font-semibold text-slate-900">{labRequest.doctorName || 'Doctor'}</div>
                                <div className="text-sm text-slate-600 hidden sm:block">Priority: {labRequest.priority || 'normal'}</div>
                            </div>

                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500"><FileText className="h-3.5 w-3.5 text-violet-600" />Notes</div>
                                <div className="text-sm text-slate-700">{labRequest.notes || 'No clinical notes provided.'}</div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'intake' && (
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                            <div className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.2em] text-slate-700"><Stethoscope className="h-4 w-4 text-cyan-600" />Medical intake</div>
                            <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                                {Object.entries(profile).map(([key, value]) => (
                                    <div key={key} className="block text-sm">
                                        <div className="font-medium text-slate-700">{key.replace(/([A-Z])/g, ' $1').replace(/^./, char => char.toUpperCase())}</div>
                                        <div className="mt-1 text-slate-900">{value || '—'}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {activeTab === 'results' && (
                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                            <div className="mb-3 flex items-center justify-between">
                                <div className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-700">Lab results</div>
                            </div>

                            <div className="space-y-3">
                                {results.length > 0 ? (
                                    results.map((row, index) => (
                                        <div key={`result-row-${index}`} className="rounded-xl border border-slate-200 bg-white p-4">
                                            <div className="grid gap-3 md:grid-cols-2">
                                                <div>
                                                    <div className="text-xs font-medium text-slate-600">Parameter</div>
                                                    <div className="text-sm text-slate-900">{row.parameter || 'N/A'}</div>
                                                </div>
                                                <div>
                                                    <div className="text-xs font-medium text-slate-600">Result</div>
                                                    <div className="text-sm text-slate-900">{row.result || 'N/A'}</div>
                                                </div>
                                                <div>
                                                    <div className="text-xs font-medium text-slate-600">Unit</div>
                                                    <div className="text-sm text-slate-900">{row.unit || '—'}</div>
                                                </div>
                                                <div>
                                                    <div className="text-xs font-medium text-slate-600">Reference Range</div>
                                                    <div className="text-sm text-slate-900">{row.referenceRange || '—'}</div>
                                                </div>
                                                <div className="md:col-span-2">
                                                    <div className="text-xs font-medium text-slate-600">Status</div>
                                                    <div className="text-sm text-slate-900">{row.status || 'Normal'}</div>
                                                </div>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div className="text-center text-slate-500 py-8">No lab results available yet</div>
                                )}
                            </div>
                        </div>
                    )}

                    {activeTab === 'summary' && (
                        <div className="space-y-4">
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                <div className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-700 mb-2">Clinical Summary</div>
                                <p className="text-sm text-slate-700">{labReport?.summary || 'No summary provided'}</p>
                            </div>
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                <div className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-700 mb-2">Recommendations</div>
                                <p className="text-sm text-slate-700">{labReport?.recommendations || 'No recommendations provided'}</p>
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </div>
    )
}
