import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import LogoutButton from '../../../components/LogoutButton'
import HeaderBanner from '../../../components/HeaderBanner'
import {
  Hash,
  User,
  Calendar,
  Clock,
  Phone,
  Mail,
  CheckCircle,
  AlertCircle,
  Clock as ClockIcon,
  ArrowLeft,
  RefreshCw,
  Printer,
  Eye,
  Search,
  Filter
} from 'lucide-react'
import { collection, onSnapshot, query, where, updateDoc, doc } from 'firebase/firestore'
import { db } from '../../../firebase/config'

export default function TokenManagement() {
  const [appointments, setAppointments] = useState([])
  const [filteredAppointments, setFilteredAppointments] = useState([])
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0])
  const [searchTerm, setSearchTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [loading, setLoading] = useState(false)
  const [nextTokenNumber, setNextTokenNumber] = useState(1)

  // Fetch appointments for the selected date
  useEffect(() => {
    if (!selectedDate) return

    setLoading(true)
    const appointmentsRef = collection(db, 'appointments')
    const q = query(
      appointmentsRef,
      where('appointmentDate', '==', selectedDate)
    )

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const appointmentsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }))

      // Sort by token number if available, otherwise by creation time
      const sortedAppointments = appointmentsData.sort((a, b) => {
        if (a.tokenNumber && b.tokenNumber) {
          return a.tokenNumber - b.tokenNumber
        }
        if (a.tokenNumber) return -1
        if (b.tokenNumber) return 1

        // Safely parse dates for comparison
        const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : (a.createdAt ? new Date(a.createdAt) : new Date(0))
        const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : (b.createdAt ? new Date(b.createdAt) : new Date(0))
        return dateA - dateB
      })

      setAppointments(sortedAppointments)
      setFilteredAppointments(sortedAppointments)

      // Calculate next token number
      const maxToken = sortedAppointments.reduce((max, apt) => {
        return apt.tokenNumber && apt.tokenNumber > max ? apt.tokenNumber : max
      }, 0)
      setNextTokenNumber(maxToken + 1)
      setLoading(false)
    }, (error) => {
      console.error('Error fetching appointments:', error)
      toast.error('Error loading appointments')
      setLoading(false)
    })

    return () => unsubscribe()
  }, [selectedDate])

  // Filter appointments based on search and status
  useEffect(() => {
    let filtered = appointments

    if (searchTerm) {
      filtered = filtered.filter(appointment =>
        appointment.patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        appointment.patientPhone.includes(searchTerm) ||
        (appointment.tokenNumber && appointment.tokenNumber.toString().includes(searchTerm))
      )
    }

    if (filterStatus !== 'all') {
      filtered = filtered.filter(appointment => appointment.status === filterStatus)
    }

    setFilteredAppointments(filtered)
  }, [appointments, searchTerm, filterStatus])

  // Generate token for an appointment
  const generateToken = async (appointmentId) => {
    try {
      const appointmentRef = doc(db, 'appointments', appointmentId)

      await updateDoc(appointmentRef, {
        tokenNumber: nextTokenNumber,
        tokenGeneratedAt: new Date().toISOString(),
        status: 'token_generated'
      })

      toast.success(`Token ${nextTokenNumber} generated successfully!`)
      setNextTokenNumber(prev => prev + 1)
    } catch (error) {
      console.error('Error generating token:', error)
      toast.error('Error generating token')
    }
  }

  // Update appointment status
  const updateAppointmentStatus = async (appointmentId, newStatus) => {
    try {
      const appointmentRef = doc(db, 'appointments', appointmentId)
      await updateDoc(appointmentRef, {
        status: newStatus,
        updatedAt: new Date().toISOString()
      })

      toast.success(`Appointment status updated to ${newStatus}`)
    } catch (error) {
      console.error('Error updating appointment status:', error)
      toast.error('Error updating appointment status')
    }
  }

  // Print token
  const printToken = (appointment) => {
    const printWindow = window.open('', '_blank')
    printWindow.document.write(`
      <html>
        <head>
          <title>Token ${appointment.tokenNumber}</title>
          <style>
            body { font-family: Arial, sans-serif; text-align: center; padding: 20px; }
            .token { font-size: 48px; font-weight: bold; color: #2563eb; margin: 20px 0; }
            .patient-info { margin: 20px 0; }
            .appointment-info { margin: 20px 0; color: #666; }
            @media print { body { margin: 0; } }
          </style>
        </head>
        <body>
          <h1>Patient Token</h1>
          <div class="token">${appointment.tokenNumber}</div>
          <div class="patient-info">
            <h2>${appointment.patientName}</h2>
            <p>Age: ${appointment.patientAge} | Gender: ${appointment.patientGender}</p>
            <p>Phone: ${appointment.patientPhone}</p>
          </div>
          <div class="appointment-info">
            <p>Date: ${appointment.appointmentDate}</p>
            <p>Time: ${appointment.appointmentTime}</p>
            <p>Doctor: ${appointment.doctorName}</p>
          </div>
          <p>Generated at: ${new Date().toLocaleString()}</p>
        </body>
      </html>
    `)
    printWindow.document.close()
    printWindow.print()
  }

  // Get status color and icon
  const getStatusInfo = (status) => {
    switch (status) {
      case 'scheduled':
        return { color: 'text-blue-700 bg-blue-100', icon: ClockIcon }
      case 'token_generated':
        return { color: 'text-cyan-700 bg-cyan-100', icon: CheckCircle }
      case 'in_progress':
        return { color: 'text-amber-800 bg-amber-100', icon: AlertCircle }
      case 'completed':
        return { color: 'text-cyan-800 bg-cyan-100', icon: CheckCircle }
      case 'cancelled':
        return { color: 'text-rose-700 bg-rose-100', icon: AlertCircle }
      default:
        return { color: 'text-slate-600 bg-slate-100', icon: ClockIcon }
    }
  }

  // Get today's date in readable format
  const getTodayDisplay = () => {
    const today = new Date()
    return today.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16 md:pb-8">
      <HeaderBanner title="Token Management" subtitle={`Manage patient tokens for today's appointments — ${getTodayDisplay()}`} icon={Hash} image="/images/unzaclinicposter.jpg" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex justify-between items-center my-3 sm:mb-4 gap-2">
        <Link
          to="/receptionist"
          className="min-h-[44px] flex items-center space-x-2 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs sm:text-sm font-medium transition-colors shadow-xs"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Dashboard</span>
        </Link>
        <LogoutButton />
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 space-y-4 sm:space-y-6">
        {/* Date Selection and Stats */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">Today's Appointments</h2>
              <p className="text-xs sm:text-sm text-slate-500">{getTodayDisplay()}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:gap-4 w-full md:w-auto">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full sm:w-auto px-3.5 py-2 min-h-[44px] bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm focus:border-cyan-500 focus:bg-white focus:outline-none"
              />

              <div className="grid grid-cols-3 gap-2 w-full sm:w-auto text-center pt-2 sm:pt-0">
                <div className="bg-cyan-50 border border-cyan-100/80 rounded-xl p-2.5 sm:px-3 sm:py-2">
                  <div className="text-lg sm:text-xl font-bold text-cyan-700">{appointments.length}</div>
                  <div className="text-[10px] sm:text-xs text-slate-600 font-medium">Total</div>
                </div>

                <div className="bg-cyan-50 border border-cyan-100/80 rounded-xl p-2.5 sm:px-3 sm:py-2">
                  <div className="text-lg sm:text-xl font-bold text-cyan-700">
                    {appointments.filter(apt => apt.tokenNumber).length}
                  </div>
                  <div className="text-[10px] sm:text-xs text-slate-600 font-medium">Tokens</div>
                </div>

                <div className="bg-amber-50 border border-amber-100/80 rounded-xl p-2.5 sm:px-3 sm:py-2">
                  <div className="text-lg sm:text-xl font-bold text-amber-700">
                    {appointments.filter(apt => apt.status === 'in_progress').length}
                  </div>
                  <div className="text-[10px] sm:text-xs text-slate-600 font-medium">Active</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Search and Filters */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Patient name, phone, or token #..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base placeholder-slate-400 focus:border-cyan-500 focus:bg-white focus:outline-none transition-colors"
                />
              </div>
            </div>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3.5 py-2.5 min-h-[44px] bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm focus:border-cyan-500 focus:bg-white focus:outline-none transition-colors"
            >
              <option value="all">All Status</option>
              <option value="scheduled">Scheduled</option>
              <option value="token_generated">Token Generated</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        {/* Appointments List */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-sm overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="text-center">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-cyan-600 mx-auto mb-3"></div>
                <p className="text-slate-500 font-medium text-sm">Loading appointments...</p>
              </div>
            </div>
          ) : filteredAppointments.length === 0 ? (
            <div className="py-12 text-center">
              <Clock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <div className="text-slate-700 font-semibold text-base mb-1">No appointments found</div>
              <div className="text-slate-400 text-xs sm:text-sm">
                {searchTerm || filterStatus !== 'all'
                  ? 'Try adjusting your search or filters.'
                  : 'No appointments scheduled for the selected date.'}
              </div>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="block md:hidden space-y-3">
                {filteredAppointments.map((appointment) => {
                  const statusInfo = getStatusInfo(appointment.status)
                  const StatusIcon = statusInfo.icon

                  return (
                    <div key={appointment.id} className="p-3.5 bg-slate-50/70 border border-slate-200/70 rounded-xl space-y-3">
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-2.5">
                          {appointment.tokenNumber ? (
                            <div className="w-11 h-11 bg-cyan-50 border border-cyan-200 rounded-xl flex items-center justify-center shrink-0">
                              <span className="text-base font-extrabold text-cyan-700">{appointment.tokenNumber}</span>
                            </div>
                          ) : (
                            <div className="w-11 h-11 bg-slate-100 border border-slate-200 rounded-xl flex items-center justify-center text-slate-400 font-bold shrink-0">
                              -
                            </div>
                          )}
                          <div>
                            <h4 className="font-bold text-sm text-slate-900">{appointment.patientName}</h4>
                            <p className="text-xs text-slate-500">{appointment.patientAge}y, {appointment.patientGender}</p>
                          </div>
                        </div>

                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusInfo.color}`}>
                          <StatusIcon className="w-3 h-3 mr-1" />
                          <span className="capitalize">{appointment.status.replace('_', ' ')}</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 bg-white p-2.5 rounded-lg border border-slate-100">
                        <div className="flex items-center gap-1.5 truncate">
                          <Phone className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                          <span className="truncate">{appointment.patientPhone}</span>
                        </div>
                        <div className="flex items-center gap-1.5 truncate">
                          <Clock className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                          <span className="truncate">{appointment.appointmentTime}</span>
                        </div>
                        <div className="col-span-2 text-slate-500">
                          Doctor: <span className="font-semibold text-slate-700">{appointment.doctorName}</span>
                        </div>
                      </div>

                      {/* Mobile Actions */}
                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/60">
                        {appointment.tokenNumber && (
                          <button
                            type="button"
                            onClick={() => printToken(appointment)}
                            className="min-h-[40px] px-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Print</span>
                          </button>
                        )}

                        {!appointment.tokenNumber && (
                          <button
                            type="button"
                            onClick={() => generateToken(appointment.id)}
                            className="flex-1 min-h-[40px] px-3.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center transition-colors shadow-sm"
                          >
                            Generate Token
                          </button>
                        )}

                        {appointment.tokenNumber && appointment.status === 'token_generated' && (
                          <button
                            type="button"
                            onClick={() => updateAppointmentStatus(appointment.id, 'in_progress')}
                            className="flex-1 min-h-[40px] px-3.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold flex items-center justify-center transition-colors shadow-sm"
                          >
                            Start Consultation
                          </button>
                        )}

                        {appointment.status === 'in_progress' && (
                          <button
                            type="button"
                            onClick={() => updateAppointmentStatus(appointment.id, 'completed')}
                            className="flex-1 min-h-[40px] px-3.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center transition-colors shadow-sm"
                          >
                            Complete
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => updateAppointmentStatus(appointment.id, 'cancelled')}
                          className="min-h-[40px] px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold flex items-center justify-center transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider">Token</th>
                      <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider">Patient</th>
                      <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider">Contact</th>
                      <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider">Appointment</th>
                      <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider">Status</th>
                      <th className="px-4 py-3 font-semibold text-xs uppercase tracking-wider text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAppointments.map((appointment) => {
                      const statusInfo = getStatusInfo(appointment.status)
                      const StatusIcon = statusInfo.icon

                      return (
                        <tr key={appointment.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-4 py-3.5">
                            {appointment.tokenNumber ? (
                              <div className="flex items-center space-x-2">
                                <div className="w-9 h-9 bg-cyan-50 border border-cyan-200 rounded-lg flex items-center justify-center">
                                  <span className="font-extrabold text-cyan-700 text-sm">{appointment.tokenNumber}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => printToken(appointment)}
                                  className="p-1.5 text-slate-500 hover:text-cyan-700 hover:bg-cyan-50 rounded-lg transition-colors"
                                  title="Print Token"
                                >
                                  <Printer className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-slate-400 font-semibold">-</span>
                            )}
                          </td>

                          <td className="px-4 py-3.5">
                            <div>
                              <div className="font-semibold text-slate-900">{appointment.patientName}</div>
                              <div className="text-xs text-slate-500">
                                {appointment.patientAge} years, {appointment.patientGender}
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="space-y-1 text-xs">
                              <div className="flex items-center space-x-1.5 text-slate-700">
                                <Phone className="w-3.5 h-3.5 text-slate-400" />
                                <span>{appointment.patientPhone}</span>
                              </div>
                              {appointment.patientEmail && (
                                <div className="flex items-center space-x-1.5 text-slate-500">
                                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                                  <span className="truncate max-w-[140px]">{appointment.patientEmail}</span>
                                </div>
                              )}
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="space-y-0.5 text-xs">
                              <div className="text-slate-700 font-medium">{appointment.appointmentTime}</div>
                              <div className="text-slate-500">{appointment.doctorName}</div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusInfo.color}`}>
                              <StatusIcon className="w-3 h-3 mr-1" />
                              <span className="capitalize">{appointment.status.replace('_', ' ')}</span>
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {!appointment.tokenNumber && (
                                <button
                                  type="button"
                                  onClick={() => generateToken(appointment.id)}
                                  className="px-2.5 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold rounded-lg transition-colors shadow-xs"
                                >
                                  Token
                                </button>
                              )}

                              {appointment.tokenNumber && appointment.status === 'token_generated' && (
                                <button
                                  type="button"
                                  onClick={() => updateAppointmentStatus(appointment.id, 'in_progress')}
                                  className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold rounded-lg transition-colors shadow-xs"
                                >
                                  Start
                                </button>
                              )}

                              {appointment.status === 'in_progress' && (
                                <button
                                  type="button"
                                  onClick={() => updateAppointmentStatus(appointment.id, 'completed')}
                                  className="px-2.5 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold rounded-lg transition-colors shadow-xs"
                                >
                                  Done
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => updateAppointmentStatus(appointment.id, 'cancelled')}
                                className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-lg transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
