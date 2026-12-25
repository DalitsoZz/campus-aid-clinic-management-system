import { useState, useEffect, useRef, useCallback } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom'
import toast from 'react-hot-toast'
import LogoutButton from '../../../components/LogoutButton'
import {
  User,
  Calendar,
  Clock,
  Phone,
  Mail,
  Plus,
  Minus,
  Save,
  ArrowLeft,
  Pill,
  FileText,
  Search,
  AlertTriangle,
  CheckCircle,
  X,
  GraduationCap
} from 'lucide-react'
import { collection, addDoc, onSnapshot, query, orderBy, getDocs, doc, getDoc, updateDoc, where } from 'firebase/firestore'
import { db } from '../../../firebase/config'
import { resolveStudentUid } from '../../../utils/consultationUtils'

export default function CreatePrescription() {
  const { currentUser } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { id } = useParams()
  const medicineDropdownRef = useRef(null)
  const patientSearchRef = useRef(null)
  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(false)
  const [isEditMode, setIsEditMode] = useState(false)
  const [patients, setPatients] = useState([])
  const [medicines, setMedicines] = useState([])
  const [filteredMedicines, setFilteredMedicines] = useState([])
  const [showMedicineDropdown, setShowMedicineDropdown] = useState(false)
  const [showPatientModal, setShowPatientModal] = useState(false)

  const [searchTerm, setSearchTerm] = useState('')
  const [patientSearchTerm, setPatientSearchTerm] = useState('')
  const [filteredPatients, setFilteredPatients] = useState([])

  const [formData, setFormData] = useState({
    patientId: '',
    patientName: '',
    studentNumber: '',
    patientAge: '',
    patientGender: '',
    patientPhone: '',
    patientEmail: '',
    prescriptionDate: new Date().toISOString().split('T')[0],
    diagnosis: '',
    symptoms: '',
    medicines: [],
    instructions: '',
    followUpDate: '',
    status: 'active',
    notes: ''
  })

  // Fetch prescription data for editing
  const fetchPrescriptionData = useCallback(async () => {
    if (!id) return

    setInitialLoading(true)
    try {
      // First try to fetch as prescription
      const prescriptionRef = doc(db, 'prescriptions', id)
      const prescriptionSnap = await getDoc(prescriptionRef)

      if (prescriptionSnap.exists()) {
        const prescriptionData = prescriptionSnap.data()

        // This is edit mode - editing an existing prescription
        setIsEditMode(true)

        // Set form data
        setFormData({
          patientId: prescriptionData.patientId || '',
          patientName: prescriptionData.patientName || '',
          studentNumber: prescriptionData.studentNumber || prescriptionData.studentId || '',
          patientAge: prescriptionData.patientAge || '',
          patientGender: prescriptionData.patientGender || '',
          patientPhone: prescriptionData.patientPhone || '',
          patientEmail: prescriptionData.patientEmail || '',
          prescriptionDate: prescriptionData.prescriptionDate || new Date().toISOString().split('T')[0],
          diagnosis: prescriptionData.diagnosis || '',
          symptoms: prescriptionData.symptoms || '',
          medicines: prescriptionData.medicines || [],
          instructions: prescriptionData.instructions || '',
          followUpDate: prescriptionData.followUpDate || '',
          status: prescriptionData.status || 'active',
          notes: prescriptionData.notes || ''
        })

        toast.success('Prescription data loaded successfully')
      } else {
        // If not a prescription, try to fetch as appointment
        const appointmentRef = doc(db, 'appointments', id)
        const appointmentSnap = await getDoc(appointmentRef)

        if (appointmentSnap.exists()) {
          const appointmentData = appointmentSnap.data()

          // This is create mode - creating a new prescription from appointment
          setIsEditMode(false)

          // Pre-fill form with appointment data
          setFormData(prev => ({
            ...prev,
            patientId: appointmentData.id,
            patientName: appointmentData.patientName || appointmentData.studentName || '',
            studentNumber: appointmentData.studentNumber || appointmentData.studentId || '',
            patientAge: appointmentData.patientAge || '',
            patientGender: appointmentData.patientGender || '',
            patientPhone: appointmentData.patientPhone || '',
            patientEmail: appointmentData.patientEmail || '',
            symptoms: appointmentData.symptoms || '',
            notes: appointmentData.notes || ''
          }))

          toast.success(`Patient data loaded from appointment: ${appointmentData.patientName}`)
        } else {
          toast.error('Prescription or appointment not found')
          navigate('/doctor/prescriptions')
        }
      }
    } catch (error) {
      console.error('Error fetching data:', error)
      toast.error('Error loading data')
      navigate('/doctor/prescriptions')
    } finally {
      setInitialLoading(false)
    }
  }, [id, navigate])

  // Check if we're in edit mode and fetch data
  useEffect(() => {
    if (id) {
      // Check if this is a prescription ID (edit mode) or appointment ID (new prescription)
      fetchPrescriptionData()
    } else if (location.state?.patientName) {
      setFormData(prev => ({
        ...prev,
        patientId: location.state.patientId || '',
        patientName: location.state.patientName || '',
        studentNumber: location.state.studentNumber || location.state.studentId || '',
        patientPhone: location.state.patientPhone || location.state.phone || location.state.studentNumber || '',
        patientEmail: location.state.patientEmail || location.state.email || '',
        notes: location.state.symptoms || ''
      }))
    }
  }, [id, fetchPrescriptionData, location.state])

  // Fetch patients and medicines
  useEffect(() => {
    let active = true
    let unsubscribe

    const fetchData = async () => {
      try {
        const uniquePatients = []
        const patientMap = new Map()

        // 1. Fetch registered students from staffData (where role === 'student')
        try {
          const staffQuery = query(collection(db, 'staffData'), where('role', '==', 'student'))
          const staffSnap = await getDocs(staffQuery)
          staffSnap.docs.forEach(docSnap => {
            const data = docSnap.data()
            let age = data.age || ''
            if (!age && data.dateOfBirth) {
              const birthYear = new Date(data.dateOfBirth).getFullYear()
              if (!isNaN(birthYear)) {
                age = String(new Date().getFullYear() - birthYear)
              }
            }
            const phone = data.phone || data.phoneNumber || data.emergencyContact?.phone || ''
            const studentNum = data.studentNumber || data.studentId || ''
            const pObj = {
              id: docSnap.id,
              name: data.fullName || data.name || data.displayName || 'Student',
              studentNumber: studentNum,
              age: age,
              gender: data.gender || '',
              phone: phone,
              email: data.email || '',
              role: 'student'
            }
            const key = studentNum || data.email || docSnap.id
            if (!patientMap.has(key)) {
              patientMap.set(key, pObj)
              uniquePatients.push(pObj)
            }
          })
        } catch (e) {
          console.warn('Could not fetch students from staffData:', e)
        }

        // 2. Fetch active students from studentQueue
        try {
          const queueSnap = await getDocs(collection(db, 'studentQueue'))
          queueSnap.docs.forEach(docSnap => {
            const qData = docSnap.data()
            const sKey = (qData.studentNumber || qData.studentId || qData.studentName || '').trim()
            if (sKey && !patientMap.has(sKey)) {
              const pObj = {
                id: qData.studentUid || qData.studentId || docSnap.id,
                name: qData.studentName || 'Student',
                studentNumber: qData.studentNumber || qData.studentId || '',
                age: qData.age || '',
                gender: qData.gender || '',
                phone: qData.phone || qData.studentPhone || '',
                email: qData.email || qData.studentEmail || '',
                role: 'student'
              }
              patientMap.set(sKey, pObj)
              uniquePatients.push(pObj)
            }
          })
        } catch (e) {
          console.warn('Could not fetch studentQueue for patients list:', e)
        }

        // 3. Fetch patients from appointments (for walk-in or historical clinic entries)
        try {
          const appointmentsRef = collection(db, 'appointments')
          const appointmentsQuery = query(appointmentsRef, orderBy('createdAt', 'desc'))
          const appointmentsSnapshot = await getDocs(appointmentsQuery)

          appointmentsSnapshot.docs.forEach(docSnap => {
            const appointment = docSnap.data()
            const sKey = (appointment.studentNumber || appointment.studentId || appointment.patientPhone || appointment.patientName || '').trim()

            if (sKey && !patientMap.has(sKey)) {
              const pObj = {
                id: docSnap.id,
                name: appointment.patientName || appointment.studentName || 'Patient',
                studentNumber: appointment.studentNumber || appointment.studentId || '',
                age: appointment.patientAge || '',
                gender: appointment.patientGender || '',
                phone: appointment.patientPhone || '',
                email: appointment.patientEmail || '',
                lastVisit: appointment.appointmentDate
              }
              patientMap.set(sKey, pObj)
              uniquePatients.push(pObj)
            }
          })
        } catch (e) {
          console.warn('Could not fetch appointments for patients list:', e)
        }

        // Sort alphabetically by name
        uniquePatients.sort((a, b) => (a.name || '').localeCompare(b.name || ''))

        if (active) {
          setPatients(uniquePatients)
          setFilteredPatients(uniquePatients)
        }

        // 3. Fetch medicines
        const medicinesRef = collection(db, 'medicines')
        const medicinesQuery = query(medicinesRef, orderBy('name', 'asc'))

        unsubscribe = onSnapshot(medicinesQuery, (snapshot) => {
          if (!active) return
          const medicinesData = snapshot.docs.map(docSnap => ({
            id: docSnap.id,
            ...docSnap.data()
          }))
          setMedicines(medicinesData)
          setFilteredMedicines(medicinesData)
        })
      } catch (error) {
        if (active) {
          console.error('Error fetching data in CreatePrescription:', error)
          toast.error('Error loading patient and medicine directory')
        }
      }
    }

    fetchData()

    return () => {
      active = false
      if (unsubscribe) unsubscribe()
    }
  }, [])

  // Filter medicines based on search
  useEffect(() => {
    if (searchTerm) {
      const filtered = medicines.filter(medicine =>
        (medicine.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (medicine.category || '').toLowerCase().includes(searchTerm.toLowerCase())
      )
      setFilteredMedicines(filtered)
    } else {
      setFilteredMedicines(medicines)
    }
  }, [searchTerm, medicines])

  // Filter patients based on search
  useEffect(() => {
    if (patientSearchTerm.trim()) {
      const term = patientSearchTerm.toLowerCase().trim()
      const filtered = patients.filter(patient =>
        (patient.name || '').toLowerCase().includes(term) ||
        (patient.studentNumber || '').toLowerCase().includes(term) ||
        (patient.phone || '').toLowerCase().includes(term) ||
        (patient.email || '').toLowerCase().includes(term)
      )
      setFilteredPatients(filtered)
    } else {
      setFilteredPatients(patients)
    }
  }, [patientSearchTerm, patients])

  // Handle click outside dropdowns
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (medicineDropdownRef.current && !medicineDropdownRef.current.contains(event.target)) {
        setShowMedicineDropdown(false)
        setSearchTerm('')
      }
      if (patientSearchRef.current && !patientSearchRef.current.contains(event.target)) {
        setPatientSearchTerm('')
      }
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowMedicineDropdown(false)
        setShowPatientModal(false)
        setSearchTerm('')
        setPatientSearchTerm('')
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const handlePatientSelect = (patient) => {
    setFormData(prev => ({
      ...prev,
      patientId: patient.id || patient.studentNumber || '',
      patientName: patient.name || '',
      studentNumber: patient.studentNumber || '',
      patientAge: patient.age || '',
      patientGender: patient.gender || '',
      patientPhone: patient.phone || '',
      patientEmail: patient.email || ''
    }))
    setShowPatientModal(false)
    setPatientSearchTerm('')
    toast.success(`Selected student: ${patient.name}`)
  }

  const handleAddMedicine = (medicine) => {
    const existingMedicine = formData.medicines.find(m => m.id === medicine.id)

    if (existingMedicine) {
      toast.error('Medicine already added')
      return
    }

    const newMedicine = {
      id: medicine.id,
      name: medicine.name,
      category: medicine.category,
      dosage: '',
      frequency: '',
      duration: '',
      timing: 'after_meal',
      specialInstructions: ''
    }

    setFormData(prev => ({
      ...prev,
      medicines: [...prev.medicines, newMedicine]
    }))

    setShowMedicineDropdown(false)
    setSearchTerm('')
    toast.success(`Added ${medicine.name}`)
  }

  const handleRemoveMedicine = (medicineId) => {
    setFormData(prev => ({
      ...prev,
      medicines: prev.medicines.filter(m => m.id !== medicineId)
    }))
    toast.success('Medicine removed')
  }

  const handleMedicineChange = (medicineId, field, value) => {
    setFormData(prev => ({
      ...prev,
      medicines: prev.medicines.map(medicine =>
        medicine.id === medicineId
          ? { ...medicine, [field]: value }
          : medicine
      )
    }))
  }

  const validateForm = () => {
    if (!formData.patientName.trim()) {
      toast.error('Please enter or select a patient')
      return false
    }
    if (!formData.diagnosis.trim()) {
      toast.error('Please enter diagnosis')
      return false
    }
    if (formData.medicines.length === 0) {
      toast.error('Please add at least one medicine')
      return false
    }

    // Validate medicine details
    for (const medicine of formData.medicines) {
      if (!medicine.dosage.trim()) {
        toast.error(`Please enter dosage for ${medicine.name}`)
        return false
      }
      if (!medicine.frequency.trim()) {
        toast.error(`Please enter frequency for ${medicine.name}`)
        return false
      }
      if (!medicine.duration.trim()) {
        toast.error(`Please enter duration for ${medicine.name}`)
        return false
      }
    }

    return true
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!validateForm()) {
      return
    }

    setLoading(true)

    try {
      const prescriptionData = {
        ...formData,
        studentNumber: formData.studentNumber || '',
        studentId: formData.studentNumber || formData.patientId || '',
        doctorName: currentUser.displayName || 'Unknown Doctor',
        doctorId: currentUser.uid,
        updatedAt: new Date().toISOString()
      }

      if (isEditMode) {
        // Update existing prescription
        const prescriptionRef = doc(db, 'prescriptions', id)
        await updateDoc(prescriptionRef, prescriptionData)
        toast.success('Prescription updated successfully!')
      } else {
        // Create new prescription
        prescriptionData.createdAt = new Date().toISOString()
        const prescriptionRef = await addDoc(collection(db, 'prescriptions'), prescriptionData)
        toast.success('Prescription created successfully!')

        // Send notification to student
        try {
          const studentUserId = await resolveStudentUid({
            studentUid: formData.patientId,
            studentNumber: formData.studentNumber,
            studentId: formData.studentNumber,
            email: formData.patientEmail
          })

          if (studentUserId) {
            await addDoc(collection(db, 'notifications'), {
              userId: studentUserId,
              title: 'New Prescription',
              message: `Dr. ${currentUser.displayName || 'Doctor'} has prescribed medication for you. Please review your prescription details.`,
              type: 'prescription',
              relatedId: prescriptionRef.id,
              createdAt: new Date().toISOString(),
              read: false,
              readAt: null
            })
          }
        } catch (notifErr) {
          console.warn('Could not send prescription notification to student:', notifErr)
        }
      }

      navigate('/doctor/prescriptions')
    } catch (error) {
      console.error('Error saving prescription:', error)
      toast.error(`Error saving prescription: ${error.message}`)
    } finally {
      setLoading(false)
    }
  }



  return (
    <div className="text-slate-900">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 p-4 shadow-sm">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="flex items-center space-x-3">
            <Link
              to="/doctor/prescriptions"
              className="flex items-center space-x-2 px-3 py-2 bg-cyan-50 hover:bg-cyan-100 text-cyan-700 rounded-lg transition-colors border border-cyan-200"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="text-sm font-medium">Back to Prescriptions</span>
            </Link>
            <div className="w-10 h-10 bg-cyan-100 rounded-xl flex items-center justify-center">
              <FileText className="w-6 h-6 text-cyan-700" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">{isEditMode ? 'Edit Prescription' : 'Create Prescription'}</h1>
              <p className="text-sm text-slate-600 hidden sm:block">
                {isEditMode ? 'Update prescription details' : id ? 'Create prescription from appointment' : 'Write a new prescription for patient'}
              </p>
            </div>
          </div>
          <LogoutButton />
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto p-6">
        {initialLoading ? (
          <div className="flex items-center justify-center min-h-96">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-500 mx-auto mb-4"></div>
              <p className="text-slate-600">Loading prescription data...</p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Patient Selection */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <h2 className="text-lg font-semibold mb-4 flex items-center space-x-2 text-slate-900">
                <User className="w-5 h-5 text-cyan-600" />
                <span>Patient / Student Information</span>
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div ref={patientSearchRef} className="relative">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Patient / Student Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Type student name to search..."
                      value={formData.patientName}
                      onChange={(e) => {
                        setFormData(prev => ({ ...prev, patientName: e.target.value }))
                        setPatientSearchTerm(e.target.value)
                      }}
                      onFocus={() => {
                        if (formData.patientName) {
                          setPatientSearchTerm(formData.patientName)
                        }
                      }}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100 focus:outline-none"
                    />
                    {formData.patientName && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormData(prev => ({ ...prev, patientName: '' }))
                          setPatientSearchTerm('')
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {/* Patient search dropdown */}
                  {patientSearchTerm && filteredPatients.length > 0 && (
                    <div className="absolute z-10 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto">
                      {filteredPatients.slice(0, 10).map((patient) => (
                        <button
                          key={patient.id || patient.studentNumber || patient.name}
                          type="button"
                          onClick={() => handlePatientSelect(patient)}
                          className="w-full px-4 py-3 text-left hover:bg-slate-50 border-b border-slate-100 last:border-b-0 text-slate-900 flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="font-medium text-slate-900">{patient.name}</div>
                            <div className="text-sm text-slate-500">
                              {patient.studentNumber ? `ID: ${patient.studentNumber}` : ''} {patient.email ? `• ${patient.email}` : ''}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {formData.studentNumber && (
                    <div className="mt-1 flex items-center space-x-1.5 text-xs text-cyan-600 font-medium">
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Linked Student ID: {formData.studentNumber}</span>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Student ID / Number</label>
                  <input
                    type="text"
                    value={formData.studentNumber || ''}
                    onChange={(e) => setFormData(prev => ({ ...prev, studentNumber: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100 focus:outline-none"
                    placeholder="e.g. 2021409350"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Prescription Date</label>
                  <input
                    type="date"
                    value={formData.prescriptionDate}
                    onChange={(e) => setFormData(prev => ({ ...prev, prescriptionDate: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Patient Age</label>
                  <input
                    type="text"
                    value={formData.patientAge}
                    onChange={(e) => setFormData(prev => ({ ...prev, patientAge: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100 focus:outline-none"
                    placeholder="Age"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Patient Gender</label>
                  <select
                    value={formData.patientGender}
                    onChange={(e) => setFormData(prev => ({ ...prev, patientGender: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100 focus:outline-none"
                  >
                    <option value="" className="text-black">Select Gender</option>
                    <option value="Male" className="text-black">Male</option>
                    <option value="Female" className="text-black">Female</option>
                    <option value="Other" className="text-black">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Phone Number</label>
                  <input
                    type="tel"
                    value={formData.patientPhone}
                    onChange={(e) => setFormData(prev => ({ ...prev, patientPhone: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100 focus:outline-none"
                    placeholder="Phone number"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">Email Address</label>
                  <input
                    type="email"
                    value={formData.patientEmail}
                    onChange={(e) => setFormData(prev => ({ ...prev, patientEmail: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100 focus:outline-none"
                    placeholder="Email address"
                  />
                </div>
              </div>
            </div>

            {/* Diagnosis and Symptoms */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <h2 className="text-lg font-semibold mb-4 flex items-center space-x-2 text-slate-900">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
                <span>Diagnosis & Symptoms</span>
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Diagnosis</label>
                  <textarea
                    value={formData.diagnosis}
                    onChange={(e) => setFormData(prev => ({ ...prev, diagnosis: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                    rows="3"
                    placeholder="Enter diagnosis..."
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Symptoms</label>
                  <textarea
                    value={formData.symptoms}
                    onChange={(e) => setFormData(prev => ({ ...prev, symptoms: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                    rows="3"
                    placeholder="Enter symptoms..."
                  />
                </div>
              </div>
            </div>

            {/* Medicines */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-semibold flex items-center space-x-2 text-slate-900">
                  <Pill className="w-5 h-5 text-cyan-400" />
                  <span>Medicines ({formData.medicines.length})</span>
                </h2>

                <button
                  type="button"
                  onClick={() => setShowMedicineDropdown(!showMedicineDropdown)}
                  className="flex items-center space-x-2 px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-slate-900 rounded-lg transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Medicine</span>
                </button>
              </div>

              {/* Medicine Search Dropdown */}
              {showMedicineDropdown && (
                <div className="mb-4" ref={medicineDropdownRef}>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Search medicines..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                      autoFocus
                    />
                  </div>

                  <div className="mt-2 max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-xl">
                    {filteredMedicines.length > 0 ? (
                      filteredMedicines.map((medicine) => {
                        const inStock = (medicine.stockQuantity || 0) > 0
                        return (
                          <button
                            key={medicine.id}
                            type="button"
                            onClick={() => handleAddMedicine(medicine)}
                            className="w-full px-4 py-3 text-left hover:bg-slate-50 border-b border-slate-100 last:border-b-0 text-slate-900 flex items-center justify-between gap-3"
                          >
                            <div>
                              <div className="font-medium text-slate-900">{medicine.name}</div>
                              <div className="text-sm text-slate-500">
                                {medicine.category} • {medicine.strength || ''} {medicine.form || ''}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                                inStock ? 'bg-cyan-100 text-cyan-800' : 'bg-rose-100 text-rose-800'
                              }`}>
                                {inStock ? `Available (${medicine.stockQuantity || 0})` : 'Out of Stock'}
                              </span>
                            </div>
                          </button>
                        )
                      })
                    ) : (
                      <div className="px-4 py-3 text-slate-500 text-center">
                        {searchTerm ? 'No medicines found matching your search.' : 'No medicines available. Add medicines first.'}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Added Medicines */}
              <div className="space-y-4">
                {formData.medicines.map((medicine) => {
                  const stockItem = medicines.find(m => m.id === medicine.id || m.name?.toLowerCase() === medicine.name?.toLowerCase())
                  const isAvailable = stockItem ? (stockItem.stockQuantity || 0) > 0 : true
                  return (
                  <div key={medicine.id} className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-medium">{medicine.name}</h3>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                            isAvailable ? 'bg-cyan-100 text-cyan-800' : 'bg-rose-100 text-rose-800'
                          }`}>
                            {isAvailable ? `Available (${stockItem?.stockQuantity ?? 'In Stock'})` : 'Out of Stock'}
                          </span>
                        </div>
                        <p className="text-sm text-slate-500">{medicine.category}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveMedicine(medicine.id)}
                        className="text-slate-400 hover:text-red-500 transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Dosage</label>
                        <input
                          type="text"
                          value={medicine.dosage}
                          onChange={(e) => handleMedicineChange(medicine.id, 'dosage', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none text-sm"
                          placeholder="e.g., 500mg"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Frequency</label>
                        <input
                          type="text"
                          value={medicine.frequency}
                          onChange={(e) => handleMedicineChange(medicine.id, 'frequency', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none text-sm"
                          placeholder="e.g., Twice daily"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Duration</label>
                        <input
                          type="text"
                          value={medicine.duration}
                          onChange={(e) => handleMedicineChange(medicine.id, 'duration', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none text-sm"
                          placeholder="e.g., 7 days"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Timing</label>
                        <select
                          value={medicine.timing}
                          onChange={(e) => handleMedicineChange(medicine.id, 'timing', e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 focus:border-cyan-500 focus:outline-none text-sm"
                        >
                          <option value="after_meal">After Meal</option>
                          <option value="before_meal">Before Meal</option>
                          <option value="empty_stomach">Empty Stomach</option>
                          <option value="bedtime">Bedtime</option>
                          <option value="as_needed">As Needed</option>
                        </select>
                      </div>
                    </div>

                    <div className="mt-3">
                      <label className="block text-sm font-medium text-slate-700 mb-1">Special Instructions</label>
                      <input
                        type="text"
                        value={medicine.specialInstructions}
                        onChange={(e) => handleMedicineChange(medicine.id, 'specialInstructions', e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-900 placeholder-slate-400 focus:border-cyan-500 focus:outline-none text-sm"
                        placeholder="Any special instructions..."
                      />
                    </div>
                  </div>
                )})}
              </div>
            </div>

            {/* Instructions and Follow-up */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
              <h2 className="text-lg font-semibold mb-4 flex items-center space-x-2 text-slate-900">
                <CheckCircle className="w-5 h-5 text-cyan-400" />
                <span>Instructions & Follow-up</span>
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">General Instructions</label>
                  <textarea
                    value={formData.instructions}
                    onChange={(e) => setFormData(prev => ({ ...prev, instructions: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                    rows="3"
                    placeholder="General instructions for the patient..."
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Follow-up Date</label>
                    <input
                      type="date"
                      value={formData.followUpDate}
                      onChange={(e) => setFormData(prev => ({ ...prev, followUpDate: e.target.value }))}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Status</label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData(prev => ({ ...prev, status: e.target.value }))}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 focus:border-cyan-500 focus:outline-none"
                    >
                      <option value="active" className="text-black">Active</option>
                      <option value="completed" className="text-black">Completed</option>
                      <option value="discontinued" className="text-black">Discontinued</option>
                      <option value="pending" className="text-black">Pending</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Additional Notes</label>
                  <textarea
                    value={formData.notes}
                    onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                    rows="3"
                    placeholder="Any additional notes..."
                  />
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <div className="flex justify-end space-x-4">
              <Link
                to="/doctor/prescriptions"
                className="px-6 py-3 border border-white/20 text-white rounded-lg hover:bg-white/10 transition-colors"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={loading}
                className="flex items-center space-x-2 px-6 py-3 bg-cyan-500 hover:bg-cyan-600 text-slate-900 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{loading ? (isEditMode ? 'Updating...' : 'Creating...') : (isEditMode ? 'Update Prescription' : 'Create Prescription')}</span>
              </button>
            </div>
          </form>
        )}
      </main>

      {/* Student / Patient Selection Modal */}
      {showPatientModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-cyan-50 to-sky-50">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-cyan-600 flex items-center justify-center text-white shadow-sm">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Select Student</h3>
                  <p className="text-xs text-slate-500">
                    Search and select a student from the university registry ({filteredPatients.length} found)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPatientModal(false)
                  setPatientSearchTerm('')
                }}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-white/80 transition-colors"
                title="Close (Esc)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search Input Bar */}
            <div className="p-4 border-b border-slate-100 bg-slate-50">
              <div className="relative">
                <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  placeholder="Type student name, student ID (e.g. 2021...), email, or phone..."
                  value={patientSearchTerm}
                  onChange={(e) => setPatientSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 text-sm focus:border-cyan-500 focus:ring-2 focus:ring-cyan-200 focus:outline-none shadow-sm"
                />
                {patientSearchTerm && (
                  <button
                    type="button"
                    onClick={() => setPatientSearchTerm('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Student List */}
            <div className="max-h-96 overflow-y-auto p-4 space-y-2">
              {filteredPatients.length === 0 ? (
                <div className="text-center py-10">
                  <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-400">
                    <Search className="w-6 h-6" />
                  </div>
                  <p className="text-slate-700 font-medium">No students found</p>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    {patientSearchTerm
                      ? `No student matching "${patientSearchTerm}". You can type their details directly into the form.`
                      : 'No students found in the system registry.'}
                  </p>
                  {patientSearchTerm && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormData(prev => ({
                          ...prev,
                          patientName: patientSearchTerm
                        }))
                        setShowPatientModal(false)
                        setPatientSearchTerm('')
                      }}
                      className="mt-3 inline-block text-xs font-semibold text-cyan-600 hover:text-cyan-700 underline"
                    >
                      Use "{patientSearchTerm}" as patient name
                    </button>
                  )}
                </div>
              ) : (
                filteredPatients.map((patient) => {
                  const isSelected = formData.patientId === patient.id || (formData.studentNumber && formData.studentNumber === patient.studentNumber)
                  return (
                    <div
                      key={patient.id || patient.studentNumber || patient.name}
                      onClick={() => handlePatientSelect(patient)}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between hover:shadow-sm ${
                        isSelected
                          ? 'border-cyan-500 bg-cyan-50/60 ring-1 ring-cyan-500'
                          : 'border-slate-200 bg-white hover:border-cyan-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-cyan-100 text-cyan-700 font-bold flex items-center justify-center text-sm flex-shrink-0">
                          {(patient.name || 'S').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center space-x-2">
                            <span className="font-semibold text-slate-900 text-sm truncate">
                              {patient.name}
                            </span>
                            {patient.studentNumber && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-cyan-100 text-cyan-800">
                                ID: {patient.studentNumber}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-0.5">
                            {patient.email && (
                              <span className="truncate max-w-[180px]">{patient.email}</span>
                            )}
                            {patient.phone && (
                              <span>Tel: {patient.phone}</span>
                            )}
                            {patient.gender && (
                              <span>• {patient.gender}</span>
                            )}
                            {patient.age && (
                              <span>• {patient.age} yrs</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handlePatientSelect(patient)
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex-shrink-0 ml-3 ${
                          isSelected
                            ? 'bg-cyan-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-cyan-600 hover:text-white'
                        }`}
                      >
                        {isSelected ? 'Selected' : 'Select'}
                      </button>
                    </div>
                  )
                })
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
              <span>Press <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded text-slate-700 text-[10px] font-mono">ESC</kbd> to close</span>
              <button
                type="button"
                onClick={() => {
                  setShowPatientModal(false)
                  setPatientSearchTerm('')
                }}
                className="px-4 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-medium transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
