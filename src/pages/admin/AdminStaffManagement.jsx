import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useNavigate } from 'react-router-dom'
import { FaUsers, FaPlus, FaTrash, FaKey, FaUserDoctor, FaPills, FaVial, FaUserNurse, FaHeartPulse, FaShieldHalved, FaBellConcierge, FaUserShield, FaMagnifyingGlass, FaCheck, FaX, FaSpinner } from 'react-icons/fa6'
import HeaderBanner from '../../components/HeaderBanner'
import { collection, query, where, getDocs, deleteDoc, doc, updateDoc, getDoc } from 'firebase/firestore'
import { toast } from 'react-hot-toast'
import { db } from '../../firebase/config'
import { createStaffAccount, isRootAdmin, deactivateStaffAccount, suspendStaffAccount, deleteStaffAccount, logAuditEvent } from '../../utils/adminSetup'

const STAFF_ROLE_OPTIONS = [
    { key: 'doctor', label: 'Doctor', icon: FaUserDoctor },
    { key: 'pharmacist', label: 'Pharmacist', icon: FaPills },
    { key: 'labTechnician', label: 'Lab Technician', icon: FaVial },
    { key: 'nurse', label: 'Nurse', icon: FaUserNurse },
    { key: 'mentalHealthCounselor', label: 'Mental Health Counselor', icon: FaHeartPulse },
    { key: 'hivProfessional', label: 'HIV Professional', icon: FaShieldHalved },
    { key: 'admin', label: 'Admin', icon: FaUserShield }
]

const normalizeStudentApproval = (student) => {
    if (!student || student.role !== 'student') return false
    if (student.approved === true) return false
    if (student.approved === false) return true
    if (student.status === 'pending_approval') return true
    if (student.approvalStatus === 'pending') return true
    if (student.emailVerified === false && student.approved !== true) return true
    return false
}

