import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore'
import { db } from '../../../firebase/config'
import {
  DollarSign,
  FileText,
  CreditCard,
  Banknote,
  Globe,
  TrendingUp,
  Calendar,
  Plus,
  Eye,
  Download,
  Receipt
} from 'lucide-react'
import HeaderBanner from '../../../components/HeaderBanner'

export default function BillingDashboard() {
  const [stats, setStats] = useState({
    totalInvoices: 0,
    pendingPayments: 0,
    totalRevenue: 0,
    todayRevenue: 0,
    cashPayments: 0,
    cardPayments: 0,
    onlinePayments: 0
  })
  const [recentInvoices, setRecentInvoices] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    const invoicesRef = collection(db, 'invoices')
    const invoicesQuery = query(invoicesRef, orderBy('createdAt', 'desc'))

    const unsubscribe = onSnapshot(invoicesQuery, (snapshot) => {
      const invoicesData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }))

      // Calculate statistics
      const totalInvoices = invoicesData.length
      const pendingPayments = invoicesData.filter(inv => inv.status === 'pending').length
      const totalRevenue = invoicesData.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0)

      // Today's revenue
      const today = new Date().toISOString().split('T')[0]
      const todayRevenue = invoicesData
        .filter(inv => {
          if (!inv.createdAt) return false
          const dateStr = inv.createdAt.toDate ? inv.createdAt.toDate().toISOString() : new Date(inv.createdAt).toISOString()
          return dateStr.split('T')[0] === today
        })
        .reduce((sum, inv) => sum + (inv.totalAmount || 0), 0)

      // Payment method breakdown
      const cashPayments = invoicesData
        .filter(inv => inv.paymentMethod === 'cash' && inv.status === 'paid')
        .reduce((sum, inv) => sum + (inv.totalAmount || 0), 0)

      const cardPayments = invoicesData
        .filter(inv => inv.paymentMethod === 'card' && inv.status === 'paid')
        .reduce((sum, inv) => sum + (inv.totalAmount || 0), 0)

      const onlinePayments = invoicesData
        .filter(inv => inv.paymentMethod === 'online' && inv.status === 'paid')
        .reduce((sum, inv) => sum + (inv.totalAmount || 0), 0)

      setStats({
        totalInvoices,
        pendingPayments,
        totalRevenue,
        todayRevenue,
        cashPayments,
        cardPayments,
        onlinePayments
      })

      setRecentInvoices(invoicesData.slice(0, 5))
      setLoading(false)
    }, (error) => {
      console.error('Error fetching billing data:', error)
      setLoading(false)
    })

    return () => unsubscribe()
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-cyan-600 mx-auto mb-4"></div>
          <p className="text-slate-500 font-medium">Loading billing data...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16 md:pb-8">
      <HeaderBanner title="Billing & Payment Dashboard" subtitle="Manage invoices, payments, and billing" image="/images/school.jpg" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap justify-between sm:justify-end items-center my-3 sm:mb-4 gap-2.5">
        <Link
          to="/receptionist"
          className="px-3.5 py-2 min-h-[44px] bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium rounded-xl text-xs sm:text-sm flex items-center transition-colors shadow-xs"
        >
          ← Dashboard
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to="/receptionist/billing/reports"
            className="px-3.5 py-2 min-h-[44px] bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 font-semibold rounded-xl text-xs sm:text-sm flex items-center space-x-1.5 transition-colors shadow-xs"
          >
            <Download className="w-4 h-4" />
            <span>Reports</span>
          </Link>
          <Link
            to="/receptionist/billing/create"
            className="px-4 py-2 min-h-[44px] bg-cyan-600 hover:bg-cyan-700 text-white font-semibold rounded-xl text-xs sm:text-sm flex items-center space-x-1.5 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Create Invoice</span>
          </Link>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Quick Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs">
            <div className="flex items-center space-x-2.5 mb-2 sm:mb-3">
              <div className="w-9 h-9 rounded-xl bg-cyan-50 border border-cyan-100 flex items-center justify-center">
                <FileText className="w-5 h-5 text-cyan-600" />
              </div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-600">Total Invoices</h3>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">{stats.totalInvoices}</p>
            <p className="text-xs text-slate-400 mt-1">All time</p>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs">
            <div className="flex items-center space-x-2.5 mb-2 sm:mb-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center">
                <DollarSign className="w-5 h-5 text-amber-600" />
              </div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-600">Pending</h3>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-amber-600 tabular-nums">{stats.pendingPayments}</p>
            <p className="text-xs text-slate-400 mt-1">Awaiting payment</p>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs">
            <div className="flex items-center space-x-2.5 mb-2 sm:mb-3">
              <div className="w-9 h-9 rounded-xl bg-cyan-50 border border-cyan-100 flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-cyan-600" />
              </div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-600">Total Revenue</h3>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-cyan-600 tabular-nums">₹{stats.totalRevenue.toLocaleString()}</p>
            <p className="text-xs text-slate-400 mt-1">All time recorded</p>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs">
            <div className="flex items-center space-x-2.5 mb-2 sm:mb-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center">
                <Calendar className="w-5 h-5 text-indigo-600" />
              </div>
              <h3 className="text-xs sm:text-sm font-semibold text-slate-600">Today\'s Revenue</h3>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-indigo-600 tabular-nums">₹{stats.todayRevenue.toLocaleString()}</p>
            <p className="text-xs text-slate-400 mt-1">Today</p>
          </div>
        </div>

        {/* Payment Methods Breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs">
            <div className="flex items-center space-x-2.5 mb-2 sm:mb-3">
              <div className="w-8 h-8 rounded-lg bg-cyan-50 flex items-center justify-center text-cyan-600">
                <Banknote className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-semibold text-slate-700">Cash Payments</h3>
            </div>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">₹{stats.cashPayments.toLocaleString()}</p>
            <p className="text-xs text-slate-400 mt-1">Total cash received</p>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs">
            <div className="flex items-center space-x-2.5 mb-2 sm:mb-3">
              <div className="w-8 h-8 rounded-lg bg-cyan-50 flex items-center justify-center text-cyan-600">
                <CreditCard className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-semibold text-slate-700">Card Payments</h3>
            </div>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">₹{stats.cardPayments.toLocaleString()}</p>
            <p className="text-xs text-slate-400 mt-1">Total card payments</p>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs">
            <div className="flex items-center space-x-2.5 mb-2 sm:mb-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600">
                <Globe className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-semibold text-slate-700">Online Payments</h3>
            </div>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">₹{stats.onlinePayments.toLocaleString()}</p>
            <p className="text-xs text-slate-400 mt-1">Total online payments</p>
          </div>
        </div>

        {/* Quick Actions */}
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 mb-3">Quick Actions</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <Link
              to="/receptionist/billing/create"
              className="bg-white border border-slate-200/80 hover:border-cyan-300 rounded-xl p-3.5 sm:p-4 hover:shadow-xs transition-all flex flex-col justify-between min-h-[96px]"
            >
              <div className="w-8 h-8 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center mb-2">
                <Plus className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-xs sm:text-sm text-slate-900">Create Invoice</h3>
                <p className="text-xs text-slate-400 hidden sm:block">Generate new invoice</p>
              </div>
            </Link>

            <Link
              to="/receptionist/billing/invoices"
              className="bg-white border border-slate-200/80 hover:border-cyan-300 rounded-xl p-3.5 sm:p-4 hover:shadow-xs transition-all flex flex-col justify-between min-h-[96px]"
            >
              <div className="w-8 h-8 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center mb-2">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-xs sm:text-sm text-slate-900">View Invoices</h3>
                <p className="text-xs text-slate-400 hidden sm:block">Manage all invoices</p>
              </div>
            </Link>

            <Link
              to="/receptionist/billing/payments"
              className="bg-white border border-slate-200/80 hover:border-cyan-300 rounded-xl p-3.5 sm:p-4 hover:shadow-xs transition-all flex flex-col justify-between min-h-[96px]"
            >
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-2">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-xs sm:text-sm text-slate-900">Process</h3>
                <p className="text-xs text-slate-400 hidden sm:block">Handle payments</p>
              </div>
            </Link>

            <Link
              to="/receptionist/billing/history"
              className="bg-white border border-slate-200/80 hover:border-cyan-300 rounded-xl p-3.5 sm:p-4 hover:shadow-xs transition-all flex flex-col justify-between min-h-[96px]"
            >
              <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center mb-2">
                <Receipt className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-xs sm:text-sm text-slate-900">History</h3>
                <p className="text-xs text-slate-400 hidden sm:block">Track transactions</p>
              </div>
            </Link>

            <Link
              to="/receptionist/billing/reports"
              className="bg-white border border-slate-200/80 hover:border-cyan-300 rounded-xl p-3.5 sm:p-4 hover:shadow-xs transition-all flex flex-col justify-between min-h-[96px] col-span-2 sm:col-span-1"
            >
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center mb-2">
                <Download className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-xs sm:text-sm text-slate-900">Reports</h3>
                <p className="text-xs text-slate-400 hidden sm:block">Generate reports</p>
              </div>
            </Link>
          </div>
        </div>

        {/* Recent Invoices */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 shadow-sm">
          <div className="flex justify-between items-center mb-4 sm:mb-6">
            <div>
              <h2 className="text-base sm:text-xl font-bold text-slate-900">Recent Invoices</h2>
              <p className="text-xs sm:text-sm text-slate-500">Latest billed patient records</p>
            </div>
            <Link
              to="/receptionist/billing/invoices"
              className="text-xs sm:text-sm font-semibold text-cyan-600 hover:text-cyan-700"
            >
              View All →
            </Link>
          </div>

          {recentInvoices.length === 0 ? (
            <p className="text-slate-400 text-center py-8 font-medium text-sm">No invoices found</p>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="block md:hidden space-y-3">
                {recentInvoices.map((invoice) => (
                  <div key={invoice.id} className="p-3.5 bg-slate-50 border border-slate-200/70 rounded-xl space-y-2">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-mono font-bold text-xs text-cyan-700">#{invoice.invoiceNumber}</span>
                        <h4 className="font-bold text-sm text-slate-900 mt-0.5">{invoice.patientName}</h4>
                        <p className="text-xs text-slate-500">{invoice.patientPhone}</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${invoice.status === "paid" ? "bg-cyan-100 text-cyan-800" : invoice.status === "pending" ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"}`}>
                        {invoice.status?.charAt(0).toUpperCase() + invoice.status?.slice(1)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center pt-2 border-t border-slate-200/60">
                      <div>
                        <span className="text-xs text-slate-400">Amount: </span>
                        <span className="font-bold text-sm text-slate-900 tabular-nums">₹{invoice.totalAmount?.toLocaleString()}</span>
                      </div>
                      <Link
                        to={`/receptionist/billing/invoices/${invoice.id}`}
                        className="px-3 py-1.5 min-h-[36px] bg-white border border-slate-200 text-cyan-700 hover:bg-cyan-50 rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-3 px-4 font-semibold text-xs uppercase tracking-wider">Invoice #</th>
                      <th className="py-3 px-4 font-semibold text-xs uppercase tracking-wider">Patient</th>
                      <th className="py-3 px-4 font-semibold text-xs uppercase tracking-wider">Amount</th>
                      <th className="py-3 px-4 font-semibold text-xs uppercase tracking-wider">Status</th>
                      <th className="py-3 px-4 font-semibold text-xs uppercase tracking-wider">Date</th>
                      <th className="py-3 px-4 font-semibold text-xs uppercase tracking-wider text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentInvoices.map((invoice) => (
                      <tr key={invoice.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 font-mono font-medium text-cyan-700">#{invoice.invoiceNumber}</td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-900">{invoice.patientName}</p>
                          <p className="text-xs text-slate-500">{invoice.patientPhone}</p>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900 tabular-nums">₹{invoice.totalAmount?.toLocaleString()}</td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${invoice.status === "paid" ? "bg-cyan-100 text-cyan-800" : invoice.status === "pending" ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"}`}>
                            {invoice.status?.charAt(0).toUpperCase() + invoice.status?.slice(1)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500 tabular-nums">
                          {invoice.createdAt ? (invoice.createdAt.toDate ? invoice.createdAt.toDate().toLocaleDateString() : new Date(invoice.createdAt).toLocaleDateString()) : 'N/A'}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <Link
                            to={`/receptionist/billing/invoices/${invoice.id}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-cyan-700 bg-cyan-50 hover:bg-cyan-100 rounded-lg transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </Link>
                        </td>
                      </tr>
                    ))}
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
