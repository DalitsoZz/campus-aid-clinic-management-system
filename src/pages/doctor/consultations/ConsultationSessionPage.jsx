import { useEffect, useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { doc, getDoc, updateDoc, addDoc, setDoc, collection, onSnapshot, query, where, getDocs } from 'firebase/firestore'
import { db } from '../../../firebase/config'
import { useAuth } from '../../../hooks/useAuth'
import {
    ArrowLeft,
    CalendarDays,
    Clock3,
    UserRound,
    HeartPulse,
    FileText,
    Pill,
    FlaskConical,
    MessageSquare,
    CheckCircle2,
    XCircle,
    Send
} from 'lucide-react'
import { createLabRequestNotification, resolveStudentUid } from '../../../utils/consultationUtils'

export default function ConsultationSessionPage() {
    const { id } = useParams()
    const navigate = useNavigate()
    const { currentUser } = useAuth()
    const [consultation, setConsultation] = useState(null)
    const [loading, setLoading] = useState(true)
    const [doctorName, setDoctorName] = useState('')
    const [activeTab, setActiveTab] = useState('overview')

    // Prescription form
    const [prescriptionForm, setPrescriptionForm] = useState({
        diagnosis: '',
        medicines: [{ name: '', dosage: '', frequency: '', duration: '', notes: '' }],
        instructions: ''
    })
    const [prescribing, setPrescribing] = useState(false)

    // Lab request form
    const [labForm, setLabForm] = useState({
        testName: '',
        notes: '',
        priority: 'normal'
    })
    const [requestingLab, setRequestingLab] = useState(false)

    // Notes form
    const [notesForm, setNotesForm] = useState({
        diagnosis: '',
        clinicalNotes: '',
        followUp: ''
    })
    const [savingNotes, setSavingNotes] = useState(false)

    // Request more details form
    const [requestForm, setRequestForm] = useState({
        message: '',
        additionalInfo: ''
    })
    const [sendingRequest, setSendingRequest] = useState(false)

    useEffect(() => {
        if (!currentUser?.uid) return

        const fetchDoctorName = async () => {
            try {
                const userDocRef = doc(db, 'staffData', currentUser.uid)
                const userDoc = await getDoc(userDocRef)
                setDoctorName(userDoc.exists() ? (userDoc.data().fullName || currentUser.displayName || '') : (currentUser.displayName || ''))
            } catch (error) {
                console.error('Error fetching doctor name:', error)
                setDoctorName(currentUser.displayName || '')
            }
        }

        fetchDoctorName()
    }, [currentUser])

    useEffect(() => {
        if (!id) return

        let unsubAppointment = null

        const loadSessionData = async () => {
            const cleanId = id.startsWith('queue_') ? id.replace('queue_', '') : id
            const consultationRef = doc(db, 'appointments', cleanId)

            // First check if appointment exists
            const snap = await getDoc(consultationRef)
            if (snap.exists()) {
                unsubAppointment = onSnapshot(consultationRef, (snapshot) => {
                    if (snapshot.exists()) {
                        const data = { id: snapshot.id, ...snapshot.data() }
                        setConsultation(data)
                        setNotesForm({
                            diagnosis: data.diagnosis || '',
                            clinicalNotes: data.notes || '',
                            followUp: data.followUp || ''
                        })
                        setLoading(false)
                    }
                })
            } else {
                // If not found in appointments, check studentQueue
                try {
                    const queueDocRef = doc(db, 'studentQueue', cleanId)
                    const queueSnap = await getDoc(queueDocRef)
                    if (queueSnap.exists()) {
                        const qData = queueSnap.data()
                        // Initialize appointment record
                        const newAptData = {
                            patientName: qData.studentName || 'Student',
                            studentName: qData.studentName || 'Student',
                            studentNumber: qData.studentNumber || '',
                            studentId: qData.studentId || qData.studentUid || '',
                            createdBy: qData.studentUid || qData.studentId || '',
                            appointmentType: 'consultation',
                            source: qData.source || 'nurse-triage',
                            status: 'in_progress',
                            doctorId: currentUser?.uid || '',
                            doctorName: doctorName || currentUser?.displayName || 'Doctor',
                            vitals: qData.vitals || null,
                            symptoms: qData.chiefComplaint || 'Consultation intake',
                            triagePriority: qData.triagePriority || 'normal',
                            appointmentDate: new Date().toISOString().split('T')[0],
                            appointmentTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                            queueNumber: qData.queueNumber || null,
                            createdAt: qData.createdAt || new Date().toISOString(),
                            updatedAt: new Date().toISOString()
                        }
                        await setDoc(doc(db, 'appointments', cleanId), newAptData)
                        await updateDoc(queueDocRef, {
                            appointmentId: cleanId,
                            status: 'in_progress',
                            assignedDoctor: currentUser?.uid || '',
                            assignedDoctorName: doctorName || currentUser?.displayName || 'Doctor',
                            updatedAt: new Date().toISOString()
                        }).catch(() => {})

                        setConsultation({ id: cleanId, ...newAptData })
                        setLoading(false)
                        return
                    }
                } catch (queueErr) {
                    console.warn('Queue recovery check warning:', queueErr)
                }

                setLoading(false)
            }
        }

        loadSessionData()

        return () => {
            if (unsubAppointment) unsubAppointment()
        }
    }, [id, currentUser, doctorName])

    const handleAddMedicine = () => {
        setPrescriptionForm(prev => ({
            ...prev,
            medicines: [...prev.medicines, { name: '', dosage: '', frequency: '', duration: '', notes: '' }]
        }))
    }

    const handleRemoveMedicine = (index) => {
        setPrescriptionForm(prev => ({
            ...prev,
            medicines: prev.medicines.filter((_, i) => i !== index)
        }))
    }

    const handleMedicineChange = (index, field, value) => {
        setPrescriptionForm(prev => ({
            ...prev,
            medicines: prev.medicines.map((med, i) => i === index ? { ...med, [field]: value } : med)
        }))
    }

    const handleCreatePrescription = async (e) => {
        e.preventDefault()
        try {
            setPrescribing(true)

            const prescriptionData = {
                consultationId: consultation.id,
                patientId: consultation.studentId || consultation.createdBy,
                patientName: consultation.patientName || consultation.studentName,
                studentNumber: consultation.studentNumber,
                doctorId: currentUser?.uid || '',
                doctorName: doctorName || currentUser?.displayName || 'Doctor',
                diagnosis: prescriptionForm.diagnosis,
                medicines: prescriptionForm.medicines.filter(m => m.name.trim()),
                instructions: prescriptionForm.instructions,
                status: 'pending',
                createdAt: new Date().toISOString(),
                prescriptionDate: new Date().toISOString().split('T')[0]
            }

            await addDoc(collection(db, 'prescriptions'), prescriptionData)

            // Update consultation status
            await updateDoc(doc(db, 'appointments', consultation.id), {
                status: 'in_progress',
                updatedAt: new Date().toISOString()
            })

            alert('Prescription created successfully!')
            setPrescriptionForm({
                diagnosis: '',
                medicines: [{ name: '', dosage: '', frequency: '', duration: '', notes: '' }],
                instructions: ''
            })
        } catch (error) {
            console.error('Error creating prescription:', error)
            alert('Failed to create prescription. Please try again.')
        } finally {
            setPrescribing(false)
        }
    }

    const handleCreateLabRequest = async (e) => {
        e.preventDefault()
        try {
            setRequestingLab(true)

            const studentUid = await resolveStudentUid({
                studentUid: consultation.studentId || consultation.createdBy,
                studentNumber: consultation.studentNumber,
                studentId: consultation.studentId,
                email: consultation.patientEmail
            })

            console.log('ConsultationSessionPage - Resolved student UID:', studentUid)
            console.log('ConsultationSessionPage - Input data:', {
                studentUid: consultation.studentId || consultation.createdBy,
                studentNumber: consultation.studentNumber,
                studentId: consultation.studentId,
                patientEmail: consultation.patientEmail
            })

            const labData = {
                consultationId: consultation.id,
                studentId: consultation.studentNumber || consultation.studentId || '',
                studentUid: studentUid || consultation.studentId || consultation.createdBy || '',
                studentName: consultation.patientName || consultation.studentName || 'Student',
                studentNumber: consultation.studentNumber || '',
                doctorId: currentUser?.uid || '',
                doctorName: doctorName || currentUser?.displayName || 'Doctor',
                testName: labForm.testName,
                testType: labForm.testName,
                notes: labForm.notes,
                priority: labForm.priority,
                status: 'pending',
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            }

            const labRef = await addDoc(collection(db, 'labRequests'), labData)

            await createLabRequestNotification({
                studentUid,
                studentNumber: consultation.studentNumber,
                studentId: consultation.studentId,
                studentName: consultation.patientName || consultation.studentName,
                doctorName: doctorName || currentUser?.displayName || 'Doctor',
                testName: labForm.testName,
                requestId: labRef.id
            })

            alert('Lab request created successfully! The student and laboratory have been notified.')
            setLabForm({ testName: '', notes: '', priority: 'normal' })
        } catch (error) {
            console.error('Error creating lab request:', error)
            alert('Failed to create lab request. Please try again.')
        } finally {
            setRequestingLab(false)
        }
    }

    const handleSaveNotes = async (e) => {
        e.preventDefault()
        try {
            setSavingNotes(true)

            await updateDoc(doc(db, 'appointments', consultation.id), {
                diagnosis: notesForm.diagnosis,
                notes: notesForm.clinicalNotes,
                followUp: notesForm.followUp,
                doctorId: currentUser?.uid || '',
                doctorName: doctorName || currentUser?.displayName || 'Doctor',
                updatedAt: new Date().toISOString()
            })

            alert('Consultation notes saved successfully!')
            // Don't clear the form - keep the saved values visible
        } catch (error) {
            console.error('Error saving notes:', error)
            alert('Failed to save notes. Please try again.')
        } finally {
            setSavingNotes(false)
        }
    }

    const handleRequestMoreDetails = async (e) => {
        e.preventDefault()
        try {
            setSendingRequest(true)

            // Create notification for student
            const notificationData = {
                userId: consultation.studentId || consultation.createdBy,
                title: 'Additional Information Requested',
                message: `${doctorName || 'Doctor'} has requested more details for your consultation. ${requestForm.message}`,
                type: 'consultation_update',
                relatedId: consultation.id,
                additionalInfo: requestForm.additionalInfo,
                createdAt: new Date().toISOString(),
                read: false
            }

            await addDoc(collection(db, 'notifications'), notificationData)

            // Update consultation to indicate information requested
            await updateDoc(doc(db, 'appointments', consultation.id), {
                needsMoreInfo: true,
                requestedInfo: requestForm.additionalInfo,
                updatedAt: new Date().toISOString()
            })

            alert('Request sent to student successfully!')
            setRequestForm({ message: '', additionalInfo: '' })
        } catch (error) {
            console.error('Error sending request:', error)
            alert('Failed to send request. Please try again.')
        } finally {
            setSendingRequest(false)
        }
    }

    const handleCompleteConsultation = async () => {
        if (!confirm('Are you sure you want to mark this consultation as completed?')) return

        try {
            await updateDoc(doc(db, 'appointments', consultation.id), {
                status: 'completed',
                doctorId: currentUser?.uid || '',
                doctorName: doctorName || currentUser?.displayName || 'Doctor',
                completedAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            })

            // Sync with studentQueue by appointmentId
            try {
                const qSnap = await getDocs(query(
                    collection(db, 'studentQueue'),
                    where('appointmentId', '==', consultation.id)
                ))
                qSnap.forEach(async (dSnap) => {
                    await updateDoc(doc(db, 'studentQueue', dSnap.id), {
                        status: 'served',
                        servedBy: doctorName || currentUser?.displayName || 'Doctor',
                        servedAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString()
                    }).catch(() => {})
                })
            } catch (err) {
                console.warn('Could not sync studentQueue by appointmentId:', err)
            }

            // Also sync by studentId if needed
            const sKey = (consultation.studentNumber || consultation.studentId || consultation.createdBy || '').trim()
            if (sKey) {
                try {
                    const qSnap = await getDocs(query(
                        collection(db, 'studentQueue'),
                        where('studentId', '==', sKey)
                    ))
                    qSnap.forEach(async (dSnap) => {
                        await updateDoc(doc(db, 'studentQueue', dSnap.id), {
                            status: 'served',
                            servedBy: doctorName || currentUser?.displayName || 'Doctor',
                            servedAt: new Date().toISOString(),
                            updatedAt: new Date().toISOString()
                        }).catch(() => {})
                    })
                } catch (err) {
                    console.warn('Could not sync studentQueue by studentId:', err)
                }
            }

            // Send notification to student
            const studentUid = consultation.studentId || consultation.createdBy || consultation.studentUid
            if (studentUid) {
                await addDoc(collection(db, 'notifications'), {
                    userId: studentUid,
                    title: 'Consultation Completed',
                    message: `Your consultation with Dr. ${doctorName || 'Doctor'} has been completed. Check your profile for prescriptions and lab requests.`,
                    type: 'consultation_completed',
                    relatedId: consultation.id,
                    createdAt: new Date().toISOString(),
                    read: false,
                    readAt: null
                }).catch(() => {})
            }

            navigate('/doctor/consultations')
        } catch (error) {
            console.error('Error completing consultation:', error)
            alert('Failed to complete consultation. Please try again.')
        }
    }

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <div className="text-slate-500">Loading consultation...</div>
            </div>
        )
    }

    if (!consultation) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <div className="text-center">
                    <p className="text-slate-500">Consultation not found</p>
                    <Link to="/doctor/consultations" className="text-cyan-600 hover:underline mt-2 block">
                        Back to Consultation Queue
                    </Link>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-slate-50">
            {/* Header */}
            <header className="border-b border-slate-200 bg-white sticky top-0 z-40">
                <div className="mx-auto max-w-6xl px-4 sm:px-6 py-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <Link
                                to="/doctor/consultations"
                                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                            >
                                <ArrowLeft className="h-4 w-4" />
                                <span>Back</span>
                            </Link>
                            <div>
                                <h1 className="text-lg sm:text-xl font-bold text-slate-900">Consultation Session</h1>
                                <p className="text-xs text-slate-500">
                                    {consultation.patientName || consultation.studentName} • {consultation.studentNumber || '—'}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                                consultation.status === 'completed'
                                    ? 'bg-cyan-100 text-cyan-800'
                                    : consultation.status === 'in_progress' || consultation.status === 'accepted'
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-amber-100 text-amber-800'
                            }`}>
                                {consultation.status || 'submitted'}
                            </span>
                            {consultation.status !== 'completed' && (
                                <button
                                    onClick={handleCompleteConsultation}
                                    className="rounded-xl bg-cyan-600 px-4 py-2 text-xs font-bold text-white hover:bg-cyan-700 transition"
                                >
                                    Complete
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            {/* Patient Info */}
            <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 mb-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-100">
                                <UserRound className="h-5 w-5 text-cyan-600" />
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">Patient Name</p>
                                <p className="font-semibold text-slate-900">{consultation.patientName || consultation.studentName}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100">
                                <CalendarDays className="h-5 w-5 text-blue-600" />
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">Appointment Date</p>
                                <p className="font-semibold text-slate-900">{consultation.appointmentDate} at {consultation.appointmentTime}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100">
                                <Clock3 className="h-5 w-5 text-amber-600" />
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">Severity</p>
                                <p className="font-semibold text-slate-900 capitalize">{consultation.severity || 'moderate'}</p>
                            </div>
                        </div>
                    </div>
                    {consultation.symptoms && (
                        <div className="mt-4 pt-4 border-t border-slate-100">
                            <p className="text-xs text-slate-500 mb-1">Chief Complaint / Symptoms</p>
                            <p className="text-sm text-slate-700">{consultation.symptoms}</p>
                        </div>
                    )}
                    {consultation.vitals && (
                        <div className="mt-4 pt-4 border-t border-slate-100">
                            <div className="flex items-center gap-2 mb-2">
                                <HeartPulse className="h-4 w-4 text-rose-600" />
                                <p className="text-xs font-semibold text-slate-700">Vital Signs</p>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                                <div className="bg-slate-50 p-2 rounded-lg">
                                    <span className="text-slate-500">BP:</span> {consultation.vitals.bloodPressure || `${consultation.vitals.systolic || '—'}/${consultation.vitals.diastolic || '—'}`}
                                </div>
                                <div className="bg-slate-50 p-2 rounded-lg">
                                    <span className="text-slate-500">Temp:</span> {consultation.vitals.temperature || '—'}°C
                                </div>
                                <div className="bg-slate-50 p-2 rounded-lg">
                                    <span className="text-slate-500">Pulse:</span> {consultation.vitals.pulse || '—'} bpm
                                </div>
                                <div className="bg-slate-50 p-2 rounded-lg">
                                    <span className="text-slate-500">SpO2:</span> {consultation.vitals.spo2 || '—'}%
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Tabs */}
                <div className="flex overflow-x-auto border-b border-slate-200 bg-white rounded-t-2xl no-scrollbar mb-0">
                    {[
                        { id: 'overview', label: 'Overview', icon: FileText },
                        { id: 'prescribe', label: 'Prescribe', icon: Pill },
                        { id: 'lab', label: 'Lab Tests', icon: FlaskConical },
                        { id: 'notes', label: 'Clinical Notes', icon: MessageSquare },
                        { id: 'request', label: 'Request Info', icon: Send },
                    ].map(tab => {
                        const Icon = tab.icon
                        const active = activeTab === tab.id
                        return (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex items-center gap-2 border-b-2 px-4 py-4 text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                                    active
                                        ? 'border-cyan-600 text-cyan-700 bg-cyan-50/50'
                                        : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                                }`}
                            >
                                <Icon className="h-4 w-4" />
                                <span>{tab.label}</span>
                            </button>
                        )
                    })}
                </div>

                {/* Tab Content */}
                <div className="bg-white rounded-b-2xl rounded-tr-2xl border border-t-0 border-slate-200 p-6">
                    {/* Overview Tab */}
                    {activeTab === 'overview' && (
                        <div className="space-y-4">
                            <h3 className="font-bold text-slate-900 text-lg">Consultation Overview</h3>
                            {consultation.diagnosis && (
                                <div className="bg-slate-50 p-4 rounded-xl">
                                    <p className="text-xs text-slate-500 mb-1">Diagnosis</p>
                                    <p className="text-sm text-slate-700">{consultation.diagnosis}</p>
                                </div>
                            )}
                            {consultation.notes && (
                                <div className="bg-slate-50 p-4 rounded-xl">
                                    <p className="text-xs text-slate-500 mb-1">Clinical Notes</p>
                                    <p className="text-sm text-slate-700">{consultation.notes}</p>
                                </div>
                            )}
                            {consultation.followUp && (
                                <div className="bg-slate-50 p-4 rounded-xl">
                                    <p className="text-xs text-slate-500 mb-1">Follow-up Instructions</p>
                                    <p className="text-sm text-slate-700">{consultation.followUp}</p>
                                </div>
                            )}
                            {!consultation.diagnosis && !consultation.notes && !consultation.followUp && (
                                <p className="text-sm text-slate-400">No clinical information recorded yet. Use the tabs above to add diagnosis, prescriptions, or lab requests.</p>
                            )}
                        </div>
                    )}

                    {/* Prescribe Tab */}
                    {activeTab === 'prescribe' && (
                        <form onSubmit={handleCreatePrescription} className="space-y-4">
                            <h3 className="font-bold text-slate-900 text-lg">Prescribe Medication</h3>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Diagnosis</label>
                                <input
                                    type="text"
                                    required
                                    value={prescriptionForm.diagnosis}
                                    onChange={(e) => setPrescriptionForm(prev => ({ ...prev, diagnosis: e.target.value }))}
                                    placeholder="Enter diagnosis"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                                />
                            </div>
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="text-xs font-semibold text-slate-700">Medicines</label>
                                    <button
                                        type="button"
                                        onClick={handleAddMedicine}
                                        className="text-xs font-semibold text-cyan-600 hover:underline"
                                    >
                                        + Add Medicine
                                    </button>
                                </div>
                                {prescriptionForm.medicines.map((med, index) => (
                                    <div key={index} className="bg-slate-50 p-4 rounded-xl mb-3 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-semibold text-slate-600">Medicine #{index + 1}</span>
                                            {prescriptionForm.medicines.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveMedicine(index)}
                                                    className="text-xs text-rose-600 hover:underline"
                                                >
                                                    Remove
                                                </button>
                                            )}
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <input
                                                type="text"
                                                required
                                                value={med.name}
                                                onChange={(e) => handleMedicineChange(index, 'name', e.target.value)}
                                                placeholder="Medicine name"
                                                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none"
                                            />
                                            <input
                                                type="text"
                                                value={med.dosage}
                                                onChange={(e) => handleMedicineChange(index, 'dosage', e.target.value)}
                                                placeholder="Dosage (e.g., 500mg)"
                                                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none"
                                            />
                                            <input
                                                type="text"
                                                value={med.frequency}
                                                onChange={(e) => handleMedicineChange(index, 'frequency', e.target.value)}
                                                placeholder="Frequency (e.g., 3x daily)"
                                                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none"
                                            />
                                            <input
                                                type="text"
                                                value={med.duration}
                                                onChange={(e) => handleMedicineChange(index, 'duration', e.target.value)}
                                                placeholder="Duration (e.g., 7 days)"
                                                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none"
                                            />
                                        </div>
                                        <input
                                            type="text"
                                            value={med.notes}
                                            onChange={(e) => handleMedicineChange(index, 'notes', e.target.value)}
                                            placeholder="Additional notes for this medicine"
                                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-500 focus:outline-none"
                                        />
                                    </div>
                                ))}
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Instructions</label>
                                <textarea
                                    rows={3}
                                    value={prescriptionForm.instructions}
                                    onChange={(e) => setPrescriptionForm(prev => ({ ...prev, instructions: e.target.value }))}
                                    placeholder="General instructions for the patient"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={prescribing}
                                className="w-full rounded-xl bg-cyan-600 py-3 text-sm font-bold text-white hover:bg-cyan-700 transition disabled:opacity-50"
                            >
                                {prescribing ? 'Creating Prescription...' : 'Create Prescription'}
                            </button>
                        </form>
                    )}

                    {/* Lab Tests Tab */}
                    {activeTab === 'lab' && (
                        <form onSubmit={handleCreateLabRequest} className="space-y-4">
                            <h3 className="font-bold text-slate-900 text-lg">Order Lab Test</h3>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Test Name</label>
                                <input
                                    type="text"
                                    required
                                    value={labForm.testName}
                                    onChange={(e) => setLabForm(prev => ({ ...prev, testName: e.target.value }))}
                                    placeholder="e.g., Full Blood Count, Malaria RDT, Widal"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
                                <select
                                    value={labForm.priority}
                                    onChange={(e) => setLabForm(prev => ({ ...prev, priority: e.target.value }))}
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                                >
                                    <option value="normal">Normal</option>
                                    <option value="urgent">Urgent</option>
                                    <option value="stat">STAT / Emergency</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Clinical Indication / Notes</label>
                                <textarea
                                    rows={3}
                                    value={labForm.notes}
                                    onChange={(e) => setLabForm(prev => ({ ...prev, notes: e.target.value }))}
                                    placeholder="Specific instructions or symptoms for laboratory technician"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={requestingLab}
                                className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white hover:bg-blue-700 transition disabled:opacity-50"
                            >
                                {requestingLab ? 'Sending Lab Order...' : 'Send Lab Order'}
                            </button>
                        </form>
                    )}

                    {/* Clinical Notes Tab */}
                    {activeTab === 'notes' && (
                        <form onSubmit={handleSaveNotes} className="space-y-4">
                            <h3 className="font-bold text-slate-900 text-lg">Clinical Notes</h3>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Diagnosis</label>
                                <input
                                    type="text"
                                    value={notesForm.diagnosis}
                                    onChange={(e) => setNotesForm(prev => ({ ...prev, diagnosis: e.target.value }))}
                                    placeholder="Enter diagnosis"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Clinical Notes</label>
                                <textarea
                                    rows={5}
                                    value={notesForm.clinicalNotes}
                                    onChange={(e) => setNotesForm(prev => ({ ...prev, clinicalNotes: e.target.value }))}
                                    placeholder="Detailed clinical observations, findings, and assessment"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Follow-up Instructions</label>
                                <textarea
                                    rows={3}
                                    value={notesForm.followUp}
                                    onChange={(e) => setNotesForm(prev => ({ ...prev, followUp: e.target.value }))}
                                    placeholder="Follow-up plan or recommendations"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={savingNotes}
                                className="w-full rounded-xl bg-cyan-600 py-3 text-sm font-bold text-white hover:bg-cyan-700 transition disabled:opacity-50"
                            >
                                {savingNotes ? 'Saving Notes...' : 'Save Notes'}
                            </button>
                        </form>
                    )}

                    {/* Request Info Tab */}
                    {activeTab === 'request' && (
                        <form onSubmit={handleRequestMoreDetails} className="space-y-4">
                            <h3 className="font-bold text-slate-900 text-lg">Request Additional Information</h3>
                            <p className="text-sm text-slate-600">Send a request to the student for more details about their condition or symptoms.</p>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Message to Student</label>
                                <input
                                    type="text"
                                    required
                                    value={requestForm.message}
                                    onChange={(e) => setRequestForm(prev => ({ ...prev, message: e.target.value }))}
                                    placeholder="Brief message for the notification"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Additional Information Requested</label>
                                <textarea
                                    rows={4}
                                    required
                                    value={requestForm.additionalInfo}
                                    onChange={(e) => setRequestForm(prev => ({ ...prev, additionalInfo: e.target.value }))}
                                    placeholder="Specific information you need from the student (e.g., symptom duration, previous treatments, allergies, etc.)"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-cyan-500 focus:bg-white focus:outline-none"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={sendingRequest}
                                className="w-full rounded-xl bg-violet-600 py-3 text-sm font-bold text-white hover:bg-violet-700 transition disabled:opacity-50"
                            >
                                {sendingRequest ? 'Sending Request...' : 'Send Request to Student'}
                            </button>
                        </form>
                    )}
                </div>
            </div>
        </div>
    )
}
