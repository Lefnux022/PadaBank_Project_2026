document.addEventListener('DOMContentLoaded', () => {
    // --- Διαχείριση Δεδομένων (LocalStorage) ---
    // Το αντικείμενο DB λειτουργεί ως "γέφυρα" με το localStorage για την αποθήκευση χρηστών, δανείων και της μαύρης λίστας (Τειρεσίας).
    const TimeSim = {
        getMultiplier: () => Number(localStorage.getItem('padabank_time_multiplier')) || 1,
        getOffset: () => Number(localStorage.getItem('padabank_time_offset')) || 0,
        getBaseReal: () => Number(localStorage.getItem('padabank_time_base_real')) || Date.now(),
        
        getNow: () => {
            const mult = TimeSim.getMultiplier();
            const virtualBase = Number(localStorage.getItem('padabank_virtual_base')) || Date.now();
            const realBase = TimeSim.getBaseReal();
            const elapsed = Date.now() - realBase;
            return new Date(virtualBase + elapsed * mult);
        },
        
        setSpeed: (m) => {
            // Save current virtual time as new virtual base, reset real base
            const currentVirtual = TimeSim.getNow().getTime();
            localStorage.setItem('padabank_time_multiplier', m);
            localStorage.setItem('padabank_time_base_real', Date.now());
            localStorage.setItem('padabank_virtual_base', currentVirtual);
            
            // UI Update
            document.querySelectorAll('.speed-btn').forEach(btn => btn.classList.remove('active'));
            document.getElementById(`speed-${m}`)?.classList.add('active');
            
            // Reload dashboard if active
            if (document.getElementById('admin-dashboard-view')?.classList.contains('active')) {
                renderAdminDashboard();
            }
            if (document.getElementById('user-dashboard-view')?.classList.contains('active')) {
                renderUserDashboard();
            }
        },
        
        syncWithRealTime: () => {
            localStorage.setItem('padabank_time_base_real', Date.now());
            localStorage.setItem('padabank_virtual_base', Date.now());
            if (window.refreshClock) window.refreshClock();
        },
        
        reset: () => {
            TimeSim.syncWithRealTime();
            alert('Η εικονική ώρα συγχρονίστηκε με την πραγματική. Η ταχύτητα παρέμεινε αμετάβλητη.');
        }
    };
    window.setTimeSpeed = TimeSim.setSpeed;
    window.resetTime = TimeSim.reset;

    const API_BASE = 'http://localhost/padabank_v6/api';

    // Τοπική μνήμη (Cache) που διατηρεί τα δεδομένα συγχρονισμένα με τη MySQL
    let PADA_CACHE = {
        users: JSON.parse(sessionStorage.getItem('pada_cache_users') || '[]'),
        loans: JSON.parse(sessionStorage.getItem('pada_cache_loans') || '[]'),
        teiresias: JSON.parse(sessionStorage.getItem('pada_cache_teiresias') || '["123456789", "555666777", "999888777", "111222333", "000000000"]')
    };

    // Ασύγχρονος αρχικός συγχρονισμός με το PHP Backend κατά τη φόρτωση της σελίδας
    async function syncCacheWithServer() {
        try {
            const [resUsers, resLoans, resTeiresias] = await Promise.all([
                fetch(`${API_BASE}/users.php`),
                fetch(`${API_BASE}/loans.php`),
                fetch(`${API_BASE}/teiresias.php`)
            ]);
            if (resUsers.ok) PADA_CACHE.users = await resUsers.json();
            if (resLoans.ok) PADA_CACHE.loans = await resLoans.json();
            if (resTeiresias.ok) PADA_CACHE.teiresias = await resTeiresias.json();
            
            sessionStorage.setItem('pada_cache_users', JSON.stringify(PADA_CACHE.users));
            sessionStorage.setItem('pada_cache_loans', JSON.stringify(PADA_CACHE.loans));
            sessionStorage.setItem('pada_cache_teiresias', JSON.stringify(PADA_CACHE.teiresias));

            // Ενημέρωση της λίστας συμβούλων στη φόρμα εγγραφής αμέσως μετά τη φόρτωση
            const regBanker = document.getElementById('reg-banker-select');
            if (regBanker) {
                const admins = PADA_CACHE.users.filter(u => u.role === 'admin');
                regBanker.innerHTML = '<option value="">Επιλέξτε Σύμβουλο...</option>' + 
                    admins.map(a => `<option value="${a.id}">${a.firstName} ${a.lastName} (${a.specialty || 'Τραπεζικός'})</option>`).join('');
            }

            // Ανανέωση του UI αν υπάρχει ενεργός χρήστης
            const currentUser = DB.getCurrentUser();
            const path = window.location.pathname.toLowerCase();
            if (currentUser) {
                if (path.includes('user.html') && typeof renderUserDashboard === 'function') {
                    const freshUser = PADA_CACHE.users.find(u => u.id === currentUser.id) || currentUser;
                    renderUserDashboard(freshUser);
                } else if (path.includes('admin.html') && typeof renderAdminDashboard === 'function') {
                    renderAdminDashboard();
                }
            }
        } catch (e) {
            console.error('Σφάλμα συγχρονισμού με MySQL:', e);
        }
    }
    syncCacheWithServer();

    const DB = {
        getUsers: () => PADA_CACHE.users,
        saveUsers: (users) => {
            PADA_CACHE.users = users;
            sessionStorage.setItem('pada_cache_users', JSON.stringify(users));
            fetch(`${API_BASE}/users.php?action=sync`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(users)
            }).catch(e => console.error(e));
        },

        getLoans: () => PADA_CACHE.loans,
        saveLoans: (loans) => {
            PADA_CACHE.loans = loans;
            sessionStorage.setItem('pada_cache_loans', JSON.stringify(loans));
            fetch(`${API_BASE}/loans.php?action=sync`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(loans)
            }).catch(e => console.error(e));
        },

        getTeiresias: () => PADA_CACHE.teiresias,
        saveTeiresias: (db) => {
            PADA_CACHE.teiresias = db;
            sessionStorage.setItem('pada_cache_teiresias', JSON.stringify(db));
            fetch(`${API_BASE}/teiresias.php?action=sync`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(db)
            }).catch(e => console.error(e));
        },

        getCurrentUser: () => JSON.parse(sessionStorage.getItem('pada_current_user') || 'null'),
        setCurrentUser: (user) => sessionStorage.setItem('pada_current_user', JSON.stringify(user))
    };

    function routeToDashboard(user) {
        if (!user) return window.location.href = 'index.html';
        if (user.role === 'admin') window.location.href = 'admin.html';
        else window.location.href = 'user.html';
    }

    // Συνάρτηση για τη μορφοποίηση αριθμών σε νόμισμα (π.χ. 1.000,00 €)
    const formatCurrency = (val) => {
        if (typeof val !== 'number') val = parseFloat(val) || 0;
        return val.toLocaleString('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    // Συναρτήσεις για τη διαχείριση αριθμητικών εισόδων με διαχωριστικά
    const parseFormattedNumber = (str) => {
        if (!str) return 0;
        if (typeof str === 'number') return str;
        // Αφαίρεση τελειών (χιλιάδες) και μετατροπή κόμματος σε τελεία (δεκαδικά)
        const clean = str.toString().replace(/\./g, '').replace(',', '.');
        return parseFloat(clean) || 0;
    };

    const formatInputNumber = (val) => {
        const num = parseFormattedNumber(val);
        if (isNaN(num)) return '';
        return num.toLocaleString('el-GR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    };

    /**
     * Βοηθητική Συνάρτηση: cleanName
     * Χρησιμοποιείται για την ασφαλή σύγκριση ονομάτων (π.χ. κατά την ψηφιακή υπογραφή).
     * Μετατρέπει το κείμενο σε κεφαλαία και αφαιρεί τόνους, διακριτικά σημεία και περιττά κενά.
     * Έτσι εξασφαλίζεται ότι π.χ. το "γιώργος" θα ταυτιστεί επιτυχώς με το "ΓΙΩΡΓΟΣ" 
     * χωρίς να απορριφθεί λόγω τόνων ή μικρών γραμμάτων.
     */
    const cleanName = (str) => {
        if (!str) return '';
        return str.toUpperCase()
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .replace(/[ΆΑΑ]/g, 'A')
            .replace(/[ΈΕ]/g, 'E')
            .replace(/[ΉΗ]/g, 'H')
            .replace(/[ΊΪΙ]/g, 'I')
            .replace(/[ΌΟ]/g, 'O')
            .replace(/[ΎΫΥ]/g, 'Y')
            .replace(/[ΏΩ]/g, 'Ω')
            .replace(/\s+/g, ' ')
            .trim();
    };

    // Διαχείριση Αυτόματων Διαχωριστικών (Τελείες & Κόμματα)
    document.addEventListener('input', (e) => {
        const target = e.target;
        if (target.id === 'loan-amount' || target.id === 'reg-income' || target.id === 'reg-admin-income' || target.id === 'user-income' || target.id === 'req-income') {
            let cursor = target.selectionStart;
            let val = target.value;
            
            // Καθαρισμός: Κρατάμε μόνο ψηφία και το πρώτο κόμμα
            let clean = val.replace(/\./g, '').replace(/,/g, 'COMMA');
            clean = clean.replace(/[^\dCOMMA]/g, '');
            clean = clean.replace('COMMA', ',');
            
            let [integer, decimal] = clean.split(',');
            if (decimal !== undefined) decimal = decimal.substring(0, 2);
            
            // Μορφοποίηση ακεραίου με τελείες
            let formattedInt = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
            
            let newValue = formattedInt + (decimal !== undefined ? ',' + decimal : '');
            
            // Υπολογισμός νέας θέσης δρομέα
            let oldDots = (val.substring(0, cursor).match(/\./g) || []).length;
            let newDots = (newValue.substring(0, cursor).match(/\./g) || []).length;
            
            target.value = newValue;
            let newCursor = cursor + (newDots - oldDots);
            target.setSelectionRange(newCursor, newCursor);
        }
    });

    document.addEventListener('blur', (e) => {
        const target = e.target;
        if ((target.id === 'loan-amount' || target.id === 'reg-income' || target.id === 'reg-admin-income' || target.id === 'user-income' || target.id === 'req-income') && target.value) {
            target.value = formatInputNumber(target.value);
        }
    }, true);

    // --- Βοηθητικές Συναρτήσεις Περιορισμών & Μορφοποίησης ---
    
    // Μετατροπή σε Κεφαλαία (Μόνο για Ελληνικούς χαρακτήρες)
    // Μετατροπή σε Κεφαλαία (Εκτός από Username & Password)
    const forceUppercase = (id) => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', (e) => {
                const start = e.target.selectionStart;
                const end = e.target.selectionEnd;
                e.target.value = e.target.value.toUpperCase();
                e.target.setSelectionRange(start, end);
            });
        }
    };

    // Αυτόματη παύλα σε ημερομηνίες (ηη-μμ-εεεε)
    const setupDateInput = (id) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('input', (e) => {
            let val = e.target.value.replace(/\D/g, '');
            if (val.length > 8) val = val.substring(0, 8);
            let f = '';
            if (val.length > 0) f += val.substring(0, 2);
            if (val.length > 2) f += '-' + val.substring(2, 4);
            if (val.length > 4) f += '-' + val.substring(4, 8);
            e.target.value = f;
        });
    };

    let signatureAttempts = 0;

    // --- Αρχικοποίηση Εφαρμογής ---
    let init = function() {
        migrateData();
        // Το σύστημα ξεκινά πλέον κενό, διαβάζοντας τα δεδομένα από τη βάση δεδομένων MySQL.
        // Έλεγχος αν υπάρχει συνδεδεμένος χρήστης και αναδρομολόγηση στη σωστή σελίδα
        const sessionUser = DB.getCurrentUser();
        const path = window.location.pathname.toLowerCase();
        
        if (sessionUser) {
            const freshUser = DB.getUsers().find(u => u.id === sessionUser.id) || sessionUser;
            if (path.includes('user.html')) {
                // Προστασία σελίδας πελάτη
                if (!freshUser || freshUser.role !== 'user') { sessionStorage.clear(); window.location.href = 'index.html'; return; }
                const authV = document.getElementById('auth-view'), dashV = document.getElementById('user-dashboard-view');
                if (authV) authV.classList.remove('active'); 
                if (dashV) dashV.classList.add('active');
                renderUserDashboard(freshUser);
                initTabs();
                initUserProfile(freshUser);
            } else if (path.includes('admin.html')) {
                // Προστασία σελίδας υπαλλήλου (admin)
                if (!freshUser || freshUser.role !== 'admin') { sessionStorage.clear(); window.location.href = 'index.html'; return; }
                const authV = document.getElementById('auth-view'), dashV = document.getElementById('admin-dashboard-view');
                if (authV) authV.classList.remove('active'); 
                if (dashV) dashV.classList.add('active');
                renderAdminDashboard();
                initTabs();
                initAdminProfile(freshUser);
            } else if (path.includes('index.html') || path.endsWith('/') || path === '') {
                routeToDashboard(freshUser);
            }
        } else {
            // Αν δεν υπάρχει σύνδεση και ο χρήστης είναι σε dashboard, επιστροφή στην αρχική
            if (path.includes('user.html') || path.includes('admin.html')) {
                window.location.href = 'index.html';
            }
        }

        // (Η διαχείριση αριθμών γίνεται πλέον μέσω global listener)

        // Εφαρμογή Κεφαλαίων σε όλα τα σχετικά πεδία
        // Εφαρμογή Κεφαλαίων σε όλα τα σχετικά πεδία (Επηρεάζει μόνο ελληνικά πλέον)
        ['reg-firstName', 'reg-lastName', 'reg-idAuthority', 'reg-address-street', 'reg-address-area', 'reg-address-prefecture', 'reg-custom-job', 'reg-signature', 'reg-specialty', 'user-firstName', 'user-lastName', 'user-idAuthority', 'user-address-street', 'user-address-area', 'user-address-prefecture', 'user-job', 'admin-firstName', 'admin-lastName', 'admin-specialty', 'reg-admin-idAuthority', 'reg-admin-address-street', 'reg-admin-address-area', 'reg-admin-address-prefecture', 'reg-admin-signature'].forEach(forceUppercase);

        // Εφαρμογή μορφοποίησης ημερομηνιών
        ['reg-idDate', 'reg-idExpiry', 'reg-birthDate', 'user-idDate', 'user-idExpiry', 'user-birthDate', 'reg-admin-idDate', 'reg-admin-idExpiry', 'reg-admin-birthDate'].forEach(setupDateInput);

        // Περιορισμός ψηφίων (ΑΦΜ, Τηλέφωνο) - Επιπλέον του HTML maxlength
        const limitDigits = (id, max) => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').substring(0, max); });
        };
        limitDigits('reg-taxId', 9);
        limitDigits('reg-user-phone', 10);
        limitDigits('reg-phone', 10);
        limitDigits('user-phone', 10);
        limitDigits('reg-address-zip', 5);
        limitDigits('user-address-zip', 5);
        limitDigits('reg-address-number', 3);
        limitDigits('user-address-number', 3);
        limitDigits('reg-admin-address-zip', 5);
        limitDigits('reg-admin-address-number', 3);

        // --- Διαχείριση Βημάτων Εγγραφής ---
        const regStep1 = document.getElementById('reg-step-1');
        const regStep2 = document.getElementById('reg-step-2');
        const nextBtn = document.getElementById('next-to-step-2');
        const backBtn = document.getElementById('back-to-step-1');

        if (nextBtn) {
            nextBtn.onclick = () => {
                // Προαιρετικός έλεγχος αν τα πεδία του βήματος 1 είναι συμπληρωμένα
                const inputs = regStep1.querySelectorAll('input[required], select[required]');
                let allValid = true;
                inputs.forEach(input => {
                    if (!input.value) {
                        allValid = false;
                        input.style.borderColor = 'var(--error)';
                    } else {
                        input.style.borderColor = '';
                    }
                });

                if (allValid) {
                    regStep1.classList.add('hide');
                    regStep2.classList.remove('hide');
                    window.scrollTo(0, 0);
                } else {
                    alert('Παρακαλούμε συμπληρώστε όλα τα υποχρεωτικά πεδία.');
                }
            };
        }

        if (backBtn) {
            backBtn.onclick = () => {
                regStep2.classList.add('hide');
                regStep1.classList.remove('hide');
            };
        }

        // Δυναμική αλλαγή ετικέτας αριθμού εγγράφου
        const idTypeSelect = document.getElementById('reg-idType');
        const idLabel = document.getElementById('label-idNumber');
        if (idTypeSelect && idLabel) {
            idTypeSelect.addEventListener('change', () => {
                const val = idTypeSelect.value;
                if (val === 'identity') idLabel.textContent = 'Αριθμός Ταυτότητας';
                else if (val === 'passport') idLabel.textContent = 'Αριθμός Διαβατηρίου';
                else if (val === 'residence') idLabel.textContent = 'Αριθμός Βεβαίωσης';
                else idLabel.textContent = 'Αριθμός Εγγράφου';
            });
        }
    }

    // Λειτουργία εναλλαγής καρτελών (Tabs) στο Dashboard
    function initTabs() {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.onclick = () => {
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                btn.classList.add('active');
                const content = document.getElementById(btn.dataset.tab);
                if (content) content.classList.add('active');
            };
        });
    }

    // Ενημέρωση προφίλ πελάτη (Προβολή & Αίτημα Αλλαγής)
    function initUserProfile(user) {
        const form = document.getElementById('view-user-profile-form'); 
        if (!form) return;

        // Ρύθμιση μορφοποίησης για τα πεδία του αιτήματος
        forceUppercase('req-firstName');
        forceUppercase('req-lastName');
        forceUppercase('req-idNumber');
        forceUppercase('req-idAuthority');
        forceUppercase('req-address');
        forceUppercase('req-custom-job');
        setupDateInput('req-idDate');
        setupDateInput('req-idExpiry');
        setupDateInput('req-birthDate');

        // Διαχείριση πεδίου επαγγέλματος στο αίτημα
        const reqJobSelect = document.getElementById('req-job');
        const reqCustomJobGroup = document.getElementById('req-custom-job-group');
        if (reqJobSelect && reqCustomJobGroup) {
            reqJobSelect.onchange = () => {
                if (reqJobSelect.value === 'custom') reqCustomJobGroup.classList.remove('hide');
                else reqCustomJobGroup.classList.add('hide');
            };
        }
        
        // Έλεγχος για εκκρεμή αιτήματα - Εμφάνιση ειδοποίησης
        const profileTab = document.getElementById('profile-tab');
        let pendingAlert = document.getElementById('pending-profile-alert');
        if (user.pendingProfileUpdate && user.pendingProfileUpdate.status === 'pending') {
            if (!pendingAlert) {
                pendingAlert = document.createElement('div');
                pendingAlert.id = 'pending-profile-alert';
                pendingAlert.style = "background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.3); color: #92400e; padding: 1rem; border-radius: 12px; margin-bottom: 1.5rem; font-size: 0.85rem; display: flex; align-items: center; gap: 0.75rem;";
                pendingAlert.innerHTML = `<span>⏳</span> <div><strong>Εκκρεμεί αίτημα αλλαγής:</strong> Έχετε υποβάλει αίτημα τροποποίησης στοιχείων (ημ. ${new Date(user.pendingProfileUpdate.requestDate).toLocaleDateString('el-GR')}). Η τράπεζα θα το εξετάσει σύντομα.</div>`;
                form.parentNode.insertBefore(pendingAlert, form);
            }
        } else if (pendingAlert) {
            pendingAlert.remove();
        }

        // Γέμισμα των readonly πεδίων
        document.getElementById('user-firstName').value = user.firstName || '';
        document.getElementById('user-lastName').value = user.lastName || '';
        document.getElementById('user-idType').value = user.idType === 'identity' ? 'Αστυνομική Ταυτότητα' : (user.idType === 'passport' ? 'Διαβατήριο' : 'Βεβαίωση Διαμονής');
        document.getElementById('user-idNumber').value = user.idNumber || '';
        document.getElementById('user-idDate').value = user.idDate || '';
        document.getElementById('user-idExpiry').value = user.idExpiry || '';
        document.getElementById('user-idAuthority').value = user.idAuthority || '';
        document.getElementById('user-birthDate').value = user.birthDate || '';
        
        const addrParts = (user.address || '').split(', ');
        if (addrParts.length === 5) {
            document.getElementById('user-address-street').value = addrParts[0];
            document.getElementById('user-address-number').value = addrParts[1];
            document.getElementById('user-address-area').value = addrParts[2];
            document.getElementById('user-address-prefecture').value = addrParts[3];
            document.getElementById('user-address-zip').value = addrParts[4];
        } else {
            document.getElementById('user-address-street').value = user.address || '';
        }

        document.getElementById('user-phone').value = user.phone || '';
        document.getElementById('user-job').value = user.job || '';
        document.getElementById('user-income').value = formatCurrency(user.income || 0) + ' €';

        // Διαχείριση κουμπιού "Αίτημα Τροποποίησης"
        const requestBtn = document.getElementById('request-profile-change-btn');
        const requestModal = document.getElementById('profile-request-modal');
        const requestForm = document.getElementById('profile-request-form');

        if (requestBtn && requestModal) {
            if (user.pendingProfileUpdate && user.pendingProfileUpdate.status === 'pending') {
                requestBtn.innerHTML = "📝 Ενημέρωση Αιτήματος Αλλαγής";
                requestBtn.className = "btn btn-outline";
            } else {
                requestBtn.innerHTML = "📝 Αίτημα Τροποποίησης Στοιχείων";
                requestBtn.className = "btn btn-secondary";
            }

                requestBtn.onclick = () => {
                    // Προ-συμπλήρωση της φόρμας αιτήματος με τα τρέχοντα ή τα ήδη αιτηθέντα στοιχεία
                    const data = (user.pendingProfileUpdate && user.pendingProfileUpdate.status === 'pending') ? user.pendingProfileUpdate : user;
                    
                    document.getElementById('req-firstName').value = data.firstName || '';
                    document.getElementById('req-lastName').value = data.lastName || '';
                    document.getElementById('req-taxId').value = data.taxId || '';
                    document.getElementById('req-birthDate').value = data.birthDate || '';
                    document.getElementById('req-idNumber').value = data.idNumber || '';
                    document.getElementById('req-idAuthority').value = data.idAuthority || '';
                    document.getElementById('req-idDate').value = data.idDate || '';
                    document.getElementById('req-idExpiry').value = data.idExpiry || '';
                    document.getElementById('req-address').value = data.address || '';
                    document.getElementById('req-phone').value = data.phone || '';
                    
                    // Αρχικοποίηση Επαγγέλματος
                    const reqJobSelect = document.getElementById('req-job');
                    const reqCustomJob = document.getElementById('req-custom-job');
                    const reqCustomJobGroup = document.getElementById('req-custom-job-group');
                    
                    const currentJob = data.job || '';
                    const options = Array.from(reqJobSelect.options).map(o => o.value);
                    
                    if (options.includes(currentJob) && currentJob !== 'custom' && currentJob !== '') {
                        reqJobSelect.value = currentJob;
                        reqCustomJobGroup.classList.add('hide');
                    } else if (currentJob !== '') {
                        reqJobSelect.value = 'custom';
                        reqCustomJob.value = currentJob;
                        reqCustomJobGroup.classList.remove('hide');
                    } else {
                        reqJobSelect.value = '';
                        reqCustomJobGroup.classList.add('hide');
                    }

                    document.getElementById('req-income').value = formatInputNumber(data.income || 0);
                    
                    requestModal.style.display = 'flex';
                };
        }

        if (requestForm) {
            requestForm.onsubmit = (e) => {
                e.preventDefault();
                const users = DB.getUsers();
                const uIdx = users.findIndex(u => u.id === user.id);
                if (uIdx !== -1) {
                    const reqData = {
                        firstName: document.getElementById('req-firstName').value.trim(),
                        lastName: document.getElementById('req-lastName').value.trim(),
                        taxId: document.getElementById('req-taxId').value.trim(),
                        birthDate: document.getElementById('req-birthDate').value,
                        idNumber: document.getElementById('req-idNumber').value.trim(),
                        idAuthority: document.getElementById('req-idAuthority').value.trim(),
                        idDate: document.getElementById('req-idDate').value,
                        idExpiry: document.getElementById('req-idExpiry').value,
                        address: document.getElementById('req-address').value.trim(),
                        phone: document.getElementById('req-phone').value.trim(),
                        job: document.getElementById('req-job').value === 'custom' ? document.getElementById('req-custom-job').value.trim() : document.getElementById('req-job').value,
                        income: parseFormattedNumber(document.getElementById('req-income').value),
                        status: 'pending',
                        dataVerified: false,
                        requestDate: TimeSim.getNow().toISOString()
                    };

                    // Ειδοποίηση στον υπάλληλο
                    const adminIdx = users.findIndex(a => a.id === user.assignedAdminId);
                    if (adminIdx !== -1) {
                        if (!users[adminIdx].notifications) users[adminIdx].notifications = [];
                        users[adminIdx].notifications.push({
                            id: TimeSim.getNow().getTime() + 1,
                            message: `ΝΕΟ ΑΙΤΗΜΑ: Ο πελάτης ${user.firstName} ${user.lastName} (${user.clientCode || user.taxId}) ζήτησε επικαιροποίηση στοιχείων.`,
                            type: 'normal',
                            date: TimeSim.getNow().toISOString(),
                            read: false
                        });
                    }

                    // --- Περιορισμοί Εγγραφής ---
                    // 1. ΑΦΜ (9 ψηφία)
                    if (!/^\d{9}$/.test(reqData.taxId)) return alert('Το ΑΦΜ πρέπει να έχει ακριβώς 9 ψηφία.');

                    // 2. Τηλέφωνο (10 ψηφία)
                    if (!/^\d{10}$/.test(reqData.phone)) return alert('Το τηλέφωνο πρέπει να έχει ακριβώς 10 ψηφία.');
                    
                    // 3. Αριθμός Εγγράφου (έως 9 χαρακτήρες)
                    if (!/^[A-ZΑ-Ω0-9]{1,9}$/.test(reqData.idNumber)) {
                        return alert('Ο αριθμός εγγράφου πρέπει να έχει έως 9 χαρακτήρες (γράμματα ή νούμερα).');
                    }

                    // 4. Ημερομηνίες (πλήρης μορφή)
                    if (reqData.idDate.length < 10 || reqData.idExpiry.length < 10 || reqData.birthDate.length < 10) {
                        return alert('Παρακαλώ συμπληρώστε πλήρως όλες τις ημερομηνίες (ηη-μμ-εεεε).');
                    }

                    users[uIdx].pendingProfileUpdate = reqData;
                    DB.saveUsers(users);
                    alert('Το αίτημα τροποποίησης στάλθηκε επιτυχώς και θα ελεγχθεί από την τράπεζα.');
                    requestModal.style.display = 'none';
                    renderUserDashboard(users[uIdx]);
                }
            };
        }

        const clearBtn = document.getElementById('clear-notifs-btn');
        if (clearBtn) {
            clearBtn.onclick = () => {
                const users = DB.getUsers();
                const idx = users.findIndex(u => u.id === user.id);
                if (idx !== -1) { 
                    users[idx].notifications = []; 
                    DB.saveUsers(users); 
                    DB.setCurrentUser(users[idx]);
                    renderUserDashboard(users[idx]); 
                }
            };
        }

        const readAllBtn = document.getElementById('read-all-notifs-btn');
        if (readAllBtn) {
            readAllBtn.onclick = () => {
                const users = DB.getUsers();
                const idx = users.findIndex(u => u.id === user.id);
                if (idx !== -1) {
                    users[idx].notifications.forEach(n => n.read = true);
                    DB.saveUsers(users);
                    DB.setCurrentUser(users[idx]);
                    renderUserDashboard(users[idx]);
                }
            };
        }

        const adminClearBtn = document.getElementById('admin-clear-notifs-btn');
        if (adminClearBtn) {
            adminClearBtn.onclick = () => {
                const users = DB.getUsers();
                const currentAdmin = DB.getCurrentUser();
                const idx = users.findIndex(u => u.id === currentAdmin.id);
                if (idx !== -1) { 
                    users[idx].notifications = []; 
                    DB.saveUsers(users); 
                    DB.setCurrentUser(users[idx]);
                    renderAdminDashboard(); 
                }
            };
        }

        const adminReadAllBtn = document.getElementById('admin-read-all-notifs-btn');
        if (adminReadAllBtn) {
            adminReadAllBtn.onclick = () => {
                const users = DB.getUsers();
                const currentAdmin = DB.getCurrentUser();
                const idx = users.findIndex(u => u.id === currentAdmin.id);
                if (idx !== -1) {
                    users[idx].notifications.forEach(n => n.read = true);
                    DB.saveUsers(users);
                    DB.setCurrentUser(users[idx]);
                    renderAdminDashboard();
                }
            };
        }
    }

    // Ενημέρωση προφίλ υπαλλήλου (admin)
    function initAdminProfile(admin) {
        const form = document.getElementById('edit-admin-profile-form');
        if (!form) return;
        document.getElementById('admin-firstName').value = admin.firstName || '';
        document.getElementById('admin-lastName').value = admin.lastName || '';
        document.getElementById('admin-specialty').value = admin.specialty || '';
        form.onsubmit = (e) => {
            e.preventDefault();
            const users = DB.getUsers();
            const idx = users.findIndex(u => u.id === admin.id);
            if (idx !== -1) {
                users[idx].firstName = document.getElementById('admin-firstName').value;
                users[idx].lastName = document.getElementById('admin-lastName').value;
                users[idx].specialty = document.getElementById('admin-specialty').value;
                DB.saveUsers(users); alert('Το προφίλ ενημερώθηκε!');
            }
        };
        const resetBtn = document.getElementById('reset-system-btn');
        if (resetBtn) { resetBtn.onclick = () => { if (confirm('Διαγραφή όλων των δεδομένων;')) { localStorage.clear(); sessionStorage.clear(); window.location.href = 'index.html'; } }; }
    }

    const forms = { login: document.getElementById('login-form'), register: document.getElementById('register-form'), loan: document.getElementById('loan-request-form') };
    const loanModal = document.getElementById('loan-modal');
    const planModal = document.getElementById('plan-modal');
    const rejectionModal = document.getElementById('rejection-modal');

    // Αναδρομολόγηση στο σωστό dashboard βάσει ρόλου
    function routeToDashboard(user) { if (user.role === 'admin') window.location.href = 'admin.html'; else window.location.href = 'user.html'; }

    const showRegister = document.getElementById('show-register'), showLogin = document.getElementById('show-login'), loginSection = document.getElementById('login-section'), registerSection = document.getElementById('register-section');
    if (showRegister) showRegister.onclick = (e) => { e.preventDefault(); loginSection.classList.add('hide'); registerSection.classList.remove('hide'); };
    if (showLogin) showLogin.onclick = (e) => { e.preventDefault(); registerSection.classList.add('hide'); loginSection.classList.remove('hide'); };

    let currentRole = 'user';

    // Εμφάνιση της φόρμας ταυτοποίησης (Login/Register) για συγκεκριμένο ρόλο
    window.showAuth = (role) => {
        const landing = document.getElementById('landing-view');
        const auth = document.getElementById('auth-view');
        if (landing) landing.classList.remove('active');
        if (auth) auth.classList.add('active');
        if (role) setRole(role);
    };

    // Εναλλαγή πεδίων φόρμας βάσει του επιλεγμένου ρόλου (Πελάτης vs Υπάλληλος)
    function setRole(role) {
        currentRole = role;
        
        const loginSubtitle = document.getElementById('login-subtitle');
        const regSubtitle = document.getElementById('register-subtitle');
        const userGroup = document.querySelector('.user-field');
        const adminGroup = document.querySelector('.admin-field');

        if (role === 'admin') {
            if (loginSubtitle) loginSubtitle.textContent = 'Είσοδος Υπαλλήλου';
            if (regSubtitle) regSubtitle.textContent = 'Εγγραφή Νέου Υπαλλήλου';
            
            if (userGroup) {
                userGroup.classList.add('hide');
                userGroup.querySelectorAll('input, select').forEach(f => {
                    if (f.required) f.setAttribute('data-was-required', 'true');
                    f.required = false;
                    f.disabled = true;
                });
            }
            if (adminGroup) {
                adminGroup.classList.remove('hide');
                adminGroup.querySelectorAll('input, select').forEach(f => {
                    f.disabled = false;
                    if (f.getAttribute('data-admin-required') === 'true' || f.id === 'reg-specialty') f.required = true;
                });
            }
        } else {
            if (loginSubtitle) loginSubtitle.textContent = 'Είσοδος Πελάτη';
            if (regSubtitle) regSubtitle.textContent = 'Δημιουργία Λογαριασμού Πελάτη';
            
            if (adminGroup) {
                adminGroup.classList.add('hide');
                adminGroup.querySelectorAll('input, select').forEach(f => {
                    f.required = false;
                    f.disabled = true;
                });
            }
            if (userGroup) {
                userGroup.classList.remove('hide');
                userGroup.querySelectorAll('input, select').forEach(f => {
                    f.disabled = false;
                    if (f.getAttribute('data-was-required') === 'true') f.required = true;
                    // Ειδική περίπτωση για το income που δεν είναι required στο HTML αλλά το θέλουμε
                    if (f.id === 'reg-income') f.required = false; 
                });
            }
            
            // Φόρτωση λίστας υπαλλήλων (συμβούλων) για την εγγραφή πελάτη
            const bankerSelect = document.getElementById('reg-banker-select');
            if (bankerSelect) {
                const admins = DB.getUsers().filter(u => u.role === 'admin');
                bankerSelect.innerHTML = '<option value="">Επιλέξτε Σύμβουλο...</option>' + 
                    admins.map(a => `<option value="${a.id}">${a.firstName} ${a.lastName} (${a.specialty || 'Τραπεζικός'})</option>`).join('');
            }

            // Διαχείριση πεδίου επαγγέλματος (Επιλογή "Άλλο...")
            const jobSelect = document.getElementById('reg-job');
            const customJobGroup = document.getElementById('custom-job-group');
            if (jobSelect) {
                jobSelect.onchange = () => {
                    if (jobSelect.value === 'custom') customJobGroup.classList.remove('hide');
                    else customJobGroup.classList.add('hide');
                };
            }
        }

        // Ενημέρωση χρωμάτων κουμπιών βάσει ρόλου
        const authButtons = document.querySelectorAll('#auth-view button.btn');
        authButtons.forEach(btn => {
            if (btn.classList.contains('btn-text')) return;
            if (role === 'admin') {
                btn.classList.remove('btn-primary');
                btn.classList.add('btn-secondary');
            } else {
                btn.classList.remove('btn-secondary');
                btn.classList.add('btn-primary');
            }
        });
    }

    // Διαδικασία Σύνδεσης (Login)
    if (forms.login) {
        forms.login.onsubmit = (e) => {
            e.preventDefault();
            const btn = forms.login.querySelector('button');
            const errorDiv = document.getElementById('login-error');
            const errorMsg = errorDiv.querySelector('.msg');
            
            const originalBtnText = btn.innerHTML;
            btn.innerHTML = '<span class="spinner"></span> Παρακαλώ περιμένετε...';
            btn.disabled = true;
            errorDiv.style.display = 'none';

            // Προσομοίωση καθυστέρησης δικτύου για καλύτερο UX
            setTimeout(() => {
                const uInput = document.getElementById('login-username').value, pass = document.getElementById('login-password').value;
                const user = DB.getUsers().find(u => (u.username === uInput || u.email === uInput) && u.password === pass);
                
                if (user) {
                    // Έλεγχος αν ο ρόλος του χρήστη ταιριάζει με την επιλογή
                    if (user.role !== currentRole) {
                        errorMsg.textContent = 'Ο λογαριασμός σας δεν αντιστοιχεί στον επιλεγμένο ρόλο.';
                        errorDiv.style.display = 'flex';
                        btn.innerHTML = originalBtnText;
                        btn.disabled = false;
                        return;
                    }
                    DB.setCurrentUser(user);
                    routeToDashboard(user);
                } else {
                    errorMsg.textContent = 'Λάθος στοιχεία. Ελέγξτε το username και τον κωδικό σας.';
                    errorDiv.style.display = 'flex';
                    btn.innerHTML = originalBtnText;
                    btn.disabled = false;
                }
            }, 800);
        };
    }

    // Διαδικασία Εγγραφής (Registration)
    if (forms.register) {
        forms.register.onsubmit = (e) => {
            e.preventDefault();
            const emailVal = document.getElementById('reg-email').value.trim();
            const newUser = { 
                id: TimeSim.getNow().getTime().toString(), 
                registrationDate: TimeSim.getNow().toISOString(),
                clientCode: 'PB-' + Math.floor(10000 + Math.random() * 90000).toString(),
                firstName: document.getElementById('reg-firstName').value, 
                lastName: document.getElementById('reg-lastName').value, 
                email: emailVal === '' ? '-' : emailVal, 
                taxId: document.getElementById('reg-taxId').value, 
                username: document.getElementById('reg-username').value, 
                password: document.getElementById('reg-password').value, 
                role: currentRole, 
                notifications: [] 
            };
            
            // Πρόσθετα πεδία για πελάτες
            if (currentRole === 'user') {
                newUser.idType = document.getElementById('reg-idType').value;
                newUser.idNumber = document.getElementById('reg-idNumber').value; 
                newUser.idDate = document.getElementById('reg-idDate').value;
                newUser.idExpiry = document.getElementById('reg-idExpiry').value;
                newUser.idAuthority = document.getElementById('reg-idAuthority').value; 
                
                // Συνένωση πεδίων διεύθυνσης
                newUser.address = `${document.getElementById('reg-address-street').value}, ${document.getElementById('reg-address-number').value}, ${document.getElementById('reg-address-area').value}, ${document.getElementById('reg-address-prefecture').value}, ${document.getElementById('reg-address-zip').value}`;
                
                newUser.phone = document.getElementById('reg-user-phone').value;
                newUser.birthDate = document.getElementById('reg-birthDate').value;
                newUser.income = parseFormattedNumber(document.getElementById('reg-income').value || 0); 
                const jobVal = document.getElementById('reg-job').value;
                newUser.job = jobVal === 'custom' ? document.getElementById('reg-custom-job').value : jobVal; 
                newUser.assignedAdminId = document.getElementById('reg-banker-select').value;
                newUser.signature = document.getElementById('reg-signature').value;

                // --- Επικύρωση Στοιχείων ---
                
                // 1. ΑΦΜ (9 ψηφία)
                if (!/^\d{9}$/.test(newUser.taxId)) return alert('Το ΑΦΜ πρέπει να έχει ακριβώς 9 ψηφία.');

                // 2. Τηλέφωνο (10 ψηφία)
                if (!/^\d{10}$/.test(newUser.phone)) return alert('Το τηλέφωνο πρέπει να έχει ακριβώς 10 ψηφία.');

                // 3. Αριθμός Ταυτότητας (Γράμματα & Νούμερα έως 9)
                if (newUser.idType === 'identity' && !/^[A-ZΑ-Ω0-9]{1,9}$/.test(newUser.idNumber)) {
                    return alert('Ο αριθμός ταυτότητας πρέπει να έχει έως 9 χαρακτήρες (γράμματα ή νούμερα).');
                }

                // 4. Username & Password (Λατινικά & Νούμερα)
                const alphaNumRegex = /^[a-zA-Z0-9]+$/;
                if (!alphaNumRegex.test(newUser.username)) return alert('Το username πρέπει να περιέχει μόνο λατινικούς χαρακτήρες και αριθμούς.');
                if (!alphaNumRegex.test(newUser.password)) return alert('Ο κωδικός πρέπει να περιέχει μόνο λατινικούς χαρακτήρες και αριθμούς.');

                // 5. Ψηφιακή Υπογραφή (3 προσπάθειες)
                const expectedSignature = (newUser.firstName + ' ' + newUser.lastName).toUpperCase();
                if (newUser.signature.toUpperCase() !== expectedSignature) {
                    signatureAttempts++;
                    if (signatureAttempts >= 3) {
                        alert('Η ψηφιακή υπογραφή είναι λανθασμένη. Η αίτηση εγγραφής απορρίπτεται οριστικά.');
                        signatureAttempts = 0;
                        location.reload();
                        return;
                    }
                    return alert(`Λανθασμένη ψηφιακή υπογραφή (Πρέπει να είναι: ${expectedSignature}). Απομένουν ${3 - signatureAttempts} προσπάθειες.`);
                }
                signatureAttempts = 0; // Reset αν πετύχει

            } else {
                // Πρόσθετα πεδία για υπαλλήλους
                newUser.phone = document.getElementById('reg-phone').value;
                newUser.specialty = document.getElementById('reg-specialty').value;
                newUser.idType = document.getElementById('reg-admin-idType').value;
                newUser.idNumber = document.getElementById('reg-admin-idNumber').value;
                newUser.idDate = document.getElementById('reg-admin-idDate').value;
                newUser.idExpiry = document.getElementById('reg-admin-idExpiry').value;
                newUser.idAuthority = document.getElementById('reg-admin-idAuthority').value;
                newUser.address = `${document.getElementById('reg-admin-address-street').value}, ${document.getElementById('reg-admin-address-number').value}, ${document.getElementById('reg-admin-address-area').value}, ${document.getElementById('reg-admin-address-prefecture').value}, ${document.getElementById('reg-admin-address-zip').value}`;
                newUser.birthDate = document.getElementById('reg-admin-birthDate').value;
                newUser.income = parseFormattedNumber(document.getElementById('reg-admin-income').value || 0);
                newUser.signature = document.getElementById('reg-admin-signature').value;

                // --- Επικύρωση Στοιχείων Υπαλλήλου ---
                if (!/^\d{9}$/.test(newUser.taxId)) return alert('Το ΑΦΜ πρέπει να έχει ακριβώς 9 ψηφία.');
                if (!/^\d{10}$/.test(newUser.phone)) return alert('Το τηλέφωνο πρέπει να έχει ακριβώς 10 ψηφία.');

                // Ψηφιακή Υπογραφή (3 προσπάθειες)
                const expectedSig = (newUser.firstName + ' ' + newUser.lastName).toUpperCase();
                if (newUser.signature.toUpperCase() !== expectedSig) {
                    signatureAttempts++;
                    if (signatureAttempts >= 3) {
                        alert('Η ψηφιακή υπογραφή είναι λανθασμένη. Η αίτηση εγγραφής απορρίπτεται οριστικά.');
                        signatureAttempts = 0;
                        location.reload();
                        return;
                    }
                    return alert(`Λανθασμένη ψηφιακή υπογραφή (Πρέπει να είναι: ${expectedSig}). Απομένουν ${3 - signatureAttempts} προσπάθειες.`);
                }
                signatureAttempts = 0;
            }

            const users = DB.getUsers(); 
            if (users.find(u => u.email === newUser.email || u.username === newUser.username)) return alert('Το email ή το username χρησιμοποιείται ήδη.');
            
            users.push(newUser); 
            DB.saveUsers(users); 
            alert('Ο λογαριασμός δημιουργήθηκε επιτυχώς!');
            DB.setCurrentUser(newUser); 
            routeToDashboard(newUser);
        };
    }

    // Έξοδος (Logout)
    document.querySelectorAll('.logout-btn').forEach(btn => { btn.onclick = () => { sessionStorage.clear(); window.location.href = 'index.html'; }; });

    // Εκκαθάριση Συστήματος (Reset Data)
    const resetBtn = document.getElementById('reset-system-btn');
    if (resetBtn) {
        resetBtn.onclick = () => {
            const users = DB.getUsers();
            const loans = DB.getLoans();
            const teiresias = DB.getTeiresias();
            
            if (users.length === 0 && loans.length === 0 && teiresias.length === 0) {
                return alert('ℹ️ Το σύστημα είναι ήδη άδειο. Δεν βρέθηκαν δεδομένα προς διαγραφή.');
            }

            if (confirm(`⚠️ ΠΡΟΣΟΧΗ! Εντοπίστηκαν δεδομένα (${users.length} χρήστες, ${loans.length} αιτήσεις). Αυτή η ενέργεια θα τα διαγράψει ΟΡΙΣΤΙΚΑ. Είστε σίγουροι;`)) {
                localStorage.removeItem('pada_users');
                localStorage.removeItem('pada_loans');
                localStorage.removeItem('pada_teiresias');
                localStorage.removeItem('pada_current_user');
                sessionStorage.clear();
                alert('Το σύστημα εκκαθαρίστηκε επιτυχώς.');
                window.location.href = 'index.html';
            }
        };
    }

    // Σχεδίαση του Dashboard Πελάτη
    function renderUserDashboard(user) {
        const greeting = document.getElementById('user-greeting'); if (greeting) greeting.textContent = `Γεια σου, ${user.firstName}`;
        
        // Διαχείριση Ειδοποιήσεων
        const notifs = user.notifications || [];
        const unreadNotifs = notifs.filter(n => !n.read);
        const urgentUnread = unreadNotifs.filter(n => n.type === 'urgent');
        
        const notifArea = document.getElementById('user-notifications');
        const notifBadge = document.getElementById('notif-badge');
        const notifList = document.getElementById('notifications-list');

        // Εμφάνιση επειγουσών ειδοποιήσεων στην κορυφή
        if (notifArea) {
            if (urgentUnread.length > 0) {
                notifArea.classList.remove('hide');
                notifArea.innerHTML = urgentUnread.map(n => `
                    <div style="background: rgba(153, 27, 27, 0.1); border: 1px solid rgba(153, 27, 27, 0.2); border-radius: 20px; padding: 1.5rem; margin-bottom: 2rem; display: flex; align-items: flex-start; gap: 1.25rem; animation: modalSlideUp 0.4s ease;">
                        <span style="font-size: 1.75rem;">🚨</span>
                        <div style="flex: 1;">
                            <h4 style="color: #991b1b; margin-bottom: 0.5rem; font-weight: 700; letter-spacing: 0.05em;">ΕΠΕΙΓΟΥΣΑ ΕΙΔΟΠΟΙΗΣΗ</h4>
                            <p style="font-size: 1rem; color: #7f1d1d; line-height: 1.5; opacity: 0.9;">${n.message}</p>
                            <div style="margin-top: 0.75rem; display: flex; justify-content: space-between; align-items: center;">
                                <span style="opacity:0.6; font-size:0.8rem; font-weight: 600;">${new Date(n.date).toLocaleString('el-GR')}</span>
                                <button class="btn btn-text btn-small" style="color: #991b1b; padding: 0;" onclick="window.markNotifRead('${n.id}')">Σήμανση ως αναγνωσμένο</button>
                            </div>
                        </div>
                    </div>
                `).join('');
            } else { notifArea.classList.add('hide'); }
        }

        // Ενημέρωση αριθμού μη αναγνωσμένων ειδοποιήσεων
        if (notifBadge) {
            if (unreadNotifs.length > 0) { notifBadge.classList.remove('hide'); notifBadge.textContent = unreadNotifs.length; }
            else { notifBadge.classList.add('hide'); }
        }

        // Λίστα όλων των ειδοποιήσεων
        if (notifList) {
            notifList.innerHTML = notifs.length ? notifs.slice().reverse().map(n => `
                <div class="notif-item ${n.type} ${n.read ? 'read' : ''}">
                    <div class="notif-icon">${n.type === 'urgent' ? '🚨' : '📩'}</div>
                    <div class="notif-body">
                        <h4>${n.type === 'urgent' ? 'Επείγον Μήνυμα' : 'Ενημέρωση Τράπεζας'}</h4>
                        <p>${n.message}</p>
                        <span class="notif-time">${new Date(n.date).toLocaleString('el-GR')}</span>
                    </div>
                    <div style="display: flex; gap: 0.25rem; align-items: center;">
                        ${!n.read ? `<button class="btn btn-text btn-small mark-read-btn" onclick="window.markNotifRead('${n.id}')" title="Σήμανση ως αναγνωσμένο">✔</button>` : ''}
                        <button class="btn btn-text btn-small" style="color: var(--error);" onclick="window.deleteNotif('${n.id}')" title="Διαγραφή">🗑️</button>
                    </div>
                </div>
            `).join('') : '<p class="empty-state">Δεν υπάρχουν ειδοποιήσεις.</p>';
        }

        // Εμφάνιση Αιτήσεων Δανείων
        const container = document.getElementById('loan-list-container'), historyContainer = document.getElementById('history-list-container');
        if (!container || !historyContainer) return;
        const allLoans = DB.getLoans().filter(l => l.userId === user.id);
        
        // Λίστα Πληρωμών
        const paymentsList = document.getElementById('user-payments-list');
        if (paymentsList) {
            const approvedLoans = allLoans.filter(l => l.status === 'archived');
            paymentsList.innerHTML = approvedLoans.length ? approvedLoans.map(l => {
                const paid = l.paidInstallments || 0;
                const total = l.months;
                const remaining = total - paid;
                const baseInstallment = l.amount / total;
                const interestInstallment = baseInstallment * 0.1;
                const installmentAmount = baseInstallment + interestInstallment;
                
                let overdueCount = 0;
                const now = TimeSim.getNow();
                if (l.installments) {
                    l.installments.slice(paid).forEach(inst => {
                        if (new Date(inst.dueDate) < now) overdueCount++;
                    });
                } else if (l.approvalDate) {
                    const appDate = new Date(l.approvalDate);
                    overdueCount = ((now.getFullYear() - appDate.getFullYear()) * 12 + (now.getMonth() - appDate.getMonth())) - paid;
                }
                if (overdueCount < 0) overdueCount = 0;
                if (overdueCount > remaining) overdueCount = remaining;

                return `
                    <div class="card" style="margin-bottom: 1.5rem; background: rgba(255,255,255,0.4); border: 1px solid rgba(0,0,0,0.05); ${overdueCount > 0 ? 'border-left: 4px solid var(--error);' : ''}">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 1rem;">
                            <div>
                                <h4 style="color: var(--primary);">Δάνειο ${l.code}</h4>
                                <p style="font-size: 0.85rem; color: var(--text-muted);">Συνολικό Ποσό: ${formatCurrency(l.amount)} €</p>
                                <p style="font-size: 0.8rem; color: var(--text-muted); margin-top: 0.25rem;"><strong>Αιτιολογία:</strong> ${l.justification || '-'}</p>
                            </div>
                            <div style="text-align: right;">
                                <span class="status-badge ${paid === total ? 'approved' : 'pending'}">${paid === total ? 'ΕΞΟΦΛΗΜΕΝΟ' : 'ΕΝΕΡΓΟ'}</span>
                            </div>
                        </div>
                        <div class="progress-container" style="margin-bottom: 1.5rem;">
                            <div class="progress-track" style="height: 8px; background: #e2e8f0; border-radius: 4px; overflow: hidden; position: relative;">
                                <div style="width: ${(paid/total)*100}%; height: 100%; background: var(--success); transition: width 0.5s ease;"></div>
                            </div>
                            <div style="display: flex; justify-content: space-between; margin-top: 0.5rem; font-size: 0.75rem; font-weight: 700;">
                                <span>Πληρωμένες: ${paid}/${total} δόσεις</span>
                                ${overdueCount > 0 ? `<span style="color: var(--error);">⚠️ Ληξιπρόθεσμες: ${overdueCount} (${formatCurrency(overdueCount * installmentAmount)} €)</span>` : ''}
                                <span>Υπόλοιπο: ${formatCurrency(remaining * installmentAmount)} €</span>
                            </div>
                        </div>
                        ${paid < total ? `
                            <div style="display: flex; gap: 1.5rem; align-items: flex-end; flex-wrap: nowrap; border-top: 1px solid rgba(0,0,0,0.05); padding-top: 1.5rem;">
                                <div style="flex: 1; min-width: 120px;">
                                    <label style="font-size: 0.8rem; font-weight: 700; margin-bottom: 0.4rem; display: block; white-space: nowrap;">Ποσό Δόσης: ${formatCurrency(installmentAmount)} €</label>
                                    <select id="pay-count-${l.id}" style="padding: 0.5rem; border-radius: 10px; width: 100%; border: 1px solid rgba(0,0,0,0.1); background: white;">
                                        ${overdueCount > 0 ? `<option value="${overdueCount}" style="color: var(--error); font-weight: bold;">🔴 Εξόφληση Ληξιπρόθεσμων (${overdueCount} δόσεις)</option>` : ''}
                                        ${Array.from({length: Math.min(6, remaining)}, (_, i) => `<option value="${i+1}">${i+1} ${i === 0 ? 'δόση' : 'δόσεις'}</option>`).join('')}
                                        ${remaining > 6 ? `<option value="${remaining}">Εξόφληση (Όλες)</option>` : ''}
                                    </select>
                                </div>
                                <div style="display: flex; gap: 0.75rem; align-items: center; flex-shrink: 0;">
                                    <button class="btn btn-primary btn-small" style="width: auto; padding: 0.6rem 1.5rem;" onclick="window.payInstallments('${l.id}')">Πληρωμή Τώρα</button>
                                    <button class="btn btn-text btn-small" style="color: var(--primary); font-weight: 700; padding: 0; display: flex; align-items: center; gap: 0.3rem;" onclick="window.viewReceiptArchive('${l.id}')">📂 Αρχείο</button>
                                </div>
                            </div>
                        ` : (l.acknowledgedPayoff ? `
                            <div style="display: flex; gap: 0.5rem; flex-direction: column;">
                                <button class="btn btn-outline btn-small" style="width: 100%;" onclick="window.viewPayoffCertificate('${l.id}')">📜 Βεβαίωση Εξόφλησης (PDF)</button>
                                <button class="btn btn-text btn-small" style="width: 100%; color: var(--primary); font-weight: 700;" onclick="window.viewReceiptArchive('${l.id}')">📁 Αρχείο Αποδείξεων</button>
                            </div>
                        ` : `
                            <p style="text-align: center; font-size: 0.85rem; font-style: italic; color: var(--text-muted);">Αναμονή επιβεβαίωσης από την τράπεζα...</p>
                        `)}
                    </div>
                `;
            }).join('') : '<p class="empty-state">Δεν υπάρχουν εγκεκριμένα δάνεια για πληρωμή.</p>';
        }
        const active = allLoans.filter(l => (l.status !== 'archived' && l.status !== 'finalized_rejected') || (l.status === 'archived' && (l.paidInstallments || 0) < l.months)), history = allLoans.filter(l => l.status === 'finalized_rejected' || (l.status === 'archived' && (l.paidInstallments || 0) === l.months));
        
        // Συνάρτηση για τη δημιουργία κάρτας δανείου
        const renderCard = (l) => {
            const displayStatus = (l.status === 'archived' && (l.paidInstallments || 0) === l.months) ? 'Εξοφλήθηκε' : translateStatus(l.status, true);
            const statusClass = (l.status === 'rejected' || l.status === 'pre-approved') ? 'pending' : (l.status === 'returned' ? 'error' : l.status);
            return `<div class="loan-card-item"><div class="loan-card-header"><div><h4 style="margin-bottom:0.3rem;">${l.type === 'consumer' ? 'Καταναλωτικό' : 'Επενδυτικό'}</h4><p class="text-muted">Ποσό: <strong>${formatCurrency(l.amount)} €</strong></p><p style="font-size:0.75rem; color:var(--text-muted);">Αιτιολογία: ${l.justification || '-'}</p></div><div class="status-badge ${statusClass}">${displayStatus}</div></div>${renderProgressBar(l)}<div class="loan-card-footer" style="display:flex; flex-direction:column; gap:0.5rem;">${(l.status === 'finalized_rejected' && l.rejectionReason) ? `<p class="text-error" style="font-size:0.85rem;"><strong>Αιτιολογία Απόρριψης:</strong> ${l.rejectionReason}</p>` : ''}${l.status === 'returned' ? `<p class="text-error" style="font-size:0.85rem;">Το Τηλέφωνο ή η Ψηφιακή Υπογραφή δεν ταυτίζεται με το προφίλ σας. (Προσπάθειες: ${l.correctionAttempts || 0}/3)</p><button class="btn btn-outline btn-small" onclick="window.editLoan('${l.id}')">✏️ Διόρθωση Αίτησης</button>` : ''}${l.status === 'archived' ? `<button class="btn btn-outline btn-small" onclick="window.viewPlan('${l.id}')">Πλάνο Δόσεων</button>${((l.paidInstallments || 0) === l.months && l.acknowledgedPayoff) ? `<button class="btn btn-outline btn-small" style="width: 100%; border-color: var(--success); color: var(--success); font-weight: bold;" onclick="window.viewPayoffCertificate('${l.id}')">📜 Βεβαίωση Εξόφλησης (PDF)</button>` : ''}<button class="btn btn-text btn-small" style="color:var(--primary); font-weight:700;" onclick="window.viewReceiptArchive('${l.id}')">📂 Αρχείο Αποδείξεων</button>` : ''}</div></div>`;
        };
        container.innerHTML = active.length ? active.reverse().map(renderCard).join('') : '<div class="empty-state">Καμία ενεργή αίτηση.</div>';
        historyContainer.innerHTML = history.length ? history.reverse().map(renderCard).join('') : '<div class="empty-state">Κενό ιστορικό.</div>';
    }

    // Σήμανση ειδοποίησης ως αναγνωσμένη
    window.markNotifRead = (notifId) => {
        // Direct REST call to immediately update read status in SQL database
        fetch(`${API_BASE}/notifications.php?id=${notifId}`, { method: 'PUT' }).catch(e => console.error(e));

        const currentUser = DB.getCurrentUser();
        if (currentUser) {
            if (!currentUser.notifications) currentUser.notifications = [];
            const nIdx = currentUser.notifications.findIndex(n => n.id.toString() === notifId.toString());
            if (nIdx !== -1) {
                currentUser.notifications[nIdx].read = true;
                DB.setCurrentUser(currentUser);
            }
        }

        const users = DB.getUsers();
        const idx = users.findIndex(u => u.id.toString() === currentUser.id.toString());
        if (idx !== -1) {
            const nIdx = users[idx].notifications.findIndex(n => n.id.toString() === notifId.toString());
            if (nIdx !== -1) {
                users[idx].notifications[nIdx].read = true;
                DB.saveUsers(users);
                if (users[idx].role === 'admin') renderAdminDashboard();
                else renderUserDashboard(users[idx]);
            }
        }
    };

    // Σχεδίαση της μπάρας προόδου για κάθε αίτηση δανείου (Πελάτης)
    function renderProgressBar(l) {
        const stages = [
            { id: 'received', label: 'Λήψη Αίτησης' },
            { id: 'verification', label: 'Επαλήθευση Στοιχείων' },
            { id: 'teiresias', label: 'Έλεγχος Τειρεσία' },
            { id: 'decision', label: 'Τελική Απόφαση' }
        ];

        let idx = 1; // Προεπιλογή: Λήψη ΟΚ, Επαλήθευση Ενεργή
        if (l.dataVerified) idx = 2; // Επαλήθευση ΟΚ, Τειρεσίας Ενεργός
        if (l.teiresiasClean) idx = 3; // Τειρεσίας ΟΚ, Απόφαση Ενεργή
        if (l.status === 'archived' || l.status === 'finalized_rejected') idx = 4; // Όλα Ολοκληρώθηκαν

        return `<div class="progress-container"><div class="progress-track">${stages.map((s, i) => {
            let status = '';
            if (i < idx) status = 'completed';
            if (i === idx) status = 'active';
            if (idx === 4) status = 'completed'; // Αν τελείωσε η απόφαση, όλα πράσινα
            return `<div class="progress-step ${status}"></div>`;
        }).join('')}</div><div class="progress-labels">${stages.map((s, i) => {
            let activeClass = (i === idx && idx < 4) || (i === 3 && idx === 4) ? 'active' : '';
            return `<div class="progress-label ${activeClass}">${s.label}</div>`;
        }).join('')}</div></div>`;
    }

    window.currentEditingLoanId = null;
    
    window.editLoan = (id) => {
        const l = DB.getLoans().find(x => x.id === id);
        if (!l) return;
        window.currentEditingLoanId = id;
        const loanModal = document.getElementById('loan-modal');
        if (loanModal) {
            loanModal.style.display = 'flex';
            document.getElementById('loan-amount').value = l.amount;
            document.getElementById('loan-months').value = l.months;
            document.getElementById('loan-justification').value = l.justification;
            const select = document.getElementById('banker-select');
            if (select) select.innerHTML = DB.getUsers().filter(u => u.role === 'admin').map(a => `<option value="${a.id}">${a.firstName} ${a.lastName} (${a.specialty || 'Τραπεζικός'})</option>`).join('');
            if (select) select.value = l.assignedAdminId;
            
            const user = DB.getCurrentUser();
            if (user) {
                const firstNameField = document.getElementById('loan-firstName');
                const lastNameField = document.getElementById('loan-lastName');
                const taxIdField = document.getElementById('loan-taxId');
                const addressField = document.getElementById('loan-address');
                const jobField = document.getElementById('loan-job');
                const incomeField = document.getElementById('loan-income');
                const idTypeField = document.getElementById('loan-idType');
                const idNumberField = document.getElementById('loan-idNumber');
                const idDateField = document.getElementById('loan-idDate');
                const idExpiryField = document.getElementById('loan-idExpiry');
                const idAuthorityField = document.getElementById('loan-idAuthority');
                const birthDateField = document.getElementById('loan-birthDate');
                
                if (firstNameField) firstNameField.value = user.firstName || '';
                if (lastNameField) lastNameField.value = user.lastName || '';
                if (taxIdField) taxIdField.value = user.taxId || '';
                if (addressField) addressField.value = user.address || '';
                if (jobField) jobField.value = user.job || '';
                if (incomeField) incomeField.value = formatCurrency(user.income || 0);
                if (idTypeField) idTypeField.value = user.idType || 'identity';
                if (idNumberField) idNumberField.value = user.idNumber || '';
                if (idDateField) idDateField.value = user.idDate || '';
                if (idExpiryField) idExpiryField.value = user.idExpiry || '';
                if (idAuthorityField) idAuthorityField.value = user.idAuthority || '';
                if (birthDateField) birthDateField.value = user.birthDate || '';
                
                const phoneField = document.getElementById('loan-phone');
                const signatureField = document.getElementById('loan-signature');
                if (phoneField) phoneField.value = l.phone || '';
                if (signatureField) signatureField.value = l.signature || '';
            }
        }
    };

    // Άνοιγμα Modal για νέα αίτηση δανείου
    const startLoanBtn = document.getElementById('start-loan-btn');
    if (startLoanBtn) {
        startLoanBtn.onclick = () => {
            window.currentEditingLoanId = null; // Clear edit mode
            if (loanModal) {
                loanModal.style.display = 'flex';
                // Φόρτωση λίστας συμβούλων (admin) στο select
                const select = document.getElementById('banker-select');
                if (select) select.innerHTML = DB.getUsers().filter(u => u.role === 'admin').map(a => `<option value="${a.id}">${a.firstName} ${a.lastName} (${a.specialty || 'Τραπεζικός'})</option>`).join('');
                
                // Prefill user details in loan form
                const user = DB.getCurrentUser();
                if (user) {
                    const firstNameField = document.getElementById('loan-firstName');
                    const lastNameField = document.getElementById('loan-lastName');
                    const taxIdField = document.getElementById('loan-taxId');
                    const phoneField = document.getElementById('loan-phone');
                    const addressField = document.getElementById('loan-address');
                    const jobField = document.getElementById('loan-job');
                    const incomeField = document.getElementById('loan-income');
                    const idTypeField = document.getElementById('loan-idType');
                    const idNumberField = document.getElementById('loan-idNumber');
                    const idDateField = document.getElementById('loan-idDate');
                    const idExpiryField = document.getElementById('loan-idExpiry');
                    const idAuthorityField = document.getElementById('loan-idAuthority');
                    const birthDateField = document.getElementById('loan-birthDate');
                    const signatureField = document.getElementById('loan-signature');

                    if (firstNameField) firstNameField.value = user.firstName || '';
                    if (lastNameField) lastNameField.value = user.lastName || '';
                    if (taxIdField) taxIdField.value = user.taxId || '';
                    if (phoneField) phoneField.value = ''; // Αδειάζουμε για χειροκίνητη συμπλήρωση
                    if (addressField) addressField.value = user.address || '';
                    if (jobField) jobField.value = user.job || '';
                    if (incomeField) incomeField.value = formatCurrency(user.income || 0);
                    if (idTypeField) idTypeField.value = user.idType || 'identity';
                    if (idNumberField) idNumberField.value = user.idNumber || '';
                    if (idDateField) idDateField.value = user.idDate || '';
                    if (idExpiryField) idExpiryField.value = user.idExpiry || '';
                    if (idAuthorityField) idAuthorityField.value = user.idAuthority || '';
                    if (birthDateField) birthDateField.value = user.birthDate || '';
                    if (signatureField) signatureField.value = ''; // Αδειάζουμε για χειροκίνητη συμπλήρωση
                }
            }
        };
    }

    // Εναλλαγή τύπου δανείου (Καταναλωτικό / Επενδυτικό)
    document.querySelectorAll('.type-btn').forEach(btn => {
        btn.onclick = () => {
            document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active')); btn.classList.add('active');
            const hint = document.getElementById('amount-hint'), input = document.getElementById('loan-amount');
            if (btn.dataset.type === 'consumer') { hint.textContent = '1.000€ - 10.000€'; input.min = 1000; input.max = 10000; }
            else { hint.textContent = '≥ 10.000€'; input.min = 10000; input.max = 1000000; }
        };
    });

    // Υποβολή νέας αίτησης δανείου
    if (forms.loan) {
        forms.loan.onsubmit = (e) => {
            e.preventDefault(); const user = DB.getCurrentUser(), amount = parseFormattedNumber(document.getElementById('loan-amount').value), type = document.querySelector('.type-btn.active').dataset.type;
            
            if (window.currentEditingLoanId) {
                const loans = DB.getLoans();
                const l = loans.find(x => x.id === window.currentEditingLoanId);
                if (l) {
                    l.amount = amount;
                    l.months = parseInt(document.getElementById('loan-months').value);
                    l.justification = document.getElementById('loan-justification').value;
                    l.phone = document.getElementById('loan-phone').value;
                    l.signature = document.getElementById('loan-signature').value;
                    l.assignedAdminId = user.assignedAdminId || (document.getElementById('banker-select') ? document.getElementById('banker-select').value : l.assignedAdminId);
                    l.status = 'pending';
                    l.dataVerified = false;
                    DB.saveLoans(loans);
                    
                    alert('Η διόρθωση υποβλήθηκε επιτυχώς! Η αίτησή σας είναι ξανά σε αναμονή.');
                    const loanModal = document.getElementById('loan-modal');
                    if (loanModal) loanModal.style.display = 'none'; 
                    renderUserDashboard(DB.getUsers().find(u => u.id === user.id));
                }
                window.currentEditingLoanId = null;
                return;
            }
            
            // Υπολογισμός ρίσκου (PD/LGD) - Απλουστευμένο μοντέλο για την άσκηση
            const pd = Math.min(0.99, (amount / (parseFormattedNumber(user.income) * 5)) * 0.5), lgd = type === 'consumer' ? 0.45 : 0.25;
            const newLoan = { 
                id: 'L' + TimeSim.getNow().getTime(), 
                code: Math.floor(100000 + Math.random() * 900000).toString(), 
                userId: user.id, 
                userCode: user.clientCode || 'PB-TEMP',
                userTaxId: user.taxId, 
                amount, 
                months: parseInt(document.getElementById('loan-months').value), 
                type, 
                justification: document.getElementById('loan-justification').value,
                pd, lgd, el: pd * lgd * amount, 
                status: 'pending', 
                date: TimeSim.getNow().toISOString(), 
                assignedAdminId: user.assignedAdminId || (document.getElementById('banker-select') ? document.getElementById('banker-select').value : ''),
                
                // Details filled in during the loan application
                firstName: document.getElementById('loan-firstName').value,
                lastName: document.getElementById('loan-lastName').value,
                taxId: document.getElementById('loan-taxId').value,
                phone: document.getElementById('loan-phone').value,
                address: document.getElementById('loan-address').value,
                job: document.getElementById('loan-job').value,
                income: parseFormattedNumber(document.getElementById('loan-income').value || 0),
                idType: document.getElementById('loan-idType').value,
                idNumber: document.getElementById('loan-idNumber').value,
                idDate: document.getElementById('loan-idDate').value,
                idExpiry: document.getElementById('loan-idExpiry').value,
                idAuthority: document.getElementById('loan-idAuthority').value,
                birthDate: document.getElementById('loan-birthDate').value,
                signature: document.getElementById('loan-signature').value
            };
            const loans = DB.getLoans(); loans.push(newLoan); DB.saveLoans(loans); 
            
            // Ειδοποίηση στον υπάλληλο
            const allUsers = DB.getUsers();
            const adminIdx = allUsers.findIndex(u => u.id === newLoan.assignedAdminId);
            if (adminIdx !== -1) {
                if (!allUsers[adminIdx].notifications) allUsers[adminIdx].notifications = [];
                allUsers[adminIdx].notifications.push({
                    id: TimeSim.getNow().getTime(),
                    message: `ΝΕΟ ΔΑΝΕΙΟ: Ο πελάτης ${user.firstName} ${user.lastName} (${user.clientCode || user.taxId}) υπέβαλε αίτηση για ${formatCurrency(amount)} €.`,
                    type: 'normal',
                    date: TimeSim.getNow().toISOString(),
                    read: false
                });
                DB.saveUsers(allUsers);
            }
            
            loanModal.style.display = 'none'; 
            renderUserDashboard(DB.getUsers().find(u => u.id === user.id));
        };
    }

    // Σχεδίαση του Dashboard Υπαλλήλου (Admin)
    function renderAdminDashboard() {
        const pendingBody = document.getElementById('admin-loans-body'), historyBody = document.getElementById('admin-history-body'), currentUser = DB.getCurrentUser();
        if (!pendingBody || !historyBody || !currentUser) return;
        
        // Ενημέρωση χαιρετισμού
        const greeting = document.getElementById('admin-greeting');
        if (greeting) greeting.textContent = `Γεια σου, ${currentUser.firstName}`;

        // Ενημέρωση Badges στις καρτέλες βάσει ΠΡΑΓΜΑΤΙΚΩΝ δεδομένων (όχι μόνο ειδοποιήσεων)
        const profileBadge = document.getElementById('admin-profile-badge');
        if (profileBadge) {
            const pendingProfileCount = DB.getUsers().filter(u => u.pendingProfileUpdate && u.assignedAdminId === currentUser.id).length;
            profileBadge.textContent = pendingProfileCount;
            if (pendingProfileCount > 0) {
                profileBadge.classList.remove('hide');
                profileBadge.style.display = 'inline-flex';
            } else {
                profileBadge.classList.add('hide');
                profileBadge.style.display = 'none';
            }
        }

        const loanBadge = document.getElementById('admin-loan-badge');
        if (loanBadge) {
            const pendingLoanCount = DB.getLoans().filter(l => l.status === 'pending' && l.assignedAdminId === currentUser.id).length;
            loanBadge.textContent = pendingLoanCount;
            if (pendingLoanCount > 0) {
                loanBadge.classList.remove('hide');
                loanBadge.style.display = 'inline-flex';
            } else {
                loanBadge.classList.add('hide');
                loanBadge.style.display = 'none';
            }
        }

        // Φιλτράρισμα δανείων που έχουν ανατεθεί στον συγκεκριμένο υπάλληλο
        const myLoans = DB.getLoans().filter(l => l.assignedAdminId === currentUser.id);
        pendingBody.innerHTML = ''; historyBody.innerHTML = '';
        myLoans.forEach(l => {
            if (l.status !== 'archived' && l.status !== 'finalized_rejected') {
                const risk = getRiskLevel(l.pd * l.lgd), row = document.createElement('tr');
                let actionBtns = '';
                if (!l.dataVerified) {
                    actionBtns = `<button class="btn btn-outline btn-small" style="color:var(--primary);border-color:var(--primary);font-weight:700;" onclick="window.viewClientDetails('${l.id}')">🛡️ Αναμονή Επαλήθευσης</button>`;
                } else if (!l.teiresiasClean) {
                    actionBtns = `<button class="btn btn-outline btn-small" style="font-weight:700;" onclick="window.runTeiresiasCheck('${l.id}')">🔍 Επαλήθευση Τειρεσία</button>`;
                } else {
                    actionBtns = `${l.status === 'pending' ? `<button class="btn btn-primary btn-small" onclick="window.adminAction('${l.id}', 'pre-approved')">Προ-Έγκριση</button><button class="btn btn-danger btn-small" onclick="window.adminAction('${l.id}', 'rejected')">Απόρριψη</button>` : (l.status === 'pre-approved' || l.status === 'rejected') ? `<button class="btn btn-success btn-small" onclick="window.adminAction('${l.id}', 'archived')">Έγκριση</button><button class="btn btn-danger btn-small" onclick="window.adminAction('${l.id}', 'finalized_rejected')">Απόρριψη</button><button class="btn btn-outline btn-small" onclick="window.adminAction('${l.id}', 'pending')">Επεξεργασία</button>` : `<button class="btn btn-danger btn-small" onclick="window.adminAction('${l.id}', 'finalized_rejected')">Απόρριψη</button>`}`;
                }
                actionBtns += `<button class="btn btn-text btn-small" style="color:var(--error); margin-left: 0.5rem;" title="Διαγραφή Αίτησης" onclick="window.deleteLoan('${l.id}')">🗑️</button>`;
                               row.innerHTML = `<td><button class="btn btn-text btn-small" style="font-weight:bold;color:var(--primary);" onclick="window.viewClientDetails('${l.id}')">${l.code}</button></td><td>${l.userCode || 'PB-TEMP'}</td><td>${l.userTaxId}</td><td>${formatCurrency(l.amount)} €</td><td>${l.type === 'consumer' ? 'Καταναλωτικό' : 'Επενδυτικό'}</td><td class="${risk.class}"><strong>${risk.label}</strong><br><small style="color:var(--text-muted);font-weight:normal;display:block;margin-top:4px;">Πρόταση: ${risk.suggestion}</small></td><td><span class="status-badge ${l.status}">${translateStatus(l.status)}</span></td><td><div class="action-btns">${actionBtns}</div></td>`;
                pendingBody.appendChild(row);
            } else {
                // Εμφάνιση στο ιστορικό
                const row = document.createElement('tr');
                const overdueLoans = checkDebtStatus();
                const isOverdue = l.status === 'archived' && overdueLoans.some(o => o.id === l.id);
                
                row.innerHTML = `
                    <td><button class="btn btn-text btn-small" style="font-weight:bold;color:var(--primary);" onclick="window.viewClientDetails('${l.id}')">${l.code}</button></td>
                    <td>${l.userCode || 'PB-TEMP'}</td>
                    <td>${formatCurrency(l.amount)} €</td>
                    <td>
                        <span class="status-badge ${l.status === 'archived' ? (isOverdue ? 'rejected' : 'approved') : 'rejected'}">
                            ${l.status === 'archived' ? (l.paidInstallments === l.months ? 'ΕΞΟΦΛΗΘΗΚΕ' : (isOverdue ? '⚠️ ΛΗΞΙΠΡΟΘΕΣΜΟ' : 'ΕΝΕΡΓΟ / ΕΓΚΕΚΡΙΜΕΝΟ')) : translateStatus(l.status)}
                        </span>
                    </td>
                    <td style="font-size:0.85rem;color:var(--error);">${l.rejectionReason || '-'}</td>
                    <td><div style="display:flex; align-items:center; justify-content:space-between; gap:1rem;">${new Date(l.date).toLocaleDateString('el-GR')} <button class="btn btn-text btn-small" style="color:var(--error);" onclick="window.deleteLoan('${l.id}')">🗑️</button></div></td>
                `;
                historyBody.appendChild(row);
            }
        });
        renderTeiresiasList();
        renderAdminClients();

        // Εμφάνιση ειδοποιήσεων για εξοφλήσεις
        const payoffs = DB.getLoans().filter(l => l.assignedAdminId === currentUser.id && l.paidInstallments === l.months && !l.acknowledgedPayoff);
        const alertContainer = document.getElementById('admin-payoff-alerts');
        if (alertContainer) {
            alertContainer.innerHTML = payoffs.length > 0 ? `
                <div style="background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.2); border-radius: 20px; padding: 1.5rem; margin-bottom: 2rem; display: flex; align-items: center; justify-content: space-between; gap: 1.25rem; animation: modalSlideUp 0.4s ease;">
                    <div style="display: flex; align-items: center; gap: 1rem;">
                        <span style="font-size: 1.75rem;">💰</span>
                        <div>
                            <h4 style="color: #065f46; margin: 0; font-weight: 700;">Νέες Εξοφλήσεις Δανείων</h4>
                            <p style="margin: 0; font-size: 0.9rem; color: #065f46; opacity: 0.8;">Έχετε ${payoffs.length} δάνεια που εξοφλήθηκαν πλήρως.</p>
                        </div>
                    </div>
                    <div style="display: flex; gap: 0.5rem;">
                        ${payoffs.map(p => `<button class="btn btn-success btn-small" onclick="window.acknowledgePayoff('${p.id}')">Επιβεβαίωση ${p.code}</button>`).join('')}
                    </div>
                </div>
            ` : '';
        }

        // Ειδοποιήσεις για αιτήματα προφίλ
        const profileAlerts = document.getElementById('admin-profile-alerts');
        if (profileAlerts) {
            const myProfileNotifs = (currentUser.notifications || []).filter(n => !n.read && n.message.includes('επικαιροποίηση στοιχείων'));
            profileAlerts.innerHTML = myProfileNotifs.length > 0 ? `
                <div style="background: rgba(99, 102, 241, 0.1); border: 1px solid rgba(99, 102, 241, 0.2); border-radius: 20px; padding: 1.5rem; margin-bottom: 2rem; display: flex; align-items: center; justify-content: space-between; gap: 1.25rem; animation: modalSlideUp 0.4s ease;">
                    <div style="display: flex; align-items: center; gap: 1rem;">
                        <span style="font-size: 1.75rem;">👤</span>
                        <div>
                            <h4 style="color: var(--secondary); margin: 0; font-weight: 700;">Νέα Αιτήματα Προφίλ</h4>
                            <p style="margin: 0; font-size: 0.9rem; color: var(--secondary); opacity: 0.8;">Έχετε ${myProfileNotifs.length} εκκρεμή αιτήματα για έλεγχο.</p>
                        </div>
                    </div>
                    <button class="btn btn-secondary btn-small" onclick="window.markProfileNotifsRead()">Σήμανση ως Αναγνωσμένα</button>
                </div>
            ` : '';
        }

        // Ειδοποιήσεις για νέα δάνεια
        const loanAlerts = document.getElementById('admin-loan-alerts');
        if (loanAlerts) {
            const myLoanNotifs = (currentUser.notifications || []).filter(n => !n.read && (n.message.includes('ΝΕΟ ΔΑΝΕΙΟ') || n.message.includes('ΕΓΚΡΙΣΗ ΔΑΝΕΙΟΥ') || n.message.includes('ΑΠΟΡΡΙΨΗ ΔΑΝΕΙΟΥ')));
            loanAlerts.innerHTML = myLoanNotifs.length > 0 ? `
                <div style="background: rgba(14, 165, 233, 0.1); border: 1px solid rgba(14, 165, 233, 0.2); border-radius: 20px; padding: 1.5rem; margin-bottom: 2rem; display: flex; align-items: center; justify-content: space-between; gap: 1.25rem; animation: modalSlideUp 0.4s ease;">
                    <div style="display: flex; align-items: center; gap: 1rem;">
                        <span style="font-size: 1.75rem;">📄</span>
                        <div>
                            <h4 style="color: #0369a1; margin: 0; font-weight: 700;">Ενημερώσεις Δανείων</h4>
                            <p style="margin: 0; font-size: 0.9rem; color: #0369a1; opacity: 0.8;">Έχετε ${myLoanNotifs.length} νέες ενημερώσεις σχετικά με δάνεια.</p>
                        </div>
                    </div>
                    <button class="btn btn-primary btn-small" style="background:#0ea5e9;" onclick="window.markLoanNotifsRead()">Σήμανση ως Αναγνωσμένα</button>
                </div>
            ` : '';
        }

        // Ειδοποιήσεις για πληρωμές
        const paymentAlerts = document.getElementById('admin-payment-alerts');
        if (paymentAlerts) {
            const myPaymentNotifs = (currentUser.notifications || []).filter(n => !n.read && n.message.includes('ΠΛΗΡΩΜΗ ΔΟΣΗΣ'));
            paymentAlerts.innerHTML = myPaymentNotifs.length > 0 ? `
                <div style="background: rgba(245, 158, 11, 0.1); border: 1px solid rgba(245, 158, 11, 0.2); border-radius: 20px; padding: 1.5rem; margin-bottom: 2rem; display: flex; align-items: center; justify-content: space-between; gap: 1.25rem; animation: modalSlideUp 0.4s ease;">
                    <div style="display: flex; align-items: center; gap: 1rem;">
                        <span style="font-size: 1.75rem;">💳</span>
                        <div>
                            <h4 style="color: #92400e; margin: 0; font-weight: 700;">Νέες Πληρωμές Δόσεων</h4>
                            <p style="margin: 0; font-size: 0.9rem; color: #92400e; opacity: 0.8;">Έχετε ${myPaymentNotifs.length} νέες καταβολές από πελάτες.</p>
                        </div>
                    </div>
                    <button class="btn btn-secondary btn-small" style="background:#f59e0b;" onclick="window.markPaymentNotifsRead()">Σήμανση ως Αναγνωσμένα</button>
                </div>
            ` : '';
        }
        
        // Αναλυτική Λίστα Ειδοποιήσεων (ίδιο format με πελάτη)
        const adminNotifList = document.getElementById('admin-notifications-list');
        if (adminNotifList) {
            const notifs = currentUser.notifications || [];
            adminNotifList.innerHTML = notifs.length ? notifs.slice().reverse().map(n => `
                <div class="notif-item ${n.type || 'normal'} ${n.read ? 'read' : ''}">
                    <div class="notif-icon">${n.type === 'urgent' ? '🚨' : '📩'}</div>
                    <div class="notif-body">
                        <h4>${n.type === 'urgent' ? 'Επείγον Μήνυμα' : 'Ενημέρωση Συστήματος'}</h4>
                        <p>${n.message}</p>
                        <span class="notif-time">${new Date(n.date).toLocaleString('el-GR')}</span>
                    </div>
                    <div style="display: flex; gap: 0.25rem; align-items: center;">
                        ${!n.read ? `<button class="btn btn-text btn-small mark-read-btn" onclick="window.markNotifRead('${n.id}')" title="Σήμανση ως αναγνωσμένο">✔</button>` : ''}
                        <button class="btn btn-text btn-small" style="color: var(--error);" onclick="window.deleteNotif('${n.id}')" title="Διαγραφή">🗑️</button>
                    </div>
                </div>
            `).join('') : '<p class="empty-state">Δεν υπάρχουν ειδοποιήσεις.</p>';
        }
        
        // Φιλτράρισμα και εμφάνιση αιτημάτων αλλαγής προφίλ
        const profileRequestsBody = document.getElementById('admin-profile-requests-body');
        if (profileRequestsBody) {
            const allUsers = DB.getUsers();
            const usersWithRequests = allUsers.filter(u => u.pendingProfileUpdate && u.pendingProfileUpdate.status === 'pending');
            profileRequestsBody.innerHTML = usersWithRequests.length ? usersWithRequests.map(u => `
                <tr>
                    <td><strong>${u.clientCode || 'PB-TEMP'}</strong></td>
                    <td>${u.taxId}</td>
                    <td>${new Date(u.pendingProfileUpdate.requestDate).toLocaleDateString('el-GR')}</td>
                    <td>
                        <button class="btn btn-outline btn-small" onclick="window.viewProfileRequestDetails('${u.id}')">
                            ${u.pendingProfileUpdate.dataVerified ? '👁️ Προβολή Αλλαγών' : '🛡️ Έλεγχος Στοιχείων'}
                        </button>
                    </td>
                    <td>
                        <div style="display: flex; gap: 0.5rem;">
                            <button class="btn btn-success btn-small" ${!u.pendingProfileUpdate.dataVerified ? 'disabled style="opacity:0.5; cursor:not-allowed;"' : ''} onclick="window.approveProfileUpdate('${u.id}')">✅ Έγκριση</button>
                            <button class="btn btn-danger btn-small" ${!u.pendingProfileUpdate.dataVerified ? 'disabled style="opacity:0.5; cursor:not-allowed;"' : ''} onclick="window.rejectProfileUpdate('${u.id}')">❌ Απόρριψη</button>
                        </div>
                    </td>
                </tr>
            `).join('') : '<tr><td colspan="5" class="empty-state">Δεν υπάρχουν εκκρεμή αιτήματα αλλαγής στοιχείων.</td></tr>';
            
            // Προσθήκη Ιστορικού (10 Τελευταία Αιτήματα)
            let historyContainer = document.getElementById('profile-history-container');
            if (!historyContainer) {
                historyContainer = document.createElement('div');
                historyContainer.id = 'profile-history-container';
                historyContainer.style.marginTop = '3rem';
                profileRequestsBody.closest('table').insertAdjacentElement('afterend', historyContainer);
            }

            let allHistory = [];
            allUsers.forEach(u => {
                if (u.profileUpdateHistory) {
                    u.profileUpdateHistory.forEach(h => {
                        allHistory.push({ ...h, clientCode: u.clientCode || 'PB-TEMP', taxId: u.taxId });
                    });
                }
            });
            const parseDate = (dateStr) => {
                if (!dateStr) return new Date(0);
                if (dateStr.includes('-') && dateStr.indexOf('-') === 2) {
                    const parts = dateStr.split(' ');
                    const dParts = parts[0].split('-');
                    const tParts = parts[1].split(':');
                    return new Date(dParts[2], dParts[1] - 1, dParts[0], tParts[0], tParts[1], tParts[2]);
                }
                return new Date(dateStr);
            };
            allHistory.sort((a, b) => parseDate(b.date) - parseDate(a.date));
            const top10 = allHistory.slice(0, 10);

            historyContainer.innerHTML = `
                <h3 style="color: var(--secondary); margin-bottom: 1rem; font-size: 1.1rem;">Ιστορικό Πρόσφατων Επικαιροποιήσεων (Τελευταία 10)</h3>
                <div style="background: white; border-radius: 12px; border: 1px solid rgba(0,0,0,0.05); overflow: hidden;">
                    <table style="width: 100%; border-collapse: collapse;">
                        <thead>
                            <tr style="background: #f8fafc; border-bottom: 2px solid #e2e8f0; font-size: 0.85rem; color: #64748b; text-align: left;">
                                <th style="padding: 1rem;">ΠΕΛΑΤΗΣ</th>
                                <th style="padding: 1rem;">ΑΦΜ</th>
                                <th style="padding: 1rem;">ΗΜΕΡΟΜΗΝΙΑ</th>
                                <th style="padding: 1rem;">ΚΑΤΑΣΤΑΣΗ</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${top10.length ? top10.map(h => `
                                <tr style="border-bottom: 1px solid #f1f5f9;">
                                    <td style="padding: 1rem;"><strong>${h.clientCode}</strong></td>
                                    <td style="padding: 1rem;">${h.taxId}</td>
                                    <td style="padding: 1rem;">${h.date}</td>
                                    <td style="padding: 1rem;">
                                        <span class="status-badge ${h.status === 'approved' ? 'approved' : 'rejected'}">
                                            ${h.status === 'approved' ? 'ΕΓΚΡΙΘΗΚΕ' : (h.status === 'auto_rejected' ? 'ΑΥΤΟΜΑΤΗ ΑΠΟΡΡΙΨΗ' : 'ΑΠΟΡΡΙΦΘΗΚΕ')}
                                        </span>
                                    </td>
                                </tr>
                            `).join('') : '<tr><td colspan="4" class="empty-state">Κενό Ιστορικό.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            `;
        }
        updateAdminNotifBadge();
    }

    function updateAdminNotifBadge() {
        const currentUser = DB.getCurrentUser();
        if (!currentUser || currentUser.role !== 'admin') return;

        const payoffs = DB.getLoans().filter(l => l.assignedAdminId === currentUser.id && l.paidInstallments === l.months && !l.acknowledgedPayoff);
        const myProfileNotifs = (currentUser.notifications || []).filter(n => !n.read && n.message.includes('επικαιροποίηση στοιχείων'));
        const myLoanNotifs = (currentUser.notifications || []).filter(n => !n.read && (n.message.includes('ΝΕΟ ΔΑΝΕΙΟ') || n.message.includes('ΕΓΚΡΙΣΗ ΔΑΝΕΙΟΥ') || n.message.includes('ΑΠΟΡΡΙΨΗ ΔΑΝΕΙΟΥ')));
        const myPaymentNotifs = (currentUser.notifications || []).filter(n => !n.read && n.message.includes('ΠΛΗΡΩΜΗ ΔΟΣΗΣ'));

        const overdueLoans = window.checkDebtStatus ? window.checkDebtStatus() : [];
        const users = DB.getUsers();
        const teiresias = DB.getTeiresias();
        const highRiskLoans = overdueLoans.filter(l => !teiresias.includes(users.find(u => u.id === l.userId)?.taxId));

        const totalAdminNotifs = payoffs.length + myProfileNotifs.length + myLoanNotifs.length + myPaymentNotifs.length + highRiskLoans.length;

        const adminNotifBadge = document.getElementById('admin-notif-badge');
        if (adminNotifBadge) {
            adminNotifBadge.textContent = totalAdminNotifs;
            if (totalAdminNotifs > 0) {
                adminNotifBadge.classList.remove('hide');
                adminNotifBadge.style.display = 'inline-flex';
            } else {
                adminNotifBadge.classList.add('hide');
                adminNotifBadge.style.display = 'none';
            }
        }
    }

    // --- Διαχείριση Αιτημάτων Προφίλ (Admin Actions) ---
    window.viewProfileRequestDetails = (userId) => {
        const users = DB.getUsers();
        const user = users.find(u => u.id === userId);
        const req = user.pendingProfileUpdate;
        
        // --- Έλεγχος 2μήνου για αυτόματη απόρριψη ---
        const lastUpdateStr = user.lastProfileUpdateDate || user.registrationDate;
        if (lastUpdateStr) {
            const lastUpdateDate = new Date(lastUpdateStr);
            const requestDate = new Date(req.requestDate);
            const diffMonths = (requestDate.getFullYear() - lastUpdateDate.getFullYear()) * 12 + (requestDate.getMonth() - lastUpdateDate.getMonth());
            
            if (diffMonths < 2) {
                alert(`Το αίτημα απορρίπτεται αυτόματα. Δεν έχουν παρέλθει 2 μήνες από την τελευταία επικαιροποίηση (${lastUpdateDate.toLocaleDateString('el-GR')}).`);
                
                // Αυτόματη απόρριψη
                delete user.pendingProfileUpdate;
                user.profileUpdateHistory = user.profileUpdateHistory || [];
                user.profileUpdateHistory.push({ date: TimeSim.getNow().toISOString(), status: 'auto_rejected' });
                
                if (!user.notifications) user.notifications = [];
                user.notifications.push({ id: TimeSim.getNow().getTime(), message: `Το αίτημα αλλαγής στοιχείων απορρίφθηκε αυτόματα. Μπορείτε να επικαιροποιήσετε τα στοιχεία σας ξανά μετά από 2 μήνες.`, type: 'urgent', date: TimeSim.getNow().toISOString(), read: false });
                
                DB.saveUsers(users);
                renderAdminDashboard();
                return;
            }
        }
        // --- Τέλος Ελέγχου ---
        
        const modal = document.getElementById('client-modal'), content = document.getElementById('client-details-content');
        
        content.innerHTML = `
            <div style="grid-column: 1 / -1; margin-bottom: 1.5rem; text-align: center;">
                <h3 style="color: var(--secondary);">Σύγκριση Στοιχείων (Παλιά vs Νέα)</h3>
                <p style="font-size: 0.85rem; color: var(--text-muted);">Επαληθεύστε τα στοιχεία πριν την έγκριση.</p>
            </div>
            
            <div style="grid-column: 1 / 2; background: rgba(0,0,0,0.02); padding: 1rem; border-radius: 12px;">
                <h4 style="font-size: 0.75rem; color: var(--text-muted); margin-bottom: 1rem; text-transform: uppercase;">ΤΡΕΧΟΝΤΑ ΣΤΟΙΧΕΙΑ</h4>
                <div class="summary-item"><span class="label">Ονοματεπώνυμο</span><span class="value">${user.firstName} ${user.lastName}</span></div>
                <div class="summary-item"><span class="label">ΑΦΜ</span><span class="value">${user.taxId}</span></div>
                <div class="summary-item"><span class="label">Ημ. Γέννησης</span><span class="value">${user.birthDate}</span></div>
                <div class="summary-item"><span class="label">Αρ. Εγγράφου</span><span class="value">${user.idNumber}</span></div>
                <div class="summary-item"><span class="label">Διεύθυνση</span><span class="value">${user.address}</span></div>
                <div class="summary-item"><span class="label">Τηλέφωνο</span><span class="value">${user.phone}</span></div>
                <div class="summary-item"><span class="label">Επάγγελμα</span><span class="value">${user.job}</span></div>
                <div class="summary-item"><span class="label">Εισόδημα</span><span class="value">${formatCurrency(user.income)} €</span></div>
            </div>
            
            <div style="grid-column: 2 / 3; background: rgba(99, 102, 241, 0.05); padding: 1rem; border-radius: 12px; border: 1px dashed var(--secondary);">
                <h4 style="font-size: 0.75rem; color: var(--secondary); margin-bottom: 1rem; text-transform: uppercase;">ΝΕΑ ΣΤΟΙΧΕΙΑ (ΠΡΟΣ ΕΓΚΡΙΣΗ)</h4>
                <div class="summary-item"><span class="label">Ονοματεπώνυμο</span><span class="value" style="color: var(--secondary); font-weight: 700;">${req.firstName} ${req.lastName}</span></div>
                <div class="summary-item"><span class="label">ΑΦΜ</span><span class="value" style="color: var(--secondary); font-weight: 700;">${req.taxId}</span></div>
                <div class="summary-item"><span class="label">Ημ. Γέννησης</span><span class="value" style="color: var(--secondary); font-weight: 700;">${req.birthDate}</span></div>
                <div class="summary-item"><span class="label">Αρ. Εγγράφου</span><span class="value" style="color: var(--secondary); font-weight: 700;">${req.idNumber}</span></div>
                <div class="summary-item"><span class="label">Διεύθυνση</span><span class="value" style="color: var(--secondary); font-weight: 700;">${req.address}</span></div>
                <div class="summary-item"><span class="label">Τηλέφωνο</span><span class="value" style="color: var(--secondary); font-weight: 700;">${req.phone}</span></div>
                <div class="summary-item"><span class="label">Επάγγελμα</span><span class="value" style="color: var(--secondary); font-weight: 700;">${req.job}</span></div>
                <div class="summary-item"><span class="label">Εισόδημα</span><span class="value" style="color: var(--secondary); font-weight: 700;">${formatCurrency(req.income)} €</span></div>
            </div>
            
            <div id="rejection-area" style="grid-column: 1 / -1; display: none; margin-top: 1rem; background: rgba(220, 38, 38, 0.05); padding: 1.5rem; border-radius: 12px; border: 1px solid rgba(220, 38, 38, 0.2);">
                <h4 style="color: #dc2626; font-size: 0.85rem; margin-bottom: 0.75rem;">Αιτιολογία Απόρριψης (Υποχρεωτικό)</h4>
                <textarea id="profile-rejection-reason" placeholder="π.χ. Τα στοιχεία της ταυτότητας δεν ταυτίζονται με το έγγραφο που προσκομίστηκε..." style="width: 100%; min-height: 80px; padding: 0.75rem; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 1rem; font-family: inherit;"></textarea>
                <button class="btn btn-danger" style="width: 100%;" onclick="window.finalizeProfileRejection('${userId}')">⚠️ Οριστικοποίηση Απόρριψης</button>
            </div>

            <div id="profile-action-btns" style="grid-column: 1 / -1; margin-top: 2rem; display: flex; gap: 1rem;">
                ${!req.dataVerified ? `
                    <button class="btn btn-primary" style="flex: 1;" onclick="window.verifyProfileUpdate('${userId}')">🛡️ Επαλήθευση Στοιχείων</button>
                ` : `
                    <button class="btn btn-success" style="flex: 1;" onclick="window.approveProfileUpdate('${userId}')">✅ Έγκριση & Ενημέρωση</button>
                `}
                <button class="btn btn-outline-danger" style="flex: 1;" onclick="window.showRejectionArea()">❌ Απόρριψη Αιτήματος</button>
            </div>
        `;
        modal.style.display = 'flex';
    };

    window.showRejectionArea = () => {
        document.getElementById('rejection-area').style.display = 'block';
        document.getElementById('profile-action-btns').style.display = 'none';
    };

    window.finalizeProfileRejection = (userId) => {
        const reason = document.getElementById('profile-rejection-reason').value.trim();
        if (!reason) return alert('Πρέπει να δώσετε μια αιτιολογία για την απόρριψη.');
        
        const users = DB.getUsers();
        const idx = users.findIndex(u => u.id === userId);
        if (idx !== -1) {
            delete users[idx].pendingProfileUpdate;
            users[idx].profileUpdateHistory = users[idx].profileUpdateHistory || [];
            users[idx].profileUpdateHistory.push({ date: TimeSim.getNow().toISOString(), status: 'rejected', reason });

            if (!users[idx].notifications) users[idx].notifications = [];
            users[idx].notifications.push({ 
                id: TimeSim.getNow().getTime(), 
                message: `Το αίτημα αλλαγής στοιχείων του προφίλ σας απορρίφθηκε. Αιτιολογία: ${reason}`, 
                type: 'urgent', 
                date: TimeSim.getNow().toISOString(), 
                read: false 
            });
            DB.saveUsers(users);
            alert('Το αίτημα απορρίφθηκε οριστικά.');
            document.getElementById('client-modal').style.display = 'none';
            renderAdminDashboard();
        }
    };

    window.approveProfileUpdate = (userId) => {
        const users = DB.getUsers();
        const idx = users.findIndex(u => u.id === userId);
        if (idx !== -1) {
            const req = users[idx].pendingProfileUpdate;
            const currentAdmin = DB.getCurrentUser();
            if (!currentAdmin) {
                alert("❌ Σφάλμα: Δεν βρέθηκε συνδεδεμένος υπάλληλος.");
                return;
            }
            
            // --- ΥΠΟΧΡΕΩΤΙΚΗ ΨΗΦΙΑΚΗ ΥΠΟΓΡΑΦΗ (ΕΓΚΡΙΣΗ ΠΡΟΦΙΛ) ---
            // Ζητάμε από τον υπάλληλο να επιβεβαιώσει την ταυτότητά του πληκτρολογώντας 
            // το όνομά του. Χρησιμοποιείται η cleanName() για να αγνοηθούν τυχόν 
            // τυπογραφικά λάθη σε τόνους ή πεζά/κεφαλαία γράμματα.
            const expectedSig = (currentAdmin.firstName + " " + currentAdmin.lastName).toUpperCase();
            const promptMsg = `✍️ ΨΗΦΙΑΚΗ ΥΠΟΓΡΑΦΗ (ΥΠΑΛΛΗΛΟΣ): ${expectedSig}\n\nΓια να προχωρήσετε στην τελική έγκριση της επικαιροποίησης στοιχείων, παρακαλούμε πληκτρολογήστε το ονοματεπώνυμό σας με ΚΕΦΑΛΑΙΑ γράμματα:`;
            const typedSig = prompt(promptMsg);
            
            if (!typedSig) {
                alert("❌ Η έγκριση ακυρώθηκε. Απαιτείται ψηφιακή υπογραφή.");
                return;
            }
            if (cleanName(typedSig) !== cleanName(expectedSig)) {
                alert(`❌ Η ψηφιακή υπογραφή δεν είναι έγκυρη!\n\nΠληκτρολογήσατε: "${typedSig}"\nΑναμενόμενο: "${expectedSig}"`);
                return;
            }
            // Αποθηκεύουμε την υπογραφή του υπαλλήλου στο ιστορικό του αιτήματος
            req.adminSignature = typedSig.toUpperCase();
            // -------------------------------------------------------

            // Ενημέρωση όλων των στοιχείων
            users[idx].firstName = req.firstName;
            users[idx].lastName = req.lastName;
            users[idx].taxId = req.taxId;
            users[idx].birthDate = req.birthDate;
            users[idx].idNumber = req.idNumber;
            users[idx].idAuthority = req.idAuthority;
            users[idx].idDate = req.idDate;
            users[idx].idExpiry = req.idExpiry;
            users[idx].address = req.address;
            users[idx].phone = req.phone;
            users[idx].job = req.job;
            users[idx].income = req.income;
            
            // Καταγραφή στο ιστορικό και ενημέρωση ημερομηνίας
            users[idx].lastProfileUpdateDate = TimeSim.getNow().toISOString();
            users[idx].profileUpdateHistory = users[idx].profileUpdateHistory || [];
            users[idx].profileUpdateHistory.push({ date: TimeSim.getNow().toISOString(), status: 'approved' });

            // Καθαρισμός αιτήματος
            delete users[idx].pendingProfileUpdate;
            
            // Ειδοποίηση
            if (!users[idx].notifications) users[idx].notifications = [];
            users[idx].notifications.push({ id: TimeSim.getNow().getTime(), message: "Το αίτημα αλλαγής στοιχείων του προφίλ σας εγκρίθηκε και η καρτέλα σας ενημερώθηκε. Η επόμενη υποχρεωτική επικαιροποίηση ορίζεται σε 6 μήνες.", type: 'normal', date: TimeSim.getNow().toISOString(), read: false });
            
            DB.saveUsers(users);
            alert('Το προφίλ ενημερώθηκε επιτυχώς!');
            document.getElementById('client-modal').style.display = 'none';
            renderAdminDashboard();
        }
    };

    window.rejectProfileUpdate = (userId) => {
        if (!confirm('Απόρριψη του αιτήματος αλλαγής στοιχείων;')) return;
        const users = DB.getUsers();
        const idx = users.findIndex(u => u.id === userId);
        if (idx !== -1) {
            delete users[idx].pendingProfileUpdate;
            users[idx].profileUpdateHistory = users[idx].profileUpdateHistory || [];
            users[idx].profileUpdateHistory.push({ date: TimeSim.getNow().toISOString(), status: 'rejected' });

            if (!users[idx].notifications) users[idx].notifications = [];
            users[idx].notifications.push({ id: TimeSim.getNow().getTime(), message: "Το αίτημα αλλαγής στοιχείων του προφίλ σας απορρίφθηκε μετά από έλεγχο.", type: 'urgent', date: TimeSim.getNow().toISOString(), read: false });
            DB.saveUsers(users);
            alert('Το αίτημα απορρίφθηκε.');
            document.getElementById('client-modal').style.display = 'none';
            renderAdminDashboard();
        }
    };

    window.verifyProfileUpdate = (userId) => {
        const users = DB.getUsers();
        const idx = users.findIndex(u => u.id === userId);
        if (idx !== -1 && users[idx].pendingProfileUpdate) {
            users[idx].pendingProfileUpdate.dataVerified = true;
            DB.saveUsers(users);
            alert('Τα στοιχεία επαληθεύτηκαν. Μπορείτε τώρα να προχωρήσετε σε έγκριση ή απόρριψη.');
            window.viewProfileRequestDetails(userId);
            renderAdminDashboard();
        }
    };

    window.markProfileNotifsRead = () => {
        const users = DB.getUsers();
        const sessionUser = DB.getCurrentUser();
        const idx = users.findIndex(u => u.id === sessionUser.id);
        if (idx !== -1) {
            users[idx].notifications.forEach(n => {
                if (n.message.includes('επικαιροποίηση στοιχείων')) n.read = true;
            });
            DB.saveUsers(users);
            DB.setCurrentUser(users[idx]);
            renderAdminDashboard();
        }
    };

    window.markLoanNotifsRead = () => {
        const users = DB.getUsers();
        const sessionUser = DB.getCurrentUser();
        const idx = users.findIndex(u => u.id === sessionUser.id);
        if (idx !== -1) {
            users[idx].notifications.forEach(n => {
                if (n.message.includes('ΝΕΟ ΔΑΝΕΙΟ') || n.message.includes('ΕΓΚΡΙΣΗ ΔΑΝΕΙΟΥ') || n.message.includes('ΑΠΟΡΡΙΨΗ ΔΑΝΕΙΟΥ')) n.read = true;
            });
            DB.saveUsers(users);
            DB.setCurrentUser(users[idx]);
            renderAdminDashboard();
        }
    };

    window.markPaymentNotifsRead = () => {
        const users = DB.getUsers();
        const sessionUser = DB.getCurrentUser();
        const idx = users.findIndex(u => u.id === sessionUser.id);
        if (idx !== -1) {
            users[idx].notifications.forEach(n => {
                if (n.message.includes('ΠΛΗΡΩΜΗ ΔΟΣΗΣ')) n.read = true;
            });
            DB.saveUsers(users);
            DB.setCurrentUser(users[idx]);
            renderAdminDashboard();
        }
    };

    window.markNotifRead = (id) => {
        // Direct REST call to immediately update read status in SQL database
        fetch(`${API_BASE}/notifications.php?id=${id}`, { method: 'PUT' }).catch(e => console.error(e));

        const currentUser = DB.getCurrentUser();
        if (currentUser) {
            if (!currentUser.notifications) currentUser.notifications = [];
            const nIdx = currentUser.notifications.findIndex(n => n.id.toString() === id.toString());
            if (nIdx !== -1) {
                currentUser.notifications[nIdx].read = true;
                DB.setCurrentUser(currentUser);
            }
        }

        const users = DB.getUsers();
        const idx = users.findIndex(u => u.id.toString() === currentUser.id.toString());
        if (idx !== -1) {
            const nIdx = users[idx].notifications.findIndex(n => n.id.toString() === id.toString());
            if (nIdx !== -1) {
                users[idx].notifications[nIdx].read = true;
                DB.saveUsers(users);
                if (users[idx].role === 'admin') renderAdminDashboard();
                else renderUserDashboard(users[idx]);
            }
        }
    };

    window.deleteNotif = (id) => {
        const currentUser = DB.getCurrentUser();
        if (currentUser) {
            if (currentUser.notifications) {
                currentUser.notifications = currentUser.notifications.filter(n => n.id.toString() !== id.toString());
                DB.setCurrentUser(currentUser);
            }
        }

        const users = DB.getUsers();
        const idx = users.findIndex(u => u.id.toString() === currentUser.id.toString());
        if (idx !== -1) {
            if (users[idx].notifications) {
                users[idx].notifications = users[idx].notifications.filter(n => n.id.toString() !== id.toString());
                DB.saveUsers(users);
                if (users[idx].role === 'admin') renderAdminDashboard();
                else renderUserDashboard(users[idx]);
            }
        }
    };

    // Εμφάνιση λίστας Τειρεσία στο Admin Panel
    function renderTeiresiasList() {
        const container = document.getElementById('teiresias-list-container');
        const myBody = document.getElementById('my-clients-teiresias-body');
        const currentUser = DB.getCurrentUser();
        if (!container || !currentUser) return;

        const tDB = DB.getTeiresias();
        const loans = DB.getLoans();
        const users = DB.getUsers();

        // Φιλτράρισμα πελατών που έχουν ανατεθεί σε αυτόν τον υπάλληλο (μοναδικά IDs)
        const myClientsIds = [...new Set(loans.filter(l => l.assignedAdminId === currentUser.id).map(l => l.userId))];
        const myClients = users.filter(u => myClientsIds.includes(u.id));

        if (myBody) {
            myBody.innerHTML = myClients.map(u => {
                const inTeiresias = tDB.includes(u.taxId);
                return `
                    <tr>
                        <td style="font-weight:700;">${u.firstName} ${u.lastName}</td>
                        <td>${u.taxId}</td>
                        <td style="text-align: center;">
                            <label class="checkbox-container" style="display: flex; justify-content: center;">
                                <input type="checkbox" ${inTeiresias ? 'checked' : ''} onchange="window.handleTeiresiasCheckbox('${u.taxId}', this.checked)">
                                <span class="checkmark"></span>
                            </label>
                        </td>
                        <td><span class="status-badge ${inTeiresias ? 'rejected' : 'approved'}" style="font-size:0.7rem; padding: 2px 8px;">${inTeiresias ? 'ΜΑΥΡΗ ΛΙΣΤΑ' : 'ΚΑΘΑΡΟΣ'}</span></td>
                    </tr>
                `;
            }).join('') || '<tr><td colspan="4" class="empty-state">Δεν έχετε αναλάβει πελάτες ακόμα.</td></tr>';
        }

        container.innerHTML = `
            <div style="margin-bottom: 1rem; display: flex; justify-content: space-between; align-items: center;">
                <p style="font-size: 0.85rem; color: var(--text-muted);">Επιλέξτε εγγραφές για μαζική διαχείριση.</p>
                <button class="btn btn-danger btn-small" id="bulk-delete-teiresias" style="width: auto; padding: 0.5rem 1rem; display: none;" onclick="window.handleTeiresiasBulkDelete()">❌ Διαγραφή Επιλεγμένων</button>
            </div>
            <table style="min-width: 100%;">
                <thead>
                    <tr>
                        <th style="width: 40px; text-align: center;">
                            <input type="checkbox" id="teiresias-select-all" onchange="window.toggleAllCheckboxes('teiresias-checkbox', this.checked, 'bulk-delete-teiresias')">
                        </th>
                        <th>Πελάτης</th>
                        <th>ΑΦΜ</th>
                        <th>Κατάσταση</th>
                        <th style="text-align: right;">Ενέργειες</th>
                    </tr>
                </thead>
                <tbody>
                    ${tDB.length ? tDB.map(taxId => {
                        const client = users.find(u => u.taxId === taxId);
                        const code = client ? client.clientCode : 'PB-UNKNOWN';
                        return `
                            <tr>
                                <td style="text-align: center;">
                                    <input type="checkbox" class="teiresias-checkbox" value="${taxId}" onchange="window.updateBulkBtnVisibility('teiresias-checkbox', 'bulk-delete-teiresias')">
                                </td>
                                <td><strong>${code}</strong></td>
                                <td>${taxId}</td>
                                <td><span class="status-badge rejected">ΣΤΗ ΜΑΥΡΗ ΛΙΣΤΑ</span></td>
                                <td style="text-align: right;">
                                    <div style="display: flex; gap: 0.4rem; justify-content: flex-end;">
                                        <button class="btn btn-outline btn-small" style="font-weight:700; color:var(--primary); border-color:var(--primary);" onclick="window.examineTeiresias('${taxId}')">🔍 Εξέταση</button>
                                        <button class="btn btn-outline btn-small" style="font-weight:700; color:var(--secondary); border-color:var(--secondary);" onclick="window.maintainTeiresias('${taxId}')">📌 Παραμονή</button>
                                        <button class="btn btn-danger btn-small" onclick="window.removeTeiresias('${taxId}')">❌ Διαγραφή</button>
                                    </div>
                                </td>
                            </tr>
                        `;
                    }).join('') : '<tr><td colspan="5" class="empty-state">Η βάση δεδομένων είναι κενή.</td></tr>'}
                </tbody>
            </table>
        `;

        // Ενημέρωση του Select για νέα προσθήκη
        const select = document.getElementById('new-teiresias-select');
        if (select) {
            const currentVal = select.value;
            select.innerHTML = '<option value="">Επιλέξτε πελάτη για προσθήκη...</option>' + 
                users.filter(u => u.role === 'user' && !tDB.includes(u.taxId))
                     .map(u => `<option value="${u.taxId}">${u.firstName} ${u.lastName} (ΑΦΜ: ${u.taxId})</option>`).join('');
            select.value = currentVal;
        }
    }

    // Διαχείριση Checkbox Τειρεσία
    window.handleTeiresiasCheckbox = (taxId, isChecked) => {
        const tDB = DB.getTeiresias();
        const users = DB.getUsers();
        const u = users.find(x => x.taxId === taxId);

        if (isChecked) {
            // Προσθήκη
            if (!tDB.includes(taxId)) {
                tDB.push(taxId);
                DB.saveTeiresias(tDB);
                if (u) {
                    if (!u.notifications) u.notifications = [];
                    u.notifications.push({ id: TimeSim.getNow().getTime(), message: "Σας ενημερώνουμε ότι τα στοιχεία σας έχουν εισαχθεί στη βάση δεδομένων Τειρεσίας λόγω ληξιπρόθεσμων οφειλών. Η ενέργεια αυτή επηρεάζει την πιστοληπτική σας ικανότητα.", type: 'urgent', date: TimeSim.getNow().toISOString(), read: false });
                    DB.saveUsers(users);
                }
            }
        } else {
            // Αφαίρεση
            if (confirm(`Αφαίρεση του ΑΦΜ ${taxId} από τον Τειρεσία;`)) {
                const newTDB = tDB.filter(id => id !== taxId);
                DB.saveTeiresias(newTDB);
                if (u) {
                    if (!u.notifications) u.notifications = [];
                    u.notifications.push({ id: TimeSim.getNow().getTime(), message: "Σας ενημερώνουμε ότι τα στοιχεία σας έχουν αφαιρεθεί από τη βάση δεδομένων Τειρεσίας. Η πιστοληπτική σας εικόνα έχει αποκατασταθεί στο σύστημα της τράπεζας.", type: 'normal', date: TimeSim.getNow().toISOString(), read: false });
                    DB.saveUsers(users);
                }
            } else {
                // Επαναφορά checkbox αν ακυρωθεί η επιβεβαίωση
                renderTeiresiasList();
                return;
            }
        }
        renderTeiresiasList();
        renderAdminClients();
    };

    // Helper για εναλλαγή Τειρεσία από τη λίστα πελατών (select)
    window.toggleTeiresias = (taxId, add) => {
        window.handleTeiresiasCheckbox(taxId, add);
    };

    // Χειροκίνητη προσθήκη από το Select
    window.addManualTeiresias = () => {
        const select = document.getElementById('new-teiresias-select');
        if (!select) return;
        const taxId = select.value;
        if (!taxId) return alert('Επιλέξτε έναν πελάτη από τη λίστα.');
        const tDB = DB.getTeiresias();
        if (tDB.includes(taxId)) return alert('Ο πελάτης υπάρχει ήδη στη λίστα.');
        tDB.push(taxId);
        DB.saveTeiresias(tDB);
        
        // Αυτοματοποιημένη ειδοποίηση στον πελάτη αν υπάρχει στο σύστημα
        const users = DB.getUsers();
        const u = users.find(x => x.taxId === taxId);
        if (u) {
            if (!u.notifications) u.notifications = [];
            u.notifications.push({ id: TimeSim.getNow().getTime(), message: "Σας ενημερώνουμε ότι τα στοιχεία σας έχουν εισαχθεί στη βάση δεδομένων Τειρεσίας λόγω ληξιπρόθεσμων οφειλών. Η ενέργεια αυτή επηρεάζει την πιστοληπτική σας ικανότητα.", type: 'urgent', date: TimeSim.getNow().toISOString(), read: false });
            DB.saveUsers(users);
        }

        select.value = '';
        renderTeiresiasList();
        renderAdminClients();
    };

    // Αφαίρεση ΑΦΜ από τον Τειρεσία
    window.removeTeiresias = (taxId) => {
        if (confirm(`Αφαίρεση του ΑΦΜ ${taxId} από τον Τειρεσία;`)) {
            let tDB = DB.getTeiresias();
            tDB = tDB.filter(id => id !== taxId);
            DB.saveTeiresias(tDB);
            
            const users = DB.getUsers();
            const u = users.find(x => x.taxId === taxId);
            if (u) {
                if (!u.notifications) u.notifications = [];
                u.notifications.push({ id: TimeSim.getNow().getTime(), message: "Σας ενημερώνουμε ότι τα στοιχεία σας έχουν αφαιρεθεί από τη βάση δεδομένων Τειρεσίας. Η πιστοληπτική σας εικόνα έχει αποκατασταθεί στο σύστημα της τράπεζας.", type: 'normal', date: TimeSim.getNow().toISOString(), read: false });
                DB.saveUsers(users);
            }

            renderTeiresiasList();
            renderAdminClients();
        }
    };

    window.maintainTeiresias = (taxId) => {
        const users = DB.getUsers();
        const u = users.find(x => x.taxId === taxId);
        const clientCode = u ? u.clientCode : taxId;
        
        if (confirm(`Επιβεβαιώνετε την ΠΑΡΑΜΟΝΗ του πελάτη με κωδικό ${clientCode} στη μαύρη λίστα του Τειρεσία;`)) {
            alert('Η εγγραφή επικαιροποιήθηκε. Ο πελάτης παραμένει στη λίστα.');
        }
    };

    window.examineTeiresias = (taxId) => {
        const users = DB.getUsers();
        const user = users.find(u => u.taxId === taxId);
        if (!user) return alert('Ο πελάτης δεν βρέθηκε στο σύστημα.');

        const clientCode = user.clientCode || 'PB-TEMP';
        const loans = DB.getLoans().filter(l => l.userId === user.id && l.status === 'archived');
        
        let totalOverdueInstallments = 0;
        let totalOverdueAmount = 0;
        let loansWithOverdue = 0;
        const now = TimeSim.getNow();

        loans.forEach(l => {
            const paid = l.paidInstallments || 0;
            let overdueCount = 0;
            
            if (l.installments) {
                l.installments.slice(paid).forEach(inst => {
                    if (new Date(inst.dueDate) < now) overdueCount++;
                });
            } else if (l.approvalDate) {
                const appDate = new Date(l.approvalDate);
                overdueCount = ((now.getFullYear() - appDate.getFullYear()) * 12 + (now.getMonth() - appDate.getMonth())) - paid;
            }
            
            if (overdueCount > 0) {
                loansWithOverdue++;
                totalOverdueInstallments += overdueCount;
                const base = l.amount / l.months;
                totalOverdueAmount += (base * 1.1) * overdueCount;
            }
        });
        
        setTimeout(() => {
            if (totalOverdueInstallments > 0) {
                alert(`⚠️ ΑΠΟΤΕΛΕΣΜΑ ΕΞΕΤΑΣΗΣ: ΕΝΤΟΠΙΣΤΗΚΑΝ ΛΗΞΙΠΡΟΘΕΣΜΕΣ ΟΦΕΙΛΕΣ.\n\nΟ πελάτης [${clientCode}] έχει ${totalOverdueInstallments} ληξιπρόθεσμες δόσεις (σε ${loansWithOverdue} ${loansWithOverdue === 1 ? 'δάνειο' : 'δάνεια'}).\nΣυνολικό οφειλόμενο ποσό καθυστέρησης: ${formatCurrency(totalOverdueAmount)} €.\n\nΠρόταση: ΠΑΡΑΜΟΝΗ ΣΤΟΝ ΤΕΙΡΕΣΙΑ.`);
            } else {
                alert(`🟢 ΑΠΟΤΕΛΕΣΜΑ ΕΞΕΤΑΣΗΣ: ΔΕΝ ΒΡΕΘΗΚΑΝ ΛΗΞΙΠΡΟΘΕΣΜΕΣ ΟΦΕΙΛΕΣ.\n\nΟ πελάτης [${clientCode}] δεν έχει καμία καθυστερημένη δόση. (Όλα τα ενεργά δάνεια εξυπηρετούνται κανονικά).\n\nΠρόταση: ΔΙΑΓΡΑΦΗ ΑΠΟ ΤΟΝ ΤΕΙΡΕΣΙΑ.`);
            }
        }, 1200);
    };

    // Εμφάνιση λίστας πελατών στο Admin Panel
    function renderAdminClients() {
        const body = document.getElementById('admin-clients-body');
        if (!body) return;
        const searchTerm = document.getElementById('client-search')?.value.toLowerCase() || '';
        const currentUser = DB.getCurrentUser();
        const users = DB.getUsers().filter(u => u.role === 'user' && u.assignedAdminId === currentUser.id &&
            (`${u.firstName} ${u.lastName}`.toLowerCase().includes(searchTerm) || u.taxId.includes(searchTerm)));
        const loans = DB.getLoans();
        const teiresias = DB.getTeiresias();
        const overdueLoans = checkDebtStatus();

        body.innerHTML = users.map(u => {
            const userLoans = loans.filter(l => l.userId === u.id);
            const inTeiresias = teiresias.includes(u.taxId);
            const hasOverdue = overdueLoans.some(l => l.userId === u.id);
            return `
                <tr>
                    <td style="text-align: center;">
                        <input type="checkbox" class="client-checkbox" value="${u.id}" onchange="window.updateBulkBtnVisibility('client-checkbox', 'bulk-delete-clients')">
                    </td>
                    <td><button class="btn btn-text btn-small" style="font-weight:bold;color:var(--primary);" onclick="window.viewClientStats('${u.id}')">${u.clientCode || 'PB-TEMP'}</button></td>
                    <td>${u.taxId}</td>
                    <td>${u.phone || '-'}</td>
                    <td>${userLoans.length} ${hasOverdue ? '<span class="status-badge rejected" style="font-size:0.6rem;">⚠️ ΟΦΕΙΛΕΤΗΣ</span>' : ''}</td>
                    <td><span class="status-badge ${inTeiresias ? 'rejected' : 'approved'}">${inTeiresias ? 'ΣΤΗ ΛΙΣΤΑ' : 'ΚΑΘΑΡΟΣ'}</span></td>
                    <td>
                        <div style="display:flex; gap:0.5rem;">
                            <button class="btn btn-primary btn-small" onclick="window.viewClientStats('${u.id}')">Προφίλ</button>
                            <button class="btn btn-outline btn-small" style="color:var(--error); border-color:var(--error);" onclick="window.deleteUser('${u.id}')">Διαγραφή</button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('') || '<tr><td colspan="7" class="empty-state">Δεν βρέθηκαν πελάτες.</td></tr>';
    }

    // Αναζήτηση πελατών
    const clientSearch = document.getElementById('client-search');
    if (clientSearch) clientSearch.oninput = renderAdminClients;

    // Εμφάνιση στατιστικών πελάτη
    window.viewClientStats = (userId) => {
        const user = DB.getUsers().find(u => u.id === userId);
        const loans = DB.getLoans().filter(l => l.userId === userId);
        const teiresias = DB.getTeiresias();
        const inTeiresias = teiresias.includes(user.taxId);
        
        // Υπολογισμός στατιστικών
        const total = loans.length;
        const approved = loans.filter(l => l.status === 'archived').length;
        const rejected = loans.filter(l => l.status === 'finalized_rejected').length;
        const pending = loans.filter(l => l.status === 'pending' || l.status === 'pre-approved' || l.status === 'rejected').length;
        
        const approvedPct = total ? ((approved / total) * 100).toFixed(1) : 0;
        
        // Προσομοίωση ληξιπρόθεσμων (αν έχει ειδοποίηση urgent με λέξη "ληξιπρόθεσμων")
        const overdueNotifs = user.notifications?.filter(n => n.type === 'urgent' && n.message.includes('ληξιπρόθεσμων')) || [];

        const idTypeLabels = { 'identity': 'Αστυνομική Ταυτότητα', 'passport': 'Διαβατήριο', 'residence': 'Βεβαίωση Διαμονής' };
        const idTypeLabel = idTypeLabels[user.idType] || 'Έγγραφο Ταυτοποίησης';

        const overdueLoans = window.checkDebtStatus ? window.checkDebtStatus().filter(l => l.userId === userId) : [];
        let overdueCount = 0;
        const now = TimeSim.getNow();
        overdueLoans.forEach(l => {
            const paid = l.paidInstallments || 0;
            if (l.installments) {
                l.installments.slice(paid).forEach(inst => {
                    if (new Date(inst.dueDate) < now) overdueCount++;
                });
            } else if (l.approvalDate) {
                const appDate = new Date(l.approvalDate);
                const expectedPaid = ((now.getFullYear() - appDate.getFullYear()) * 12) + (now.getMonth() - appDate.getMonth());
                if (paid < expectedPaid) overdueCount += (expectedPaid - paid);
            }
        });
        const hasOverdue = overdueCount > 0;

        const modal = document.getElementById('client-modal'), content = document.getElementById('client-details-content');
        const fmtDate = (d) => d ? new Date(d).toLocaleString('el-GR') : 'Χ';
        content.innerHTML = `
            <div style="grid-column: 1 / -1; margin-bottom: 0.5rem; display: flex; align-items: center; gap: 0.5rem;"><div style="width: 4px; height: 16px; background: var(--primary); border-radius: 2px;"></div><h4 style="font-size: 0.85rem; text-transform: uppercase; color: var(--primary); font-weight: 700;">Προσωπικά & Ταυτοποίηση</h4></div>
            <div class="summary-item"><span class="label">Ονοματεπώνυμο</span><span class="value">${user.firstName} ${user.lastName}</span></div>
            <div class="summary-item"><span class="label">Είδος Ταυτοποίησης</span><span class="value">${idTypeLabel}</span></div>
            <div class="summary-item"><span class="label">Αριθμός Εγγράφου</span><span class="value">${user.idNumber || '-'}</span></div>
            <div class="summary-item"><span class="label">ΑΦΜ</span><span class="value">${user.taxId}</span></div>
            <div class="summary-item"><span class="label">Τηλέφωνο</span><span class="value">${user.phone || '-'}</span></div>
            <div class="summary-item"><span class="label">Email</span><span class="value">${user.email || '-'}</span></div>
            <div class="summary-item"><span class="label">Ημ/νία Εγγραφής</span><span class="value">${fmtDate(user.registrationDate)}</span></div>
            <div class="summary-item"><span class="label">Τελ. Τροποποίηση Προφίλ</span><span class="value">${fmtDate(user.lastProfileUpdateDate)}</span></div>
            
            <div style="grid-column: 1 / -1; margin-top: 1rem; margin-bottom: 0.5rem; display: flex; align-items: center; gap: 0.5rem;"><div style="width: 4px; height: 16px; background: #6366f1; border-radius: 2px;"></div><h4 style="font-size: 0.85rem; text-transform: uppercase; color: #6366f1; font-weight: 700;">Στατιστικά Δανειοδοτήσεων</h4></div>
            <div class="summary-item"><span class="label">Σύνολο Αιτήσεων</span><span class="value">${total}</span></div>
            <div class="summary-item"><span class="label">Εγκρίσεις / Απορρίψεις</span><span class="value">${approved} / ${rejected}</span></div>
            <div class="summary-item"><span class="label">Ποσοστό Έγκρισης</span><span class="value">${approvedPct}%</span></div>
            <div class="summary-item"><span class="label">Εκκρεμείς</span><span class="value">${pending}</span></div>

            <div style="grid-column: 1 / -1; margin-top: 1rem; margin-bottom: 1.5rem; display: flex; align-items: center; gap: 0.5rem;"><div style="width: 4px; height: 16px; background: ${inTeiresias || approved > 0 ? 'var(--primary)' : 'var(--success)'}; border-radius: 2px;"></div><h4 style="font-size: 0.85rem; text-transform: uppercase; color: var(--text); font-weight: 700; opacity: 0.8;">Κατάσταση Αξιοπιστίας</h4></div>
            
            <div style="grid-column: 1 / 2; display: flex; flex-direction: column; gap: 0.5rem;">
                <span style="font-size: 0.75rem; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">Βάση Τειρεσία</span>
                <div style="display: flex; align-items: center; gap: 0.75rem;">
                    <span style="font-size: 1.5rem; line-height: 1;">${inTeiresias ? '❌' : '✅'}</span>
                    <span style="font-size: 1.25rem; font-weight: 700; color: ${inTeiresias ? 'var(--error)' : 'var(--success)'};">${inTeiresias ? 'ΚΑΤΑΧΩΡΗΜΕΝΟΣ' : 'ΚΑΘΑΡΟΣ'}</span>
                </div>
            </div>

            <div style="grid-column: 2 / 3; display: flex; flex-direction: column; gap: 0.5rem;">
                <span style="font-size: 0.75rem; font-weight: 700; color: var(--text-muted); text-transform: uppercase;">Ληξιπρόθεσμες Οφειλές</span>
                <div style="display: flex; align-items: center; gap: 0.75rem;">
                    <div style="width: 24px; height: 24px; border-radius: 50%; background: ${hasOverdue ? 'var(--error)' : 'var(--success)'}; box-shadow: 0 0 10px ${hasOverdue ? 'rgba(239,68,68,0.4)' : 'rgba(16,185,129,0.4)'};"></div>
                    <span style="font-size: 1.25rem; font-weight: 700; color: ${hasOverdue ? 'var(--error)' : 'var(--success)'};">${hasOverdue ? overdueCount + ' ΕΝΕΡΓΕΣ' : 'ΚΑΜΙΑ'}</span>
                </div>
            </div>
            
            <div style="grid-column: 1 / -1; margin-top: 1rem; border-top: 1px solid rgba(0,0,0,0.1); padding-top: 1rem;">
                 <button class="btn btn-outline btn-small" style="width:100%;" onclick="window.viewAllUserLoans('${user.id}')">📂 Προβολή Όλων των Αιτήσεων</button>
            </div>
        `;
        modal.style.display = 'flex';
    };

    window.viewAllUserLoans = (userId) => {
        const user = DB.getUsers().find(u => u.id === userId);
        const loans = DB.getLoans().filter(l => l.userId === userId);
        const content = document.getElementById('client-details-content');
        
        content.innerHTML = `
            <div style="grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem;">
                <div style="display: flex; align-items: center; gap: 0.5rem;">
                    <div style="width: 4px; height: 16px; background: var(--primary); border-radius: 2px;"></div>
                    <h4 style="font-size: 0.85rem; text-transform: uppercase; color: var(--primary); font-weight: 700;">Ιστορικό Αιτήσεων: ${user.firstName} ${user.lastName}</h4>
                </div>
                <button class="btn btn-text btn-small" onclick="window.viewClientStats('${userId}')">⬅ Πίσω στα Στατιστικά</button>
            </div>
            
            <div style="grid-column: 1 / -1;" class="table-container">
                <table style="min-width: 100%;">
                    <thead>
                        <tr>
                            <th>Κωδικός</th>
                            <th>Ποσό</th>
                            <th>Κατάσταση</th>
                            <th>Ημερομηνία</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${loans.map(l => `
                            <tr>
                                <td><button class="btn btn-text btn-small" style="font-weight:bold;color:var(--primary);" onclick="window.viewClientDetails('${l.id}')">${l.code}</button></td>
                                <td>${formatCurrency(l.amount)} €</td>
                                <td><span class="status-badge ${l.status}">${translateStatus(l.status)}</span></td>
                                <td>${new Date(l.date).toLocaleDateString('el-GR')}</td>
                            </tr>
                        `).join('') || '<tr><td colspan="4" class="empty-state">Καμία αίτηση.</td></tr>'}
                    </tbody>
                </table>
            </div>
        `;
    };

    // Ενέργειες Υπαλλήλου (Έγκριση / Απόρριψη / Επεξεργασία)
    let pendingRejectionId = null;
    window.adminAction = (id, status) => { 
        if (status === 'finalized_rejected') { 
            // Αν είναι οριστική απόρριψη, ανοίγουμε το modal για την αιτιολογία
            pendingRejectionId = id; rejectionModal.style.display = 'flex'; 
        } else { 
            const loans = DB.getLoans(); 
            const l = loans.find(x => x.id === id); 
            if (l) { 
                l.status = status; 
                if (status === 'archived') {
                    const currentAdmin = DB.getCurrentUser();
                    if (!currentAdmin) {
                        alert("❌ Σφάλμα: Δεν βρέθηκε συνδεδεμένος υπάλληλος.");
                        return;
                    }
                    
                    // --- ΥΠΟΧΡΕΩΤΙΚΗ ΨΗΦΙΑΚΗ ΥΠΟΓΡΑΦΗ (ΕΓΚΡΙΣΗ ΔΑΝΕΙΟΥ) ---
                    // Απαιτείται ψηφιακή υπογραφή από τον τραπεζικό σύμβουλο (Ονοματεπώνυμο).
                    // Γίνεται χρήση της cleanName() για ελαστικότητα σε πεζά/κεφαλαία/τόνους,
                    // διατηρώντας ταυτόχρονα το επίπεδο ασφαλείας.
                    const expectedSig = (currentAdmin.firstName + " " + currentAdmin.lastName).toUpperCase();
                    const promptMsg = `✍️ ΨΗΦΙΑΚΗ ΥΠΟΓΡΑΦΗ (ΥΠΑΛΛΗΛΟΣ): ${expectedSig}\n\nΓια να προχωρήσετε στην τελική έγκριση της αίτησης, παρακαλούμε πληκτρολογήστε το ονοματεπώνυμό σας με ΚΕΦΑΛΑΙΑ γράμματα:`;
                    const typedSig = prompt(promptMsg);
                    
                    if (!typedSig) {
                        alert("❌ Η έγκριση ακυρώθηκε. Απαιτείται ψηφιακή υπογραφή.");
                        return;
                    }
                    if (cleanName(typedSig) !== cleanName(expectedSig)) {
                        alert(`❌ Η ψηφιακή υπογραφή δεν είναι έγκυρη!\n\nΠληκτρολογήσατε: "${typedSig}"\nΑναμενόμενο: "${expectedSig}"`);
                        return;
                    }
                    // Αποθήκευση της υπογραφής στη σύμβαση για μελλοντική εκτύπωση στα συμβόλαια
                    l.adminSignature = typedSig.toUpperCase(); 
                    // -------------------------------------------------------

                    const nowVirtual = TimeSim.getNow();
                    l.approvalDate = nowVirtual.toISOString(); // Καταγραφή ημερομηνίας έγκρισης
                    
                    // Δημιουργία πλάνου δόσεων με ημερομηνίες λήξης
                    l.installments = [];
                    for (let i = 1; i <= l.months; i++) {
                        const dueDate = new Date(nowVirtual);
                        dueDate.setMonth(dueDate.getMonth() + i);
                        l.installments.push({
                            number: i,
                            dueDate: dueDate.toISOString(),
                            amount: (l.amount / l.months) * 1.1,
                            status: 'unpaid'
                        });
                    }
                    
                    const users = DB.getUsers();
                    const u = users.find(x => x.id === l.userId);
                    if (u) {
                        if (!u.notifications) u.notifications = [];
                        if (!hasLoanNotif(u.notifications, l.code, 'εγκρίθηκε επιτυχώς')) {
                            u.notifications.push({
                                id: TimeSim.getNow().getTime(),
                                message: `Συγχαρητήρια! Το δάνειό σας (Κωδικός: ${l.code}) εγκρίθηκε επιτυχώς. Μπορείτε να δείτε το πλάνο δόσεων στο ιστορικό σας.`,
                                type: 'normal',
                                date: TimeSim.getNow().toISOString(),
                                read: false
                            });
                        }
                        DB.saveUsers(users);
                    }
                    
                    // Ειδοποίηση στον υπάλληλο (Log)
                    const sessionUser = DB.getCurrentUser();
                    const meIdx = users.findIndex(x => x.id === sessionUser.id);
                    if (meIdx !== -1) {
                        if (!users[meIdx].notifications) users[meIdx].notifications = [];
                        users[meIdx].notifications.push({ 
                            id: TimeSim.getNow().getTime() + 1, 
                            message: `ΕΓΚΡΙΣΗ ΔΑΝΕΙΟΥ: Εγκρίνατε οριστικά το δάνειο ${l.code} για τον πελάτη ${u.lastName}.`, 
                            type: 'normal', 
                            date: TimeSim.getNow().toISOString(), 
                            read: false 
                        });
                        DB.saveUsers(users);
                    }
                }
                if (status === 'rejected') {
                    const users = DB.getUsers();
                    const u = users.find(x => x.id === l.userId);
                    if (u) {
                        if (!u.notifications) u.notifications = [];
                        if (!hasLoanNotif(u.notifications, l.code, 'απορρίφθηκε στο προκαταρκτικό')) {
                            u.notifications.push({
                                id: TimeSim.getNow().getTime(),
                                message: `Η αίτηση δανείου σας (Κωδικός: ${l.code}) απορρίφθηκε στο προκαταρκτικό στάδιο ελέγχου. Παρακαλούμε επικοινωνήστε μαζί μας για διευκρινίσεις.`,
                                type: 'normal',
                                date: TimeSim.getNow().toISOString(),
                                read: false
                            });
                        }
                        DB.saveUsers(users);
                    }
                }

                DB.saveLoans(loans);
                renderAdminDashboard();
            }
        }
    };

    document.querySelectorAll('.rejection-opt').forEach(btn => { btn.onclick = () => { const input = document.getElementById('custom-rejection-reason'); if (input) { input.value = btn.dataset.reason; document.querySelectorAll('.rejection-opt').forEach(b => b.style.borderColor = 'rgba(0,0,0,0.05)'); btn.style.borderColor = 'var(--error)'; } }; });
    const submitRej = document.getElementById('submit-custom-rejection');
    if (submitRej) {
        submitRej.onclick = () => {
            const reason = document.getElementById('custom-rejection-reason').value.trim(); if (!reason) return alert('Αιτιολογία!');
            const loans = DB.getLoans(); const l = loans.find(x => x.id === pendingRejectionId);
            if (l) { 
                l.status = 'finalized_rejected'; 
                l.rejectionReason = reason; 
                
                const users = DB.getUsers();
                const u = users.find(x => x.id === l.userId);
                if (u) {
                    if (!u.notifications) u.notifications = [];
                    if (!hasLoanNotif(u.notifications, l.code, 'απορρίφθηκε οριστικά')) {
                        u.notifications.push({
                            id: TimeSim.getNow().getTime(),
                            message: `Λυπούμαστε, η αίτηση δανείου σας (Κωδικός: ${l.code}) απορρίφθηκε οριστικά. Αιτιολογία: ${reason}`,
                            type: 'urgent',
                            date: TimeSim.getNow().toISOString(),
                            read: false
                        });
                    }
                    DB.saveUsers(users);
                }
                
                // Ειδοποίηση στον υπάλληλο (Log)
                const sessionUser = DB.getCurrentUser();
                const meIdx = users.findIndex(x => x.id === sessionUser.id);
                if (meIdx !== -1) {
                    if (!users[meIdx].notifications) users[meIdx].notifications = [];
                    users[meIdx].notifications.push({ 
                        id: TimeSim.getNow().getTime() + 2, 
                        message: `ΑΠΟΡΡΙΨΗ ΔΑΝΕΙΟΥ: Απορρίψατε οριστικά το δάνειο ${l.code}. Αιτιολογία: ${reason}`, 
                        type: 'normal', 
                        date: TimeSim.getNow().toISOString(), 
                        read: false 
                    });
                    DB.saveUsers(users);
                }

                DB.saveLoans(loans); 
                renderAdminDashboard(); 
            }
            rejectionModal.style.display = 'none'; pendingRejectionId = null;
        };
    }

    // Βοηθητική: αποτρέπει διπλές ειδοποιήσεις για την ίδια αίτηση
    function hasLoanNotif(notifications, loanCode, keyword) {
        if (!notifications) return false;
        return notifications.some(n => n.message.includes(loanCode) && n.message.includes(keyword));
    }

    // Επαλήθευση Προσωπικών Στοιχείων (Data Verification - Interactive)
    window.runDataVerification = (id) => {
        const loans = DB.getLoans(), l = loans.find(x => x.id === id); if (!l) return;
        
        setTimeout(() => {
            const users = DB.getUsers();
            const user = users.find(u => u.id === l.userId);
            // Επαλήθευση αν όλα τα στοιχεία της αίτησης ταυτίζονται με την εγγραφή
            const isValid = user &&
                l.firstName === user.firstName &&
                l.lastName === user.lastName &&
                l.taxId === user.taxId &&
                l.phone === user.phone &&
                l.address === user.address &&
                l.job === user.job &&
                Number(l.income) === Number(user.income) &&
                (l.idType || 'identity') === (user.idType || 'identity') &&
                l.idNumber === user.idNumber &&
                l.idDate === user.idDate &&
                l.idExpiry === user.idExpiry &&
                l.idAuthority === user.idAuthority &&
                l.birthDate === user.birthDate &&
                l.signature === user.signature;
            
            if (isValid) {
                // Συγχώνευση αποτελέσματος και επιβεβαίωσης σε μία κίνηση
                if (confirm('🟢 ΑΠΟΤΕΛΕΣΜΑ: Όλα τα προσωπικά στοιχεία της αίτησης ταυτίζονται με τα στοιχεία εγγραφής.\n\nΕπιβεβαιώνετε την εγκυρότητα των στοιχείων για να προχωρήσετε στον έλεγχο Τειρεσία;')) {
                    l.dataVerified = true;
                    // Ειδοποίηση στον πελάτη
                    const u = users.find(x => x.id === l.userId);
                    if (u) {
                        if (!u.notifications) u.notifications = [];
                        if (!hasLoanNotif(u.notifications, l.code, 'επαληθεύτηκαν επιτυχώς')) {
                            u.notifications.push({ id: TimeSim.getNow().getTime(), message: `Τα προσωπικά σας στοιχεία για την αίτηση ${l.code} επαληθεύτηκαν επιτυχώς. Η διαδικασία προχωρά στον έλεγχο Τειρεσία.`, type: 'normal', date: TimeSim.getNow().toISOString(), read: false });
                        }
                        DB.saveUsers(users);
                    }
                    alert('✅ Η επαλήθευση ολοκληρώθηκε.');
                }
            } else {
                l.correctionAttempts = (l.correctionAttempts || 0) + 1;
                if (l.correctionAttempts <= 3) {
                    if (confirm(`🔴 ΑΠΟΤΕΛΕΣΜΑ: Εντοπίστηκαν ασυμφωνίες στο Τηλέφωνο ή στην Ψηφιακή Υπογραφή.\n\nΗ αίτηση θα επιστραφεί στον πελάτη για διόρθωση (Προσπάθεια ${l.correctionAttempts}/3).\nΣυμφωνείτε;`)) {
                        l.status = 'returned';
                        l.dataVerified = false;
                        const u = users.find(x => x.id === l.userId);
                        if (u) {
                            if (!u.notifications) u.notifications = [];
                            if (!hasLoanNotif(u.notifications, l.code, `Προσπάθεια ${l.correctionAttempts}/3`)) {
                                u.notifications.push({ id: TimeSim.getNow().getTime(), message: `Η αίτησή σας (${l.code}) επιστράφηκε για διόρθωση στο Τηλέφωνο ή στην Ψηφιακή Υπογραφή (Προσπάθεια ${l.correctionAttempts}/3). Παρακαλώ επεξεργαστείτε την!`, type: 'urgent', date: TimeSim.getNow().toISOString(), read: false });
                            }
                            DB.saveUsers(users);
                        }
                    }
                } else {
                    if (confirm(`🔴 ΑΠΟΤΕΛΕΣΜΑ: Εντοπίστηκαν ασυμφωνίες και εξαντλήθηκαν οι 3 προσπάθειες διόρθωσης.\n\nΗ αίτηση θα απορριφθεί οριστικά. Συμφωνείτε;`)) {
                        l.status = 'finalized_rejected';
                        l.rejectionReason = 'Εξαντλήθηκαν οι 3 προσπάθειες διόρθωσης στοιχείων (Τηλέφωνο/Υπογραφή).';
                        l.dataVerified = 'failed';
                        const u = users.find(x => x.id === l.userId);
                        if (u) {
                            if (!u.notifications) u.notifications = [];
                            if (!hasLoanNotif(u.notifications, l.code, 'λανθασμένων στοιχείων')) {
                                u.notifications.push({ id: TimeSim.getNow().getTime(), message: `Η αίτησή σας (${l.code}) απορρίφθηκε οριστικά λόγω λανθασμένων στοιχείων μετά από 3 προσπάθειες.`, type: 'urgent', date: TimeSim.getNow().toISOString(), read: false });
                            }
                            DB.saveUsers(users);
                        }
                    }
                }
            }
            
            DB.saveLoans(loans); 
            renderAdminDashboard();
            if (document.getElementById('client-modal').style.display === 'flex') { window.viewClientDetails(l.id); }
        }, 1000);
    };

    // Έλεγχος ΑΦΜ στον Τειρεσία (Simple Check)
    window.runTeiresiasCheck = (id) => {
        const loans = DB.getLoans(), l = loans.find(x => x.id === id); if (!l) return;
        setTimeout(() => {
            const tDB = DB.getTeiresias();
            if (tDB.includes(l.userTaxId)) { 
                alert('Βρέθηκε καταχώρηση στον Τειρεσία! Η αίτηση απορρίπτεται αυτόματα.'); 
                l.status = 'finalized_rejected'; 
                l.rejectionReason = 'Αυτόματη απόρριψη λόγω εύρεσης στοιχείων στον Τειρεσία.'; 
                
                const users = DB.getUsers();
                const u = users.find(x => x.id === l.userId);
                if (u) {
                    if (!u.notifications) u.notifications = [];
                    if (!hasLoanNotif(u.notifications, l.code, 'δυσμενούς ιστορικού')) {
                        u.notifications.push({
                            id: TimeSim.getNow().getTime(),
                            message: `Λυπούμαστε, η αίτηση δανείου σας (Κωδικός: ${l.code}) απορρίφθηκε οριστικά. Αιτιολογία: Αυτόματη απόρριψη λόγω εύρεσης δυσμενούς ιστορικού (Τειρεσίας).`,
                            type: 'urgent',
                            date: TimeSim.getNow().toISOString(),
                            read: false
                        });
                    }
                    DB.saveUsers(users);
                }
            }
            else { 
                alert('Ο έλεγχος ολοκληρώθηκε. Ο πελάτης είναι καθαρός.'); 
                l.teiresiasClean = true; 
                // Ειδοποίηση στον πελάτη
                const users = DB.getUsers();
                const u = users.find(x => x.id === l.userId);
                if (u) {
                    if (!u.notifications) u.notifications = [];
                    if (!hasLoanNotif(u.notifications, l.code, 'τελικό στάδιο αξιολόγησης')) {
                        u.notifications.push({ id: TimeSim.getNow().getTime(), message: `Ο έλεγχος αξιοπιστίας (Τειρεσίας) για την αίτηση ${l.code} ολοκληρώθηκε επιτυχώς. Η αίτησή σας βρίσκεται πλέον στο τελικό στάδιο αξιολόγησης.`, type: 'normal', date: TimeSim.getNow().toISOString(), read: false });
                    }
                    DB.saveUsers(users);
                }
            }
            DB.saveLoans(loans); 
            renderAdminDashboard();
            if (document.getElementById('client-modal').style.display === 'flex') { window.viewClientDetails(l.id); }
        }, 600);
    };

    window.sendClientMessage = (userId, isUrgent = false) => {
        const msg = document.getElementById('admin-message-text').value.trim();
        if (!msg) return alert('Πληκτρολογήστε ένα μήνυμα.');
        const users = DB.getUsers();
        const u = users.find(x => x.id === userId);
        if (u) {
            if (!u.notifications) u.notifications = [];
            u.notifications.push({ id: TimeSim.getNow().getTime(), message: msg, type: isUrgent ? 'urgent' : 'normal', date: TimeSim.getNow().toISOString(), read: false });
            DB.saveUsers(users);
            
            if (isUrgent) {
                // Αυτοματοποίηση: Αν σταλεί επείγουσα ειδοποίηση, ο πελάτης μπαίνει αυτόματα στον Τειρεσία
                const tDB = DB.getTeiresias();
                if (!tDB.includes(u.taxId)) { tDB.push(u.taxId); DB.saveTeiresias(tDB); }
                alert(`Το επείγον μήνυμα στάλθηκε και ο πελάτης εισήχθη στον Τειρεσία.`);
            } else {
                alert(`Το μήνυμα στάλθηκε επιτυχώς!`);
            }
            document.getElementById('admin-message-text').value = '';
        }
    };

    window.sendOverduePDF = (userId) => {
        const users = DB.getUsers();
        const u = users.find(x => x.id === userId);
        if (!u) return;

        if (!u.notifications) u.notifications = [];
        u.notifications.push({ 
            id: TimeSim.getNow().getTime(), 
            message: `ΕΠΙΣΗΜΗ ΕΙΔΟΠΟΙΗΣΗ ΛΗΞΙΠΡΟΘΕΣΜΩΝ ΟΦΕΙΛΩΝ: Έχει εκδοθεί νέο έγγραφο καταγραφής των καθυστερημένων δόσεών σας. Παρακαλούμε <button class="btn btn-primary btn-small" onclick="window.viewOverdueDocument('${userId}')" style="margin-top: 5px; padding: 4px 10px;">📄 Προβολή PDF</button>`, 
            type: 'urgent', 
            date: TimeSim.getNow().toISOString(), 
            read: false 
        });
        DB.saveUsers(users);
        alert('Η ειδοποίηση μαζί με το PDF εστάλη στον πελάτη επιτυχώς!');
    };

    window.viewOverdueDocument = (userId) => {
        const user = DB.getUsers().find(u => u.id === userId);
        const admin = DB.getUsers().find(u => u.id === user.assignedAdminId) || { firstName: 'Τραπεζικός', lastName: 'Σύμβουλος', clientCode: '', specialty: '', email: '' };
        const overdueLoans = window.checkDebtStatus ? window.checkDebtStatus().filter(l => l.userId === userId) : [];
        const now = TimeSim.getNow();

        let tableRows = '';
        let totalDebt = 0;
        let count = 0;

        overdueLoans.forEach(l => {
            const paid = l.paidInstallments || 0;
            if (l.installments) {
                l.installments.slice(paid).forEach(inst => {
                    if (new Date(inst.dueDate) < now) {
                        tableRows += `
                            <tr style="border-bottom: 1px solid #f1f5f9;">
                                <td style="padding: 10px; text-align: left; font-size: 0.85rem;"><strong>${l.code}</strong></td>
                                <td style="padding: 10px; text-align: center; font-size: 0.85rem;">${inst.number}η</td>
                                <td style="padding: 10px; text-align: center; font-size: 0.85rem; color: #dc2626; font-weight: 700;">${new Date(inst.dueDate).toLocaleDateString('el-GR')}</td>
                                <td style="padding: 10px; text-align: right; font-size: 0.85rem; font-weight: 700;">${formatCurrency(inst.amount)} €</td>
                            </tr>
                        `;
                        totalDebt += inst.amount;
                        count++;
                    }
                });
            }
        });

        const html = `
            <div class="print-document" style="background: white; width: 100%; position: relative; padding: 2rem; box-sizing: border-box;">
                <div style="display: flex; align-items: center; gap: 2rem; margin-bottom: 3rem; padding-bottom: 2rem; border-bottom: 4px solid #dc2626;">
                    <img src="logo.png" alt="Logo" style="height: 60px; width: auto;" onerror="this.style.display='none'">
                    <div>
                        <h1 style="font-size: 2rem; font-weight: 900; color: #dc2626; margin: 0; line-height: 1.1;">Ειδοποίηση Ληξιπρόθεσμων <br> Οφειλών (Εξώδικο)</h1>
                        <p style="color: #64748b; font-size: 0.8rem; margin-top: 0.4rem; font-weight: 700; text-transform: uppercase;">Uni.W.A Bank Greece - Επίσημο Έγγραφο</p>
                    </div>
                </div>

                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 3rem; margin-bottom: 2.5rem;">
                    <div>
                        <h4 style="font-size: 0.75rem; color: #dc2626; font-weight: 800; margin-bottom: 1rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.4rem;">ΣΤΟΙΧΕΙΑ ΠΕΛΑΤΗ</h4>
                        <div style="margin-bottom:0.5rem;"><span style="font-size:0.7rem; color:#64748b; display:block;">ΟΝΟΜΑΤΕΠΩΝΥΜΟ</span><span style="font-weight:700;">${user.firstName} ${user.lastName}</span></div>
                        <div style="margin-bottom:0.5rem;"><span style="font-size:0.7rem; color:#64748b; display:block;">ΑΦΜ</span><span style="font-weight:700;">${user.taxId}</span></div>
                    </div>
                    <div>
                        <h4 style="font-size: 0.75rem; color: #dc2626; font-weight: 800; margin-bottom: 1rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.4rem;">ΣΤΟΙΧΕΙΑ ΕΓΓΡΑΦΟΥ</h4>
                        <div style="margin-bottom:0.5rem;"><span style="font-size:0.7rem; color:#64748b; display:block;">ΗΜΕΡΟΜΗΝΙΑ ΕΚΔΟΣΗΣ</span><span style="font-weight:800; color:#dc2626;">${now.toLocaleDateString('el-GR')}</span></div>
                    </div>
                </div>

                <div style="background: #fef2f2; border: 1px solid #fecaca; padding: 1.5rem; border-radius: 12px; margin-bottom: 2.5rem; text-align: center;">
                    <p style="font-size: 1rem; color: #991b1b; font-weight: 600;">
                        Σας ενημερώνουμε ότι στον λογαριασμό σας εντοπίστηκαν <strong>${count}</strong> ληξιπρόθεσμες δόσεις. 
                        Παρακαλούμε για την άμεση εξόφλησή τους για αποφυγή περαιτέρω νομικών ενεργειών.
                    </p>
                </div>

                <div class="table-scroll-container" style="margin-bottom: 4rem; border: 1px solid #e2e8f0; border-radius: 8px;">
                    <table style="width: 100%; border-collapse: collapse; background: white;">
                        <thead>
                            <tr style="background: #f1f5f9;">
                                <th style="padding: 12px; text-align: left; border-bottom: 2px solid #dc2626; font-size: 0.8rem; color: #991b1b;">ΔΑΝΕΙΟ</th>
                                <th style="padding: 12px; text-align: center; border-bottom: 2px solid #dc2626; font-size: 0.8rem; color: #991b1b;">ΔΟΣΗ</th>
                                <th style="padding: 12px; text-align: center; border-bottom: 2px solid #dc2626; font-size: 0.8rem; color: #991b1b;">ΗΜΕΡΟΜΗΝΙΑ ΛΗΞΗΣ</th>
                                <th style="padding: 12px; text-align: right; border-bottom: 2px solid #dc2626; font-size: 0.8rem; color: #991b1b;">ΠΟΣΟ (ΜΕ ΤΟΚΟ)</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${tableRows}
                            <tr style="background: #f8fafc;">
                                <td colspan="3" style="padding: 12px; text-align: right; font-weight: 800; font-size: 0.9rem;">ΣΥΝΟΛΙΚΟ ΛΗΞΙΠΡΟΘΕΣΜΟ ΧΡΕΟΣ:</td>
                                <td style="padding: 12px; text-align: right; font-weight: 900; font-size: 1.1rem; color: #dc2626;">${formatCurrency(totalDebt)} €</td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <!-- Υπογραφές -->
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4rem; margin-top: 4rem;">
                    <div style="text-align: center; border-top: 2px solid #dc2626; padding-top: 1.5rem;">
                        <p style="font-weight: 900; font-size: 0.85rem; margin-bottom: 0.5rem; text-transform: uppercase; color: #64748b;">Ο ΤΡΑΠΕΖΙΚΟΣ ΣΥΜΒΟΥΛΟΣ</p>
                        <p style="font-weight: 700; font-size: 1.1rem; color: #dc2626; margin-bottom: 0.75rem;">${admin.firstName} ${admin.lastName}</p>
                        <div style="display:flex; justify-content:center; margin-bottom:0.5rem;">${generateQRSVG('BANCO:UNI.W.A.BANK\nΟΝΟΜΑΤΕΠΩΝΥΜΟ:' + admin.firstName + ' ' + admin.lastName + '\nΚΩΔΙΚΟΣ:' + (admin.clientCode||'') + '\nΕΙΔΙΚΟΤΗΤΑ:' + (admin.specialty||'') + '\nEMAIL:' + (admin.email||''))}</div>
                        <p style="font-size: 0.75rem; color: #64748b; font-style: italic;">(Ψηφιακή Υπογραφή)</p>
                    </div>
                    <div style="text-align: center; border-top: 2px solid #dc2626; padding-top: 1.5rem;">
                        <p style="font-weight: 900; font-size: 0.85rem; margin-bottom: 0.5rem; text-transform: uppercase; color: #64748b;">Ο ΠΕΛΑΤΗΣ / ΟΦΕΙΛΕΤΗΣ</p>
                        <p style="font-weight: 700; font-size: 1.1rem; color: #dc2626; margin-bottom: 0.75rem;">${user.firstName} ${user.lastName}</p>
                        <div style="display:flex; justify-content:center; margin-bottom:0.5rem;">${generateQRSVG('BANCO:UNI.W.A.BANK\nΟΝΟΜΑΤΕΠΩΝΥΜΟ:' + user.firstName + ' ' + user.lastName + '\nΚΩΔΙΚΟΣ:' + (user.clientCode||'') + '\nΑΦΜ:' + (user.taxId||''))}</div>
                        <p style="font-size: 0.75rem; color: #64748b; font-style: italic;">(Ψηφιακή Υπογραφή)</p>
                    </div>
                </div>

                <div class="no-print" style="margin-top: 4rem; text-align: center;">
                    <button class="btn btn-danger" onclick="window.print()" style="padding: 0.8rem 2.5rem; font-weight: 700; border-radius: 12px;">🖨️ Αποθήκευση PDF / Εκτύπωση</button>
                    <button class="btn btn-outline" onclick="document.getElementById('plan-modal').style.display='none'" style="padding: 0.8rem 2.5rem; font-weight: 700; border-radius: 12px; margin-left: 1rem;">Κλείσιμο</button>
                </div>
            </div>`;
        
        const planModal = document.getElementById('plan-modal'), planContent = document.getElementById('plan-content');
        if (planModal && planContent) {
            planContent.innerHTML = html;
            planModal.style.display = 'flex';
        }
    };

    // Προ-συμπλήρωση μηνύματος για τον Τειρεσία
    window.fillTeiresiasMessage = () => {
        const area = document.getElementById('admin-message-text');
        if (area) {
            area.value = "Σας ενημερώνουμε ότι στην καρτέλα σας εκκρεμούν ληξιπρόθεσμες οφειλές. Σε περίπτωση μη άμεσης διευθέτησης της αποπληρωμής τους, η τράπεζα θα προβεί στην εισαγωγή των στοιχείων σας στη βάση δεδομένων Τειρεσίας.";
        }
    };

    // Χειροκίνητο μπλοκάρισμα χρήστη στον Τειρεσία
    window.blacklistUser = (taxId) => {
        if (confirm(`Εισαγωγή ΑΦΜ ${taxId} στον Τειρεσία;`)) {
            const tDB = DB.getTeiresias();
            if (!tDB.includes(taxId)) { 
                tDB.push(taxId); 
                DB.saveTeiresias(tDB); 
                
                // Ειδοποίηση στον πελάτη
                const users = DB.getUsers();
                const u = users.find(x => x.taxId === taxId);
                if (u) {
                    if (!u.notifications) u.notifications = [];
                    u.notifications.push({ id: TimeSim.getNow().getTime(), message: "Σας ενημερώνουμε ότι τα στοιχεία σας έχουν εισαχθεί στη βάση δεδομένων Τειρεσίας λόγω ληξιπρόθεσμων οφειλών. Η ενέργεια αυτή επηρεάζει την πιστοληπτική σας ικανότητα.", type: 'urgent', date: TimeSim.getNow().toISOString(), read: false });
                    DB.saveUsers(users);
                }

                alert('Προστέθηκε!'); 
                renderAdminDashboard(); 
            }
        }
    };

    // Εμφάνιση αναλυτικών στοιχείων πελάτη στο Admin Modal
    window.viewClientDetails = (id) => {
        const loan = DB.getLoans().find(l => l.id === id), user = DB.getUsers().find(u => u.id.toString() === loan.userId.toString()) || loan;
        const modal = document.getElementById('client-modal'), content = document.getElementById('client-details-content');
        
        const idTypeLabels = { 'identity': 'Αστυνομική Ταυτότητα', 'passport': 'Διαβατήριο', 'residence': 'Βεβαίωση Διαμονής' };
        const loanIdLabel = idTypeLabels[loan.idType || 'identity'] || 'Έγγραφο Ταυτοποίησης';
        const userIdLabel = idTypeLabels[user.idType || 'identity'] || 'Έγγραφο Ταυτοποίησης';

        const compareRow = (label, loanVal, userVal, isCurrency = false) => {
            const fmtL = isCurrency ? formatCurrency(loanVal || 0) + ' €' : loanVal;
            const fmtU = isCurrency ? formatCurrency(userVal || 0) + ' €' : userVal;
            const match = loanVal === userVal;
            const style = match ? '' : 'color: #e11d48; background: #fff1f2; padding: 2px 6px; border-radius: 4px; font-weight: bold;';
            return `
                <div class="summary-item" style="grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(0,0,0,0.05); padding: 0.5rem 0;">
                    <span class="label" style="font-weight: 600;">${label}</span>
                    <div style="text-align: right; font-size: 0.9rem;">
                        <div style="font-size: 0.8rem; color: #64748b;">Στην αίτηση: <span style="${style}">${fmtL || '-'}</span></div>
                        <div style="font-size: 0.8rem; color: #3b82f6; font-weight: 500;">Στην εγγραφή: <span>${fmtU || '-'}</span></div>
                    </div>
                </div>
            `;
        };

        content.innerHTML = `
            <div style="grid-column: 1 / -1; margin-bottom: 0.5rem; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;">
                <div style="display: flex; align-items: center; gap: 0.5rem;"><div style="width: 4px; height: 16px; background: var(--primary); border-radius: 2px;"></div><h4 style="font-size: 0.85rem; text-transform: uppercase; color: var(--primary); font-weight: 700;">Σύγκριση Στοιχείων Αίτησης vs Εγγραφής</h4></div>
                ${!loan.dataVerified ? `<button class="btn btn-outline btn-small" style="color: var(--primary); border-color: var(--primary); font-weight: 700;" onclick="window.runDataVerification('${loan.id}')">🛡️ Επαλήθευση Στοιχείων</button>` : (loan.dataVerified === 'failed' ? '<span style="color: var(--error); font-size: 0.8rem; font-weight: 700;">❌ Η Επαλήθευση Απέτυχε</span>' : '<span style="color: var(--primary); font-size: 0.8rem; font-weight: 700;">✅ Στοιχεία Επαληθευμένα</span>')}
            </div>
            
            ${compareRow('Όνομα', loan.firstName, user.firstName)}
            ${compareRow('Επώνυμο', loan.lastName, user.lastName)}
            ${compareRow('ΑΦΜ', loan.taxId, user.taxId)}
            ${compareRow('Τηλέφωνο', loan.phone, user.phone)}
            ${compareRow('Διεύθυνση', loan.address, user.address)}
            ${compareRow('Επάγγελμα', loan.job, user.job)}
            ${compareRow('Ετήσιο Εισόδημα', loan.income, user.income, true)}
            ${compareRow('Τύπος Εγγράφου', loanIdLabel, userIdLabel)}
            ${compareRow('Αριθμός Εγγράφου', loan.idNumber, user.idNumber)}
            ${compareRow('Ημερομηνία Έκδοσης', loan.idDate, user.idDate)}
            ${compareRow('Ημερομηνία Λήξης', loan.idExpiry, user.idExpiry)}
            ${compareRow('Εκδούσα Αρχή', loan.idAuthority, user.idAuthority)}
            ${compareRow('Ημερομηνία Γέννησης', loan.birthDate, user.birthDate)}
            ${compareRow('Ψηφιακή Υπογραφή', loan.signature, user.signature)}
            
            <div style="grid-column: 1 / -1; margin-top: 1rem; margin-bottom: 0.5rem; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;">
                <div style="display: flex; align-items: center; gap: 0.5rem;"><div style="width: 4px; height: 16px; background: var(--success); border-radius: 2px;"></div><h4 style="font-size: 0.85rem; text-transform: uppercase; color: var(--success); font-weight: 700;">Λοιπές Πληροφορίες</h4></div>
                ${!loan.teiresiasClean && loan.status === 'pending' ? `<button class="btn btn-outline btn-small" style="font-weight: 700;" onclick="window.runTeiresiasCheck('${loan.id}')">🔍 Επαλήθευση Τειρεσία</button>` : (loan.teiresiasClean ? '<span style="color: var(--success); font-size: 0.8rem; font-weight: 700;">✅ Επαληθευμένο (Καθαρό)</span>' : '')}
            </div>
            <div class="summary-item" style="grid-column: 1 / -1;"><span class="label">Αιτιολογία Δανείου</span><span class="value" style="font-weight: 700; color: var(--primary);">${loan.justification || '-'}</span></div>
            <div class="summary-item" style="grid-column: 1 / -1;"><span class="label">Ψηφιακή Υπογραφή</span><span class="value" style="font-family: 'Outfit', sans-serif; font-style: italic; border-bottom: 1px solid #ddd; padding-bottom: 2px;">${loan.signature || '-'}</span></div>
            
            ${loan.teiresiasClean ? `
            <div style="grid-column: 1 / -1; margin-top: 1.5rem; border-top: 1px solid rgba(0,0,0,0.1); padding-top: 1rem;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                    <div style="display: flex; align-items: center; gap: 0.5rem;"><div style="width: 4px; height: 16px; background: var(--secondary); border-radius: 2px;"></div><h4 style="font-size: 0.85rem; text-transform: uppercase; color: var(--secondary); font-weight: 700;">Αποστολή Ειδοποίησης</h4></div>
                    <button class="btn btn-text btn-small" style="color: var(--error); font-weight: 700;" onclick="window.fillTeiresiasMessage()">📝 Αυτόματο Μήνυμα Τειρεσία</button>
                </div>
                <textarea id="admin-message-text" placeholder="Πληκτρολογήστε μήνυμα προς τον πελάτη..." style="width:100%; min-height:100px; padding:1rem; border-radius:16px; border:1px solid rgba(0,0,0,0.1); margin-bottom:1rem; font-family:inherit; font-size:1rem;"></textarea>
                <div style="display:flex; gap:1rem;">
                    <button class="btn btn-outline" style="flex:1;" onclick="window.sendClientMessage('${user.id}', false)">📧 Απλό Μήνυμα</button>
                    <button class="btn btn-danger" style="flex:1;" onclick="window.sendClientMessage('${user.id}', true)">🚨 ΕΠΕΙΓΟΝ (Alert)</button>
                    ${(window.checkDebtStatus ? window.checkDebtStatus().filter(l => l.userId === user.id).length > 0 : false) ? `<button class="btn btn-primary" style="flex:1; background: #dc2626;" onclick="window.sendOverduePDF('${user.id}')">📄 PDF Εξώδικο</button>` : ''}
                </div>
            </div>

            <div style="margin-top: 1.5rem; border-top: 1px solid rgba(0,0,0,0.1); padding-top: 1rem; display: flex; gap: 1rem;">
                 ${loan.status === 'pending' ? `
                    <button class="btn btn-primary" style="flex: 1; font-weight: 700;" onclick="window.adminAction('${loan.id}', 'pre-approved')">✔️ ΠΡΟ-ΕΓΚΡΙΣΗ</button>
                    <button class="btn btn-danger" style="flex: 1; font-weight: 700;" onclick="window.adminAction('${loan.id}', 'rejected')">❌ ΑΠΟΡΡΙΨΗ</button>
                 ` : (loan.status === 'pre-approved' || loan.status === 'rejected') ? `
                    <button class="btn btn-success" style="flex: 1; font-weight: 700;" onclick="window.adminAction('${loan.id}', 'archived')">✅ ΟΡΙΣΤΙΚΗ ΕΓΚΡΙΣΗ</button>
                    <button class="btn btn-danger" style="flex: 1; font-weight: 700;" onclick="window.adminAction('${loan.id}', 'finalized_rejected')">🚫 ΟΡΙΣΤΙΚΗ ΑΠΟΡΡΙΨΗ</button>
                 ` : ''}
            </div>

            <div style="margin-top: 1.5rem; border-top: 1px solid rgba(0,0,0,0.1); padding-top: 1rem;">
                 <button class="btn btn-text btn-small" style="width:100%; color:#991b1b; background: rgba(153, 27, 27, 0.05); border-radius: 12px; font-weight: 700;" onclick="window.blacklistUser('${user.taxId}')">🚫 Οριστική Εισαγωγή στον Τειρεσία</button>
            </div>
            ` : `<div style="grid-column: 1 / -1; margin-top: 1.5rem; padding: 1rem; background: rgba(0,0,0,0.03); border-radius: 12px; text-align: center; color: var(--text-muted); font-size: 0.9rem; font-style: italic;">⚠️ Οι ενέργειες διαχείρισης θα ενεργοποιηθούν μετά την ολοκλήρωση της επαλήθευσης στοιχείων και του ελέγχου Τειρεσία.</div>`}
        `;
        modal.style.display = 'flex';
    };

    // Δημιουργία QR κώδικα από κείμενο (χρησιμοποιεί QRious/Canvas)
    function generateQRSVG(text) {
        try {
            const qr = new QRious({ value: text, size: 130, level: 'M' });
            return `<img src="${qr.toDataURL('image/png')}" style="width:130px;height:130px;display:block;">`;
        } catch(e) {
            console.error('QR error:', e);
            return `<div style="width:130px;height:130px;border:1px dashed #ccc;display:flex;align-items:center;justify-content:center;font-size:0.65rem;color:#999;">${e.message||'QR Error'}</div>`;
        }
    }

    // Παραγωγή και εμφάνιση του Πλάνου Αποπληρωμής (Repayment Plan)
    window.viewPlan = (id) => {
        const l = DB.getLoans().find(x => x.id.toString() === id.toString());
        const user = DB.getUsers().find(u => u.id.toString() === l.userId.toString()) || l;
        const baseInstallment = l.amount / l.months;
        const interestInstallment = baseInstallment * 0.1; // 10% επιτόκιο
        const totalInstallment = baseInstallment + interestInstallment;
        const admin = DB.getUsers().find(u => u.id.toString() === l.assignedAdminId.toString()) || { firstName: 'Τραπεζικός', lastName: 'Σύμβουλος' };

        const html = `
            <div class="print-document" style="background: white; width: 100%;">
                <!-- Κεφαλίδα Επισήμου Εγγράφου -->
                <div style="display: flex; align-items: center; justify-content: center; gap: 2rem; margin-bottom: 4rem; padding-bottom: 2.5rem; border-bottom: 3px solid #2563eb;">
                    <img src="logo.png" alt="Logo" style="height: 70px; width: auto;" onerror="this.style.display='none'">
                    <div style="text-align: left;">
                        <h1 style="font-size: 2.2rem; font-weight: 800; color: #0f172a; margin: 0; line-height: 1.1;">Ανάλυση Δανείου & <br> Πλάνο Αποπληρωμής</h1>
                        <p style="color: #64748b; font-size: 0.9rem; margin-top: 0.5rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.1em;">Uni.W.A Bank Greece - Επίσημο Έγγραφο</p>
                    </div>
                </div>

                <!-- Στοιχεία Πελάτη & Δανείου -->
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4rem; margin-bottom: 3rem;">
                    <div>
                        <h4 style="font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.1em; color: #2563eb; font-weight: 800; margin-bottom: 1.5rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.5rem;">ΣΤΟΙΧΕΙΑ ΠΕΛΑΤΗ</h4>
                        <div class="summary-item"><span class="label">ΚΩΔΙΚΟΣ ΑΙΤΗΣΗΣ</span><span class="value" style="color:#2563eb; font-weight: 800; font-size: 1.1rem;">${l.code}</span></div>
                        <div class="summary-item"><span class="label">ΟΝΟΜΑΤΕΠΩΝΥΜΟ</span><span class="value">${user.firstName} ${user.lastName}</span></div>
                        <div class="summary-item"><span class="label">ΑΦΜ</span><span class="value">${user.taxId}</span></div>
                        <div class="summary-item"><span class="label">ΑΡ. ΤΑΥΤΟΤΗΤΑΣ</span><span class="value">${user.idNumber || '-'}</span></div>
                    </div>
                    <div>
                        <h4 style="font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.1em; color: #2563eb; font-weight: 800; margin-bottom: 1.5rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.5rem;">ΣΤΟΙΧΕΙΑ ΔΑΝΕΙΟΥ</h4>
                        <div class="summary-item"><span class="label">ΠΟΣΟ ΔΑΝΕΙΟΥ</span><span class="value">${formatCurrency(l.amount)} €</span></div>
                        <div class="summary-item"><span class="label">ΔΙΑΡΚΕΙΑ</span><span class="value">${l.months} Μήνες</span></div>
                        <div class="summary-item"><span class="label">ΥΠΕΥΘΥΝΟΣ ΥΠΑΛΛΗΛΟΣ</span><span class="value">${admin.firstName} ${admin.lastName}</span></div>
                        <div class="summary-item"><span class="label">ΗΜΕΡΟΜΗΝΙΑ ΕΚΔΟΣΗΣ</span><span class="value">${new Date(l.date).toLocaleDateString('el-GR')}</span></div>
                        <div class="summary-item" style="grid-column: 1 / -1; margin-top: 1rem;"><span class="label">ΑΙΤΙΟΛΟΓΙΑ ΔΑΝΕΙΟΥ</span><span class="value" style="font-weight: 700; color: #1e293b;">${l.justification || '-'}</span></div>
                    </div>
                </div>

                <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 2rem; border-radius: 12px; margin-bottom: 3.5rem;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <span style="font-size: 1rem; font-weight: 800; color: #1e293b;">ΚΑΘΑΡΗ ΕΚΤΑΜΙΕΥΣΗ (85%)</span>
                        <span style="font-size: 2.2rem; color: #2563eb; font-weight: 900;">${formatCurrency(l.amount * 0.85)} €</span>
                    </div>
                </div>

                <div class="no-print" style="margin-bottom: 2.5rem; display: flex; justify-content: flex-end;">
                    <button class="btn btn-primary" onclick="window.printPlan()" style="padding: 0.8rem 2rem; font-weight: 700;">🖨️ Εκτύπωση / Αποθήκευση PDF</button>
                </div>

                <!-- Πίνακας Δόσεων (Repayment Schedule) -->
                <div class="table-scroll-container" style="margin-bottom: 5rem;">
                    <table class="plan-table" style="width: 100%;">
                        <thead>
                            <tr>
                                <th style="text-align: center;">ΔΟΣΗ</th>
                                <th style="text-align: center;">ΗΜΕΡΟΜΗΝΙΑ ΛΗΞΗΣ</th>
                                <th style="text-align: center;">ΠΟΣΟ ΠΡΟ ΤΟΚΟΥ</th>
                                <th style="text-align: center;">ΠΟΣΟ ΤΟΚΟΥ</th>
                                <th style="text-align: center;">ΠΟΣΟ ΠΛΗΡΩΜΗΣ</th>
                                <th style="text-align: center;">ΥΠΟΛΟΙΠΟ ΠΟΣΟ</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${Array.from({length: l.months}, (_, i) => {
                                const amt = parseFloat(l.amount);
                                const mths = parseInt(l.months);
                                const base = amt / mths;
                                const intr = base * 0.1;
                                const total = base + intr;
                                const remaining = total * (mths - (i + 1));
                            const inst = (l.installments || [])[i];
                            const dueDateObj = inst ? new Date(inst.dueDate) : new Date();
                            const instStatus = inst ? inst.status : (i < (l.paidInstallments || 0) ? 'paid' : 'unpaid');
                            const isOverdue = instStatus !== 'paid' && TimeSim.getNow() > dueDateObj;
                            const wasPaidLate = inst && inst.wasOverdue;
                            
                            return `
                                <tr style="${i < l.paidInstallments ? 'background: rgba(16, 185, 129, 0.05);' : (isOverdue ? 'background: rgba(239, 68, 68, 0.05);' : '')}">
                                    <td style="text-align: center;"><strong>${i+1}η</strong> ${instStatus === 'paid' ? `<span style="color:${wasPaidLate ? 'var(--warning)' : 'var(--success)'}; font-weight:bold; font-size:0.7rem; margin-left:4px;">${wasPaidLate ? 'ΛΗΞΙΠΡΟΘΕΣΜΗ-ΠΛΗΡΩΘΗΚΕ' : 'ΠΛΗΡΩΘΗΚΕ'}</span>` : (isOverdue ? '<span style="color:var(--error); font-weight:bold; font-size:0.7rem; margin-left:4px;">ΛΗΞΙΠΡΟΘΕΣΜΗ</span>' : '')}</td>
                                    <td style="text-align: center; font-weight: 700; color: ${isOverdue ? 'var(--error)' : 'inherit'};">
                                        ${dueDateObj.toLocaleDateString('el-GR')}
                                    </td>
                                    <td style="text-align: center; ${instStatus === 'paid' ? 'text-decoration: line-through; opacity: 0.6;' : ''}">${formatCurrency(base)} €</td>
                                    <td style="text-align: center; ${instStatus === 'paid' ? 'text-decoration: line-through; opacity: 0.6;' : ''}">${formatCurrency(intr)} €</td>
                                    <td style="text-align: center; font-weight:800; color:${instStatus === 'paid' ? 'var(--success)' : (isOverdue ? 'var(--error)' : '#2563eb')};">${formatCurrency(total)} €</td>
                                    <td style="text-align: center; font-weight:700; color:#1e293b;">${formatCurrency(Math.max(0, remaining))} €</td>
                                </tr>`;
                        }).join('')}
                    </tbody>
                </table>
            </div>

                <!-- Χώρος Υπογραφών (Signatures) -->
                <div class="signature-section" style="margin-top: 6rem; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 4rem; page-break-inside: avoid;">
                    <div style="text-align: center; border-top: 2px solid #0f172a; padding-top: 1.5rem;">
                        <p style="font-weight: 900; font-size: 0.9rem; margin-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.05em;">Ο ΥΠΑΛΛΗΛΟΣ</p>
                        <p style="font-weight: 700; font-size: 1.1rem; color: #1e293b; margin-bottom: 0.75rem;">${admin.firstName} ${admin.lastName}</p>
                        <div style="display:flex; justify-content:center; margin-bottom:0.5rem;">${generateQRSVG('BANCO:UNI.W.A.BANK\nΟΝΟΜΑΤΕΠΩΝΥΜΟ:' + admin.firstName + ' ' + admin.lastName + '\nΚΩΔΙΚΟΣ:' + (admin.clientCode||'') + '\nΕΙΔΙΚΟΤΗΤΑ:' + (admin.specialty||'') + '\nEMAIL:' + (admin.email||''))}</div>
                        <p style="font-size: 0.8rem; color: #64748b; font-style: italic;">(Ψηφιακή Υπογραφή)</p>
                    </div>
                    <div style="text-align: center; border-top: 2px solid #0f172a; padding-top: 1.5rem;">
                        <p style="font-weight: 900; font-size: 0.9rem; margin-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.05em;">Ο ΠΕΛΑΤΗΣ</p>
                        <p style="font-weight: 700; font-size: 1.1rem; color: #1e293b; margin-bottom: 0.75rem;">${user.firstName} ${user.lastName}</p>
                        <div style="display:flex; justify-content:center; margin-bottom:0.5rem;">${generateQRSVG('BANCO:UNI.W.A.BANK\nΟΝΟΜΑΤΕΠΩΝΥΜΟ:' + user.firstName + ' ' + user.lastName + '\nΚΩΔΙΚΟΣ:' + (user.clientCode||'') + '\nΑΦΜ:' + (user.taxId||'') + '\nΗΜΕΡ.ΓΕΝΝΗΣΗΣ:' + (user.birthDate||''))}</div>
                        <p style="font-size: 0.8rem; color: #64748b; font-style: italic;">(Ψηφιακή Υπογραφή)</p>
                    </div>
                    <div style="text-align: center; border-top: 2px solid #0f172a; padding-top: 1.5rem;">
                        <p style="font-weight: 900; font-size: 0.9rem; margin-bottom: 0.5rem; text-transform: uppercase; letter-spacing: 0.05em;">Ο ΕΓΓΥΗΤΗΣ</p>
                        <p style="font-weight: 700; font-size: 1.1rem; margin-bottom: 4rem; color: #1e293b;">........................................</p>
                        <p style="font-size: 0.8rem; color: #64748b; font-style: italic;">(Υπογραφή)</p>
                    </div>
                </div>
            </div>
        `;
        document.getElementById('plan-content').innerHTML = html; planModal.style.display = 'flex';
    };

    // Προβολή Απόδειξης Είσπραξης (Receipt)
    window.viewReceipt = (id, count, customDate = null) => {
        const l = DB.getLoans().find(x => x.id.toString() === id.toString());
        const user = DB.getCurrentUser() || DB.getUsers().find(u => u.id.toString() === l.userId.toString()) || l;
        const admin = DB.getUsers().find(u => u.id.toString() === (l.assignedAdminId || '').toString()) || { firstName: 'Τραπεζικός', lastName: 'Σύμβουλος', clientCode: '', specialty: '', email: '' };
        const base = l.amount / l.months;
        const totalPaid = (base * 1.1) * count;
        const dateStr = customDate ? new Date(customDate).toLocaleDateString('el-GR') : TimeSim.getNow().toLocaleDateString('el-GR');

        const html = `
            <div class="print-document" style="background: white; width: 100%;">
                <div style="border: 2px solid #2563eb; border-radius: 20px; padding: 3rem; background: white; position: relative;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 3rem;">
                        <div style="display: flex; align-items: center; gap: 1.5rem;">
                            <img src="logo.png" alt="Logo" style="height: 60px; width: auto;" onerror="this.style.display='none'">
                            <div>
                                <h2 style="font-size: 1.8rem; font-weight: 800; color: #2563eb; margin: 0;">Απόδειξη Είσπραξης</h2>
                                <p style="color: #64748b; font-size: 0.8rem; font-weight: 700; text-transform: uppercase;">Uni.W.A Bank Greece - Receipt</p>
                            </div>
                        </div>
                        <div style="text-align: right;">
                            <p style="font-weight: 800; font-size: 0.9rem; color: #64748b;">ΑΡΙΘΜΟΣ ΑΠΟΔΕΙΞΗΣ</p>
                            <p style="font-size: 1.2rem; font-weight: 900; color: #2563eb;">REC-${id.slice(-4)}-${count}</p>
                        </div>
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 3rem; margin-bottom: 3rem; background: #f8fafc; padding: 2rem; border-radius: 16px;">
                        <div>
                            <p style="font-size: 0.75rem; font-weight: 800; color: #64748b; text-transform: uppercase; margin-bottom: 0.5rem;">ΠΕΛΑΤΗΣ</p>
                            <p style="font-size: 1.1rem; font-weight: 700;">${user.firstName} ${user.lastName}</p>
                            <p style="color: #64748b;">ΑΦΜ: ${user.taxId}</p>
                        </div>
                        <div style="text-align: right;">
                            <p style="font-size: 0.75rem; font-weight: 800; color: #64748b; text-transform: uppercase; margin-bottom: 0.5rem;">ΣΤΟΙΧΕΙΑ ΠΛΗΡΩΜΗΣ</p>
                            <p style="font-size: 1.1rem; font-weight: 700;">Ημερομηνία: ${dateStr}</p>
                            <p style="color: #64748b;">Κωδικός Δανείου: ${l.code}</p>
                            ${l.paymentHistory && l.paymentHistory.some(h => h.date === customDate && h.wasOverdue) ? '<p style="color: #dc2626; font-weight: bold; font-size: 0.8rem; margin-top: 0.5rem;">⚠️ ΛΗΞΙΠΡΟΘΕΣΜΗ ΠΛΗΡΩΜΗ</p>' : ''}
                        </div>
                    </div>

                    <div style="margin-bottom: 3rem; padding: 1.5rem; border: 1px solid #2563eb; border-radius: 12px; display: flex; justify-content: space-between; align-items: center;">
                        <span style="font-size: 1.2rem; font-weight: 800; color: #1e293b;">ΣΥΝΟΛΙΚΟ ΠΟΣΟ ΠΛΗΡΩΜΗΣ (${count} ${count === 1 ? 'Δόση' : 'Δόσεις'}):</span>
                        <span style="font-size: 2rem; font-weight: 900; color: #2563eb;">${formatCurrency(totalPaid)} €</span>
                    </div>

                    <p style="text-align: center; font-size: 0.85rem; color: #64748b; font-style: italic; margin-bottom: 4rem;">Η πληρωμή ολοκληρώθηκε επιτυχώς μέσω του ηλεκτρονικού συστήματος της Uni.W.A Bank Greece.</p>

                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4rem; margin-top: 4rem;">
                        <div style="text-align: center; border-top: 2px solid #0f172a; padding-top: 1.5rem;">
                            <p style="font-weight: 900; font-size: 0.85rem; margin-bottom: 0.5rem; text-transform: uppercase; color: #64748b;">Ο ΤΡΑΠΕΖΙΚΟΣ ΣΥΜΒΟΥΛΟΣ</p>
                            <p style="font-weight: 700; font-size: 1.1rem; color: #1e293b; margin-bottom: 0.75rem;">${admin.firstName} ${admin.lastName}</p>
                            <div style="display:flex; justify-content:center; margin-bottom:0.5rem;">${generateQRSVG('BANCO:UNI.W.A.BANK\nΟΝΟΜΑΤΕΠΩΝΥΜΟ:' + admin.firstName + ' ' + admin.lastName + '\nΚΩΔΙΚΟΣ:' + (admin.clientCode||'') + '\nΕΙΔΙΚΟΤΗΤΑ:' + (admin.specialty||'') + '\nEMAIL:' + (admin.email||''))}</div>
                            <p style="font-size: 0.75rem; color: #64748b; font-style: italic;">(Ψηφιακή Υπογραφή)</p>
                        </div>
                        <div style="text-align: center; border-top: 2px solid #0f172a; padding-top: 1.5rem;">
                            <p style="font-weight: 900; font-size: 0.85rem; margin-bottom: 0.5rem; text-transform: uppercase; color: #64748b;">Ο ΠΕΛΑΤΗΣ</p>
                            <p style="font-weight: 700; font-size: 1.1rem; color: #1e293b; margin-bottom: 0.75rem;">${user.firstName} ${user.lastName}</p>
                            <div style="display:flex; justify-content:center; margin-bottom:0.5rem;">${generateQRSVG('BANCO:UNI.W.A.BANK\nΟΝΟΜΑΤΕΠΩΝΥΜΟ:' + user.firstName + ' ' + user.lastName + '\nΚΩΔΙΚΟΣ:' + (user.clientCode||'') + '\nΑΦΜ:' + (user.taxId||'') + '\nΗΜΕΡ.ΓΕΝΝΗΣΗΣ:' + (user.birthDate||''))}</div>
                            <p style="font-size: 0.75rem; color: #64748b; font-style: italic;">(Ψηφιακή Υπογραφή)</p>
                        </div>
                    </div>
                </div>
                
                <div class="no-print" style="margin-top: 2rem; display: flex; justify-content: center; gap: 1rem;">
                    <button class="btn btn-primary" onclick="window.printPlan()" style="padding: 0.8rem 2rem; font-weight: 700;">🖨️ Εκτύπωση Απόδειξης</button>
                    <button class="btn btn-outline" onclick="window.viewReceiptArchive('${id}')" style="padding: 0.8rem 2rem; font-weight: 700;">📂 Επιστροφή στο Αρχείο</button>
                </div>
            </div>
        `;
        document.getElementById('plan-content').innerHTML = html; planModal.style.display = 'flex';
    };

    // Προβολή Αρχείου Αποδείξεων
    window.viewReceiptArchive = (loanId) => {
        const l = DB.getLoans().find(x => x.id === loanId);
        const history = l.paymentHistory || [];
        
        const html = `
            <div style="background: white; padding: 2rem; border-radius: 20px;">
                <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 2rem; border-bottom: 2px solid #f1f5f9; padding-bottom: 1rem;">
                    <span style="font-size: 1.5rem;">📂</span>
                    <h2 style="font-size: 1.25rem; color: #0f172a;">Αρχείο Αποδείξεων Δανείου ${l.code}</h2>
                </div>
                
                ${history.length === 0 ? `
                    <div style="text-align: center; padding: 3rem; color: #64748b;">
                        <p>Δεν βρέθηκαν αποδείξεις πληρωμής για αυτό το δάνειο.</p>
                    </div>
                ` : `
                    <div style="display: flex; flex-direction: column; gap: 1rem;">
                        ${history.map((h, i) => `
                            <div style="display: flex; justify-content: space-between; align-items: center; padding: 1rem; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px;">
                                <div>
                                    <p style="font-weight: 700; color: #1e293b;">Απόδειξη #${history.length - i}</p>
                                    <p style="font-size: 0.85rem; color: #64748b;">${new Date(h.date).toLocaleDateString('el-GR')} - ${h.count} ${h.count === 1 ? 'δόση' : 'δόσεις'}</p>
                                </div>
                                <button class="btn btn-primary btn-small" onclick="window.viewReceipt('${loanId}', ${h.count}, '${h.date}')">👁️ Προβολή</button>
                            </div>
                        `).reverse().join('')}
                    </div>
                `}
                
                <div class="no-print" style="margin-top: 2rem; text-align: center;">
                    <button class="btn btn-outline" style="width: 100%;" onclick="document.getElementById('plan-modal').style.display='none'">Κλείσιμο</button>
                </div>
            </div>
        `;
        document.getElementById('plan-content').innerHTML = html; planModal.style.display = 'flex';
    };

    window.printPlan = () => {
        window.print();
    };

    function getRiskLevel(f) { 
        if (f < 0.02) return { label: 'Χαμηλό', class: 'risk-low', suggestion: '✅ Έγκριση' }; 
        if (f < 0.05) return { label: 'Μέτριο', class: 'risk-medium', suggestion: '⚖️ Επεξεργασία / Έλεγχος' }; 
        if (f < 0.1) return { label: 'Υψηλό', class: 'risk-high', suggestion: '⚠️ Απόρριψη / Εγγυήσεις' }; 
        return { label: 'Extreme', class: 'risk-extreme', suggestion: '🚫 Απόρριψη' }; 
    }
    function translateStatus(s, isUserView = false) { 
        const m = { 'pending': 'Εκκρεμεί', 'pre-approved': 'Προ-Έγκριση', 'rejected': 'Απόρριψη', 'archived': 'Εγκρίθηκε', 'finalized_rejected': 'Απορρίφθηκε', 'returned': 'Επιστροφή (Απαιτείται Διόρθωση)' }; 
        if (isUserView && (s === 'rejected' || s === 'pre-approved')) return 'Εκκρεμεί';
        return m[s] || s; 
    }

    // Κλείσιμο όλων των Modals
    document.querySelectorAll('.close-modal, .close-plan-modal, .close-client-modal, .close-rejection-modal').forEach(b => b.onclick = () => document.querySelectorAll('.modal').forEach(m => m.style.display = 'none'));
    
    // Λειτουργία Πληρωμής Δόσεων
    window.payInstallment = (loanId, count) => {
        const loans = DB.getLoans();
        const l = loans.find(x => x.id === loanId);
        if (l) {
            const nowIso = TimeSim.getNow().toISOString();
            if (!l.paymentHistory) l.paymentHistory = [];
            
            l.paidInstallments = l.paidInstallments || 0;
            
            let paidCount = 0;
            // Μετατρέπουμε το count σε Number για ασφάλεια
            const maxToPay = Number(count);
            
            let isOverdueTransaction = false;
            for (let i = 0; i < maxToPay; i++) {
                const idx = l.paidInstallments;
                if (idx < l.months) {
                    if (l.installments && l.installments[idx]) {
                        l.installments[idx].status = 'paid';
                        l.installments[idx].paymentDate = nowIso;
                        if (new Date(l.installments[idx].dueDate) < TimeSim.getNow()) {
                            l.installments[idx].wasOverdue = true;
                            isOverdueTransaction = true;
                        }
                    }
                    l.paidInstallments++;
                    paidCount++;
                }
            }
            
            if (paidCount > 0) {
                l.paymentHistory.push({ date: nowIso, count: paidCount, wasOverdue: isOverdueTransaction });
                
                if (l.paidInstallments >= l.months) {
                    l.paidInstallments = l.months;
                    l.payoffDate = nowIso;
                }

                DB.saveLoans(loans);
                alert(`Επιτυχής πληρωμή ${paidCount} ${paidCount === 1 ? 'δόσης' : 'δόσεων'}!`);
                
                // Ειδοποίηση στον υπάλληλο
                const allUsers = DB.getUsers();
                const adminIdx = allUsers.findIndex(u => u.id === l.assignedAdminId);
                if (adminIdx !== -1) {
                    if (!allUsers[adminIdx].notifications) allUsers[adminIdx].notifications = [];
                    const customer = DB.getCurrentUser() || allUsers.find(u => u.id === l.userId);
                    const customerName = customer ? `${customer.firstName} ${customer.lastName}` : 'Πελάτης';
                    allUsers[adminIdx].notifications.push({
                        id: TimeSim.getNow().getTime(),
                        message: `ΠΛΗΡΩΜΗ ΔΟΣΗΣ: Ο πελάτης ${customerName} πλήρωσε ${paidCount} ${paidCount === 1 ? 'δόση' : 'δόσεις'} για το δάνειο ${l.code}.`,
                        type: 'info',
                        date: TimeSim.getNow().toISOString(),
                        read: false
                    });
                    DB.saveUsers(allUsers);
                }
                
                // Εμφάνιση ΜΟΝΟ της απόδειξης πρώτα. Περάστε το paidCount!
                window.viewReceipt(loanId, paidCount);
                
                renderUserDashboard(DB.getCurrentUser());
                if (document.getElementById('plan-modal') && document.getElementById('plan-modal').style.display === 'flex') {
                    window.renderPlanTable(loanId);
                }
            } else {
                alert('Σφάλμα: Δεν έγινε καμία πληρωμή (το δάνειο έχει ήδη εξοφληθεί ή υπήρξε σφάλμα υπολογισμού).');
            }
        }
    };

    window.payInstallments = (loanId) => {
        const countInput = document.getElementById(`pay-count-${loanId}`);
        const count = countInput ? parseInt(countInput.value) : 1;
        window.payInstallment(loanId, count);
    };

    // Επιβεβαίωση Εξόφλησης από τον Υπάλληλο
    window.acknowledgePayoff = (loanId) => {
        const loans = DB.getLoans();
        const l = loans.find(x => x.id === loanId);
        if (l) {
            l.acknowledgedPayoff = true;
            DB.saveLoans(loans);
            const users = DB.getUsers();
            const u = users.find(x => x.id === l.userId);
            if (u) {
                if (!u.notifications) u.notifications = [];
                u.notifications.push({ id: TimeSim.getNow().getTime(), message: `Συγχαρητήρια! Το δάνειό σας με κωδικό ${l.code} εξοφλήθηκε πλήρως. Μπορείτε πλέον να κατεβάσετε την επίσημη βεβαίωση εξόφλησης.`, type: 'normal', date: TimeSim.getNow().toISOString(), read: false });
                DB.saveUsers(users);
            }
            alert('Η εξόφληση επιβεβαιώθηκε.');
            renderAdminDashboard();
        }
    };

    // Προβολή Βεβαίωσης Εξόφλησης (Επίσημο Έγγραφο με Σφραγίδα)
    window.viewPayoffCertificate = (loanId) => {
        const l = DB.getLoans().find(x => x.id.toString() === loanId.toString());
        const user = DB.getUsers().find(u => u.id.toString() === l.userId.toString()) || l;
        const admin = DB.getUsers().find(u => u.id.toString() === l.assignedAdminId.toString()) || { firstName: 'Τραπεζικός', lastName: 'Σύμβουλος' };
        
        const baseInstallment = l.amount / l.months;
        const interestInstallment = baseInstallment * 0.1;
        const totalInstallment = baseInstallment + interestInstallment;
        const payoffDate = l.payoffDate ? new Date(l.payoffDate).toLocaleDateString('el-GR') : TimeSim.getNow().toLocaleDateString('el-GR');

        const html = `
            <div class="print-document" style="background: white; width: 100%; position: relative; padding: 2rem; box-sizing: border-box;">
                <!-- ΚΟΚΚΙΝΗ ΣΦΡΑΓΙΔΑ ΕΞΟΦΛΗΣΗΣ -->
                <div style="position: absolute; top: 140px; right: 40px; border: 6px double #dc2626; color: #dc2626; padding: 10px 20px; font-family: 'Outfit', sans-serif; font-weight: 900; font-size: 2.2rem; text-transform: uppercase; transform: rotate(12deg); opacity: 0.9; z-index: 100; background: white; border-radius: 8px; text-align: center;">
                    ΕΞΟΦΛΗΘΗ<br>
                    <span style="font-size: 1rem;">${payoffDate}</span>
                </div>

                <!-- Κεφαλίδα -->
                <div style="display: flex; align-items: center; gap: 2rem; margin-bottom: 3rem; padding-bottom: 2rem; border-bottom: 4px solid #10b981;">
                    <img src="logo.png" alt="Logo" style="height: 60px; width: auto;" onerror="this.style.display='none'">
                    <div>
                        <h1 style="font-size: 2rem; font-weight: 900; color: #064e3b; margin: 0; line-height: 1.1;">Πιστοποιητικό Πλήρους <br> Εξόφλησης Δανείου</h1>
                        <p style="color: #64748b; font-size: 0.8rem; margin-top: 0.4rem; font-weight: 700; text-transform: uppercase;">Uni.W.A Bank Greece - Επίσημο Έγγραφο (v2.1)</p>
                    </div>
                </div>

                <!-- Στοιχεία -->
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 3rem; margin-bottom: 2.5rem;">
                    <div>
                        <h4 style="font-size: 0.75rem; color: #10b981; font-weight: 800; margin-bottom: 1rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.4rem;">ΣΤΟΙΧΕΙΑ ΠΕΛΑΤΗ</h4>
                        <div style="margin-bottom:0.5rem;"><span style="font-size:0.7rem; color:#64748b; display:block;">ΟΝΟΜΑΤΕΠΩΝΥΜΟ</span><span style="font-weight:700;">${user.firstName} ${user.lastName}</span></div>
                        <div style="margin-bottom:0.5rem;"><span style="font-size:0.7rem; color:#64748b; display:block;">ΑΦΜ</span><span style="font-weight:700;">${user.taxId}</span></div>
                        <div><span style="font-size:0.7rem; color:#64748b; display:block;">ΑΡ. ΤΑΥΤΟΤΗΤΑΣ</span><span style="font-weight:700;">${user.idNumber || '-'}</span></div>
                    </div>
                    <div>
                        <h4 style="font-size: 0.75rem; color: #10b981; font-weight: 800; margin-bottom: 1rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.4rem;">ΣΤΟΙΧΕΙΑ ΔΑΝΕΙΟΥ</h4>
                        <div style="margin-bottom:0.5rem;"><span style="font-size:0.7rem; color:#64748b; display:block;">ΚΩΔΙΚΟΣ ΣΥΜΒΑΣΗΣ</span><span style="font-weight:800; color:#064e3b;">${l.code}</span></div>
                        <div style="margin-bottom:0.5rem;"><span style="font-size:0.7rem; color:#64748b; display:block;">ΑΡΧΙΚΟ ΠΟΣΟ</span><span style="font-weight:700;">${formatCurrency(l.amount)} €</span></div>
                        <div><span style="font-size:0.7rem; color:#64748b; display:block;">ΗΜΕΡΟΜΗΝΙΑ ΕΞΟΦΛΗΣΗΣ</span><span style="font-weight:800; color:#059669;">${payoffDate}</span></div>
                    </div>
                </div>

                <div style="background: #f0fdf4; border: 1px solid #bbf7d0; padding: 1.5rem; border-radius: 12px; margin-bottom: 2.5rem; text-align: center;">
                    <p style="font-size: 1rem; color: #064e3b; font-weight: 600;">
                        Η τράπεζα Uni.W.A Bank Greece βεβαιώνει την ολοσχερή εξόφληση του δανείου. 
                        Ο λογαριασμός έχει κλείσει με <strong>ΜΗΔΕΝΙΚΟ ΥΠΟΛΟΙΠΟ</strong>.
                    </p>
                </div>

                <!-- Πίνακας Δόσεων (Υποχρεωτικά 3 στήλες) -->
                <div style="margin-bottom: 4rem; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
                    <table style="width: 100%; border-collapse: collapse; background: white;">
                        <thead>
                            <tr style="background: #f1f5f9;">
                                <th style="padding: 12px; text-align: left; border-bottom: 2px solid #10b981; font-size: 0.8rem; color: #064e3b;">ΔΟΣΗ</th>
                                <th style="padding: 12px; text-align: center; border-bottom: 2px solid #10b981; font-size: 0.8rem; color: #064e3b;">ΠΟΣΟ ΠΛΗΡΩΜΗΣ</th>
                                <th style="padding: 12px; text-align: right; border-bottom: 2px solid #10b981; font-size: 0.8rem; color: #064e3b;">ΚΑΤΑΣΤΑΣΗ</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${Array.from({length: l.months}, (_, i) => `
                                <tr style="border-bottom: 1px solid #f1f5f9;">
                                    <td style="padding: 10px; text-align: left; font-size: 0.85rem;"><strong>${i+1}η</strong></td>
                                    <td style="padding: 10px; text-align: center; font-size: 0.85rem; font-weight: 700;">${formatCurrency(totalInstallment)} €</td>
                                    <td style="padding: 10px; text-align: right; font-size: 0.85rem; color: ${l.installments && l.installments[i] && l.installments[i].wasOverdue ? '#dc2626' : '#059669'}; font-weight: 800;">
                                        ${l.installments && l.installments[i] && l.installments[i].wasOverdue ? '⚠️ ΛΗΞΙΠΡΟΘΕΣΜΗ' : '✅ ΕΞΟΦΛΗΘΗ'}
                                    </td>
                                </tr>`).join('')}
                        </tbody>
                    </table>
                </div>

                <!-- Υπογραφές -->
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4rem; margin-top: 4rem;">
                    <div style="text-align: center; border-top: 2px solid #064e3b; padding-top: 1.5rem;">
                        <p style="font-weight: 900; font-size: 0.85rem; margin-bottom: 0.5rem; text-transform: uppercase; color: #64748b;">Ο ΤΡΑΠΕΖΙΚΟΣ ΣΥΜΒΟΥΛΟΣ</p>
                        <p style="font-weight: 700; font-size: 1.1rem; color: #064e3b; font-family: 'Outfit', sans-serif; font-style: italic; margin-bottom: 0.75rem;">${admin.firstName} ${admin.lastName}</p>
                        <div style="display:flex; justify-content:center; margin-bottom:0.5rem;">${generateQRSVG('BANCO:UNI.W.A.BANK\nΟΝΟΜΑΤΕΠΩΝΥΜΟ:' + admin.firstName + ' ' + admin.lastName + '\nΚΩΔΙΚΟΣ:' + (admin.clientCode||'') + '\nΕΙΔΙΚΟΤΗΤΑ:' + (admin.specialty||'') + '\nEMAIL:' + (admin.email||''))}</div>
                        <p style="font-size: 0.75rem; color: #64748b; font-style: italic;">(Ψηφιακή Υπογραφή)</p>
                    </div>
                    <div style="text-align: center; border-top: 2px solid #064e3b; padding-top: 1.5rem;">
                        <p style="font-weight: 900; font-size: 0.85rem; margin-bottom: 0.5rem; text-transform: uppercase; color: #64748b;">Ο ΠΕΛΑΤΗΣ / ΔΑΝΕΙΟΛΗΠΤΗΣ</p>
                        <p style="font-weight: 700; font-size: 1.1rem; color: #064e3b; font-family: 'Outfit', sans-serif; font-style: italic; margin-bottom: 0.75rem;">${user.firstName} ${user.lastName}</p>
                        <div style="display:flex; justify-content:center; margin-bottom:0.5rem;">${generateQRSVG('BANCO:UNI.W.A.BANK\nΟΝΟΜΑΤΕΠΩΝΥΜΟ:' + user.firstName + ' ' + user.lastName + '\nΚΩΔΙΚΟΣ:' + (user.clientCode||'') + '\nΑΦΜ:' + (user.taxId||'') + '\nΗΜΕΡ.ΓΕΝΝΗΣΗΣ:' + (user.birthDate||''))}</div>
                        <p style="font-size: 0.75rem; color: #64748b; font-style: italic;">(Ψηφιακή Υπογραφή)</p>
                    </div>
                </div>

                <div class="no-print" style="margin-top: 4rem; text-align: center;">
                    <button class="btn btn-success" onclick="window.print()" style="padding: 0.8rem 2.5rem; font-weight: 700; border-radius: 12px;">🖨️ Εκτύπωση Βεβαίωσης</button>
                </div>
            </div>`;
        
        const planModal = document.getElementById('plan-modal'), planContent = document.getElementById('plan-content');
        if (planModal && planContent) {
            planContent.innerHTML = html;
            planModal.style.display = 'flex';
        }
    };

    // Διαγραφή Μεμονωμένου Δανείου
    window.deleteLoan = (id) => {
        if (!confirm('⚠️ ΠΡΟΣΟΧΗ! Θέλετε να διαγράψετε οριστικά αυτή την αίτηση δανείου; Η ενέργεια δεν αναιρείται.')) return;
        const loans = DB.getLoans().filter(l => l.id !== id);
        DB.saveLoans(loans);
        renderAdminDashboard();
    };

    // Διαγραφή Μεμονωμένου Χρήστη (Πελάτη)
    window.deleteUser = (id) => {
        const users = DB.getUsers();
        const u = users.find(x => x.id === id);
        if (!u) return;
        
        if (!confirm(`⚠️ ΠΡΟΣΟΧΗ! Θέλετε να διαγράψετε οριστικά τον πελάτη [${u.clientCode || u.taxId}];\n\nΘα διαγραφούν επίσης όλες οι αιτήσεις δανείων του.`)) return;
        
        const newUsers = users.filter(x => x.id !== id);
        const newLoans = DB.getLoans().filter(l => l.userId !== id);
        
        DB.saveUsers(newUsers);
        DB.saveLoans(newLoans);
        renderAdminDashboard();
    };

    // Έναρξη της εφαρμογής
    // --- Λογική Μαζικής Διαγραφής ---

    window.toggleAllCheckboxes = (className, isChecked, btnId) => {
        document.querySelectorAll('.' + className).forEach(cb => cb.checked = isChecked);
        window.updateBulkBtnVisibility(className, btnId);
    };

    window.updateBulkBtnVisibility = (className, btnId) => {
        const checkedCount = document.querySelectorAll(`.${className}:checked`).length;
        const btn = document.getElementById(btnId);
        if (btn) btn.style.display = checkedCount > 0 ? 'block' : 'none';
    };

    window.handleTeiresiasBulkDelete = () => {
        const selectedTaxIds = Array.from(document.querySelectorAll('.teiresias-checkbox:checked')).map(cb => cb.value);
        if (selectedTaxIds.length === 0) return;

        if (confirm(`⚠️ ΠΡΟΣΟΧΗ: Πρόκειται να διαγράψετε ${selectedTaxIds.length} εγγραφές από τον Τειρεσία. Η ενέργεια είναι οριστική. Συνέχεια;`)) {
            let tDB = DB.getTeiresias();
            const newTDB = tDB.filter(id => !selectedTaxIds.includes(id));
            DB.saveTeiresias(newTDB);
            
            // Ειδοποίηση πελατών
            const users = DB.getUsers();
            selectedTaxIds.forEach(taxId => {
                const u = users.find(x => x.taxId === taxId);
                if (u) {
                    if (!u.notifications) u.notifications = [];
                    u.notifications.push({ id: TimeSim.getNow().getTime(), message: "Τα στοιχεία σας αφαιρέθηκαν από τη βάση δεδομένων Τειρεσίας.", type: 'normal', date: TimeSim.getNow().toISOString(), read: false });
                }
            });
            DB.saveUsers(users);

            renderTeiresiasList();
            renderAdminClients();
            alert('Η μαζική διαγραφή ολοκληρώθηκε επιτυχώς.');
        }
    };

    window.handleClientsBulkDelete = () => {
        const selectedUserIds = Array.from(document.querySelectorAll('.client-checkbox:checked')).map(cb => cb.value);
        if (selectedUserIds.length === 0) return;

        if (confirm(`⚠️ ΚΡΙΣΙΜΗ ΕΝΕΡΓΕΙΑ: Πρόκειται να διαγράψετε οριστικά ${selectedUserIds.length} πελάτες ΚΑΙ όλα τα συνδεδεμένα δάνεια τους. Θέλετε να συνεχίσετε;`)) {
            let users = DB.getUsers();
            let loans = DB.getLoans();
            
            const newUsers = users.filter(u => !selectedUserIds.includes(u.id));
            const newLoans = loans.filter(l => !selectedUserIds.includes(l.userId));
            
            DB.saveUsers(newUsers);
            DB.saveLoans(newLoans);
            
            renderAdminDashboard();
            alert('Η μαζική διαγραφή πελατών και δανείων ολοκληρώθηκε.');
        }
    };

    // --- Βοηθητικές Συναρτήσεις Χρέους ---

    window.checkDebtStatus = () => {
        const loans = DB.getLoans().filter(l => l.status === 'archived');
        const now = TimeSim.getNow();
        return loans.filter(l => {
            if (!l.approvalDate) return false;
            const start = new Date(l.approvalDate);
            const monthsPassed = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
            const delay = monthsPassed - l.paidInstallments;
            return delay >= 3;
        });
    };

    // Αποστολή μηνύματος στον πελάτη από τον υπάλληλο
    window.sendClientMessage = (userId, isUrgent = false) => {
        const msg = document.getElementById('admin-message-text')?.value.trim();
        if (!msg) return alert('Πληκτρολογήστε ένα μήνυμα.');
        const users = DB.getUsers();
        const u = users.find(x => x.id === userId);
        if (u) {
            if (!u.notifications) u.notifications = [];
            u.notifications.push({ id: TimeSim.getNow().getTime(), message: msg, type: isUrgent ? 'urgent' : 'normal', date: TimeSim.getNow().toISOString(), read: false });
            DB.saveUsers(users);
            
            if (isUrgent) {
                const tDB = DB.getTeiresias();
                if (!tDB.includes(u.taxId)) { tDB.push(u.taxId); DB.saveTeiresias(tDB); }
                alert(`Το επείγον μήνυμα στάλθηκε και ο πελάτης εισήχθη στον Τειρεσία.`);
            } else {
                alert(`Το μήνυμα στάλθηκε επιτυχώς!`);
            }
            const area = document.getElementById('admin-message-text');
            if (area) area.value = '';
        }
    };

    window.fillTeiresiasMessage = () => {
        const area = document.getElementById('admin-message-text');
        if (area) {
            area.value = "Σας ενημερώνουμε ότι στην καρτέλα σας εκκρεμούν ληξιπρόθεσμες οφειλές. Σε περίπτωση μη άμεσης διευθέτησης της αποπληρωμής τους, η τράπεζα θα προβεί στην εισαγωγή των στοιχείων σας στη βάση δεδομένων Τειρεσίας.";
        }
    };

    window.blacklistUser = (taxId) => {
        if (confirm(`Εισαγωγή ΑΦΜ ${taxId} στον Τειρεσία;`)) {
            const tDB = DB.getTeiresias();
            if (!tDB.includes(taxId)) { 
                tDB.push(taxId); 
                DB.saveTeiresias(tDB); 
                const users = DB.getUsers();
                const u = users.find(x => x.taxId === taxId);
                if (u) {
                    if (!u.notifications) u.notifications = [];
                    u.notifications.push({ id: TimeSim.getNow().getTime(), message: "Σας ενημερώνουμε ότι τα στοιχεία σας έχουν εισαχθεί στη βάση δεδομένων Τειρεσίας λόγω ληξιπρόθεσμων οφειλών.", type: 'urgent', date: TimeSim.getNow().toISOString(), read: false });
                    DB.saveUsers(users);
                }
                alert('Προστέθηκε!'); 
                renderAdminDashboard(); 
            }
        }
    };

    window.deleteLoan = (id) => {
        if (!confirm('⚠️ ΠΡΟΣΟΧΗ! Θέλετε να διαγράψετε οριστικά αυτή την αίτηση δανείου; Η ενέργεια δεν αναιρείται.')) return;
        const loans = DB.getLoans().filter(l => l.id !== id);
        DB.saveLoans(loans);
        renderAdminDashboard();
    };

    window.deleteUser = (id) => {
        const users = DB.getUsers();
        const u = users.find(x => x.id === id);
        if (!u) return;
        if (!confirm(`⚠️ ΠΡΟΣΟΧΗ! Θέλετε να διαγράψετε οριστικά τον πελάτη [${u.clientCode || u.taxId}];\n\nΘα διαγραφούν επίσης όλες οι αιτήσεις δανείων του.`)) return;
        const newUsers = users.filter(x => x.id !== id);
        const newLoans = DB.getLoans().filter(l => l.userId !== id);
        DB.saveUsers(newUsers);
        DB.saveLoans(newLoans);
        renderAdminDashboard();
    };

    window.checkDebtStatus = () => {
        const loans = DB.getLoans().filter(l => l.status === 'archived');
        const now = TimeSim.getNow();
        const overdue = [];
        
        loans.forEach(l => {
            const paid = l.paidInstallments || 0;
            if (paid < l.months) {
                // Αν υπάρχουν δόσεις (από νέο κώδικα)
                if (l.installments && l.installments.length > 0) {
                    const nextInst = l.installments[paid];
                    if (nextInst && new Date(nextInst.dueDate) < now) {
                        overdue.push(l);
                    }
                } else if (l.approvalDate) {
                    // Παλιός κώδικας χωρίς installments array
                    const appDate = new Date(l.approvalDate);
                    const expectedPaid = ((now.getFullYear() - appDate.getFullYear()) * 12) + (now.getMonth() - appDate.getMonth());
                    if (paid < expectedPaid) {
                        overdue.push(l);
                    }
                }
            }
        });
        return overdue;
    };

    window.checkOverdueDebts = () => {
        const overdueLoans = window.checkDebtStatus();
        const users = DB.getUsers();
        const teiresias = DB.getTeiresias();
        const alertsContainer = document.getElementById('overdue-debt-alerts');
        if (!alertsContainer) return;

        // Φιλτράρουμε μόνο αυτούς που ΔΕΝ είναι ήδη στον Τειρεσία
        const highRiskLoans = overdueLoans.filter(l => !teiresias.includes(users.find(u => u.id === l.userId)?.taxId));

        if (highRiskLoans.length > 0) {
            alertsContainer.innerHTML = highRiskLoans.map(l => {
                const u = users.find(x => x.id === l.userId);
                let delayedCount = 0;
                const paid = l.paidInstallments || 0;
                const now = TimeSim.getNow();
                if (l.installments) {
                    l.installments.slice(paid).forEach(inst => {
                        if (new Date(inst.dueDate) < now) delayedCount++;
                    });
                } else if (l.approvalDate) {
                    const appDate = new Date(l.approvalDate);
                    delayedCount = ((now.getFullYear() - appDate.getFullYear()) * 12 + (now.getMonth() - appDate.getMonth())) - paid;
                }

                return `
                    <div class="alert alert-error" style="display: flex; justify-content: space-between; align-items: center; background: #fff1f2; border-left: 4px solid var(--error); padding: 1rem; border-radius: 12px; margin-bottom: 0.5rem;">
                        <div>
                            <strong style="color: var(--error);">⚠️ ΣΗΜΑΝΣΗ ΚΑΘΥΣΤΕΡΗΣΗΣ:</strong> Ο πελάτης <strong>${u?.clientCode || u?.taxId}</strong> 
                            έχει καθυστερήσει <strong>${delayedCount}</strong> δόσεις στο δάνειο ${l.code}.
                        </div>
                        <button class="btn btn-danger btn-small" style="width: auto; padding: 0.5rem 1rem;" onclick="window.addManualTeiresiasByTaxId('${u?.taxId}')">Προσθήκη στον Τειρεσία</button>
                    </div>
                `;
            }).join('');
        } else {
            alertsContainer.innerHTML = '';
        }
        updateAdminNotifBadge();
    };

    window.addManualTeiresiasByTaxId = (taxId) => {
        if (confirm(`Επιβεβαιώνετε την προσθήκη του ΑΦΜ ${taxId} στον Τειρεσία λόγω ληξιπρόθεσμων οφειλών;`)) {
            const tDB = DB.getTeiresias();
            if (!tDB.includes(taxId)) {
                tDB.push(taxId);
                DB.saveTeiresias(tDB);
                
                // Ειδοποίηση
                const users = DB.getUsers();
                const u = users.find(x => x.taxId === taxId);
                if (u) {
                    if (!u.notifications) u.notifications = [];
                    u.notifications.push({ 
                        id: TimeSim.getNow().getTime(), 
                        message: "ΠΡΟΣΟΧΗ: Τα στοιχεία σας καταχωρήθηκαν στη βάση Τειρεσίας λόγω παρατεταμένης καθυστέρησης δόσεων.", 
                        type: 'urgent', 
                        date: TimeSim.getNow().toISOString(), 
                        read: false 
                    });
                    DB.saveUsers(users);
                }
                
                renderAdminDashboard();
                alert('Ο πελάτης καταχωρήθηκε επιτυχώς.');
            }
        }
    };

    // --- Σύστημα Ειδοποιήσεων & Ρολογιού ---

    window.refreshClock = () => {
        const clock = document.getElementById('virtual-clock-display');
        if (clock) {
            const now = TimeSim.getNow();
            clock.textContent = now.toLocaleDateString('el-GR') + ' ' + now.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', hour12: false });
        }
    };

    window.checkInstallmentReminders = () => {
        const loans = DB.getLoans().filter(l => l.status === 'archived');
        const users = DB.getUsers();
        const now = TimeSim.getNow();
        let updated = false;

        loans.forEach(l => {
            const nextIdx = l.paidInstallments || 0;
            if (nextIdx < l.months && l.installments && l.installments.length > 0) {
                const nextInst = l.installments[nextIdx];
                if (nextInst) {
                    const dueDate = new Date(nextInst.dueDate);
                    const diffDays = (dueDate - now) / (1000 * 60 * 60 * 24);

                    // Ειδοποίηση αν λήγει σε λιγότερο από 3 ημέρες (εικονικές) και δεν έχει σταλεί ειδοποίηση σήμερα
                    if (diffDays >= 0 && diffDays <= 3) {
                        const u = users.find(x => x.id === l.userId);
                        const lastReminderKey = `last_reminder_${l.id}_${nextInst.number}`;
                        const lastReminderDate = localStorage.getItem(lastReminderKey);
                        
                        // Μία ειδοποίηση ανά "εικονική" ημέρα
                        if (lastReminderDate !== now.toLocaleDateString('el-GR')) {
                            if (u) {
                                if (!u.notifications) u.notifications = [];
                                u.notifications.push({
                                    id: TimeSim.getNow().getTime(),
                                    message: `ΥΠΕΝΘΥΜΙΣΗ: Η δόση #${nextInst.number} του δανείου σας ${l.code} λήγει στις ${dueDate.toLocaleDateString('el-GR')}. Παρακαλούμε για την έγκαιρη εξόφληση.`,
                                    type: 'normal',
                                    date: TimeSim.getNow().toISOString(),
                                    read: false
                                });
                            }
                            localStorage.setItem(lastReminderKey, now.toLocaleDateString('el-GR'));
                            updated = true;
                        }
                    } else if (diffDays < 0) {
                        // Ειδοποίηση ότι η δόση ΕΛΗΞΕ (Ληξιπρόθεσμη)
                        const u = users.find(x => x.id === l.userId);
                        const overdueKey = `overdue_notice_${l.id}_${nextInst.number}`;
                        
                        // Στέλνεται ΜΟΝΟ μια φορά όταν λήξει
                        if (!localStorage.getItem(overdueKey)) {
                            if (u) {
                                if (!u.notifications) u.notifications = [];
                                u.notifications.push({
                                    id: TimeSim.getNow().getTime(),
                                    message: `ΛΗΞΙΠΡΟΘΕΣΜΗ ΟΦΕΙΛΗ: Η δόση #${nextInst.number} του δανείου σας ${l.code} (έληξε στις ${dueDate.toLocaleDateString('el-GR')}) κατέστη ληξιπρόθεσμη. Παρακαλούμε για την άμεση εξόφλησή της.`,
                                    type: 'urgent',
                                    date: TimeSim.getNow().toISOString(),
                                    read: false
                                });
                            }
                            localStorage.setItem(overdueKey, 'sent');
                            updated = true;
                        }
                    }
                }
            }
        });

        // Μηνιαία υπενθύμιση για όσους έχουν ήδη ληξιπρόθεσμες οφειλές
        const currentMonthKey = `${now.getFullYear()}_${now.getMonth()}`;
        const overdueLoans = window.checkDebtStatus ? window.checkDebtStatus() : [];
        const overdueUserIds = [...new Set(overdueLoans.map(l => l.userId))];

        overdueUserIds.forEach(userId => {
            const u = users.find(x => x.id === userId);
            if (u) {
                const monthlyKey = `monthly_overdue_${u.id}_${currentMonthKey}`;
                if (!localStorage.getItem(monthlyKey)) {
                    if (!u.notifications) u.notifications = [];
                    u.notifications.push({
                        id: TimeSim.getNow().getTime(),
                        message: `ΜΗΝΙΑΙΑ ΕΝΗΜΕΡΩΣΗ: Ο λογαριασμός σας εμφανίζει ενεργές ληξιπρόθεσμες οφειλές (λήξεις παλαιότερων μηνών). Παρακαλούμε τακτοποιήστε τις άμεσα για να αποφύγετε περαιτέρω κυρώσεις.`,
                        type: 'urgent',
                        date: TimeSim.getNow().toISOString(),
                        read: false
                    });
                    localStorage.setItem(monthlyKey, 'sent');
                    updated = true;
                }
            }
        });

        // Έλεγχος 2μήνου για επικαιροποίηση προφίλ
        users.forEach(u => {
            if (u.role !== 'admin') {
                const lastUpdateStr = u.lastProfileUpdateDate || u.registrationDate;
                if (lastUpdateStr) {
                    const lastUpdateDate = new Date(lastUpdateStr);
                    const diffMonths = (now.getFullYear() - lastUpdateDate.getFullYear()) * 12 + (now.getMonth() - lastUpdateDate.getMonth());
                    
                    if (diffMonths >= 6) {
                        const profileUpdateKey = `profile_update_notice_${u.id}_${now.getFullYear()}_${now.getMonth()}`;
                        if (!localStorage.getItem(profileUpdateKey)) {
                            if (!u.notifications) u.notifications = [];
                            u.notifications.push({
                                id: TimeSim.getNow().getTime(),
                                message: `ΑΠΑΙΤΕΙΤΑΙ ΕΠΙΚΑΙΡΟΠΟΙΗΣΗ ΣΤΟΙΧΕΙΩΝ: Έχουν παρέλθει 6 μήνες από την τελευταία επικαιροποίηση του προφίλ σας. Παρακαλούμε μεταβείτε στο "Προφίλ" και υποβάλετε τα τρέχοντα στοιχεία σας.`,
                                type: 'urgent',
                                date: TimeSim.getNow().toISOString(),
                                read: false
                            });
                            localStorage.setItem(profileUpdateKey, 'sent');
                            updated = true;
                        }
                    }
                }
            }
        });

        if (updated) DB.saveUsers(users);
    };

    // --- Data Migration (Για συμβατότητα με παλιά δεδομένα) ---
    function migrateData() {
        const loans = DB.getLoans();
        let changed = false;
        loans.forEach(l => {
            if (l.status === 'archived' && (!l.installments || l.installments.length === 0)) {
                const startDate = l.approvalDate ? new Date(l.approvalDate) : TimeSim.getNow();
                l.installments = [];
                for (let i = 1; i <= l.months; i++) {
                    const dueDate = new Date(startDate);
                    dueDate.setMonth(dueDate.getMonth() + i);
                    l.installments.push({
                        number: i,
                        dueDate: dueDate.toISOString(),
                        amount: (l.amount / l.months) * 1.1,
                        status: i <= (l.paidInstallments || 0) ? 'paid' : 'unpaid'
                    });
                }
                changed = true;
            }
        });
        if (changed) DB.saveLoans(loans);
    }

    // Προσθήκη ελέγχου στο init
    const originalInit = init;
    init = () => {
        // Συγχρονισμός ρολογιού ΜΟΝΟ την πρώτη φορά που ανοίγει η εφαρμογή ποτέ
        if (!localStorage.getItem('padabank_virtual_base')) {
            TimeSim.syncWithRealTime();
        }
        
        originalInit();
        window.checkOverdueDebts();
        
        // Αρχικοποίηση Speed Buttons UI
        const currentSpeed = TimeSim.getMultiplier();
        document.querySelectorAll('.speed-btn').forEach(btn => btn.classList.remove('active'));
        document.getElementById(`speed-${currentSpeed}`)?.classList.add('active');

        // Έναρξη Ρολογιού και Ελέγχων
        setInterval(window.refreshClock, 500);
        setInterval(window.checkInstallmentReminders, 2000); // Έλεγχος κάθε 2 δευτ. πραγματικού χρόνου
    };

    init();
});
