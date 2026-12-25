import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { addDoc, collection } from 'firebase/firestore'
import { db } from '../../firebase/config'
import { useAuth } from '../../hooks/useAuth'
import { ArrowLeft, FlaskConical } from 'lucide-react'
import { createLabRequestNotification, resolveStudentUid } from '../../utils/consultationUtils'

export default function CreateLabRequest() {
    const { currentUser } = useAuth()
    const navigate = useNavigate()
    const location = useLocation()
    const consultationData = location.state || {}

    const [labRequest, setLabRequest] = useState({
        consultationId: consultationData.consultationId || '',
        studentId: consultationData.studentId || '',
        studentNumber: consultationData.studentNumber || '',
        patientName: consultationData.patientName || '',
        testName: '',
        notes: '',
        priority: 'normal'
    })
    const [requestingLab, setRequestingLab] = useState(false)

    const handleSubmit = async (e) => {
        e.preventDefault()
        try {
            const trimmedTest = (labRequest.testName || '').trim()
            if (!trimmedTest) {
                alert('Please enter a lab test name.')
                return
            }

            setRequestingLab(true)

            const studentUid = await resolveStudentUid({
                studentUid: labRequest.studentId,
                studentNumber: labRequest.studentNumber,
                studentId: labRequest.studentId,
                email: consultationData.patientEmail
            })

            console.log('CreateLabRequest - Resolved student UID:', studentUid)
            console.log('CreateLabRequest - Input data:', {
                studentId: labRequest.studentId,
                studentNumber: labRequest.studentNumber,
                patientEmail: consultationData.patientEmail
            })

            const requestDoc = {
                consultationId: labRequest.consultationId,
                studentId: labRequest.studentNumber || labRequest.studentId || '',
                studentUid: studentUid || labRequest.studentId || '',
                studentName: labRequest.patientName || 'Student',
                studentNumber: labRequest.studentNumber || '',
                doctorId: currentUser?.uid || '',
                doctorName: currentUser?.displayName || 'Doctor',
                testName: trimmedTest,
                testType: trimmedTest,
                notes: (labRequest.notes || '').trim(),
                priority: labRequest.priority || 'normal',
                status: 'pending',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            }

            const labRef = await addDoc(collection(db, 'labRequests'), requestDoc)

            await createLabRequestNotification({
                studentUid,
                studentNumber: labRequest.studentNumber,
                studentId: labRequest.studentId,
                studentName: labRequest.patientName,
                doctorName: currentUser?.displayName || 'Doctor',
                testName: trimmedTest,
                requestId: labRef.id
            })

            alert('Lab request created successfully. The student and laboratory have been notified.')
            navigate(-1)
        } catch (error) {
            console.error('Error creating lab request:', error)
            alert('Failed to create lab request. Please try again.')
        } finally {
            setRequestingLab(false)
        }
    }

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <header className="bg-white border-b border-slate-200 shadow-sm">
                <div className="mx-auto flex max-w-5xl items-center justify-between px-4 sm:px-6 py-4">
                    <div className="flex items-center gap-3">
                        <Link to="/doctor/consultations" className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-100 active:scale-[0.98] transition">
                            <ArrowLeft className="h-4 w-4" />
                            Back
                        </Link>
                        <div>
                            <h1 className="text-xl font-bold text-slate-900">Create Lab Investigation</h1>
                            <p className="text-sm text-slate-500 hidden sm:block">Order laboratory tests for patient</p>
                        </div>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-8">
                <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100">
                            <FlaskConical className="h-6 w-6 text-blue-600" />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-slate-900">Patient Information</h2>
                            <p className="text-sm text-slate-500">{labRequest.patientName || 'Patient'} • {labRequest.studentNumber || 'ID: —'}</p>
                        </div>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <h3 className="text-base font-bold text-slate-900 mb-4">Lab Test Details</h3>
                        
                        <div className="space-y-4">
                            <div>
                                <label className="mb-2 block text-sm font-semibold text-slate-700">Test Name</label>
                                <input
                                    type="text"
                                    required
                                    value={labRequest.testName}
                                    onChange={(e) => setLabRequest(prev => ({ ...prev, testName: e.target.value }))}
                                    placeholder="e.g. Full Blood Count, Malaria RDT, Widal"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-base text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                                />
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-semibold text-slate-700">Priority</label>
                                <select
                                    value={labRequest.priority}
                                    onChange={(e) => setLabRequest(prev => ({ ...prev, priority: e.target.value }))}
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-base text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                                >
                                    <option value="normal">Normal</option>
                                    <option value="urgent">Urgent</option>
                                    <option value="stat">STAT / Emergency</option>
                                </select>
                            </div>

                            <div>
                                <label className="mb-2 block text-sm font-semibold text-slate-700">Clinical Indication / Notes</label>
                                <textarea
                                    rows={4}
                                    value={labRequest.notes}
                                    onChange={(e) => setLabRequest(prev => ({ ...prev, notes: e.target.value }))}
                                    placeholder="Specific instructions or symptoms for laboratory technician"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-base text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="flex gap-4">
                        <button
                            type="submit"
                            disabled={requestingLab}
                            className="flex-1 rounded-xl bg-blue-600 py-3 text-sm font-bold text-white hover:bg-blue-700 transition disabled:opacity-50"
                        >
                            {requestingLab ? 'Sending...' : 'Send Lab Order'}
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate(-1)}
                            className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition"
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            </main>
        </div>
    )
}
