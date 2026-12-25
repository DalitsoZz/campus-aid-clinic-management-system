import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
    collection, doc, onSnapshot, query, updateDoc,
    where, getDocs, addDoc, writeBatch
} from 'firebase/firestore'
import { db } from '../../firebase/config'
import { useAuth } from '../../hooks/useAuth'
import HeaderBanner from '../../components/HeaderBanner'
import {
    ArrowLeft, CheckCircle2, Clock3, FileText, PackageCheck,
    Pill, Search, UserRound, Plus, RefreshCw, AlertTriangle,
    Boxes, TrendingDown, ArrowUpRight, Sparkles, X, Check
} from 'lucide-react'

// Top 20 most common clinic medications
export const TOP_20_MEDICATIONS = [
    { name: 'Paracetamol', strength: '500mg', form: 'Tablet', category: 'Analgesic & Antipyretic', stockQuantity: 500, reorderLevel: 50, unit: 'tablets' },
    { name: 'Amoxicillin', strength: '500mg', form: 'Capsule', category: 'Antibiotic (Penicillin)', stockQuantity: 350, reorderLevel: 40, unit: 'capsules' },
    { name: 'Ibuprofen', strength: '400mg', form: 'Tablet', category: 'NSAID / Anti-inflammatory', stockQuantity: 400, reorderLevel: 50, unit: 'tablets' },
    { name: 'Coartem (Artemether/Lumefantrine)', strength: '20/120mg', form: 'Tablet', category: 'Antimalarial', stockQuantity: 200, reorderLevel: 30, unit: 'tablets' },
    { name: 'Cetirizine', strength: '10mg', form: 'Tablet', category: 'Antihistamine / Allergy', stockQuantity: 300, reorderLevel: 40, unit: 'tablets' },
    { name: 'Metronidazole', strength: '400mg', form: 'Tablet', category: 'Antimicrobial / Antibacterial', stockQuantity: 250, reorderLevel: 30, unit: 'tablets' },
    { name: 'Oral Rehydration Salts (ORS)', strength: 'Standard Sachet', form: 'Sachet', category: 'Electrolyte Rehydration', stockQuantity: 450, reorderLevel: 60, unit: 'sachets' },
    { name: 'Omeprazole', strength: '20mg', form: 'Capsule', category: 'Proton Pump Inhibitor / Antacid', stockQuantity: 220, reorderLevel: 30, unit: 'capsules' },
    { name: 'Salbutamol Inhaler', strength: '100mcg/dose', form: 'Inhaler', category: 'Bronchodilator / Asthma', stockQuantity: 85, reorderLevel: 15, unit: 'canisters' },
    { name: 'Azithromycin', strength: '500mg', form: 'Tablet', category: 'Macrolide Antibiotic', stockQuantity: 180, reorderLevel: 25, unit: 'tablets' },
    { name: 'Ciprofloxacin', strength: '500mg', form: 'Tablet', category: 'Fluoroquinolone Antibiotic', stockQuantity: 210, reorderLevel: 30, unit: 'tablets' },
    { name: 'Erythromycin', strength: '250mg', form: 'Tablet', category: 'Antibiotic', stockQuantity: 160, reorderLevel: 20, unit: 'tablets' },
    { name: 'Doxycycline', strength: '100mg', form: 'Capsule', category: 'Tetracycline Antibiotic', stockQuantity: 190, reorderLevel: 25, unit: 'capsules' },
    { name: 'Promethazine', strength: '25mg', form: 'Tablet', category: 'Antihistamine / Antiemetic', stockQuantity: 150, reorderLevel: 20, unit: 'tablets' },
    { name: 'Chlorpheniramine (Piriton)', strength: '4mg', form: 'Tablet', category: 'Antihistamine', stockQuantity: 280, reorderLevel: 35, unit: 'tablets' },
    { name: 'Hydrocortisone Cream 1%', strength: '15g Tube', form: 'Topical Cream', category: 'Corticosteroid', stockQuantity: 90, reorderLevel: 15, unit: 'tubes' },
    { name: 'Metformin', strength: '500mg', form: 'Tablet', category: 'Antidiabetic', stockQuantity: 240, reorderLevel: 30, unit: 'tablets' },
    { name: 'Amlodipine', strength: '5mg', form: 'Tablet', category: 'Antihypertensive', stockQuantity: 260, reorderLevel: 30, unit: 'tablets' },
    { name: 'Multivitamin Supplement', strength: 'Standard Tablet', form: 'Tablet', category: 'Vitamins & Minerals', stockQuantity: 450, reorderLevel: 50, unit: 'tablets' },
    { name: 'Diclofenac Sodium', strength: '50mg', form: 'Tablet', category: 'NSAID Analgesic', stockQuantity: 300, reorderLevel: 40, unit: 'tablets' }
]

