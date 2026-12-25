import { addDoc, collection, getDocs, orderBy, query, where, doc, updateDoc, getDoc, writeBatch } from 'firebase/firestore'
import { db } from '../firebase/config'

export const ANONYMOUS_STUDENT_LABEL = 'Anonymous student'

/** Shared mental buddy + HIV counselling configuration (keep flows identical). */
export const COUNSELLING_APPOINTMENT_TYPES = {
    mental_buddy: {
        staffRole: 'mentalHealthCounselor',
        requestTitle: 'Mental buddy',
        requestLabel: 'mental buddy',
        sessionStartNote: 'Mental buddy chat session started by student.'
    },
    hiv_counselling: {
        staffRole: 'hivProfessional',
        requestTitle: 'HIV counselling',
        requestLabel: 'HIV counselling',
        sessionStartNote: 'HIV counselling chat session started by student.'
    }
}

export function isCounsellingAppointmentType(appointmentType) {
    return appointmentType === 'mental_buddy' || appointmentType === 'hiv_counselling'
}

export function getCounsellingFlowConfig(appointmentType) {
    return COUNSELLING_APPOINTMENT_TYPES[appointmentType] || null
}

export function resolveCounsellingStudentDisplayName({ anonymousChat, name }) {
    return anonymousChat ? ANONYMOUS_STUDENT_LABEL : (name || 'Student')
}

export function resolveCounsellingMessageSenderName({ anonymousChat, senderType, senderName, senderId, studentUid }) {
    const isStudentMessage = senderType === 'student' || (studentUid && senderId === studentUid)
    if (anonymousChat && isStudentMessage) {
        return ANONYMOUS_STUDENT_LABEL
    }
    return senderName || 'User'
}

export async function notifyRecipients({ userIds, title, message, type = 'general', relatedId = '' }) {
    const uniqueUserIds = [...new Set((userIds || []).filter(Boolean))]

    await Promise.all(uniqueUserIds.map((userId) => addDoc(collection(db, 'notifications'), {
        userId,
        title,
        message,
        type,
        relatedId,
        createdAt: new Date().toISOString(),
        read: false,
        readAt: null
    })))
}

