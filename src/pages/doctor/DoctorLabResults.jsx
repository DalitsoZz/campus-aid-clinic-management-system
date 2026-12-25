import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import {
    ArrowLeft, Download, FileText, FlaskConical, Stethoscope,
    UserRound, Search, Bell, CheckCircle2, Clock, Eye
} from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { db } from '../../firebase/config'
import { generateLabMedicalReportPDF } from '../../utils/labReportGenerator'

export default function DoctorLabResults() {
    const { currentUser } = useAuth()
    const [allReports, setAllReports] = useState([])
    const [notifiedReportIds, setNotifiedReportIds] = useState(new Set())
    const [requestedReportIds, setRequestedReportIds] = useState(new Set())
    const [activeFilter, setActiveFilter] = useState('all') // 'my_patients' | 'all'
    const [searchTerm, setSearchTerm] = useState('')
    const [loading, setLoading] = useState(true)

    // 1. Listen to doctor notifications of type 'lab_report'
    useEffect(() => {
        if (!currentUser?.uid) return

        const notifQuery = query(
            collection(db, 'notifications'),
            where('userId', '==', currentUser.uid)
        )

        const unsubscribe = onSnapshot(notifQuery, (snapshot) => {
            const ids = new Set()
            snapshot.docs.forEach((docSnap) => {
                const data = docSnap.data()
                if (data.type === 'lab_report' && data.reportId) {
                    ids.add(data.reportId)
                }
            })
            setNotifiedReportIds(ids)
        }, (err) => {
            console.error('Error listening to notifications for lab reports:', err)
        })

        return () => unsubscribe()
    }, [currentUser])

    // 2. Listen to labRequests initiated by this doctor
    useEffect(() => {
        if (!currentUser?.uid) return

        const requestsQuery = query(
            collection(db, 'labRequests'),
            where('doctorId', '==', currentUser.uid)
        )

        const unsubscribe = onSnapshot(requestsQuery, (snapshot) => {
            const ids = new Set()
            snapshot.docs.forEach((docSnap) => {
                const data = docSnap.data()
                if (data.reportId) {
                    ids.add(data.reportId)
                }
            })
            setRequestedReportIds(ids)
        }, (err) => {
            console.error('Error listening to lab requests for doctor:', err)
        })

        return () => unsubscribe()
    }, [currentUser])

    // 3. Listen to labReports collection without restrictive composite indexes
    useEffect(() => {
        if (!currentUser?.uid) return

        const reportsQuery = query(collection(db, 'labReports'))

        const unsubscribe = onSnapshot(reportsQuery, (snapshot) => {
            const items = snapshot.docs.map((docSnap) => ({
                id: docSnap.id,
                ...docSnap.data()
            }))

            // Sort in memory by generatedAt desc
            items.sort((a, b) => {
                const dateA = new Date(a.generatedAt || a.createdAt || 0)
                const dateB = new Date(b.generatedAt || b.createdAt || 0)
                return dateB - dateA
            })

            setAllReports(items)
            setLoading(false)
        }, (error) => {
            console.error('Error fetching lab reports:', error)
            setLoading(false)
        })

        return () => unsubscribe()
    }, [currentUser])

    // Filter reports based on active filter and search term
    const displayedReports = useMemo(() => {
        return allReports.filter((report) => {
            const isMyPatient =
                report.doctorId === currentUser?.uid ||
                report.doctorName === currentUser?.displayName ||
                notifiedReportIds.has(report.id) ||
                requestedReportIds.has(report.id)

            if (activeFilter === 'my_patients' && !isMyPatient) {
                return false
            }

            if (searchTerm.trim()) {
                const term = searchTerm.toLowerCase()
                const studentName = (report.studentName || report.profile?.fullName || '').toLowerCase()
                const studentId = (report.studentId || report.profile?.studentId || '').toLowerCase()
                const testName = (report.request?.testName || report.testName || '').toLowerCase()
                const summary = (report.summary || '').toLowerCase()
                const matchesParameter = Array.isArray(report.results) && report.results.some(
                    r => (r.parameter || '').toLowerCase().includes(term) || (r.result || '').toLowerCase().includes(term)
                )

                return studentName.includes(term) || studentId.includes(term) || testName.includes(term) || summary.includes(term) || matchesParameter
            }

            return true
        })
    }, [allReports, activeFilter, searchTerm, currentUser, notifiedReportIds, requestedReportIds])

    const handleDownload = async (report) => {
        try {
            console.log('Starting PDF generation for report:', report.id)
            const pdf = await generateLabMedicalReportPDF(report)
            console.log('PDF generated successfully')
            const fileName = `${(report.studentName || report.profile?.fullName || 'student').replace(/\s+/g, '_')}_medical_report.pdf`
            pdf.save(fileName)
            console.log('PDF saved successfully')
        } catch (error) {
            console.error('Error generating PDF:', error)
            alert(`Failed to generate PDF: ${error.message || 'Unknown error'}. Please try again.`)
        }
    }

    const myPatientsCount = useMemo(() => {
        return allReports.filter((r) =>
            r.doctorId === currentUser?.uid ||
            r.doctorName === currentUser?.displayName ||
            notifiedReportIds.has(r.id) ||
            requestedReportIds.has(r.id)
        ).length
    }, [allReports, currentUser, notifiedReportIds, requestedReportIds])

    return (
        <div className="text-slate-900 pb-16">
            {/* Header */}
            <header className="border-b border-slate-200 bg-white/90 backdrop-blur-sm sticky top-0 z-20">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-4">
                    <div className="flex items-center gap-3">
                        <Link
                            to="/doctor"
                            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-cyan-200 hover:bg-cyan-50 transition"
                        >
                            <ArrowLeft className="h-4 w-4" />
                            <span>Back</span>
                        </Link>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-lg sm:text-xl font-bold text-slate-900">Lab Results & Reports</h1>
                                <span className="rounded-full bg-cyan-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-cyan-800">
                                    Published
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 hidden sm:block">
                                View completed laboratory findings, verified results, and downloadable clinical PDF reports
                            </p>
                        </div>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-6xl px-3 sm:px-6 py-6 space-y-4">
                {/* Notification Alert Banner if new reports were notified */}
                {notifiedReportIds.size > 0 && (
                    <div className="flex items-center gap-3 rounded-2xl border border-cyan-200 bg-cyan-50/80 p-4 text-cyan-900 shadow-xs">
                        <Bell className="h-5 w-5 text-cyan-600 shrink-0" />
                        <div className="text-xs sm:text-sm">
                            <strong>{notifiedReportIds.size} lab report{notifiedReportIds.size > 1 ? 's' : ''}</strong> received in your recent notifications. All findings are available below.
                        </div>
                    </div>
                )}

                {/* Filter and Search Bar */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                        {/* Segmented Filter Control */}
                        <div className="flex rounded-xl bg-slate-100 p-1">
                            <button
                                type="button"
                                onClick={() => setActiveFilter('all')}
                                className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-bold transition ${
                                    activeFilter === 'all'
                                        ? 'bg-white text-cyan-700 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                All Published Reports ({allReports.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveFilter('my_patients')}
                                className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-bold transition ${
                                    activeFilter === 'my_patients'
                                        ? 'bg-white text-cyan-700 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                My Patients & Notified ({myPatientsCount})
                            </button>
                        </div>

                        {/* Search Input */}
                        <div className="relative flex-1 sm:max-w-xs">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search student, test, finding…"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-4 text-xs sm:text-sm focus:border-cyan-500 focus:bg-white focus:outline-none"
                            />
                        </div>
                    </div>
                </div>

                {/* Results List */}
                {loading ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-500 font-medium">
                        Loading lab results and clinical reports...
                    </div>
                ) : displayedReports.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                        <FlaskConical className="mx-auto h-12 w-12 text-slate-300 mb-2" />
                        <h3 className="font-bold text-slate-800 text-base">No lab reports found</h3>
                        <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                            {searchTerm
                                ? `No results match "${searchTerm}". Try adjusting your search term.`
                                : activeFilter === 'my_patients'
                                ? 'No reports specifically tagged to your doctor ID. Switch to "All Published Reports" to view all clinic reports.'
                                : 'When the laboratory technician completes a specimen analysis, verified reports appear here immediately.'}
                        </p>
                        {activeFilter === 'my_patients' && allReports.length > 0 && (
                            <button
                                onClick={() => setActiveFilter('all')}
                                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-bold text-white hover:bg-cyan-700 transition"
                            >
                                Show All {allReports.length} Clinic Reports
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="space-y-4">
                        {displayedReports.map((report) => {
                            const isMyPatient =
                                report.doctorId === currentUser?.uid ||
                                report.doctorName === currentUser?.displayName ||
                                notifiedReportIds.has(report.id) ||
                                requestedReportIds.has(report.id)

                            return (
                                <div key={report.id} className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs hover:border-cyan-300 transition">
                                    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-3">
                                        <div>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-[10px] font-black uppercase tracking-wider text-cyan-700 bg-cyan-50 px-2.5 py-0.5 rounded-full border border-cyan-200">
                                                    Lab Result
                                                </span>
                                                {isMyPatient && (
                                                    <span className="text-[10px] font-black uppercase tracking-wider text-cyan-800 bg-cyan-100 px-2.5 py-0.5 rounded-full">
                                                        Your Patient
                                                    </span>
                                                )}
                                                <span className="text-xs text-slate-400">
                                                    {report.generatedAt ? new Date(report.generatedAt).toLocaleString() : '—'}
                                                </span>
                                            </div>
                                            <h2 className="mt-1 text-lg sm:text-xl font-bold text-slate-900">
                                                {report.request?.testName || report.testName || 'Laboratory Analysis'}
                                            </h2>
                                        </div>

                                        <div className="flex gap-2">
                                            <Link
                                                to={`/doctor/lab-results/${report.id}`}
                                                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-700 transition hover:bg-slate-50 active:scale-95 shadow-xs"
                                            >
                                                <Eye className="h-4 w-4" />
                                                <span>View Details</span>
                                            </Link>
                                            <button
                                                type="button"
                                                onClick={() => handleDownload(report)}
                                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-xs sm:text-sm font-bold text-white transition hover:bg-cyan-700 active:scale-95 shadow-xs"
                                            >
                                                <Download className="h-4 w-4" />
                                                <span>Download PDF</span>
                                            </button>
                                        </div>
                                    </div>

                                    {/* Patient & Tech Metadata Cards */}
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
                                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                                            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                                                <UserRound className="h-3.5 w-3.5 text-cyan-600" />
                                                <span>Student Patient</span>
                                            </div>
                                            <div className="font-bold text-slate-900 text-sm truncate">
                                                {report.studentName || report.profile?.fullName || 'Student'}
                                            </div>
                                            <div className="text-xs text-slate-500">
                                                {report.studentNumber || report.profile?.studentNumber || 'No student number'}
                                            </div>
                                        </div>

                                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                                            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                                                <FlaskConical className="h-3.5 w-3.5 text-violet-600" />
                                                <span>Lab ID</span>
                                            </div>
                                            <div className="font-bold text-slate-900 text-sm truncate">
                                                {report.request?.labId || report.requestId?.slice(0, 8) || report.id?.slice(0, 8)}
                                            </div>
                                        </div>

                                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                                            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                                                <CheckCircle2 className="h-3.5 w-3.5 text-cyan-600" />
                                                <span>Status</span>
                                            </div>
                                            <div className="font-bold text-cyan-700 text-sm">Results Verified</div>
                                            <div className="text-xs text-slate-500">Completed & Released</div>
                                        </div>
                                    </div>

                                    {/* Clinical Summary & Recommendations */}
                                    {report.summary && (
                                        <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                                                Laboratory Summary & Impression
                                            </div>
                                            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed font-medium">
                                                {report.summary}
                                            </p>
                                        </div>
                                    )}

                                    {report.recommendations && (
                                        <div className="mt-2 rounded-2xl border border-cyan-100 bg-cyan-50/50 p-3.5">
                                            <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-800 mb-1">
                                                Technician Recommendations
                                            </div>
                                            <p className="text-xs sm:text-sm text-cyan-900 leading-relaxed">
                                                {report.recommendations}
                                            </p>
                                        </div>
                                    )}

                                    {/* Parameter Results Table */}
                                    {Array.isArray(report.results) && report.results.length > 0 && (
                                        <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200">
                                            <div className="bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700">
                                                Specimen Diagnostic Findings
                                            </div>
                                            <div className="overflow-x-auto">
                                                <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
                                                    <thead className="bg-slate-50">
                                                        <tr>
                                                            <th className="px-4 py-2.5 font-bold text-slate-700">Parameter / Investigation</th>
                                                            <th className="px-4 py-2.5 font-bold text-slate-700">Finding / Result</th>
                                                            <th className="px-4 py-2.5 font-bold text-slate-700">Unit</th>
                                                            <th className="px-4 py-2.5 font-bold text-slate-700">Reference Interval</th>
                                                            <th className="px-4 py-2.5 font-bold text-slate-700">Flag</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-200 bg-white">
                                                        {report.results.map((row, index) => {
                                                            const isAbnormal = row.status === 'High' || row.status === 'Low' || row.status === 'Positive' || row.status === 'Reactive'
                                                            return (
                                                                <tr key={`${row.parameter}-${index}`} className="hover:bg-slate-50/80 transition">
                                                                    <td className="px-4 py-2.5 font-semibold text-slate-800">{row.parameter || 'Parameter'}</td>
                                                                    <td className="px-4 py-2.5 font-extrabold text-slate-900">{row.result || '—'}</td>
                                                                    <td className="px-4 py-2.5 text-slate-600">{row.unit || '—'}</td>
                                                                    <td className="px-4 py-2.5 text-slate-500">{row.referenceRange || '—'}</td>
                                                                    <td className="px-4 py-2.5">
                                                                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                                                                            isAbnormal
                                                                                ? 'bg-rose-100 text-rose-700'
                                                                                : 'bg-cyan-100 text-cyan-800'
                                                                        }`}>
                                                                            {row.status || 'Normal'}
                                                                        </span>
                                                                    </td>
                                                                </tr>
                                                            )
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                )}
            </main>
        </div>
    )
}
