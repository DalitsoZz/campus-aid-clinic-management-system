const admin = require('firebase-admin')
const serviceAccount = require('./service-account-key.json')

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  projectId: 'lifeclinic2026-e486b'
})

const db = admin.firestore()
const auth = admin.auth()

async function checkStudentAccounts() {
  console.log('Fetching student accounts...')
  
  const snapshot = await db.collection('studentData').get()
  
  console.log(`Found ${snapshot.docs.length} student accounts`)
  
  for (const docSnap of snapshot.docs) {
    const data = docSnap.data()
    const id = docSnap.id
    
    console.log(`\nStudent ${id}:`)
    console.log(`  Name: ${data.fullName || data.name || 'N/A'}`)
    console.log(`  Email: ${data.email || 'N/A'}`)
    console.log(`  UID: ${id}`)
  }
}

checkStudentAccounts().catch(console.error)
