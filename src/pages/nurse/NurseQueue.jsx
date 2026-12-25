import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
    collection, onSnapshot, query, orderBy, getDocs,
    where, addDoc, updateDoc, doc, writeBatch
} from 'firebase/firestore'
import { db } from '../../firebase/config'
import { useAuth } from '../../hooks/useAuth'
import MedicalHistoryModal from '../../components/MedicalHistoryModal'
import {
    FaArrowLeft, FaHashtag, FaMagnifyingGlass, FaPlus,
    FaFlask, FaUserDoctor, FaCircleCheck, FaSpinner,
    FaTriangleExclamation, FaClock, FaXmark, FaHeartPulse,
    FaBookMedical, FaPills, FaTrash, FaCheck
} from 'react-icons/fa6'
import { createLabRequestNotification, resolveStudentUid } from '../../utils/consultationUtils'

const COMMON_LAB_TESTS = [
    'Full Blood Count (FBC)',
    'Malaria Rapid Diagnostic Test (RDT)',
    'Urinalysis / Dipstick',
    'Random Blood Glucose (RBG)',
    'HIV Rapid Test (Determine/Bioline)',
    'Widal Test (Typhoid)',
    'Stool Microscopy',
    'Pregnancy Test (hCG Urine)',
    'Sputum AFB',
    'Liver Function Test (LFT)',
    'Renal Function Test (RFT)',
]

const COMMON_MEDICINES = [
    { name: 'Paracetamol 500mg', defaultDosage: '1g', defaultFreq: 'TID (3x daily)', defaultDuration: '3 days' },
    { name: 'Ibuprofen 400mg', defaultDosage: '400mg', defaultFreq: 'TID (after food)', defaultDuration: '3 days' },
    { name: 'Amoxicillin 500mg', defaultDosage: '500mg', defaultFreq: 'TID', defaultDuration: '5 days' },
    { name: 'Coartem (Artemether/Lumefantrine)', defaultDosage: '4 tablets', defaultFreq: 'BD (twice daily)', defaultDuration: '3 days' },
    { name: 'Cetirizine 10mg', defaultDosage: '10mg', defaultFreq: 'OD (once daily, nocte)', defaultDuration: '5 days' },
    { name: 'Metronidazole 400mg', defaultDosage: '400mg', defaultFreq: 'TID', defaultDuration: '5 days' },
    { name: 'Oral Rehydration Salts (ORS)', defaultDosage: '1 sachet in 1L', defaultFreq: 'Freely after loose stool', defaultDuration: '2 days' },
    { name: 'Omeprazole 20mg', defaultDosage: '20mg', defaultFreq: 'OD (before breakfast)', defaultDuration: '14 days' },
    { name: 'Salbutamol Inhaler 100mcg', defaultDosage: '2 puffs', defaultFreq: 'PRN (as needed for wheezing)', defaultDuration: '30 days' },
    { name: 'Azithromycin 500mg', defaultDosage: '500mg', defaultFreq: 'OD', defaultDuration: '3 days' },
    { name: 'Ciprofloxacin 500mg', defaultDosage: '500mg', defaultFreq: 'BD', defaultDuration: '5 days' },
    { name: 'Multivitamin Syrup / Tabs', defaultDosage: '1 tab', defaultFreq: 'OD', defaultDuration: '30 days' },
]

function timeAgo(ts) {
    if (!ts) return '—'
    const diff = Date.now() - new Date(ts).getTime()
    const m = Math.floor(diff / 60000)
    if (m < 1) return 'just now'
    if (m < 60) return `${m}m ago`
    return `${Math.floor(m / 60)}h ago`
}

