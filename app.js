// Firestore collection name
const COLLECTION = 'endorsements';

import { db } from './firebase-config.js';

// UI elements
const recordForm = document.getElementById('recordForm');
const submitBtn = document.getElementById('submitBtn');
const submitLabel = document.getElementById('submitLabel');
const resetBtn = document.getElementById('resetBtn');
const searchInput = document.getElementById('searchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');
const tableBody = document.getElementById('tableBody');
const recordCount = document.getElementById('recordCount');
const deleteModal = document.getElementById('deleteModal');
const cancelDeleteBtn = document.getElementById('cancelDeleteBtn');
const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');
const formHeader = document.getElementById('formHeader');
const tabInput = document.getElementById('tabInput');
const tabSearch = document.getElementById('tabSearch');
const inputView = document.getElementById('inputView');
const searchView = document.getElementById('searchView');

// Form fields
const controlNoInput = document.getElementById('controlNo');
const endorsementDateInput = document.getElementById('endorsementDate');
const applicationSystemInput = document.getElementById('applicationSystem');
const departmentInput = document.getElementById('department');
const divisionInput = document.getElementById('division');
const developersInput = document.getElementById('developers');
const ticketNoInput = document.getElementById('ticketNo');
const irfTicketNoInput = document.getElementById('irfTicketNo');
const irfDateInput = document.getElementById('irfDate');
const testersInput = document.getElementById('testers');
const signOffDateInput = document.getElementById('signOffDate');
const deploymentDateInput = document.getElementById('deploymentDate');
const statusInput = document.getElementById('status') || { value: '' };

// Error texts
const endorsementDateError = document.getElementById('endorsementDateError');
const applicationSystemError = document.getElementById('applicationSystemError');
const departmentError = document.getElementById('departmentError');
const signOffDateError = document.getElementById('signOffDateError');

