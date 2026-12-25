# User Account Cleanup Instructions

## Target Accounts to Delete
- nswana.faith@cs.unza.zm
- chipampe.ken@gmail.com
- nswanafaith883

## Step 1: Set Up Firebase Admin SDK

1. Go to Firebase Console: https://console.firebase.google.com/project/_/settings/serviceaccounts/adminsdk
2. Click "Generate New Private Key"
3. Select the service account
4. Download the JSON file
5. Save it as `service-account-key.json` in the `scripts/` directory
6. **IMPORTANT**: Never commit this file to git (it's already in .gitignore)

Alternative: Set environment variable:
```bash
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/your/service-account-key.json
```

## Step 2: Run the Cleanup Script

```bash
npm run delete-users
```

This will:
- ✅ Delete Firestore documents from `staffData` collection
- ✅ Delete references from: appointments, labRequests, prescriptions, notifications, studentQueue, vitalSigns, careNotes, referrals, auditLogs
- ✅ Show detailed output of what was deleted

## Step 3: Delete Firebase Auth Accounts (Manual)

After the script completes, you must manually delete the Firebase Auth accounts:

1. Go to: https://console.firebase.google.com/project/_/authentication/users
2. Search for each email:
   - nswana.faith@cs.unza.zm
   - chipampe.ken@gmail.com
   - nswanafaith883
3. Click on the user
4. Click "Delete account"
5. Confirm deletion

## Step 4: Clear Local Data (Optional)

To clear local browser data for these accounts:
1. Open browser DevTools (F12)
2. Go to Application → Local Storage
3. Clear any data related to these accounts
4. Go to Application → Session Storage (if any)
5. Clear session data

## Step 5: Vercel

Vercel doesn't store user account data - it only hosts the application. No action needed for Vercel.

## Verification

After completing all steps:
1. Try to log in with the deleted accounts - should fail
2. Check Firestore to ensure documents are gone
3. Check Firebase Console to confirm auth accounts are deleted
