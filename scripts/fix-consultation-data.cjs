const admin = require('firebase-admin')
const serviceAccount = require('./service-account-key.json')

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: 'lifeclinic2026-e486b'
})

const db = admin.firestore()

async function fixConsultationData() {
  console.log('Fetching all appointments...')
  
  const snapshot = await db.collection('appointments').get()
  
  console.log(`Found ${snapshot.docs.length} appointments`)
  
  let fixedCount = 0
  let skippedCount = 0
  
  for (const docSnap of snapshot.docs) {
    const data = docSnap.data()
    const id = docSnap.id
    
    console.log(`\nAppointment ${id}:`)
    console.log(`  patientName: ${data.patientName}`)
    console.log(`  patientEmail: ${data.patientEmail}`)
    console.log(`  createdBy: ${data.createdBy}`)
    console.log(`  source: ${data.source}`)
    
    // Skip if it's not from student portal
    if (data.source !== 'student-portal') {
      console.log('  -> Skipping (not from student portal)')
      skippedCount++
      continue
    }
    
    // Check if patientEmail and createdBy are mismatched or missing
    if (!data.patientEmail || !data.createdBy) {
      console.log('  -> Missing patientEmail or createdBy')
      skippedCount++
      continue
    }
    
    // If patientEmail doesn't match a pattern we expect, skip
    // We need to know which student owns which consultation
    console.log('  -> Needs manual review - cannot auto-fix')
    skippedCount++
  }
  
  console.log(`\n\nSummary:`)
  console.log(`  Total: ${snapshot.docs.length}`)
  console.log(`  Skipped: ${skippedCount}`)
  console.log(`  Fixed: ${fixedCount}`)
}

fixConsultationData().catch(console.error)
