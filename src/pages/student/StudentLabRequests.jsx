import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { collection, doc, onSnapshot, orderBy, query, where, getDoc } from 'firebase/firestore'
import { db } from '../../firebase/config'
import { useAuth } from '../../hooks/useAuth'
import { ArrowLeft, Bell, ClipboardCheck, Clock3, Download, FileCheck2, FlaskConical, MapPin, Stethoscope } from 'lucide-react'
import { generateLabMedicalReportPDF } from '../../utils/labReportGenerator'

const statusMeta = {
    pending: { label: 'Pending sample collection', tone: 'bg-slate-100 text-slate-700 border border-slate-200' },
    accepted: { label: 'Accepted by lab', tone: 'bg-cyan-100 text-cyan-700 border border-cyan-200' },
    assigned: { label: 'Assigned to technician', tone: 'bg-amber-100 text-amber-700 border border-amber-200' },
    in_lab: { label: '🚨 Summoned / In lab processing', tone: 'bg-amber-500 text-white font-bold animate-pulse' },
    results_ready: { label: 'Results ready', tone: 'bg-cyan-100 text-cyan-700 border border-cyan-200' },
    completed: { label: 'Completed', tone: 'bg-cyan-100 text-cyan-700 border border-cyan-200' }
}

export default function StudentLabRequests() {
    const { currentUser } = useAuth()
    const [studentId, setStudentId] = useState('')
    const [requests, setRequests] = useState([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        if (!currentUser?.uid) return

        let unsubs = []
        const requestMap = new Map()

        const updateState = () => {
            const list = Array.from(requestMap.values()).sort((a, b) => {
                const dateA = a.createdAt ? new Date(a.createdAt) : new Date(0)
                const dateB = b.createdAt ? new Date(b.createdAt) : new Date(0)
                return dateB - dateA
            })
            setRequests(list)
            setLoading(false)
        }

        const setupLabListeners = (studentNum, studentIdVal) => {
            unsubs.forEach(u => u())
            unsubs = []

            // 1. Listen by studentUid (Auth UID)
            const qUid = query(
                collection(db, 'labRequests'),
                where('studentUid', '==', currentUser.uid)
            )
            const unsubUid = onSnapshot(qUid, (snap) => {
                snap.docs.forEach(d => requestMap.set(d.id, { id: d.id, ...d.data() }))
                updateState()
            }, (err) => console.warn('Error fetching labRequests by studentUid:', err))
            unsubs.push(unsubUid)

            // 2. Listen by studentId == currentUser.uid
            const qIdUid = query(
                collection(db, 'labRequests'),
                where('studentId', '==', currentUser.uid)
            )
            const unsubIdUid = onSnapshot(qIdUid, (snap) => {
                snap.docs.forEach(d => requestMap.set(d.id, { id: d.id, ...d.data() }))
                updateState()
            }, (err) => console.warn('Error fetching labRequests by studentId=uid:', err))
            unsubs.push(unsubIdUid)

            // 3. Listen by studentNumber
            if (studentNum) {
                const qNum = query(
                    collection(db, 'labRequests'),
                    where('studentNumber', '==', studentNum)
                )
                const unsubNum = onSnapshot(qNum, (snap) => {
                    snap.docs.forEach(d => requestMap.set(d.id, { id: d.id, ...d.data() }))
                    updateState()
                }, (err) => console.warn('Error fetching labRequests by studentNumber:', err))
                unsubs.push(unsubNum)

                const qIdNum = query(
                    collection(db, 'labRequests'),
                    where('studentId', '==', studentNum)
                )
                const unsubIdNum = onSnapshot(qIdNum, (snap) => {
                    snap.docs.forEach(d => requestMap.set(d.id, { id: d.id, ...d.data() }))
                    updateState()
                }, (err) => console.warn('Error fetching labRequests by studentId=num:', err))
                unsubs.push(unsubIdNum)
            }

            // 4. Listen by studentIdVal if distinct
            if (studentIdVal && studentIdVal !== studentNum) {
                const qVal = query(
                    collection(db, 'labRequests'),
                    where('studentId', '==', studentIdVal)
                )
                const unsubVal = onSnapshot(qVal, (snap) => {
                    snap.docs.forEach(d => requestMap.set(d.id, { id: d.id, ...d.data() }))
                    updateState()
                }, (err) => console.warn('Error fetching labRequests by studentIdVal:', err))
                unsubs.push(unsubVal)
            }
        }

        const userDocRef = doc(db, 'staffData', currentUser.uid)
        const unsubUser = onSnapshot(userDocRef, (snapshot) => {
            const data = snapshot.data() || {}
            const sNum = (data.studentNumber || '').trim()
            const sId = (data.studentId || '').trim()
            setStudentId(sNum || sId)
            setupLabListeners(sNum, sId)
        })

        return () => {
            unsubUser()
            unsubs.forEach(u => u())
        }
    }, [currentUser])

    const latestRequest = useMemo(() => requests[0] || null, [requests])

    const handleDownloadReport = async (request) => {
        if (!request?.reportId) return

        try {
            const reportSnapshot = await getDoc(doc(db, 'labReports', request.reportId))
            if (!reportSnapshot.exists()) {
                window.alert('Medical report not found. Please try again later.')
                return
            }

            const reportData = reportSnapshot.data()
            const pdf = await generateLabMedicalReportPDF(reportData)
            const fileName = `${(request.studentName || 'student').replace(/\s+/g, '_')}_medical_report.pdf`

            try {
                const pdfBlob = pdf.output('blob')
                const pdfUrl = URL.createObjectURL(pdfBlob)
                window.open(pdfUrl, '_blank', 'noopener,noreferrer')
                setTimeout(() => URL.revokeObjectURL(pdfUrl), 15000)
            } catch (openError) {
                console.warn('Open in new tab failed, falling back to download:', openError)
                pdf.save(fileName)
            }
        } catch (error) {
            console.error('Error downloading lab report:', error)
            window.alert('Could not download the report at this time.')
        }
    }

    return (
        <div className="text-slate-900">
            <header className="border-b border-slate-200 bg-white/90 backdrop-blur-sm">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-3 sm:px-6 py-3 sm:py-4">
                    <div className="flex items-center gap-3">
                        <Link to="/student" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:border-cyan-200 hover:bg-cyan-50 min-h-[44px]">
                            <ArrowLeft className="h-4 w-4" />
                            <span>Back</span>
                        </Link>
                        <div className="min-w-0">
                            <h1 className="text-lg sm:text-xl font-bold text-slate-900 truncate">Lab Requests</h1>
                            <p className="text-xs sm:text-sm text-slate-500 truncate">Track your lab tests and status</p>
                        </div>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-6xl px-3 sm:px-6 py-4 sm:py-8">
                {latestRequest && (
                    <div className="mb-6 rounded-3xl border border-cyan-200 bg-cyan-50/80 p-4 sm:p-5 shadow-sm">
                        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                            <div>
                                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-700">Latest Test Status</div>
                                <div className="mt-1 text-xl sm:text-2xl font-bold text-slate-900">
                                    {statusMeta[latestRequest.status]?.label || 'Submitted'}
                                </div>
                            </div>
                            <div className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold w-fit ${statusMeta[latestRequest.status]?.tone || statusMeta.pending.tone}`}>
                                {latestRequest.priority ? `${latestRequest.priority} priority` : 'Normal priority'}
                            </div>
                        </div>

                        {/* HIGH PRIORITY SUMMON ALERT BANNER */}
                        {(latestRequest.status === 'in_lab' || latestRequest.status === 'assigned') && (
                            <div className="mt-4 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 sm:p-5 shadow-sm animate-pulse">
                                <div className="flex items-start gap-3.5">
                                    <div className="rounded-xl bg-amber-500 p-2.5 text-white flex-shrink-0 shadow-sm">
                                        <Bell className="h-6 w-6 animate-bounce" />
                                    </div>
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-amber-900">
                                                ACTION REQUIRED NOW
                                            </span>
                                            <span className="text-xs text-amber-800">
                                                {latestRequest.summonedAt ? `Summoned at ${new Date(latestRequest.summonedAt).toLocaleTimeString()}` : 'Summoned by Lab'}
                                            </span>
                                        </div>
                                        <h3 className="mt-1 text-base sm:text-lg font-black text-amber-950">
                                            YOU HAVE BEEN SUMMONED TO THE LABORATORY
                                        </h3>
                                        <p className="mt-1 text-xs sm:text-sm text-amber-900 leading-relaxed">
                                            The laboratory technician has called you for test: <strong>{latestRequest.testName || 'Lab test'}</strong>. Please proceed immediately to the <strong>Clinic Laboratory Desk</strong> with your Student ID ({studentId || 'badge'}).
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {latestRequest.status === 'pending' && (
                            <div className="mt-3.5 rounded-2xl border border-blue-200 bg-blue-50 p-3.5 text-blue-900 flex items-start gap-2.5">
                                <FlaskConical className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
                                <div className="text-xs sm:text-sm">
                                    <span className="font-semibold">Lab Investigation Ordered:</span> Dr. {latestRequest.doctorName || 'Doctor'} requested <strong>{latestRequest.testName}</strong>. Please report to the Clinic Laboratory Desk for specimen collection. You will be summoned when ready.
                                </div>
                            </div>
                        )}

                        {(latestRequest.status === 'results_ready' || latestRequest.status === 'completed') && (
                            <div className="mt-3.5 rounded-2xl border border-cyan-200 bg-cyan-50 p-3.5 text-cyan-900 flex items-start gap-2.5">
                                <FileCheck2 className="h-5 w-5 text-cyan-600 flex-shrink-0 mt-0.5" />
                                <div className="text-xs sm:text-sm">
                                    <span className="font-semibold">Results Ready:</span> Your laboratory findings for <strong>{latestRequest.testName}</strong> are ready! Download the PDF medical report below or present yourself at the clinic for clinician review.
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {loading ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600 shadow-sm">Loading your lab requests...</div>
                ) : requests.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600 shadow-sm">
                        No lab requests yet.
                    </div>
                ) : (
                    <div className="space-y-4">
                        {requests.map((request) => (
                            <div key={request.id} className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
                                <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Lab test</div>
                                        <h2 className="mt-0.5 text-lg sm:text-xl font-bold text-slate-900">{request.testName || 'Lab test'}</h2>
                                    </div>
                                    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold w-fit ${statusMeta[request.status]?.tone || statusMeta.pending.tone}`}>
                                        {statusMeta[request.status]?.label || 'Submitted'}
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
                                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-3.5">
                                        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                            <FlaskConical className="h-3.5 w-3.5 text-violet-600" />
                                            <span>Lab ID</span>
                                        </div>
                                        <div className="font-bold text-slate-900 text-sm truncate">{request.id.slice(0, 8)}...</div>
                                    </div>

                                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-3.5">
                                        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                            <Stethoscope className="h-3.5 w-3.5 text-cyan-600" />
                                            <span>Doctor</span>
                                        </div>
                                        <div className="font-bold text-slate-900 text-sm truncate">{request.doctorName || 'Doctor'}</div>
                                    </div>

                                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-3.5">
                                        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                            <Clock3 className="h-3.5 w-3.5 text-amber-600" />
                                            <span>Status</span>
                                        </div>
                                        <div className="font-bold text-slate-900 text-sm truncate">{statusMeta[request.status]?.label || 'Submitted'}</div>
                                    </div>

                                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-3.5">
                                        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                            <ClipboardCheck className="h-3.5 w-3.5 text-cyan-600" />
                                            <span>Date</span>
                                        </div>
                                        <div className="font-bold text-slate-900 text-sm truncate">{request.createdAt ? new Date(request.createdAt).toLocaleDateString() : '—'}</div>
                                    </div>
                                </div>

                                {request.notes ? (
                                    <div className="mt-3.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                                        <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                            <FileCheck2 className="h-3.5 w-3.5 text-sky-600" />
                                            <span>Clinical notes</span>
                                        </div>
                                        <p className="text-xs sm:text-sm text-slate-700">{request.notes}</p>
                                    </div>
                                ) : null}

                                {request.reportId ? (
                                    <div className="mt-3.5 flex flex-col gap-3 rounded-2xl border border-cyan-200 bg-cyan-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                                        <div>
                                            <div className="text-sm font-bold text-cyan-900">Medical report ready</div>
                                            <div className="text-xs text-cyan-700">A full PDF has been generated and is available for download.</div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleDownloadReport(request)}
                                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-cyan-700 min-h-[44px]"
                                        >
                                            <Download className="h-4 w-4" />
                                            <span>Download PDF</span>
                                        </button>
                                    </div>
                                ) : null}

                                {(request.status === 'results_ready' || request.status === 'completed') && (
                                    <div className="mt-3.5 flex items-start gap-2.5 rounded-2xl border border-cyan-200 bg-cyan-50 p-3.5 text-xs sm:text-sm text-cyan-800">
                                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600" />
                                        <span>Results are ready. Please visit the lab desk in person to collect them.</span>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </main>
        </div>
    )
}
