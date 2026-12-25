import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
    collection,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    orderBy,
    query,
    updateDoc,
    where,
    addDoc,
    deleteDoc
} from 'firebase/firestore'
import { db } from '../../../firebase/config'
import { useAuth } from '../../../hooks/useAuth'
import {
    ArrowLeft,
    CalendarDays,
    CheckCircle2,
    Clock3,
    HeartPulse,
    Pill,
    BookOpen,
    Stethoscope,
    UserRound,
    FlaskConical,
    Trash2,
    Play,
    Users,
    Search,
    BellRing,
    ExternalLink
} from 'lucide-react'

const statusStyles = {
    submitted: 'bg-amber-100 text-amber-800 border border-amber-200',
    waiting: 'bg-amber-100 text-amber-800 border border-amber-200',
    in_review: 'bg-blue-100 text-blue-800 border border-blue-200',
    in_progress: 'bg-blue-100 text-blue-800 border border-blue-200',
    accepted: 'bg-blue-100 text-blue-800 border border-blue-200',
    completed: 'bg-violet-100 text-violet-800 border border-violet-200',
    served: 'bg-violet-100 text-violet-800 border border-violet-200',
    rejected: 'bg-rose-100 text-rose-800 border border-rose-200',
    cancelled: 'bg-slate-100 text-slate-800 border border-slate-200',
}