export async function createStudentConsultation(payload) {
    // Validate that we have a valid user ID
    if (!payload.createdBy) {
        throw new Error('User ID is required to create a consultation')
    }

    const isAnonymous = !!payload.anonymousChat
    const studentDisplayName = resolveCounsellingStudentDisplayName({
        anonymousChat: isAnonymous,
        name: payload.patientName
    })

    const appointmentData = {
        patientName: studentDisplayName,
        patientPhone: payload.patientPhone || '',
        patientEmail: isAnonymous ? '' : (payload.patientEmail || ''),
        studentNumber: payload.studentNumber || '',
        appointmentDate: payload.appointmentDate || new Date().toISOString().split('T')[0],
        appointmentTime: payload.appointmentTime || '09:00',
        appointmentType: payload.appointmentType || 'consultation',
        doctorName: payload.doctorName || 'Awaiting assignment',
        doctorId: payload.doctorId || '',
        symptoms: payload.symptoms || '',
        severity: payload.severity || 'moderate',
        notes: payload.notes || '',
        attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
        status: payload.status || 'submitted',
        createdBy: payload.createdBy,
        source: 'student-portal',
        anonymousChat: !!payload.anonymousChat,
        visibility: payload.anonymousChat ? 'anonymous' : 'identified',
        acceptedBy: payload.acceptedBy || '',
        acceptedByName: payload.acceptedByName || '',
        assignedCounselorRole: payload.assignedCounselorRole || '',
        meta: payload.meta || {},
        queueNumber: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    }

    const appointmentRef = doc(collection(db, 'appointments'))
    let sessionRef = null
    let sessionId = null

    if (isCounsellingAppointmentType(appointmentData.appointmentType)) {
        sessionRef = doc(collection(db, 'counsellingSessions'))
        sessionId = sessionRef.id
        appointmentData.counsellingSessionId = sessionId
    }

    let nextQueueNumber = null
    let queueEntryRef = null
    const batch = writeBatch(db)

    if ((appointmentData.appointmentType || 'consultation') === 'consultation') {
        const queueStudentId = (payload.studentNumber || payload.studentId || payload.createdBy).trim()
        if (queueStudentId) {
            try {
                // Scope queries to the signed-in student so Firestore list rules allow them.
                const queueQuery = query(
                    collection(db, 'studentQueue'),
                    where('studentUid', '==', payload.createdBy)
                )
                const existingQueueSnap = await getDocs(queueQuery)
                const existingQueueDocs = existingQueueSnap.docs.map(d => d.data() || {})
                const hasActive = existingQueueDocs.some(d => (d.status || '') !== 'served')

                if (!hasActive) {
                    // Try to get max queue number across queue
                    let maxQueueNumber = 0
                    try {
                        const allQueueSnap = await getDocs(collection(db, 'studentQueue'))
                        maxQueueNumber = allQueueSnap.empty ? 0 : Math.max(...allQueueSnap.docs.map(d => Number(d.data().queueNumber) || 0), 0)
                    } catch (e) {
                        console.warn('Could not read entire studentQueue for max number, calculating sequence fallback:', e)
                        maxQueueNumber = Math.floor((Date.now() / 1000) % 900) + 100
                    }
                    nextQueueNumber = maxQueueNumber + 1

                    // Update appointmentData with queue number
                    appointmentData.queueNumber = nextQueueNumber

                    queueEntryRef = doc(collection(db, 'studentQueue'))
                    batch.set(queueEntryRef, {
                        studentId: queueStudentId,
                        studentUid: payload.createdBy,
                        studentNumber: payload.studentNumber || queueStudentId,
                        studentName: appointmentData.patientName || payload.patientName || 'Student',
                        email: appointmentData.patientEmail || payload.patientEmail || '',
                        sessionType: 'consultation',
                        status: 'waiting',
                        queueNumber: nextQueueNumber,
                        addedBy: appointmentData.createdBy,
                        addedByName: 'Student portal',
                        source: 'student-portal',
                        appointmentId: appointmentRef.id,
                        chiefComplaint: appointmentData.symptoms || 'General Consultation',
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString()
                    })
                }
            } catch (err) {
                console.error('Error calculating queue position:', err)
            }
        }
    }

    batch.set(appointmentRef, appointmentData)

    if (sessionRef && isCounsellingAppointmentType(appointmentData.appointmentType)) {
        const flowConfig = getCounsellingFlowConfig(appointmentData.appointmentType)
        batch.set(sessionRef, {
            appointmentId: appointmentRef.id,
            appointmentType: appointmentData.appointmentType,
            role: flowConfig?.staffRole || '',
            studentUid: payload.createdBy,
            studentName: studentDisplayName,
            anonymousChat: isAnonymous,
            counselorUid: '',
            counselorName: '',
            status: 'submitted',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            closedAt: null,
            closedBy: ''
        })
    }

    await batch.commit()

    if ((appointmentData.appointmentType || 'consultation') === 'consultation') {
        try {
            await notifyRecipients({
                userIds: [payload.createdBy],
                title: 'Consultation Queued',
                message: nextQueueNumber
                    ? `Your consultation request has been queued as Ticket #${nextQueueNumber}. Please monitor your queue position in the Student Portal.`
                    : 'Your consultation request has been submitted to the clinic queue.',
                type: 'consultation_queued',
                relatedId: appointmentRef.id
            })
        } catch (notifErr) {
            console.warn('Could not send queue notification to student:', notifErr)
        }
    }

    if (isCounsellingAppointmentType(appointmentData.appointmentType)) {
        const flowConfig = getCounsellingFlowConfig(appointmentData.appointmentType)
        const initialMessage = (payload.symptoms || payload.meta?.mentalSummary || '').trim()

        if (initialMessage && sessionId) {
            await sendCounsellingMessage({
                sessionId,
                senderType: 'student',
                senderId: payload.createdBy,
                senderName: studentDisplayName,
                message: initialMessage
            })
        }

        const staffQuery = query(collection(db, 'staffData'), where('role', '==', flowConfig?.staffRole || ''))
        const staffSnapshot = await getDocs(staffQuery)
        const counselorIds = staffSnapshot.docs.map((entry) => entry.id).filter(Boolean)

        if (counselorIds.length > 0 && flowConfig) {
            await notifyRecipients({
                userIds: counselorIds,
                title: `${flowConfig.requestTitle} request received`,
                message: `${isAnonymous ? 'An anonymous student' : (appointmentData.patientName || 'A student')} has submitted a ${flowConfig.requestLabel} message and is waiting for a response.`,
                type: 'counselling_request',
                relatedId: sessionId || appointmentRef.id
            })
        }
    }

    return {
        id: appointmentRef.id,
        ...appointmentData,
        counsellingSessionId: sessionId || appointmentData.counsellingSessionId || null
    }
}

