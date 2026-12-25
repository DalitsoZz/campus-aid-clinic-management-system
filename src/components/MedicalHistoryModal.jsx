import { useState, useEffect } from 'react'
import { collection, query, where, getDocs, orderBy } from 'firebase/firestore'
import { db } from '../firebase/config'
import {
    FaBookMedical, FaHeartPulse, FaStethoscope, FaPills,
    FaFlask, FaXmark, FaPrint, FaClock,
    FaTriangleExclamation, FaCircleCheck, FaWeightScale, FaThermometer,
    FaArrowTrendUp, FaUserCheck
} from 'react-icons/fa6'

export default function MedicalHistoryModal({ isOpen, onClose, student, onOrderLab, onPrescribe }) {
    const [activeTab, setActiveTab] = useState('summary')
    const [loading, setLoading] = useState(true)
    const [vitalsList, setVitalsList] = useState([])
    const [consultationsList, setConsultationsList] = useState([])
    const [prescriptionsList, setPrescriptionsList] = useState([])
    const [labRequestsList, setLabRequestsList] = useState([])

    useEffect(() => {
        if (!isOpen || !student) return

        let isMounted = true
        setLoading(true)

        const fetchHistory = async () => {
            const studentId = student.id || student.studentId || ''
            const studentNumber = student.studentNumber || ''
            const studentName = student.fullName || student.studentName || ''

            try {
                // 1. Fetch Vitals
                const vitalsPromises = []
                if (studentId) {
                    vitalsPromises.push(getDocs(query(collection(db, 'vitalSigns'), where('studentId', '==', studentId))))
                }
                if (studentNumber) {
                    vitalsPromises.push(getDocs(query(collection(db, 'vitalSigns'), where('studentNumber', '==', studentNumber))))
                }
                const vitalsSnaps = await Promise.all(vitalsPromises)
                const vitalsMap = new Map()
                vitalsSnaps.forEach(snap => {
                    snap.docs.forEach(d => vitalsMap.set(d.id, { id: d.id, ...d.data() }))
                })
                const vitals = Array.from(vitalsMap.values()).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))

                // 2. Fetch Consultations / Appointments
                const consultPromises = []
                if (studentNumber) {
                    consultPromises.push(getDocs(query(collection(db, 'appointments'), where('studentNumber', '==', studentNumber))))
                }
                if (studentId) {
                    consultPromises.push(getDocs(query(collection(db, 'appointments'), where('createdBy', '==', studentId))))
                    consultPromises.push(getDocs(query(collection(db, 'appointments'), where('studentId', '==', studentId))))
                }
                const consultSnaps = await Promise.all(consultPromises)
                const consultMap = new Map()
                consultSnaps.forEach(snap => {
                    snap.docs.forEach(d => consultMap.set(d.id, { id: d.id, ...d.data() }))
                })
                const consults = Array.from(consultMap.values()).sort((a, b) => new Date(b.createdAt || b.appointmentDate || 0) - new Date(a.createdAt || a.appointmentDate || 0))

                // 3. Fetch Prescriptions
                const rxPromises = []
                if (studentId) {
                    rxPromises.push(getDocs(query(collection(db, 'prescriptions'), where('patientId', '==', studentId))))
                }
                if (studentName) {
                    rxPromises.push(getDocs(query(collection(db, 'prescriptions'), where('patientName', '==', studentName))))
                }
                const rxSnaps = await Promise.all(rxPromises)
                const rxMap = new Map()
                rxSnaps.forEach(snap => {
                    snap.docs.forEach(d => rxMap.set(d.id, { id: d.id, ...d.data() }))
                })
                const rxs = Array.from(rxMap.values()).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))

                // 4. Fetch Lab Requests
                const labPromises = []
                if (studentNumber) {
                    labPromises.push(getDocs(query(collection(db, 'labRequests'), where('studentNumber', '==', studentNumber))))
                }
                if (studentId) {
                    labPromises.push(getDocs(query(collection(db, 'labRequests'), where('studentId', '==', studentId))))
                    labPromises.push(getDocs(query(collection(db, 'labRequests'), where('studentUid', '==', studentId))))
                }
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
    }, [isOpen, student])

    if (!isOpen || !student) return null

    const latestVitals = vitalsList[0] || null

    const handlePrint = () => {
        window.print()
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-2 sm:p-4 backdrop-blur-sm animate-fadeIn">
            <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-cyan-700 via-cyan-800 to-sky-800 px-5 py-4 text-white">
                    <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-md">
                            <FaBookMedical className="h-5 w-5 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-lg font-bold leading-tight">Digital Medical History Book</h2>
                                <span className="rounded-full bg-cyan-400/25 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-cyan-200">
                                    Official Record
                                </span>
                            </div>
                            <p className="text-xs text-white/80">
                                Patient: <strong className="text-white">{student.fullName || student.studentName}</strong> ({student.studentNumber || 'No ID'})
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handlePrint}
                            className="hidden sm:flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25 transition"
                            title="Print Medical Summary"
                        >
                            <FaPrint className="h-3.5 w-3.5" />
                            <span>Print</span>
                        </button>
                        <button
                            onClick={onClose}
                            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 transition active:scale-95"
                        >
                            <FaXmark className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* Patient Badge Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-xs">
                    <div>
                        <span className="text-slate-400">Programme: </span>
                        <span className="font-semibold text-slate-700">{student.programme || student.department || 'Undergraduate'}</span>
                    </div>
                    <div>
                        <span className="text-slate-400">Email: </span>
                        <span className="font-semibold text-slate-700 truncate block sm:inline">{student.email || '—'}</span>
                    </div>
                    <div>
                        <span className="text-slate-400">Phone: </span>
                        <span className="font-semibold text-slate-700">{student.phone || student.phoneNumber || '—'}</span>
                    </div>
                    <div>
                        <span className="text-slate-400">Emergency: </span>
                        <span className="font-semibold text-rose-700">
                            {student.emergencyContact?.name ? `${student.emergencyContact.name} (${student.emergencyContact.phone || ''})` : 'Not recorded'}
                        </span>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex overflow-x-auto border-b border-slate-200 bg-white px-5 no-scrollbar">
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
                                className={`flex items-center gap-2 border-b-2 px-3 py-3 text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                                    active
                                        ? 'border-cyan-600 text-cyan-700'
                                        : 'border-transparent text-slate-500 hover:text-slate-800'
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

                {/* Body Content */}
                <div className="flex-1 overflow-y-auto p-5 bg-slate-50/50">
                    {loading ? (
                        <div className="space-y-3 py-6">
                            {[...Array(4)].map((_, i) => (
                                <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-200" />
                            ))}
                        </div>
                    ) : (
                        <>
                            {/* TAB: SUMMARY */}
                            {activeTab === 'summary' && (
                                <div className="space-y-5">
                                    {/* Latest Vitals Snapshot */}
                                    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                                        <div className="flex items-center justify-between mb-3">
                                            <div className="flex items-center gap-2">
                                                <FaHeartPulse className="h-4 w-4 text-rose-600" />
                                                <h3 className="font-bold text-slate-800 text-sm">Latest Recorded Vitals</h3>
                                            </div>
                                            {latestVitals && (
                                                <span className="text-xs text-slate-400">
                                                    Recorded: {new Date(latestVitals.createdAt).toLocaleString()} by {latestVitals.recordedBy || 'Nurse'}
                                                </span>
                                            )}
                                        </div>
                                        {latestVitals ? (
                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                                <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-2.5 text-center">
                                                    <span className="text-[11px] text-slate-500 font-medium block">Blood Pressure</span>
                                                    <span className="text-base font-extrabold text-rose-700">
                                                        {latestVitals.bloodPressure || `${latestVitals.systolic || '—'}/${latestVitals.diastolic || '—'}`} mmHg
                                                    </span>
                                                </div>
                                                <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-2.5 text-center">
                                                    <span className="text-[11px] text-slate-500 font-medium block">Temperature</span>
                                                    <span className="text-base font-extrabold text-amber-700">
                                                        {latestVitals.temperature || '—'} °C
                                                    </span>
                                                </div>
                                                <div className="rounded-xl border border-cyan-100 bg-cyan-50/50 p-2.5 text-center">
                                                    <span className="text-[11px] text-slate-500 font-medium block">Pulse / Heart Rate</span>
                                                    <span className="text-base font-extrabold text-cyan-700">
                                                        {latestVitals.pulse || latestVitals.heartRate || '—'} bpm
                                                    </span>
                                                </div>
                                                <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-2.5 text-center">
                                                    <span className="text-[11px] text-slate-500 font-medium block">Oxygen Sat (SpO2)</span>
                                                    <span className="text-base font-extrabold text-blue-700">
                                                        {latestVitals.spo2 || latestVitals.oxygenSaturation || '—'} %
                                                    </span>
                                                </div>
                                                {(latestVitals.weight || latestVitals.height) && (
                                                    <div className="col-span-2 sm:col-span-4 rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex flex-wrap items-center justify-between text-xs text-slate-700">
                                                        <span><strong>Weight:</strong> {latestVitals.weight || '—'} kg</span>
                                                        <span><strong>Height:</strong> {latestVitals.height || '—'} cm</span>
                                                        <span><strong>BMI:</strong> {latestVitals.bmi || '—'} ({latestVitals.bmiCategory || 'Normal'})</span>
                                                        {latestVitals.bloodSugar && <span><strong>Blood Sugar:</strong> {latestVitals.bloodSugar} mmol/L</span>}
                                                    </div>
                                                )}
                                                {latestVitals.notes && (
                                                    <div className="col-span-2 sm:col-span-4 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-800">
                                                        <strong>Triage / Nurse Notes:</strong> {latestVitals.notes}
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="py-6 text-center text-xs text-slate-400">
                                                No vital signs recorded yet for this student.
                                            </div>
                                        )}
                                    </div>

                                    {/* Recent Clinical Timeline */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        {/* Recent Consultations */}
                                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                                            <div className="flex items-center justify-between mb-2">
                                                <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                                                    <FaStethoscope className="text-cyan-600" /> Recent Consultations ({consultationsList.length})
                                                </h4>
                                                <button onClick={() => setActiveTab('consultations')} className="text-[11px] font-semibold text-cyan-700 hover:underline">
                                                    View all
                                                </button>
                                            </div>
                                            {consultationsList.length === 0 ? (
                                                <p className="text-xs text-slate-400 py-3">No consultations logged.</p>
                                            ) : (
                                                <div className="space-y-2">
                                                    {consultationsList.slice(0, 3).map(c => (
                                                        <div key={c.id} className="rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs">
                                                            <div className="flex justify-between font-semibold text-slate-800">
                                                                <span>{c.appointmentType || 'Consultation'}</span>
                                                                <span className="text-[10px] text-slate-500">{new Date(c.createdAt || c.appointmentDate).toLocaleDateString()}</span>
                                                            </div>
                                                            <p className="text-slate-600 text-[11px] mt-0.5 line-clamp-1">{c.symptoms || c.reason || 'General checkup'}</p>
                                                            <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                                                                <span>Clinician: {c.doctorName || 'Assigned Doctor'}</span>
                                                                <span className="font-semibold text-cyan-700 capitalize">{c.status || 'pending'}</span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        {/* Recent Prescriptions */}
                                        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                                            <div className="flex items-center justify-between mb-2">
                                                <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                                                    <FaPills className="text-cyan-600" /> Recent Medications ({prescriptionsList.length})
                                                </h4>
                                                <button onClick={() => setActiveTab('prescriptions')} className="text-[11px] font-semibold text-cyan-700 hover:underline">
                                                    View all
                                                </button>
                                            </div>
                                            {prescriptionsList.length === 0 ? (
                                                <p className="text-xs text-slate-400 py-3">No prescriptions on record.</p>
                                            ) : (
                                                <div className="space-y-2">
                                                    {prescriptionsList.slice(0, 3).map(p => (
                                                        <div key={p.id} className="rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs">
                                                            <div className="flex justify-between font-semibold text-slate-800">
                                                                <span>{p.diagnosis || 'Prescription'}</span>
                                                                <span className="text-[10px] text-slate-500">{new Date(p.createdAt || p.prescriptionDate).toLocaleDateString()}</span>
                                                            </div>
                                                            <div className="mt-1 flex flex-wrap gap-1">
                                                                {(p.medicines || []).map((m, idx) => (
                                                                    <span key={idx} className="rounded-md bg-cyan-100 px-1.5 py-0.5 text-[10px] font-bold text-cyan-800">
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
                                <div className="space-y-3">
                                    {vitalsList.length === 0 ? (
                                        <div className="py-12 text-center text-sm text-slate-400">
                                            No vital signs recorded for this patient yet.
                                        </div>
                                    ) : (
                                        vitalsList.map((v, idx) => (
                                            <div key={v.id || idx} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                                                <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-3">
                                                    <div className="flex items-center gap-2">
                                                        <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-[10px] font-bold text-cyan-800">
                                                            Visit #{vitalsList.length - idx}
                                                        </span>
                                                        <span className="text-xs text-slate-500">
                                                            {new Date(v.createdAt).toLocaleString()}
                                                        </span>
                                                    </div>
                                                    <span className="text-xs text-slate-500">
                                                        Logged by: <strong className="text-slate-700">{v.recordedBy || 'Nurse'}</strong>
                                                    </span>
                                                </div>
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                                                    <div className="p-2 rounded-xl bg-slate-50">
                                                        <span className="text-[10px] text-slate-400 block">Blood Pressure</span>
                                                        <strong className="text-slate-800 text-sm">
                                                            {v.bloodPressure || (v.systolic ? `${v.systolic}/${v.diastolic}` : '—')} mmHg
                                                        </strong>
                                                    </div>
                                                    <div className="p-2 rounded-xl bg-slate-50">
                                                        <span className="text-[10px] text-slate-400 block">Temperature</span>
                                                        <strong className="text-slate-800 text-sm">{v.temperature ? `${v.temperature} °C` : '—'}</strong>
                                                    </div>
                                                    <div className="p-2 rounded-xl bg-slate-50">
                                                        <span className="text-[10px] text-slate-400 block">Pulse / Heart Rate</span>
                                                        <strong className="text-slate-800 text-sm">{v.pulse || v.heartRate ? `${v.pulse || v.heartRate} bpm` : '—'}</strong>
                                                    </div>
                                                    <div className="p-2 rounded-xl bg-slate-50">
                                                        <span className="text-[10px] text-slate-400 block">Oxygen Sat (SpO2)</span>
                                                        <strong className="text-slate-800 text-sm">{v.spo2 || v.oxygenSaturation ? `${v.spo2 || v.oxygenSaturation} %` : '—'}</strong>
                                                    </div>
                                                    <div className="p-2 rounded-xl bg-slate-50">
                                                        <span className="text-[10px] text-slate-400 block">Resp. Rate</span>
                                                        <strong className="text-slate-800 text-sm">{v.respiratoryRate ? `${v.respiratoryRate} /min` : '—'}</strong>
                                                    </div>
                                                    <div className="p-2 rounded-xl bg-slate-50">
                                                        <span className="text-[10px] text-slate-400 block">Weight & Height</span>
                                                        <strong className="text-slate-800 text-sm">{v.weight || '—'} kg / {v.height || '—'} cm</strong>
                                                    </div>
                                                    <div className="p-2 rounded-xl bg-slate-50">
                                                        <span className="text-[10px] text-slate-400 block">BMI</span>
                                                        <strong className="text-slate-800 text-sm">{v.bmi ? `${v.bmi} (${v.bmiCategory || ''})` : '—'}</strong>
                                                    </div>
                                                    <div className="p-2 rounded-xl bg-slate-50">
                                                        <span className="text-[10px] text-slate-400 block">Blood Sugar</span>
                                                        <strong className="text-slate-800 text-sm">{v.bloodSugar ? `${v.bloodSugar} mmol/L` : '—'}</strong>
                                                    </div>
                                                </div>
                                                {v.notes && (
                                                    <div className="mt-2 text-xs text-slate-600 bg-slate-50/80 p-2 rounded-xl border border-slate-100">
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
                                <div className="space-y-3">
                                    {consultationsList.length === 0 ? (
                                        <div className="py-12 text-center text-sm text-slate-400">
                                            No past consultations recorded for this student.
                                        </div>
                                    ) : (
                                        consultationsList.map(c => (
                                            <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                                                <div className="flex items-start justify-between">
                                                    <div>
                                                        <span className="font-bold text-slate-900 text-sm">{c.appointmentType || 'Consultation'}</span>
                                                        <div className="text-xs text-slate-500 mt-0.5">
                                                            Date: {new Date(c.createdAt || c.appointmentDate).toLocaleString()} · Clinician: {c.doctorName || 'General Clinic'}
                                                        </div>
                                                    </div>
                                                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider ${
                                                        c.status === 'completed'
                                                            ? 'bg-cyan-100 text-cyan-800'
                                                            : c.status === 'in_progress' || c.status === 'accepted'
                                                            ? 'bg-blue-100 text-blue-800'
                                                            : 'bg-amber-100 text-amber-800'
                                                    }`}>
                                                        {c.status || 'submitted'}
                                                    </span>
                                                </div>
                                                <div className="mt-3 text-xs text-slate-700 space-y-1">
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
                                <div className="space-y-3">
                                    {prescriptionsList.length === 0 ? (
                                        <div className="py-12 text-center text-sm text-slate-400">
                                            No prescriptions found for this student.
                                        </div>
                                    ) : (
                                        prescriptionsList.map(p => (
                                            <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                                                <div className="flex items-start justify-between border-b border-slate-100 pb-2 mb-2">
                                                    <div>
                                                        <span className="font-bold text-slate-900 text-sm">Diagnosis: {p.diagnosis || 'Clinical Prescription'}</span>
                                                        <div className="text-xs text-slate-400 mt-0.5">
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
                                                <div className="space-y-1.5 mt-2">
                                                    {(p.medicines || []).map((m, idx) => (
                                                        <div key={idx} className="flex flex-wrap items-center justify-between rounded-xl bg-cyan-50/50 border border-cyan-100 px-3 py-2 text-xs">
                                                            <strong className="text-cyan-900">{m.name || m.medicineName}</strong>
                                                            <div className="text-slate-600 flex gap-2">
                                                                <span><strong>Dosage:</strong> {m.dosage}</span>
                                                                <span><strong>Frequency:</strong> {m.frequency}</span>
                                                                <span><strong>Duration:</strong> {m.duration}</span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                                {p.instructions && (
                                                    <p className="mt-2 text-xs text-slate-600">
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
                                <div className="space-y-3">
                                    {labRequestsList.length === 0 ? (
                                        <div className="py-12 text-center text-sm text-slate-400">
                                            No lab test requests or reports for this student.
                                        </div>
                                    ) : (
                                        labRequestsList.map(l => (
                                            <div key={l.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                                                <div className="flex items-start justify-between">
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <FaFlask className="h-4 w-4 text-blue-600" />
                                                            <span className="font-bold text-slate-900 text-sm">
                                                                {l.testName || l.testType || 'Laboratory Test'}
                                                            </span>
                                                        </div>
                                                        <span className="text-xs text-slate-400 mt-0.5 block">
                                                            Requested by {l.doctorName || l.requestedBy || 'Clinician'} on {new Date(l.createdAt || l.requestedAt).toLocaleString()}
                                                        </span>
                                                    </div>
                                                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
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
                                                    <p className="mt-2 text-xs text-slate-600 bg-slate-50 p-2 rounded-xl">
                                                        <strong>Clinical Indication / Notes:</strong> {l.notes}
                                                    </p>
                                                )}
                                                {l.results && (
                                                    <div className="mt-2 text-xs text-cyan-900 bg-cyan-50 border border-cyan-200 p-2.5 rounded-xl">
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

                {/* Footer Quick Action Buttons */}
                <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
                    <span className="text-xs text-slate-500">
                        Total Recorded Visits: <strong>{consultationsList.length + vitalsList.length}</strong>
                    </span>
                    <div className="flex gap-2">
                        {onOrderLab && (
                            <button
                                onClick={() => { onClose(); onOrderLab(student) }}
                                className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700 transition"
                            >
                                <FaFlask className="h-3 w-3" />
                                <span>Order Lab</span>
                            </button>
                        )}
                        {onPrescribe && (
                            <button
                                onClick={() => { onClose(); onPrescribe(student) }}
                                className="flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3 py-2 text-xs font-bold text-white hover:bg-cyan-700 transition"
                            >
                                <FaPills className="h-3 w-3" />
                                <span>Prescribe</span>
                            </button>
                        )}
                        <button
                            onClick={onClose}
                            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
                        >
                            Close
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}
