import { useState, useEffect, useCallback } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { collection, addDoc, updateDoc, doc, getDoc, serverTimestamp, query, getDocs, orderBy } from 'firebase/firestore'
import { db } from '../../../firebase/config'
import { toast } from 'react-hot-toast'
import { 
  ArrowLeft, 
  Plus, 
  Trash2, 
  Save, 
  User, 
  Phone, 
  Calendar,
  DollarSign,
  FileText,
  AlertCircle,
  Zap,
  Clock,
  CheckCircle,
  Search,
  Filter,
  X
} from 'lucide-react'

export default function CreateInvoice() {
  const navigate = useNavigate()
  const { id } = useParams() // Get invoice ID if editing
  const [loading, setLoading] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [patients, setPatients] = useState([])
  const [selectedPatient, setSelectedPatient] = useState(null)
  const [showPatientModal, setShowPatientModal] = useState(false)
  const [patientSearchTerm, setPatientSearchTerm] = useState('')
  const [showQuickServices, setShowQuickServices] = useState(false)
  
  // Predefined common services for quick selection
  const commonServices = [
    { description: 'Consultation Fee', unitPrice: 500, category: 'consultation' },
    { description: 'Follow-up Consultation', unitPrice: 300, category: 'consultation' },
    { description: 'Emergency Consultation', unitPrice: 800, category: 'consultation' },
    { description: 'Blood Test', unitPrice: 400, category: 'lab' },
    { description: 'X-Ray', unitPrice: 600, category: 'imaging' },
    { description: 'ECG', unitPrice: 350, category: 'cardiology' },
    { description: 'Ultrasound', unitPrice: 1200, category: 'imaging' },
    { description: 'Dental Cleaning', unitPrice: 800, category: 'dental' },
    { description: 'Dental Filling', unitPrice: 1500, category: 'dental' },
    { description: 'Physiotherapy Session', unitPrice: 700, category: 'therapy' },
    { description: 'Medicine Dispensing', unitPrice: 200, category: 'pharmacy' },
    { description: 'Suturing', unitPrice: 1000, category: 'procedure' },
    { description: 'Dressing Change', unitPrice: 300, category: 'procedure' },
    { description: 'Injection', unitPrice: 150, category: 'procedure' },
    { description: 'Vaccination', unitPrice: 400, category: 'vaccination' }
  ]
  
  const [invoiceData, setInvoiceData] = useState({
    patientId: '',
    patientName: '',
    patientPhone: '',
    patientEmail: '',
    patientAddress: '',
    invoiceDate: new Date().toISOString().split('T')[0],
    dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    items: [
      {
        description: '',
        quantity: 1,
        unitPrice: 0,
        amount: 0
      }
    ],
    taxRate: 18,
    discount: 0,
    notes: '',
    terms: 'Payment due within 7 days of invoice date.',
    status: 'pending'
  })

  // Fetch patients from database
  const fetchPatients = useCallback(async () => {
    try {
      // Fetch patients from appointments (same as prescription page)
      const appointmentsRef = collection(db, 'appointments')
      const appointmentsQuery = query(appointmentsRef, orderBy('createdAt', 'desc'))
      const appointmentsSnapshot = await getDocs(appointmentsQuery)
      
      const uniquePatients = []
      const patientMap = new Map()
      
      appointmentsSnapshot.docs.forEach(doc => {
        const appointment = doc.data()
        const patientKey = `${appointment.patientName}-${appointment.patientPhone}`
        
        if (!patientMap.has(patientKey)) {
          patientMap.set(patientKey, {
            id: patientKey,
            name: appointment.patientName,
            age: appointment.patientAge,
            gender: appointment.patientGender,
            phone: appointment.patientPhone,
            email: appointment.patientEmail,
            address: appointment.patientAddress || '',
            lastVisit: appointment.appointmentDate
          })
          uniquePatients.push(patientMap.get(patientKey))
        }
      })
      
      setPatients(uniquePatients)
    } catch (error) {
      console.error('Error fetching patients:', error)
      // Fallback to sample data if collection doesn't exist
      const samplePatients = [
        { id: '1', name: 'John Doe', phone: '+91 98765 43210', email: 'john@example.com', address: '123 Main St, City', age: '35', gender: 'Male', lastVisit: '2024-01-15' },
        { id: '2', name: 'Jane Smith', phone: '+91 98765 43211', email: 'jane@example.com', address: '456 Oak Ave, Town', age: '28', gender: 'Female', lastVisit: '2024-01-20' },
        { id: '3', name: 'Mike Johnson', phone: '+91 98765 43212', email: 'mike@example.com', address: '789 Pine Rd, Village', age: '42', gender: 'Male', lastVisit: '2024-01-18' }
      ]
      setPatients(samplePatients)
    }
  }, [])

  // Load existing invoice data for editing
  const loadInvoiceData = useCallback(async () => {
    try {
      const invoiceDoc = await getDoc(doc(db, 'invoices', id))
      if (invoiceDoc.exists()) {
        const data = invoiceDoc.data()
        
        // Set invoice data
        setInvoiceData({
          ...data,
          invoiceDate: data.invoiceDate ? new Date(data.invoiceDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
          dueDate: data.dueDate ? new Date(data.dueDate).toISOString().split('T')[0] : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        })
        
        // Set selected patient
        if (data.patientId) {
          setSelectedPatient({
            id: data.patientId,
            name: data.patientName,
            phone: data.patientPhone,
            email: data.patientEmail,
            address: data.patientAddress
          })
        }
      }
    } catch (error) {
      console.error('Error loading invoice data:', error)
      toast.error('Error loading invoice data. Please try again.')
    }
  }, [id])

  // Fetch patients and services on component mount
  useEffect(() => {
    fetchPatients()
    
    // If we have an ID, we're editing an existing invoice
    if (id) {
      setIsEditing(true)
      loadInvoiceData()
    }
  }, [id, fetchPatients, loadInvoiceData])

  // Calculate invoice totals as render logic
  const subtotal = invoiceData.items.reduce((sum, item) => sum + (item.amount || 0), 0)
  const taxAmount = (subtotal * invoiceData.taxRate) / 100
  const totalAmount = subtotal + taxAmount - invoiceData.discount

  // Filter patients based on search term as render logic
  const filteredPatients = patientSearchTerm
    ? patients.filter(patient =>
        patient.name?.toLowerCase().includes(patientSearchTerm.toLowerCase()) ||
        patient.phone?.includes(patientSearchTerm) ||
        patient.email?.toLowerCase().includes(patientSearchTerm.toLowerCase())
      )
    : patients

  // Handle patient selection from modal
  const handlePatientSelect = (patient) => {
    setSelectedPatient(patient)
    setInvoiceData(prev => ({
      ...prev,
      patientId: patient.id,
      patientName: patient.name || '',
      patientPhone: patient.phone || '',
      patientEmail: patient.email || '',
      patientAddress: patient.address || ''
    }))
    setShowPatientModal(false)
    setPatientSearchTerm('')
  }

  // Quick add service from predefined list
  const quickAddService = (service) => {
    const newItem = {
      description: service.description,
      quantity: 1,
      unitPrice: service.unitPrice,
      amount: service.unitPrice
    }
    
    setInvoiceData(prev => ({
      ...prev,
      items: [...prev.items, newItem]
    }))
    
    setShowQuickServices(false)
  }

  // Add multiple common services at once
  const addCommonServices = (category) => {
    const categoryServices = commonServices.filter(service => service.category === category)
    const newItems = categoryServices.map(service => ({
      description: service.description,
      quantity: 1,
      unitPrice: service.unitPrice,
      amount: service.unitPrice
    }))
    
    setInvoiceData(prev => ({
      ...prev,
      items: [...prev.items, ...newItems]
    }))
  }

  // Auto-fill based on appointment type (if available)
  const autoFillFromAppointment = () => {
    // This could be enhanced to pull from actual appointments
    const appointmentServices = [
      { description: 'Consultation Fee', unitPrice: 500, quantity: 1 },
      { description: 'Blood Test', unitPrice: 400, quantity: 1 },
      { description: 'Medicine Dispensing', unitPrice: 200, quantity: 1 }
    ]
    
    const newItems = appointmentServices.map(service => ({
      ...service,
      amount: service.unitPrice * service.quantity
    }))
    
    setInvoiceData(prev => ({
      ...prev,
      items: newItems
    }))
  }

  // Handle item changes
  const handleItemChange = (index, field, value) => {
    const newItems = [...invoiceData.items]
    newItems[index] = { ...newItems[index], [field]: value }
    
    // Calculate amount for this item
    if (field === 'quantity' || field === 'unitPrice') {
      const quantity = field === 'quantity' ? value : newItems[index].quantity
      const unitPrice = field === 'unitPrice' ? value : newItems[index].unitPrice
      newItems[index].amount = quantity * unitPrice
    }
    
    setInvoiceData(prev => ({ ...prev, items: newItems }))
  }

  // Add new item
  const addItem = () => {
    setInvoiceData(prev => ({
      ...prev,
      items: [
        ...prev.items,
        {
          description: '',
          quantity: 1,
          unitPrice: 0,
          amount: 0
        }
      ]
    }))
  }

  // Remove item
  const removeItem = (index) => {
    if (invoiceData.items.length > 1) {
      const newItems = invoiceData.items.filter((_, i) => i !== index)
      setInvoiceData(prev => ({ ...prev, items: newItems }))
    }
  }

  // Clear all items
  const clearAllItems = () => {
    setInvoiceData(prev => ({
      ...prev,
      items: [{
        description: '',
        quantity: 1,
        unitPrice: 0,
        amount: 0
      }]
    }))
  }

  // Handle form submission
  const handleSubmit = async (e) => {
    e.preventDefault()
    
    if (!invoiceData.patientName || !invoiceData.patientPhone) {
      toast.error('Please select a patient')
      return
    }

    if (invoiceData.items.some(item => !item.description || item.amount <= 0)) {
      toast.error('Please fill in all item details')
      return
    }

    setLoading(true)
    try {
      if (isEditing) {
        // Update existing invoice
        const invoiceToUpdate = {
          ...invoiceData,
          subtotal,
          taxAmount,
          totalAmount,
          updatedAt: serverTimestamp()
        }
        
        await updateDoc(doc(db, 'invoices', id), invoiceToUpdate)
        toast.success('Invoice updated successfully!')
      } else {
        // Create new invoice
        const invoiceNumber = `INV-${Date.now()}-${Math.floor(Math.random() * 1000)}`
        
        const invoiceToSave = {
          ...invoiceData,
          invoiceNumber,
          subtotal,
          taxAmount,
          totalAmount,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }

        await addDoc(collection(db, 'invoices'), invoiceToSave)
        toast.success('Invoice created successfully!')
      }
      
      navigate('/receptionist/billing')
    } catch (error) {
      console.error('Error saving invoice:', error)
      toast.error(`Error ${isEditing ? 'updating' : 'creating'} invoice. Please try again.`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16 md:pb-8">
      {/* Header */}
      <header className="bg-white/90 backdrop-blur-md border-b border-slate-200 p-4 sticky top-0 z-20 shadow-xs">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={() => navigate('/receptionist/billing')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-slate-100 rounded-xl transition-colors text-slate-600"
              aria-label="Back to billing"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-10 h-10 bg-cyan-50 border border-cyan-100 rounded-xl flex items-center justify-center">
              <FileText className="w-6 h-6 text-cyan-600" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">{isEditing ? 'Edit Invoice' : 'Create New Invoice'}</h1>
              <p className="text-xs sm:text-sm text-slate-500">{isEditing ? 'Modify invoice details' : 'Generate invoice for patient services'}</p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-4 sm:py-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Patient Information */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs">
            <h2 className="text-base sm:text-lg font-bold mb-4 flex items-center space-x-2 text-slate-900">
              <User className="w-5 h-5 text-cyan-600" />
              <span>Patient Information</span>
            </h2>
            
            {/* Patient Selection */}
            <div className="mb-4">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                Select Patient *
              </label>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowPatientModal(true)}
                  className="flex-1 min-h-[44px] bg-cyan-600 hover:bg-cyan-700 text-white font-semibold px-4 py-2.5 rounded-xl transition-colors flex items-center justify-center space-x-2 shadow-sm text-sm"
                >
                  <User className="w-4 h-4" />
                  <span>{selectedPatient ? 'Change Patient' : 'Select Registered Patient'}</span>
                </button>
              </div>
              
              {/* Selected Patient Display */}
              {selectedPatient && (
                <div className="mt-3.5 p-3.5 bg-cyan-50/60 rounded-xl border border-cyan-200/80">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm sm:text-base">{selectedPatient.name}</h3>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {selectedPatient.age} years, {selectedPatient.gender} • {selectedPatient.phone}
                      </div>
                      {selectedPatient.email && (
                        <div className="text-xs text-slate-500 mt-0.5">{selectedPatient.email}</div>
                      )}
                      {selectedPatient.address && (
                        <div className="text-xs text-slate-500 mt-0.5">{selectedPatient.address}</div>
                      )}
                    </div>
                    <div className="text-cyan-600">
                      <User className="w-6 h-6" />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Patient Name *
                </label>
                <input
                  type="text"
                  required
                  value={invoiceData.patientName}
                  onChange={(e) => setInvoiceData(prev => ({ ...prev, patientName: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base placeholder-slate-400 focus:bg-white focus:border-cyan-500 focus:outline-none transition-colors"
                  placeholder="Enter patient name"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={invoiceData.patientPhone}
                  onChange={(e) => setInvoiceData(prev => ({ ...prev, patientPhone: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base placeholder-slate-400 focus:bg-white focus:border-cyan-500 focus:outline-none transition-colors"
                  placeholder="Enter phone number"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  value={invoiceData.patientEmail}
                  onChange={(e) => setInvoiceData(prev => ({ ...prev, patientEmail: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base placeholder-slate-400 focus:bg-white focus:border-cyan-500 focus:outline-none transition-colors"
                  placeholder="Enter email address"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Address
                </label>
                <input
                  type="text"
                  value={invoiceData.patientAddress}
                  onChange={(e) => setInvoiceData(prev => ({ ...prev, patientAddress: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base placeholder-slate-400 focus:bg-white focus:border-cyan-500 focus:outline-none transition-colors"
                  placeholder="Enter address"
                />
              </div>
            </div>
          </div>

          {/* Invoice Details */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs">
            <h2 className="text-base sm:text-lg font-bold mb-4 flex items-center space-x-2 text-slate-900">
              <Calendar className="w-5 h-5 text-indigo-600" />
              <span>Invoice Details</span>
            </h2>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Invoice Date
                </label>
                <input
                  type="date"
                  value={invoiceData.invoiceDate}
                  onChange={(e) => setInvoiceData(prev => ({ ...prev, invoiceDate: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base focus:bg-white focus:border-cyan-500 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Due Date
                </label>
                <input
                  type="date"
                  value={invoiceData.dueDate}
                  onChange={(e) => setInvoiceData(prev => ({ ...prev, dueDate: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base focus:bg-white focus:border-cyan-500 focus:outline-none transition-colors"
                />
              </div>
            </div>
          </div>

          {/* Quick Service Selection */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
              <h2 className="text-base sm:text-lg font-bold flex items-center space-x-2 text-slate-900">
                <Zap className="w-5 h-5 text-amber-500" />
                <span>Quick Services</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowQuickServices(!showQuickServices)}
                className="min-h-[40px] bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-3.5 py-1.5 rounded-xl font-semibold text-xs flex items-center space-x-1.5 transition-colors shadow-xs"
              >
                <Filter className="w-3.5 h-3.5" />
                <span>{showQuickServices ? 'Hide Shortcuts' : 'Show Shortcuts'}</span>
              </button>
            </div>

            {showQuickServices && (
              <div className="space-y-3.5">
                {/* Category-based quick add buttons */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => addCommonServices('consultation')}
                    className="min-h-[40px] bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 text-cyan-800 font-semibold px-2.5 py-2 rounded-xl transition-colors text-xs"
                  >
                    + Consultation
                  </button>
                  <button
                    type="button"
                    onClick={() => addCommonServices('lab')}
                    className="min-h-[40px] bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 text-cyan-800 font-semibold px-2.5 py-2 rounded-xl transition-colors text-xs"
                  >
                    + Lab
                  </button>
                  <button
                    type="button"
                    onClick={() => addCommonServices('imaging')}
                    className="min-h-[40px] bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 font-semibold px-2.5 py-2 rounded-xl transition-colors text-xs"
                  >
                    + Imaging
                  </button>
                  <button
                    type="button"
                    onClick={() => addCommonServices('dental')}
                    className="min-h-[40px] bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 font-semibold px-2.5 py-2 rounded-xl transition-colors text-xs"
                  >
                    + Dental
                  </button>
                </div>

                {/* Auto-fill from appointment */}
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={autoFillFromAppointment}
                    className="w-full sm:w-auto min-h-[44px] bg-cyan-700 hover:bg-cyan-800 text-white font-semibold px-5 py-2.5 rounded-xl transition-colors flex items-center justify-center space-x-2 text-xs sm:text-sm shadow-sm"
                  >
                    <Clock className="w-4 h-4" />
                    <span>Auto-fill from Appointment</span>
                  </button>
                </div>

                {/* Individual service selection */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pt-1">
                  {commonServices.map((service, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => quickAddService(service)}
                      className="bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 p-2.5 rounded-xl transition-colors text-left flex justify-between items-center"
                    >
                      <div className="font-semibold text-xs truncate pr-2">{service.description}</div>
                      <div className="text-xs font-bold text-cyan-700 shrink-0">₹{service.unitPrice}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Invoice Items */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs">
            <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
              <h2 className="text-base sm:text-lg font-bold flex items-center space-x-2 text-slate-900">
                <DollarSign className="w-5 h-5 text-cyan-600" />
                <span>Invoice Items</span>
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={clearAllItems}
                  className="min-h-[40px] px-3 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold rounded-xl transition-colors text-xs"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={addItem}
                  className="min-h-[40px] px-3.5 bg-cyan-600 hover:bg-cyan-700 text-white font-semibold rounded-xl flex items-center space-x-1.5 transition-colors text-xs shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Item</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {invoiceData.items.map((item, index) => (
                <div key={index} className="p-3.5 bg-slate-50/70 border border-slate-200/70 rounded-xl space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                      Description *
                    </label>
                    <input
                      type="text"
                      required
                      value={item.description}
                      onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                      className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 text-base placeholder-slate-400 focus:border-cyan-500 focus:outline-none"
                      placeholder="Service or item description"
                    />
                  </div>

                  <div className="grid grid-cols-12 gap-2.5 items-end">
                    <div className="col-span-4 sm:col-span-3">
                      <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        Qty
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(e) => handleItemChange(index, 'quantity', parseInt(e.target.value) || 1)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 text-base focus:border-cyan-500 focus:outline-none"
                      />
                    </div>

                    <div className="col-span-4 sm:col-span-4">
                      <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        Price (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.unitPrice}
                        onChange={(e) => handleItemChange(index, 'unitPrice', parseFloat(e.target.value) || 0)}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 text-base focus:border-cyan-500 focus:outline-none"
                      />
                    </div>

                    <div className="col-span-3 sm:col-span-4">
                      <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        Total
                      </label>
                      <div className="px-3 py-2 bg-cyan-50/70 border border-cyan-200 rounded-lg text-cyan-800 font-bold text-sm tabular-nums">
                        ₹{item.amount?.toLocaleString() || '0'}
                      </div>
                    </div>

                    <div className="col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeItem(index)}
                        disabled={invoiceData.items.length === 1}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-rose-600 hover:bg-rose-50 rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                        title="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Invoice Summary */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 mb-4">Invoice Summary</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Tax Rate (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={invoiceData.taxRate}
                    onChange={(e) => setInvoiceData(prev => ({ ...prev, taxRate: parseFloat(e.target.value) || 0 }))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base focus:bg-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Discount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={invoiceData.discount}
                    onChange={(e) => setInvoiceData(prev => ({ ...prev, discount: parseFloat(e.target.value) || 0 }))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base focus:bg-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Notes
                  </label>
                  <textarea
                    value={invoiceData.notes}
                    onChange={(e) => setInvoiceData(prev => ({ ...prev, notes: e.target.value }))}
                    rows="3"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base placeholder-slate-400 focus:bg-white focus:border-cyan-500 focus:outline-none"
                    placeholder="Additional notes for the invoice..."
                  />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 sm:p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Subtotal:</span>
                    <span className="font-semibold text-slate-900 tabular-nums">₹{subtotal.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Tax ({invoiceData.taxRate}%):</span>
                    <span className="font-semibold text-slate-900 tabular-nums">₹{taxAmount.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Discount:</span>
                    <span className="font-semibold text-rose-600 tabular-nums">-₹{invoiceData.discount.toLocaleString()}</span>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-3">
                  <div className="flex justify-between items-center">
                    <span className="text-base font-bold text-slate-900">Total Amount:</span>
                    <span className="text-xl sm:text-2xl font-extrabold text-cyan-700 tabular-nums">₹{totalAmount.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/receptionist/billing')}
              className="min-h-[44px] px-6 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold rounded-xl transition-colors text-sm shadow-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="min-h-[44px] px-8 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2 text-sm shadow-sm"
            >
              {loading ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  <span>{isEditing ? 'Updating...' : 'Creating...'}</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{isEditing ? 'Update Invoice' : 'Save Invoice'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </main>

      {/* Patient Selection Modal */}
      {showPatientModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-xl max-h-[88vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="flex justify-between items-center p-4 sm:p-5 border-b border-slate-200">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">Select Patient</h2>
              <button
                type="button"
                onClick={() => {
                  setShowPatientModal(false)
                  setPatientSearchTerm('')
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search Input */}
            <div className="p-3.5 sm:p-4 border-b border-slate-200">
              <input
                type="text"
                placeholder="Search patient name, phone, or email..."
                value={patientSearchTerm}
                onChange={(e) => setPatientSearchTerm(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base placeholder-slate-400 focus:bg-white focus:border-cyan-500 focus:outline-none transition-colors"
                autoFocus
              />
            </div>

            {/* Patient List */}
            <div className="flex-1 overflow-y-auto max-h-96 divide-y divide-slate-100">
              {filteredPatients.length > 0 ? (
                filteredPatients.map((patient) => (
                  <button
                    key={patient.id}
                    type="button"
                    onClick={() => handlePatientSelect(patient)}
                    className="w-full p-4 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex-1 pr-3">
                        <div className="font-bold text-slate-900 text-sm sm:text-base">{patient.name}</div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {patient.age}y, {patient.gender} • {patient.phone}
                        </div>
                        {patient.email && (
                          <div className="text-xs text-slate-400 mt-0.5 truncate">{patient.email}</div>
                        )}
                      </div>
                      <div className="w-8 h-8 rounded-full bg-cyan-50 border border-cyan-100 text-cyan-700 flex items-center justify-center shrink-0">
                        <User className="w-4 h-4" />
                      </div>
                    </div>
                  </button>
                ))
              ) : (
                <div className="p-8 text-center">
                  <div className="text-slate-600 font-semibold text-sm mb-1">
                    {patientSearchTerm ? 'No patients matching your search.' : 'No patients available.'}
                  </div>
                  <div className="text-slate-400 text-xs">
                    {patientSearchTerm ? 'Try a different name or phone number.' : 'Appointments will populate patients here.'}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3.5 sm:p-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowPatientModal(false)
                  setPatientSearchTerm('')
                }}
                className="w-full sm:w-auto min-h-[44px] px-6 py-2 border border-slate-300 text-slate-700 font-semibold rounded-xl hover:bg-slate-50 transition-colors text-sm"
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