export async function getDoctorsForAssignment() {
    const staffRef = collection(db, 'staffData')
    const q = query(staffRef, where('role', '==', 'doctor'))
    const snapshot = await getDocs(q)

    return snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data()
    }))
}

export async function getStudentAppointmentsByUser(userId) {
    if (!userId) return []

    const appointmentsRef = collection(db, 'appointments')
    const q = query(
        appointmentsRef,
        where('createdBy', '==', userId)
    )

    const snapshot = await getDocs(q)

    const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data()
    }))

    // sort client-side by createdAt desc to avoid requiring a composite index
    items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    return items
}

export async function createCounsellingChatSession({ appointmentId, studentUid, studentName, counselorUid = '', counselorName = '', appointmentType = 'mental_buddy', role = '' }) {
    if (!appointmentId || !studentUid) return null

    const flowConfig = getCounsellingFlowConfig(appointmentType)
    const existing = await getCounsellingChatSessionForAppointment(appointmentId, {
        studentUid,
        counsellingSessionId: null
    })
    if (existing?.id) {
        return existing.id
    }

    const sessionDoc = await addDoc(collection(db, 'counsellingSessions'), {
        appointmentId,
        appointmentType,
        role: role || flowConfig?.staffRole || 'mentalHealthCounselor',
        studentUid,
        studentName: studentName || 'Student',
        counselorUid: counselorUid || '',
        counselorName: counselorName || '',
        status: 'submitted',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        closedAt: null,
        closedBy: ''
    })

    return sessionDoc.id
}

export async function getCounsellingChatSessionForAppointment(appointmentId, options = {}) {
    const { studentUid, counsellingSessionId } = options

    if (counsellingSessionId) {
        const sessionSnap = await getDoc(doc(db, 'counsellingSessions', counsellingSessionId))
        if (sessionSnap.exists()) {
            return { id: sessionSnap.id, ...sessionSnap.data() }
        }
    }

    if (!appointmentId) return null

    if (studentUid) {
        const studentScopedQuery = query(
            collection(db, 'counsellingSessions'),
            where('appointmentId', '==', appointmentId),
            where('studentUid', '==', studentUid)
        )
        const studentSnapshot = await getDocs(studentScopedQuery)
        if (!studentSnapshot.empty) {
            const sessionDoc = studentSnapshot.docs[0]
            return { id: sessionDoc.id, ...sessionDoc.data() }
        }
        return null
    }

    const staffQuery = query(
        collection(db, 'counsellingSessions'),
        where('appointmentId', '==', appointmentId),
        orderBy('createdAt', 'desc')
    )
    const snapshot = await getDocs(staffQuery)
    if (snapshot.empty) return null

    return {
        id: snapshot.docs[0].id,
        ...snapshot.docs[0].data()
    }
}

export async function sendCounsellingMessage({ sessionId, senderType, senderId, senderName, message }) {
    const trimmedMessage = (message || '').trim()
    if (!sessionId || !trimmedMessage) return null

    const sessionSnap = await getDoc(doc(db, 'counsellingSessions', sessionId))
    const sessionData = sessionSnap.exists() ? sessionSnap.data() : {}
    const sessionStudentUid = sessionData.studentUid || ''
    const storedSenderName = resolveCounsellingMessageSenderName({
        anonymousChat: !!sessionData.anonymousChat,
        senderType,
        senderName,
        senderId,
        studentUid: sessionStudentUid
    })

    const payload = {
        sessionId,
        senderType,
        senderId: senderId || '',
        senderName: storedSenderName,
        studentUid: sessionStudentUid,
        message: trimmedMessage,
        createdAt: new Date().toISOString(),
        read: false,
        readAt: null
    }

    const msgRef = await addDoc(collection(db, 'counsellingMessages'), payload)

    await updateDoc(doc(db, 'counsellingSessions', sessionId), {
        status: 'active',
        updatedAt: new Date().toISOString()
    })

    return { id: msgRef.id, ...payload }
}

export async function getCounsellingMessages(sessionId) {
    if (!sessionId) return []

    const q = query(
        collection(db, 'counsellingMessages'),
        where('sessionId', '==', sessionId),
        orderBy('createdAt', 'asc')
    )

    const snapshot = await getDocs(q)
    return snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
}