export default function AdminStaffManagement() {
    const { currentUser } = useAuth()
    const navigate = useNavigate()

    const [isAdmin, setIsAdmin] = useState(false)
    const [loading, setLoading] = useState(true)
    const [staffList, setStaffList] = useState([])
    const [pendingStudents, setPendingStudents] = useState([])
    const [searchQuery, setSearchQuery] = useState('')
    const [showCreateForm, setShowCreateForm] = useState(false)
    const [isCreating, setIsCreating] = useState(false)
    const [creationMessage, setCreationMessage] = useState(null)
    const [auditLogs, setAuditLogs] = useState([])

    const [formData, setFormData] = useState({
        email: '',
        password: '',
        confirmPassword: '',
        fullName: '',
        role: 'doctor',
        phone: '',
        specialization: '',
        department: '',
        emergencyName: '',
        emergencyPhone: ''
    })

    const [errors, setErrors] = useState({})

    // Check if user is admin on mount
    useEffect(() => {
        const checkAdmin = async () => {
            if (!currentUser) {
                navigate('/login')
                return
            }

            const adminStatus = await isRootAdmin(currentUser.uid)
            if (!adminStatus) {
                navigate('/student')
                return
            }

            setIsAdmin(true)
            await loadStaffList()
            await loadPendingStudents()
            setLoading(false)
        }

        checkAdmin()
    }, [currentUser, navigate])

    useEffect(() => {
        const loadAuditLogs = async () => {
            try {
                const snapshot = await getDocs(query(collection(db, 'auditLogs'), where('createdAt', '!=', null)))
                const logs = snapshot.docs
                    .map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
                    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
                    .slice(0, 30)
                setAuditLogs(logs)
            } catch (error) {
                console.error('Error loading audit logs:', error)
            }
        }

        if (isAdmin) {
            loadAuditLogs()
        }
    }, [isAdmin])

    const loadStaffList = async () => {
        try {
            const staffQuery = query(
                collection(db, 'staffData'),
                where('role', '!=', 'student')
            )
            const snapshot = await getDocs(staffQuery)
            const staff = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }))
            setStaffList(staff)
        } catch (error) {
            console.error('Error loading staff:', error)
        }
    }

    const loadPendingStudents = async () => {
        try {
            // Load ALL pending accounts (students, staff, etc.) - not just students
            const pendingQuery = query(
                collection(db, 'staffData')
            )
            const snapshot = await getDocs(pendingQuery)
            const pending = snapshot.docs
                .map(doc => ({ id: doc.id, ...doc.data() }))
                .filter(account => normalizeStudentApproval(account))
            setPendingStudents(pending)
        } catch (error) {
            console.error('Error loading pending accounts:', error)
            setPendingStudents([])
        }
    }

    const validateForm = () => {
        const newErrors = {}

        if (!formData.email.trim()) {
            newErrors.email = 'Email is required'
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
            newErrors.email = 'Invalid email format'
        }

        if (!formData.password) {
            newErrors.password = 'Password is required'
        } else if (formData.password.length < 6) {
            newErrors.password = 'Password must be at least 6 characters'
        }

        if (formData.password !== formData.confirmPassword) {
            newErrors.confirmPassword = 'Passwords do not match'
        }

        if (!formData.fullName.trim()) {
            newErrors.fullName = 'Full name is required'
        }

        if (!formData.role) {
            newErrors.role = 'Please select a role'
        }

        setErrors(newErrors)
        return Object.keys(newErrors).length === 0
    }

    const handleCreateStaff = async (e) => {
        e.preventDefault()

        if (!validateForm()) return

        setIsCreating(true)
        setCreationMessage(null)

        try {
            const result = await createStaffAccount(currentUser.uid, {
                email: formData.email,
                password: formData.password,
                fullName: formData.fullName,
                role: formData.role,
                phone: formData.phone || null,
                specialization: formData.specialization || null,
                department: formData.department || null,
                emergencyContact: {
                    name: formData.emergencyName || null,
                    phone: formData.emergencyPhone || null
                }
            })

            if (result.success) {
                setCreationMessage({
                    type: 'success',
                    message: `Staff account created successfully! ${result.email} has been registered as a ${result.role}.`
                })

                // Reset form
                setFormData({
                    email: '',
                    password: '',
                    confirmPassword: '',
                    fullName: '',
                    role: 'doctor',
                    phone: '',
                    specialization: '',
                    department: '',
                    emergencyName: '',
                    emergencyPhone: ''
                })
                setErrors({})

                // Reload staff list
                await loadStaffList()

                // Hide form after 3 seconds
                setTimeout(() => {
                    setShowCreateForm(false)
                    setCreationMessage(null)
                }, 3000)
            } else {
                setCreationMessage({
                    type: 'error',
                    message: result.error || 'Failed to create staff account'
                })
            }
        } catch (error) {
            setCreationMessage({
                type: 'error',
                message: error.message || 'Error creating staff account'
            })
        } finally {
            setIsCreating(false)
        }
    }

    const handleDeactivateStaff = async (staffId) => {
        if (!window.confirm('Are you sure you want to deactivate this staff account?')) return

        try {
            const result = await deactivateStaffAccount(currentUser.uid, staffId)
            if (result.success) {
                await loadStaffList()
            }
        } catch (error) {
            console.error('Error deactivating staff:', error)
        }
    }

    const handleSuspendStaff = async (staffId) => {
        const reason = window.prompt('Reason for suspension?', 'Suspended by administrator')
        if (reason === null) return

        try {
            const result = await suspendStaffAccount(currentUser.uid, staffId, reason || 'Suspended by administrator')
            if (result.success) {
                await loadStaffList()
                toast.success('Account suspended')
            } else {
                toast.error(result.error || 'Failed to suspend account')
            }
        } catch (error) {
            console.error('Error suspending staff:', error)
            toast.error('Failed to suspend staff account')
        }
    }

    const handleDeleteStaff = async (staffId) => {
        const reason = window.prompt('Reason for permanent deletion?', 'Deleted by administrator')
        if (reason === null) return

        const confirmed = window.confirm('This permanently removes the account from the system. Continue?')
        if (!confirmed) return

        try {
            const result = await deleteStaffAccount(currentUser.uid, staffId, reason || 'Deleted by administrator')
            if (result.success) {
                await loadStaffList()
                toast.success('Account permanently deleted')
            } else {
                toast.error(result.error || 'Failed to delete account')
            }
        } catch (error) {
            console.error('Error deleting staff:', error)
            toast.error('Failed to delete staff account')
        }
    }

    const approveStudentConfirmed = async (studentId) => {
        try {
            const studentRef = doc(db, 'staffData', studentId)
            const updatePayload = {
                approved: true,
                approvedAt: new Date().toISOString(),
                approvedBy: currentUser.uid
            }
            await updateDoc(studentRef, updatePayload)
            await loadPendingStudents()
            await loadStaffList()
        } catch (error) {
            console.error('Error approving student:', error)
            throw error
        }
    }

    const handleApproveStudent = async (student) => {
        // Students set their own emergency contact in their profile
        // Admin just approves the account without collecting emergency contact
        if (!window.confirm(`Approve student ${student.fullName || student.email}?`)) return
        try {
            await approveStudentConfirmed(student.id)
        } catch (e) {
            console.error(e)
        }
    }

    const filteredStaff = staffList.filter(staff =>
        staff.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        staff.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        staff.role.toLowerCase().includes(searchQuery.toLowerCase())
    )

    if (loading) {
        return (
            <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center">
                <div className="text-center">
                    <FaSpinner className="w-12 h-12 text-cyan-400 animate-spin mx-auto mb-4" />
                    <p className="text-slate-300">Loading admin panel...</p>
                </div>
            </div>
        )
    }

    if (!isAdmin) {
        return null
    }

    return (
        <div className="text-slate-900">
            <div className="mx-auto max-w-6xl px-3 py-4 sm:px-5 lg:px-6">
                <div className="mb-6">
                    <HeaderBanner
                        title="Staff Management"
                        subtitle="Create and manage staff accounts"
                        icon={FaUsers}
                        image="/images/unzaclinicposter.jpg"
                        badge="Administration"
                    />
                </div>

                {pendingStudents.length > 0 && (
                    <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <h3 className="mb-3 text-base font-semibold text-slate-900 sm:text-lg">Pending Account Approvals</h3>
                        <div className="space-y-3">
                            {pendingStudents.map(student => (
                                <div key={student.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4">
                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                        <div className="min-w-0">
                                            <div className="font-bold text-slate-900">{student.fullName || student.email}</div>
                                            <div className="text-xs text-slate-600 sm:text-sm">{student.email}</div>
                                            <div className="mt-1 text-xs text-slate-500">Role: <span className="font-semibold capitalize text-cyan-700">{student.role || 'unknown'}</span></div>
                                            {student.emergencyContact && (student.emergencyContact.name || student.emergencyContact.phone) && (
                                                <div className="mt-1 text-xs text-slate-600">Emergency: {student.emergencyContact.name || ''} {student.emergencyContact.phone ? `• ${student.emergencyContact.phone}` : ''}</div>
                                            )}
                                        </div>
                                        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                                            <button onClick={() => handleApproveStudent(student)} className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-900 transition hover:bg-cyan-600 active:scale-95">Approve</button>
                                            <button onClick={() => handleDeactivateStaff(student.id)} className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-700 active:scale-95">Reject</button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <button
                    onClick={() => setShowCreateForm(!showCreateForm)}
                    className="mb-6 inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:from-blue-600 hover:to-cyan-600 active:scale-[0.98] min-h-[48px]"
                >
                    <FaPlus className="h-4 w-4" />
                    Create New Staff Account
                </button>

                {showCreateForm && (
                    <div className="mb-8 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
                        <h2 className="mb-5 text-xl font-bold text-slate-900">Create New Staff Account</h2>

                        {creationMessage && (
                            <div className={`mb-6 rounded-xl border p-4 ${creationMessage.type === 'success'
                                ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-700'
                                : 'border-red-500/30 bg-red-500/10 text-red-700'}`}>
                                <div className="flex items-start gap-3">
                                    {creationMessage.type === 'success' ? (
                                        <FaCheck className="mt-0.5 h-5 w-5 shrink-0" />
                                    ) : (
                                        <FaX className="mt-0.5 h-5 w-5 shrink-0" />
                                    )}
                                    <p>{creationMessage.message}</p>
                                </div>
                            </div>
                        )}

                        <form onSubmit={handleCreateStaff} className="space-y-5">
                            <div className="grid w-full grid-cols-1 gap-4 sm:gap-3 md:grid-cols-2">
                                <div>
                                    <label className="mb-2 block text-sm font-semibold text-slate-700">Email Address</label>
                                    <input
                                        type="email"
                                        value={formData.email}
                                        onChange={(e) => {
                                            setFormData({ ...formData, email: e.target.value })
                                            if (errors.email) setErrors({ ...errors, email: '' })
                                        }}
                                        placeholder="staff@example.com"
                                        className={`w-full rounded-xl border-2 bg-slate-50 px-3 py-3 text-slate-900 outline-none transition ${errors.email ? 'border-red-400 focus:bg-white' : 'border-slate-200 focus:border-cyan-400 focus:bg-white'}`}
                                    />
                                    {errors.email && <p className="mt-1 text-sm text-red-500">{errors.email}</p>}
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-semibold text-slate-700">Full Name</label>
                                    <input
                                        type="text"
                                        value={formData.fullName}
                                        onChange={(e) => {
                                            setFormData({ ...formData, fullName: e.target.value })
                                            if (errors.fullName) setErrors({ ...errors, fullName: '' })
                                        }}
                                        placeholder="Dr. John Smith"
                                        className={`w-full rounded-xl border-2 bg-slate-50 px-3 py-3 text-slate-900 outline-none transition ${errors.fullName ? 'border-red-400 focus:bg-white' : 'border-slate-200 focus:border-cyan-400 focus:bg-white'}`}
                                    />
                                    {errors.fullName && <p className="mt-1 text-sm text-red-500">{errors.fullName}</p>}
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-semibold text-slate-700">Password</label>
                                    <input
                                        type="password"
                                        value={formData.password}
                                        onChange={(e) => {
                                            setFormData({ ...formData, password: e.target.value })
                                            if (errors.password) setErrors({ ...errors, password: '' })
                                        }}
                                        placeholder="••••••"
                                        className={`w-full rounded-xl border-2 bg-slate-50 px-3 py-3 text-slate-900 outline-none transition ${errors.password ? 'border-red-400 focus:bg-white' : 'border-slate-200 focus:border-cyan-400 focus:bg-white'}`}
                                    />
                                    {errors.password && <p className="mt-1 text-sm text-red-500">{errors.password}</p>}
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-semibold text-slate-700">Confirm Password</label>
                                    <input
                                        type="password"
                                        value={formData.confirmPassword}
                                        onChange={(e) => {
                                            setFormData({ ...formData, confirmPassword: e.target.value })
                                            if (errors.confirmPassword) setErrors({ ...errors, confirmPassword: '' })
                                        }}
                                        placeholder="••••••"
                                        className={`w-full rounded-xl border-2 bg-slate-50 px-3 py-3 text-slate-900 outline-none transition ${errors.confirmPassword ? 'border-red-400 focus:bg-white' : 'border-slate-200 focus:border-cyan-400 focus:bg-white'}`}
                                    />
                                    {errors.confirmPassword && <p className="mt-1 text-sm text-red-500">{errors.confirmPassword}</p>}
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-semibold text-slate-700">Emergency Contact Name</label>
                                    <input
                                        type="text"
                                        value={formData.emergencyName}
                                        onChange={(e) => setFormData({ ...formData, emergencyName: e.target.value })}
                                        placeholder="Full name of next of kin"
                                        className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-3 text-slate-900 outline-none transition focus:border-cyan-400 focus:bg-white"
                                    />
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-semibold text-slate-700">Emergency Contact Phone</label>
                                    <input
                                        type="tel"
                                        value={formData.emergencyPhone}
                                        onChange={(e) => setFormData({ ...formData, emergencyPhone: e.target.value })}
                                        placeholder="+260 XXX XXX XXX"
                                        className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-3 text-slate-900 outline-none transition focus:border-cyan-400 focus:bg-white"
                                    />
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-semibold text-slate-700">Role</label>
                                    <select
                                        value={formData.role}
                                        onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                                        className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-3 text-slate-900 outline-none transition focus:border-cyan-400 focus:bg-white"
                                    >
                                        {STAFF_ROLE_OPTIONS.map(role => (
                                            <option key={role.key} value={role.key} className="bg-white text-slate-900">
                                                {role.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-semibold text-slate-700">Phone (Optional)</label>
                                    <input
                                        type="tel"
                                        value={formData.phone}
                                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                        placeholder="+260 XXX XXX XXX"
                                        className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-3 text-slate-900 outline-none transition focus:border-cyan-400 focus:bg-white"
                                    />
                                </div>

                                {formData.role === 'doctor' && (
                                    <div>
                                        <label className="mb-2 block text-sm font-semibold text-slate-700">Specialization</label>
                                        <input
                                            type="text"
                                            value={formData.specialization}
                                            onChange={(e) => setFormData({ ...formData, specialization: e.target.value })}
                                            placeholder="e.g., Cardiology"
                                            className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-3 text-slate-900 outline-none transition focus:border-cyan-400 focus:bg-white"
                                        />
                                    </div>
                                )}

                                {formData.role === 'doctor' && (
                                    <div>
                                        <label className="mb-2 block text-sm font-semibold text-slate-700">Department</label>
                                        <input
                                            type="text"
                                            value={formData.department}
                                            onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                                            placeholder="e.g., Internal Medicine"
                                            className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-3 text-slate-900 outline-none transition focus:border-cyan-400 focus:bg-white"
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-col gap-3 sm:flex-row">
                                <button
                                    type="submit"
                                    disabled={isCreating}
                                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-cyan-500 px-5 py-3 text-sm font-semibold text-white transition hover:from-blue-600 hover:to-cyan-600 disabled:opacity-50"
                                >
                                    {isCreating ? (
                                        <>
                                            <FaSpinner className="h-4 w-4 animate-spin" />
                                            Creating...
                                        </>
                                    ) : (
                                        <>
                                            <FaPlus className="h-4 w-4" />
                                            Create Account
                                        </>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowCreateForm(false)}
                                    className="rounded-xl bg-slate-200 px-5 py-3 text-sm font-semibold text-slate-900 transition hover:bg-slate-300"
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                <div className="mb-6">
                    <div className="relative">
                        <FaMagnifyingGlass className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search by name, email, or role..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full rounded-xl border-2 border-slate-200 bg-white py-3 pl-11 pr-4 text-base text-slate-900 outline-none transition focus:border-cyan-400 sm:text-sm"
                        />
                    </div>
                </div>

                <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                    {filteredStaff.length > 0 ? (
                        <>
                            {/* Mobile Staff Card View */}
                            <div className="divide-y divide-slate-100 md:hidden">
                                {filteredStaff.map(staff => (
                                    <div key={staff.id} className="p-4 space-y-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <div className="font-bold text-slate-900 text-sm">{staff.fullName}</div>
                                                <div className="text-xs text-slate-500 break-all">{staff.email}</div>
                                            </div>
                                            <div className="flex flex-col items-end gap-1 shrink-0">
                                                <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-[10px] font-semibold text-cyan-700">
                                                    {STAFF_ROLE_OPTIONS.find(r => r.key === staff.role)?.label || staff.role}
                                                </span>
                                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${staff.isActive === false ? 'bg-slate-200 text-slate-700' : 'bg-cyan-100 text-cyan-700'}`}>
                                                    {staff.isActive === false ? 'Inactive' : 'Active'}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                                            <button
                                                onClick={() => handleSuspendStaff(staff.id)}
                                                disabled={staff.isActive === false || staff.suspended === true}
                                                className="flex-1 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-100 disabled:opacity-40 active:scale-95"
                                            >
                                                <FaX className="h-3 w-3" /> Suspend
                                            </button>
                                            <button
                                                onClick={() => handleDeactivateStaff(staff.id)}
                                                disabled={staff.isActive === false}
                                                className="flex-1 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-2.5 py-1.5 text-xs font-semibold text-cyan-700 transition hover:bg-cyan-100 disabled:opacity-40 active:scale-95"
                                            >
                                                <FaTrash className="h-3 w-3" /> Deactivate
                                            </button>
                                            <button
                                                onClick={() => handleDeleteStaff(staff.id)}
                                                disabled={staff.isActive === false}
                                                className="flex-1 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-40 active:scale-95"
                                            >
                                                <FaTrash className="h-3 w-3" /> Delete
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Desktop Table View */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="min-w-full">
                                    <thead className="bg-slate-100">
                                        <tr>
                                            <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-700 sm:px-6">Name</th>
                                            <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-700 sm:px-6">Email</th>
                                            <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-700 sm:px-6">Role</th>
                                            <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-700 sm:px-6">Status</th>
                                            <th className="px-3 py-3 text-right text-xs font-semibold uppercase tracking-[0.2em] text-slate-700 sm:px-6">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredStaff.map(staff => (
                                            <tr key={staff.id} className="border-t border-slate-200 hover:bg-slate-50">
                                                <td className="px-3 py-3 text-sm text-slate-900 sm:px-6">{staff.fullName}</td>
                                                <td className="px-3 py-3 text-sm text-slate-600 sm:px-6">{staff.email}</td>
                                                <td className="px-3 py-3 sm:px-6">
                                                    <span className="rounded-full bg-cyan-100 px-2.5 py-1 text-xs font-medium text-cyan-700">
                                                        {STAFF_ROLE_OPTIONS.find(r => r.key === staff.role)?.label || staff.role}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-3 sm:px-6">
                                                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${staff.isActive === false ? 'bg-slate-200 text-slate-700' : 'bg-cyan-100 text-cyan-700'}`}>
                                                        {staff.isActive === false ? 'Inactive' : 'Active'}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-3 text-right sm:px-6">
                                                    <div className="flex justify-end gap-2">
                                                        <button onClick={() => handleSuspendStaff(staff.id)} disabled={staff.isActive === false || staff.suspended === true} className="rounded-md p-2 text-amber-600 transition hover:bg-amber-50 disabled:opacity-50" title="Suspend account"><FaX className="h-4 w-4" /></button>
                                                        <button onClick={() => handleDeactivateStaff(staff.id)} disabled={staff.isActive === false} className="rounded-md p-2 text-cyan-600 transition hover:bg-cyan-50 disabled:opacity-50" title="Reject / deactivate"><FaTrash className="h-4 w-4" /></button>
                                                        <button onClick={() => handleDeleteStaff(staff.id)} disabled={staff.isActive === false} className="rounded-md p-2 text-red-600 transition hover:bg-red-50 disabled:opacity-50" title="Permanent delete"><FaTrash className="h-4 w-4" /></button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    ) : (
                        <div className="p-10 text-center">
                            <FaUsers className="mx-auto mb-4 h-12 w-12 text-slate-400 opacity-50" />
                            <p className="text-slate-500">No staff members found</p>
                        </div>
                    )}
                </div>

                <div className="mt-8 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                    <div className="border-b border-slate-200 bg-slate-50 px-4 py-4 sm:px-6">
                        <h2 className="text-lg font-bold text-slate-900">Audit Log</h2>
                        <p className="text-sm text-slate-600">Recent activity across the platform</p>
                    </div>

                    {/* Mobile Audit Card List */}
                    <div className="divide-y divide-slate-100 md:hidden">
                        {auditLogs.length === 0 ? (
                            <div className="px-4 py-8 text-center text-sm text-slate-500">No audit activity recorded yet.</div>
                        ) : (
                            auditLogs.map((log) => (
                                <div key={log.id} className="p-3.5 space-y-1.5 text-xs text-slate-700">
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="font-semibold text-slate-900">{log.actorName || 'System'}</span>
                                        <span className="text-slate-400">{log.createdAt ? new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-700">
                                            {log.action || 'action'}
                                        </span>
                                        <span className="text-[11px] text-slate-500">{log.category || 'system'}</span>
                                    </div>
                                    <div className="text-slate-600 text-[11px] leading-relaxed">{log.details || 'No additional details'}</div>
                                </div>
                            ))
                        )}
                    </div>

                    {/* Desktop Audit Table */}
                    <div className="hidden md:block overflow-x-auto">
                        <table className="min-w-full">
                            <thead className="bg-slate-100">
                                <tr>
                                    <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-700 sm:px-6">Time</th>
                                    <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-700 sm:px-6">Actor</th>
                                    <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-700 sm:px-6">Action</th>
                                    <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-700 sm:px-6">Category</th>
                                    <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-700 sm:px-6">Target</th>
                                    <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-[0.2em] text-slate-700 sm:px-6">Details</th>
                                </tr>
                            </thead>
                            <tbody>
                                {auditLogs.length === 0 ? (
                                    <tr>
                                        <td colSpan="6" className="px-3 py-8 text-center text-sm text-slate-500 sm:px-6">No audit activity recorded yet.</td>
                                    </tr>
                                ) : (
                                    auditLogs.map((log) => (
                                        <tr key={log.id} className="border-t border-slate-200 hover:bg-slate-50">
                                            <td className="px-3 py-3 text-xs text-slate-600 sm:px-6">{log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}</td>
                                            <td className="px-3 py-3 text-xs text-slate-700 sm:px-6">{log.actorName || 'System'}</td>
                                            <td className="px-3 py-3 text-[11px] uppercase tracking-wide text-slate-700 sm:px-6">{log.action || 'unknown'}</td>
                                            <td className="px-3 py-3 text-xs text-slate-700 sm:px-6">{log.category || 'system'}</td>
                                            <td className="px-3 py-3 text-xs text-slate-700 sm:px-6">{log.targetName || log.targetUid || '—'}</td>
                                            <td className="px-3 py-3 max-w-md text-xs text-slate-600 sm:px-6">{log.details || 'No additional details'}</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="mt-6 rounded-xl border border-cyan-200 bg-cyan-50 p-3 text-sm text-slate-800 sm:p-4">
                    <p>
                        <strong>Total Staff:</strong> {filteredStaff.length} |
                        <strong className="ml-2">Allowed roles:</strong> Doctor, Pharmacist, Lab Technician, Nurse, Mental Health Counselor, HIV Professional, Receptionist, Admin
                    </p>
                </div>
            </div>
        </div>
    )
}
