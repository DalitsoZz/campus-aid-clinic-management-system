/**
 * Script to delete user accounts from Firestore
 * Run with: node scripts/delete-users.js
 *
 * REQUIREMENTS:
 * - Firebase Admin SDK installed: npm install firebase-admin
 * - Service account credentials with Firebase Admin privileges
 * - Create a service account at: https://console.firebase.google.com/project/_/settings/serviceaccounts/adminsdk
 * - Download the JSON file and set GOOGLE_APPLICATION_CREDENTIALS environment variable
 */

import admin from 'firebase-admin'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// Initialize Firebase Admin
const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || join(__dirname, 'service-account-key.json')

if (!fs.existsSync(serviceAccountPath)) {
    console.error('❌ Error: Service account key not found.')
    console.error('Please:')
    console.error('1. Go to: https://console.firebase.google.com/project/_/settings/serviceaccounts/adminsdk')
    console.error('2. Create a service account or download existing key')
    console.error('3. Save it as service-account-key.json in the scripts directory')
    console.error('4. Or set GOOGLE_APPLICATION_CREDENTIALS environment variable')
    process.exit(1)
}

admin.initializeApp({
    credential: admin.credential.cert(serviceAccountPath)
})

const db = admin.firestore()
const auth = admin.auth()

// Emails to delete (all except the 3 to keep)
const emailsToDelete = [
    'chipampe.karen0@gmail.com',
    'chipampekaren0@gmail.com',
    'nswanafaith@gmail.com',
    'faithnswana883@gmail.com'
]

// Emails to keep (these will NOT be deleted)
const emailsToKeep = [
    'nswana.faith@cs.unza.zm',
    'chipampe.karen@gmail.com',
    'nswanafaith883@gmail.com'
]

async function deleteUsers() {
    console.log('🔍 Starting user cleanup process...\n')

    for (const email of emailsToDelete) {
        console.log(`📧 Processing: ${email}`)
        
        try {
            // 1. Find user in staffData collection by email
            const staffQuery = await db.collection('staffData').where('email', '==', email).get()
            
            if (staffQuery.empty) {
                console.log(`   ⚠️  No Firestore document found for ${email}`)
                continue
            }

            const docs = staffQuery.docs
            console.log(`   📄 Found ${docs.length} document(s) in staffData`)

            // 2. Delete each document found
            for (const doc of docs) {
                const docId = doc.id
                const docData = doc.data()
                
                console.log(`   🗑️  Deleting document: ${docId} (role: ${docData.role || 'unknown'})`)
                
                await db.collection('staffData').doc(docId).delete()
                console.log(`   ✅ Deleted Firestore document: ${docId}`)
            }

            // 3. Find and delete from other collections that might reference this user
            const collectionsToCheck = [
                'appointments',
                'labRequests',
                'labReports',
                'prescriptions',
                'notifications',
                'studentQueue',
                'vitalSigns',
                'careNotes',
                'referrals',
                'auditLogs'
            ]

            for (const collectionName of collectionsToCheck) {
                try {
                    // Try to find documents where user is referenced
                    // This will vary by collection structure
                    const snapshot = await db.collection(collectionName)
                        .where('createdBy', '==', email)
                        .get()
                    
                    if (!snapshot.empty) {
                        console.log(`   📋 Found ${snapshot.size} reference(s) in ${collectionName}`)
                        
                        const batch = db.batch()
                        snapshot.docs.forEach(doc => {
                            batch.delete(doc.ref)
                        })
                        await batch.commit()
                        console.log(`   ✅ Deleted ${snapshot.size} document(s) from ${collectionName}`)
                    }
                } catch (error) {
                    console.log(`   ⚠️  Could not check ${collectionName}: ${error.message}`)
                }
            }

            console.log(`   ✅✅ Completed cleanup for ${email}\n`)

        } catch (error) {
            console.error(`   ❌ Error processing ${email}:`, error.message)
        }
    }

    console.log('\n✅ Firestore cleanup completed!')

    // Delete Firebase Auth accounts
    console.log('\n🔐 Deleting Firebase Auth accounts...\n')

    for (const email of emailsToDelete) {
        console.log(`📧 Processing auth account: ${email}`)

        try {
            // Find user by email
            const userRecord = await auth.getUserByEmail(email)

            if (userRecord) {
                console.log(`   🗑️  Deleting auth account: ${userRecord.uid} (${email})`)
                await auth.deleteUser(userRecord.uid)
                console.log(`   ✅ Deleted Firebase Auth account: ${email}\n`)
            } else {
                console.log(`   ⚠️  No auth account found for ${email}\n`)
            }
        } catch (error) {
            if (error.code === 'auth/user-not-found') {
                console.log(`   ⚠️  No auth account found for ${email}\n`)
            } else {
                console.error(`   ❌ Error deleting auth account for ${email}:`, error.message)
            }
        }
    }

    console.log('\n✅ Firebase Auth cleanup completed!')
    console.log('\n📊 Accounts to KEEP (not deleted):')
    for (const email of emailsToKeep) {
        console.log(`   ✅ ${email}`)
    }
    console.log('\n🎉 All cleanup completed successfully!\n')
}

// Run the cleanup
deleteUsers().then(() => {
    console.log('🎉 Script completed successfully')
    process.exit(0)
}).catch((error) => {
    console.error('❌ Fatal error:', error)
    process.exit(1)
})