export async function acceptCounsellingSession({
    appointmentId,
    sessionId,
    counselorUid,
    counselorName,
    counselorRole,
    studentUid,
    appointmentType = 'mental_buddy'
}) {
    if (!appointmentId || !sessionId || !counselorUid) return null

    await updateDoc(doc(db, 'appointments', appointmentId), {
        status: 'accepted',
        acceptedBy: counselorUid,
        acceptedByName: counselorName || 'Counselor',
        assignedCounselorRole: counselorRole || '',
        updatedAt: new Date().toISOString()
    })

    await updateDoc(doc(db, 'counsellingSessions', sessionId), {
        status: 'active',
        counselorUid,
        counselorName: counselorName || 'Counselor',
        updatedAt: new Date().toISOString()
    })

    if (studentUid) {
        const sessionLabel = appointmentType === 'hiv_counselling' ? 'HIV counselling' : 'mental buddy'
        await notifyRecipients({
            userIds: [studentUid],
            title: 'Counsellor accepted your session',
            message: `${counselorName || 'A counsellor'} has accepted your ${sessionLabel} request and is ready to talk.`,
            type: 'counselling_accepted',
            relatedId: sessionId
        })
    }

    return true
}

export async function declineCounsellingRequest({
    appointmentId,
    sessionId,
    studentUid,
    counselorName,
    appointmentType = 'mental_buddy'
}) {
    if (!appointmentId) return null

    await updateDoc(doc(db, 'appointments', appointmentId), {
        status: 'rejected',
        updatedAt: new Date().toISOString()
    })

    if (sessionId) {
        await updateDoc(doc(db, 'counsellingSessions', sessionId), {
            status: 'closed',
            closedAt: new Date().toISOString(),
            closedBy: counselorName || 'Counselor',
            updatedAt: new Date().toISOString()
        })
    }

    if (studentUid) {
        const sessionLabel = appointmentType === 'hiv_counselling' ? 'HIV counselling' : 'mental buddy'
        await notifyRecipients({
            userIds: [studentUid],
            title: 'Counselling request declined',
            message: `Your ${sessionLabel} request could not be taken at this time. Please try again or visit the clinic in person if you need urgent support.`,
            type: 'counselling_closed',
            relatedId: sessionId || appointmentId
        })
    }

    return true
}

export async function closeCounsellingSession(sessionId, userId) {
    if (!sessionId) return null

    const sessionDoc = await getDoc(doc(db, 'counsellingSessions', sessionId))
    if (sessionDoc.exists()) {
        const sessionData = sessionDoc.data()
        const otherUserId = sessionData.studentUid === userId ? (sessionData.counselorUid || '') : (sessionData.studentUid || '')

        if (otherUserId) {
            await notifyRecipients({
                userIds: [otherUserId],
                title: 'Counselling conversation ended',
                message: 'The other party has closed this conversation. You can still view the history, but the session is now complete.',
                type: 'counselling_closed',
                relatedId: sessionId
            })
        }
    }

    await updateDoc(doc(db, 'counsellingSessions', sessionId), {
        status: 'closed',
        closedAt: new Date().toISOString(),
        closedBy: userId || '',
        updatedAt: new Date().toISOString()
    })

    return true
}

export async function getStaffUserIdsByRole(roles) {
    if (!roles || roles.length === 0) return []
    try {
        const q = query(collection(db, 'staffData'), where('role', 'in', roles))
        const snapshot = await getDocs(q)
        return snapshot.docs.map((docSnap) => docSnap.id).filter(Boolean)
    } catch (err) {
        console.error('Error fetching staff notification recipients:', err)
        return []
    }
}

