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

const auth = admin.auth()
const db = admin.firestore()

// Whitelist of accounts that MUST NEVER BE DELETED
const PRESERVED_EMAILS = [
    'nswana.faith@cs.unza.zm',
    'chipampe.karen0@gmail.com',
    'chipampekaren0@gmail.com'
].map(e => e.trim().toLowerCase())

function isPreserved(email) {
    if (!email) return false
    return PRESERVED_EMAILS.includes(email.trim().toLowerCase())
}

async function cleanAccounts() {
    console.log('=== STARTING CLEANUP OF USER ACCOUNTS ===')
    console.log('Preserved Accounts:')
    PRESERVED_EMAILS.forEach(e => console.log(` - ${e}`))
    console.log('')

    // 1. Clean Firebase Auth
    console.log('--- 1. CLEANING FIREBASE AUTHENTICATION ---')
    const listUsers = await auth.listUsers(1000)
    let authDeletedCount = 0
    let authPreservedCount = 0

    for (const user of listUsers.users) {
        const email = user.email || ''
        if (isPreserved(email)) {
            console.log(`[AUTH] PRESERVED: ${email} (${user.displayName || 'No Name'}, uid: ${user.uid})`)
            authPreservedCount++
        } else {
            console.log(`[AUTH] DELETING:  ${email} (${user.displayName || 'No Name'}, uid: ${user.uid})`)
            await auth.deleteUser(user.uid)
            authDeletedCount++
        }
    }
    console.log(`Auth cleanup summary: ${authDeletedCount} deleted, ${authPreservedCount} preserved.\n`)

    // 2. Clean Firestore staffData
    console.log('--- 2. CLEANING FIRESTORE staffData ---')
    const staffSnapshot = await db.collection('staffData').get()
    let staffDeletedCount = 0
    let staffPreservedCount = 0

    for (const docSnap of staffSnapshot.docs) {
        const data = docSnap.data()
        const email = data.email || ''
        if (isPreserved(email)) {
            console.log(`[staffData] PRESERVED: ${email} (${data.fullName || 'No Name'}, id: ${docSnap.id})`)
            staffPreservedCount++
        } else {
            console.log(`[staffData] DELETING:  ${email} (${data.fullName || 'No Name'}, id: ${docSnap.id})`)
            await docSnap.ref.delete()
            staffDeletedCount++
        }
    }
    console.log(`staffData cleanup summary: ${staffDeletedCount} deleted, ${staffPreservedCount} preserved.\n`)

    // 3. Clean studentQueue if applicable
    console.log('--- 3. CLEANING studentQueue ---')
    const queueSnapshot = await db.collection('studentQueue').get()
    let queueDeletedCount = 0
    for (const docSnap of queueSnapshot.docs) {
        const data = docSnap.data()
        const email = data.studentEmail || data.email || ''
        if (!isPreserved(email)) {
            console.log(`[studentQueue] DELETING: ${docSnap.id} (${data.studentName || email})`)
            await docSnap.ref.delete()
            queueDeletedCount++
        }
    }
    console.log(`studentQueue cleanup summary: ${queueDeletedCount} deleted.\n`)

    // 4. Verify Final State
    console.log('--- 4. FINAL VERIFICATION ---')
    const remainingAuth = await auth.listUsers(1000)
    console.log(`Remaining Firebase Auth Users (${remainingAuth.users.length}):`)
    remainingAuth.users.forEach(u => console.log(` - ${u.email} (${u.displayName || 'No Name'}) [${u.uid}]`))

    const remainingStaff = await db.collection('staffData').get()
    console.log(`\nRemaining Firestore staffData Documents (${remainingStaff.size}):`)
    remainingStaff.forEach(d => console.log(` - ${d.data().email} (${d.data().fullName}) [${d.id}]`))

    console.log('\n=== CLEANUP COMPLETED SUCCESSFULLY ===')
}

(async () => {
    try {
        await cleanAccounts()
    } catch (err) {
        console.error('Cleanup failed with error:', err)
        process.exit(1)
    } finally {
        try { await admin.app().delete() } catch (e) { }
    }
})()
