import admin from 'firebase-admin'
import fs from 'fs'
import path from 'path'

const SERVICE_ACCOUNT_PATH = path.resolve(process.cwd(), 'serviceAccountKey.json')

if (!fs.existsSync(SERVICE_ACCOUNT_PATH)) {
    console.error('serviceAccountKey.json not found in project root. Aborting.')
    process.exit(1)
}

const serviceAccount = JSON.parse(fs.readFileSync(SERVICE_ACCOUNT_PATH, 'utf8'))

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
})

const db = admin.firestore()

async function verifyUserByEmail(email) {
    if (!email) {
        console.error('Usage: node verifyUserByEmail.mjs user@example.com')
        process.exit(1)
    }

    const cleanEmail = email.trim().toLowerCase()
    console.log(`Verifying user: ${cleanEmail}`)

    try {
        const user = await admin.auth().getUserByEmail(cleanEmail)
        await admin.auth().updateUser(user.uid, { emailVerified: true })
        console.log(`Updated Firebase Auth for ${cleanEmail} (uid: ${user.uid}): emailVerified = true`)

        const staffDoc = await db.collection('staffData').doc(user.uid).get()
        if (staffDoc.exists) {
            await db.collection('staffData').doc(user.uid).update({
                emailVerified: true,
                manuallyVerifiedAt: new Date().toISOString()
            })
            console.log(`Updated staffData document for ${cleanEmail}: emailVerified = true`)
        } else {
            console.log(`No staffData document for uid: ${user.uid}`)
        }

        console.log(`SUCCESS: ${cleanEmail} is now verified and can log in immediately.`)
    } catch (err) {
        console.error('Failed to verify user:', err.message)
        process.exit(2)
    }
}

(async () => {
    const email = process.argv[2]
    try {
        await verifyUserByEmail(email)
    } finally {
        try { await admin.app().delete() } catch (e) { }
    }
})()