export default function DoctorConsultationQueue() {
    const { currentUser } = useAuth()
    const navigate = useNavigate()
    const [doctorName, setDoctorName] = useState('')
    const [consultations, setConsultations] = useState([])
    const [studentQueueEntries, setStudentQueueEntries] = useState([])
    const [selectedStatus, setSelectedStatus] = useState('all') // 'all' | 'waiting' | 'in_progress' | 'completed'
    const [searchTerm, setSearchTerm] = useState('')
    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0])
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [actionLoadingId, setActionLoadingId] = useState(null)

    // 1. Fetch Doctor Name from staffData
    useEffect(() => {
        if (!currentUser?.uid) return

        const fetchDoctorName = async () => {
            try {
                const userDocRef = doc(db, 'staffData', currentUser.uid)
                const userDoc = await getDoc(userDocRef)

                setDoctorName(userDoc.exists() ? (userDoc.data().fullName || currentUser.displayName || 'Doctor') : (currentUser.displayName || 'Doctor'))
            } catch (error) {
                console.error('Error fetching doctor name:', error)
                setDoctorName(currentUser.displayName || 'Doctor')
            }
        }

        fetchDoctorName()
    }, [currentUser])

    // 2. Listen to appointments collection
    useEffect(() => {
        if (!currentUser) return

        const q = query(
            collection(db, 'appointments'),
            orderBy('createdAt', 'desc')
        )

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const rawItems = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))

            const items = rawItems
                .filter((item) => {
                    // Exclude mental health and HIV counselling - specialized for counselors
                    const isGeneralConsultation = item.appointmentType !== 'mental_buddy' && item.appointmentType !== 'hiv_counselling'
                    const isAssignedToThisDoctor = item.doctorId === currentUser?.uid
                    const isUnassigned = !item.doctorId || item.doctorId === '' || item.doctorId === null
                    const isNotCancelled = item.status !== 'cancelled' && item.status !== 'rejected' && item.status !== 'discarded'
                    return isGeneralConsultation && (isAssignedToThisDoctor || isUnassigned) && isNotCancelled
                })
                .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))

            setConsultations(items)
            setLoading(false)
        }, (error) => {
            console.error('Error fetching consultation queue:', error)
            setLoadError(error.message || String(error))
            setLoading(false)
        })

        return () => unsubscribe()
    }, [currentUser])

    // 3. Listen to live studentQueue (synced with Nurse Triage and Student Portal)
    useEffect(() => {
        const qQueue = query(
            collection(db, 'studentQueue'),
            orderBy('queueNumber', 'asc')
        )

        const unsub = onSnapshot(qQueue, (snap) => {
            const items = snap.docs.map(ds => ({ id: ds.id, ...ds.data() }))
            setStudentQueueEntries(items)
        }, (err) => {
            console.error('Error loading student queue for doctor:', err)
        })

        return () => unsub()
    }, [])

    // 4. Intelligently merge appointments with studentQueue
    const visibleConsultations = useMemo(() => {
        const queueMap = new Map()
        const unlinkedQueueEntries = []

        studentQueueEntries.forEach((entry) => {
            const sKey = (entry.studentNumber || entry.studentId || '').toString().trim()
            if (sKey && !queueMap.has(sKey)) {
                queueMap.set(sKey, entry)
            }
            if (entry.appointmentId && !queueMap.has(entry.appointmentId)) {
                queueMap.set(entry.appointmentId, entry)
            }

            // Check if this queue entry matches any existing appointment doc
            const hasMatch = consultations.some(c =>
                c.id === entry.appointmentId ||
                (c.studentNumber && c.studentNumber === entry.studentNumber) ||
                (c.studentId && c.studentId === entry.studentId)
            )

            // If entry was created in queue without an appointment doc, represent it safely
            const isEntryCancelled = entry.status === 'served' || entry.status === 'cancelled' || entry.status === 'rejected' || entry.status === 'discarded'
            if (!hasMatch && !isEntryCancelled) {
                unlinkedQueueEntries.push({
                    id: `queue_${entry.id}`,
                    isQueueOnly: true,
                    queueEntryId: entry.id,
                    studentUid: entry.studentUid || entry.studentId || '',
                    patientName: entry.studentName || 'Student',
                    studentName: entry.studentName || 'Student',
                    studentNumber: entry.studentNumber || '',
                    studentId: entry.studentId || '',
                    createdBy: entry.studentUid || entry.studentId || '',
                    appointmentDate: entry.addedAt ? entry.addedAt.split('T')[0] : new Date().toISOString().split('T')[0],
                    appointmentTime: entry.addedAt ? new Date(entry.addedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Now',
                    symptoms: entry.chiefComplaint || 'Direct Nurse Triage Intake',
                    vitals: entry.vitals || null,
                    status: entry.status === 'in_progress' ? 'in_progress' : 'waiting',
                    triagePriority: entry.triagePriority || 'normal',
                    source: 'nurse-triage',
                    __queueNumber: entry.queueNumber && entry.queueNumber !== 0 ? entry.queueNumber : null,
                    createdAt: entry.createdAt || entry.addedAt || new Date().toISOString()
                })
            }
        })

        // Annotate appointments with queue data (queue number, vitals)
        const annotated = consultations.map((c) => {
            const sKey = ((c.studentNumber || c.studentId || c.createdBy) || '').toString().trim()
            const matchedQueue = queueMap.get(c.id) || queueMap.get(sKey)
            const normalizedStatus = (matchedQueue?.status === 'served' || c.status === 'completed') ? 'completed'
                : (matchedQueue?.status === 'in_progress' || c.status === 'in_progress' || c.status === 'accepted') ? 'in_progress'
                : (c.status || 'waiting')

            const qNum = matchedQueue?.queueNumber || c.queueNumber
            return {
                ...c,
                isQueueOnly: false,
                queueEntryId: matchedQueue?.id || null,
                studentUid: c.createdBy || matchedQueue?.studentUid || '',
                __queueNumber: qNum && qNum !== 0 ? qNum : null,
                vitals: c.vitals || (matchedQueue ? matchedQueue.vitals : null),
                triagePriority: c.triagePriority || matchedQueue?.triagePriority || 'normal',
                status: normalizedStatus
            }
        })

        const combined = [...unlinkedQueueEntries, ...annotated]

        // Status Filtering
        const filteredByStatus = combined.filter((item) => {
            const st = (item.status || 'waiting').toLowerCase()
            // Never show cancelled or discarded consultations
            if (st === 'cancelled' || st === 'rejected' || st === 'discarded') return false

            const isCompleted = st === 'completed' || st === 'served'
            const isInProgress = st === 'in_progress' || st === 'accepted' || st === 'in-consultation'
            const isWaiting = st === 'waiting' || st === 'submitted'

            if (selectedStatus === 'all') return !isCompleted
            if (selectedStatus === 'waiting') return isWaiting
            if (selectedStatus === 'in_progress') return isInProgress
            if (selectedStatus === 'completed') return isCompleted
            return true
        })

        // Search Term Filtering
        const filteredBySearch = filteredByStatus.filter((item) => {
            if (!searchTerm.trim()) return true
            const term = searchTerm.toLowerCase().trim()
            const name = (item.patientName || item.studentName || '').toLowerCase()
            const sId = (item.studentNumber || item.studentId || '').toLowerCase()
            const qNum = (item.__queueNumber || '').toString()
            return name.includes(term) || sId.includes(term) || qNum.includes(term)
        })

        // Sort: Queue number first, then creation time
        filteredBySearch.sort((a, b) => {
            const aq = a.__queueNumber
            const bq = b.__queueNumber
            if (aq !== undefined && bq !== undefined) return Number(aq) - Number(bq)
            if (aq !== undefined) return -1
            if (bq !== undefined) return 1
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
        })

        return filteredBySearch
    }, [consultations, selectedStatus, studentQueueEntries, searchTerm])

    // Helper to send notification to student
    const sendStudentNotification = async (studentUid, title, message, relatedId = '') => {
        if (!studentUid) return
        try {
            await addDoc(collection(db, 'notifications'), {
                userId: studentUid,
                title,
                message,
                type: 'queue_call',
                relatedId,
                createdAt: new Date().toISOString(),
                read: false,
                readAt: null
            })
        } catch (e) {
            console.warn('Could not send notification to student:', e)
        }
    }

    // ACTION: Call Patient / Start Consultation
    const handleStartConsult = async (item) => {
        try {
            setActionLoadingId(item.id)
            let finalAppointmentId = item.id

            // If it's a queue-only entry without an existing appointment doc, create one atomically
            if (item.isQueueOnly || item.id.startsWith('queue_')) {
                const aptRef = await addDoc(collection(db, 'appointments'), {
                    patientName: item.patientName || item.studentName || 'Student',
                    studentName: item.patientName || item.studentName || 'Student',
                    studentNumber: item.studentNumber || '',
                    studentId: item.studentId || item.createdBy || '',
                    createdBy: item.createdBy || item.studentId || '',
                    appointmentType: 'consultation',
                    source: 'nurse-triage',
                    status: 'in_progress',
                    doctorId: currentUser?.uid || '',
                    doctorName: doctorName || currentUser?.displayName || 'Doctor',
                    vitals: item.vitals || null,
                    symptoms: item.symptoms || item.chiefComplaint || 'Consultation via Nurse Triage',
                    triagePriority: item.triagePriority || 'normal',
                    appointmentDate: new Date().toISOString().split('T')[0],
                    appointmentTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    queueNumber: item.__queueNumber || null,
                    createdAt: item.createdAt || new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                })
                finalAppointmentId = aptRef.id

                // Link the appointment ID back to studentQueue
                if (item.queueEntryId) {
                    await updateDoc(doc(db, 'studentQueue', item.queueEntryId), {
                        appointmentId: finalAppointmentId,
                        status: 'in_progress',
                        assignedDoctor: currentUser?.uid || '',
                        assignedDoctorName: doctorName || currentUser?.displayName || 'Doctor',
                        calledAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString()
                    }).catch(() => {})
                }
            } else {
                // Update existing appointment
                await updateDoc(doc(db, 'appointments', item.id), {
                    status: 'in_progress',
                    doctorId: currentUser?.uid || '',
                    doctorName: doctorName || currentUser?.displayName || 'Doctor',
                    updatedAt: new Date().toISOString()
                })

                // Sync linked studentQueue if exists
                if (item.queueEntryId) {
                    await updateDoc(doc(db, 'studentQueue', item.queueEntryId), {
                        status: 'in_progress',
                        assignedDoctor: currentUser?.uid || '',
                        assignedDoctorName: doctorName || currentUser?.displayName || 'Doctor',
                        calledAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString()
                    }).catch(() => {})
                }
            }

            // Sync with any studentQueue entry matching studentNumber/studentId
            const sKey = (item.studentNumber || item.studentId || item.createdBy || '').trim()
            if (sKey) {
                try {
                    const qSnap = await getDocs(query(
                        collection(db, 'studentQueue'),
                        where('studentId', '==', sKey)
                    ))
                    qSnap.forEach(async (dSnap) => {
                        await updateDoc(doc(db, 'studentQueue', dSnap.id), {
                            status: 'in_progress',
                            assignedDoctor: currentUser?.uid || '',
                            assignedDoctorName: doctorName || currentUser?.displayName || 'Doctor',
                            calledAt: new Date().toISOString(),
                            updatedAt: new Date().toISOString()
                        }).catch(() => {})
                    })
                } catch (e) {
                    console.warn('Queue sync warning:', e)
                }
            }

            // Notify the student that the doctor is calling them into the room
            const studentUid = item.studentUid || item.createdBy || item.studentId
            await sendStudentNotification(
                studentUid,
                'Doctor is Calling You!',
                `Dr. ${doctorName || 'The Doctor'} is ready for your consultation. Please enter the consultation room now (Ticket #${item.__queueNumber || ''}).`,
                finalAppointmentId
            )

            // Direct transition to Consultation Session
            navigate(`/doctor/consultations/${finalAppointmentId}/session`)
        } catch (error) {
            console.error('Error starting consultation:', error)
            alert('Failed to start consultation: ' + error.message)
        } finally {
            setActionLoadingId(null)
        }
    }

    // ACTION: Mark Completed
    const handleCompleteConsultation = async (item) => {
        try {
            setActionLoadingId(item.id)

            // Update appointment if exists
            if (!item.id.startsWith('queue_')) {
                await updateDoc(doc(db, 'appointments', item.id), {
                    status: 'completed',
                    doctorName: doctorName || currentUser?.displayName || 'Doctor',
                    doctorId: currentUser?.uid || '',
                    completedAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                })
            }

            // Update studentQueue
            if (item.queueEntryId) {
                await updateDoc(doc(db, 'studentQueue', item.queueEntryId), {
                    status: 'served',
                    servedBy: doctorName || currentUser?.displayName || 'Doctor',
                    servedAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                }).catch(() => {})
            }

            const sKey = (item.studentNumber || item.studentId || item.createdBy || '').trim()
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
                } catch (e) {
                    console.warn('Queue sync error:', e)
                }
            }

            // Notify student
            const studentUid = item.studentUid || item.createdBy || item.studentId
            await sendStudentNotification(
                studentUid,
                'Consultation Completed',
                `Your consultation with Dr. ${doctorName || 'Doctor'} has been concluded. Review your medical record book, prescriptions, and lab tests in your portal.`,
                item.id
            )
        } catch (error) {
            console.error('Error completing consultation:', error)
            alert('Failed to complete consultation: ' + error.message)
        } finally {
            setActionLoadingId(null)
        }
    }

    // ACTION: Discard / Cancel
    const handleDeleteConsultation = async (item) => {
        if (!window.confirm(`Are you sure you want to discard this consultation for ${item.patientName || 'this student'}?`)) {
            return
        }

        try {
            setActionLoadingId(item.id)

            // 1. Optimistic UI update so it immediately vanishes
            setConsultations(prev => prev.filter(c => c.id !== item.id))
            setStudentQueueEntries(prev => prev.filter(e => e.id !== item.queueEntryId && `queue_${e.id}` !== item.id))

            // 2. Mark cancelled & delete from appointments
            if (!item.id.startsWith('queue_')) {
                await updateDoc(doc(db, 'appointments', item.id), {
                    status: 'cancelled',
                    updatedAt: new Date().toISOString()
                }).catch(() => {})

                await deleteDoc(doc(db, 'appointments', item.id)).catch(() => {})
            }

            // 3. Mark cancelled & delete from studentQueue
            const targetQueueId = item.queueEntryId || (item.id.startsWith('queue_') ? item.id.replace('queue_', '') : null)
            if (targetQueueId) {
                await updateDoc(doc(db, 'studentQueue', targetQueueId), {
                    status: 'cancelled',
                    updatedAt: new Date().toISOString()
                }).catch(() => {})

                await deleteDoc(doc(db, 'studentQueue', targetQueueId)).catch(() => {})
            }

            // 4. Clean up any lingering active queue entries for this student so they never pop back up
            const studentKeys = [item.studentNumber, item.studentId, item.studentUid, item.createdBy].filter(Boolean)
            for (const key of studentKeys) {
                try {
                    const snap = await getDocs(query(
                        collection(db, 'studentQueue'),
                        where('studentId', '==', key)
                    ))
                    for (const d of snap.docs) {
                        await updateDoc(doc(db, 'studentQueue', d.id), { status: 'cancelled' }).catch(() => {})
                        await deleteDoc(doc(db, 'studentQueue', d.id)).catch(() => {})
                    }
                } catch (e) {}

                try {
                    const snap2 = await getDocs(query(
                        collection(db, 'studentQueue'),
                        where('studentUid', '==', key)
                    ))
                    for (const d of snap2.docs) {
                        await updateDoc(doc(db, 'studentQueue', d.id), { status: 'cancelled' }).catch(() => {})
                        await deleteDoc(doc(db, 'studentQueue', d.id)).catch(() => {})
                    }
                } catch (e) {}
            }

            toast.success(`Consultation discarded for ${item.patientName || 'student'}`)
        } catch (error) {
            console.error('Error discarding consultation:', error)
            toast.error('Failed to discard consultation')
        } finally {
            setActionLoadingId(null)
        }
    }

    // Stats calculations
    const waitingCount = useMemo(() => {
        return studentQueueEntries.filter(e => e.status !== 'served' && e.status !== 'cancelled').length
    }, [studentQueueEntries])

    const inConsultationCount = useMemo(() => {
        return studentQueueEntries.filter(e => e.status === 'in_progress' || e.status === 'in-consultation').length
    }, [studentQueueEntries])

    return (
        <div className="text-slate-900 pb-16">
            {/* Header */}
            <header className="border-b border-slate-200 bg-white/95 backdrop-blur-xl sticky top-0 z-30 shadow-xs">
                <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-4">
                    <div className="flex items-center gap-3">
                        <Link
                            to="/doctor"
                            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition"
                        >
                            <ArrowLeft className="h-4 w-4" />
                            <span>Dashboard</span>
                        </Link>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-lg sm:text-xl font-black text-slate-900">Clinical Consultation Queue</h1>
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-cyan-800">
                                    <span className="h-1.5 w-1.5 rounded-full bg-cyan-500 animate-pulse"></span>
                                    Live Triage Sync
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 hidden sm:block">Patients triaged by nursing staff and student portal requests</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Link
                            to="/doctor/tokens"
                            className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
                        >
                            <Clock3 className="h-3.5 w-3.5 text-slate-500" />
                            <span>Receptionist Bookings</span>
                        </Link>
                        <Link
                            to="/queue"
                            target="_blank"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-100 transition"
                        >
                            <ExternalLink className="h-3.5 w-3.5 text-cyan-600" />
                            <span className="hidden sm:inline">Waiting Room Display</span>
                            <span className="sm:hidden">Display</span>
                        </Link>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6 space-y-4">
                {/* Stats Bar */}
                <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 text-center shadow-xs">
                        <div className="text-2xl sm:text-3xl font-black text-amber-700">{waitingCount}</div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">Waiting for Doctor</div>
                    </div>
                    <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-3.5 text-center shadow-xs">
                        <div className="text-2xl sm:text-3xl font-black text-blue-700">{inConsultationCount}</div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-800">In Consultation</div>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-center shadow-xs">
                        <div className="text-2xl sm:text-3xl font-black text-slate-800">{visibleConsultations.length}</div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Filtered Patients</div>
                    </div>
                </div>

                {/* Filter and Search Bar */}
                <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center sm:justify-between bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
                    {/* Search */}
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search by student name, ID, or ticket number..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-4 text-xs sm:text-sm font-medium focus:border-cyan-500 focus:bg-white focus:outline-none transition"
                        />
                    </div>

                    {/* Status Tabs */}
                    <div className="overflow-x-auto no-scrollbar flex items-center gap-1.5 pb-0.5">
                        {[
                            { id: 'all', label: 'All Active' },
                            { id: 'waiting', label: 'Waiting' },
                            { id: 'in_progress', label: 'In Progress' },
                            { id: 'completed', label: 'Completed' },
                        ].map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setSelectedStatus(tab.id)}
                                className={`rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap transition active:scale-95 ${
                                    selectedStatus === tab.id
                                        ? 'bg-cyan-700 text-white shadow-xs'
                                        : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Patient List */}
                {loading ? (
                    <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center text-slate-500 font-semibold shadow-xs">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-cyan-600 mx-auto mb-2"></div>
                        Loading consultation queue...
                    </div>
                ) : loadError ? (
                    <div className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-rose-700 text-sm">
                        Error loading consultations: {loadError}
                    </div>
                ) : visibleConsultations.length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-xs">
                        <Stethoscope className="mx-auto h-12 w-12 text-slate-300 mb-2" />
                        <h3 className="font-bold text-slate-800 text-base">No patients match this filter</h3>
                        <p className="text-xs text-slate-400 mt-1">
                            When nurses triage students or students submit consultation requests, they appear here instantly.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3.5">
                        {visibleConsultations.map((consultation) => {
                            const vitals = consultation.vitals || null
                            const isInProgress = consultation.status === 'in_progress' || consultation.status === 'accepted'
                            const isCompleted = consultation.status === 'completed' || consultation.status === 'served'
                            const isWaiting = consultation.status === 'waiting' || consultation.status === 'submitted'
                            const isLoading = actionLoadingId === consultation.id

                            return (
                                <div
                                    key={consultation.id}
                                    className={`rounded-3xl border p-4 sm:p-5 shadow-xs transition ${
                                        isInProgress
                                            ? 'border-blue-300 bg-blue-50/30 ring-1 ring-blue-200'
                                            : isCompleted
                                            ? 'border-slate-200 bg-slate-50/70 opacity-85'
                                            : 'border-slate-200 bg-white hover:border-cyan-300'
                                    }`}
                                >
                                    <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
                                        <div className="space-y-2.5 flex-1">
                                            {/* Header badge row */}
                                            <div className="flex items-center gap-2 flex-wrap">
                                                {consultation.__queueNumber !== undefined && (
                                                    <span className="inline-flex rounded-xl bg-cyan-700 px-3 py-1 text-xs font-black text-white shadow-xs">
                                                        #{consultation.__queueNumber}
                                                    </span>
                                                )}
                                                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-extrabold uppercase ${
                                                    statusStyles[consultation.status] || 'bg-slate-100 text-slate-700'
                                                }`}>
                                                    {isWaiting ? 'Waiting in Line' : isInProgress ? 'In Consultation' : isCompleted ? 'Completed' : consultation.status}
                                                </span>
                                                {consultation.triagePriority === 'urgent' && (
                                                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-rose-700">
                                                        Urgent Priority
                                                    </span>
                                                )}
                                                {consultation.source && (
                                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                                                        {consultation.source === 'nurse-triage' ? 'Nurse Triage' : 'Portal Request'}
                                                    </span>
                                                )}
                                            </div>

                                            {/* Patient Name */}
                                            <div className="text-lg sm:text-xl font-extrabold text-slate-900">
                                                {consultation.patientName || consultation.studentName || 'Student Patient'}
                                            </div>

                                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                                                <span className="inline-flex items-center gap-1">
                                                    <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                                                    {consultation.appointmentDate || 'Today'}
                                                </span>
                                                <span className="inline-flex items-center gap-1">
                                                    <Clock3 className="h-3.5 w-3.5 text-slate-400" />
                                                    {consultation.appointmentTime || 'Now'}
                                                </span>
                                                <span className="inline-flex items-center gap-1">
                                                    <UserRound className="h-3.5 w-3.5 text-slate-400" />
                                                    ID: <strong>{consultation.studentNumber || consultation.studentId || consultation.createdBy || '—'}</strong>
                                                </span>
                                            </div>

                                            {/* Vitals Strip Recorded by Nurse */}
                                            {vitals ? (
                                                <div className="rounded-2xl border border-cyan-100 bg-cyan-50/60 p-3">
                                                    <div className="flex items-center gap-1.5 mb-1.5">
                                                        <HeartPulse className="h-3.5 w-3.5 text-rose-600" />
                                                        <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-900">
                                                            Nurse Triage Vitals
                                                        </span>
                                                        <span className="text-[10px] text-cyan-700 ml-auto">
                                                            Recorded by: {vitals.recordedBy || 'Nurse'}
                                                        </span>
                                                    </div>
                                                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                                                        <div className="rounded-xl bg-white p-2 text-center border border-cyan-100">
                                                            <span className="text-[10px] text-slate-400 block font-semibold">BP</span>
                                                            <strong className="text-slate-800 text-xs sm:text-sm">
                                                                {vitals.bloodPressure || `${vitals.systolic || '—'}/${vitals.diastolic || '—'}`} mmHg
                                                            </strong>
                                                        </div>
                                                        <div className="rounded-xl bg-white p-2 text-center border border-cyan-100">
                                                            <span className="text-[10px] text-slate-400 block font-semibold">Temperature</span>
                                                            <strong className="text-slate-800 text-xs sm:text-sm">{vitals.temperature || '—'} °C</strong>
                                                        </div>
                                                        <div className="rounded-xl bg-white p-2 text-center border border-cyan-100">
                                                            <span className="text-[10px] text-slate-400 block font-semibold">Pulse</span>
                                                            <strong className="text-slate-800 text-xs sm:text-sm">{vitals.pulse || '—'} bpm</strong>
                                                        </div>
                                                        <div className="rounded-xl bg-white p-2 text-center border border-cyan-100">
                                                            <span className="text-[10px] text-slate-400 block font-semibold">SpO2</span>
                                                            <strong className="text-slate-800 text-xs sm:text-sm">{vitals.spo2 || '—'} %</strong>
                                                        </div>
                                                        <div className="rounded-xl bg-white p-2 text-center border border-cyan-100 col-span-2 sm:col-span-1">
                                                            <span className="text-[10px] text-slate-400 block font-semibold">BMI</span>
                                                            <strong className="text-slate-800 text-xs sm:text-sm">{vitals.bmi ? `${vitals.bmi}` : '—'}</strong>
                                                        </div>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="text-xs text-slate-400 italic bg-slate-50 p-2 rounded-xl">
                                                    No vitals attached. Direct portal request.
                                                </div>
                                            )}

                                            {/* Chief Complaint / Symptoms */}
                                            <div className="text-xs sm:text-sm text-slate-700 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                                                <strong>Chief Complaint / Notes:</strong> {consultation.symptoms || consultation.chiefComplaint || 'General clinical consultation.'}
                                            </div>
                                        </div>

                                        {/* Action Buttons Panel */}
                                        <div className="flex flex-wrap sm:flex-col gap-2 pt-3 xl:pt-0 xl:w-56 shrink-0 border-t border-slate-100 xl:border-none">
                                            {/* PRIMARY CONSULTATION WORKFLOW BUTTON */}
                                            {isWaiting && (
                                                <button
                                                    type="button"
                                                    disabled={isLoading}
                                                    onClick={() => handleStartConsult(consultation)}
                                                    className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-cyan-700 px-3 py-3 text-xs font-black text-white hover:bg-cyan-800 shadow-sm transition active:scale-95 disabled:opacity-60"
                                                >
                                                    <Play className="h-4 w-4" />
                                                    <span>{isLoading ? 'Calling Patient...' : 'Call Patient (Start)'}</span>
                                                </button>
                                            )}

                                            {isInProgress && (
                                                <div className="flex flex-col gap-2 w-full">
                                                    <button
                                                        type="button"
                                                        disabled={isLoading}
                                                        onClick={() => handleStartConsult(consultation)}
                                                        className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-black text-white hover:bg-blue-700 shadow-sm transition active:scale-95 disabled:opacity-60"
                                                    >
                                                        <Stethoscope className="h-4 w-4" />
                                                        <span>Continue Session</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isLoading}
                                                        onClick={() => handleCompleteConsultation(consultation)}
                                                        className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-cyan-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-cyan-700 shadow-xs transition active:scale-95 disabled:opacity-60"
                                                    >
                                                        <CheckCircle2 className="h-4 w-4" />
                                                        <span>Mark Completed</span>
                                                    </button>
                                                </div>
                                            )}

                                            {/* Digital Medical Record Book */}
                                            <Link
                                                to={`/doctor/medical-history/${consultation.studentId || consultation.createdBy}`}
                                                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-100 transition active:scale-95"
                                            >
                                                <BookOpen className="h-3.5 w-3.5 text-cyan-700" />
                                                <span>Medical History</span>
                                            </Link>

                                            {/* Prescribe Medication */}
                                            <Link
                                                to={`/doctor/prescriptions/create`}
                                                state={{
                                                    patientId: consultation.studentId || consultation.createdBy,
                                                    patientName: consultation.patientName || consultation.studentName,
                                                    studentNumber: consultation.studentNumber
                                                }}
                                                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-100 transition active:scale-95"
                                            >
                                                <Pill className="h-3.5 w-3.5 text-cyan-700" />
                                                <span>Prescribe</span>
                                            </Link>

                                            {/* Order Lab Test */}
                                            <Link
                                                to="/doctor/lab-request"
                                                state={{
                                                    consultationId: consultation.id,
                                                    studentId: consultation.studentId || consultation.createdBy,
                                                    studentNumber: consultation.studentNumber,
                                                    patientName: consultation.patientName || consultation.studentName
                                                }}
                                                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100 transition active:scale-95"
                                            >
                                                <FlaskConical className="h-3.5 w-3.5 text-blue-700" />
                                                <span>Order Lab</span>
                                            </Link>

                                            {/* Discard Button */}
                                            <button
                                                type="button"
                                                disabled={isLoading}
                                                onClick={() => handleDeleteConsultation(consultation)}
                                                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100 transition active:scale-95 disabled:opacity-60"
                                            >
                                                <Trash2 className="h-3.5 w-3.5 text-rose-700" />
                                                <span>Discard</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                )}
            </main>
        </div>
    )
}
