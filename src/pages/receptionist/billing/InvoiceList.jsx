import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore'
import { db } from '../../../firebase/config'
import { 
  ArrowLeft, 
  Search, 
  Filter, 
  Eye, 
  Download, 
  Edit, 
  Trash2,
  DollarSign,
  FileText,
  Calendar,
  User,
  Phone,
  CreditCard,
  Banknote, 
  Globe,
  CheckCircle,
  Clock,
  AlertCircle
} from 'lucide-react'

export default function InvoiceList() {
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [dateFilter, setDateFilter] = useState('all')
  const [sortBy, setSortBy] = useState('date')
  const [sortOrder, setSortOrder] = useState('desc')

  useEffect(() => {
    setLoading(true)
    const invoicesRef = collection(db, 'invoices')
    const q = query(invoicesRef, orderBy('createdAt', 'desc'))
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const invoicesData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }))
      setInvoices(invoicesData)
      setLoading(false)
    }, (error) => {
      console.error('Error fetching invoices:', error)
      setLoading(false)
    })
    
    return () => unsubscribe()
  }, [])

  // Helper to safely parse Firestore Timestamp, string or date value
  const getSafeDate = (val) => {
    if (!val) return new Date(0)
    if (typeof val.toDate === 'function') return val.toDate()
    return new Date(val)
  }

  // Filter and search invoices using useMemo
  const filteredInvoices = useMemo(() => {
    let filtered = [...invoices]

    // Search filter
    if (searchQuery) {
      filtered = filtered.filter(invoice =>
        invoice.patientName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        invoice.patientPhone?.includes(searchQuery) ||
        invoice.invoiceNumber?.toLowerCase().includes(searchQuery.toLowerCase())
      )
    }

    // Status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter(invoice => invoice.status === statusFilter)
    }

    // Date filter
    if (dateFilter !== 'all') {
      const today = new Date()
      const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate())
      
      switch (dateFilter) {
        case 'today': {
          filtered = filtered.filter(invoice => {
            const invoiceDate = getSafeDate(invoice.createdAt)
            return invoiceDate >= startOfDay
          })
          break
        }
        case 'week': {
          const weekAgo = new Date(startOfDay.getTime() - 7 * 24 * 60 * 60 * 1000)
          filtered = filtered.filter(invoice => {
            const invoiceDate = getSafeDate(invoice.createdAt)
            return invoiceDate >= weekAgo
          })
          break
        }
        case 'month': {
          const monthAgo = new Date(startOfDay.getTime() - 30 * 24 * 60 * 60 * 1000)
          filtered = filtered.filter(invoice => {
            const invoiceDate = getSafeDate(invoice.createdAt)
            return invoiceDate >= monthAgo
          })
          break
        }
      }
    }

    // Sort invoices
    filtered.sort((a, b) => {
      let aValue, bValue
      
      switch (sortBy) {
        case 'date':
          aValue = getSafeDate(a.createdAt)
          bValue = getSafeDate(b.createdAt)
          break
        case 'amount':
          aValue = a.totalAmount || 0
          bValue = b.totalAmount || 0
          break
        case 'name':
          aValue = a.patientName || ''
          bValue = b.patientName || ''
          break
        default:
          aValue = getSafeDate(a.createdAt)
          bValue = getSafeDate(b.createdAt)
      }

      if (sortOrder === 'asc') {
        return aValue > bValue ? 1 : -1
      } else {
        return aValue < bValue ? 1 : -1
      }
    })

    return filtered
  }, [invoices, searchQuery, statusFilter, dateFilter, sortBy, sortOrder])

  // Get status icon and color
  const getStatusIcon = (status) => {
    switch (status) {
      case 'paid':
        return { icon: CheckCircle, color: 'text-cyan-700', bgColor: 'bg-cyan-100' }
      case 'pending':
        return { icon: Clock, color: 'text-amber-800', bgColor: 'bg-amber-100' }
      case 'overdue':
        return { icon: AlertCircle, color: 'text-rose-700', bgColor: 'bg-rose-100' }
      default:
        return { icon: Clock, color: 'text-slate-600', bgColor: 'bg-slate-100' }
    }
  }

  // Get payment method icon
  const getPaymentMethodIcon = (method) => {
    switch (method) {
             case 'cash':
         return { icon: Banknote, color: 'text-cyan-400' }
      case 'card':
        return { icon: CreditCard, color: 'text-cyan-600' }
      case 'online':
        return { icon: Globe, color: 'text-indigo-600' }
      default:
        return { icon: DollarSign, color: 'text-slate-400' }
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-cyan-600 mx-auto mb-4"></div>
          <p className="text-slate-500 font-medium">Loading invoices...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16 md:pb-8">
      {/* Header */}
      <header className="bg-white/90 backdrop-blur-md border-b border-slate-200 p-4 sticky top-0 z-20 shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center space-x-3">
            <Link
              to="/receptionist/billing"
              className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center hover:bg-slate-100 rounded-xl transition-colors text-slate-600"
              aria-label="Back to billing"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="w-10 h-10 bg-cyan-50 border border-cyan-100 rounded-xl flex items-center justify-center">
              <FileText className="w-5 h-5 text-cyan-600" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900">Invoice Management</h1>
              <p className="text-xs sm:text-sm text-slate-500">View and manage all invoices</p>
            </div>
          </div>
          <Link
            to="/receptionist/billing/create"
            className="min-h-[44px] px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white font-semibold text-xs sm:text-sm rounded-xl transition-colors shadow-sm flex items-center gap-1.5"
          >
            <FileText className="w-4 h-4" />
            <span>Create Invoice</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6">
        {/* Filters and Search */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
            {/* Search */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">Search</label>
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Patient name, phone, or invoice #..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-base placeholder-slate-400 focus:bg-white focus:border-cyan-500 focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Status Filter */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm focus:bg-white focus:border-cyan-500 focus:outline-none transition-colors"
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
                <option value="overdue">Overdue</option>
              </select>
            </div>

            {/* Date Filter */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">Date Range</label>
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm focus:bg-white focus:border-cyan-500 focus:outline-none transition-colors"
              >
                <option value="all">All Time</option>
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
              </select>
            </div>

            {/* Sort */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">Sort By</label>
              <div className="flex gap-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="flex-1 px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm focus:bg-white focus:border-cyan-500 focus:outline-none transition-colors"
                >
                  <option value="date">Date</option>
                  <option value="amount">Amount</option>
                  <option value="name">Name</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                  aria-label="Toggle sort order"
                  className="px-3 min-h-[44px] bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors"
                >
                  {sortOrder === 'asc' ? '↑' : '↓'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Invoice Count */}
        <div className="flex justify-between items-center text-xs sm:text-sm">
          <p className="text-slate-500 font-medium">
            Showing {filteredInvoices.length} of {invoices.length} invoices
          </p>
        </div>

        {/* Invoices List / Table */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-sm">
          {filteredInvoices.length === 0 ? (
            <div className="text-center py-12">
              <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-600 font-semibold text-base">No invoices found</p>
              <p className="text-slate-400 text-xs sm:text-sm mt-1">Try adjusting your search or filters</p>
            </div>
          ) : (
            <>
              {/* Mobile Card List */}
              <div className="block md:hidden space-y-3">
                {filteredInvoices.map((invoice) => {
                  const statusInfo = getStatusIcon(invoice.status)
                  const StatusIcon = statusInfo.icon
                  const paymentMethodInfo = getPaymentMethodIcon(invoice.paymentMethod)
                  const PaymentMethodIcon = paymentMethodInfo.icon

                  return (
                    <div key={invoice.id} className="p-3.5 bg-slate-50/70 border border-slate-200/70 rounded-xl space-y-2.5">
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="font-mono font-bold text-xs text-cyan-700">#{invoice.invoiceNumber}</span>
                          <h4 className="font-bold text-sm text-slate-900 mt-0.5">{invoice.patientName}</h4>
                          <p className="text-xs text-slate-500">{invoice.patientPhone}</p>
                        </div>
                        <div className={`px-2.5 py-0.5 rounded-full text-xs font-semibold flex items-center gap-1 ${statusInfo.bgColor} ${statusInfo.color}`}>
                          <StatusIcon className="w-3.5 h-3.5" />
                          <span className="capitalize">{invoice.status}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 pt-1">
                        <div className="flex items-center gap-1">
                          <PaymentMethodIcon className={`w-3.5 h-3.5 ${paymentMethodInfo.color}`} />
                          <span className="capitalize">{invoice.paymentMethod || 'Not specified'}</span>
                        </div>
                        <span className="tabular-nums">{getSafeDate(invoice.createdAt).toLocaleDateString()}</span>
                      </div>

                      <div className="flex justify-between items-center pt-2 border-t border-slate-200/60">
                        <div>
                          <span className="text-xs text-slate-400">Total: </span>
                          <span className="font-bold text-sm text-slate-900 tabular-nums">₹{invoice.totalAmount?.toLocaleString()}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Link
                            to={`/receptionist/billing/invoices/${invoice.id}`}
                            className="min-h-[38px] px-3 py-1.5 bg-white border border-slate-200 text-cyan-700 hover:bg-cyan-50 rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </Link>
                          <Link
                            to={`/receptionist/billing/invoices/${invoice.id}/edit`}
                            className="min-h-[38px] px-3 py-1.5 bg-white border border-slate-200 text-amber-700 hover:bg-amber-50 rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </Link>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-3 px-4 font-semibold text-xs uppercase tracking-wider">Invoice #</th>
                      <th className="py-3 px-4 font-semibold text-xs uppercase tracking-wider">Patient</th>
                      <th className="py-3 px-4 font-semibold text-xs uppercase tracking-wider">Amount</th>
                      <th className="py-3 px-4 font-semibold text-xs uppercase tracking-wider">Status</th>
                      <th className="py-3 px-4 font-semibold text-xs uppercase tracking-wider">Payment Method</th>
                      <th className="py-3 px-4 font-semibold text-xs uppercase tracking-wider">Date</th>
                      <th className="py-3 px-4 font-semibold text-xs uppercase tracking-wider text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredInvoices.map((invoice) => {
                      const statusInfo = getStatusIcon(invoice.status)
                      const StatusIcon = statusInfo.icon
                      const paymentMethodInfo = getPaymentMethodIcon(invoice.paymentMethod)
                      const PaymentMethodIcon = paymentMethodInfo.icon

                      return (
                        <tr key={invoice.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4 font-mono font-medium text-cyan-700">#{invoice.invoiceNumber}</td>
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-900">{invoice.patientName}</p>
                            <p className="text-xs text-slate-500">{invoice.patientPhone}</p>
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-900 tabular-nums">₹{invoice.totalAmount?.toLocaleString()}</td>
                          <td className="py-3.5 px-4">
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${statusInfo.bgColor} ${statusInfo.color}`}>
                              <StatusIcon className="w-3 h-3" />
                              <span className="capitalize">{invoice.status}</span>
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            {invoice.paymentMethod ? (
                              <div className="flex items-center space-x-1.5 text-slate-700">
                                <PaymentMethodIcon className={`w-3.5 h-3.5 ${paymentMethodInfo.color}`} />
                                <span className="capitalize text-xs font-medium">{invoice.paymentMethod}</span>
                              </div>
                            ) : (
                              <span className="text-slate-400 text-xs">Not specified</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-500 tabular-nums">
                            {getSafeDate(invoice.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Link
                                to={`/receptionist/billing/invoices/${invoice.id}`}
                                className="p-1.5 text-cyan-700 hover:bg-cyan-50 rounded-lg transition-colors"
                                title="View Invoice"
                              >
                                <Eye className="w-4 h-4" />
                              </Link>
                              <Link
                                to={`/receptionist/billing/invoices/${invoice.id}/edit`}
                                className="p-1.5 text-amber-700 hover:bg-amber-50 rounded-lg transition-colors"
                                title="Edit Invoice"
                              >
                                <Edit className="w-4 h-4" />
                              </Link>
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

        {/* Quick Actions */}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              setSearchQuery('')
              setStatusFilter('all')
              setDateFilter('all')
              setSortBy('date')
              setSortOrder('desc')
            }}
            className="min-h-[44px] px-5 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold rounded-xl text-xs sm:text-sm transition-colors shadow-xs"
          >
            Clear Filters
          </button>
          <Link
            to="/receptionist/billing"
            className="min-h-[44px] px-5 py-2.5 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-xl text-xs sm:text-sm transition-colors shadow-sm flex items-center"
          >
            Back to Billing Dashboard
          </Link>
        </div>
      </main>
    </div>
  )
}
