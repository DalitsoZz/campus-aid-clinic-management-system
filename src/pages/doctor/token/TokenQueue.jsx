import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import MedicalHistoryModal from '../../../components/MedicalHistoryModal'
import {
  Hash,
  Calendar,
  Clock,
  Phone,
  Mail,
  CheckCircle,
  AlertCircle,
  Clock as ClockIcon,
  ArrowLeft,
  Search,
  Play,
  Check,
  HeartPulse,
  BookOpen,
  Pill,
  User,
  Stethoscope,
  Trash2
} from 'lucide-react'
import { collection, onSnapshot, query, where, updateDoc, addDoc, doc, orderBy, getDocs, deleteDoc } from 'firebase/firestore'
import { db } from '../../../firebase/config'

export default function TokenQueue() {
  const { currentUser } = useAuth()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState('student_queue') // 'student_queue' | 'receptionist_tokens'

  // Student Queue (Synced with Nurse Triage)
  const [studentQueueList, setStudentQueueList] = useState([])
  const [loadingStudentQueue, setLoadingStudentQueue] = useState(true)

  // Receptionist Tokens / Appointments
  const [appointments, setAppointments] = useState([])
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0])
  const [searchTerm, setSearchTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [loadingTokens, setLoadingTokens] = useState(false)
  const [doctorName, setDoctorName] = useState('')
  const [historyStudent, setHistoryStudent] = useState(null)
  const [actionLoadingId, setActionLoadingId] = useState(null)

  useEffect(() => {
    if (!currentUser) return
    setDoctorName(currentUser.displayName || '')
  }, [currentUser])

  // 1. Listen to live studentQueue (synced with Nurse Triage)
  useEffect(() => {
    setLoadingStudentQueue(true)
    const qQueue = query(
      collection(db, 'studentQueue'),
      orderBy('queueNumber', 'asc')
    )

    const unsubscribe = onSnapshot(qQueue, (snapshot) => {
      const items = snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
      setStudentQueueList(items)
      setLoadingStudentQueue(false)
    }, (err) => {
      console.error('Error fetching student queue for doctor:', err)
      setLoadingStudentQueue(false)
    })

    return () => unsubscribe()
  }, [])

  // 2. Listen to appointments for selected date
  useEffect(() => {
    if (!selectedDate || !currentUser) return

    setLoadingTokens(true)
    try {
      const appointmentsRef = collection(db, 'appointments')
      const q = query(
        appointmentsRef,
        where('appointmentDate', '==', selectedDate),
        where('doctorId', '==', currentUser?.uid || '')
      )

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const appointmentsData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }))
        const regular = appointmentsData.filter(apt => apt.source !== 'student-portal')
        setAppointments(regular)
        setLoadingTokens(false)
      }, (err) => {
        console.error('Error fetching appointments:', err)
        setLoadingTokens(false)
      })

      return () => unsubscribe()
    } catch (err) {
      console.error(err)
      setLoadingTokens(false)
    }
  }, [selectedDate, currentUser])

  // Filtered student queue
  const filteredStudentQueue = useMemo(() => {
    return studentQueueList.filter(item => {
      if (item.status === 'cancelled' || item.status === 'rejected' || item.status === 'discarded') return false

      const matchesSearch = !searchTerm ||
        (item.studentName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (item.studentNumber || '').includes(searchTerm) ||
        (item.queueNumber || '').toString().includes(searchTerm)

      const matchesStatus = filterStatus === 'all' ||
        (filterStatus === 'token_generated' && item.status === 'waiting') ||
        (filterStatus === 'in_progress' && (item.status === 'in_progress' || item.status === 'in-consultation')) ||
        (filterStatus === 'completed' && item.status === 'served')

      return matchesSearch && matchesStatus
    })
  }, [studentQueueList, searchTerm, filterStatus])

  // Helper to send notification to student
  const sendStudentNotification = async (studentUid, title, message, relatedId = '') => {
    if (!studentUid) return
    try {
      await addDoc(collection(db, 'notifications'), {
        userId: studentUid,
        title,
        message,
        type: 'queue_call',
        relatedId: relatedId || '',
        createdAt: new Date().toISOString(),
        read: false,
        readAt: null
      })
    } catch (e) {
      console.warn('Could not send notification to student:', e)
    }
  }

  // Ensure appointment doc exists for this queue item so consultation session can open
  const ensureAppointmentDoc = async (item) => {
    if (item.appointmentId && !item.appointmentId.startsWith('queue_')) {
      return item.appointmentId
    }

    // Check if appointment already exists for student today
    const studentIdentifier = item.studentId || item.studentUid || item.createdBy || ''
    if (studentIdentifier) {
      const qApt = query(
        collection(db, 'appointments'),
        where('studentId', '==', studentIdentifier),
        where('appointmentDate', '==', new Date().toISOString().split('T')[0])
      )
      const snap = await getDocs(qApt).catch(() => null)
      if (snap && !snap.empty) {
        const existingAptId = snap.docs[0].id
        await updateDoc(doc(db, 'studentQueue', item.id), {
          appointmentId: existingAptId
        }).catch(() => {})
        return existingAptId
      }
    }

    // Create fresh appointment document atomically
    const aptRef = await addDoc(collection(db, 'appointments'), {
      patientName: item.studentName || 'Student',
      studentName: item.studentName || 'Student',
      studentNumber: item.studentNumber || '',
      studentId: item.studentId || item.studentUid || item.createdBy || '',
      studentUid: item.studentUid || item.studentId || '',
      createdBy: item.createdBy || item.studentUid || item.studentId || '',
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
      queueNumber: item.queueNumber || null,
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    })

    await updateDoc(doc(db, 'studentQueue', item.id), {
      appointmentId: aptRef.id
    }).catch(() => {})

    return aptRef.id
  }

  // Update status for a student queue item
  const updateStudentQueueStatus = async (item, newStatus) => {
    try {
      setActionLoadingId(item.id)
      await updateDoc(doc(db, 'studentQueue', item.id), {
        status: newStatus,
        assignedDoctor: currentUser?.uid || '',
        assignedDoctorName: doctorName || currentUser?.displayName || '',
        updatedAt: new Date().toISOString()
      })

      let finalAptId = item.appointmentId
      if (newStatus === 'in_progress' && !finalAptId) {
        finalAptId = await ensureAppointmentDoc(item)
      }

      if (finalAptId) {
        const aptStatus = newStatus === 'served' ? 'completed' : newStatus === 'in_progress' ? 'accepted' : 'submitted'
        await updateDoc(doc(db, 'appointments', finalAptId), {
          status: aptStatus,
          doctorId: currentUser?.uid || '',
          doctorName: doctorName || currentUser?.displayName || '',
          updatedAt: new Date().toISOString()
        }).catch(() => {})
      }

      // Dispatch high priority notification to student
      const studentUid = item.studentUid || item.createdBy || item.studentId
      if (newStatus === 'in_progress') {
        await sendStudentNotification(
          studentUid,
          'Doctor is Ready for You!',
          `Dr. ${doctorName || 'Doctor'} is ready to see you now. Please proceed to the consultation room.`,
          finalAptId || item.id
        )
      } else if (newStatus === 'served') {
        await sendStudentNotification(
          studentUid,
          'Consultation Complete',
          `Your consultation with Dr. ${doctorName || 'Doctor'} has been completed.`,
          finalAptId || item.id
        )
      }

      toast.success(`Queue status updated to ${newStatus}`)
    } catch (err) {
      console.error(err)
      toast.error('Failed to update queue status')
    } finally {
      setActionLoadingId(null)
    }
  }

  // Open direct clinical consultation session
  const handleOpenSession = async (item) => {
    try {
      setActionLoadingId(item.id)
      const aptId = await ensureAppointmentDoc(item)
      if (item.status === 'waiting') {
        await updateStudentQueueStatus(item, 'in_progress')
      }
      navigate(`/doctor/consultations/${aptId}/session`)
    } catch (err) {
      console.error('Failed to open consultation session:', err)
      toast.error('Could not launch consultation session')
    } finally {
      setActionLoadingId(null)
    }
  }

  // ACTION: Discard / Purge Queue Item
  const handleDiscardQueueItem = async (item) => {
    if (!window.confirm(`Are you sure you want to discard this queue ticket for ${item.studentName || 'this student'}?`)) {
      return
    }

    try {
      setActionLoadingId(item.id)
      // Optimistic state removal
      setStudentQueueList(prev => prev.filter(e => e.id !== item.id))

      // 1. Mark cancelled & delete from studentQueue
      await updateDoc(doc(db, 'studentQueue', item.id), {
        status: 'cancelled',
        updatedAt: new Date().toISOString()
      }).catch(() => {})
      await deleteDoc(doc(db, 'studentQueue', item.id)).catch(() => {})

      // 2. If appointmentId linked, mark cancelled & delete
      if (item.appointmentId) {
        await updateDoc(doc(db, 'appointments', item.appointmentId), {
          status: 'cancelled',
          updatedAt: new Date().toISOString()
        }).catch(() => {})
        await deleteDoc(doc(db, 'appointments', item.appointmentId)).catch(() => {})
      }

      // 3. Purge other active queue documents matching this student
      const studentKeys = [item.studentNumber, item.studentId, item.studentUid, item.createdBy].filter(Boolean)
      for (const key of studentKeys) {
        try {
          const snap = await getDocs(query(collection(db, 'studentQueue'), where('studentId', '==', key)))
          snap.forEach(async (d) => {
            await updateDoc(doc(db, 'studentQueue', d.id), { status: 'cancelled' }).catch(() => {})
            await deleteDoc(doc(db, 'studentQueue', d.id)).catch(() => {})
          })
        } catch (e) {}

        try {
          const snap2 = await getDocs(query(collection(db, 'studentQueue'), where('studentUid', '==', key)))
          snap2.forEach(async (d) => {
            await updateDoc(doc(db, 'studentQueue', d.id), { status: 'cancelled' }).catch(() => {})
            await deleteDoc(doc(db, 'studentQueue', d.id)).catch(() => {})
          })
        } catch (e) {}
      }

      toast.success(`Queue ticket discarded for ${item.studentName || 'student'}`)
    } catch (err) {
      console.error('Failed to discard queue item:', err)
      toast.error('Failed to discard queue ticket')
    } finally {
      setActionLoadingId(null)
    }
  }

  // Stats
  const waitingStudents = studentQueueList.filter(e => e.status !== 'served' && e.status !== 'cancelled' && e.status !== 'rejected')
  const inProgressStudents = studentQueueList.filter(e => e.status === 'in_progress' || e.status === 'in-consultation')
  const completedStudents = studentQueueList.filter(e => e.status === 'served')

  return (
    <div className="text-slate-900 pb-16">
      {/* Header */}
      <div className="border-b border-slate-200 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 py-4">
          <div className="flex items-center gap-3">
            <Link to="/doctor" className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
              <ArrowLeft className="h-4 w-4" />
              <span>Back</span>
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black text-slate-900">Doctor Patient Queue</h1>
                <span className="rounded-full bg-cyan-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-cyan-800">
                  Live Clinic Floor
                </span>
              </div>
              <p className="text-xs text-slate-500">Real-time triage queue synced with clinic nursing staff</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
        {/* Top Queue Mode Segmented Toggle */}
        <div className="mb-5 flex rounded-2xl bg-slate-200/80 p-1">
          <button
            onClick={() => setActiveTab('student_queue')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
              activeTab === 'student_queue'
                ? 'bg-white text-cyan-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Hash className="h-4 w-4 text-cyan-600" />
            <span>Live Student Triage Queue ({waitingStudents.length} active)</span>
          </button>
          <button
            onClick={() => setActiveTab('receptionist_tokens')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
              activeTab === 'receptionist_tokens'
                ? 'bg-white text-cyan-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="h-4 w-4 text-slate-500" />
            <span>Scheduled Token Appointments ({appointments.length})</span>
          </button>
        </div>

        {/* Stats Strip */}
        <div className="mb-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-center shadow-xs">
            <div className="text-2xl font-black text-slate-800">{studentQueueList.length}</div>
            <div className="text-[11px] font-semibold text-slate-500">Total Triaged Today</div>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5 text-center shadow-xs">
            <div className="text-2xl font-black text-amber-700">{waitingStudents.length}</div>
            <div className="text-[11px] font-semibold text-amber-800">Waiting for Clinician</div>
          </div>
          <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-3.5 text-center shadow-xs">
            <div className="text-2xl font-black text-blue-700">{inProgressStudents.length}</div>
            <div className="text-[11px] font-semibold text-blue-800">In Consultation</div>
          </div>
          <div className="rounded-2xl border border-cyan-200 bg-cyan-50/50 p-3.5 text-center shadow-xs">
            <div className="text-2xl font-black text-cyan-700">{completedStudents.length}</div>
            <div className="text-[11px] font-semibold text-cyan-800">Completed & Served</div>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="mb-5 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by student name, student ID, ticket #…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-4 text-sm font-medium focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 focus:border-cyan-500 focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="token_generated">Waiting</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
          </select>
        </div>

        {/* TAB 1: LIVE STUDENT QUEUE (DEFAULT) */}
        {activeTab === 'student_queue' && (
          <div>
            {loadingStudentQueue ? (
              <div className="space-y-3 py-6">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200" />
                ))}
              </div>
            ) : filteredStudentQueue.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
                <Hash className="mx-auto h-10 w-10 text-slate-300 mb-2" />
                <p className="font-bold text-slate-700">No students currently in queue</p>
                <p className="text-xs text-slate-400 mt-1">
                  Students triaged by the nurse appear here in real-time with their vital signs.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredStudentQueue.map((item) => {
                  const vitals = item.vitals || null
                  const isWaiting = item.status === 'waiting'
                  const isInProgress = item.status === 'in_progress' || item.status === 'in-consultation'
                  const isServed = item.status === 'served'

                  return (
                    <div
                      key={item.id}
                      className={`rounded-3xl border p-4 sm:p-5 transition shadow-xs ${
                        isInProgress
                          ? 'border-blue-300 bg-blue-50/40 ring-1 ring-blue-200'
                          : isServed
                          ? 'border-slate-200 bg-slate-50/70 opacity-80'
                          : 'border-slate-200 bg-white hover:border-cyan-300'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-3">
                          <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-base font-black text-white shadow-xs ${
                            isInProgress ? 'bg-blue-600' : isServed ? 'bg-slate-400' : 'bg-cyan-600'
                          }`}>
                            #{item.queueNumber}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 text-base">{item.studentName}</span>
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                                isWaiting ? 'bg-amber-100 text-amber-800' :
                                isInProgress ? 'bg-blue-100 text-blue-800' :
                                'bg-cyan-100 text-cyan-800'
                              }`}>
                                {isWaiting ? 'Waiting' : isInProgress ? 'In Consult' : 'Served'}
                              </span>
                              {item.triagePriority === 'urgent' && (
                                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-black uppercase text-rose-700">
                                  Urgent
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              ID: <strong>{item.studentNumber || '—'}</strong> · Triaged by {item.addedBy || 'Nurse'}
                            </div>
                          </div>
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center gap-1.5 self-end sm:self-center flex-wrap">
                          <button
                            onClick={() => setHistoryStudent({
                              id: item.studentId,
                              studentId: item.studentId,
                              studentNumber: item.studentNumber,
                              fullName: item.studentName
                            })}
                            className="flex items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-100 transition"
                            title="Digital Medical History Book"
                          >
                            <BookOpen className="h-3.5 w-3.5 text-cyan-700" />
                            <span>Medical Book</span>
                          </button>

                          <Link
                            to="/doctor/prescriptions/create"
                            state={{
                              patientId: item.studentId,
                              patientName: item.studentName,
                              studentNumber: item.studentNumber
                            }}
                            className="flex items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-100 transition"
                            title="Write Prescription"
                          >
                            <Pill className="h-3.5 w-3.5 text-cyan-700" />
                            <span>Prescribe</span>
                          </Link>

                          <button
                            onClick={() => handleOpenSession(item)}
                            disabled={actionLoadingId === item.id}
                            className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100 transition shadow-xs disabled:opacity-50"
                            title="Open Full Clinical Session & Notes"
                          >
                            <Stethoscope className="h-3.5 w-3.5 text-indigo-700" />
                            <span>Session</span>
                          </button>

                          {isWaiting && (
                            <button
                              onClick={() => updateStudentQueueStatus(item, 'in_progress')}
                              disabled={actionLoadingId === item.id}
                              className="flex items-center gap-1 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700 transition active:scale-95 shadow-xs disabled:opacity-50"
                            >
                              <Play className="h-3.5 w-3.5" />
                              <span>Call Patient</span>
                            </button>
                          )}

                          {isInProgress && (
                            <button
                              onClick={() => updateStudentQueueStatus(item, 'served')}
                              disabled={actionLoadingId === item.id}
                              className="flex items-center gap-1 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-cyan-700 transition active:scale-95 shadow-xs disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Finish Consult</span>
                            </button>
                          )}

                          <button
                            onClick={() => handleDiscardQueueItem(item)}
                            disabled={actionLoadingId === item.id}
                            className="flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100 transition active:scale-95 shadow-xs disabled:opacity-50"
                            title="Discard Queue Ticket"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-700" />
                            <span className="hidden sm:inline">Discard</span>
                          </button>
                        </div>
                      </div>

                      {/* Nurse Recorded Vitals Strip */}
                      {vitals ? (
                        <div className="mt-3 rounded-2xl bg-cyan-50/50 border border-cyan-100 p-2.5">
                          <div className="flex items-center gap-1.5 mb-1 text-[11px] font-bold text-cyan-800">
                            <HeartPulse className="h-3.5 w-3.5 text-rose-500" />
                            <span>Triage Vitals</span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                            <div className="bg-white rounded-xl p-1.5 text-center border border-cyan-100">
                              <span className="text-[10px] text-slate-400 block font-semibold">BP</span>
                              <strong className="text-slate-800">{vitals.bloodPressure || '—'} mmHg</strong>
                            </div>
                            <div className="bg-white rounded-xl p-1.5 text-center border border-cyan-100">
                              <span className="text-[10px] text-slate-400 block font-semibold">Temp</span>
                              <strong className="text-slate-800">{vitals.temperature || '—'} °C</strong>
                            </div>
                            <div className="bg-white rounded-xl p-1.5 text-center border border-cyan-100">
                              <span className="text-[10px] text-slate-400 block font-semibold">Pulse</span>
                              <strong className="text-slate-800">{vitals.pulse || '—'} bpm</strong>
                            </div>
                            <div className="bg-white rounded-xl p-1.5 text-center border border-cyan-100">
                              <span className="text-[10px] text-slate-400 block font-semibold">SpO2</span>
                              <strong className="text-slate-800">{vitals.spo2 || '—'} %</strong>
                            </div>
                            <div className="bg-white rounded-xl p-1.5 text-center border border-cyan-100 col-span-2 sm:col-span-1">
                              <span className="text-[10px] text-slate-400 block font-semibold">BMI</span>
                              <strong className="text-slate-800">{vitals.bmi ? `${vitals.bmi}` : '—'}</strong>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2 text-xs text-slate-400 italic">No vitals attached.</div>
                      )}

                      {item.chiefComplaint && (
                        <div className="mt-2 text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                          <strong>Chief Complaint:</strong> {item.chiefComplaint}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SCHEDULED APPOINTMENT TOKENS */}
        {activeTab === 'receptionist_tokens' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-500">Date: {selectedDate}</span>
              <input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="h-9 rounded-xl border border-slate-200 px-3 text-xs text-slate-700"
              />
            </div>

            {loadingTokens ? (
              <div className="p-8 text-center text-slate-400">Loading appointments…</div>
            ) : appointments.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-400">
                No scheduled receptionist appointments for this date.
              </div>
            ) : (
              appointments.map(apt => (
                <div key={apt.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <strong className="text-slate-900">{apt.patientName}</strong>
                      <div className="text-xs text-slate-500">{apt.appointmentTime} · Token #{apt.tokenNumber || '—'}</div>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs capitalize text-slate-700">
                      {apt.status || 'scheduled'}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* MEDICAL HISTORY MODAL */}
        <MedicalHistoryModal
          isOpen={!!historyStudent}
          student={historyStudent}
          onClose={() => setHistoryStudent(null)}
        />
      </div>
    </div>
  )
}
