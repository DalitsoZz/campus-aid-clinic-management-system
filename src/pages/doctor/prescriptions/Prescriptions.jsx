import { useState, useEffect } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import LogoutButton from '../../../components/LogoutButton'
import HeaderBanner from '../../../components/HeaderBanner'
import {
  User,
  Calendar,
  Clock,
  Phone,
  Mail,
  Plus,
  Search,
  Filter,
  FileText,
  Pill,
  Eye,
  Edit,
  Trash2,
  ArrowLeft,
  CalendarDays,
  CalendarRange,
  CalendarCheck
} from 'lucide-react'
import { collection, onSnapshot, query, doc, deleteDoc, where } from 'firebase/firestore'
import { db } from '../../../firebase/config'

export default function Prescriptions() {
  const { currentUser } = useAuth()
  const [prescriptions, setPrescriptions] = useState([])
  const [filteredPrescriptions, setFilteredPrescriptions] = useState([])
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0])
  const [viewMode, setViewMode] = useState('today') // today, week, month, all
  const [searchTerm, setSearchTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [loading, setLoading] = useState(false)

  // Fetch prescriptions for the logged-in doctor
  useEffect(() => {
    if (!currentUser) return

    setLoading(true)

    // Query prescriptions for this specific doctor (privacy & performance)
    const prescriptionsRef = collection(db, 'prescriptions')
    const q = query(
      prescriptionsRef,
      where('doctorId', '==', currentUser.uid)
    )

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const doctorPrescriptions = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }))

      // Sort prescriptions by createdAt descending in memory (avoids composite index requirement)
      doctorPrescriptions.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt) : new Date(0)
        const dateB = b.createdAt ? new Date(b.createdAt) : new Date(0)
        return dateB - dateA
      })

      setPrescriptions(doctorPrescriptions)
      setLoading(false)

      if (doctorPrescriptions.length > 0) {
        toast.success(`Loaded ${doctorPrescriptions.length} prescriptions`)
      } else {
        toast.success('No prescriptions found')
      }
    }, (error) => {
      console.error('Error fetching prescriptions:', error)
      toast.error('Error loading prescriptions')
      setLoading(false)
    })

    return () => unsubscribe()
  }, [currentUser])

  useEffect(() => {
    let filtered = prescriptions

    // Filter by date based on view mode
    if (viewMode === 'today') {
      filtered = filtered.filter(prescription => prescription.prescriptionDate === selectedDate)
    } else if (viewMode === 'week') {
      const startOfWeek = new Date(selectedDate)
      const endOfWeek = new Date(selectedDate)
      endOfWeek.setDate(endOfWeek.getDate() + 7)
      filtered = filtered.filter(prescription => {
        const prescriptionDate = new Date(prescription.prescriptionDate)
        return prescriptionDate >= startOfWeek && prescriptionDate < endOfWeek
      })
    } else if (viewMode === 'month') {
      const startOfMonth = new Date(selectedDate)
      const endOfMonth = new Date(selectedDate)
      endOfMonth.setMonth(endOfMonth.getMonth() + 1)
      filtered = filtered.filter(prescription => {
        const prescriptionDate = new Date(prescription.prescriptionDate)
        return prescriptionDate >= startOfMonth && prescriptionDate < endOfMonth
      })
    }

    // Filter by search term
    if (searchTerm) {
      const term = searchTerm.toLowerCase().trim()
      filtered = filtered.filter(prescription =>
        (prescription.patientName || '').toLowerCase().includes(term) ||
        (prescription.studentNumber || '').toLowerCase().includes(term) ||
        (prescription.diagnosis || '').toLowerCase().includes(term)
      )
    }

    // Filter by status
    if (filterStatus !== 'all') {
      filtered = filtered.filter(prescription => prescription.status === filterStatus)
    }

    setFilteredPrescriptions(filtered)
  }, [prescriptions, selectedDate, viewMode, searchTerm, filterStatus])

  const handleDeletePrescription = async (prescriptionId) => {
    if (window.confirm('Are you sure you want to delete this prescription? This action cannot be undone.')) {
      try {
        await deleteDoc(doc(db, 'prescriptions', prescriptionId))
        toast.success('Prescription deleted successfully!')
      } catch (error) {
        console.error('Error deleting prescription:', error)
        toast.error(`Error deleting prescription: ${error.message}`)
      }
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'active': return 'text-cyan-400 bg-cyan-400/10'
      case 'completed': return 'text-cyan-400 bg-blue-400/10'
      case 'discontinued': return 'text-cyan-400 bg-red-400/10'
      case 'pending': return 'text-amber-400 bg-amber-400/10'
      default: return 'text-gray-400 bg-gray-400/10'
    }
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case 'active': return <Pill className="w-4 h-4" />
      case 'completed': return <FileText className="w-4 h-4" />
      case 'discontinued': return <Trash2 className="w-4 h-4" />
      case 'pending': return <Clock className="w-4 h-4" />
      default: return <FileText className="w-4 h-4" />
    }
  }

  const todayPrescriptions = filteredPrescriptions.filter(prescription => prescription.prescriptionDate === selectedDate)

  return (
    <div className="text-slate-900">
      <HeaderBanner title="Prescriptions" subtitle="Manage patient prescriptions" icon={Pill} image="/images/unzaclinicposter.jpg" badge="Rx Log" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center space-x-3">
          <Link
            to="/doctor"
            className="flex items-center space-x-2 px-3.5 py-2.5 bg-cyan-50 hover:bg-cyan-100 text-cyan-700 rounded-xl transition-colors border border-cyan-200 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-sm font-medium">Dashboard</span>
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/doctor/prescriptions/create"
            className="flex-1 sm:flex-none flex items-center justify-center space-x-2 px-4 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl font-medium text-sm transition-colors min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>New Prescription</span>
          </Link>
          <Link
            to="/doctor/prescriptions/medicines"
            className="flex-1 sm:flex-none flex items-center justify-center space-x-2 px-4 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl font-medium text-sm transition-colors min-h-[44px]"
          >
            <Pill className="w-4 h-4" />
            <span>Medicines</span>
          </Link>
          <LogoutButton />
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-2 sm:py-6">
        {/* Controls */}
        <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3 sm:gap-4 mb-6">
          <div className="flex flex-col sm:flex-row flex-wrap lg:flex-nowrap gap-3 w-full lg:w-auto">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
              <input
                type="text"
                placeholder="Search patients or diagnosis..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-base sm:text-sm text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none min-h-[44px]"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              <button
                onClick={() => setViewMode('today')}
                className={`px-3.5 py-2 rounded-xl transition-colors flex items-center space-x-1.5 whitespace-nowrap text-sm font-medium min-h-[40px] ${viewMode === 'today'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
              >
                <CalendarDays className="w-4 h-4" />
                <span>Today</span>
              </button>
              <button
                onClick={() => setViewMode('week')}
                className={`px-3.5 py-2 rounded-xl transition-colors flex items-center space-x-1.5 whitespace-nowrap text-sm font-medium min-h-[40px] ${viewMode === 'week'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
              >
                <CalendarRange className="w-4 h-4" />
                <span>Week</span>
              </button>
              <button
                onClick={() => setViewMode('month')}
                className={`px-3.5 py-2 rounded-xl transition-colors flex items-center space-x-1.5 whitespace-nowrap text-sm font-medium min-h-[40px] ${viewMode === 'month'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
              >
                <CalendarCheck className="w-4 h-4" />
                <span>Month</span>
              </button>
              <button
                onClick={() => setViewMode('all')}
                className={`px-3.5 py-2 rounded-xl transition-colors flex items-center space-x-1.5 whitespace-nowrap text-sm font-medium min-h-[40px] ${viewMode === 'all'
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
              >
                <FileText className="w-4 h-4" />
                <span>All</span>
              </button>
            </div>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-base sm:text-sm text-slate-900 focus:border-cyan-500 focus:outline-none min-h-[44px]"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="discontinued">Discontinued</option>
              <option value="pending">Pending</option>
            </select>
          </div>

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full sm:w-auto px-4 py-2 bg-white border border-slate-300 rounded-xl text-base sm:text-sm text-slate-900 focus:border-cyan-500 focus:outline-none min-h-[44px]"
          />
        </div>

        {/* Today's Prescriptions */}
        <div className="mb-8">
          <h2 className="text-xl font-bold mb-4 flex items-center space-x-2 text-slate-900">
            <FileText className="w-5 h-5 text-cyan-600" />
            <span>Today's Prescriptions ({todayPrescriptions.length})</span>
          </h2>

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-500 mx-auto"></div>
              <p className="text-slate-600 mt-4">Loading prescriptions...</p>
            </div>
          ) : todayPrescriptions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
              <FileText className="w-16 h-16 text-slate-400 mx-auto mb-4" />
              <p className="text-slate-600">No prescriptions for today</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {todayPrescriptions.map((prescription) => (
                <div key={prescription.id} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="text-lg font-semibold text-slate-900">{prescription.patientName}</h3>
                      <p className="text-slate-600">{prescription.patientAge || 'N/A'} years old, {prescription.patientGender || 'N/A'}</p>
                    </div>
                    <div className="flex space-x-2">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium flex items-center space-x-1 ${getStatusColor(prescription.status)}`}>
                        {getStatusIcon(prescription.status)}
                        <span className="capitalize">{prescription.status}</span>
                      </span>
                    </div>
                  </div>

                  <div className="space-y-3 mb-4 text-slate-700">
                    <div className="flex items-center space-x-2">
                      <Calendar className="w-4 h-4 text-slate-500" />
                      <span>{prescription.prescriptionDate}</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Phone className="w-4 h-4 text-slate-500" />
                      <span>{prescription.patientPhone}</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Mail className="w-4 h-4 text-slate-500" />
                      <span>{prescription.patientEmail}</span>
                    </div>
                  </div>

                  {prescription.diagnosis && (
                    <div className="mb-4">
                      <h4 className="text-sm font-medium text-slate-700 mb-1">Diagnosis:</h4>
                      <p className="text-sm text-slate-600">{prescription.diagnosis}</p>
                    </div>
                  )}

                  <div className="mb-4">
                    <h4 className="text-sm font-medium text-slate-700 mb-1">Medicines ({prescription.medicines?.length || 0}):</h4>
                    <div className="space-y-1">
                      {prescription.medicines?.slice(0, 3).map((medicine, index) => (
                        <p key={index} className="text-sm text-slate-600">
                          • {medicine.name} - {medicine.dosage}
                        </p>
                      ))}
                      {prescription.medicines?.length > 3 && (
                        <p className="text-sm text-slate-600">+{prescription.medicines.length - 3} more medicines</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 pt-2 border-t border-slate-100">
                    <Link
                      to={`/doctor/prescriptions/view/${prescription.id}`}
                      className="flex-1 px-3 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-sm font-medium transition-colors flex items-center justify-center space-x-2 min-h-[44px]"
                    >
                      <Eye className="w-4 h-4" />
                      <span>View Details</span>
                    </Link>
                    <Link
                      to={`/doctor/prescriptions/edit/${prescription.id}`}
                      className="px-3.5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-900 rounded-xl text-sm font-medium transition-colors flex items-center justify-center min-h-[44px] min-w-[44px]"
                      title="Edit Prescription"
                    >
                      <Edit className="w-4 h-4" />
                    </Link>
                    <button
                      onClick={() => handleDeletePrescription(prescription.id)}
                      className="px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-sm font-medium transition-colors flex items-center justify-center min-h-[44px] min-w-[44px] border border-rose-200"
                      title="Delete Prescription"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* All Prescriptions */}
        {filteredPrescriptions.length > 0 && (
          <div>
            <h2 className="text-lg sm:text-xl font-bold mb-4 flex items-center space-x-2 text-slate-900">
              <FileText className="w-5 h-5 text-cyan-600" />
              <span>All Prescriptions ({filteredPrescriptions.length})</span>
            </h2>

            {/* Mobile View: Cards */}
            <div className="block md:hidden space-y-3">
              {filteredPrescriptions.map((prescription) => (
                <div key={prescription.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <div>
                      <h4 className="font-bold text-slate-900">{prescription.patientName}</h4>
                      <p className="text-xs text-slate-500">{prescription.patientPhone || 'No phone'}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium flex items-center space-x-1 ${getStatusColor(prescription.status)}`}>
                      {getStatusIcon(prescription.status)}
                      <span className="capitalize">{prescription.status}</span>
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1 mb-3">
                    <p><span className="font-semibold text-slate-700">Date:</span> {prescription.prescriptionDate}</p>
                    {prescription.diagnosis && <p><span className="font-semibold text-slate-700">Diagnosis:</span> {prescription.diagnosis}</p>}
                    <p><span className="font-semibold text-slate-700">Medicines:</span> {prescription.medicines?.length || 0} items</p>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <Link
                      to={`/doctor/prescriptions/view/${prescription.id}`}
                      className="flex-1 py-2 px-3 bg-cyan-50 hover:bg-cyan-100 text-cyan-700 rounded-xl text-xs font-semibold text-center border border-cyan-200 min-h-[40px] flex items-center justify-center"
                    >
                      View
                    </Link>
                    <Link
                      to={`/doctor/prescriptions/edit/${prescription.id}`}
                      className="py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-xl text-xs font-semibold border border-amber-200 min-h-[40px] flex items-center justify-center"
                    >
                      Edit
                    </Link>
                    <button
                      onClick={() => handleDeletePrescription(prescription.id)}
                      className="py-2 px-3 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-semibold border border-rose-200 min-h-[40px] flex items-center justify-center"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop View: Table */}
            <div className="hidden md:block bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="text-left py-3 px-4 text-slate-700 font-semibold text-sm">Patient</th>
                      <th className="text-left py-3 px-4 text-slate-700 font-semibold text-sm">Date</th>
                      <th className="text-left py-3 px-4 text-slate-700 font-semibold text-sm">Diagnosis</th>
                      <th className="text-left py-3 px-4 text-slate-700 font-semibold text-sm">Medicines</th>
                      <th className="text-left py-3 px-4 text-slate-700 font-semibold text-sm">Status</th>
                      <th className="text-left py-3 px-4 text-slate-700 font-semibold text-sm">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPrescriptions.map((prescription) => (
                      <tr key={prescription.id} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div>
                            <p className="font-medium text-slate-900">{prescription.patientName}</p>
                            <p className="text-sm text-slate-600">{prescription.patientPhone}</p>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700">{prescription.prescriptionDate}</td>
                        <td className="py-3 px-4 text-slate-700">{prescription.diagnosis || 'N/A'}</td>
                        <td className="py-3 px-4 text-slate-700">{prescription.medicines?.length || 0} medicines</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium flex items-center space-x-1 w-fit ${getStatusColor(prescription.status)}`}>
                            {getStatusIcon(prescription.status)}
                            <span className="capitalize">{prescription.status}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex space-x-2">
                            <Link
                              to={`/doctor/prescriptions/view/${prescription.id}`}
                              className="px-2.5 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-medium transition-colors"
                            >
                              View
                            </Link>
                            <Link
                              to={`/doctor/prescriptions/edit/${prescription.id}`}
                              className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-900 rounded-lg text-xs font-medium transition-colors"
                            >
                              Edit
                            </Link>
                            <button
                              onClick={() => handleDeletePrescription(prescription.id)}
                              className="px-2.5 py-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-lg text-xs font-medium transition-colors"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