export default function Pharmacist() {
    const { currentUser } = useAuth()
    const [activeTab, setActiveTab] = useState('prescriptions') // 'prescriptions' | 'inventory' | 'restock'

    // Prescriptions State
    const [prescriptions, setPrescriptions] = useState([])
    const [searchTerm, setSearchTerm] = useState('')
    const [statusFilter, setStatusFilter] = useState('all')
    const [loadingPrescriptions, setLoadingPrescriptions] = useState(true)

    // Inventory State
    const [inventory, setInventory] = useState([])
    const [loadingInventory, setLoadingInventory] = useState(true)
    const [inventorySearch, setInventorySearch] = useState('')
    const [seedingStock, setSeedingStock] = useState(false)

    // Restock Modal State
    const [showRestockModal, setShowRestockModal] = useState(false)
    const [selectedMedForRestock, setSelectedMedForRestock] = useState(null)
    const [restockAmount, setRestockAmount] = useState('50')
    const [restockNotes, setRestockNotes] = useState('Routine clinic replenishment')
    const [savingRestock, setSavingRestock] = useState(false)

    // Toast/Alert Message
    const [alertMessage, setAlertMessage] = useState(null)

    // 1. Listen to prescriptions
    useEffect(() => {
        const q = query(
            collection(db, 'prescriptions'),
            where('status', '!=', 'discontinued')
        )

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const items = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
            items.sort((a, b) => new Date(b.createdAt || b.prescriptionDate || 0) - new Date(a.createdAt || a.prescriptionDate || 0))
            setPrescriptions(items)
            setLoadingPrescriptions(false)
        }, (error) => {
            console.error('Error loading prescriptions:', error)
            setLoadingPrescriptions(false)
        })

        return () => unsubscribe()
    }, [])

    // 2. Listen to medicines collection (live inventory)
    useEffect(() => {
        const qMed = query(collection(db, 'medicines'))

        const unsubscribe = onSnapshot(qMed, (snapshot) => {
            const items = snapshot.docs.map((docSnap) => ({
                id: docSnap.id,
                ...docSnap.data()
            }))

            items.sort((a, b) => (a.name || '').localeCompare(b.name || ''))
            setInventory(items)
            setLoadingInventory(false)
        }, (error) => {
            console.error('Error loading medicines inventory:', error)
            setLoadingInventory(false)
        })

        return () => unsubscribe()
    }, [])

    // Map medicines by normalized name for fast availability checks
    const inventoryMap = useMemo(() => {
        const map = new Map()
        inventory.forEach((med) => {
            const cleanName = (med.name || '').toLowerCase().trim()
            map.set(cleanName, med)

            // Also map key parts (e.g. 'paracetamol' from 'paracetamol 500mg')
            const baseWord = cleanName.split(' ')[0]
            if (baseWord && !map.has(baseWord)) {
                map.set(baseWord, med)
            }
        })
        return map
    }, [inventory])

    // Helper: Check if a medicine is available in stock
    const checkAvailability = (medName) => {
        if (!medName) return { available: false, stock: 0 }
        const clean = (typeof medName === 'string' ? medName : medName.name || '').toLowerCase().trim()

        let matched = inventoryMap.get(clean)
        if (!matched) {
            const firstWord = clean.split(' ')[0]
            matched = inventoryMap.get(firstWord)
        }

        if (matched) {
            const qty = Number(matched.stockQuantity) || 0
            return {
                available: qty > 0,
                stock: qty,
                matchedMed: matched
            }
        }

        return { available: false, stock: 0, matchedMed: null }
    }

    // Seed top 20 medicines into Firestore
    const handleSeedTop20 = async () => {
        if (inventory.length > 0) {
            if (!window.confirm(`Your inventory already contains ${inventory.length} medicines. Do you want to initialize/replenish all top 20 essential clinic medicines?`)) {
                return
            }
        }

        setSeedingStock(true)
        try {
            const batch = writeBatch(db)

            for (const item of TOP_20_MEDICATIONS) {
                // Check if already exists
                const existing = inventory.find(m => (m.name || '').toLowerCase().trim() === item.name.toLowerCase().trim())
                if (existing) {
                    const docRef = doc(db, 'medicines', existing.id)
                    batch.update(docRef, {
                        stockQuantity: Math.max(item.stockQuantity, Number(existing.stockQuantity) || 0),
                        category: item.category,
                        form: item.form,
                        strength: item.strength,
                        unit: item.unit,
                        reorderLevel: item.reorderLevel,
                        updatedAt: new Date().toISOString()
                    })
                } else {
                    const newDocRef = doc(collection(db, 'medicines'))
                    batch.set(newDocRef, {
                        ...item,
                        isActive: true,
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString()
                    })
                }
            }

            await batch.commit()
            setAlertMessage({
                type: 'success',
                text: '✅ All 20 essential clinic medications have been populated and stocked!'
            })
        } catch (error) {
            console.error('Error seeding medicines:', error)
            window.alert('Failed to initialize medications: ' + error.message)
        } finally {
            setSeedingStock(false)
        }
    }

    // Mark collected and automatically deduct stock
    const markCollected = async (prescription) => {
        try {
            const prescriptionId = prescription.id
            const medsList = Array.isArray(prescription.medicines)
                ? prescription.medicines
                : (prescription.medicineName ? [{ name: prescription.medicineName }] : [])

            const deductions = []

            // Loop through each prescribed medication and deduct from stock
            for (const med of medsList) {
                const medName = typeof med === 'string' ? med : (med.name || med.medicineName || '')
                const availability = checkAvailability(medName)

                if (availability.matchedMed) {
                    const currentStock = Number(availability.matchedMed.stockQuantity) || 0
                    // Standard deduction quantity (e.g. 10 tablets or prescribed quantity)
                    const qtyToDeduct = med.quantity ? Number(med.quantity) : 10
                    const newStock = Math.max(0, currentStock - qtyToDeduct)

                    const medDocRef = doc(db, 'medicines', availability.matchedMed.id)
                    await updateDoc(medDocRef, {
                        stockQuantity: newStock,
                        lastDispensedAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString()
                    })

                    deductions.push(`${availability.matchedMed.name}: ${currentStock} ➔ ${newStock}`)
                }
            }

            // Update prescription status to collected
            await updateDoc(doc(db, 'prescriptions', prescriptionId), {
                status: 'collected',
                collectedAt: new Date().toISOString(),
                collectedBy: currentUser?.uid || '',
                collectedByName: currentUser?.displayName || currentUser?.email || 'Pharmacist',
                updatedAt: new Date().toISOString()
            })

            setAlertMessage({
                type: 'success',
                text: `✅ Prescription for ${prescription.patientName} marked as Collected! Stock inventory reduced (${deductions.length} item${deductions.length > 1 ? 's' : ''} updated).`
            })
        } catch (error) {
            console.error('Error marking prescription as collected:', error)
            window.alert('Failed to update prescription status: ' + error.message)
        }
    }

    // Open Restock Modal
    const handleOpenRestock = (med) => {
        setSelectedMedForRestock(med)
        setRestockAmount('100')
        setRestockNotes('Batch restocking')
        setShowRestockModal(true)
    }

    // Submit Restock
    const handleSaveRestock = async (e) => {
        e.preventDefault()
        if (!selectedMedForRestock) return

        const addQty = parseInt(restockAmount, 10)
        if (isNaN(addQty) || addQty <= 0) {
            window.alert('Please enter a valid positive restocking quantity.')
            return
        }

        setSavingRestock(true)
        try {
            const currentStock = Number(selectedMedForRestock.stockQuantity) || 0
            const newStock = currentStock + addQty

            await updateDoc(doc(db, 'medicines', selectedMedForRestock.id), {
                stockQuantity: newStock,
                lastRestockedAt: new Date().toISOString(),
                lastRestockAmount: addQty,
                lastRestockNotes: restockNotes.trim(),
                updatedAt: new Date().toISOString()
            })

            setAlertMessage({
                type: 'success',
                text: `📦 Restocked ${selectedMedForRestock.name}: +${addQty} units. New Total: ${newStock} ${selectedMedForRestock.unit || 'units'}.`
            })
            setShowRestockModal(false)
        } catch (err) {
            console.error('Restock error:', err)
            window.alert('Failed to update stock: ' + err.message)
        } finally {
            setSavingRestock(false)
        }
    }

    // Filtered Prescriptions
    const filteredPrescriptions = useMemo(() => {
        const term = searchTerm.trim().toLowerCase()
        return prescriptions.filter((p) => {
            if (statusFilter !== 'all' && (p.status || 'pending') !== statusFilter) {
                return false
            }
            if (!term) return true
            const name = (p.patientName || '').toLowerCase()
            const doctor = (p.doctorName || '').toLowerCase()
            const diagnosis = (p.diagnosis || '').toLowerCase()
            return name.includes(term) || doctor.includes(term) || diagnosis.includes(term)
        })
    }, [prescriptions, searchTerm, statusFilter])

    // Filtered Inventory
    const filteredInventory = useMemo(() => {
        const term = inventorySearch.trim().toLowerCase()
        if (!term) return inventory
        return inventory.filter((med) => {
            return (med.name || '').toLowerCase().includes(term) ||
                (med.category || '').toLowerCase().includes(term) ||
                (med.strength || '').toLowerCase().includes(term) ||
                (med.form || '').toLowerCase().includes(term)
        })
    }, [inventory, inventorySearch])

    // Stock stats
    const totalItemsCount = inventory.length
    const lowStockCount = inventory.filter(m => (Number(m.stockQuantity) || 0) <= (Number(m.reorderLevel) || 30) && (Number(m.stockQuantity) || 0) > 0).length
    const outOfStockCount = inventory.filter(m => (Number(m.stockQuantity) || 0) === 0).length

    return (
        <div className="text-slate-900 pb-16">
            {/* Cinematic Header Banner */}
            <HeaderBanner
                title="Pharmacy & Stock Dispensary"
                subtitle="Manage prescriptions, monitor real-time stock inventory, and execute restocking"
                icon={Pill}
                image="/images/6386618b0c9a1d5dbb4e033c_Pix1.jpeg"
                badge="Campus Aid RX"
            >
                <div className="flex items-center gap-2 flex-wrap justify-end">
                    <Link
                        to="/dashboard"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 active:scale-95 backdrop-blur-sm transition"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        <span>Dashboard</span>
                    </Link>
                    {inventory.length < 20 && (
                        <button
                            type="button"
                            onClick={handleSeedTop20}
                            disabled={seedingStock}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3 py-2 text-xs font-bold text-white shadow-md hover:bg-cyan-700 transition active:scale-95 disabled:opacity-50"
                        >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>{seedingStock ? 'Initializing...' : 'Populate Top 20 Medicines'}</span>
                        </button>
                    )}
                </div>
            </HeaderBanner>


            <main className="mx-auto w-full max-w-7xl flex-1 px-3.5 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6">
                {/* Alert feedback */}
                {alertMessage && (
                    <div className={`flex items-center justify-between rounded-2xl border p-3.5 sm:p-4 text-xs sm:text-sm font-semibold shadow-xs ${
                        alertMessage.type === 'success'
                            ? 'border-cyan-200 bg-cyan-50 text-cyan-900'
                            : 'border-amber-200 bg-amber-50 text-amber-900'
                    }`}>
                        <span>{alertMessage.text}</span>
                        <button onClick={() => setAlertMessage(null)} className="text-xs font-bold underline ml-3">
                            Dismiss
                        </button>
                    </div>
                )}

                {/* Main Navigation Segmented Tabs - Executive Clinic Pills */}
                <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-200/70 rounded-2xl border border-slate-200">
                    <button
                        type="button"
                        onClick={() => setActiveTab('prescriptions')}
                        className={`flex items-center justify-center gap-2 py-2.5 sm:py-3 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                            activeTab === 'prescriptions'
                                ? 'bg-white text-cyan-800 shadow-sm border border-slate-200/80 font-bold'
                                : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <Pill className="h-4 w-4 text-cyan-700 shrink-0" />
                        <span className="truncate">Fulfillment ({prescriptions.filter(p => p.status !== 'collected').length})</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setActiveTab('inventory')}
                        className={`flex items-center justify-center gap-2 py-2.5 sm:py-3 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                            activeTab === 'inventory'
                                ? 'bg-white text-cyan-800 shadow-sm border border-slate-200/80 font-bold'
                                : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <Boxes className="h-4 w-4 text-cyan-700 shrink-0" />
                        <span className="truncate">Inventory ({inventory.length})</span>
                    </button>
                </div>

                {/* TAB 1: PRESCRIPTIONS DISPENSING QUEUE */}
                {activeTab === 'prescriptions' && (
                    <div className="space-y-4">
                        {/* Search and Filters */}
                        <div className="flex flex-col sm:flex-row gap-2.5">
                            <div className="relative flex-1">
                                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    placeholder="Search student, doctor, or diagnosis…"
                                    className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/15 transition shadow-2xs"
                                />
                            </div>

                            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                                {[
                                    { id: 'all', label: 'All' },
                                    { id: 'pending', label: 'Pending' },
                                    { id: 'active', label: 'Active' },
                                    { id: 'collected', label: 'Collected' }
                                ].map((opt) => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setStatusFilter(opt.id)}
                                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold capitalize transition whitespace-nowrap min-h-[40px] ${
                                            statusFilter === opt.id
                                                ? 'bg-cyan-800 text-white font-bold shadow-2xs'
                                                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {loadingPrescriptions ? (
                            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-500">
                                Loading prescriptions…
                            </div>
                        ) : filteredPrescriptions.length === 0 ? (
                            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
                                <Pill className="mx-auto h-10 w-10 text-slate-300 mb-2" />
                                <h3 className="font-bold text-slate-800 text-base">No prescriptions found</h3>
                                <p className="text-xs text-slate-400 mt-1">Prescriptions ordered by doctors and triage nurses appear here for dispensing.</p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {filteredPrescriptions.map((p) => {
                                    const isCollected = p.status === 'collected'

                                    return (
                                        <article
                                            key={p.id}
                                            className={`rounded-2xl border p-4 sm:p-5 transition shadow-2xs ${
                                                isCollected
                                                    ? 'border-slate-200 bg-slate-50/60 opacity-85'
                                                    : 'border-slate-200 bg-white hover:border-cyan-300'
                                            }`}
                                        >
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                                                <div>
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <h2 className="text-base sm:text-lg font-bold text-slate-900">{p.patientName || 'Student'}</h2>
                                                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                                                            isCollected
                                                                ? 'bg-cyan-50 text-cyan-800 border border-cyan-200'
                                                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                                                        }`}>
                                                            {isCollected ? 'Collected' : 'Ready for Dispensing'}
                                                        </span>
                                                    </div>
                                                    <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-1">
                                                        <span>Doctor: <strong className="text-slate-700 font-semibold">{p.doctorName || p.prescribedByName || 'Clinician'}</strong></span>
                                                        <span>Diagnosis: <strong className="text-slate-700 font-semibold">{p.diagnosis || 'Clinical Rx'}</strong></span>
                                                        <span>Date: {p.prescriptionDate || (p.createdAt ? p.createdAt.split('T')[0] : 'Today')}</span>
                                                    </div>
                                                </div>

                                                {/* Action Button */}
                                                {!isCollected ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => markCollected(p)}
                                                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-800 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-2xs hover:bg-cyan-900 active:bg-cyan-950 transition touch-manipulation min-h-[42px]"
                                                    >
                                                        <PackageCheck className="h-4 w-4" />
                                                        <span>Mark Collected & Deduct Stock</span>
                                                    </button>
                                                ) : (
                                                    <div className="text-xs font-semibold text-cyan-800 bg-cyan-50 px-3 py-2 rounded-xl border border-cyan-200 flex items-center gap-1.5 self-start sm:self-auto">
                                                        <CheckCircle2 className="h-4 w-4 text-cyan-600 shrink-0" />
                                                        <span>Dispensed on {new Date(p.collectedAt || p.updatedAt).toLocaleDateString()}</span>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Prescribed Medications with Live Stock Availability */}
                                            <div className="mt-3.5">
                                                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                                                    Prescribed Items &amp; Stock Availability
                                                </div>

                                                <div className="space-y-2">
                                                    {(Array.isArray(p.medicines) ? p.medicines : (p.medicineName ? [{ name: p.medicineName }] : [])).map((med, idx) => {
                                                        const medName = typeof med === 'string' ? med : (med.name || med.medicineName || 'Medicine')
                                                        const availability = checkAvailability(medName)

                                                        return (
                                                            <div
                                                                key={idx}
                                                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl bg-slate-50/80 p-3 border border-slate-200/80"
                                                            >
                                                                <div className="flex items-center gap-2.5 min-w-0">
                                                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-100 text-cyan-800">
                                                                        <Pill className="h-4 w-4" />
                                                                    </div>
                                                                    <div className="min-w-0">
                                                                        <div className="font-bold text-sm text-slate-900 truncate">{medName}</div>
                                                                        <div className="text-xs text-slate-500">
                                                                            {med.dosage && <span>{med.dosage}</span>}
                                                                            {med.frequency && <span> · {med.frequency}</span>}
                                                                            {med.duration && <span> ({med.duration})</span>}
                                                                        </div>
                                                                    </div>
                                                                </div>

                                                                {/* Availability Badge */}
                                                                <div className="flex items-center self-start sm:self-center shrink-0">
                                                                    {availability.available ? (
                                                                        <span className="inline-flex items-center gap-1 rounded-full bg-cyan-50 border border-cyan-200 px-2.5 py-1 text-[11px] font-bold text-cyan-800">
                                                                            <Check className="h-3 w-3 text-cyan-600" />
                                                                            <span>{availability.stock} {availability.matchedMed?.unit || 'units'} in stock</span>
                                                                        </span>
                                                                    ) : (
                                                                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-1 text-[11px] font-bold text-rose-800">
                                                                            <AlertTriangle className="h-3 w-3 text-rose-600" />
                                                                            <span>Out of Stock</span>
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )
                                                    })}
                                                </div>

                                                {p.instructions && (
                                                    <div className="mt-2.5 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-200/60">
                                                        <strong className="text-slate-800 font-semibold">Instructions:</strong> {p.instructions}
                                                    </div>
                                                )}
                                            </div>
                                        </article>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 2: FULL TABLE SECTION INVENTORY & RESTOCKING */}
                {activeTab === 'inventory' && (
                    <div className="space-y-4">
                        {/* Stats Bar */}
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 text-center shadow-2xs">
                                <div className="text-xl sm:text-2xl font-black text-slate-900">{totalItemsCount}</div>
                                <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mt-0.5">Total Formulary</div>
                            </div>
                            <div className="rounded-2xl border border-cyan-200 bg-cyan-50/60 p-3.5 sm:p-4 text-center shadow-2xs">
                                <div className="text-xl sm:text-2xl font-black text-cyan-800">
                                    {inventory.filter(m => (Number(m.stockQuantity) || 0) > (Number(m.reorderLevel) || 30)).length}
                                </div>
                                <div className="text-[11px] sm:text-xs font-semibold text-cyan-800 mt-0.5">Fully Stocked</div>
                            </div>
                            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 sm:p-4 text-center shadow-2xs">
                                <div className="text-xl sm:text-2xl font-black text-amber-800">{lowStockCount}</div>
                                <div className="text-[11px] sm:text-xs font-semibold text-amber-800 mt-0.5">Low Stock Alert</div>
                            </div>
                            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3.5 sm:p-4 text-center shadow-2xs">
                                <div className="text-xl sm:text-2xl font-black text-rose-800">{outOfStockCount}</div>
                                <div className="text-[11px] sm:text-xs font-semibold text-rose-800 mt-0.5">Out of Stock</div>
                            </div>
                        </div>

                        {/* Search & Actions Bar */}
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                            <div className="relative flex-1 sm:max-w-md">
                                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Search medicine, category, form…"
                                    value={inventorySearch}
                                    onChange={(e) => setInventorySearch(e.target.value)}
                                    className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/15 transition shadow-2xs"
                                />
                            </div>

                            <button
                                type="button"
                                onClick={handleSeedTop20}
                                disabled={seedingStock}
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-800 px-4 py-2.5 text-xs font-semibold text-white shadow-2xs hover:bg-cyan-900 active:bg-cyan-950 transition active:scale-98 disabled:opacity-50 min-h-[42px]"
                            >
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>Seed / Replenish Top 20</span>
                            </button>
                        </div>

                        {/* Loading or Empty State */}
                        {loadingInventory ? (
                            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-500">
                                Loading medication inventory…
                            </div>
                        ) : filteredInventory.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                                <Boxes className="mx-auto h-8 w-8 text-slate-300 mb-2" />
                                <p className="font-bold text-slate-700">No medications found in inventory</p>
                                <button
                                    onClick={handleSeedTop20}
                                    className="mt-3 inline-flex items-center gap-1 rounded-xl bg-cyan-800 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-900"
                                >
                                    Click here to seed Top 20 Medications
                                </button>
                            </div>
                        ) : (
                            <>
                                {/* Mobile-Optimized Medication Cards (< md) */}
                                <div className="grid grid-cols-1 gap-2.5 md:hidden">
                                    {filteredInventory.map((med) => {
                                        const stock = Number(med.stockQuantity) || 0
                                        const reorder = Number(med.reorderLevel) || 30
                                        const isOutOfStock = stock <= 0
                                        const isLowStock = stock > 0 && stock <= reorder

                                        return (
                                            <div
                                                key={med.id}
                                                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs hover:border-slate-300 transition"
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <h3 className="font-bold text-sm text-slate-900">{med.name}</h3>
                                                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                                                {med.form || 'Tablet'}
                                                            </span>
                                                        </div>
                                                        <div className="text-xs text-slate-500 mt-0.5">
                                                            {med.strength || 'Standard Dosage'} · <span className="text-slate-600">{med.category || 'General'}</span>
                                                        </div>
                                                    </div>

                                                    {/* Status Badge */}
                                                    {isOutOfStock ? (
                                                        <span className="inline-flex rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-800 shrink-0">
                                                            Out of Stock
                                                        </span>
                                                    ) : isLowStock ? (
                                                        <span className="inline-flex rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800 shrink-0">
                                                            Low Stock
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex rounded-full bg-cyan-50 border border-cyan-200 px-2 py-0.5 text-[10px] font-bold text-cyan-800 shrink-0">
                                                            Available
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                                                    <div>
                                                        <span className="text-[11px] text-slate-500">In stock: </span>
                                                        <strong className="text-sm font-black text-slate-900">{stock}</strong>
                                                        <span className="text-[11px] text-slate-400 ml-1">{med.unit || 'units'}</span>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenRestock(med)}
                                                        className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-50 border border-cyan-200/90 px-3 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 transition active:scale-95 touch-manipulation"
                                                    >
                                                        <Plus className="h-3.5 w-3.5 text-cyan-700" />
                                                        <span>Restock</span>
                                                    </button>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>

                                {/* Desktop Table View (>= md) */}
                                <div className="hidden md:block overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
                                    <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
                                        <thead className="bg-slate-50 text-slate-700 font-bold uppercase text-[11px] tracking-wider">
                                            <tr>
                                                <th className="px-5 py-3.5">Medication &amp; Strength</th>
                                                <th className="px-4 py-3.5">Category</th>
                                                <th className="px-4 py-3.5">Form</th>
                                                <th className="px-4 py-3.5 text-center">Current Stock</th>
                                                <th className="px-4 py-3.5 text-center">Status</th>
                                                <th className="px-5 py-3.5 text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 bg-white">
                                            {filteredInventory.map((med) => {
                                                const stock = Number(med.stockQuantity) || 0
                                                const reorder = Number(med.reorderLevel) || 30
                                                const isOutOfStock = stock <= 0
                                                const isLowStock = stock > 0 && stock <= reorder

                                                return (
                                                    <tr key={med.id} className="hover:bg-slate-50/70 transition">
                                                        <td className="px-5 py-3.5">
                                                            <div className="font-bold text-slate-900 text-sm">{med.name}</div>
                                                            <div className="text-xs text-slate-500">{med.strength || 'Standard Dosage'}</div>
                                                        </td>
                                                        <td className="px-4 py-3.5 text-slate-600 font-medium">{med.category || 'General Medicine'}</td>
                                                        <td className="px-4 py-3.5">
                                                            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                                                                {med.form || 'Tablet'}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3.5 text-center">
                                                            <div className="font-bold text-sm text-slate-900">{stock}</div>
                                                            <div className="text-[11px] text-slate-400">{med.unit || 'units'}</div>
                                                        </td>
                                                        <td className="px-4 py-3.5 text-center">
                                                            {isOutOfStock ? (
                                                                <span className="inline-flex rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-800">
                                                                    Out of Stock
                                                                </span>
                                                            ) : isLowStock ? (
                                                                <span className="inline-flex rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                                                                    Low Stock
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex rounded-full bg-cyan-50 border border-cyan-200 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-800">
                                                                    Available
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-5 py-3.5 text-right">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenRestock(med)}
                                                                className="inline-flex items-center gap-1 rounded-xl bg-cyan-50 border border-cyan-200 px-3 py-1.5 text-xs font-semibold text-cyan-800 hover:bg-cyan-100 transition active:scale-95"
                                                            >
                                                                <Plus className="h-3.5 w-3.5" />
                                                                <span>Restock</span>
                                                            </button>
                                                        </td>
                                                    </tr>
                                                )
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </>
                        )}
                    </div>
                )}
            </main>

            {/* RESTOCK MODAL */}
            {showRestockModal && selectedMedForRestock && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-fadeIn">
                    <div className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                            <div>
                                <h3 className="font-bold text-base text-slate-900">Restock Medication</h3>
                                <p className="text-xs text-slate-500">{selectedMedForRestock.name} ({selectedMedForRestock.strength})</p>
                            </div>
                            <button
                                onClick={() => setShowRestockModal(false)}
                                className="rounded-xl p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveRestock} className="space-y-4">
                            <div className="rounded-2xl bg-cyan-50 border border-cyan-100 p-3 text-xs text-cyan-900 flex justify-between items-center">
                                <span>Current Available Stock:</span>
                                <strong className="text-sm font-black">{selectedMedForRestock.stockQuantity || 0} {selectedMedForRestock.unit || 'units'}</strong>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Units to Add to Stock *
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    required
                                    value={restockAmount}
                                    onChange={(e) => setRestockAmount(e.target.value)}
                                    placeholder="e.g. 50, 100, 200"
                                    className="h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-bold text-slate-900 focus:border-cyan-500 focus:outline-none"
                                />
                            </div>

                            <div className="flex gap-2">
                                {[50, 100, 250, 500].map(val => (
                                    <button
                                        key={val}
                                        type="button"
                                        onClick={() => setRestockAmount(val.toString())}
                                        className="flex-1 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 hover:bg-cyan-50 hover:border-cyan-300 transition"
                                    >
                                        +{val}
                                    </button>
                                ))}
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                    Batch / Inward Reference Notes
                                </label>
                                <input
                                    type="text"
                                    value={restockNotes}
                                    onChange={(e) => setRestockNotes(e.target.value)}
                                    placeholder="e.g. Batch #BN2026-08 / Central Medical Stores"
                                    className="h-11 w-full rounded-xl border border-slate-300 px-3 text-xs text-slate-800 focus:border-cyan-500 focus:outline-none"
                                />
                            </div>

                            <div className="flex gap-2 pt-2 border-t border-slate-100">
                                <button
                                    type="submit"
                                    disabled={savingRestock}
                                    className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-cyan-600 py-3 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-cyan-700 transition active:scale-95 disabled:opacity-50"
                                >
                                    <Plus className="h-4 w-4" />
                                    <span>{savingRestock ? 'Updating Stock...' : 'Confirm Restock'}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowRestockModal(false)}
                                    className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}
