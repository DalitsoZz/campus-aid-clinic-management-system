import { useState, useEffect } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { Link, useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import LogoutButton from '../../../components/LogoutButton'
import { downloadPrescriptionPDF, openPrescriptionPDF, printPrescriptionPDF } from '../../receptionist/prescriptions/PrescriptionPdfGenerator'
import {
  User,
  Calendar,
  Clock,
  Phone,
  Mail,
  ArrowLeft,
  Pill,
  FileText,
  Printer,
  Download,
  AlertTriangle,
  CheckCircle,
  Package,
  Activity
} from 'lucide-react'
import { doc, getDoc, collection, getDocs } from 'firebase/firestore'
import { db } from '../../../firebase/config'

export default function ViewPrescription() {
  const { currentUser: _ } = useAuth()
  const { id } = useParams()
  const [prescription, setPrescription] = useState(null)
  const [loading, setLoading] = useState(true)
  const [medicinesStock, setMedicinesStock] = useState({})

  useEffect(() => {
    const fetchPrescriptionAndStock = async () => {
      if (!id) return

      try {
        const prescriptionDoc = await getDoc(doc(db, 'prescriptions', id))
        if (prescriptionDoc.exists()) {
          setPrescription({ id: prescriptionDoc.id, ...prescriptionDoc.data() })
        } else {
          toast.error('Prescription not found')
        }

        // Fetch medicines to show stock availability
        const medicinesRef = collection(db, 'medicines')
        const medicinesSnap = await getDocs(medicinesRef)
        const stockMap = {}
        medicinesSnap.docs.forEach(docSnap => {
          const data = docSnap.data()
          stockMap[docSnap.id] = data
          if (data.name) {
            stockMap[data.name.toLowerCase().trim()] = data
          }
        })
        setMedicinesStock(stockMap)
      } catch (error) {
        console.error('Error fetching prescription:', error)
        toast.error('Error loading prescription')
      } finally {
        setLoading(false)
      }
    }

    fetchPrescriptionAndStock()
  }, [id])

  const getStatusColor = (status) => {
    switch (status) {
      case 'active': return 'text-cyan-800 bg-cyan-100'
      case 'completed': return 'text-cyan-800 bg-cyan-100'
      case 'discontinued': return 'text-rose-800 bg-rose-100'
      case 'pending': return 'text-amber-800 bg-amber-100'
      default: return 'text-slate-600 bg-slate-100'
    }
  }

  const getStatusIcon = (status) => {
    switch (status) {
      case 'active': return <Pill className="w-4 h-4" />
      case 'completed': return <FileText className="w-4 h-4" />
      case 'discontinued': return <AlertTriangle className="w-4 h-4" />
      case 'pending': return <Clock className="w-4 h-4" />
      default: return <FileText className="w-4 h-4" />
    }
  }

  const getTimingLabel = (timing) => {
    switch (timing) {
      case 'before_meal': return 'Before Meal'
      case 'after_meal': return 'After Meal'
      case 'empty_stomach': return 'Empty Stomach'
      case 'bedtime': return 'Bedtime'
      case 'as_needed': return 'As Needed'
      default: return timing
    }
  }

  const handlePrint = () => {
    try {
      const success = printPrescriptionPDF(prescription)
      if (success) {
        toast.success('Opening print dialog...')
      } else {
        toast.error('Failed to generate print view')
      }
    } catch (error) {
      console.error('Print error:', error)
      toast.error('Error generating print view')
    }
  }

  const handleDownload = () => {
    try {
      const success = downloadPrescriptionPDF(prescription)
      if (success) {
        toast.success('PDF download started')
      } else {
        toast.error('Failed to generate PDF')
      }
    } catch (error) {
      console.error('PDF generation error:', error)
      toast.error('Error generating PDF')
    }
  }

  const handleViewPDF = () => {
    try {
      const success = openPrescriptionPDF(prescription)
      if (success) {
        toast.success('Opening PDF in new tab...')
      } else {
        toast.error('Failed to open PDF')
      }
    } catch (error) {
      console.error('PDF view error:', error)
      toast.error('Error opening PDF')
    }
  }

  if (loading) {
    return (
      <div className="text-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-500 mx-auto"></div>
          <p className="text-slate-600 mt-4">Loading prescription...</p>
        </div>
      </div>
    )
  }

  if (!prescription) {
    return (
      <div className="text-slate-900 flex items-center justify-center">
        <div className="text-center">
          <FileText className="w-16 h-16 text-slate-500 mx-auto mb-4" />
          <p className="text-slate-600">Prescription not found</p>
          <Link
            to="/doctor/prescriptions"
            className="mt-4 inline-flex items-center space-x-2 px-4 py-2 bg-cyan-600 hover:bg-cyan-600 text-slate-900 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Prescriptions</span>
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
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
              <h1 className="text-xl font-bold text-slate-900">Prescription Details</h1>
              <p className="text-sm text-slate-600 hidden sm:block">View prescription information</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleViewPDF}
              className="min-h-[40px] flex items-center space-x-1.5 px-3 py-1.5 bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 rounded-xl font-semibold text-xs transition-colors shadow-xs"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[40px] flex items-center space-x-1.5 px-3 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl font-semibold text-xs transition-colors shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="min-h-[40px] flex items-center space-x-1.5 px-3.5 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-slate-900 rounded-xl font-semibold text-xs transition-colors shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
            <LogoutButton />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-4 sm:py-6">
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h2 className="text-2xl font-bold mb-2 text-slate-900">Medical Prescription</h2>
                <p className="text-slate-600">Prescription ID: {prescription.id}</p>
              </div>
              <div className="flex space-x-2">
                <span className={`px-3 py-1 rounded-full text-sm font-medium flex items-center space-x-2 ${getStatusColor(prescription.status)}`}>
                  {getStatusIcon(prescription.status)}
                  <span className="capitalize">{prescription.status}</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-700">
              <div>
                <span className="text-slate-500">Date:</span>
                <span className="ml-2 text-slate-900">{prescription.prescriptionDate}</span>
              </div>
              <div>
                <span className="text-slate-500">Doctor:</span>
                <span className="ml-2 text-slate-900">{prescription.doctorName}</span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <h3 className="text-lg font-semibold mb-4 flex items-center space-x-2 text-slate-900">
              <User className="w-5 h-5 text-cyan-600" />
              <span>Patient Information</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-slate-700">
              <div><span className="text-slate-500">Name:</span><span className="ml-2 font-medium text-slate-900">{prescription.patientName}</span></div>
              {prescription.studentNumber && (
                <div><span className="text-slate-500">Student ID:</span><span className="ml-2 font-semibold text-cyan-700 bg-cyan-50 px-2 py-0.5 rounded border border-cyan-200">{prescription.studentNumber}</span></div>
              )}
              <div><span className="text-slate-500">Age:</span><span className="ml-2 text-slate-900">{prescription.patientAge || 'N/A'} years</span></div>
              <div><span className="text-slate-500">Gender:</span><span className="ml-2 text-slate-900">{prescription.patientGender || 'N/A'}</span></div>
              <div><span className="text-slate-500">Phone:</span><span className="ml-2 text-slate-900">{prescription.patientPhone || 'N/A'}</span></div>
              <div className="md:col-span-2"><span className="text-slate-500">Email:</span><span className="ml-2 text-slate-900">{prescription.patientEmail || 'N/A'}</span></div>
            </div>
          </div>

          {/* Diagnosis and Symptoms */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs">
            <h3 className="text-lg font-semibold mb-4 flex items-center space-x-2">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              <span>Diagnosis & Symptoms</span>
            </h3>

            <div className="space-y-4">
              {prescription.diagnosis && (
                <div>
                  <h4 className="text-sm font-medium text-slate-700 mb-2">Diagnosis:</h4>
                  <p className="text-slate-900">{prescription.diagnosis}</p>
                </div>
              )}

              {prescription.symptoms && (
                <div>
                  <h4 className="text-sm font-medium text-slate-700 mb-2">Symptoms:</h4>
                  <p className="text-slate-900">{prescription.symptoms}</p>
                </div>
              )}
            </div>
          </div>

          {/* Medicines */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs">
            <h3 className="text-lg font-semibold mb-4 flex items-center space-x-2">
              <Pill className="w-5 h-5 text-cyan-600" />
              <span>Prescribed Medicines ({prescription.medicines?.length || 0})</span>
            </h3>

            <div className="space-y-4">
              {prescription.medicines?.map((medicine, index) => {
                const stockItem = medicinesStock[medicine.id] || (medicine.name ? medicinesStock[medicine.name.toLowerCase().trim()] : null)
                const inStock = stockItem ? (stockItem.stockQuantity || 0) > 0 : true
                return (
                <div key={medicine.id || index} className="bg-slate-50/70 border border-slate-200/70 rounded-xl p-3.5 sm:p-4">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-medium text-lg">{medicine.name}</h4>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                          inStock ? 'bg-cyan-100 text-cyan-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {inStock ? `Available (${stockItem?.stockQuantity != null ? stockItem.stockQuantity : 'In Stock'})` : 'Not Available (Out of Stock)'}
                        </span>
                      </div>
                      <p className="text-slate-500">{medicine.category}</p>
                    </div>
                    <span className="text-sm text-slate-500">#{index + 1}</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
                    <div>
                      <span className="text-slate-500">Dosage:</span>
                      <span className="ml-2 text-slate-900">{medicine.dosage}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Frequency:</span>
                      <span className="ml-2 text-slate-900">{medicine.frequency}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Duration:</span>
                      <span className="ml-2 text-slate-900">{medicine.duration}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Timing:</span>
                      <span className="ml-2 text-slate-900">{getTimingLabel(medicine.timing)}</span>
                    </div>
                  </div>

                  {medicine.specialInstructions && (
                    <div className="mt-3">
                      <span className="text-slate-500 text-sm">Special Instructions:</span>
                      <p className="text-slate-900 text-sm mt-1">{medicine.specialInstructions}</p>
                    </div>
                  )}
                </div>
              )})}
            </div>
          </div>

          {/* Instructions and Follow-up */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs">
            <h3 className="text-lg font-semibold mb-4 flex items-center space-x-2">
              <CheckCircle className="w-5 h-5 text-cyan-600" />
              <span>Instructions & Follow-up</span>
            </h3>

            <div className="space-y-4">
              {prescription.instructions && (
                <div>
                  <h4 className="text-sm font-medium text-slate-700 mb-2">General Instructions:</h4>
                  <p className="text-slate-900">{prescription.instructions}</p>
                </div>
              )}

              {prescription.followUpDate && (
                <div>
                  <h4 className="text-sm font-medium text-slate-700 mb-2">Follow-up Date:</h4>
                  <p className="text-slate-900">{prescription.followUpDate}</p>
                </div>
              )}

              {prescription.notes && (
                <div>
                  <h4 className="text-sm font-medium text-slate-700 mb-2">Additional Notes:</h4>
                  <p className="text-slate-900">{prescription.notes}</p>
                </div>
              )}
            </div>
          </div>

          {/* Prescription Footer */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-xs">
            <div className="flex justify-between items-center">
              <div>
                <p className="text-sm text-slate-500">Prescribed on: {prescription.prescriptionDate}</p>
                <p className="text-sm text-slate-500">Doctor: {prescription.doctorName}</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-slate-500">Prescription ID</p>
                <p className="text-sm text-slate-900 font-mono">{prescription.id}</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
