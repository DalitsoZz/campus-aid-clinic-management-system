import { useState, useEffect } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore'
import { db } from '../../../firebase/config'
import {
    FaBookMedical, FaHeartPulse, FaStethoscope, FaPills,
    FaFlask, FaArrowLeft, FaPrint, FaClock,
    FaTriangleExclamation, FaCircleCheck, FaWeightScale, FaThermometer,
    FaArrowTrendUp, FaUserCheck
} from 'react-icons/fa6'

export default function MedicalHistoryPage() {
    const { studentId } = useParams()
    const navigate = useNavigate()
    const [activeTab, setActiveTab] = useState('summary')
    const [loading, setLoading] = useState(true)
    const [vitalsList, setVitalsList] = useState([])
    const [consultationsList, setConsultationsList] = useState([])
    const [prescriptionsList, setPrescriptionsList] = useState([])
    const [labRequestsList, setLabRequestsList] = useState([])
    const [student, setStudent] = useState(null)

    useEffect(() => {
        if (!studentId) return

        let isMounted = true
        setLoading(true)

        const fetchHistory = async () => {
            try {
                // Fetch student data
                const studentDoc = await getDocs(query(collection(db, 'studentData'), where('uid', '==', studentId)))
                if (!studentDoc.empty) {
                    setStudent({ id: studentId, ...studentDoc.docs[0].data() })
                } else {
                    // Fallback to minimal student info
                    setStudent({ id: studentId, fullName: 'Student', studentNumber: '—' })
                }

                // 1. Fetch Vitals
                const vitalsPromises = [
                    getDocs(query(collection(db, 'vitalSigns'), where('studentId', '==', studentId)))
                ]
                const vitalsSnaps = await Promise.all(vitalsPromises)
                const vitalsMap = new Map()
                vitalsSnaps.forEach(snap => {
                    snap.docs.forEach(d => vitalsMap.set(d.id, { id: d.id, ...d.data() }))
                })
                const vitals = Array.from(vitalsMap.values()).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))

                // 2. Fetch Consultations / Appointments
                const consultPromises = [
                    getDocs(query(collection(db, 'appointments'), where('createdBy', '==', studentId))),
                    getDocs(query(collection(db, 'appointments'), where('studentId', '==', studentId)))
                ]
                const consultSnaps = await Promise.all(consultPromises)
                const consultMap = new Map()
                consultSnaps.forEach(snap => {
                    snap.docs.forEach(d => consultMap.set(d.id, { id: d.id, ...d.data() }))
                })
                const consults = Array.from(consultMap.values()).sort((a, b) => new Date(b.createdAt || b.appointmentDate || 0) - new Date(a.createdAt || a.appointmentDate || 0))

                // 3. Fetch Prescriptions
                const rxPromises = [
                    getDocs(query(collection(db, 'prescriptions'), where('patientId', '==', studentId)))
                ]
                const rxSnaps = await Promise.all(rxPromises)
                const rxMap = new Map()
                rxSnaps.forEach(snap => {
                    snap.docs.forEach(d => rxMap.set(d.id, { id: d.id, ...d.data() }))
                })
                const rxs = Array.from(rxMap.values()).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))

                // 4. Fetch Lab Requests
                const labPromises = [
                    getDocs(query(collection(db, 'labRequests'), where('studentId', '==', studentId))),
                    getDocs(query(collection(db, 'labRequests'), where('studentUid', '==', studentId)))
                ]
                const labSnaps = await Promise.all(labPromises)
                const labMap = new Map()
                labSnaps.forEach(snap => {
                    snap.docs.forEach(d => labMap.set(d.id, { id: d.id, ...d.data() }))
                })
                const labs = Array.from(labMap.values()).sort((a, b) => new Date(b.createdAt || b.requestedAt || 0) - new Date(a.createdAt || a.requestedAt || 0))

                if (isMounted) {
                    setVitalsList(vitals)
                    setConsultationsList(consults)
                    setPrescriptionsList(rxs)
                    setLabRequestsList(labs)
                    setLoading(false)
                }
            } catch (err) {
                console.error('Error fetching medical history:', err)
                if (isMounted) setLoading(false)
            }
        }

        fetchHistory()

        return () => { isMounted = false }
    }, [studentId])

    const latestVitals = vitalsList[0] || null

    const handlePrint = () => {
        window.print()
    }

    if (!studentId) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <div className="text-center">
                    <p className="text-slate-500">No student ID provided</p>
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
                                <FaArrowLeft className="h-4 w-4" />
                                <span>Back</span>
                            </Link>
                            <div className="flex items-center gap-3">
                                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-600 to-sky-600 text-white">
                                    <FaBookMedical className="h-5 w-5" />
                                </div>
                                <div>
                                    <h1 className="text-lg sm:text-xl font-bold text-slate-900">Digital Medical History Book</h1>
                                    <p className="text-xs text-slate-500">
                                        Patient: <strong className="text-slate-700">{student?.fullName || 'Student'}</strong> ({student?.studentNumber || '—'})
                                    </p>
                                </div>
                            </div>
                        </div>
                        <button
                            onClick={handlePrint}
                            className="hidden sm:flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3 py-2 text-xs font-semibold text-white hover:bg-cyan-700 transition"
                        >
                            <FaPrint className="h-3.5 w-3.5" />
                            <span>Print</span>
                        </button>
                    </div>
                </div>
            </header>

            {/* Patient Badge Bar */}
            <div className="mx-auto max-w-6xl px-4 sm:px-6 py-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
                    <div>
                        <span className="text-slate-400">Programme: </span>
                        <span className="font-semibold text-slate-700">{student?.programme || student?.department || 'Undergraduate'}</span>
                    </div>
                    <div>
                        <span className="text-slate-400">Email: </span>
                        <span className="font-semibold text-slate-700 truncate block sm:inline">{student?.email || '—'}</span>
                    </div>
                    <div>
                        <span className="text-slate-400">Phone: </span>
                        <span className="font-semibold text-slate-700">{student?.phone || student?.phoneNumber || '—'}</span>
                    </div>
                    <div>
                        <span className="text-slate-400">Emergency: </span>
                        <span className="font-semibold text-rose-700">
                            {student?.emergencyContact?.name ? `${student.emergencyContact.name} (${student.emergencyContact.phone || ''})` : 'Not recorded'}
                        </span>
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
                <div className="flex overflow-x-auto border-b border-slate-200 bg-white rounded-t-2xl no-scrollbar">
                    {[
                        { id: 'summary', label: 'Clinical Summary', icon: FaUserCheck, count: null },
                        { id: 'vitals', label: 'Vital Signs', icon: FaHeartPulse, count: vitalsList.length },
                        { id: 'consultations', label: 'Visits & Consultations', icon: FaStethoscope, count: consultationsList.length },
                        { id: 'prescriptions', label: 'Prescriptions', icon: FaPills, count: prescriptionsList.length },
                        { id: 'labs', label: 'Lab Tests', icon: FaFlask, count: labRequestsList.length },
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
                                <Icon className="h-3.5 w-3.5" />
                                <span>{tab.label}</span>
                                {tab.count !== null && (
                                    <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                                        active ? 'bg-cyan-100 text-cyan-800' : 'bg-slate-100 text-slate-600'
                                    }`}>
                                        {tab.count}
                                    </span>
                                )}
                            </button>
                        )
                    })}
                </div>
            </div>

            {/* Body Content */}
            <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6">
                <div className="bg-white rounded-b-2xl rounded-tr-2xl border border-t-0 border-slate-200 p-6 min-h-[500px]">
                    {loading ? (
                        <div className="space-y-4 py-8">
                            {[...Array(4)].map((_, i) => (
                                <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200" />
                            ))}
                        </div>
                    ) : (
                        <>
                            {/* TAB: SUMMARY */}
                            {activeTab === 'summary' && (
                                <div className="space-y-6">
                                    {/* Latest Vitals Snapshot */}
                                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
                                        <div className="flex items-center justify-between mb-4">
                                            <div className="flex items-center gap-2">
                                                <FaHeartPulse className="h-5 w-5 text-rose-600" />
                                                <h3 className="font-bold text-slate-800 text-base">Latest Recorded Vitals</h3>
                                            </div>
                                            {latestVitals && (
                                                <span className="text-xs text-slate-500">
                                                    Recorded: {new Date(latestVitals.createdAt).toLocaleString()} by {latestVitals.recordedBy || 'Nurse'}
                                                </span>
                                            )}
                                        </div>
                                        {latestVitals ? (
                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                                <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-4 text-center">
                                                    <span className="text-xs text-slate-500 font-medium block">Blood Pressure</span>
                                                    <span className="text-lg font-extrabold text-rose-700">
                                                        {latestVitals.bloodPressure || `${latestVitals.systolic || '—'}/${latestVitals.diastolic || '—'}`} mmHg
                                                    </span>
                                                </div>
                                                <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-4 text-center">
                                                    <span className="text-xs text-slate-500 font-medium block">Temperature</span>
                                                    <span className="text-lg font-extrabold text-amber-700">
                                                        {latestVitals.temperature || '—'} °C
                                                    </span>
                                                </div>
                                                <div className="rounded-xl border border-cyan-100 bg-cyan-50/50 p-4 text-center">
                                                    <span className="text-xs text-slate-500 font-medium block">Pulse / Heart Rate</span>
                                                    <span className="text-lg font-extrabold text-cyan-700">
                                                        {latestVitals.pulse || latestVitals.heartRate || '—'} bpm
                                                    </span>
                                                </div>
                                                <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 text-center">
                                                    <span className="text-xs text-slate-500 font-medium block">Oxygen Sat (SpO2)</span>
                                                    <span className="text-lg font-extrabold text-blue-700">
                                                        {latestVitals.spo2 || latestVitals.oxygenSaturation || '—'} %
                                                    </span>
                                                </div>
                                                {(latestVitals.weight || latestVitals.height) && (
                                                    <div className="col-span-2 sm:col-span-4 rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-between text-sm text-slate-700">
                                                        <span><strong>Weight:</strong> {latestVitals.weight || '—'} kg</span>
                                                        <span><strong>Height:</strong> {latestVitals.height || '—'} cm</span>
                                                        <span><strong>BMI:</strong> {latestVitals.bmi || '—'} ({latestVitals.bmiCategory || 'Normal'})</span>
                                                        {latestVitals.bloodSugar && <span><strong>Blood Sugar:</strong> {latestVitals.bloodSugar} mmol/L</span>}
                                                    </div>
                                                )}
                                                {latestVitals.notes && (
                                                    <div className="col-span-2 sm:col-span-4 rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
                                                        <strong>Triage / Nurse Notes:</strong> {latestVitals.notes}
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="py-8 text-center text-sm text-slate-400">
                                                No vital signs recorded yet for this student.
                                            </div>
                                        )}
                                    </div>

                                    {/* Recent Clinical Timeline */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                        {/* Recent Consultations */}
                                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
                                            <div className="flex items-center justify-between mb-3">
                                                <h4 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                                                    <FaStethoscope className="text-cyan-600" /> Recent Consultations ({consultationsList.length})
                                                </h4>
                                                <button onClick={() => setActiveTab('consultations')} className="text-xs font-semibold text-cyan-700 hover:underline">
                                                    View all
                                                </button>
                                            </div>
                                            {consultationsList.length === 0 ? (
                                                <p className="text-sm text-slate-400 py-4">No consultations logged.</p>
                                            ) : (
                                                <div className="space-y-3">
                                                    {consultationsList.slice(0, 3).map(c => (
                                                        <div key={c.id} className="rounded-xl border border-slate-100 bg-white p-3 text-sm">
                                                            <div className="flex justify-between font-semibold text-slate-800">
                                                                <span>{c.appointmentType || 'Consultation'}</span>
                                                                <span className="text-xs text-slate-500">{new Date(c.createdAt || c.appointmentDate).toLocaleDateString()}</span>
                                                            </div>
                                                            <p className="text-slate-600 text-xs mt-1 line-clamp-1">{c.symptoms || c.reason || 'General checkup'}</p>
                                                            <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                                                                <span>Clinician: {c.doctorName || 'Assigned Doctor'}</span>
                                                                <span className="font-semibold text-cyan-700 capitalize">{c.status || 'pending'}</span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        {/* Recent Prescriptions */}
                                        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
                                            <div className="flex items-center justify-between mb-3">
                                                <h4 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                                                    <FaPills className="text-cyan-600" /> Recent Medications ({prescriptionsList.length})
                                                </h4>
                                                <button onClick={() => setActiveTab('prescriptions')} className="text-xs font-semibold text-cyan-700 hover:underline">
                                                    View all
                                                </button>
                                            </div>
                                            {prescriptionsList.length === 0 ? (
                                                <p className="text-sm text-slate-400 py-4">No prescriptions on record.</p>
                                            ) : (
                                                <div className="space-y-3">
                                                    {prescriptionsList.slice(0, 3).map(p => (
                                                        <div key={p.id} className="rounded-xl border border-slate-100 bg-white p-3 text-sm">
                                                            <div className="flex justify-between font-semibold text-slate-800">
                                                                <span>{p.diagnosis || 'Prescription'}</span>
                                                                <span className="text-xs text-slate-500">{new Date(p.createdAt || p.prescriptionDate).toLocaleDateString()}</span>
                                                            </div>
                                                            <div className="mt-2 flex flex-wrap gap-1">
                                                                {(p.medicines || []).map((m, idx) => (
                                                                    <span key={idx} className="rounded-md bg-cyan-100 px-2 py-0.5 text-xs font-bold text-cyan-800">
                                                                        {m.name || m.medicineName} ({m.dosage || ''})
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* TAB: VITALS */}
                            {activeTab === 'vitals' && (
                                <div className="space-y-4">
                                    {vitalsList.length === 0 ? (
                                        <div className="py-16 text-center text-sm text-slate-400">
                                            No vital signs recorded for this patient yet.
                                        </div>
                                    ) : (
                                        vitalsList.map((v, idx) => (
                                            <div key={v.id || idx} className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
                                                <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
                                                    <div className="flex items-center gap-2">
                                                        <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-xs font-bold text-cyan-800">
                                                            Visit #{vitalsList.length - idx}
                                                        </span>
                                                        <span className="text-sm text-slate-500">
                                                            {new Date(v.createdAt).toLocaleString()}
                                                        </span>
                                                    </div>
                                                    <span className="text-sm text-slate-500">
                                                        Logged by: <strong className="text-slate-700">{v.recordedBy || 'Nurse'}</strong>
                                                    </span>
                                                </div>
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                                                    <div className="p-3 rounded-xl bg-white">
                                                        <span className="text-xs text-slate-400 block">Blood Pressure</span>
                                                        <strong className="text-slate-800 text-base">
                                                            {v.bloodPressure || (v.systolic ? `${v.systolic}/${v.diastolic}` : '—')} mmHg
                                                        </strong>
                                                    </div>
                                                    <div className="p-3 rounded-xl bg-white">
                                                        <span className="text-xs text-slate-400 block">Temperature</span>
                                                        <strong className="text-slate-800 text-base">{v.temperature ? `${v.temperature} °C` : '—'}</strong>
                                                    </div>
                                                    <div className="p-3 rounded-xl bg-white">
                                                        <span className="text-xs text-slate-400 block">Pulse / Heart Rate</span>
                                                        <strong className="text-slate-800 text-base">{v.pulse || v.heartRate ? `${v.pulse || v.heartRate} bpm` : '—'}</strong>
                                                    </div>
                                                    <div className="p-3 rounded-xl bg-white">
                                                        <span className="text-xs text-slate-400 block">Oxygen Sat (SpO2)</span>
                                                        <strong className="text-slate-800 text-base">{v.spo2 || v.oxygenSaturation ? `${v.spo2 || v.oxygenSaturation} %` : '—'}</strong>
                                                    </div>
                                                    <div className="p-3 rounded-xl bg-white">
                                                        <span className="text-xs text-slate-400 block">Resp. Rate</span>
                                                        <strong className="text-slate-800 text-base">{v.respiratoryRate ? `${v.respiratoryRate} /min` : '—'}</strong>
                                                    </div>
                                                    <div className="p-3 rounded-xl bg-white">
                                                        <span className="text-xs text-slate-400 block">Weight & Height</span>
                                                        <strong className="text-slate-800 text-base">{v.weight || '—'} kg / {v.height || '—'} cm</strong>
                                                    </div>
                                                    <div className="p-3 rounded-xl bg-white">
                                                        <span className="text-xs text-slate-400 block">BMI</span>
                                                        <strong className="text-slate-800 text-base">{v.bmi ? `${v.bmi} (${v.bmiCategory || ''})` : '—'}</strong>
                                                    </div>
                                                    <div className="p-3 rounded-xl bg-white">
                                                        <span className="text-xs text-slate-400 block">Blood Sugar</span>
                                                        <strong className="text-slate-800 text-base">{v.bloodSugar ? `${v.bloodSugar} mmol/L` : '—'}</strong>
                                                    </div>
                                                </div>
                                                {v.notes && (
                                                    <div className="mt-3 text-sm text-slate-600 bg-slate-100 p-3 rounded-xl border border-slate-200">
                                                        <span className="font-semibold text-slate-700">Triage Notes: </span>{v.notes}
                                                    </div>
                                                )}
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}

                            {/* TAB: CONSULTATIONS */}
                            {activeTab === 'consultations' && (
                                <div className="space-y-4">
                                    {consultationsList.length === 0 ? (
                                        <div className="py-16 text-center text-sm text-slate-400">
                                            No past consultations recorded for this student.
                                        </div>
                                    ) : (
                                        consultationsList.map(c => (
                                            <div key={c.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
                                                <div className="flex items-start justify-between">
                                                    <div>
                                                        <span className="font-bold text-slate-900 text-base">{c.appointmentType || 'Consultation'}</span>
                                                        <div className="text-sm text-slate-500 mt-1">
                                                            Date: {new Date(c.createdAt || c.appointmentDate).toLocaleString()} · Clinician: {c.doctorName || 'General Clinic'}
                                                        </div>
                                                    </div>
                                                    <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${
                                                        c.status === 'completed'
                                                            ? 'bg-cyan-100 text-cyan-800'
                                                            : c.status === 'in_progress' || c.status === 'accepted'
                                                            ? 'bg-blue-100 text-blue-800'
                                                            : 'bg-amber-100 text-amber-800'
                                                    }`}>
                                                        {c.status || 'submitted'}
                                                    </span>
                                                </div>
                                                <div className="mt-4 text-sm text-slate-700 space-y-2">
                                                    <p><strong>Chief Symptoms / Complaint:</strong> {c.symptoms || c.reason || 'None documented'}</p>
                                                    {c.diagnosis && <p><strong>Diagnosis:</strong> {c.diagnosis}</p>}
                                                    {c.notes && <p><strong>Doctor Notes:</strong> {c.notes}</p>}
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}

                            {/* TAB: PRESCRIPTIONS */}
                            {activeTab === 'prescriptions' && (
                                <div className="space-y-4">
                                    {prescriptionsList.length === 0 ? (
                                        <div className="py-16 text-center text-sm text-slate-400">
                                            No prescriptions found for this student.
                                        </div>
                                    ) : (
                                        prescriptionsList.map(p => (
                                            <div key={p.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
                                                <div className="flex items-start justify-between border-b border-slate-200 pb-3 mb-3">
                                                    <div>
                                                        <span className="font-bold text-slate-900 text-base">Diagnosis: {p.diagnosis || 'Clinical Prescription'}</span>
                                                        <div className="text-sm text-slate-400 mt-1">
                                                            Prescribed by {p.doctorName || p.prescribedByName || 'Clinician'} on {new Date(p.createdAt || p.prescriptionDate).toLocaleDateString()}
                                                        </div>
                                                    </div>
                                                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                                                        p.status === 'collected' || p.status === 'dispensed'
                                                            ? 'bg-cyan-100 text-cyan-800'
                                                            : 'bg-cyan-100 text-cyan-800'
                                                    }`}>
                                                        {p.status || 'active'}
                                                    </span>
                                                </div>
                                                <div className="space-y-2 mt-3">
                                                    {(p.medicines || []).map((m, idx) => (
                                                        <div key={idx} className="flex flex-wrap items-center justify-between rounded-xl bg-cyan-50/50 border border-cyan-100 px-4 py-3 text-sm">
                                                            <strong className="text-cyan-900">{m.name || m.medicineName}</strong>
                                                            <div className="text-slate-600 flex gap-3">
                                                                <span><strong>Dosage:</strong> {m.dosage}</span>
                                                                <span><strong>Frequency:</strong> {m.frequency}</span>
                                                                <span><strong>Duration:</strong> {m.duration}</span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                                {p.instructions && (
                                                    <p className="mt-3 text-sm text-slate-600">
                                                        <strong>Instructions:</strong> {p.instructions}
                                                    </p>
                                                )}
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}

                            {/* TAB: LAB TESTS */}
                            {activeTab === 'labs' && (
                                <div className="space-y-4">
                                    {labRequestsList.length === 0 ? (
                                        <div className="py-16 text-center text-sm text-slate-400">
                                            No lab test requests or reports for this student.
                                        </div>
                                    ) : (
                                        labRequestsList.map(l => (
                                            <div key={l.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
                                                <div className="flex items-start justify-between">
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <FaFlask className="h-5 w-5 text-blue-600" />
                                                            <span className="font-bold text-slate-900 text-base">
                                                                {l.testName || l.testType || 'Laboratory Test'}
                                                            </span>
                                                        </div>
                                                        <span className="text-sm text-slate-400 mt-1 block">
                                                            Requested by {l.doctorName || l.requestedBy || 'Clinician'} on {new Date(l.createdAt || l.requestedAt).toLocaleString()}
                                                        </span>
                                                    </div>
                                                    <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                                                        l.status === 'completed'
                                                            ? 'bg-cyan-100 text-cyan-800'
                                                            : l.status === 'in-progress'
                                                            ? 'bg-blue-100 text-blue-800'
                                                            : 'bg-amber-100 text-amber-800'
                                                    }`}>
                                                        {l.status || 'pending'}
                                                    </span>
                                                </div>
                                                {l.notes && (
                                                    <p className="mt-3 text-sm text-slate-600 bg-slate-100 p-3 rounded-xl">
                                                        <strong>Clinical Indication / Notes:</strong> {l.notes}
                                                    </p>
                                                )}
                                                {l.results && (
                                                    <div className="mt-3 text-sm text-cyan-900 bg-cyan-50 border border-cyan-200 p-4 rounded-xl">
                                                        <strong>Lab Results:</strong> {l.results}
                                                    </div>
                                                )}
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    )
}
