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

async function generateLink(email) {
    if (!email) {
        console.error('Usage: node generateVerificationLink.mjs user@example.com')
        process.exit(1)
    }

    const cleanEmail = email.trim().toLowerCase()
    try {
        const link = await admin.auth().generateEmailVerificationLink(cleanEmail, {
            url: 'https://clinic-management-system-one-pi.vercel.app/login',
            handleCodeInApp: true
        })
        console.log(`\n========================================`)
        console.log(`Email Verification Link for ${cleanEmail}:`)
        console.log(link)
        console.log(`========================================\n`)
    } catch (err) {
        console.error('Failed to generate link:', err.message)
        process.exit(2)
    }
}

(async () => {
    const email = process.argv[2]
    try {
        await generateLink(email)
    } finally {
        try { await admin.app().delete() } catch (e) { }
    }
})()