export default function NurseQueue() {
    const { currentUser } = useAuth()
    const [queue, setQueue] = useState([])
    const [loadingQueue, setLoadingQueue] = useState(true)

    // Student search
    const [searchNumber, setSearchNumber] = useState('')
    const [searching, setSearching] = useState(false)
    const [foundStudent, setFoundStudent] = useState(null)
    const [searchError, setSearchError] = useState('')

    // Vitals Form Modal State (Required before queueing)
    const [showVitalsModal, setShowVitalsModal] = useState(false)
    const [vitalsData, setVitalsData] = useState({
        systolic: '120',
        diastolic: '80',
        temperature: '36.6',
        pulse: '72',
        respiratoryRate: '16',
        spo2: '98',
        weight: '',
        height: '',
        bloodSugar: '',
        chiefComplaint: '',
        triagePriority: 'normal'
    })
    const [savingVitals, setSavingVitals] = useState(false)

    // Medical History Modal
    const [historyStudent, setHistoryStudent] = useState(null)

    // Lab Request Modal
    const [showLabModal, setShowLabModal] = useState(false)
    const [selectedLabStudent, setSelectedLabStudent] = useState(null)
    const [labTest, setLabTest] = useState('')
    const [labNote, setLabNote] = useState('')
    const [labPriority, setLabPriority] = useState('normal')
    const [submittingLab, setSubmittingLab] = useState(false)

    // Prescription Modal
    const [showRxModal, setShowRxModal] = useState(false)
    const [selectedRxStudent, setSelectedRxStudent] = useState(null)
    const [rxDiagnosis, setRxDiagnosis] = useState('')
    const [rxInstructions, setRxInstructions] = useState('')
    const [rxMedicines, setRxMedicines] = useState([
        { name: 'Paracetamol 500mg', dosage: '1g', frequency: 'TID (3x daily)', duration: '3 days' }
    ])
    const [submittingRx, setSubmittingRx] = useState(false)

    const [alertMessage, setAlertMessage] = useState(null)

    // Live queue listener
    useEffect(() => {
        const q = query(collection(db, 'studentQueue'), orderBy('queueNumber', 'asc'))
        const unsub = onSnapshot(q, snap => {
            setQueue(snap.docs.map(d => ({ id: d.id, ...d.data() })))
            setLoadingQueue(false)
        }, err => {
            console.error('Queue listener error:', err)
            setLoadingQueue(false)
        })
        return () => unsub()
    }, [])

    const waiting = useMemo(() => queue.filter(e => e.status !== 'served'), [queue])
    const served = useMemo(() => queue.filter(e => e.status === 'served'), [queue])

    // Calculate BMI dynamically
    const calculatedBmi = useMemo(() => {
        const w = parseFloat(vitalsData.weight)
        const h = parseFloat(vitalsData.height) / 100 // cm to m
        if (w > 0 && h > 0) {
            const bmiVal = (w / (h * h)).toFixed(1)
            let cat = 'Normal weight'
            if (bmiVal < 18.5) cat = 'Underweight'
            else if (bmiVal >= 25 && bmiVal < 30) cat = 'Overweight'
            else if (bmiVal >= 30) cat = 'Obesity'
            return { value: bmiVal, category: cat }
        }
        return null
    }, [vitalsData.weight, vitalsData.height])

    // Search student by studentNumber or fullName
    const handleSearch = async () => {
        const term = searchNumber.trim()
        if (!term) return
        setSearching(true)
        setFoundStudent(null)
        setSearchError('')
        setAlertMessage(null)

        try {
            // First search by studentNumber
            let snap = await getDocs(query(
                collection(db, 'staffData'),
                where('studentNumber', '==', term)
            ))

            // If empty, search by email or fullName
            if (snap.empty) {
                snap = await getDocs(query(
                    collection(db, 'staffData'),
                    where('email', '==', term.toLowerCase())
                ))
            }

            if (snap.empty) {
                setSearchError(`No valid student found with identifier "${term}". Please ensure the student is registered in Campus Aid Clinic Management System.`)
            } else {
                const data = { id: snap.docs[0].id, ...snap.docs[0].data() }
                setFoundStudent(data)
            }
        } catch (e) {
            console.error('Search error:', e)
            setSearchError('Search failed. Please verify connection and try again.')
        }
        setSearching(false)
    }

    // Open vitals modal before adding to queue
    const handleOpenVitalsModal = (student) => {
        setFoundStudent(student)
        setVitalsData({
            systolic: '120',
            diastolic: '80',
            temperature: '36.6',
            pulse: '72',
            respiratoryRate: '16',
            spo2: '98',
            weight: '',
            height: '',
            bloodSugar: '',
            chiefComplaint: '',
            triagePriority: 'normal'
        })
        setShowVitalsModal(true)
    }

    // Submit Vitals and Add Student to Queue
    const handleSaveVitalsAndQueue = async (e) => {
        e.preventDefault()
        if (!foundStudent) return

        if (!vitalsData.systolic || !vitalsData.diastolic || !vitalsData.temperature || !vitalsData.pulse) {
            window.alert('Please complete all mandatory vital signs: Blood Pressure (systolic/diastolic), Temperature, and Pulse.')
            return
        }

        setSavingVitals(true)
        try {
            const studentId = foundStudent.id
            const studentNumber = foundStudent.studentNumber || ''
            const studentName = foundStudent.fullName || 'Student'

            // Check if already in queue
            const existingSnap = await getDocs(query(
                collection(db, 'studentQueue'),
                where('studentId', '==', studentId)
            ))
            const existing = existingSnap.docs
                .map(d => ({ id: d.id, ...d.data() }))
                .filter(e => e.status !== 'served')

            if (existing.length > 0) {
                setAlertMessage({
                    type: 'warning',
                    text: `⚠️ ${studentName} is already active in the queue as #${existing[0].queueNumber}.`
                })
                setShowVitalsModal(false)
                setSavingVitals(false)
                return
            }

            // Get next queue number
            const allSnap = await getDocs(collection(db, 'studentQueue'))
            const maxNum = allSnap.docs.length
                ? Math.max(...allSnap.docs.map(d => Number(d.data().queueNumber) || 0), 0) + 1
                : 1

            const vitalsPayload = {
                bloodPressure: `${vitalsData.systolic}/${vitalsData.diastolic}`,
                systolic: vitalsData.systolic,
                diastolic: vitalsData.diastolic,
                temperature: vitalsData.temperature,
                pulse: vitalsData.pulse,
                respiratoryRate: vitalsData.respiratoryRate,
                spo2: vitalsData.spo2,
                weight: vitalsData.weight || null,
                height: vitalsData.height || null,
                bmi: calculatedBmi?.value || null,
                bmiCategory: calculatedBmi?.category || null,
                bloodSugar: vitalsData.bloodSugar || null,
                notes: vitalsData.chiefComplaint || '',
                triagePriority: vitalsData.triagePriority,
                recordedBy: currentUser?.displayName || currentUser?.email || 'Nurse',
                recordedByUid: currentUser?.uid || '',
                createdAt: new Date().toISOString()
            }

            // 1. Write to permanent vitalSigns collection
            await addDoc(collection(db, 'vitalSigns'), {
                studentId,
                studentUid: studentId,
                studentNumber,
                studentName,
                ...vitalsPayload
            })

            // 2. Create synchronized appointment record in appointments collection
            // so doctor consultation queue immediately picks it up
            const aptRef = await addDoc(collection(db, 'appointments'), {
                patientName: studentName,
                studentName: studentName,
                studentNumber,
                studentId,
                createdBy: studentId,
                userId: studentId,
                patientEmail: foundStudent.email || '',
                patientPhone: foundStudent.phone || '',
                appointmentType: 'consultation',
                source: 'student-portal', // matches doctor queue filters
                triageSource: 'nurse',
                queueNumber: maxNum,
                status: 'submitted',
                vitals: vitalsPayload,
                symptoms: vitalsData.chiefComplaint || 'Consultation via Nurse Triage',
                triagePriority: vitalsData.triagePriority,
                appointmentDate: new Date().toISOString().split('T')[0],
                appointmentTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            })

            // 3. Write to studentQueue
            const queueRef = doc(collection(db, 'studentQueue'))
            const batch = writeBatch(db)
            batch.set(queueRef, {
                studentId,
                studentUid: studentId,
                studentName,
                studentNumber,
                queueNumber: maxNum,
                status: 'waiting',
                sessionType: 'consultation',
                type: 'consultation',
                vitals: vitalsPayload,
                chiefComplaint: vitalsData.chiefComplaint || '',
                triagePriority: vitalsData.triagePriority,
                appointmentId: aptRef.id,
                addedBy: currentUser?.displayName || currentUser?.email || 'Nurse',
                addedAt: new Date().toISOString(),
                createdAt: new Date().toISOString()
            })
            await batch.commit()

            setAlertMessage({
                type: 'success',
                text: `✅ Vitals recorded & ${studentName} queued as #${maxNum}. Doctor queue has been synced.`
            })
            setShowVitalsModal(false)
        } catch (err) {
            console.error('Queue save error:', err)
            window.alert('Failed to save vitals and queue student: ' + err.message)
        } finally {
            setSavingVitals(false)
        }
    }

    // Open Lab Request
    const handleOpenLab = (student) => {
        setSelectedLabStudent(student)
        setLabTest(COMMON_LAB_TESTS[0])
        setLabNote('')
        setLabPriority('normal')
        setShowLabModal(true)
    }

    // Submit Lab Request
    const handleSubmitLab = async (e) => {
        e.preventDefault()
        if (!selectedLabStudent || !labTest.trim()) return

        setSubmittingLab(true)
        try {
            const studentUid = await resolveStudentUid({
                studentUid: selectedLabStudent.id || selectedLabStudent.uid,
                studentNumber: selectedLabStudent.studentNumber,
                studentId: selectedLabStudent.studentId
            })

            const labRef = await addDoc(collection(db, 'labRequests'), {
                studentId: selectedLabStudent.studentNumber || selectedLabStudent.id || selectedLabStudent.studentId || '',
                studentUid: studentUid || selectedLabStudent.id || selectedLabStudent.studentId || '',
                studentName: selectedLabStudent.fullName || selectedLabStudent.studentName || 'Student',
                studentNumber: selectedLabStudent.studentNumber || '',
                testType: labTest.trim(),
                testName: labTest.trim(),
                notes: labNote.trim(),
                priority: labPriority,
                status: 'pending',
                nurseId: currentUser?.uid || '',
                requestedBy: currentUser?.displayName || currentUser?.email || 'Nurse',
                requestedAt: new Date().toISOString(),
                createdAt: new Date().toISOString()
            })

            await createLabRequestNotification({
                studentUid,
                studentNumber: selectedLabStudent.studentNumber,
                studentId: selectedLabStudent.studentId,
                studentName: selectedLabStudent.fullName || selectedLabStudent.studentName,
                doctorName: currentUser?.displayName || 'Nurse',
                testName: labTest.trim(),
                requestId: labRef.id
            })

            setAlertMessage({
                type: 'success',
                text: `🔬 Lab test order "${labTest}" submitted for ${selectedLabStudent.fullName || selectedLabStudent.studentName}. Student and lab notified.`
            })
            setShowLabModal(false)
        } catch (err) {
            console.error('Lab order error:', err)
            window.alert('Failed to submit lab order: ' + err.message)
        } finally {
            setSubmittingLab(false)
        }
    }

    // Open Prescription
    const handleOpenRx = (student) => {
        setSelectedRxStudent(student)
        setRxDiagnosis('')
        setRxInstructions('Take medication after meals as directed.')
        setRxMedicines([
            { name: 'Paracetamol 500mg', dosage: '1g', frequency: 'TID (3x daily)', duration: '3 days' }
        ])
        setShowRxModal(true)
    }

    const handleAddMedicineRow = () => {
        setRxMedicines(prev => [
            ...prev,
            { name: '', dosage: '500mg', frequency: 'TID', duration: '3 days' }
        ])
    }

    const handleRemoveMedicineRow = (index) => {
        setRxMedicines(prev => prev.filter((_, i) => i !== index))
    }

    // Submit Prescription
    const handleSubmitRx = async (e) => {
        e.preventDefault()
        if (!selectedRxStudent) return

        if (!rxDiagnosis.trim()) {
            window.alert('Please enter a clinical diagnosis or indication.')
            return
        }

        const validMeds = rxMedicines.filter(m => m.name.trim() !== '')
        if (validMeds.length === 0) {
            window.alert('Please specify at least one medication.')
            return
        }

        setSubmittingRx(true)
        try {
            const studentId = selectedRxStudent.id || selectedRxStudent.studentId
            const studentName = selectedRxStudent.fullName || selectedRxStudent.studentName
            const studentNumber = selectedRxStudent.studentNumber || ''

            const rxDoc = {
                patientId: studentId,
                patientName: studentName,
                studentNumber: studentNumber,
                studentId: studentId,
                diagnosis: rxDiagnosis.trim(),
                instructions: rxInstructions.trim(),
                medicines: validMeds,
                status: 'active',
                nurseId: currentUser?.uid || '',
                doctorId: currentUser?.uid || '', // fulfills firestore rules fallback
                prescribedByName: currentUser?.displayName || currentUser?.email || 'Nurse Practitioner',
                doctorName: currentUser?.displayName || currentUser?.email || 'Nurse Practitioner',
                prescriptionDate: new Date().toISOString().split('T')[0],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            }

            await addDoc(collection(db, 'prescriptions'), rxDoc)

            setAlertMessage({
                type: 'success',
                text: `💊 Prescription created for ${studentName}. Sent to Pharmacy dispensing queue.`
            })
            setShowRxModal(false)
        } catch (err) {
            console.error('Prescription error:', err)
            window.alert('Failed to save prescription: ' + err.message)
        } finally {
            setSubmittingRx(false)
        }
    }

    // Mark served
    const markServed = async (entry) => {
        try {
            await updateDoc(doc(db, 'studentQueue', entry.id), {
                status: 'served',
                servedAt: new Date().toISOString(),
                servedBy: currentUser?.displayName || currentUser?.email || 'Nurse'
            })

            // If linked appointment exists, complete it
            if (entry.appointmentId) {
                await updateDoc(doc(db, 'appointments', entry.appointmentId), {
                    status: 'completed',
                    completedAt: new Date().toISOString()
                }).catch(() => {})
            }
        } catch (e) {
            console.error('Mark served error:', e)
        }
    }

    return (
        <div className="min-h-screen bg-slate-50 pb-24 md:pb-8">
            {/* Header Banner */}
            <div className="mb-0 overflow-hidden border-b border-slate-200">
                <div
                    className="relative h-32 md:h-24"
                    style={{ backgroundImage: "url('/images/unzaclinicposter.jpg')", backgroundSize: 'cover', backgroundPosition: 'center' }}
                >
                    <div className="absolute inset-0 bg-black/50" />
                    <div className="relative z-10 flex h-full items-center gap-3 px-4 sm:px-6">
                        <Link to="/nurse" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white backdrop-blur-sm transition hover:bg-white/25">
                            <FaArrowLeft className="h-4 w-4" />
                        </Link>
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
                            <FaHashtag className="h-5 w-5 text-white" />
                        </div>
                        <div>
                            <h1 className="text-lg font-bold text-white sm:text-xl">Clinical Triage & Queue</h1>
                            <p className="text-xs text-white/80">Record vitals · Triage to doctor · Order labs & prescriptions</p>
                        </div>
                        <div className="ml-auto flex items-center gap-1.5 rounded-full bg-cyan-500/20 px-3 py-1 text-xs font-semibold text-cyan-300 backdrop-blur-sm">
                            <span className="relative flex h-2 w-2">
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
                                <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400" />
                            </span>
                            LIVE
                        </div>
                    </div>
                </div>
            </div>

            <div className="mx-auto max-w-4xl space-y-4 px-4 pt-4 sm:px-6">
                {/* Alert feedback */}
                {alertMessage && (
                    <div className={`flex items-center justify-between rounded-2xl border p-3.5 text-sm font-medium ${
                        alertMessage.type === 'success'
                            ? 'border-cyan-200 bg-cyan-50 text-cyan-800'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}>
                        <span>{alertMessage.text}</span>
                        <button onClick={() => setAlertMessage(null)} className="text-xs font-bold hover:underline ml-3">
                            Dismiss
                        </button>
                    </div>
                )}

                {/* Queue Stats Bar */}
                <div className="grid grid-cols-3 gap-3">
                    {[
                        { label: 'Waiting for Doctor', value: waiting.length, color: 'text-amber-600' },
                        { label: 'Served Today', value: served.length, color: 'text-cyan-600' },
                        { label: 'Total Triaged', value: queue.length, color: 'text-slate-800' },
                    ].map(s => (
                        <div key={s.label} className="rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-xs">
                            <div className={`text-2xl font-black ${s.color}`}>{s.value}</div>
                            <div className="text-[11px] font-semibold text-slate-500">{s.label}</div>
                        </div>
                    ))}
                </div>

                {/* Patient Search Card */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-3">
                        <div>
                            <h2 className="text-sm font-bold text-slate-900">Student Intake & Clinical Lookup</h2>
                            <p className="text-xs text-slate-500">Search any registered student by student ID number or email to record vitals and triage</p>
                        </div>
                    </div>

                    <div className="flex gap-2">
                        <div className="relative flex-1">
                            <FaMagnifyingGlass className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Enter student ID number (e.g. 2021001234) or email…"
                                value={searchNumber}
                                onChange={e => { setSearchNumber(e.target.value); setFoundStudent(null); setSearchError('') }}
                                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                                className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-4 text-base text-slate-800 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                            />
                        </div>
                        <button
                            onClick={handleSearch}
                            disabled={searching || !searchNumber.trim()}
                            className="flex h-12 items-center gap-2 rounded-xl bg-cyan-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-cyan-700 active:scale-[0.98] disabled:opacity-50"
                        >
                            {searching ? <FaSpinner className="h-4 w-4 animate-spin" /> : <FaMagnifyingGlass className="h-4 w-4" />}
                            <span>Search</span>
                        </button>
                    </div>

                    {searchError && (
                        <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                            <FaTriangleExclamation className="h-4 w-4 shrink-0" />
                            {searchError}
                        </div>
                    )}

                    {/* Found Student Action Card */}
                    {foundStudent && (
                        <div className="mt-4 rounded-2xl border border-cyan-200 bg-cyan-50/70 p-4 animate-fadeIn">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-cyan-200/60 pb-3">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-extrabold text-base text-slate-900">{foundStudent.fullName}</span>
                                        <span className="rounded-full bg-cyan-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                            Registered Student
                                        </span>
                                    </div>
                                    <div className="text-xs text-slate-600 mt-0.5 flex flex-wrap gap-x-3">
                                        <span>ID: <strong>{foundStudent.studentNumber || '—'}</strong></span>
                                        <span>Email: {foundStudent.email || '—'}</span>
                                        {foundStudent.programme && <span>Prog: {foundStudent.programme}</span>}
                                    </div>
                                </div>
                                <button
                                    onClick={() => setHistoryStudent(foundStudent)}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300 bg-white px-3 py-2 text-xs font-bold text-cyan-700 shadow-xs hover:bg-cyan-50 transition"
                                >
                                    <FaBookMedical className="h-3.5 w-3.5 text-cyan-600" />
                                    <span>Medical Record Book</span>
                                </button>
                            </div>

                            {/* 3 Clinical Actions */}
                            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <button
                                    onClick={() => handleOpenVitalsModal(foundStudent)}
                                    className="flex items-center justify-center gap-2 rounded-xl bg-cyan-700 py-3 px-3 text-xs font-bold text-white shadow-sm hover:bg-cyan-800 active:scale-98 transition"
                                >
                                    <FaHeartPulse className="h-4 w-4 text-cyan-300" />
                                    <span>Record Vitals & Add to Queue</span>
                                </button>
                                <button
                                    onClick={() => handleOpenLab(foundStudent)}
                                    className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 px-3 text-xs font-bold text-white shadow-sm hover:bg-blue-700 active:scale-98 transition"
                                >
                                    <FaFlask className="h-4 w-4 text-blue-200" />
                                    <span>Order Lab Test</span>
                                </button>
                                <button
                                    onClick={() => handleOpenRx(foundStudent)}
                                    className="flex items-center justify-center gap-2 rounded-xl bg-cyan-600 py-3 px-3 text-xs font-bold text-white shadow-sm hover:bg-cyan-700 active:scale-98 transition"
                                >
                                    <FaPills className="h-4 w-4 text-cyan-200" />
                                    <span>Give Prescription</span>
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Active Live Queue List */}
                <div>
                    <div className="flex items-center justify-between mb-2">
                        <h2 className="text-sm font-bold text-slate-800">
                            Active Consultation Queue ({waiting.length} waiting)
                        </h2>
                        <span className="text-xs text-slate-400">Chronological ticket order</span>
                    </div>

                    {loadingQueue ? (
                        <div className="space-y-2">
                            {[...Array(3)].map((_, i) => (
                                <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-200" />
                            ))}
                        </div>
                    ) : waiting.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 bg-white py-12 text-center shadow-xs">
                            <FaHashtag className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                            <p className="text-sm font-semibold text-slate-600">No students in the queue right now</p>
                            <p className="text-xs text-slate-400 mt-1">Search any student above to record vitals and queue them for consultation</p>
                        </div>
                    ) : (
                        <div className="space-y-2.5">
                            {waiting.map(entry => {
                                const vitals = entry.vitals || null
                                return (
                                    <div key={entry.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-cyan-200 transition">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                                            <div className="flex items-center gap-3">
                                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-600 to-sky-600 text-base font-black text-white shadow-xs">
                                                    #{entry.queueNumber}
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-bold text-slate-900 text-sm sm:text-base">{entry.studentName || 'Student'}</span>
                                                        {entry.triagePriority === 'urgent' && (
                                                            <span className="rounded-full bg-rose-100 px-2 py-0.2 text-[10px] font-black uppercase text-rose-700">
                                                                Urgent
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-xs text-slate-500 flex flex-wrap gap-x-2">
                                                        <span>ID: <strong>{entry.studentNumber || '—'}</strong></span>
                                                        <span>·</span>
                                                        <span>Queued {timeAgo(entry.addedAt || entry.createdAt)} by {entry.addedBy || 'Nurse'}</span>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Action Buttons */}
                                            <div className="flex items-center gap-1.5 self-end sm:self-center">
                                                <button
                                                    onClick={() => setHistoryStudent({
                                                        id: entry.studentId,
                                                        studentId: entry.studentId,
                                                        studentNumber: entry.studentNumber,
                                                        fullName: entry.studentName
                                                    })}
                                                    className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                                                    title="View Medical Record Book"
                                                >
                                                    <FaBookMedical className="h-3.5 w-3.5 text-cyan-600" />
                                                    <span className="hidden sm:inline">Medical Book</span>
                                                </button>
                                                <button
                                                    onClick={() => handleOpenLab({
                                                        id: entry.studentId,
                                                        studentNumber: entry.studentNumber,
                                                        fullName: entry.studentName
                                                    })}
                                                    className="flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition"
                                                    title="Order Lab Test"
                                                >
                                                    <FaFlask className="h-3 w-3" />
                                                    <span className="hidden sm:inline">Lab</span>
                                                </button>
                                                <button
                                                    onClick={() => handleOpenRx({
                                                        id: entry.studentId,
                                                        studentNumber: entry.studentNumber,
                                                        fullName: entry.studentName
                                                    })}
                                                    className="flex items-center gap-1 rounded-xl border border-cyan-200 bg-cyan-50 px-2.5 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-100 transition"
                                                    title="Prescribe Medicine"
                                                >
                                                    <FaPills className="h-3 w-3" />
                                                    <span className="hidden sm:inline">Rx</span>
                                                </button>
                                                <button
                                                    onClick={() => markServed(entry)}
                                                    className="flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-cyan-700 transition active:scale-95 shadow-xs"
                                                >
                                                    <FaCircleCheck className="h-3.5 w-3.5" />
                                                    <span>Served</span>
                                                </button>
                                            </div>
                                        </div>

                                        {/* Vitals Summary Strip */}
                                        {vitals ? (
                                            <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-xs">
                                                <div className="rounded-xl bg-slate-50 p-1.5 text-center">
                                                    <span className="text-[10px] text-slate-400 block font-medium">BP</span>
                                                    <strong className="text-slate-800 text-xs">{vitals.bloodPressure || '—'} mmHg</strong>
                                                </div>
                                                <div className="rounded-xl bg-slate-50 p-1.5 text-center">
                                                    <span className="text-[10px] text-slate-400 block font-medium">Temp</span>
                                                    <strong className="text-slate-800 text-xs">{vitals.temperature || '—'} °C</strong>
                                                </div>
                                                <div className="rounded-xl bg-slate-50 p-1.5 text-center">
                                                    <span className="text-[10px] text-slate-400 block font-medium">Pulse</span>
                                                    <strong className="text-slate-800 text-xs">{vitals.pulse || '—'} bpm</strong>
                                                </div>
                                                <div className="rounded-xl bg-slate-50 p-1.5 text-center">
                                                    <span className="text-[10px] text-slate-400 block font-medium">SpO2</span>
                                                    <strong className="text-slate-800 text-xs">{vitals.spo2 || '—'} %</strong>
                                                </div>
                                                <div className="rounded-xl bg-slate-50 p-1.5 text-center col-span-2 sm:col-span-1">
                                                    <span className="text-[10px] text-slate-400 block font-medium">BMI</span>
                                                    <strong className="text-slate-800 text-xs">{vitals.bmi ? `${vitals.bmi}` : '—'}</strong>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="mt-2 text-xs text-slate-400 italic">No vitals attached.</div>
                                        )}

                                        {entry.chiefComplaint && (
                                            <div className="mt-2 text-xs text-slate-700 bg-amber-50/60 border border-amber-100 p-2 rounded-xl">
                                                <strong>Complaint / Triage Notes:</strong> {entry.chiefComplaint}
                                            </div>
                                        )}
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>

                {/* Served list accordion */}
                {served.length > 0 && (
                    <details className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
                        <summary className="cursor-pointer text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center justify-between">
                            <span>Completed / Served Patients Today ({served.length})</span>
                            <span className="text-[11px] text-cyan-600">Click to expand ▾</span>
                        </summary>
                        <div className="mt-3 space-y-2">
                            {served.map(entry => (
                                <div key={entry.id} className="flex items-center justify-between rounded-xl bg-slate-50 p-2.5 text-xs text-slate-600">
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold">#{entry.queueNumber}</span>
                                        <span className="font-semibold text-slate-900">{entry.studentName}</span>
                                        <span className="text-slate-400">({entry.studentNumber})</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-[11px] text-slate-400">Served by {entry.servedBy || 'Nurse'}</span>
                                        <button
                                            onClick={() => setHistoryStudent({
                                                id: entry.studentId,
                                                studentId: entry.studentId,
                                                studentNumber: entry.studentNumber,
                                                fullName: entry.studentName
                                            })}
                                            className="text-cyan-700 font-bold hover:underline"
                                        >
                                            Medical Book
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </details>
                )}
            </div>

            {/* MODAL 1: VITALS ENTRY MODAL (REQUIRED BEFORE QUEUEING) */}
            {showVitalsModal && foundStudent && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-4 backdrop-blur-sm animate-fadeIn">
                    <div className="relative max-h-[92vh] w-full max-w-xl rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col">
                        <div className="flex items-center justify-between border-b border-slate-200 bg-cyan-700 px-5 py-4 text-white">
                            <div className="flex items-center gap-2.5">
                                <FaHeartPulse className="h-5 w-5 text-cyan-300" />
                                <div>
                                    <h3 className="font-bold text-base">Record Patient Vitals & Queue</h3>
                                    <p className="text-xs text-cyan-100">Patient: {foundStudent.fullName} ({foundStudent.studentNumber || 'No ID'})</p>
                                </div>
                            </div>
                            <button onClick={() => setShowVitalsModal(false)} className="rounded-xl p-1.5 hover:bg-white/20 transition">
                                <FaXmark className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveVitalsAndQueue} className="flex-1 overflow-y-auto p-5 space-y-4">
                            <div className="rounded-xl bg-cyan-50 border border-cyan-200 p-3 text-xs text-cyan-800">
                                <strong>Mandatory Clinical Triage:</strong> Enter standard vital signs. These will be logged to the student's digital medical book and transmitted immediately to the attending doctor's queue.
                            </div>

                            {/* Blood Pressure & Temp */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Systolic BP (mmHg) *</label>
                                    <input
                                        type="number"
                                        required
                                        placeholder="120"
                                        value={vitalsData.systolic}
                                        onChange={e => setVitalsData({ ...vitalsData, systolic: e.target.value })}
                                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-semibold focus:border-cyan-500 focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Diastolic BP (mmHg) *</label>
                                    <input
                                        type="number"
                                        required
                                        placeholder="80"
                                        value={vitalsData.diastolic}
                                        onChange={e => setVitalsData({ ...vitalsData, diastolic: e.target.value })}
                                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-semibold focus:border-cyan-500 focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Temperature (°C) *</label>
                                    <input
                                        type="number"
                                        step="0.1"
                                        required
                                        placeholder="36.6"
                                        value={vitalsData.temperature}
                                        onChange={e => setVitalsData({ ...vitalsData, temperature: e.target.value })}
                                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-semibold focus:border-cyan-500 focus:outline-none"
                                    />
                                </div>
                            </div>

                            {/* Pulse, Resp Rate, SpO2 */}
                            <div className="grid grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Pulse (bpm) *</label>
                                    <input
                                        type="number"
                                        required
                                        placeholder="72"
                                        value={vitalsData.pulse}
                                        onChange={e => setVitalsData({ ...vitalsData, pulse: e.target.value })}
                                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-semibold focus:border-cyan-500 focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Resp Rate (/min)</label>
                                    <input
                                        type="number"
                                        placeholder="16"
                                        value={vitalsData.respiratoryRate}
                                        onChange={e => setVitalsData({ ...vitalsData, respiratoryRate: e.target.value })}
                                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-semibold focus:border-cyan-500 focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">SpO2 (%)</label>
                                    <input
                                        type="number"
                                        placeholder="98"
                                        value={vitalsData.spo2}
                                        onChange={e => setVitalsData({ ...vitalsData, spo2: e.target.value })}
                                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-semibold focus:border-cyan-500 focus:outline-none"
                                    />
                                </div>
                            </div>

                            {/* Weight, Height & BMI */}
                            <div className="grid grid-cols-3 gap-3 items-end">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Weight (kg)</label>
                                    <input
                                        type="number"
                                        step="0.5"
                                        placeholder="65"
                                        value={vitalsData.weight}
                                        onChange={e => setVitalsData({ ...vitalsData, weight: e.target.value })}
                                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-semibold focus:border-cyan-500 focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">Height (cm)</label>
                                    <input
                                        type="number"
                                        placeholder="170"
                                        value={vitalsData.height}
                                        onChange={e => setVitalsData({ ...vitalsData, height: e.target.value })}
                                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-semibold focus:border-cyan-500 focus:outline-none"
                                    />
                                </div>
                                <div className="rounded-xl bg-slate-100 p-2 text-center h-11 flex flex-col justify-center">
                                    <span className="text-[10px] text-slate-500 font-bold">Auto BMI</span>
                                    <span className="text-xs font-black text-slate-800">
                                        {calculatedBmi ? `${calculatedBmi.value} (${calculatedBmi.category})` : '—'}
                                    </span>
                                </div>
                            </div>

                            {/* Chief Complaint / Symptoms */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Chief Complaint & Triage Notes</label>
                                <textarea
                                    rows={2}
                                    placeholder="e.g. Complaining of severe headache and fever for 2 days. Alert and oriented."
                                    value={vitalsData.chiefComplaint}
                                    onChange={e => setVitalsData({ ...vitalsData, chiefComplaint: e.target.value })}
                                    className="w-full rounded-xl border border-slate-300 p-3 text-base focus:border-cyan-500 focus:outline-none"
                                />
                            </div>

                            {/* Triage Priority */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Triage Priority</label>
                                <div className="flex gap-2">
                                    {['normal', 'urgent', 'emergency'].map(p => (
                                        <button
                                            key={p}
                                            type="button"
                                            onClick={() => setVitalsData({ ...vitalsData, triagePriority: p })}
                                            className={`flex-1 py-2.5 rounded-xl text-xs font-bold uppercase transition ${
                                                vitalsData.triagePriority === p
                                                    ? p === 'emergency'
                                                        ? 'bg-rose-600 text-white'
                                                        : p === 'urgent'
                                                        ? 'bg-amber-500 text-white'
                                                        : 'bg-cyan-600 text-white'
                                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                            }`}
                                        >
                                            {p}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Footer Submit */}
                            <div className="flex gap-2 pt-2 border-t border-slate-100">
                                <button
                                    type="submit"
                                    disabled={savingVitals}
                                    className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-cyan-600 py-3 text-sm font-bold text-white shadow-md hover:bg-cyan-700 transition active:scale-98 disabled:opacity-50"
                                >
                                    {savingVitals ? <FaSpinner className="h-4 w-4 animate-spin" /> : <FaCheck className="h-4 w-4" />}
                                    <span>Save Vitals & Add to Queue</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowVitalsModal(false)}
                                    className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL 2: ORDER LAB REQUEST */}
            {showLabModal && selectedLabStudent && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-4 backdrop-blur-sm animate-fadeIn">
                    <div className="relative max-h-[90vh] w-full max-w-lg rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col">
                        <div className="flex items-center justify-between border-b border-slate-200 bg-blue-700 px-5 py-4 text-white">
                            <div className="flex items-center gap-2.5">
                                <FaFlask className="h-5 w-5 text-blue-200" />
                                <div>
                                    <h3 className="font-bold text-base">Order Laboratory Test</h3>
                                    <p className="text-xs text-blue-100">Patient: {selectedLabStudent.fullName || selectedLabStudent.studentName}</p>
                                </div>
                            </div>
                            <button onClick={() => setShowLabModal(false)} className="rounded-xl p-1.5 hover:bg-white/20 transition">
                                <FaXmark className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmitLab} className="p-5 space-y-4 overflow-y-auto">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Select Common Lab Investigation</label>
                                <select
                                    value={labTest}
                                    onChange={e => setLabTest(e.target.value)}
                                    className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium focus:border-blue-500 focus:outline-none"
                                >
                                    {COMMON_LAB_TESTS.map(t => (
                                        <option key={t} value={t}>{t}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Or Custom Test Name</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Serum Creatinine, CD4 Count, COVID-19 PCR…"
                                    value={labTest}
                                    onChange={e => setLabTest(e.target.value)}
                                    className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base focus:border-blue-500 focus:outline-none"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Clinical Indication / Instructions</label>
                                <textarea
                                    rows={2}
                                    placeholder="e.g. Rule out Malaria parasites; patient presenting with high-grade fever and rigors."
                                    value={labNote}
                                    onChange={e => setLabNote(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 p-3 text-base focus:border-blue-500 focus:outline-none"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Priority</label>
                                <div className="flex gap-2">
                                    {['routine', 'urgent', 'stat'].map(p => (
                                        <button
                                            key={p}
                                            type="button"
                                            onClick={() => setLabPriority(p)}
                                            className={`flex-1 py-2.5 rounded-xl text-xs font-bold uppercase transition ${
                                                labPriority === p ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                                            }`}
                                        >
                                            {p}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="flex gap-2 pt-2 border-t border-slate-100">
                                <button
                                    type="submit"
                                    disabled={submittingLab}
                                    className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-md hover:bg-blue-700 transition disabled:opacity-50"
                                >
                                    {submittingLab ? <FaSpinner className="h-4 w-4 animate-spin" /> : <FaFlask className="h-4 w-4" />}
                                    <span>Send to Laboratory</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowLabModal(false)}
                                    className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600"
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL 3: PRESCRIBE MEDICATION */}
            {showRxModal && selectedRxStudent && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-4 backdrop-blur-sm animate-fadeIn">
                    <div className="relative max-h-[92vh] w-full max-w-2xl rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col">
                        <div className="flex items-center justify-between border-b border-slate-200 bg-cyan-700 px-5 py-4 text-white">
                            <div className="flex items-center gap-2.5">
                                <FaPills className="h-5 w-5 text-cyan-200" />
                                <div>
                                    <h3 className="font-bold text-base">Write Clinical Prescription</h3>
                                    <p className="text-xs text-cyan-100">Patient: {selectedRxStudent.fullName || selectedRxStudent.studentName}</p>
                                </div>
                            </div>
                            <button onClick={() => setShowRxModal(false)} className="rounded-xl p-1.5 hover:bg-white/20 transition">
                                <FaXmark className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmitRx} className="flex-1 overflow-y-auto p-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Clinical Diagnosis / Indication *</label>
                                <input
                                    type="text"
                                    required
                                    placeholder="e.g. Acute Upper Respiratory Tract Infection / Tension Headache"
                                    value={rxDiagnosis}
                                    onChange={e => setRxDiagnosis(e.target.value)}
                                    className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base focus:border-cyan-500 focus:outline-none"
                                />
                            </div>

                            {/* Medicines List */}
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="text-xs font-bold text-slate-700">Prescribed Medications</label>
                                    <button
                                        type="button"
                                        onClick={handleAddMedicineRow}
                                        className="inline-flex items-center gap-1 text-xs font-bold text-cyan-700 hover:underline"
                                    >
                                        <FaPlus className="h-3 w-3" />
                                        <span>Add Another Medicine</span>
                                    </button>
                                </div>

                                <div className="space-y-3">
                                    {rxMedicines.map((med, index) => (
                                        <div key={index} className="rounded-2xl border border-cyan-100 bg-cyan-50/40 p-3 space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-bold text-cyan-900">Drug #{index + 1}</span>
                                                {rxMedicines.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveMedicineRow(index)}
                                                        className="text-rose-600 text-xs hover:text-rose-800"
                                                    >
                                                        <FaTrash className="h-3.5 w-3.5" />
                                                    </button>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                <div>
                                                    <label className="text-[10px] text-slate-500 font-semibold block">Medicine Name</label>
                                                    <input
                                                        type="text"
                                                        placeholder="e.g. Amoxicillin 500mg"
                                                        value={med.name}
                                                        onChange={e => {
                                                            const updated = [...rxMedicines]
                                                            updated[index].name = e.target.value
                                                            setRxMedicines(updated)
                                                        }}
                                                        className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm focus:border-cyan-500 focus:outline-none"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-[10px] text-slate-500 font-semibold block">Common Selection</label>
                                                    <select
                                                        onChange={e => {
                                                            const selected = COMMON_MEDICINES.find(m => m.name === e.target.value)
                                                            if (selected) {
                                                                const updated = [...rxMedicines]
                                                                updated[index].name = selected.name
                                                                updated[index].dosage = selected.defaultDosage
                                                                updated[index].frequency = selected.defaultFreq
                                                                updated[index].duration = selected.defaultDuration
                                                                setRxMedicines(updated)
                                                            }
                                                        }}
                                                        className="h-10 w-full rounded-xl border border-slate-300 bg-white px-2 text-xs focus:border-cyan-500 focus:outline-none"
                                                    >
                                                        <option value="">Quick select from Formulary…</option>
                                                        {COMMON_MEDICINES.map(m => (
                                                            <option key={m.name} value={m.name}>{m.name}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-3 gap-2">
                                                <div>
                                                    <label className="text-[10px] text-slate-500 font-semibold block">Dosage</label>
                                                    <input
                                                        type="text"
                                                        placeholder="500mg"
                                                        value={med.dosage}
                                                        onChange={e => {
                                                            const updated = [...rxMedicines]
                                                            updated[index].dosage = e.target.value
                                                            setRxMedicines(updated)
                                                        }}
                                                        className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs focus:border-cyan-500 focus:outline-none"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-[10px] text-slate-500 font-semibold block">Frequency</label>
                                                    <input
                                                        type="text"
                                                        placeholder="TID"
                                                        value={med.frequency}
                                                        onChange={e => {
                                                            const updated = [...rxMedicines]
                                                            updated[index].frequency = e.target.value
                                                            setRxMedicines(updated)
                                                        }}
                                                        className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs focus:border-cyan-500 focus:outline-none"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-[10px] text-slate-500 font-semibold block">Duration</label>
                                                    <input
                                                        type="text"
                                                        placeholder="5 days"
                                                        value={med.duration}
                                                        onChange={e => {
                                                            const updated = [...rxMedicines]
                                                            updated[index].duration = e.target.value
                                                            setRxMedicines(updated)
                                                        }}
                                                        className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs focus:border-cyan-500 focus:outline-none"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Patient Instructions / Dispensing Advice</label>
                                <textarea
                                    rows={2}
                                    placeholder="Take with meals. Complete entire antibiotic course."
                                    value={rxInstructions}
                                    onChange={e => setRxInstructions(e.target.value)}
                                    className="w-full rounded-xl border border-slate-300 p-3 text-base focus:border-cyan-500 focus:outline-none"
                                />
                            </div>

                            <div className="flex gap-2 pt-2 border-t border-slate-100">
                                <button
                                    type="submit"
                                    disabled={submittingRx}
                                    className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-cyan-600 py-3 text-sm font-bold text-white shadow-md hover:bg-cyan-700 transition disabled:opacity-50"
                                >
                                    {submittingRx ? <FaSpinner className="h-4 w-4 animate-spin" /> : <FaPills className="h-4 w-4" />}
                                    <span>Sign & Send to Pharmacy</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowRxModal(false)}
                                    className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600"
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* DIGITAL MEDICAL HISTORY BOOK MODAL */}
            <MedicalHistoryModal
                isOpen={!!historyStudent}
                student={historyStudent}
                onClose={() => setHistoryStudent(null)}
                onOrderLab={handleOpenLab}
                onPrescribe={handleOpenRx}
            />
        </div>
    )
}