let records = [];
let filteredRecords = [];
let currentEditingId = null;
let recordToDelete = null;
let sortColumn = 'controlNo';
let sortDirection = 'asc';

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i><span>${message}</span>`;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.remove();
    }, 3200);
}

function getToday() {
    return new Date().toISOString().split('T')[0];
}

function setMaxEndorsementDate() {
    endorsementDateInput.max = getToday();
}

function clearValidation() {
    [endorsementDateError, applicationSystemError, departmentError, signOffDateError].forEach(el => el.classList.remove('show'));
}

function validateForm() {
    clearValidation();
    let valid = true;

    const applicationSystem = applicationSystemInput.value.trim();
    const department = departmentInput.value.trim();
    const division = divisionInput.value;
    const endorsementDate = endorsementDateInput.value;
    const signOffDate = signOffDateInput.value;
    const deploymentDate = deploymentDateInput.value;

    console.log('🔍 Validating form...');
    console.log('📋 Department:', department);
    console.log('🏢 Division:', division);

    if (!applicationSystem) {
        applicationSystemError.classList.add('show');
        valid = false;
    }
    if (!department) {
        departmentError.classList.add('show');
        valid = false;
    }

    // Special validation for SYSTEMS DEVELOPMENT DEPARTMENT I - requires division
    if (department === 'SYSTEMS DEVELOPMENT DEPARTMENT I' && (!division || division === '')) {
        console.error('❌ Division required for SYSTEMS DEVELOPMENT DEPARTMENT I');
        departmentError.textContent = 'Division is required for SYSTEMS DEVELOPMENT DEPARTMENT I.';
        departmentError.classList.add('show');
        valid = false;
    }

    if (!endorsementDate) {
        endorsementDateError.textContent = 'Endorsement Date is required.';
        endorsementDateError.classList.add('show');
        valid = false;
    }
    if (endorsementDate && endorsementDate > getToday()) {
        endorsementDateError.textContent = 'Endorsement Date cannot be in the future.';
        endorsementDateError.classList.add('show');
        valid = false;
    }
    if (signOffDate && deploymentDate && signOffDate > deploymentDate) {
        signOffDateError.classList.add('show');
        valid = false;
    }

    console.log('✅ Form validation result:', valid);
    return valid;
}

function calculateStatus(signOffDate, deploymentDate) {
    if (deploymentDate) return 'Deployed';
    if (signOffDate) return 'Signed Off';
    return 'Pending';
}

async function generateControlNo() {
    console.log('🔄 Starting control number generation...');

    const department = departmentInput.value.trim();
    const division = divisionInput.value; // Select elements don't need trim()

    console.log('📋 Department:', department);
    console.log('🏢 Division:', division);

    let prefix = '';
    const year = new Date().getFullYear();

    // Determine prefix based on department and division
    if (department === 'SYSTEMS DEVELOPMENT DEPARTMENT I') {
        console.log('🔍 Validating division for SYSTEMS DEVELOPMENT DEPARTMENT I...');
        if (!division || division === '') {
            console.error('❌ Division not selected for SYSTEMS DEVELOPMENT DEPARTMENT I');
            showToast('Please select a division for SYSTEMS DEVELOPMENT DEPARTMENT I.', 'error');
            return null;
        }
        if (division === 'DIVISION I') {
            prefix = 'F';
            console.log('✅ Using prefix F for DIVISION I');
        } else if (division === 'DIVISION II' || division === 'DIVISION III') {
            prefix = 'H';
            console.log('✅ Using prefix H for DIVISION II/III');
        } else {
            console.error('❌ Invalid division selected:', division);
            showToast('Please select a valid division for SYSTEMS DEVELOPMENT DEPARTMENT I.', 'error');
            return null;
        }
    } else if (department === 'SYSTEMS DEVELOPMENT DEPARTMENT II') {
        prefix = 'DCD-QA';
        console.log('✅ Using prefix DCD-QA for SYSTEMS DEVELOPMENT DEPARTMENT II');
    } else if (department === 'SYSTEMS DEVELOPMENT DEPARTMENT III') {
        prefix = 'SDD-QA';
        console.log('✅ Using prefix SDD-QA for SYSTEMS DEVELOPMENT DEPARTMENT III');
    } else {
        console.error('❌ Invalid department selected:', department);
        showToast('Please select a valid department.', 'error');
        return null;
    }

    const controlNoPattern = `${prefix}-${year}-`;
    console.log('🎯 Control number pattern:', controlNoPattern);

    try {
        console.log('🔍 Querying Firestore for existing control numbers...');
        // Get all records and find max sequence for this prefix and year
        const { collection, getDocs } = await import('firebase/firestore');
        const snapshot = await getDocs(collection(db, COLLECTION));
        let maxSequence = 0;

        console.log('📊 Found', snapshot.size, 'existing records');

        snapshot.forEach(doc => {
            const data = doc.data();
            if (data.controlNo && data.controlNo.startsWith(controlNoPattern)) {
                // Extract sequence number from controlNo
                const match = data.controlNo.match(new RegExp(`${controlNoPattern}(\\d+)$`));
                if (match) {
                    const seq = parseInt(match[1]);
                    if (seq > maxSequence) maxSequence = seq;
                }
            }
        });

        const nextSequence = maxSequence + 1;
        const finalControlNo = `${controlNoPattern}${String(nextSequence).padStart(3, '0')}`;

        console.log('✅ Generated control number:', finalControlNo);
        return finalControlNo;

    } catch (error) {
        console.error('❌ Error generating control number:', error);
        showToast(`Failed to generate control number: ${error.message}`, 'error');
        return null;
    }
}

function resetForm() {
    recordForm.reset();
    controlNoInput.value = '';
    currentEditingId = null;
    formHeader.textContent = 'Add New Record';
    submitLabel.textContent = 'Add Record';
    setMaxEndorsementDate();
    clearValidation();
}

function buildRecord(data, id) {
    return {
        id,
        controlNo: data.controlNo,
        endorsementDate: data.endorsementDate || '',
        applicationSystem: data.applicationSystem || '',
        department: data.department || '',
        division: data.division || '',
        developers: data.developers || '',
        ticketNo: data.ticketNo || '',
        irfTicketNo: data.irfTicketNo || '',
        irfDate: data.irfDate || '',
        testers: data.testers || '',
        signOffDate: data.signOffDate || '',
        deploymentDate: data.deploymentDate || '',
        status: data.status || 'Pending',
        monthYear: data.monthYear || ''
    };
}

function openDeleteModal(id) {
    recordToDelete = id;
    deleteModal.classList.add('show');
}

// Make openDeleteModal globally accessible for HTML onclick handlers
window.openDeleteModal = openDeleteModal;

function closeDeleteModal() {
    recordToDelete = null;
    deleteModal.classList.remove('show');
}

async function deleteRecord() {
    if (!recordToDelete) return;
    try {
        const { doc, deleteDoc } = await import('firebase/firestore');
        await deleteDoc(doc(db, COLLECTION, recordToDelete));
        showToast('Record deleted successfully.', 'success');
        closeDeleteModal();
    } catch (error) {
        console.error(error);
        showToast('Failed to delete record.', 'error');
    }
}

function showView(view) {
    if (view === 'search') {
        inputView.style.display = 'none';
        searchView.style.display = 'block';
        tabInput.classList.remove('active');
        tabSearch.classList.add('active');
    } else {
        inputView.style.display = 'block';
        searchView.style.display = 'none';
        tabInput.classList.add('active');
        tabSearch.classList.remove('active');
    }
}

// Make showView globally accessible for HTML onclick handlers
window.showView = showView;

function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value + 'T00:00:00');
    return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' });
}

function getStatusClass(status) {
    if (status === 'Deployed') return 'status-deployed';
    if (status === 'Signed Off') return 'status-signed';
    return 'status-pending';
}

function applySearch() {
    const term = searchInput.value.trim().toLowerCase();
    if (!term) {
        filteredRecords = [...records];
        return;
    }
    filteredRecords = records.filter(record => {
        return [
            record.controlNo,
            record.department,
            record.applicationSystem,
            record.division,
            record.developers,
            record.ticketNo,
            record.irfTicketNo,
            record.irfDate,
            record.testers,
            record.endorsementDate,
            record.signOffDate,
            record.deploymentDate,
            record.status
        ].some(value => String(value || '').toLowerCase().includes(term));
    });
}

function sortRecords() {
    filteredRecords.sort((a, b) => {
        let aVal = a[sortColumn] || '';
        let bVal = b[sortColumn] || '';
        const dateFields = ['endorsementDate', 'signOffDate', 'deploymentDate'];

        if (dateFields.includes(sortColumn)) {
            aVal = aVal ? new Date(aVal) : new Date(0);
            bVal = bVal ? new Date(bVal) : new Date(0);
        } else {
            aVal = String(aVal).toLowerCase();
            bVal = String(bVal).toLowerCase();
        }

        if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
        return 0;
    });
}

function updateSortHeaders() {
    document.querySelectorAll('th.sortable').forEach(th => {
        th.classList.remove('sorted-asc', 'sorted-desc');
        if (th.dataset.column === sortColumn) {
            th.classList.add(sortDirection === 'asc' ? 'sorted-asc' : 'sorted-desc');
        }
    });
}

function renderTable() {
    applySearch();
    sortRecords();
    updateSortHeaders();

    if (filteredRecords.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="12" class="empty-state"><i class="fas fa-inbox"></i><p>No records found.</p></td></tr>`;
        recordCount.textContent = '0';
        return;
    }

    tableBody.innerHTML = filteredRecords.map(record => `
        <tr>
            <td><strong>${record.controlNo}</strong></td>
            <td>${record.department}</td>
            <td>${record.applicationSystem}</td>
            <td>${record.developers || '—'}</td>
            <td>${record.ticketNo || '—'}</td>
            <td>${formatDate(record.endorsementDate)}</td>
            <td>${formatDate(record.signOffDate)}</td>
            <td>${formatDate(record.deploymentDate)}</td>
            <td><span class="status ${getStatusClass(record.status)}">${record.status}</span></td>
            <td>${record.irfTicketNo || '—'}</td>
            <td>${formatDate(record.irfDate)}</td>
            <td>
                <button type="button" class="btn btn-danger btn-sm" onclick="openDeleteModal('${record.id}')" title="Delete Record">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
    recordCount.textContent = filteredRecords.length;
}

window.populateEdit = async function(id) {
    try {
        const { doc, getDoc } = await import('firebase/firestore');
        const docRef = doc(db, COLLECTION, id);
        const docSnap = await getDoc(docRef);
        if (!docSnap.exists()) return;
        const data = docSnap.data();
        currentEditingId = id;
        controlNoInput.value = data.controlNo;
        endorsementDateInput.value = data.endorsementDate || '';
        applicationSystemInput.value = data.applicationSystem || '';
        departmentInput.value = data.department || '';
        divisionInput.value = data.division || '';
        developersInput.value = data.developers || '';
        ticketNoInput.value = data.ticketNo || '';
        irfTicketNoInput.value = data.irfTicketNo || '';
        irfDateInput.value = data.irfDate || '';
        testersInput.value = data.testers || '';
        signOffDateInput.value = data.signOffDate || '';
        deploymentDateInput.value = data.deploymentDate || '';
        statusInput.value = data.status || '';
        formHeader.textContent = 'Update Record';
        submitLabel.textContent = 'Update Record';
        clearValidation();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
        console.error(error);
        showToast('Unable to load record for editing.', 'error');
    }
};

async function loadRecordsRealtime() {
    console.log('🔄 Setting up real-time listener for Firestore...');

    const { collection, onSnapshot } = await import('firebase/firestore');
    onSnapshot(collection(db, COLLECTION), snapshot => {
        console.log('📡 Firestore snapshot received, docs:', snapshot.size);
        records = [];
        snapshot.forEach(doc => {
            const record = buildRecord(doc.data(), doc.id);
            records.push(record);
            console.log('📄 Loaded record:', record.controlNo, record.department);
        });
        filteredRecords = [...records];
        console.log('📊 Total records loaded:', records.length);
        renderTable();
    }, error => {
        console.error('❌ Firestore listener error:', error);
        showToast('Unable to load records.', 'error');
    });
}

async function saveRecord() {
    console.log('💾 Starting save operation...');

    const record = {
        controlNo: controlNoInput.value,
        endorsementDate: endorsementDateInput.value,
        applicationSystem: applicationSystemInput.value.trim(),
        department: departmentInput.value.trim(),
        division: divisionInput.value,
        developers: developersInput.value.trim(),
        ticketNo: ticketNoInput.value.trim(),
        irfTicketNo: irfTicketNoInput.value.trim(),
        irfDate: irfDateInput.value || '',
        testers: testersInput.value.trim(),
        signOffDate: signOffDateInput.value || '',
        deploymentDate: deploymentDateInput.value || '',
        status: statusInput.value.trim() || calculateStatus(signOffDateInput.value, deploymentDateInput.value),
        monthYear: `${new Date(endorsementDateInput.value).getFullYear()}-${String(new Date(endorsementDateInput.value).getMonth() + 1).padStart(2, '0')}`
    };

    console.log('📝 Record to save:', record);

    if (currentEditingId) {
        console.log('✏️ Updating existing record with ID:', currentEditingId);
        try {
            const { doc, updateDoc } = await import('firebase/firestore');
            console.log('🔄 Calling updateDoc...');
            await updateDoc(doc(db, COLLECTION, currentEditingId), record);
            console.log('✅ Record updated successfully');
            showToast('Record updated successfully.', 'success');
            resetForm();
        } catch (error) {
            console.error('❌ Failed to update record:', error);
            showToast(`Failed to update record: ${error.message}`, 'error');
        }
    } else {
        console.log('➕ Adding new record...');
        const controlNo = await generateControlNo();
        if (!controlNo) {
            console.error('❌ Control number generation failed, aborting save');
            return;
        }

        record.controlNo = controlNo;
        record.monthYear = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

        console.log('🎯 Final record with control number:', record);

        try {
            const { collection, addDoc } = await import('firebase/firestore');
            console.log('🔄 Calling addDoc...');
            await addDoc(collection(db, COLLECTION), record);
            console.log('✅ Record added successfully');
            showToast('Record added successfully.', 'success');
            resetForm();
        } catch (error) {
            console.error('❌ Failed to save record:', error);
            showToast(`Failed to save record: ${error.message}`, 'error');
        }
    }
}

recordForm.addEventListener('submit', async event => {
    event.preventDefault();
    console.log('📋 Form submitted, validating...');

    if (!validateForm()) {
        console.log('❌ Form validation failed');
        showToast('Please review the highlighted fields.', 'error');
        return;
    }

    console.log('✅ Form validation passed, proceeding to save...');
    await saveRecord();
});

resetBtn.addEventListener('click', event => {
    event.preventDefault();
    resetForm();
});

searchInput.addEventListener('input', () => {
    applySearch();
    renderTable();
});

clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    renderTable();
});

confirmDeleteBtn.addEventListener('click', async () => {
    await deleteRecord();
});

cancelDeleteBtn.addEventListener('click', () => {
    closeDeleteModal();
});

document.querySelectorAll('th.sortable').forEach(th => {
    th.addEventListener('click', () => {
        const column = th.dataset.column;
        if (sortColumn === column) {
            sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
            sortColumn = column;
            sortDirection = 'asc';
        }
        renderTable();
    });
});

// Auto-generate control number when department or division changes
departmentInput.addEventListener('change', async () => {
    if (!currentEditingId) { // Only for new records
        const controlNo = await generateControlNo();
        if (controlNo) {
            controlNoInput.value = controlNo;
        }
    }
});

divisionInput.addEventListener('change', async () => {
    if (!currentEditingId && departmentInput.value) { // Only for new records and when department is selected
        const controlNo = await generateControlNo();
        if (controlNo) {
            controlNoInput.value = controlNo;
        }
    }
});

window.addEventListener('click', event => {
    if (event.target === deleteModal) closeDeleteModal();
});

setMaxEndorsementDate();
showView('input');
loadRecordsRealtime();