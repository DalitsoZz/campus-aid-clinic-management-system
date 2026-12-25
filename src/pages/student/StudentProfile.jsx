import { useEffect, useRef, useState } from 'react'
import { doc, onSnapshot, updateDoc } from 'firebase/firestore'
import { FaCalendarDays, FaCamera, FaEnvelope, FaIdCard, FaUser, FaPhone } from 'react-icons/fa6'
import { useAuth } from '../../hooks/useAuth'
import { db } from '../../firebase/config'

export default function StudentProfile() {
    const { currentUser } = useAuth()
    const fileInputRef = useRef(null)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [message, setMessage] = useState({ type: '', text: '' })
    const [form, setForm] = useState({
        fullName: '',
        email: '',
        studentId: '',
        dateOfBirth: '',
        profilePhoto: '',
        emergencyContactName: '',
        emergencyContactPhone: ''
    })

    useEffect(() => {
        if (!currentUser?.uid) return

        const userDocRef = doc(db, 'staffData', currentUser.uid)
        const unsubscribe = onSnapshot(userDocRef, (snapshot) => {
            const data = snapshot.data() || {}
            const studentId = (data.studentId || data.studentNumber || '').trim()

            setForm({
                fullName: data.fullName || currentUser.displayName || '',
                email: data.email || currentUser.email || '',
                studentId,
                dateOfBirth: data.dateOfBirth || '',
                profilePhoto: data.profilePhoto || localStorage.getItem('student_profile_photo') || currentUser.photoURL || '',
                emergencyContactName: data.emergencyContact?.name || '',
                emergencyContactPhone: data.emergencyContact?.phone || ''
            })
            setLoading(false)
        }, (error) => {
            console.error('Error fetching profile data:', error)
            setLoading(false)
        })

        return () => unsubscribe()
    }, [currentUser])

    const handleFieldChange = (field, value) => {
        setForm((prev) => ({ ...prev, [field]: value }))
    }

    const handlePhotoUpload = (event) => {
        const file = event.target.files?.[0]
        if (!file) return

        const reader = new FileReader()
        reader.onload = () => {
            const result = String(reader.result || '')
            setForm((prev) => ({ ...prev, profilePhoto: result }))
            try {
                localStorage.setItem('student_profile_photo', result)
            } catch {
                // ignore storage errors
            }
        }
        reader.readAsDataURL(file)
    }

    const handleSave = async () => {
        if (!currentUser?.uid) return

        setSaving(true)
        setMessage({ type: '', text: '' })

        try {
            const cleanedName = form.fullName.trim() || currentUser.displayName || 'Student'
            const cleanedStudentId = (form.studentId || '').trim()

            const profileUpdate = {
                fullName: cleanedName,
                email: form.email || currentUser.email || '',
                dateOfBirth: form.dateOfBirth || '',
                profilePhoto: form.profilePhoto || '',
                emergencyContact: {
                    name: form.emergencyContactName || '',
                    phone: form.emergencyContactPhone || ''
                },
                updatedAt: new Date().toISOString()
            }

            if (cleanedStudentId) {
                profileUpdate.studentId = cleanedStudentId
                profileUpdate.studentNumber = cleanedStudentId
            }

            await updateDoc(doc(db, 'staffData', currentUser.uid), profileUpdate)

            if (form.profilePhoto) {
                try {
                    localStorage.setItem('student_profile_photo', form.profilePhoto)
                } catch {
                    // ignore storage errors
                }
            }

            setMessage({ type: 'success', text: 'Profile saved successfully.' })
        } catch (error) {
            console.error('Error saving student profile:', error)
            setMessage({ type: 'error', text: 'Could not save profile. Please try again.' })
        } finally {
            setSaving(false)
        }
    }

    if (loading) {
        return (
            <div className="px-6 py-10 text-slate-900">
                <div className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center text-slate-600">
                    Loading profile...
                </div>
            </div>
        )
    }

    return (
        <div className="text-slate-900">
            <main className="mx-auto max-w-5xl px-3 sm:px-6 py-4 sm:py-8">
                <div className="mb-4">
                    <a
                        href="/student"
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:border-cyan-200 hover:bg-cyan-50 min-h-[44px] shadow-xs"
                    >
                        ← Back to Portal
                    </a>
                </div>

                <div className="rounded-[28px] border border-slate-200 bg-white shadow-sm overflow-hidden">
                    <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-4 sm:px-6 sm:py-6">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-center gap-3 sm:gap-4">
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="group relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-cyan-200 bg-cyan-50 text-cyan-600 shadow-sm transition hover:border-cyan-300 sm:h-20 sm:w-20 flex-shrink-0"
                                    title="Upload profile photo"
                                >
                                    {form.profilePhoto ? (
                                        <img src={form.profilePhoto} alt="Student profile" className="h-full w-full object-cover" />
                                    ) : (
                                        <FaUser className="h-8 w-8 sm:h-10 sm:w-10" />
                                    )}
                                    <span className="absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-full bg-cyan-600 text-white shadow-md sm:h-7 sm:w-7">
                                        <FaCamera className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                                    </span>
                                    <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                                </button>

                                <div className="min-w-0">
                                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Student Profile</p>
                                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 truncate">{form.fullName || 'Student'}</h1>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={handleSave}
                                disabled={saving}
                                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-cyan-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-60 min-h-[44px]"
                            >
                                {saving ? 'Saving...' : 'Save Profile'}
                            </button>
                        </div>
                    </div>

                    <div className="p-4 sm:p-6 md:p-8">
                        {message.text ? (
                            <div className={`mb-4 rounded-xl border px-3 py-2.5 text-xs sm:mb-6 sm:px-4 sm:py-3 sm:text-sm ${message.type === 'success'
                                ? 'border-cyan-200 bg-cyan-50 text-cyan-700'
                                : 'border-cyan-200 bg-cyan-50 text-cyan-700'}`}>
                                {message.text}
                            </div>
                        ) : null}

                        <div className="grid gap-4 sm:gap-5 md:grid-cols-2">
                            <div className="space-y-2">
                                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:text-sm">
                                    <FaIdCard className="h-3.5 w-3.5 text-cyan-600 sm:h-4 sm:w-4" />
                                    Student ID
                                </label>
                                <input
                                    type="text"
                                    value={form.studentId}
                                    onChange={(e) => handleFieldChange('studentId', e.target.value)}
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-cyan-400 sm:px-4 sm:py-3"
                                    placeholder="Set student ID"
                                />
                                <p className="text-[10px] text-slate-500 sm:text-xs">Enter the student ID used for queue and lab tracking.</p>
                            </div>

                            <div className="space-y-2">
                                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:text-sm">
                                    <FaUser className="h-3.5 w-3.5 text-cyan-600 sm:h-4 sm:w-4" />
                                    Full name
                                </label>
                                <input
                                    type="text"
                                    value={form.fullName}
                                    onChange={(e) => handleFieldChange('fullName', e.target.value)}
                                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-cyan-400 sm:px-4 sm:py-3"
                                    placeholder="Enter full name"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:text-sm">
                                    <FaCalendarDays className="h-3.5 w-3.5 text-cyan-600 sm:h-4 sm:w-4" />
                                    Date of birth
                                </label>
                                <input
                                    type="date"
                                    value={form.dateOfBirth}
                                    onChange={(e) => handleFieldChange('dateOfBirth', e.target.value)}
                                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-cyan-400 sm:px-4 sm:py-3"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:text-sm">
                                    <FaEnvelope className="h-3.5 w-3.5 text-cyan-600 sm:h-4 sm:w-4" />
                                    Email address
                                </label>
                                <input
                                    type="email"
                                    value={form.email}
                                    onChange={(e) => handleFieldChange('email', e.target.value)}
                                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-cyan-400 sm:px-4 sm:py-3"
                                    placeholder="student@email.com"
                                />
                            </div>

                            <div className="space-y-2 md:col-span-2">
                                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:text-sm">
                                    <FaPhone className="h-3.5 w-3.5 text-cyan-600 sm:h-4 sm:w-4" />
                                    Emergency Contact
                                </label>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <input
                                        type="text"
                                        value={form.emergencyContactName}
                                        onChange={(e) => handleFieldChange('emergencyContactName', e.target.value)}
                                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-cyan-400 sm:px-4 sm:py-3"
                                        placeholder="Contact name"
                                    />
                                    <input
                                        type="tel"
                                        value={form.emergencyContactPhone}
                                        onChange={(e) => handleFieldChange('emergencyContactPhone', e.target.value)}
                                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-cyan-400 sm:px-4 sm:py-3"
                                        placeholder="Phone number"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    )
}
