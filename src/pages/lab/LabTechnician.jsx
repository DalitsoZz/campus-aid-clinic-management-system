import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { db } from '../../firebase/config'
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, updateDoc, where } from 'firebase/firestore'
import { generateLabMedicalReportPDF } from '../../utils/labReportGenerator'
import { AlertCircle, ArrowLeft, Bell, ClipboardCheck, Download, FileText, FlaskConical, Plus, Save, Search, Stethoscope, Trash2, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { resolveStudentUid } from '../../utils/consultationUtils'

const statusMeta = {
    pending: { label: 'Pending', tone: 'bg-slate-100 text-slate-700 border border-slate-200' },
    accepted: { label: 'Accepted', tone: 'bg-cyan-100 text-cyan-700 border border-cyan-200' },
    assigned: { label: 'Assigned to lab', tone: 'bg-amber-100 text-amber-700 border border-amber-200' },
    in_lab: { label: 'In lab processing', tone: 'bg-violet-100 text-violet-700 border border-violet-200' },
    results_ready: { label: 'Results ready', tone: 'bg-cyan-100 text-cyan-700 border border-cyan-200' },
    completed: { label: 'Completed', tone: 'bg-cyan-100 text-cyan-700 border border-cyan-200' }
}

const EMPTY_RESULT_ROW = { parameter: '', result: '', unit: '', referenceRange: '', status: 'Normal' }

export default function LabTechnician() {
    const { currentUser } = useAuth()
    const [requests, setRequests] = useState([])
    const [selectedRequestId, setSelectedRequestId] = useState('')
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [message, setMessage] = useState('')
    const [searchTerm, setSearchTerm] = useState('')
    const [statusFilter, setStatusFilter] = useState('all')
    const [showCreateForm, setShowCreateForm] = useState(false)
    const [activeTab, setActiveTab] = useState('info') // info, intake, results, summary

    const [manualRequest, setManualRequest] = useState({
        studentName: '',
        studentNumber: '',
        patientEmail: '',
        testName: '',
        notes: '',
        priority: 'normal'
    })

    const [intake, setIntake] = useState({
        age: '',
        gender: '',
        weight: '',
        height: '',
        temperature: '',
        bloodPressure: '',
        pulseRate: '',
        respirationRate: '',
        bloodType: '',
        allergies: '',
        medications: '',
        medicalHistory: ''
    })

    const [resultRows, setResultRows] = useState([EMPTY_RESULT_ROW])
    const [summary, setSummary] = useState('')
    const [recommendations, setRecommendations] = useState('')

    // Metrics
    const metrics = useMemo(() => {
        const total = requests.length
        const pending = requests.filter(r => r.status === 'pending').length
        const inLab = requests.filter(r => r.status === 'in_lab' || r.status === 'accepted' || r.status === 'assigned').length
        const completed = requests.filter(r => r.status === 'results_ready' || r.status === 'completed').length
        return { total, pending, inLab, completed }
    }, [requests])

    const filteredRequests = useMemo(() => {
        return requests
            .filter(request => {
                if (statusFilter !== 'all' && request.status !== statusFilter) return false
                if (searchTerm.trim() === '') return true
                const term = searchTerm.toLowerCase()
                return (
                    request.studentName?.toLowerCase().includes(term) ||
                    request.studentNumber?.toLowerCase().includes(term) ||
                    request.testName?.toLowerCase().includes(term) ||
                    request.doctorName?.toLowerCase().includes(term)
                )
            })
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    }, [requests, searchTerm, statusFilter])

    const selectedRequest = useMemo(() => {
        return requests.find(r => r.id === selectedRequestId) || null
    }, [requests, selectedRequestId])

    useEffect(() => {
        if (!currentUser?.uid) return

        const q = query(
            collection(db, 'labRequests'),
            orderBy('createdAt', 'desc')
        )

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const items = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
            setRequests(items)
            setLoading(false)
        }, (error) => {
            console.error('Error fetching lab requests:', error)
            setRequests([])
            setLoading(false)
        })

        return () => unsubscribe()
    }, [currentUser])

    const handleFieldChange = (field, value) => {
        setIntake(prev => ({ ...prev, [field]: value }))
    }

    const handleCreateManualRequest = async (e) => {
        e.preventDefault()
        if (!manualRequest.studentName || !manualRequest.testName) return

        try {
            const studentUid = await resolveStudentUid({
                studentNumber: manualRequest.studentNumber,
                studentId: manualRequest.studentNumber,
                email: manualRequest.patientEmail
            })

            const docRef = await addDoc(collection(db, 'labRequests'), {
                ...manualRequest,
                studentId: manualRequest.studentNumber || '',
                studentUid: studentUid || '',
                studentNumber: manualRequest.studentNumber || '',
                patientEmail: manualRequest.patientEmail || '',
                notes: manualRequest.notes || '',
                status: 'pending',
                createdAt: new Date().toISOString(),
                userId: currentUser.uid,
                doctorName: currentUser?.displayName || 'Lab Technician'
            })

            if (studentUid) {
                await addDoc(collection(db, 'notifications'), {
                    userId: studentUid,
                    title: '🧪 Laboratory Investigation Ordered',
                    message: `A lab test (${manualRequest.testName}) was registered for you. Please visit the clinic laboratory desk.`,
                    type: 'lab_request',
                    relatedId: docRef.id,
                    createdAt: new Date().toISOString(),
                    read: false,
                    readAt: null
                })
            }

            setManualRequest({
                studentName: '',
                studentNumber: '',
                patientEmail: '',
                testName: '',
                notes: '',
                priority: 'normal'
            })
            setShowCreateForm(false)
            setMessage('Lab order created and student notified successfully.')
            setTimeout(() => setMessage(''), 4000)
        } catch (error) {
            console.error('Error creating manual request:', error)
            setMessage('Failed to create lab order')
        }
    }

    const handleSummonStudent = async (request = selectedRequest) => {
        if (!request) return
        try {
            const studentUid = await resolveStudentUid({
                studentUid: request.studentUid,
                studentNumber: request.studentNumber,
                studentId: request.studentId,
                email: request.patientEmail
            })

            const newStatus = 'in_lab'
            await updateDoc(doc(db, 'labRequests', request.id), {
                status: newStatus,
                summonedAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            })

            setRequests(prev => prev.map(req =>
                req.id === request.id ? { ...req, status: newStatus, summonedAt: new Date().toISOString(), updatedAt: new Date().toISOString() } : req
            ))

            if (studentUid) {
                await addDoc(collection(db, 'notifications'), {
                    userId: studentUid,
                    title: '🚨 Summoned to Laboratory',
                    message: `You have been summoned to the Clinic Laboratory Desk for your test: ${request.testName || 'Lab Investigation'}. Please proceed immediately with your Student ID.`,
                    type: 'lab_request',
                    relatedId: request.id,
                    createdAt: new Date().toISOString(),
                    read: false,
                    readAt: null
                })
            }

            setMessage(`📢 Summon alert sent to ${request.studentName || 'student'}! Status updated to In Lab.`)
            setTimeout(() => setMessage(''), 5000)
        } catch (error) {
            console.error('Error summoning student:', error)
            setMessage('Failed to summon student')
        }
    }

    const handleStatusUpdate = async (newStatus) => {
        if (!selectedRequestId || !selectedRequest) return
        try {
            await updateDoc(doc(db, 'labRequests', selectedRequestId), {
                status: newStatus,
                updatedAt: new Date().toISOString()
            })
            // Update local state
            setRequests(prev => prev.map(req =>
                req.id === selectedRequestId ? { ...req, status: newStatus, updatedAt: new Date().toISOString() } : req
            ))

            // Notify student of status update
            const studentUid = await resolveStudentUid({
                studentUid: selectedRequest.studentUid,
                studentNumber: selectedRequest.studentNumber,
                studentId: selectedRequest.studentId,
                email: selectedRequest.patientEmail
            })

            if (studentUid) {
                let statusTitle = 'Lab Request Updated'
                let statusMessage = `Your lab test (${selectedRequest.testName || 'investigation'}) status is now: ${statusMeta[newStatus]?.label || newStatus}.`

                if (newStatus === 'in_lab') {
                    statusTitle = '🚨 Summoned to Laboratory'
                    statusMessage = `You have been summoned to the Clinic Laboratory Desk for your test: ${selectedRequest.testName || 'test'}. Please proceed to the lab counter immediately.`
                } else if (newStatus === 'results_ready') {
                    statusTitle = '✅ Lab Results Ready'
                    statusMessage = `Your lab results for ${selectedRequest.testName || 'test'} are ready. Please visit the lab or check your portal.`
                }

                await addDoc(collection(db, 'notifications'), {
                    userId: studentUid,
                    title: statusTitle,
                    message: statusMessage,
                    type: 'lab_request',
                    relatedId: selectedRequestId,
                    createdAt: new Date().toISOString(),
                    read: false,
                    readAt: null
                })
            }

            setMessage(`Status updated to ${statusMeta[newStatus]?.label || newStatus}`)
            setTimeout(() => setMessage(''), 4000)
        } catch (error) {
            console.error('Error updating status:', error)
            setMessage('Failed to update status')
        }
    }

    const handleDeleteRequest = async (requestId) => {
        if (!requestId) return
        if (!window.confirm('Are you sure you want to delete this lab request?')) return
        try {
            await deleteDoc(doc(db, 'labRequests', requestId))
            setRequests(prev => prev.filter(req => req.id !== requestId))
            if (selectedRequestId === requestId) {
                setSelectedRequestId('')
            }
        } catch (error) {
            console.error('Error deleting request:', error)
            setMessage('Failed to delete request')
        }
    }

    const updateResultRow = (index, field, value) => {
        setResultRows(prev => {
            const newRows = [...prev]
            newRows[index] = { ...newRows[index], [field]: value }
            return newRows
        })
    }

    const removeResultRow = (index) => {
        setResultRows(prev => prev.filter((_, i) => i !== index))
    }

    const addResultRow = () => {
        setResultRows(prev => [...prev, EMPTY_RESULT_ROW])
    }

    const handleGenerateReport = async () => {
        if (!selectedRequest) return
        setSaving(true)
        try {
            const cleanedResults = resultRows
                .filter((row) => row.parameter || row.result || row.unit || row.referenceRange || row.status)
                .map((row) => ({
                    parameter: row.parameter || 'N/A',
                    result: row.result || 'N/A',
                    unit: row.unit || '—',
                    referenceRange: row.referenceRange || '—',
                    status: row.status || 'Normal'
                }))

            const reportPayload = {
                request: {
                    ...selectedRequest,
                    studentName: selectedRequest.studentName || 'Student',
                    studentId: selectedRequest.studentId || '',
                    labId: selectedRequest.id,
                    patientEmail: selectedRequest.patientEmail || '',
                    doctorName: selectedRequest.doctorName || 'Doctor',
                    testName: selectedRequest.testName || 'Lab test',
                    notes: selectedRequest.notes || '',
                    priority: selectedRequest.priority || 'normal'
                },
                profile: {
                    fullName: selectedRequest.studentName || 'Student',
                    studentId: selectedRequest.studentNumber || '',
                    studentNumber: selectedRequest.studentNumber || '',
                    email: selectedRequest.patientEmail || '',
                    phone: selectedRequest.patientPhone || '',
                    age: intake.age || '',
                    bloodType: intake.bloodType || '',
                    height: intake.height || '',
                    weight: intake.weight || '',
                    bmi: '',
                    temperature: intake.temperature || '',
                    bloodPressure: intake.bloodPressure || '',
                    pulse: intake.pulseRate || '',
                    allergies: intake.allergies || '',
                    medications: intake.medications || '',
                    medicalHistory: intake.medicalHistory || ''
                },
                results: cleanedResults,
                summary: summary || 'Lab report generated from submitted specimen analysis.',
                recommendations: recommendations || 'Continue routine monitoring and review with the attending clinician.',
                generatedAt: new Date().toISOString(),
                doctorId: selectedRequest.doctorId || currentUser?.uid || '',
                doctorName: selectedRequest.doctorName || currentUser?.displayName || 'Doctor',
                studentUid: selectedRequest.studentUid || selectedRequest.userId || selectedRequest.createdBy || '',
                studentId: selectedRequest.studentId || '',
                studentName: selectedRequest.studentName || 'Student',
                requestId: selectedRequest.id,
                status: 'completed'
            }

            const reportDoc = await addDoc(collection(db, 'labReports'), reportPayload)

            await updateDoc(doc(db, 'labRequests', selectedRequest.id), {
                reportId: reportDoc.id,
                status: 'results_ready',
                updatedAt: new Date().toISOString()
            })

            const sendNotification = async (userId, title, message) => {
                if (!userId) return
                await addDoc(collection(db, 'notifications'), {
                    userId,
                    title,
                    message,
                    type: 'lab_report',
                    reportId: reportDoc.id,
                    relatedId: selectedRequest.id,
                    createdAt: new Date().toISOString(),
                    read: false,
                    readAt: null
                })
            }

            const studentUserId = await resolveStudentUid({
                studentUid: selectedRequest.studentUid || selectedRequest.userId || selectedRequest.createdBy,
                studentNumber: selectedRequest.studentNumber,
                studentId: selectedRequest.studentId,
                email: selectedRequest.patientEmail
            })
            const doctorRequesterId = selectedRequest.doctorId || ''
            const nurseRequesterId = selectedRequest.nurseId || ''
            const labName = selectedRequest.testName || 'lab test'
            const requesterLabel = nurseRequesterId ? 'nurse' : 'doctor'

            console.log('Lab report notification details:', {
                studentUserId,
                studentUid: selectedRequest.studentUid,
                userId: selectedRequest.userId,
                createdBy: selectedRequest.createdBy,
                studentNumber: selectedRequest.studentNumber,
                studentId: selectedRequest.studentId,
                patientEmail: selectedRequest.patientEmail
            })

            // Student always receives result-ready notification
            if (studentUserId) {
                await sendNotification(
                    studentUserId,
                    'Lab report ready',
                    `Your ${labName} report is ready to view and download.`
                )
            } else {
                console.warn('Could not resolve student UID for notification. Request data:', {
                    studentUid: selectedRequest.studentUid,
                    userId: selectedRequest.userId,
                    createdBy: selectedRequest.createdBy,
                    studentNumber: selectedRequest.studentNumber,
                    studentId: selectedRequest.studentId,
                    patientEmail: selectedRequest.patientEmail
                })
            }

            // If nurse initiated the request, notify nurse and student.
            // If doctor initiated the request, notify doctor and student.
            const requesterRecipientId = nurseRequesterId || doctorRequesterId
            const requesterMessage = nurseRequesterId
                ? `Lab results are ready for ${selectedRequest.studentName || 'the student'} (${labName}).`
                : `Lab results are ready for your patient ${selectedRequest.studentName || 'student'} (${labName}).`

            if (requesterRecipientId && requesterRecipientId !== studentUserId) {
                await sendNotification(
                    requesterRecipientId,
                    'Lab report ready',
                    requesterMessage
                )
            }

            const pdf = await generateLabMedicalReportPDF(reportPayload)
            pdf.save(`${(selectedRequest.studentName || 'student').replace(/\s+/g, '_')}_medical_report.pdf`)

            setMessage(`Lab report generated and notifications sent to student and ${requesterLabel}.`)
        } catch (error) {
            console.error('Error generating report:', error)
            setMessage('Failed to generate lab report')
        } finally {
            setSaving(false)
        }
    }

    if (!loading && selectedRequestId && !selectedRequest) {
        setSelectedRequestId('')
    }

    return (
        <div className="text-slate-900">
            <header className="border-b border-slate-200 bg-white/90 backdrop-blur-sm">
                <div className="mx-auto flex max-w-7xl flex-col gap-3 px-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div className="flex items-center gap-3">
                        <Link to="/dashboard" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-cyan-200 hover:bg-cyan-50">
                            <ArrowLeft className="h-4 w-4" />
                            Dashboard
                        </Link>
                        <div>
                            <h1 className="text-lg font-bold text-slate-900 sm:text-xl">Lab Technician</h1>
                            <p className="text-xs text-slate-500 sm:text-sm hidden sm:block">Manage every lab order, process results, and update patient workflow</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowCreateForm((prev) => !prev)}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-700"
                    >
                        <Plus className="h-4 w-4" />
                        {showCreateForm ? 'Close form' : 'New lab order'}
                    </button>
                </div>
            </header>

            <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-8">
                <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-sm">
                        <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-500">Total</div>
                        <div className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">{metrics.total}</div>
                        <div className="mt-0.5 text-xs text-slate-500">Lab orders</div>
                    </div>
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 sm:p-4 shadow-sm">
                        <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-amber-700">Pending</div>
                        <div className="mt-2 text-2xl font-bold text-amber-900 sm:text-3xl">{metrics.pending}</div>
                        <div className="mt-0.5 text-xs text-amber-600">Awaiting action</div>
                    </div>
                    <div className="rounded-2xl border border-cyan-200 bg-cyan-50/50 p-3.5 sm:p-4 shadow-sm">
                        <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-cyan-700">In lab</div>
                        <div className="mt-2 text-2xl font-bold text-cyan-900 sm:text-3xl">{metrics.inLab}</div>
                        <div className="mt-0.5 text-xs text-cyan-600">Processing</div>
                    </div>
                    <div className="rounded-2xl border border-cyan-200 bg-cyan-50/50 p-3.5 sm:p-4 shadow-sm">
                        <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-cyan-700">Completed</div>
                        <div className="mt-2 text-2xl font-bold text-cyan-900 sm:text-3xl">{metrics.completed}</div>
                        <div className="mt-0.5 text-xs text-cyan-600">Results ready</div>
                    </div>
                </div>

                {showCreateForm && (
                    <form onSubmit={handleCreateManualRequest} className="mb-6 rounded-3xl border border-cyan-200 bg-cyan-50 p-4 shadow-sm sm:p-5">
                        <div className="mb-4 flex items-center justify-between gap-3">
                            <h2 className="text-lg font-bold text-slate-900 sm:text-xl">Create manual lab order</h2>
                            <span className="rounded-full bg-white px-3 py-1 text-[10px] font-semibold text-cyan-700">All system requests</span>
                        </div>
                        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                            <label className="block text-sm font-medium text-slate-700">
                                Student name
                                <input value={manualRequest.studentName} onChange={(event) => setManualRequest((prev) => ({ ...prev, studentName: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5" placeholder="Student full name" required />
                            </label>
                            <label className="block text-sm font-medium text-slate-700">
                                Student Number
                                <input value={manualRequest.studentNumber} onChange={(event) => setManualRequest((prev) => ({ ...prev, studentNumber: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5" placeholder="Student Number" required />
                            </label>
                            <label className="block text-sm font-medium text-slate-700">
                                Email
                                <input value={manualRequest.patientEmail} onChange={(event) => setManualRequest((prev) => ({ ...prev, patientEmail: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5" placeholder="student@school.com" />
                            </label>
                            <label className="block text-sm font-medium text-slate-700 md:col-span-2 xl:col-span-2">
                                Test name
                                <input value={manualRequest.testName} onChange={(event) => setManualRequest((prev) => ({ ...prev, testName: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5" placeholder="e.g. Full blood count" required />
                            </label>
                            <label className="block text-sm font-medium text-slate-700">
                                Priority
                                <select value={manualRequest.priority} onChange={(event) => setManualRequest((prev) => ({ ...prev, priority: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                                    <option value="normal">Normal</option>
                                    <option value="urgent">Urgent</option>
                                    <option value="stat">Stat</option>
                                </select>
                            </label>
                            <label className="block text-sm font-medium text-slate-700 md:col-span-2 xl:col-span-3">
                                Clinical notes
                                <textarea value={manualRequest.notes} onChange={(event) => setManualRequest((prev) => ({ ...prev, notes: event.target.value }))} rows="3" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5" placeholder="Why this test was requested" />
                            </label>
                        </div>
                        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:justify-end">
                            <button type="button" onClick={() => setShowCreateForm(false)} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700">Cancel</button>
                            <button type="submit" className="rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cyan-700">Save lab order</button>
                        </div>
                    </form>
                )}

                {loading ? (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-slate-600">Loading all lab requests...</div>
                ) : (
                    <div className="grid gap-5 xl:grid-cols-[0.95fr_1.35fr]">
                        <aside className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${selectedRequest ? 'hidden xl:block' : 'block'}`}>
                            <div className="mb-4 flex items-center justify-between gap-3">
                                <h3 className="text-base font-bold text-slate-900">Lab Queue ({filteredRequests.length})</h3>
                            </div>

                            <div className="flex flex-col gap-3">
                                <div className="relative">
                                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                                    <input
                                        value={searchTerm}
                                        onChange={(event) => setSearchTerm(event.target.value)}
                                        placeholder="Search patient, test or status"
                                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-base sm:text-sm focus:border-cyan-400 focus:outline-none min-h-[44px]"
                                    />
                                </div>
                                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-base sm:text-sm focus:border-cyan-400 focus:outline-none min-h-[44px]">
                                    <option value="all">All statuses</option>
                                    <option value="pending">Pending</option>
                                    <option value="accepted">Accepted</option>
                                    <option value="assigned">Assigned to lab</option>
                                    <option value="in_lab">In lab processing</option>
                                    <option value="results_ready">Results ready</option>
                                    <option value="completed">Completed</option>
                                </select>
                            </div>

                            <div className="mt-4 max-h-[calc(100vh-300px)] space-y-2.5 overflow-y-auto pr-1">
                                {filteredRequests.length === 0 ? (
                                    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">No matching lab requests found.</div>
                                ) : (
                                    filteredRequests.map((request) => (
                                        <button
                                            key={request.id}
                                            type="button"
                                            onClick={() => setSelectedRequestId(request.id)}
                                            className={`w-full rounded-2xl border p-3.5 text-left transition min-h-[56px] ${selectedRequest?.id === request.id ? 'border-cyan-400 bg-cyan-50 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'}`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="font-bold text-slate-900 truncate">{request.studentName || 'Student'}</div>
                                                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold flex-shrink-0 ${statusMeta[request.status]?.tone || statusMeta.pending.tone}`}>
                                                    {statusMeta[request.status]?.label || 'Pending'}
                                                </span>
                                            </div>
                                            <div className="mt-1 text-xs text-slate-600 truncate">{request.testName || 'Lab test'}</div>
                                            <div className="mt-1 text-[11px] text-slate-400">ID: {request.id.slice(0, 8)}...</div>
                                        </button>
                                    ))
                                )}
                            </div>
                        </aside>

                        <section className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${!selectedRequest ? 'hidden xl:block' : 'block'}`}>
                            {!selectedRequest ? (
                                <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
                                    Select a lab request from the queue to see details
                                </div>
                            ) : (
                                <div className="space-y-5">
                                    <button
                                        type="button"
                                        onClick={() => setSelectedRequestId('')}
                                        className="xl:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 min-h-[40px]"
                                    >
                                        <ArrowLeft className="h-3.5 w-3.5" />
                                        Back to Queue
                                    </button>

                                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                                        <div>
                                            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Lab request</div>
                                            <h2 className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">ID: {selectedRequest.id.slice(0, 8)}...</h2>
                                            <div className="text-sm text-slate-600">{selectedRequest.testName || 'Lab Test'}</div>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className={`inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold ${statusMeta[selectedRequest.status]?.tone || statusMeta.pending.tone}`}>
                                                {statusMeta[selectedRequest.status]?.label || 'Pending'}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => handleSummonStudent(selectedRequest)}
                                                className="rounded-xl border border-amber-300 bg-amber-500 hover:bg-amber-600 text-white px-3.5 py-2 text-xs font-bold shadow-sm transition min-h-[38px] flex items-center gap-1.5 active:scale-95 cursor-pointer"
                                                title="Summon student to lab and send high-priority alert"
                                            >
                                                <Bell className="h-3.5 w-3.5 animate-bounce" />
                                                <span>Summon to Lab</span>
                                            </button>
                                            <button type="button" onClick={() => handleStatusUpdate('pending')} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 min-h-[38px] hover:bg-slate-50 cursor-pointer">Pending</button>
                                            <button type="button" onClick={() => handleStatusUpdate('in_lab')} className="rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-semibold text-cyan-700 min-h-[38px] hover:bg-cyan-100 cursor-pointer">In lab</button>
                                            <button type="button" onClick={() => handleStatusUpdate('results_ready')} className="rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-semibold text-cyan-700 min-h-[38px] hover:bg-cyan-100 cursor-pointer">Results ready</button>
                                            <button type="button" onClick={() => handleDeleteRequest(selectedRequest.id)} className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 min-h-[38px] hover:bg-red-100 cursor-pointer">
                                                <Trash2 className="mr-1 inline h-3.5 w-3.5" />Delete
                                            </button>
                                        </div>
                                    </div>

                                    <div className="border-b border-slate-200 overflow-x-auto no-scrollbar">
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
                                                    <div className="font-semibold text-slate-900">{selectedRequest.studentName || 'Student'}</div>
                                                    <div className="text-sm text-slate-600 hidden sm:block">ID: {selectedRequest.id.slice(0, 8)}...</div>
                                                    <div className="text-xs text-slate-500">{selectedRequest.studentNumber || 'No student number'}</div>
                                                </div>

                                                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                                    <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500"><ClipboardCheck className="h-3.5 w-3.5 text-cyan-600" />Doctor</div>
                                                    <div className="font-semibold text-slate-900">{selectedRequest.doctorName || 'Doctor'}</div>
                                                    <div className="text-sm text-slate-600 hidden sm:block">Priority: {selectedRequest.priority || 'normal'}</div>
                                                </div>

                                                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                                    <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500"><FileText className="h-3.5 w-3.5 text-violet-600" />Notes</div>
                                                    <div className="text-sm text-slate-700">{selectedRequest.notes || 'No clinical notes provided.'}</div>
                                                </div>
                                            </div>
                                        )}

                                        {activeTab === 'intake' && (
                                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                                                <div className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.2em] text-slate-700"><Stethoscope className="h-4 w-4 text-cyan-600" />Medical intake</div>
                                                <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                                                    {Object.entries(intake).map(([key, value]) => (
                                                        <label key={key} className="block text-sm font-medium text-slate-700">
                                                            {key.replace(/([A-Z])/g, ' $1').replace(/^./, char => char.toUpperCase())}
                                                            <input
                                                                type="text"
                                                                value={value}
                                                                onChange={(event) => handleFieldChange(key, event.target.value)}
                                                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
                                                                placeholder={key === 'bloodType' ? 'A+' : 'Enter value'}
                                                            />
                                                        </label>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {activeTab === 'results' && (
                                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                                <div className="mb-3 flex items-center justify-between">
                                                    <div className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-700">Lab results</div>
                                                    <button type="button" onClick={addResultRow} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-cyan-200 hover:bg-cyan-50">Add row</button>
                                                </div>

                                                <div className="space-y-3">
                                                    {resultRows.map((row, index) => (
                                                        <div key={`result-row-${index}`} className="rounded-xl border border-slate-200 bg-white p-4">
                                                            <div className="grid gap-3 md:grid-cols-2">
                                                                <div>
                                                                    <label className="mb-1 block text-xs font-medium text-slate-600">Parameter</label>
                                                                    <input value={row.parameter} onChange={(event) => updateResultRow(index, 'parameter', event.target.value)} placeholder="e.g. hemoglobin" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-cyan-400 focus:outline-none" />
                                                                </div>
                                                                <div>
                                                                    <label className="mb-1 block text-xs font-medium text-slate-600">Result</label>
                                                                    <input value={row.result} onChange={(event) => updateResultRow(index, 'result', event.target.value)} placeholder="e.g. 12.5" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-cyan-400 focus:outline-none" />
                                                                </div>
                                                                <div>
                                                                    <label className="mb-1 block text-xs font-medium text-slate-600">Unit</label>
                                                                    <input value={row.unit} onChange={(event) => updateResultRow(index, 'unit', event.target.value)} placeholder="e.g. g/dL" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-cyan-400 focus:outline-none" />
                                                                </div>
                                                                <div>
                                                                    <label className="mb-1 block text-xs font-medium text-slate-600">Reference Range</label>
                                                                    <input value={row.referenceRange} onChange={(event) => updateResultRow(index, 'referenceRange', event.target.value)} placeholder="e.g. 12-16" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-cyan-400 focus:outline-none" />
                                                                </div>
                                                                <div className="md:col-span-2 flex items-center justify-between gap-3">
                                                                    <div className="flex-1">
                                                                        <label className="mb-1 block text-xs font-medium text-slate-600">Status</label>
                                                                        <select value={row.status || 'Normal'} onChange={(event) => updateResultRow(index, 'status', event.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-cyan-400 focus:outline-none">
                                                                            <option>Normal</option>
                                                                            <option>High</option>
                                                                            <option>Low</option>
                                                                            <option>Abnormal</option>
                                                                        </select>
                                                                    </div>
                                                                    <button type="button" onClick={() => removeResultRow(index)} className="mt-5 rounded-lg border border-cyan-200 bg-cyan-50 px-4 py-2 text-xs font-semibold text-cyan-700 hover:bg-cyan-100">Remove</button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {activeTab === 'summary' && (
                                            <div className="flex w-full flex-col gap-4 sm:gap-3">
                                                <label className="block text-sm font-medium text-slate-700">
                                                    Clinical summary
                                                    <textarea value={summary} onChange={(event) => setSummary(event.target.value)} rows="4" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none" placeholder="Summarize findings and significance" />
                                                </label>

                                                <label className="block text-sm font-medium text-slate-700">
                                                    Recommendations
                                                    <textarea value={recommendations} onChange={(event) => setRecommendations(event.target.value)} rows="4" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-900 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none" placeholder="Give follow-up and treatment advice" />
                                                </label>
                                            </div>
                                        )}
                                    </div>

                                    {message ? (
                                        <div className="flex items-start gap-2 rounded-2xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-800">
                                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                            {message}
                                        </div>
                                    ) : null}

                                    <div className="flex items-center justify-end pt-2">
                                        <button type="button" onClick={handleGenerateReport} disabled={saving} className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-60 min-h-[48px]">
                                            <Save className="h-4 w-4" />
                                            <span>{saving ? 'Generating...' : 'Generate PDF & Notify'}</span>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </section>
                    </div>
                )}
            </main>
        </div>
    )
}