export async function resolveStudentUid({ studentUid, studentNumber, studentId, email }) {
    console.log('resolveStudentUid called with:', { studentUid, studentNumber, studentId, email })

    // Check if studentUid is already a valid Firebase UID (more lenient check - at least 10 chars, not all digits)
    if (studentUid && typeof studentUid === 'string' && studentUid.length >= 10 && !/^\d+$/.test(studentUid)) {
        console.log('Using provided studentUid:', studentUid)
        return studentUid
    }

    // Check if studentId is a valid Firebase UID (more lenient check)
    if (studentId && typeof studentId === 'string' && studentId.length >= 10 && !/^\d+$/.test(studentId)) {
        console.log('Using provided studentId as UID:', studentId)
        return studentId
    }

    // Try to resolve by student number (numeric ID)
    const num = studentNumber || (studentId && /^\d+$/.test(String(studentId).trim()) ? String(studentId).trim() : null)
    if (num) {
        try {
            const cleanNum = String(num).trim()
            console.log('Attempting to resolve by studentNumber:', cleanNum)

            const q1 = query(collection(db, 'staffData'), where('studentNumber', '==', cleanNum))
            const snap1 = await getDocs(q1)
            if (!snap1.empty) {
                const resolvedId = snap1.docs[0].id
                console.log('Resolved student UID by studentNumber:', resolvedId)
                return resolvedId
            }

            const q2 = query(collection(db, 'staffData'), where('studentId', '==', cleanNum))
            const snap2 = await getDocs(q2)
            if (!snap2.empty) {
                const resolvedId = snap2.docs[0].id
                console.log('Resolved student UID by studentId field:', resolvedId)
                return resolvedId
            }

            console.log('No student found with studentNumber:', cleanNum)
        } catch (e) {
            console.warn('Could not resolve student UID by studentNumber/studentId:', e)
        }
    }

    // Try to resolve by email
    if (email) {
        try {
            const cleanEmail = String(email).trim().toLowerCase()
            console.log('Attempting to resolve by email:', cleanEmail)

            const q = query(collection(db, 'staffData'), where('email', '==', cleanEmail))
            const snap = await getDocs(q)
            if (!snap.empty) {
                const resolvedId = snap.docs[0].id
                console.log('Resolved student UID by email:', resolvedId)
                return resolvedId
            }

            console.log('No student found with email:', cleanEmail)
        } catch (e) {
            console.warn('Could not resolve student UID by email:', e)
        }
    }

    // Fallback: try to return any non-empty, non-numeric studentUid or studentId
    const fallback = studentUid || studentId || ''
    if (fallback && !/^\d+$/.test(fallback) && fallback.length >= 10) {
        console.log('Using fallback UID (lenient check):', fallback)
        return fallback
    }

    console.warn('Could not resolve student UID, returning empty string')
    return ''
}

export async function createLabRequestNotification({
    studentUid,
    studentNumber,
    studentId,
    studentName,
    doctorName,
    testName,
    requestId,
    isSummon = false
}) {
    try {
        console.log('Creating lab request notification for:', { studentUid, studentNumber, studentId, studentName })
        const resolvedUid = await resolveStudentUid({ studentUid, studentNumber, studentId })
        console.log('Resolved student UID for notification:', resolvedUid)
        const staffIds = await getStaffUserIdsByRole(['labTechnician'])

        // 1. Notify Student
        if (resolvedUid) {
            const title = isSummon
                ? '🚨 Summoned to Laboratory'
                : '🧪 Laboratory Investigation Ordered'
            const message = isSummon
                ? `The laboratory technician has summoned you for your test: ${testName || 'Lab Investigation'}. Please proceed immediately to the clinic laboratory desk.`
                : `Dr. ${doctorName || 'Doctor'} has ordered a laboratory test (${testName || 'Lab Investigation'}) for you. Please proceed to the clinic laboratory.`

            await addDoc(collection(db, 'notifications'), {
                userId: resolvedUid,
                title,
                message,
                type: 'lab_request',
                relatedId: requestId,
                createdAt: new Date().toISOString(),
                read: false,
                readAt: null
            })
            console.log('✅ Lab request notification sent to student:', resolvedUid)
        } else {
            console.error('❌ Could not resolve student UID for lab request notification')
            console.error('❌ Student will NOT be notified about lab request!')
            console.error('❌ Debug info:', { studentUid, studentNumber, studentId, studentName })
        }

        // 2. Notify Lab Technicians (if new order, not a summon)
        if (!isSummon && staffIds.length > 0) {
            await Promise.all(staffIds.map((userId) => addDoc(collection(db, 'notifications'), {
                userId,
                title: 'New Lab Request Received',
                message: `Dr. ${doctorName || 'Doctor'} requested ${testName || 'a lab test'} for ${studentName || 'Student'} (ID: ${studentNumber || '—'}).`,
                type: 'lab_request',
                relatedId: requestId,
                createdAt: new Date().toISOString(),
                read: false,
                readAt: null
            })))
            console.log('✅ Lab request notifications sent to technicians:', staffIds.length)
        }
    } catch (err) {
        console.error('❌ Error creating lab request notification:', err)
    }
}
