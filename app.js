document.addEventListener('DOMContentLoaded', () => {
    let students = [];
    const searchInput = document.getElementById('studentSearch');
    const resultsGrid = document.getElementById('resultsGrid');
    const searchCounter = document.getElementById('searchCounter');
    const modal = document.getElementById('studentModal');
    const modalBody = document.getElementById('modalBody');
    const closeBtn = document.querySelector('.close-modal');

    let currentClass = 'ALL';

    const dbSource = document.getElementById('dbSource');

    // Initialize Firebase if config exists
    if (window.firebaseConfig) {
        if (!firebase.apps.length) {
            firebase.initializeApp(window.firebaseConfig);
        }
        const db = firebase.database();
        const studentsRef = db.ref('students');

        studentsRef.on('value', (snapshot) => {
            const data = snapshot.val();
            if (data) {
                // Firebase stored as object or array
                if (Array.isArray(data)) {
                    students = data.filter(s => s !== null);
                } else {
                    students = Object.values(data);
                }
                console.log(`Loaded ${students.length} students from Firebase`);
                if (dbSource) dbSource.textContent = 'Firebase Cloud DB';
                initClassFilters();
                performSearch(); // Refresh current search/filter
            } else {
                loadLocalFallback();
            }
        }, (error) => {
            console.warn('Firebase failed, falling back to local data:', error);
            loadLocalFallback();
        });
    } else {
        loadLocalFallback();
    }

    function loadLocalFallback() {
        if (window.STUDENT_DATA) {
            students = window.STUDENT_DATA;
            console.log(`Loaded ${students.length} students from local data`);
            if (dbSource) dbSource.textContent = 'Local Database (Offline)';
            initClassFilters();
        } else {
            console.error('Error: window.STUDENT_DATA not found.');
            resultsGrid.innerHTML = '<div class="initial-msg" style="color: #ef4444;">Database not found. Please ensure data directory is correct.</div>';
        }
    }

    // Dynamic Class Filters
    function initClassFilters() {
        const classFilterContainer = document.getElementById('classFilter');
        const classes = [...new Set(students.map(s => s.class))].sort();

        const allClasses = ['ALL', ...classes];

        classFilterContainer.innerHTML = allClasses.map(cls => `
            <div class="filter-pill ${cls === 'ALL' ? 'active' : ''}" data-class="${cls}">
                ${cls === 'ALL' ? 'Semua Kelas' : cls}
            </div>
        `).join('');

        // Filter Click Events
        document.querySelectorAll('.filter-pill').forEach(pill => {
            pill.addEventListener('click', () => {
                document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
                pill.classList.add('active');
                currentClass = pill.dataset.class;
                performSearch();
            });
        });
    }

    // Combined Search & Filter Logic
    searchInput.addEventListener('input', () => {
        performSearch();
    });

    function performSearch() {
        const query = searchInput.value.toLowerCase().trim();

        let filtered = students;

        // Apply Class Filter
        if (currentClass !== 'ALL') {
            filtered = filtered.filter(s => s.class === currentClass);
        }

        // Apply Search Query
        if (query.length >= 2) {
            filtered = filtered.filter(s =>
                s.name.toLowerCase().includes(query) ||
                s.ic_no.includes(query) ||
                s.class.toLowerCase().includes(query) ||
                s.matrix_id.includes(query)
            );
        } else if (query.length > 0 && query.length < 2 && currentClass === 'ALL') {
            resultsGrid.innerHTML = '<div class="initial-msg">Type at least 2 characters to search...</div>';
            searchCounter.textContent = '0 records found';
            return;
        }

        renderResults(filtered);
    }

    function renderResults(data) {
        searchCounter.textContent = `${data.length} records found`;

        if (data.length === 0) {
            resultsGrid.innerHTML = '<div class="initial-msg">No students found matching your criteria.</div>';
            return;
        }

        resultsGrid.innerHTML = data.map(s => {
            const photoPath = `../ICT_Attendance_System/images/students/${s.ic_no}.jpg`;
            return `
                <div class="student-card" onclick="openDetails('${s.ic_no}')">
                    <span class="class-tag">${s.class}</span>
                    <div class="card-content">
                        <div class="photo-container">
                            <img src="${photoPath}" onerror="this.src='https://img.icons8.com/parakeet-line/100/ffffff/student-male.png'; this.onerror=null;" alt="${s.name}">
                        </div>
                        <div class="info">
                            <h3>${s.name}</h3>
                            <p>Year: ${s.year}</p>
                            <p class="ic-num">${s.ic_no}</p>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    window.openDetails = (ic) => {
        const s = students.find(item => item.ic_no === ic);
        if (!s) return;

        const photoPath = `../ICT_Attendance_System/images/students/${s.ic_no}.jpg`;

        modalBody.innerHTML = `
            <div class="modal-profile">
                <div class="modal-photo-container">
                    <img src="${photoPath}" onerror="this.src='https://img.icons8.com/parakeet-line/100/ffffff/student-male.png'; this.onerror=null;" alt="${s.name}">
                </div>
                <div class="modal-header">
                    <h2>${s.name}</h2>
                </div>
            </div>
            <div class="modal-details">
                <div class="detail-row">
                    <span class="detail-label">Full Name</span>
                    <span class="detail-value">${s.name}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Birth Date</span>
                    <span class="detail-value">${s.birth_date || 'N/A'}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">IC Number</span>
                    <span class="detail-value">${s.ic_no}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Matrix ID</span>
                    <span class="detail-value">${s.matrix_id || 'N/A'}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Year / Class</span>
                    <span class="detail-value">${s.year} - ${s.class}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Gender</span>
                    <span class="detail-value">${s.gender}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Religion</span>
                    <span class="detail-value">${s.religion}</span>
                </div>
                <div class="detail-row" style="margin-top: 1.5rem; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 1rem;">
                    <span class="detail-label">Guardian Info</span>
                    <span class="detail-value" style="color: var(--primary)">${s.guardian_name || 'N/A'}</span>
                </div>
                <div class="detail-row">
                    <span class="detail-label">Contact</span>
                    <span class="detail-value">${s.guardian_phone || 'N/A'}</span>
                </div>
            </div>
        `;
        modal.style.display = 'block';
    };

    closeBtn.onclick = () => modal.style.display = 'none';
    window.onclick = (event) => {
        if (event.target === modal) modal.style.display = 'none';
    };
});
