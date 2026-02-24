// Firebase and Admin Logic
document.addEventListener('DOMContentLoaded', () => {
    // Initialize Firebase
    if (!firebase.apps.length) {
        firebase.initializeApp(window.firebaseConfig);
    }
    const db = firebase.database();
    const studentsRef = db.ref('students');

    let students = [];
    let filteredStudents = [];

    // Elements
    const tableBody = document.getElementById('tableBody');
    const adminSearch = document.getElementById('adminSearch');
    const uploadZone = document.getElementById('uploadZone');
    const fileInput = document.getElementById('excelFileInput');
    const addStudentBtn = document.getElementById('addStudentBtn');
    const restoreBtn = document.getElementById('restoreBtn');
    const previewSection = document.getElementById('previewSection');
    const previewBody = document.getElementById('previewBody');
    const previewHeader = document.getElementById('previewHeader');
    const confirmUpload = document.getElementById('confirmUpload');
    const cancelUpload = document.getElementById('cancelUpload');
    const formModal = document.getElementById('formModal');
    const studentForm = document.getElementById('studentForm');
    const closeBtn = document.querySelector('.close-modal');
    const modalTitle = document.getElementById('modalTitle');

    let pendingData = null;

    function logDebug(msg, data = null) {
        const debugLog = document.getElementById('debugLog');
        const debugOutput = document.getElementById('debugOutput');
        if (!debugLog || !debugOutput) return;
        debugLog.classList.remove('hidden');
        debugOutput.textContent += `[${new Date().toLocaleTimeString()}] ${msg}\n`;
        if (data) debugOutput.textContent += JSON.stringify(data, null, 2) + '\n';
        console.log(msg, data);
    }

    // Load Data from Firebase
    function loadStudents() {
        studentsRef.on('value', (snapshot) => {
            const data = snapshot.val();
            students = [];

            if (data) {
                // Firebase stored as object or array
                if (Array.isArray(data)) {
                    students = data.filter(s => s !== null);
                } else {
                    students = Object.values(data);
                }
            }

            filteredStudents = [...students];
            renderTable();
        }, (error) => {
            console.error('Firebase Error:', error);
            tableBody.innerHTML = `<tr><td colspan="6" style="color: #ef4444;">Error loading data: ${error.message}</td></tr>`;
        });
    }

    function renderTable() {
        if (filteredStudents.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 2rem;">No records found.</td></tr>`;
            return;
        }

        tableBody.innerHTML = filteredStudents.map(s => `
            <tr>
                <td>
                    <div style="width: 40px; height: 40px; border-radius: 6px; overflow: hidden; background: #334155;">
                        <img src="../ICT_Attendance_System/images/students/${s.ic_no}.jpg" 
                             onerror="this.src='https://img.icons8.com/parakeet-line/100/ffffff/student-male.png'; this.onerror=null;" 
                             style="width: 100%; height: 100%; object-fit: cover;">
                    </div>
                </td>
                <td>${s.name}</td>
                <td>${s.ic_no}</td>
                <td>${s.class}</td>
                <td>${s.matrix_id || 'N/A'}</td>
                <td>
                    <div class="actions">
                        <button class="btn btn-outline" onclick="editStudent('${s.ic_no}')">Edit</button>
                        <button class="btn btn-danger" onclick="deleteStudent('${s.ic_no}')">Remove</button>
                    </div>
                </td>
            </tr>
        `).join('');
    }

    // Search/Filter Logic
    adminSearch.addEventListener('input', () => {
        const query = adminSearch.value.toLowerCase().trim();
        filteredStudents = students.filter(s =>
            s.name.toLowerCase().includes(query) ||
            s.ic_no.includes(query) ||
            s.class.toLowerCase().includes(query)
        );
        renderTable();
    });

    // CSV Upload Logic
    uploadZone.addEventListener('click', () => fileInput.click());

    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) handleFile(file);
    });

    function normalizeData(rawArray) {
        logDebug('Normalizing raw data...', rawArray[0]);
        // Map common headers to our internal keys (case-insensitive)
        const headerMap = {
            'name': ['NAMA', 'NAME', 'NAMA MURID', 'FULL NAME', 'NAMA PENUH'],
            'ic_no': ['IC', 'IC_NO', 'NO. KP', 'NO KP', 'NO K/P', 'IDENTITI', 'IC NUMBER', 'NO KAD PENGENALAN'],
            'class': ['KELAS', 'CLASS', 'DARJAH', 'TINGKATAN'],
            'matrix_id': ['MATRIX', 'MATRIX ID', 'NO. MATRIK', 'NO MATRIK', 'ID', 'NO DAFTAR'],
            'year': ['TAHUN', 'YEAR', 'ALIRAN'],
            'gender': ['JANTINA', 'GENDER', 'LELAKI/PEREMPUAN', 'K J'],
            'religion': ['AGAMA', 'RELIGION'],
            'guardian_name': ['NAMA PENJAGA', 'GUARDIAN NAME', 'NAMA BAPA/PENJAGA'],
            'guardian_phone': ['NO TEL PENJAGA', 'GUARDIAN PHONE', 'TELEFON', 'NO TEL']
        };

        const result = rawArray.map(row => {
            const normalized = {};
            // For each of our required keys, find the matching value in the raw row
            Object.keys(headerMap).forEach(key => {
                const possibleHeaders = headerMap[key];
                const foundHeader = Object.keys(row).find(h => {
                    if (!h) return false;
                    const cleanH = String(h).toUpperCase().trim().replace(/[.\/]/g, ''); // Remove dots and slashes for better matching
                    return possibleHeaders.some(p => p.replace(/[.\/]/g, '') === cleanH) ||
                        String(h).toLowerCase().trim() === key.toLowerCase();
                });
                let val = foundHeader ? row[foundHeader] : '';
                if (val === undefined || val === null) val = '';
                normalized[key] = String(val).trim();
            });

            // Fallback for matrix_id if bil is present
            if (!normalized.matrix_id && row['BIL']) {
                normalized.bil = row['BIL'];
            }

            return normalized;
        }).filter(s => s.name && s.name !== '' && s.name.toLowerCase() !== 'undefined'); // Filter out empty rows

        logDebug(`Normalization complete. Valid records: ${result.length}`);
        return result;
    }

    function handleFile(file) {
        logDebug(`Processing file: ${file.name}`);
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });

                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];

                const rawData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
                logDebug(`Excel parsed. Sheet: ${firstSheetName}. Rows: ${rawData.length}`);

                const normalizedData = normalizeData(rawData);

                if (normalizedData.length > 0) {
                    showPreview(normalizedData);
                } else {
                    alert('No valid student data found. Please check Excel headers.');
                }
            } catch (err) {
                logDebug('ERROR:', err.message);
                alert('Parsing failed: ' + err.message);
            }
        };
        reader.readAsArrayBuffer(file);
    }

    function showPreview(data) {
        pendingData = data;
        previewSection.classList.remove('hidden');
        uploadZone.classList.add('hidden');

        const headers = ['name', 'ic_no', 'class', 'year'];
        previewHeader.innerHTML = headers.map(h => `<th>${h.toUpperCase()}</th>`).join('');

        previewBody.innerHTML = data.slice(0, 5).map(s => `
            <tr>
                <td>${s.name}</td>
                <td>${s.ic_no}</td>
                <td>${s.class}</td>
                <td>${s.year}</td>
            </tr>
        `).join('') + (data.length > 5 ? `<tr><td colspan="4" style="text-align: center;">... and ${data.length - 5} more records</td></tr>` : '');
    }

    confirmUpload.onclick = () => {
        if (pendingData && confirm(`Are you sure you want to update Firebase with ${pendingData.length} records?`)) {
            updateDatabase(pendingData);
        }
    };

    cancelUpload.onclick = () => {
        pendingData = null;
        previewSection.classList.add('hidden');
        uploadZone.classList.remove('hidden');
    };

    restoreBtn.onclick = () => {
        if (window.STUDENT_DATA && confirm('Restore database to the original version (2026-02-10)? This will overwrite current cloud data.')) {
            updateDatabase(window.STUDENT_DATA);
        } else if (!window.STUDENT_DATA) {
            alert('Original data source not found.');
        }
    };

    function updateDatabase(newData) {
        studentsRef.set(newData)
            .then(() => {
                alert('Database updated successfully!');
                location.reload();
            })
            .catch(err => alert('Upload failed: ' + err.message));
    }

    // Modal & Form Logic
    window.editStudent = (ic) => {
        const s = students.find(item => item.ic_no === ic);
        if (!s) return;

        modalTitle.textContent = 'Edit Student';
        document.getElementById('editOriginalIc').value = s.ic_no;
        document.getElementById('formName').value = s.name;
        document.getElementById('formIc').value = s.ic_no;
        document.getElementById('formMatrix').value = s.matrix_id || '';
        document.getElementById('formYear').value = s.year || 'TAHUN SATU';
        document.getElementById('formClass').value = s.class || '';
        document.getElementById('formGender').value = s.gender || 'LELAKI';
        document.getElementById('formReligion').value = s.religion || '';

        formModal.style.display = 'block';
    };

    window.deleteStudent = (ic) => {
        if (confirm(`Are you sure you want to remove student with IC: ${ic}?`)) {
            const updated = students.filter(s => s.ic_no !== ic);
            studentsRef.set(updated);
        }
    };

    addStudentBtn.onclick = () => {
        modalTitle.textContent = 'Add New Student';
        studentForm.reset();
        document.getElementById('editOriginalIc').value = '';
        formModal.style.display = 'block';
    };

    studentForm.onsubmit = (e) => {
        e.preventDefault();

        const studentData = {
            name: document.getElementById('formName').value.toUpperCase(),
            ic_no: document.getElementById('formIc').value,
            matrix_id: document.getElementById('formMatrix').value,
            year: document.getElementById('formYear').value,
            class: document.getElementById('formClass').value.toUpperCase(),
            gender: document.getElementById('formGender').value,
            religion: document.getElementById('formReligion').value.toUpperCase()
        };

        const originalIc = document.getElementById('editOriginalIc').value;

        let updatedStudents;
        if (originalIc) {
            // Update
            updatedStudents = students.map(s => s.ic_no === originalIc ? { ...s, ...studentData } : s);
        } else {
            // Add
            updatedStudents = [...students, studentData];
        }

        studentsRef.set(updatedStudents)
            .then(() => {
                formModal.style.display = 'none';
                studentForm.reset();
            })
            .catch(err => alert('Save failed: ' + err.message));
    };

    closeBtn.onclick = () => formModal.style.display = 'none';
    window.onclick = (e) => { if (e.target === formModal) formModal.style.display = 'none'; };

    // Initial Load
    loadStudents();
});
