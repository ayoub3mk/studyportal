/* ============================================================
   الجزء 5: مصادقة الحساب
   ============================================================ */
function showAccTab(tab) {
    var l = document.getElementById('tabAccLoginBtn');
    var r = document.getElementById('tabAccRegisterBtn');
    var lf = document.getElementById('accLoginForm');
    var rf = document.getElementById('accRegisterForm');
    if (tab === 'login') {
        l.classList.add('bg-white','text-slate-900','shadow-sm');
        l.classList.remove('text-slate-500','dark:text-slate-300');
        r.classList.remove('bg-white','text-slate-900','shadow-sm');
        r.classList.add('text-slate-500','dark:text-slate-300');
        lf.classList.remove('hidden');
        rf.classList.add('hidden');
    } else {
        r.classList.add('bg-white','text-slate-900','shadow-sm');
        r.classList.remove('text-slate-500','dark:text-slate-300');
        l.classList.remove('bg-white','text-slate-900','shadow-sm');
        l.classList.add('text-slate-500','dark:text-slate-300');
        rf.classList.remove('hidden');
        lf.classList.add('hidden');
    }
}

function submitAccLogin(e) {
    e.preventDefault();
    var u = document.getElementById('accLoginUsername').value.trim();
    var p = document.getElementById('accLoginPassword').value;
    var err = document.getElementById('accLoginError');
    var btn = document.getElementById('accLoginBtn');
    err.classList.add('hidden');
    if (!u || !p) { err.textContent = 'املأ الحقول'; err.classList.remove('hidden'); return; }
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading me-2"></i> جار الدخول...';
    fetch('/api/account/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username: u, password: p })
    })
    .then(function(r) { return r.json().then(function(j) { return { ok: r.ok, data: j }; }); })
    .then(function(res) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-right-to-bracket me-2"></i> دخول';
        if (!res.ok) {
            err.textContent = res.data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        if (res.data && res.data.requires2fa) {
            var code = prompt('أدخل رمز 2FA (6 أرقام):');
            if (!code) return;
            fetch('/api/account/login/2fa', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ username: u, password: p, code: code })
            })
            .then(function(r) { return r.json().then(function(j) { return { ok: r.ok, data: j }; }); })
            .then(function(res2) {
                if (!res2.ok) { err.textContent = res2.data.message || 'رمز 2FA غير صحيح'; err.classList.remove('hidden'); return; }
                AUTH_TOKEN = res2.data.token;
                CURRENT_ACCOUNT = res2.data.account;
                try { localStorage.setItem('acc_token', AUTH_TOKEN); } catch (e) {}
                offlineCacheAccount();
                enterAccountPanel();
            })
            .catch(function() { err.textContent = 'خطأ في الاتصال'; err.classList.remove('hidden'); });
            return;
        }
        AUTH_TOKEN = res.data.token;
        CURRENT_ACCOUNT = res.data.account;
        try { localStorage.setItem('acc_token', AUTH_TOKEN); } catch (e) {}
        offlineCacheAccount();
        enterAccountPanel();
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-right-to-bracket me-2"></i> دخول';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}

function submitAccRegister(e) {
    e.preventDefault();
    var u = document.getElementById('accRegisterUsername').value.trim();
    var p = document.getElementById('accRegisterPassword').value;
    var p2 = document.getElementById('accRegisterPassword2').value;
    var err = document.getElementById('accRegisterError');
    var btn = document.getElementById('accRegisterBtn');
    err.classList.add('hidden');
    if (p !== p2) { err.textContent = 'كلمتا السر مختلفتان'; err.classList.remove('hidden'); return; }
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading me-2"></i> جار الإنشاء...';
    fetch('/api/account/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username: u, password: p })
    })
    .then(function(r) { return r.json().then(function(j) { return { ok: r.ok, data: j }; }); })
    .then(function(res) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-user-plus me-2"></i> إنشاء الحساب';
        if (!res.ok) {
            err.textContent = res.data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        AUTH_TOKEN = res.data.token;
        CURRENT_ACCOUNT = res.data.account;
        try { localStorage.setItem('acc_token', AUTH_TOKEN); } catch (e) {}
        offlineCacheAccount();
        enterAccountPanel();
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-user-plus me-2"></i> إنشاء الحساب';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}

/* ============================================================
   الجزء 6: لوحة الحسابات
   ============================================================ */
function enterAccountPanel() {
    document.getElementById('accountScreen').classList.add('hidden');
    document.getElementById('usersScreen').classList.remove('hidden');
    document.getElementById('app').classList.add('hidden');
    document.getElementById('accountNameDisplay').textContent = CURRENT_ACCOUNT.username;
    loadUsers();
}

function loadUsers() {
    fetch('/api/users', {
        credentials: 'include',
        headers: AUTH_TOKEN ? { 'Authorization': 'Bearer ' + AUTH_TOKEN } : {}
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        CURRENT_USERS = data.users || [];
        try { if (CURRENT_ACCOUNT) localStorage.setItem('sp_users_' + CURRENT_ACCOUNT.id, JSON.stringify(CURRENT_USERS)); } catch (e) {}
        renderUsersList();
    })
    .catch(function(err) {
        console.error('Load users error:', err);
        /* وضع عدم الاتصال: استخدام قائمة الحسابات المحفوظة */
        try {
            var cached = CURRENT_ACCOUNT ? JSON.parse(localStorage.getItem('sp_users_' + CURRENT_ACCOUNT.id) || '[]') : [];
            if (cached && cached.length) { CURRENT_USERS = cached; renderUsersList(); }
        } catch (e) {}
    });
}

function renderUsersList() {
    var c = document.getElementById('usersList');
    c.innerHTML = '';
    if (CURRENT_USERS.length === 0) {
        c.innerHTML = '<div class="col-span-2 text-center py-12 text-slate-500 dark:text-slate-400"><i class="fa-solid fa-users text-4xl mb-3 opacity-30"></i><p>لا توجد حسابات بعد</p><p class="text-xs mt-2">انقر "إضافة حساب" للبدء</p></div>';
        return;
    }
    CURRENT_USERS.forEach(function(u) {
        var card = document.createElement('div');
        card.className = 'user-card bg-white dark:bg-slate-800 rounded-2xl p-5 shadow-md border border-slate-200 dark:border-slate-700';
        card.onclick = function() { openUserPasswordModal(u); };
        var html = '';
        html += '<div class="flex items-start justify-between mb-3">';
        html += '<img class="w-14 h-14 rounded-2xl object-cover border-2 border-brand-500/30" src="' + escapeHtml(u.avatar || DEFAULT_AVATAR) + '" alt="">';
        html += '<button onclick="event.stopPropagation(); deleteUser(\'' + u.id + '\')" class="delete-user-btn w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-500 dark:text-red-400 hover:bg-red-500 hover:text-white flex items-center justify-center transition-colors"><i class="fa-solid fa-trash text-xs"></i></button>';
        html += '</div>';
        html += '<h3 class="font-bold text-lg text-slate-900 dark:text-white">' + escapeHtml(u.name) + '</h3>';
        html += '<p class="text-xs text-slate-500 dark:text-slate-400">' + escapeHtml(u.grade || 'لم يُعيَّن بعد') + '</p>';
        html += '<div class="mt-3 flex items-center gap-2 text-xs text-brand-600 dark:text-brand-400 font-bold"><i class="fa-solid fa-arrow-left"></i><span>انقر للدخول</span></div>';
        card.innerHTML = html;
        c.appendChild(card);
    });
}

function openAddUserModal() {
    document.getElementById('newUserName').value = '';
    document.getElementById('newUserPassword').value = '';
    document.getElementById('addUserError').classList.add('hidden');
    document.getElementById('addUserModal').classList.remove('hidden');
}
function closeAddUserModal() {
    document.getElementById('addUserModal').classList.add('hidden');
}
function submitAddUser(e) {
    e.preventDefault();
    var name = document.getElementById('newUserName').value.trim();
    var pwd = document.getElementById('newUserPassword').value.trim();
    var err = document.getElementById('addUserError');
    var btn = document.getElementById('addUserBtn');
    err.classList.add('hidden');
    if (!name) { err.textContent = 'اسم الحساب مطلوب'; err.classList.remove('hidden'); return; }
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    fetch('/api/users', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + AUTH_TOKEN
        },
        credentials: 'include',
        body: JSON.stringify({ name: name, password: pwd })
    })
    .then(function(r) { return r.json().then(function(j) { return { ok: r.ok, data: j }; }); })
    .then(function(res) {
        btn.disabled = false;
        btn.innerHTML = 'إضافة';
        if (!res.ok) {
            err.textContent = res.data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        closeAddUserModal();
        loadUsers();
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = 'إضافة';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}

function deleteUser(userId) {
    if (!confirm('حذف الحساب؟ سيتم حذف كل بياناته.')) return;
    fetch('/api/users/' + userId, {
        method: 'DELETE',
        credentials: 'include',
        headers: AUTH_TOKEN ? { 'Authorization': 'Bearer ' + AUTH_TOKEN } : {}
    })
    .then(function(r) { return r.json(); })
    .then(function() { loadUsers(); })
    .catch(function(err) { console.error(err); });
}

function openUserPasswordModal(user) {
    selectedUserId = user.id;
    document.getElementById('userPasswordName').textContent = user.name;
    document.getElementById('userPasswordInput').value = '';
    document.getElementById('userPasswordError').classList.add('hidden');
    document.getElementById('userPasswordModal').classList.remove('hidden');
    setTimeout(function() { document.getElementById('userPasswordInput').focus(); }, 100);
}
function closeUserPasswordModal() {
    document.getElementById('userPasswordModal').classList.add('hidden');
    selectedUserId = null;
}
function submitUserPassword(e) {
    e.preventDefault();
    var pwd = document.getElementById('userPasswordInput').value;
    var err = document.getElementById('userPasswordError');
    var btn = document.getElementById('userPasswordBtn');
    err.classList.add('hidden');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    fetch('/api/users/' + selectedUserId + '/login', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + AUTH_TOKEN
        },
        credentials: 'include',
        body: JSON.stringify({ password: pwd })
    })
    .then(function(r) { return r.json().then(function(j) { return { ok: r.ok, data: j }; }); })
    .then(function(res) {
        btn.disabled = false;
        btn.innerHTML = 'دخول';
        if (!res.ok) {
            err.textContent = res.data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        closeUserPasswordModal();
        CURRENT_USER = res.data.user;
        enterUserApp();
    })
    .catch(function() {
        /* وضع عدم الاتصال: الدخول من آخر نسخة محفوظة على الجهاز */
        if (navigator.onLine === false && selectedUserId) {
            offlineEnterUserFromSnapshot(selectedUserId).then(function(ok) {
                if (ok) { closeUserPasswordModal(); return; }
                btn.disabled = false;
                btn.innerHTML = 'دخول';
                err.textContent = 'خطأ في الاتصال';
                err.classList.remove('hidden');
            });
            return;
        }
        btn.disabled = false;
        btn.innerHTML = 'دخول';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}

/* ============================================================
   الجزء 7: دخول الحساب للتطبيق
   ============================================================ */
function enterUserApp() {
    document.getElementById('usersScreen').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    loadUserData();
}

function loadUserData() {
    fetch('/api/me', { credentials: 'include' })
    .then(function(r) {
        if (r.status === 401) {
            backToUsers();
            return null;
        }
        return r.json();
    })
    .then(function(data) {
        if (!data || !data.user) return;
        applyUserData(data.user);
        offlinePendingSync = false;
        offlineSaveSnapshot(data.user, false);
        try { localStorage.setItem('sp_last_user', JSON.stringify({ userId: data.user.baseId || data.user.id, accountId: CURRENT_ACCOUNT && CURRENT_ACCOUNT.id })); } catch (e) {}
        offlineUpdateIndicator();
    })
    .catch(function(err) {
        console.error('Load user data error:', err);
        /* وضع عدم الاتصال: استرجاع آخر نسخة محفوظة في IndexedDB */
        offlineLoadSnapshot(CURRENT_USER && CURRENT_USER.id).then(function(snap) {
            if (snap && snap.user) {
                applyUserData(snap.user);
                offlinePendingSync = !!snap.pending;
                offlineUpdateIndicator();
                if (typeof showToast === 'function') showToast('📴 بدون اتصال — نعرض آخر نسخة محفوظة');
            } else if (typeof showToast === 'function') {
                showToast('❌ تعذر تحميل البيانات بدون اتصال');
            }
        });
    });
}

function applyUserData(u) {
    if (!u) return;
        appState.lang = u.lang || 'ar';
        appState.darkMode = !!u.darkMode;
        appState.subjects = u.subjects || [];
        appState.timetable = u.timetable || {};
        appState.homework = u.homework || [];
        appState.preparation = u.preparation || {};
        appState.prepChecked = u.prepChecked || { date: null, checked: {} };
        appState.series = (u.extras && u.extras.series) || [];
        appState.notes = (u.extras && u.extras.notes) || [];
        appState.tutorial = (u.extras && u.extras.tutorial) || null;
        appState.notifications = (u.extras && u.extras.notifications) || null;
        appState.exams = (u.extras && u.extras.exams) || [];
        appState.theme = (u.extras && u.extras.theme) || 'navy';
        appState.tutoringAttendance = (u.extras && u.extras.tutoringAttendance) || {};
        appState.holidays = (u.extras && u.extras.holidays) || [];
        appState.p15 = (u.extras && u.extras.p15) || null;
        /* Migration تلقائي للأوراق */
        try { migrateSubjectItems(); } catch (e) { console.warn('Migration error:', e); }
        CURRENT_USER = u;
        purgeOldHomework();
        applyDirection();
        applyTheme();
        applyThemeColor();
        applyLanguage();
        renderApp();
        try { spHandleLaunchParams(); } catch (e) { }
}

/* ============================================================
   الجزء 8: عرض التطبيق
   ============================================================ */
function renderApp() {
    document.getElementById('userNameHeader').textContent = CURRENT_USER.name;
    document.getElementById('userGradeHeader').textContent = CURRENT_USER.grade || '—';
    document.getElementById('viewUserName').textContent = CURRENT_USER.name;
    document.getElementById('viewUserGrade').textContent = CURRENT_USER.grade || '—';
    document.getElementById('viewUserExamType').textContent = CURRENT_USER.examType || '—';
    document.getElementById('viewUserTerm').textContent = CURRENT_USER.term || '—';
    document.getElementById('viewUserSchoolYear').textContent = CURRENT_USER.schoolYear || '—';
    document.getElementById('viewUserAvatar').src = CURRENT_USER.avatar || DEFAULT_AVATAR;

    updateProgress();
    renderCountdown();
    renderSubjects();
    renderSmartAssistant();
    switchTab(currentTab);
    updateHwBadge();
    renderWeekToggle();
}

function updateProgress() {
    var total = 0, done = 0;
    appState.subjects.forEach(function(s) {
        if (s.sections) {
            s.sections.forEach(function(sec) {
                sec.items.forEach(function(it) { total++; if (it.checked) done++; });
            });
        } else if (s.items) {
            s.items.forEach(function(it) { total++; if (it.checked) done++; });
        }
    });
    var pct = total > 0 ? Math.round(done / total * 100) : 0;
    document.getElementById('overallPercentage').textContent = pct;
    document.getElementById('completedItemsCount').textContent = done;
    document.getElementById('totalItemsCount').textContent = total;
    var circle = document.getElementById('progressCircle');
    if (circle) {
        var circ = 2 * Math.PI * 20;
        circle.style.strokeDashoffset = circ - (pct / 100) * circ;
    }
}

/* ============================================================
   الجزء 9: المواد
   ============================================================ */
/* فلتر سريع من كبسولات «نقراو مع بعضنا» داخل بطاقة المادة */
function waelQuickFilter(val) {
    var s = document.getElementById('filterSelect');
    if (s) s.value = val;
    renderSubjects();
}

function renderSubjects() {
    var c = document.getElementById('subjectsContainer');
    if (!c) return;
    c.innerHTML = '';
    var si = document.getElementById('searchInput');
    var fi = document.getElementById('filterSelect');
    var search = si ? si.value.toLowerCase().trim() : '';
    var filter = fi ? fi.value : 'all';
    var today = new Date(); today.setHours(0, 0, 0, 0);

    p12OrderedSubjects().forEach(function(subj) {
        var total = 0, done = 0;
        if (subj.sections) {
            subj.sections.forEach(function(sec) { sec.items.forEach(function(it) { total++; if (it.checked) done++; }); });
        } else if (subj.items) {
            subj.items.forEach(function(it) { total++; if (it.checked) done++; });
        }
        var subPct = total > 0 ? Math.round(done / total * 100) : 0;
        var nm = displayName(subj);
        var isMem = isMemorizationSubject(subj);
        var tagText = (subj.tags || []).join(' ').toLowerCase();
        var nameMatch = !!search && (nm.toLowerCase().indexOf(search) !== -1 || tagText.indexOf(search) !== -1);
        var rowSearch = nameMatch ? '' : search;

        var examBadge = '';
        if (subj.examDate) {
            var d = new Date(subj.examDate);
            var diff = Math.ceil((d - today) / 86400000);
            var cls = 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300';
            var txt = d.toLocaleDateString(localeTag());
            if (diff < 0) { cls = 'bg-red-100 text-red-700'; txt = 'انتهى'; }
            else if (diff === 0) { cls = 'bg-amber-100 text-amber-800'; txt = t('dayToday'); }
            else if (diff <= 3) { cls = 'bg-amber-100 text-amber-800'; txt = 'بعد ' + diff + ' ' + t('dayCount'); }
            examBadge = '<span class="text-[10px] font-bold px-2 py-0.5 rounded-md ' + cls + '"><i class="fa-solid fa-calendar-check me-1"></i>' + escapeHtml(txt) + '</span>';
        }

               var itemsHtml = '';
       /* إخفاء البطاقة إذا لم يطابق البحث/الفلتر أي عنصر (إلا إذا طابق اسم المادة) */
       if (search || filter !== 'all') {
           var visibleCount = 0;
           if (subj.sections) {
               subj.sections.forEach(function(sec) { sec.items.forEach(function(it) { if (itemMatchesFilter(it, rowSearch, filter)) visibleCount++; }); });
           } else if (subj.items) {
               subj.items.forEach(function(it) { if (itemMatchesFilter(it, rowSearch, filter)) visibleCount++; });
           }
           if (visibleCount === 0) return;
       }
       if (subj.sections) {
    subj.sections.forEach(function(sec) {
        var badgeText = sec.key === '1' ? t('sectionControl1') : t('sectionControl2');
        /* رأس القسم + زر عجلة الحظ */
        itemsHtml += '<div class="wael-sec-head flex items-center justify-between gap-2 px-2 py-1.5 my-1">';
        itemsHtml += '<div class="flex items-center gap-2">';
        itemsHtml += '<span class="wael-sec-badge inline-flex items-center justify-center w-5 h-5 text-[10px] font-black">' + sec.key + '</span>';
        itemsHtml += '<span class="wael-sec-title text-[11px] font-bold">' + badgeText + '</span>';
        itemsHtml += '</div>';
        itemsHtml += '<button onclick="openWheelOfFortune(\'' + subj.id + '\', \'' + sec.key + '\')" title="عجلة الحظ — اختر ورقة عشوائية" class="wael-wheel-btn flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold transition-all hover:scale-105 active:scale-95">';
        itemsHtml += '<i class="fa-solid fa-dice"></i>';
        itemsHtml += '<span>عجلة</span>';
        itemsHtml += '</button>';
        itemsHtml += '</div>';
        sec.items.forEach(function(item, idx) {
            itemsHtml += renderItemRow(subj.id, sec.key, item, idx, rowSearch, filter);
        });
        /* زر إضافة ورقة للقسم */
        itemsHtml += '<button onclick="quickAddItem(\'' + subj.id + '\', \'' + sec.key + '\')" class="w-full mt-1 py-2 px-3 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-600 hover:border-brand-500 hover:bg-brand-50 dark:hover:bg-brand-950/30 text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 text-[11px] font-bold transition-colors flex items-center justify-center gap-1.5">';
        itemsHtml += '<i class="fa-solid fa-plus"></i>';
        itemsHtml += '<span>إضافة ورقة</span>';
        itemsHtml += '</button>';
    });
} else if (subj.items) {
    /* رأس المادة + زر عجلة الحظ */
    itemsHtml += '<div class="flex items-center justify-between gap-2 px-2 py-1.5 my-1 rounded-lg bg-orange-50 dark:bg-orange-950/30 border-e-2 border-brand-500">';
    itemsHtml += '<div class="flex items-center gap-2">';
            itemsHtml += '<span class="wael-sec-badge inline-flex items-center justify-center w-5 h-5 text-[10px] font-black"><i class="fa-solid ' + (isMem ? 'fa-brain' : 'fa-book') + '"></i></span>';
        itemsHtml += '<span class="wael-sec-title text-[11px] font-bold">' + escapeHtml(nm) + '</span>';
    itemsHtml += '</div>';
    itemsHtml += '<button onclick="openWheelOfFortune(\'' + subj.id + '\', null)" title="عجلة الحظ — اختر ورقة عشوائية" class="wael-wheel-btn flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold transition-all hover:scale-105 active:scale-95">';
    itemsHtml += '<i class="fa-solid fa-dice"></i>';
    itemsHtml += '<span>عجلة</span>';
    itemsHtml += '</button>';
    itemsHtml += '</div>';
    
    /* الأوراق / دروس الحفظ */
    subj.items.forEach(function(item, idx) {
        itemsHtml += isMem
            ? renderMemorizationItemRow(subj.id, item, idx, rowSearch, filter)
            : renderItemRow(subj.id, null, item, idx, rowSearch, filter);
    });
    
    /* زر إضافة ورقة / درس للمادة */
    itemsHtml += '<button onclick="quickAddItem(\'' + subj.id + '\', null)" class="w-full mt-1 py-2 px-3 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-600 hover:border-brand-500 hover:bg-brand-50 dark:hover:bg-brand-950/30 text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 text-[11px] font-bold transition-colors flex items-center justify-center gap-1.5">';
    itemsHtml += '<i class="fa-solid fa-plus"></i>';
    itemsHtml += '<span>' + (isMem ? 'إضافة درس' : 'إضافة ورقة') + '</span>';
    itemsHtml += '</button>';
}

        /* الورقة الجاية (أول ورقة غير منجزة) + كبسولة الفلتر */
        var nextItem = null;
        if (subj.sections) {
            for (var nx = 0; nx < subj.sections.length && !nextItem; nx++) {
                var nxs = subj.sections[nx].items || [];
                for (var nk = 0; nk < nxs.length; nk++) {
                    if (!nxs[nk].checked) { nextItem = nxs[nk]; break; }
                }
            }
        } else if (subj.items) {
            for (var nk2 = 0; nk2 < subj.items.length; nk2++) {
                if (!subj.items[nk2].checked) { nextItem = subj.items[nk2]; break; }
            }
        }
        var nextText = 'لا أوراق متبقية';
        if (nextItem) {
            var nextMain = nextItem.code || nextItem.label || nextItem.title || nextItem.name || nextItem.note || 'ورقة';
            nextText = nextMain + ((nextItem.code && nextItem.note) ? (' — ' + nextItem.note) : '');
        }

        var card = document.createElement('div');
        card.setAttribute('data-p13-subject', subj.id);
        card.className = 'wael-subject-card bg-white dark:bg-slate-800 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700 overflow-hidden';
        if (subj.color) card.style.borderTop = '4px solid ' + subj.color;
        var ch = '';
        ch += '<div class="wael-subject-head p-3">';
        ch += '<div class="flex items-center justify-between gap-2">';
        ch += '<div class="flex items-center gap-2 min-w-0">';
        ch += '<span class="wael-face" aria-hidden="true"><span class="wael-eye"><span class="wael-pupil"></span></span><span class="wael-eye"><span class="wael-pupil"></span></span></span>';
        ch += '<h3 class="font-bold text-sm text-white truncate">' + escapeHtml(nm) + '</h3>';
        ch += '</div>';
        ch += '<div class="flex items-center gap-1 flex-shrink-0">';
        ch += '<button onclick="p12ToggleFavorite(\'' + subj.id + '\')" title="مفضلة" class="wael-head-btn w-6 h-6 text-[10px]">' + (subj.favorite ? '<i class="fa-solid fa-star text-amber-300"></i>' : '<i class="fa-regular fa-star"></i>') + '</button>';
        ch += '<button onclick="p12OpenColorModal(\'' + subj.id + '\')" title="لون المادة" class="wael-head-btn w-6 h-6 text-[10px]"><i class="fa-solid fa-palette"></i></button>';
        ch += '<button onclick="p12OpenTagModal(\'' + subj.id + '\')" title="وسوم" class="wael-head-btn w-6 h-6 text-[10px]"><i class="fa-solid fa-tags"></i></button>';
        ch += '<button onclick="openEditSubject(\'' + subj.id + '\')" class="wael-head-btn w-6 h-6 text-[10px]"><i class="fa-solid fa-pen"></i></button>';
        ch += '<button onclick="deleteSubject(\'' + subj.id + '\')" class="wael-head-btn w-6 h-6 text-[10px]"><i class="fa-solid fa-trash-can"></i></button>';
        ch += '<span class="wael-count-pill text-[10px] font-bold">' + done + '/' + total + '</span>';
        ch += '</div></div>';
        if (examBadge || (subj.tags && subj.tags.length)) {
            ch += '<div class="mt-1.5 flex flex-wrap items-center gap-1">';
            if (examBadge) ch += examBadge;
            (subj.tags || []).forEach(function(tg) {
                ch += '<span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/20 text-white border border-white/30">#' + escapeHtml(tg) + '</span>';
            });
            ch += '</div>';
        }
        ch += '<div class="wael-progress"><div style="width:' + subPct + '%"></div></div>';
        ch += '</div>';
        /* بلوك «نقراو مع بعضنا»: حلقة النسبة + الفازة الكحلية الكبيرة + كبسولات الاختيار */
        ch += '<div class="wael-together">';
        ch += '<div class="wael-together-top">';
        ch += '<div class="wael-ring"><span class="wael-ring-val">' + subPct + '<small>%</small></span><span class="wael-ring-lbl">تقدم</span></div>';
        ch += '<div class="wael-together-txt"><b>اختار مهمة، وابدأ</b><span>حاجة وحدة واضحة، بطريقة تخدم، والتليفون على جنب.</span></div>';
        ch += '</div>';
        ch += '<div class="wael-big-vase"><span class="wael-big-vase-kicker"><i class="fa-solid fa-book-open-reader"></i>ورقتك الجاية</span><b class="wael-big-vase-next">' + escapeHtml(nextText) + '</b></div>';
        ch += '<div class="wael-pick">';
        ch += '<button class="wael-pick-btn' + (filter === 'all' ? ' is-active' : '') + '" onclick="waelQuickFilter(\'all\')">' + t('filterAll') + '</button>';
        ch += '<button class="wael-pick-btn' + (filter === 'pending' ? ' is-active' : '') + '" onclick="waelQuickFilter(\'pending\')">' + t('filterPending') + '</button>';
        ch += '<button class="wael-pick-btn' + (filter === 'completed' ? ' is-active' : '') + '" onclick="waelQuickFilter(\'completed\')">' + t('filterCompleted') + '</button>';
        ch += '</div>';
        ch += '</div>';
        ch += '<div class="p-2 space-y-1 custom-scrollbar max-h-[400px] overflow-y-auto">' + itemsHtml + '</div>';
        card.innerHTML = ch;
        c.appendChild(card);
    });
    initSubjectItemDragDrop();
    initWaelEyeTracking();
    waelScheduleEyes();
}

/* ============================================================
   عيون المادة: تتبع مؤشر الفأرة دائماً
   ============================================================ */
var _waelPointer = { x: null, y: null, scheduled: false };
function waelUpdateEyes() {
    _waelPointer.scheduled = false;
    var eyes = document.querySelectorAll('.wael-eye');
    if (!eyes.length) return;
    var px = _waelPointer.x, py = _waelPointer.y;
    if (px === null || py === null) {
        px = window.innerWidth / 2;
        py = window.innerHeight / 2;
    }
    for (var i = 0; i < eyes.length; i++) {
        var eye = eyes[i];
        var pupil = eye.firstElementChild;
        if (!pupil) continue;
        var r = eye.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        var dx = px - (r.left + r.width / 2);
        var dy = py - (r.top + r.height / 2);
        var dist = Math.sqrt(dx * dx + dy * dy);
        var maxMove = Math.max(0.5, (eye.clientWidth - pupil.offsetWidth) / 2 - 0.5);
        if (dist < 0.01) {
            pupil.style.transform = 'translate(0px, 0px)';
            continue;
        }
        var move = Math.min(maxMove, dist);
        pupil.style.transform = 'translate(' + (dx / dist * move).toFixed(2) + 'px, ' + (dy / dist * move).toFixed(2) + 'px)';
    }
}
function waelScheduleEyes() {
    if (_waelPointer.scheduled) return;
    _waelPointer.scheduled = true;
    if (window.requestAnimationFrame) requestAnimationFrame(waelUpdateEyes);
    else setTimeout(waelUpdateEyes, 30);
}
function initWaelEyeTracking() {
    if (initWaelEyeTracking.done) return;
    initWaelEyeTracking.done = true;
    var onMove = function(e) {
        _waelPointer.x = e.clientX;
        _waelPointer.y = e.clientY;
        waelScheduleEyes();
    };
    if (window.PointerEvent) {
        document.addEventListener('pointermove', onMove, { passive: true });
    } else {
        document.addEventListener('mousemove', onMove, { passive: true });
    }
    window.addEventListener('scroll', waelScheduleEyes, { passive: true, capture: true });
    window.addEventListener('resize', waelScheduleEyes, { passive: true });
}

function itemMatchesFilter(item, search, filter) {
    if (!item) return false;
    var mS = !search ||
        (item.code || '').toLowerCase().indexOf(search) !== -1 ||
        (item.note || '').toLowerCase().indexOf(search) !== -1 ||
        (item.teacher || '').toLowerCase().indexOf(search) !== -1 ||
        !!(item.exercises && item.exercises.label && item.exercises.label.toLowerCase().indexOf(search) !== -1);
    var mF = filter === 'all' || (filter === 'completed' && item.checked) || (filter === 'pending' && !item.checked);
    return mS && mF;
}
function renderItemRow(subjId, secKey, item, idx, search, filter) {
    if (!itemMatchesFilter(item, search, filter)) return '';
    var sk = secKey || '';
    var linkIcon = item.link
        ? '<a href="' + escapeHtml(item.link) + '" target="_blank" class="text-brand-600 dark:text-brand-400 text-xs px-1"><i class="fa-solid fa-link"></i></a>'
        : '<button onclick="openLinkModal(\'' + subjId + '\', \'' + sk + '\', ' + idx + ')" class="text-slate-300 dark:text-slate-600 hover:text-brand-500 text-xs px-1"><i class="fa-solid fa-link"></i></button>';
    var fileIcon = item.file
        ? '<button onclick="openItemFile(\'' + subjId + '\', \'' + sk + '\', ' + idx + ')" title="عرض المرفق" class="text-emerald-600 dark:text-emerald-400 text-xs px-1"><i class="fa-solid fa-paperclip"></i></button>'
        : '<button onclick="triggerUpload(\'item\', {subjId:\'' + subjId + '\', secKey:\'' + sk + '\', idx:' + idx + '})" title="إرفاق ملف" class="text-slate-300 dark:text-slate-600 hover:text-emerald-500 text-xs px-1"><i class="fa-solid fa-paperclip"></i></button>';
    
    /* ضمان وجود الحقول الجديدة */
    var corrige = item.corrige || false;
    var teacher = item.teacher || '';
    var exercises = item.exercises || { label: '', checked: false };
    
    var h = '';
    h += '<div class="subject-item-row rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/50 group/item mb-1 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-colors" data-subject-id="' + subjId + '" data-section-key="' + sk + '" data-item-index="' + idx + '">';
    
    /* ══════════════ السطر 1: الكود + الملاحظة + الرابط + الحذف ══════════════ */
    h += '<div class="flex items-center gap-1.5 py-1 px-2">';
    h += p12BulkCheckboxHtml(subjId, sk, idx);
    /* مقبض السحب + أسهم الترتيب */
    h += '<div class="flex flex-col items-center gap-0.5 flex-shrink-0 mr-1">';
    h += '<i class="fa-solid fa-grip-vertical subject-item-drag-handle text-slate-300 dark:text-slate-600 cursor-grab text-[10px]"></i>';
    h += '<button onclick="moveSubjectItem(\'' + subjId + '\', \'' + sk + '\', ' + idx + ', -1)" title="أعلى" class="text-slate-400 hover:text-brand-500 text-[9px] leading-none"><i class="fa-solid fa-chevron-up"></i></button>';
    h += '<button onclick="moveSubjectItem(\'' + subjId + '\', \'' + sk + '\', ' + idx + ', 1)" title="أسفل" class="text-slate-400 hover:text-brand-500 text-[9px] leading-none"><i class="fa-solid fa-chevron-down"></i></button>';
    h += '</div>';
    h += '<button onclick="toggleItem(\'' + subjId + '\', \'' + sk + '\', ' + idx + ')" class="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs flex-shrink-0 ' +
        (item.checked ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-400 border border-slate-300 dark:border-slate-600') + '">' +
        (item.checked ? '<i class="fa-solid fa-check"></i>' : '') + '</button>';
    h += '<input type="text" value="' + escapeHtml(item.code) + '" onchange="updateItemCode(\'' + subjId + '\', \'' + sk + '\', ' + idx + ', this.value)" class="w-16 sm:w-24 text-center text-xs font-extrabold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-700/80 border border-slate-200 dark:border-slate-600 rounded-lg py-1 px-1 font-mono">';
    h += '<input type="text" value="' + escapeHtml(item.note || '') + '" placeholder="' + t('notePlaceholder') + '" onchange="updateItemNote(\'' + subjId + '\', \'' + sk + '\', ' + idx + ', this.value)" class="flex-1 min-w-0 text-[11px] text-slate-600 dark:text-slate-300 bg-transparent border-b border-slate-200 dark:border-slate-700 py-1 px-1">';
    h += linkIcon;
    h += fileIcon;
    h += '<button onclick="deleteItem(\'' + subjId + '\', \'' + sk + '\', ' + idx + ')" class="text-slate-300 dark:text-slate-600 hover:text-red-500 text-xs px-1 opacity-0 group-hover/item:opacity-100 transition-opacity"><i class="fa-solid fa-trash-can"></i></button>';
    h += '</div>';
    
    /* ══════════════ السطر 2: الحقول الجديدة ══════════════ */
    h += '<div class="flex flex-wrap items-center gap-1.5 pb-1.5 px-2">';
    
    /* 📄 حل (corrigé) */
    h += '<button onclick="toggleItemCorrige(\'' + subjId + '\', \'' + sk + '\', ' + idx + ')" ' +
        'title="' + (corrige ? 'يوجد حل ✓' : 'لا يوجد حل') + '" ' +
        'class="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold transition-colors ' +
        (corrige 
            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800' 
            : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 hover:text-emerald-600') + '">';
    h += '<i class="fa-solid ' + (corrige ? 'fa-check-circle' : 'fa-circle-dot') + '"></i>';
    h += '<span>حل</span>';
    h += '</button>';
    
    /* 👨‍🏫 الأستاذ */
    h += '<div class="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600">';
    h += '<i class="fa-solid fa-chalkboard-user text-indigo-500"></i>';
    h += '<input type="text" value="' + escapeHtml(teacher) + '" ' +
        'placeholder="الأستاذ..." ' +
        'maxlength="50" ' +
        'onchange="updateItemTeacher(\'' + subjId + '\', \'' + sk + '\', ' + idx + ', this.value)" ' +
        'class="w-20 sm:w-28 bg-transparent text-[10px] text-slate-700 dark:text-slate-200 outline-none placeholder:text-slate-400">';
    h += '</div>';
    
        /* 📝 التمارين (زر واحد يفتح النافذة) */
    var exItems = exercises.items || [];
    var exDone = exItems.filter(function(ex) { return ex.checked; }).length;
    var exTotal = exItems.length;
    var exBadge = exTotal > 0 ? (exDone + '/' + exTotal) : 'التمارين';
    var exColor = exTotal > 0 && exDone === exTotal 
        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
        : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/50 hover:bg-amber-100 dark:hover:bg-amber-900/50';
    
       h += '<button onclick="openExercisesModal(\'' + subjId + '\', \'' + sk + '\', ' + idx + ')" ' +
        'title="إدارة التمارين" ' +
        'class="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold border transition-colors ' + exColor + '">';
    h += '<i class="fa-solid fa-pen-ruler"></i>';
    h += '<span>' + exBadge + '</span>';
    h += '</button>';
    
    h += '</div>'; /* نهاية السطر 2 (الحقول الجديدة) */
    h += '</div>'; /* نهاية الحاوية الرئيسية */
    
    return h;
}
/* ============================================================
   مواد الحفظ (Memorization Subjects)
   ============================================================ */
function isMemorizationSubject(subj) {
    return !!(subj && subj.type === 'memorization' && !subj.sections);
}
function getMemStatus(item) {
    if (!item) return 'none';
    if (item.status === 'memorized' || item.status === 'learning' || item.status === 'none') return item.status;
    return item.checked ? 'memorized' : 'none';
}
var MEM_STATUS_META = {
    none:      { label: 'لم يُحفظ',   icon: 'fa-circle',         cls: 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-600' },
    learning:  { label: 'قيد الحفظ',  icon: 'fa-hourglass-half', cls: 'bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800' },
    memorized: { label: 'تم الحفظ ✓', icon: 'fa-circle-check',   cls: 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800' }
};
function cycleMemorizationStatus(sid, i) {
    var arr = getItemsContainer(sid, null);
    if (!arr || !arr[i]) return;
    var cur = getMemStatus(arr[i]);
    var next = cur === 'none' ? 'learning' : (cur === 'learning' ? 'memorized' : 'none');
    arr[i].status = next;
    arr[i].checked = (next === 'memorized');
    renderApp();
    saveState();
}
function toggleSubjectItemsLabel() {
    var cb = document.getElementById('subjectMemorizationToggle');
    var lbl = document.getElementById('subjectItemsLabel');
    var ta = document.getElementById('subjectItemsInput');
    var on = !!(cb && cb.checked);
    if (lbl) lbl.textContent = on ? 'الدروس (سطر لكل درس)' : 'الأوراق (سطر لكل ورقة)';
    if (ta) ta.placeholder = on ? 'الدرس 1\nالدرس 2\nالدرس 3' : '2024\n2023\n2022';
}
function renderMemorizationItemRow(subjId, item, idx, search, filter) {
    if (!itemMatchesFilter(item, search, filter)) return '';
    var meta = MEM_STATUS_META[getMemStatus(item)];
    var h = '';
    h += '<div class="subject-item-row rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/50 group/item mb-1 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-colors" data-subject-id="' + subjId + '" data-section-key="" data-item-index="' + idx + '">';
    h += '<div class="flex items-center gap-1.5 py-1 px-2">';
    h += p12BulkCheckboxHtml(subjId, '', idx);
    /* مقبض السحب + أسهم الترتيب */
    h += '<div class="flex flex-col items-center gap-0.5 flex-shrink-0 mr-1">';
    h += '<i class="fa-solid fa-grip-vertical subject-item-drag-handle text-slate-300 dark:text-slate-600 cursor-grab text-[10px]"></i>';
    h += '<button onclick="moveSubjectItem(\'' + subjId + '\', \'' + '\', ' + idx + ', -1)" title="أعلى" class="text-slate-400 hover:text-brand-500 text-[9px] leading-none"><i class="fa-solid fa-chevron-up"></i></button>';
    h += '<button onclick="moveSubjectItem(\'' + subjId + '\', \'' + '\', ' + idx + ', 1)" title="أسفل" class="text-slate-400 hover:text-brand-500 text-[9px] leading-none"><i class="fa-solid fa-chevron-down"></i></button>';
    h += '</div>';
    h += '<button onclick="cycleMemorizationStatus(\'' + subjId + '\', ' + idx + ')" title="اضغط لتغيير حالة الحفظ" class="flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[10px] font-bold flex-shrink-0 transition-colors ' + meta.cls + '">';
    h += '<i class="fa-solid ' + meta.icon + '"></i>';
    h += '<span>' + meta.label + '</span>';
    h += '</button>';
    h += '<input type="text" value="' + escapeHtml(item.code || '') + '" placeholder="اسم الدرس..." onchange="updateItemCode(\'' + subjId + '\', null, ' + idx + ', this.value)" class="flex-1 min-w-0 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-transparent border-b border-slate-200 dark:border-slate-700 py-1 px-1">';
    h += '<input type="text" value="' + escapeHtml(item.note || '') + '" placeholder="' + t('notePlaceholder') + '" onchange="updateItemNote(\'' + subjId + '\', null, ' + idx + ', this.value)" class="w-20 sm:w-32 text-[10px] text-slate-500 dark:text-slate-400 bg-transparent border-b border-slate-200 dark:border-slate-700 py-1 px-1">';
    h += '<button onclick="deleteItem(\'' + subjId + '\', null, ' + idx + ')" title="حذف الدرس" class="text-slate-300 dark:text-slate-600 hover:text-red-500 text-xs px-1 opacity-0 group-hover/item:opacity-100 transition-opacity"><i class="fa-solid fa-trash-can"></i></button>';
    h += '</div>';
    h += '</div>';
    return h;
}
/* ============================================================
   الإضافة السريعة للأوراق (Quick Add)
   ============================================================ */

var quickAddState = {
    active: false,
    subjectId: null,
    sectionKey: null,
    currentRow: null
};

function quickAddItem(subjectId, sectionKey) {
    /* إذا كانت هناك إضافة نشطة بالفعل، ألغِها */
    if (quickAddState.active) {
        cancelQuickAdd();
    }
    
    quickAddState.active = true;
    quickAddState.subjectId = subjectId;
    quickAddState.sectionKey = sectionKey || null;
    
    /* ابحث عن زر الإضافة المناسب */
    var selector = sectionKey 
        ? 'button[onclick*="quickAddItem(\'' + subjectId + '\', \'' + sectionKey + '\')"]'
        : 'button[onclick*="quickAddItem(\'' + subjectId + '\', null)"]';
    var addBtn = document.querySelector(selector);
    
    if (!addBtn) {
        console.warn('لم يُعثر على الزر');
        quickAddState.active = false;
        return;
    }
    
    /* ابحث عن حاوية العناصر (items) في نفس البطاقة */
    var card = addBtn.closest('.bg-white, .dark\\:bg-slate-800');
    if (!card) {
        console.warn('لم يُعثر على البطاقة');
        quickAddState.active = false;
        return;
    }
    
    var itemsContainer = card.querySelector('.space-y-1.custom-scrollbar');
    if (!itemsContainer) {
        console.warn('لم يُعثر على حاوية العناصر');
        quickAddState.active = false;
        return;
    }
    
    /* هل المادة مادة حفظ؟ */
    var isMemQuick = isMemorizationSubject(findSubjectById(subjectId));

    /* أنشئ الصف السريع */
    var row = document.createElement('div');
    row.className = 'quick-add-row flex items-center gap-1.5 py-1 px-2';
    row.setAttribute('data-quick-add', 'true');
    
    row.innerHTML = 
        '<span class="quick-add-hint">' +
            '<i class="fa-solid fa-spinner fa-spin"></i>' +
            '<span>' + (isMemQuick ? 'درس' : 'جديد') + '</span>' +
        '</span>' +
        '<input type="text" placeholder="' + (isMemQuick ? 'اسم الدرس...' : '2024') + '" maxlength="' + (isMemQuick ? '120' : '20') + '" ' +
            'class="quick-code-input w-16 sm:w-24 text-center text-xs font-extrabold text-slate-800 dark:text-slate-100 rounded-lg py-1 px-1 font-mono" ' +
            'id="quickAddCodeInput">' +
        '<input type="text" placeholder="ملاحظة..." maxlength="100" ' +
            'class="flex-1 min-w-0 text-[11px] text-slate-600 dark:text-slate-300 bg-transparent border-b border-slate-200 dark:border-slate-700 py-1 px-1" ' +
            'id="quickAddNoteInput">' +
        '<button onclick="saveQuickAdd()" title="حفظ (Enter)" ' +
            'class="w-7 h-7 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center flex-shrink-0 transition-colors">' +
            '<i class="fa-solid fa-check text-xs"></i>' +
        '</button>' +
        '<button onclick="cancelQuickAdd()" title="إلغاء (Esc)" ' +
            'class="quick-add-close w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0">' +
            '<i class="fa-solid fa-xmark text-xs"></i>' +
        '</button>';
    
    /* أضف الصف في نهاية الحاوية */
    itemsContainer.appendChild(row);
    
    quickAddState.currentRow = row;
    
    /* احفظ مرجع في الزر */
    addBtn.style.display = 'none';
    
    /* اذهب للحقل تلقائيًا */
    setTimeout(function() {
        var codeInput = document.getElementById('quickAddCodeInput');
        if (codeInput) {
            codeInput.focus();
            /* التمرير للصف */
            row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }, 100);
    
    /* أضف مستمع Enter/Escape */
    addQuickAddListeners();
}

function addQuickAddListeners() {
    var codeInput = document.getElementById('quickAddCodeInput');
    var noteInput = document.getElementById('quickAddNoteInput');
    
    function handleKey(e) {
        /* Enter — احفظ وافتح صف جديد */
        if (e.key === 'Enter') {
            e.preventDefault();
            saveQuickAdd();
        }
        /* Escape — ألغِ */
        else if (e.key === 'Escape') {
            e.preventDefault();
            cancelQuickAdd();
        }
        /* Tab — انتقل بين الحقول */
        else if (e.key === 'Tab' && !e.shiftKey) {
            /* من الكود → الملاحظة */
            if (e.target === codeInput && noteInput) {
                e.preventDefault();
                noteInput.focus();
            }
            /* من الملاحظة → حفظ */
            else if (e.target === noteInput) {
                e.preventDefault();
                saveQuickAdd();
            }
        }
        /* Shift+Tab — رجوع */
        else if (e.key === 'Tab' && e.shiftKey) {
            if (e.target === noteInput && codeInput) {
                e.preventDefault();
                codeInput.focus();
            }
        }
    }
    
    if (codeInput) codeInput.addEventListener('keydown', handleKey);
    if (noteInput) noteInput.addEventListener('keydown', handleKey);
}

function saveQuickAdd() {
    if (!quickAddState.active) return;
    
    var codeInput = document.getElementById('quickAddCodeInput');
    var noteInput = document.getElementById('quickAddNoteInput');
    
    if (!codeInput) return;
    
    var code = codeInput.value.trim();
    var note = noteInput ? noteInput.value.trim() : '';
    
    if (!code) {
        /* الصف الفارغ → ألغِ */
        cancelQuickAdd();
        return;
    }
    
    /* احصل على الحاوية */
    var arr = getItemsContainer(quickAddState.subjectId, quickAddState.sectionKey);
    if (!arr) {
        showToast('❌ خطأ في الحفظ');
        cancelQuickAdd();
        return;
    }
    
    /* أضف العنصر (مع الحقول الجديدة) */
    var newQuickItem = {
        code: code,
        checked: false,
        note: note,
        link: '',
        corrige: false,
        teacher: '',
        exercises: { label: '', items: [] }
    };
    if (isMemorizationSubject(findSubjectById(quickAddState.subjectId))) newQuickItem.status = 'none';
    arr.push(newQuickItem);
    
    /* احفظ على السيرفر */
    saveState();
    
    /* أعد عرض المواد */
    var sId = quickAddState.subjectId;
    var sKey = quickAddState.sectionKey;
    renderSubjects();
    
    /* أعد فتح الإضافة للصف التالي */
    setTimeout(function() {
        quickAddItem(sId, sKey);
    }, 150);
}

function cancelQuickAdd() {
    if (!quickAddState.active) return;
    
    /* احذف الصف */
    if (quickAddState.currentRow && quickAddState.currentRow.parentNode) {
        quickAddState.currentRow.parentNode.removeChild(quickAddState.currentRow);
    }
    
    /* أعد إظهار الزر */
    var selector = quickAddState.sectionKey 
        ? 'button[onclick*="quickAddItem(\'' + quickAddState.subjectId + '\', \'' + quickAddState.sectionKey + '\')"]'
        : 'button[onclick*="quickAddItem(\'' + quickAddState.subjectId + '\', null)"]';
    var addBtn = document.querySelector(selector);
    if (addBtn) addBtn.style.display = '';
    
    /* أعد تعيين الحالة */
    quickAddState.active = false;
    quickAddState.subjectId = null;
    quickAddState.sectionKey = null;
    quickAddState.currentRow = null;
}
   /* ============================================================
   Migration: إضافة الحقول الجديدة للأوراق القديمة
   ============================================================ */

function migrateSubjectItems() {
    if (!appState.subjects || !Array.isArray(appState.subjects)) return false;
    
    var changed = false;
    
    appState.subjects.forEach(function(subj) {
        /* المواد المقسمة (مثل الرياضيات) */
        if (subj.sections && Array.isArray(subj.sections)) {
            subj.sections.forEach(function(sec) {
                if (!sec.items || !Array.isArray(sec.items)) return;
                sec.items.forEach(function(item) {
                    if (migrateItemFields(item)) changed = true;
                });
            });
        }
        /* المواد العادية */
        else if (subj.items && Array.isArray(subj.items)) {
            subj.items.forEach(function(item) {
                if (migrateItemFields(item)) changed = true;
            });
        }
    });
    
    if (changed) {
        console.log('✅ Migration: تم تحديث أوراق قديمة');
        saveState();
    }
    
    return changed;
}

function migrateItemFields(item) {
    if (!item) return false;
    var changed = false;
    
    /* corrige (هل يوجد حل؟) */
    if (typeof item.corrige === 'undefined') {
        item.corrige = false;
        changed = true;
    }
    
    /* teacher (اسم الأستاذ) */
    if (typeof item.teacher === 'undefined') {
        item.teacher = '';
        changed = true;
    }
    
      /* exercises (ورقة التمارين - النسخة الجديدة) */
    if (typeof item.exercises === 'undefined' || item.exercises === null || typeof item.exercises !== 'object') {
        item.exercises = { label: '', items: [] };
        changed = true;
    } else {
        /* تحقق من الحقول الداخلية */
        if (typeof item.exercises.label === 'undefined') {
            item.exercises.label = '';
            changed = true;
        }
        if (!Array.isArray(item.exercises.items)) {
            /* دعم النسخة القديمة: checked → items */
            item.exercises.items = [];
            if (item.exercises.checked) {
                item.exercises.items.push({ n: 1, text: '', checked: true });
            }
            /* احذف الحقل القديم */
            delete item.exercises.checked;
            changed = true;
        }
        /* تحقق من كل تمرين */
        item.exercises.items.forEach(function(ex, i) {
            if (!ex || typeof ex !== 'object') {
                item.exercises.items[i] = { n: i + 1, text: '', checked: false };
                changed = true;
                return;
            }
            if (typeof ex.n === 'undefined') {
                ex.n = i + 1;
                changed = true;
            }
            if (typeof ex.text === 'undefined') {
                ex.text = '';
                changed = true;
            }
            if (typeof ex.checked === 'undefined') {
                ex.checked = false;
                changed = true;
            }
        });
              /* تأكد من أن n مرتبة */
        item.exercises.items.forEach(function(ex, i) {
            if (ex.n !== i + 1) {
                ex.n = i + 1;
                changed = true;
            }
        });
    }
    
    return changed;
}
/* ============================================================
   الجزء 10: عمليات الأوراق
   ============================================================ */
function getItemsContainer(subjId, secKey) {
    var s = findSubjectById(subjId);
    if (!s) return null;
    if (secKey) {
        if (!s.sections) return null;
        for (var i = 0; i < s.sections.length; i++) {
            if (String(s.sections[i].key) === String(secKey)) return s.sections[i].items;
        }
        return null;
    }
    return s.items || null;
}

function toggleItem(sid, sk, i) {
    var arr = getItemsContainer(sid, sk);
    if (!arr || !arr[i]) return;
    arr[i].checked = !arr[i].checked;
    renderApp();
    saveState();
}
function updateItemCode(sid, sk, i, v) {
    var arr = getItemsContainer(sid, sk);
    if (!arr || !arr[i]) return;
    arr[i].code = v;
    saveState();
}
function updateItemNote(sid, sk, i, v) {
    var arr = getItemsContainer(sid, sk);
    if (!arr || !arr[i]) return;
    arr[i].note = v;
    saveState();
}
function deleteItem(sid, sk, i) {
    var arr = getItemsContainer(sid, sk);
    if (!arr || !arr[i]) return;
    var subjDel = findSubjectById(sid);
    if (!confirm(isMemorizationSubject(subjDel) ? 'حذف الدرس؟' : 'حذف الورقة؟')) return;
    arr.splice(i, 1);
    renderApp();
    saveState();
}
/* ═══════════════════════════════════════════════════════════
   دوال الحقول الجديدة (حل / أستاذ / تمارين)
   ═══════════════════════════════════════════════════════════ */

function toggleItemCorrige(sid, sk, i) {
    var arr = getItemsContainer(sid, sk);
    if (!arr || !arr[i]) return;
    arr[i].corrige = !arr[i].corrige;
    renderSubjects();
    saveState();
}

function updateItemTeacher(sid, sk, i, v) {
    var arr = getItemsContainer(sid, sk);
    if (!arr || !arr[i]) return;
    arr[i].teacher = (v || '').trim();
    saveState();
}


/* ═══════════════════════════════════════════════════════════
   نافذة إدارة التمارين
   ═══════════════════════════════════════════════════════════ */

var exercisesModalState = {
    subjectId: null,
    sectionKey: null,
    itemIndex: null,
    debounceTimer: null
};

function openExercisesModal(subjId, secKey, itemIdx) {
    var arr = getItemsContainer(subjId, secKey);
    if (!arr || !arr[itemIdx]) {
        showToast('❌ لم يُعثر على الورقة');
        return;
    }
    
    var item = arr[itemIdx];
    
    /* ضمان البنية */
    if (!item.exercises) item.exercises = { label: '', items: [] };
    if (!Array.isArray(item.exercises.items)) item.exercises.items = [];
    
    exercisesModalState.subjectId = subjId;
    exercisesModalState.sectionKey = secKey || null;
    exercisesModalState.itemIndex = itemIdx;
    
    /* العنوان */
    var subj = findSubjectById(subjId);
    var subjectName = subj ? displayName(subj) : '—';
    document.getElementById('exercisesTitle').textContent = 'ورقة ' + item.code;
    document.getElementById('exercisesSubtitle').textContent = subjectName;
    
    /* حقل العنوان */
    var labelInput =     document.getElementById('exercisesLabelInput');
    if (labelInput) labelInput.value = item.exercises.label || '';
    renderExercisesFileArea();
    
    /* عرض القائمة */
    renderExercisesList();
    
    /* افتح النافذة */
    document.getElementById('exercisesModal').classList.remove('hidden');
}

function closeExercisesModal() {
    /* احفظ أي تعديلات معلقة */
    saveExercisesImmediate();
    
    document.getElementById('exercisesModal').classList.add('hidden');
    
    exercisesModalState.subjectId = null;
    exercisesModalState.sectionKey = null;
    exercisesModalState.itemIndex = null;
    
    /* حدّث العرض */
    renderSubjects();
}

function getCurrentExerciseItem() {
    if (exercisesModalState.subjectId == null) return null;
    var arr = getItemsContainer(exercisesModalState.subjectId, exercisesModalState.sectionKey);
    if (!arr || !arr[exercisesModalState.itemIndex]) return null;
    return arr[exercisesModalState.itemIndex];
}

function renderExercisesList() {
    var item = getCurrentExerciseItem();
    if (!item) return;
    
    var list = document.getElementById('exercisesList');
    var badge = document.getElementById('exercisesCountBadge');
    var items = item.exercises.items || [];
    
    /* البادج */
    var done = items.filter(function(ex) { return ex.checked; }).length;
    if (badge) badge.textContent = done + '/' + items.length;
    
    /* إذا فارغة */
    if (items.length === 0) {
        list.innerHTML = 
            '<div class="exercises-empty">' +
                '<i class="fa-solid fa-pen-ruler"></i>' +
                '<p class="text-sm font-bold text-slate-500 dark:text-slate-400">لا توجد تمارين بعد</p>' +
                '<p class="text-xs text-slate-400 mt-1">اضغط "إضافة تمرين جديد" للبدء</p>' +
            '</div>';
        return;
    }
    
    /* اكتب القائمة */
    list.innerHTML = '';
    items.forEach(function(ex, idx) {
        var row = document.createElement('div');
        row.className = 'exercise-row' + (ex.checked ? ' checked' : '');
        row.setAttribute('draggable', 'true');
        row.setAttribute('data-exercise-index', idx);
        
        var html = '';
        
        /* مقبض السحب (Desktop) */
        html += '<i class="fa-solid fa-grip-vertical exercise-drag-handle"></i>';
        
        /* أسهم الترتيب (Mobile) */
        html += '<div class="exercise-order-btns">';
        html += '<button onclick="moveExercise(' + idx + ', -1)" ' + (idx === 0 ? 'disabled' : '') + ' title="أعلى">';
        html += '<i class="fa-solid fa-chevron-up"></i></button>';
        html += '<button onclick="moveExercise(' + idx + ', 1)" ' + (idx === items.length - 1 ? 'disabled' : '') + ' title="أسفل">';
        html += '<i class="fa-solid fa-chevron-down"></i></button>';
        html += '</div>';
        
        /* الرقم */
        html += '<span class="exercise-number">' + (idx + 1) + '</span>';
        
        /* زر ✓ */
        html += '<button class="exercise-check' + (ex.checked ? ' checked' : '') + '" ' +
            'onclick="toggleExercise(' + idx + ')">';
        html += '<i class="fa-solid fa-check"></i>';
        html += '</button>';
        
        /* حقل النص */
        html += '<input type="text" ' +
            'class="exercise-text-input" ' +
            'value="' + escapeHtml(ex.text || '') + '" ' +
            'placeholder="وصف التمرين (اختياري)..." ' +
            'maxlength="200" ' +
            'oninput="onExerciseTextChange(' + idx + ', this.value)">';
        
        /* زر الحذف */
        html += '<button class="exercise-btn-mini delete" onclick="deleteExercise(' + idx + ')" title="حذف">';
        html += '<i class="fa-solid fa-trash-can"></i>';
        html += '</button>';
        
        row.innerHTML = html;
        list.appendChild(row);
    });
    
    /* Drag & Drop */
    initExerciseDragDrop();
}

/* ═══════════════════════════════════════════════════════════
   عمليات التمارين
   ═══════════════════════════════════════════════════════════ */

function addExerciseItem() {
    var item = getCurrentExerciseItem();
    if (!item) return;
    
    if (!item.exercises) item.exercises = { label: '', items: [] };
    if (!Array.isArray(item.exercises.items)) item.exercises.items = [];
    
    item.exercises.items.push({
        n: item.exercises.items.length + 1,
        text: '',
        checked: false
    });
    
    renderExercisesList();
    saveExercisesImmediate();
    
    /* ركّز على آخر حقل */
    setTimeout(function() {
        var inputs = document.querySelectorAll('.exercise-text-input');
        if (inputs.length > 0) {
            inputs[inputs.length - 1].focus();
            /* مرّر للأسفل */
            var list = document.getElementById('exercisesList');
            if (list) list.scrollTop = list.scrollHeight;
        }
    }, 100);
}

function toggleExercise(idx) {
    var item = getCurrentExerciseItem();
    if (!item || !item.exercises.items[idx]) return;
    
    item.exercises.items[idx].checked = !item.exercises.items[idx].checked;
    renderExercisesList();
    saveExercisesImmediate();
}

function deleteExercise(idx) {
    var item = getCurrentExerciseItem();
    if (!item || !item.exercises.items[idx]) return;
    
    if (!confirm('حذف هذا التمرين؟')) return;
    
    item.exercises.items.splice(idx, 1);
    /* أعد ترقيم */
    item.exercises.items.forEach(function(ex, i) { ex.n = i + 1; });
    
    renderExercisesList();
    saveExercisesImmediate();
}

function moveExercise(idx, direction) {
    var item = getCurrentExerciseItem();
    if (!item || !item.exercises.items[idx]) return;
    
    var newIdx = idx + direction;
    if (newIdx < 0 || newIdx >= item.exercises.items.length) return;
    
    /* بدّل */
    var temp = item.exercises.items[idx];
    item.exercises.items[idx] = item.exercises.items[newIdx];
    item.exercises.items[newIdx] = temp;
    
    /* أعد ترقيم */
    item.exercises.items.forEach(function(ex, i) { ex.n = i + 1; });
    
    renderExercisesList();
    saveExercisesImmediate();
}

function moveSubjectItem(subjectId, sectionKey, idx, direction) {
    var subj = findSubjectById(subjectId);
    if (!subj) return;
    var arr = null;
    if (sectionKey && subj.sections) {
        var sec = subj.sections.find(function(s) { return s.key === sectionKey; });
        if (sec) arr = sec.items;
    } else if (!sectionKey && Array.isArray(subj.items)) {
        arr = subj.items;
    }
    if (!arr || !arr[idx]) return;
    var newIdx = idx + direction;
    if (newIdx < 0 || newIdx >= arr.length) return;
    var temp = arr[idx];
    arr[idx] = arr[newIdx];
    arr[newIdx] = temp;
    renderSubjects();
    saveState();
}

/* ═══════════════════════════════════════════════════════════
   Drag & Drop for subject items (papers/lessons)
   ═══════════════════════════════════════════════════════════ */
var _subjDraggedRow = null;

function initSubjectItemDragDrop() {
    var rows = document.querySelectorAll('.subject-item-row');
    rows.forEach(function(row) {
        row.setAttribute('draggable', 'true');
        row.addEventListener('dragstart', handleSubjectDragStart);
        row.addEventListener('dragend', handleSubjectDragEnd);
        row.addEventListener('dragover', handleSubjectDragOver);
        row.addEventListener('dragleave', handleSubjectDragLeave);
        row.addEventListener('drop', handleSubjectDrop);
    });
}

function _subjContainer(row) {
    return row && row.parentElement;
}

function handleSubjectDragStart(e) {
    _subjDraggedRow = this;
    this.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/html', this.innerHTML); } catch (err) {}
}

function handleSubjectDragEnd(e) {
    this.classList.remove('dragging');
    document.querySelectorAll('.subject-item-row').forEach(function(r) {
        r.classList.remove('drag-over');
    });
    _subjDraggedRow = null;
}

function handleSubjectDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (this !== _subjDraggedRow) {
        this.classList.add('drag-over');
    }
}

function handleSubjectDragLeave(e) {
    this.classList.remove('drag-over');
}

function handleSubjectDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    this.classList.remove('drag-over');
    if (_subjDraggedRow === this) return;
    
    var fromSubj = _subjDraggedRow.getAttribute('data-subject-id');
    var fromSec = _subjDraggedRow.getAttribute('data-section-key') || '';
    var fromIdx = parseInt(_subjDraggedRow.getAttribute('data-item-index'));
    var toSubj = this.getAttribute('data-subject-id');
    var toSec = this.getAttribute('data-section-key') || '';
    var toIdx = parseInt(this.getAttribute('data-item-index'));
    
    if (fromSubj !== toSubj || fromSec !== toSec) return;
    if (isNaN(fromIdx) || isNaN(toIdx) || fromIdx === toIdx) return;
    
    var subj = findSubjectById(fromSubj);
    if (!subj) return;
    var arr = null;
    if (fromSec && subj.sections) {
        var sec = subj.sections.find(function(s) { return s.key === fromSec; });
        if (sec) arr = sec.items;
    } else if (!fromSec && Array.isArray(subj.items)) {
        arr = subj.items;
    }
    if (!arr) return;
    
    var moved = arr.splice(fromIdx, 1)[0];
    arr.splice(toIdx, 0, moved);
    
    renderSubjects();
    saveState();
}

function onExerciseTextChange(idx, value) {
    var item = getCurrentExerciseItem();
    if (!item || !item.exercises.items[idx]) return;
    
    item.exercises.items[idx].text = value;
    /* Debounced save */
    debouncedSaveExercises();
}

function updateExercisesLabel(value) {
    var item = getCurrentExerciseItem();
    if (!item) return;
    if (!item.exercises) item.exercises = { label: '', items: [] };
    item.exercises.label = (value || '').trim();
    debouncedSaveExercises();
}

function markAllExercises(checked) {
    var item = getCurrentExerciseItem();
    if (!item || !item.exercises.items) return;
    
    item.exercises.items.forEach(function(ex) { ex.checked = checked; });
    renderExercisesList();
    saveExercisesImmediate();
}

/* ═══════════════════════════════════════════════════════════
   الحفظ (فوري + Debounced)
   ═══════════════════════════════════════════════════════════ */

function saveExercisesImmediate() {
    if (exercisesModalState.debounceTimer) {
        clearTimeout(exercisesModalState.debounceTimer);
        exercisesModalState.debounceTimer = null;
    }
    return saveState();
}

function debouncedSaveExercises() {
    if (exercisesModalState.debounceTimer) {
        clearTimeout(exercisesModalState.debounceTimer);
    }
    exercisesModalState.debounceTimer = setTimeout(function() {
        saveState();
        exercisesModalState.debounceTimer = null;
    }, 600);
}

/* ═══════════════════════════════════════════════════════════
   Drag & Drop
   ═══════════════════════════════════════════════════════════ */

var _draggedRow = null;

function initExerciseDragDrop() {
    var rows = document.querySelectorAll('.exercise-row');
    
    rows.forEach(function(row) {
        row.addEventListener('dragstart', handleDragStart);
        row.addEventListener('dragend', handleDragEnd);
        row.addEventListener('dragover', handleDragOver);
        row.addEventListener('dragleave', handleDragLeave);
        row.addEventListener('drop', handleDrop);
    });
}

function handleDragStart(e) {
    _draggedRow = this;
    this.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    /* متصفح Firefox يحتاج setData */
    try { e.dataTransfer.setData('text/html', this.innerHTML); } catch (err) {}
}

function handleDragEnd(e) {
    this.classList.remove('dragging');
    document.querySelectorAll('.exercise-row').forEach(function(r) {
        r.classList.remove('drag-over');
    });
    _draggedRow = null;
}

function handleDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (this !== _draggedRow) {
        this.classList.add('drag-over');
    }
}

function handleDragLeave(e) {
    this.classList.remove('drag-over');
}

function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    this.classList.remove('drag-over');
    
    if (_draggedRow === this) return;
    
    var fromIdx = parseInt(_draggedRow.getAttribute('data-exercise-index'));
    var toIdx = parseInt(this.getAttribute('data-exercise-index'));
    
    if (isNaN(fromIdx) || isNaN(toIdx) || fromIdx === toIdx) return;
    
    var item = getCurrentExerciseItem();
    if (!item || !item.exercises.items) return;
    
    /* انقل */
    var moved = item.exercises.items.splice(fromIdx, 1)[0];
    item.exercises.items.splice(toIdx, 0, moved);
    
    /* أعد ترقيم */
    item.exercises.items.forEach(function(ex, i) { ex.n = i + 1; });
    
    renderExercisesList();
    saveExercisesImmediate();
}

/* ═══════════════════════════════════════════════════════════
   إغلاق بمفتاح Escape
   ═══════════════════════════════════════════════════════════ */

document.addEventListener('keydown', function(e) {
    if (e.key !== 'Escape') return;
    
    var modal = document.getElementById('exercisesModal');
    if (modal && !modal.classList.contains('hidden')) {
        /* لا تُغلق إذا كان هناك حقل نشط */
        if (document.activeElement && document.activeElement.classList.contains('exercise-text-input')) {
            document.activeElement.blur();
            return;
        }
        closeExercisesModal();
    }
});
/* ============================================================
   الجزء 11: المادة — إضافة / تعديل / حذف
   ============================================================ */
function openAddSubjectModal() {
    editingSubjectId = null;
    document.getElementById('subjectModalTitle').textContent = 'إضافة مادة';
    document.getElementById('subjectTitleAr').value = '';
    document.getElementById('subjectTitleFr').value = '';
    document.getElementById('subjectTitleEn').value = '';
    document.getElementById('subjectExamDateInput').value = '';
    document.getElementById('subjectItemsInput').value = '';
    var memCb = document.getElementById('subjectMemorizationToggle');
    if (memCb) { memCb.checked = false; memCb.disabled = false; }
    toggleSubjectItemsLabel();
    document.getElementById('subjectModal').classList.remove('hidden');
}
function openEditSubject(id) {
    var s = findSubjectById(id);
    if (!s) return;
    editingSubjectId = id;
    document.getElementById('subjectModalTitle').textContent = 'تعديل المادة';
    document.getElementById('subjectTitleAr').value = s.name.ar || '';
    document.getElementById('subjectTitleFr').value = s.name.fr || '';
    document.getElementById('subjectTitleEn').value = s.name.en || '';
    document.getElementById('subjectExamDateInput').value = s.examDate || '';
    document.getElementById('subjectItemsInput').value = '';
    var memCb = document.getElementById('subjectMemorizationToggle');
    if (memCb) { memCb.disabled = !!s.sections; memCb.checked = isMemorizationSubject(s); }
    toggleSubjectItemsLabel();
    document.getElementById('subjectModal').classList.remove('hidden');
}
function closeSubjectModal() {
    document.getElementById('subjectModal').classList.add('hidden');
    /* تحقق من اكتمال الجولة */
    if (typeof checkTutorialCompletionAfterAdd === 'function') {
        checkTutorialCompletionAfterAdd();
    }
}
function saveSubject(e) {
    e.preventDefault();
    var ar = document.getElementById('subjectTitleAr').value.trim();
    var fr = document.getElementById('subjectTitleFr').value.trim();
    var en = document.getElementById('subjectTitleEn').value.trim();
    var examDate = document.getElementById('subjectExamDateInput').value;
    var rawItems = document.getElementById('subjectItemsInput').value.trim();
    var memCb = document.getElementById('subjectMemorizationToggle');
    var isMem = !!(memCb && memCb.checked);
    if (!ar) return;
    var name = { ar: ar, fr: fr || ar, en: en || ar };
    var makeItems = function(list) {
        return list.map(function(c){
            var it = {code:c, checked:false, note:'', link:'', corrige:false, teacher:'', exercises:{label:'', items:[]}};
            if (isMem) it.status = 'none';
            return it;
        });
    };
    if (editingSubjectId) {
        var s = findSubjectById(editingSubjectId);
        if (s) {
            s.name = name;
            s.examDate = examDate;
            if (isMem && !s.sections) { s.type = 'memorization'; }
            else { delete s.type; }
            if (rawItems && s.items) {
                s.items = makeItems(rawItems.split('\n').map(function(x){return x.trim();}).filter(Boolean));
            }
        }
    } else {
        var codes = rawItems ? rawItems.split('\n').map(function(x){return x.trim();}).filter(Boolean) : [];
        var newSubj = {
            id: 'subj_' + Date.now(),
            name: name,
            examDate: examDate,
            items: makeItems(codes)
        };
        if (isMem) newSubj.type = 'memorization';
        appState.subjects.push(newSubj);
    }
    closeSubjectModal();
    renderApp();
    saveState();
}
function deleteSubject(id) {
    if (!confirm('حذف المادة؟')) return;
    appState.subjects = appState.subjects.filter(function(x){return x.id !== id;});
    var dk = Object.keys(appState.timetable);
    dk.forEach(function(d){ appState.timetable[d] = appState.timetable[d].filter(function(s){return s.subjectId !== id;}); });
    appState.homework = appState.homework.filter(function(h){return h.subjectId !== id;});
    renderApp();
    saveState();
}

/* ============================================================
   الجزء 12: الورقة — إضافة
   ============================================================ */
function openAddItem(sid, sk) {
    addingItemSubjectId = sid;
    addingItemSectionKey = sk || null;
    document.getElementById('itemCodeInput').value = '';
    document.getElementById('itemNoteInput').value = '';
    document.getElementById('itemModal').classList.remove('hidden');
}
function closeItemModal() {
    document.getElementById('itemModal').classList.add('hidden');
    addingItemSubjectId = null;
    addingItemSectionKey = null;
}
function saveItem(e) {
    e.preventDefault();
    var arr = getItemsContainer(addingItemSubjectId, addingItemSectionKey);
    if (!arr) return;
    var code = document.getElementById('itemCodeInput').value.trim();
    var note = document.getElementById('itemNoteInput').value.trim();
    if (!code) return;
    var newItem = {code:code, checked:false, note:note, link:''};
    if (isMemorizationSubject(findSubjectById(addingItemSubjectId))) newItem.status = 'none';
    arr.push(newItem);
    closeItemModal();
    renderApp();
    saveState();
}

/* ============================================================
   الجزء 13: الرابط
   ============================================================ */
function openLinkModal(sid, sk, i) {
    var arr = getItemsContainer(sid, sk);
    if (!arr || !arr[i]) return;
    linkItemSubjectId = sid;
    linkItemSectionKey = sk || null;
    linkItemIndex = i;
    document.getElementById('linkItemLabel').textContent = arr[i].code;
    document.getElementById('linkUrlInput').value = arr[i].link || '';
    document.getElementById('linkModal').classList.remove('hidden');
}
function closeLinkModal() {
    document.getElementById('linkModal').classList.add('hidden');
}
function saveItemLink(e) {
    e.preventDefault();
    var arr = getItemsContainer(linkItemSubjectId, linkItemSectionKey);
    if (!arr || !arr[linkItemIndex]) return;
    arr[linkItemIndex].link = document.getElementById('linkUrlInput').value.trim();
    closeLinkModal();
    renderSubjects();
    saveState();
}
function clearItemLink() {
    var arr = getItemsContainer(linkItemSubjectId, linkItemSectionKey);
    if (!arr || !arr[linkItemIndex]) return;
    arr[linkItemIndex].link = '';
    closeLinkModal();
    renderSubjects();
    saveState();
}

/* ============================================================
   الجزء 14: الجدول
   ============================================================ */
function renderTimetable() {
    var container = document.getElementById('timetableGrid');
    if (!container) return;
    container.innerHTML = '';
    var week = currentWeekLetter();
    var table = document.createElement('table');
    table.className = 'tt-table';
    var thead = document.createElement('thead');
    var headRow = document.createElement('tr');
    var corner = document.createElement('th');
    corner.className = 'tt-day-head';
    headRow.appendChild(corner);
    for (var c = 0; c < TIME_COLUMNS.length; c++) {
        var th = document.createElement('th');
        th.className = 'tt-hour-head';
        th.textContent = TIME_COLUMNS[c];
        headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);
    var tbody = document.createElement('tbody');
    DAY_KEYS.forEach(function(day) {
        var row = document.createElement('tr');
        var dayTd = document.createElement('td');
        dayTd.className = 'tt-day-cell';
        dayTd.textContent = dayLabel(day);
        row.appendChild(dayTd);
        var slots = (appState.timetable[day] || []).filter(function(s){ return s.week === 'AB' || s.week === week; });
        var covered = [];
        for (var z = 0; z < TIME_COLUMNS.length; z++) covered[z] = false;
        for (var i = 0; i < TIME_COLUMNS.length; i++) {
            if (covered[i]) continue;
            var hour = TIME_COLUMNS[i];
            var slot = null;
            for (var k = 0; k < slots.length; k++) if (slots[k].start === hour) { slot = slots[k]; break; }
            if (slot) {
                var endIdx = TIME_COLUMNS.indexOf(slot.end);
                var span = (endIdx > i) ? (endIdx - i) : 1;
                var td = document.createElement('td');
                td.className = 'tt-slot';
                td.colSpan = span;
                var block = document.createElement('div');
                block.className = 'tt-block tt-subject';
                if (slot.week === 'A') block.classList.add('week-a');
                else if (slot.week === 'B') block.classList.add('week-b');
                var subj = findSubjectById(slot.subjectId);
                var nm = subj ? displayName(subj) : '—';
                var rm = displayRoom(slot.room);
                block.innerHTML = '<div class="font-bold leading-tight">' + escapeHtml(nm) + '</div><div class="text-[9px] opacity-80">' + escapeHtml(rm) + ' · ' + slot.start + '-' + slot.end + '</div>';
                var realIdx = appState.timetable[day].indexOf(slot);
                (function(d, ii){ block.onclick = function(){ openSlotModal(d, ii); }; })(day, realIdx);
                td.appendChild(block);
                row.appendChild(td);
                for (var kk = i; kk < i + span; kk++) covered[kk] = true;
            } else {
                var eTd = document.createElement('td');
                eTd.className = 'tt-slot';
                var empty = document.createElement('div');
                empty.className = 'tt-empty';
                empty.textContent = '—';
                (function(d, h){ empty.onclick = function(){ openSlotModal(d, -1, h); }; })(day, hour);
                eTd.appendChild(empty);
                row.appendChild(eTd);
            }
        }
        tbody.appendChild(row);
    });
    table.appendChild(tbody);
    container.appendChild(table);
}

function openSlotModal(day, idx, defaultStart) {
    editingSlot = {day: day, index: idx};
    var sel = document.getElementById('slotSubjectSelect');
    sel.innerHTML = '';
    appState.subjects.forEach(function(s) {
        var o = document.createElement('option');
        o.value = s.id;
        o.textContent = displayName(s);
        sel.appendChild(o);
    });
    document.getElementById('slotModalContext').textContent = dayLabel(day) + ' — ' + (idx >= 0 ? 'تعديل' : 'إضافة');
    if (idx >= 0) {
        var slot = appState.timetable[day][idx];
        sel.value = slot.subjectId;
        document.getElementById('slotRoomInput').value = slot.room || '';
        document.getElementById('slotStartInput').value = slot.start || '08:00';
        document.getElementById('slotEndInput').value = slot.end || '09:00';
        document.getElementById('slotWeekInput').value = slot.week || 'AB';
        document.getElementById('btnDeleteSlot').style.display = '';
    } else {
        if (sel.options.length) sel.selectedIndex = 0;
        document.getElementById('slotRoomInput').value = '';
        document.getElementById('slotStartInput').value = defaultStart || '08:00';
        var m = timeToMins(defaultStart || '08:00') + 60;
        var eh = String(Math.floor(m/60)).padStart(2,'0');
        var em = String(m%60).padStart(2,'0');
        document.getElementById('slotEndInput').value = eh + ':' + em;
        document.getElementById('slotWeekInput').value = 'AB';
        document.getElementById('btnDeleteSlot').style.display = 'none';
    }
    document.getElementById('slotModal').classList.remove('hidden');
}
function closeSlotModal() {
    document.getElementById('slotModal').classList.add('hidden');
    editingSlot = {day:null, index:null};
}
function saveSlot(e) {
    e.preventDefault();
    var day = editingSlot.day;
    if (!day) return;
    var subjectId = document.getElementById('slotSubjectSelect').value;
    var room = document.getElementById('slotRoomInput').value.trim();
    var start = document.getElementById('slotStartInput').value;
    var end = document.getElementById('slotEndInput').value;
    var week = document.getElementById('slotWeekInput').value;
    if (!subjectId) return;
    if (timeToMins(end) <= timeToMins(start)) return;
    if (!Array.isArray(appState.timetable[day])) appState.timetable[day] = [];
    var slot = {subjectId:subjectId, room:room, start:start, end:end, week:week};
    if (editingSlot.index >= 0) appState.timetable[day][editingSlot.index] = slot;
    else appState.timetable[day].push(slot);
    appState.timetable[day].sort(function(a,b){return a.start.localeCompare(b.start);});
    closeSlotModal();
    renderTimetable();
    renderSmartAssistant();
    saveState();
}
function clearSlot() {
    var day = editingSlot.day;
    if (!day || editingSlot.index < 0) return;
    if (!confirm('حذف الحصة؟')) return;
    appState.timetable[day].splice(editingSlot.index, 1);
    closeSlotModal();
    renderTimetable();
    renderSmartAssistant();
    saveState();
}
function resetTimetable() {
    if (!confirm('استعادة الجدول الافتراضي؟')) return;
    appState.timetable = JSON.parse(JSON.stringify(getDefaultTimetable()));
    renderTimetable();
    renderSmartAssistant();
    saveState();
}
function setManualWeek(w) {
    appState.manualWeek = (w === 'auto') ? null : w;
    renderWeekToggle();
    renderTimetable();
    renderSmartAssistant();
    saveState();
}
function renderWeekToggle() {
    var cur = currentWeekLetter();
    var man = appState.manualWeek;
    var tA = document.getElementById('ttWeekA');
    var tB = document.getElementById('ttWeekB');
    var tAuto = document.getElementById('ttWeekAuto');
    if (tA && tB && tAuto) {
        tA.classList.toggle('active', man === 'A');
        tB.classList.toggle('active', man === 'B');
        tAuto.classList.toggle('active', man === null);
    }
}

/* ============================================================
   الجزء 15: الواجبات
   ============================================================ */
function renderHomework() {
    var list = document.getElementById('homeworkList');
    if (!list) return;
    list.innerHTML = '';
    var sel = document.getElementById('hwSubjectSelect');
    if (sel) {
        sel.innerHTML = '';
        appState.subjects.forEach(function(s) {
            var o = document.createElement('option');
            o.value = s.id;
            o.textContent = displayName(s);
            sel.appendChild(o);
        });
    }
    var hw = appState.homework || [];
    var cAll = hw.length;
    var cDone = 0, cPend = 0;
    hw.forEach(function(h){ if (h.completed) cDone++; else cPend++; });
    document.getElementById('hwCountAll').textContent = cAll;
    document.getElementById('hwCountCompleted').textContent = cDone;
    document.getElementById('hwCountPending').textContent = cPend;
    document.querySelectorAll('.hw-filter-btn').forEach(function(b){
        var active = b.dataset.hwf === hwFilter;
        b.classList.toggle('bg-brand-500', active);
        b.classList.toggle('text-white', active);
        b.classList.toggle('border-brand-500', active);
        b.classList.toggle('text-slate-600', !active);
        b.classList.toggle('dark:text-slate-300', !active);
    });
    var items = hw.slice();
    if (hwFilter === 'pending') items = items.filter(function(h){return !h.completed;});
    if (hwFilter === 'completed') items = items.filter(function(h){return h.completed;});
    items.sort(function(a,b){
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        var rank = {urgent:0, medium:1, normal:2};
        var ra = rank[a.priority] != null ? rank[a.priority] : 2;
        var rb = rank[b.priority] != null ? rank[b.priority] : 2;
        if (ra !== rb) return ra - rb;
        return (a.due || '9999').localeCompare(b.due || '9999');
    });
    if (items.length === 0) {
        list.innerHTML = '<p class="text-center text-sm text-slate-400 py-6">لا توجد واجبات</p>';
        updateHwBadge();
        return;
    }
    items.forEach(function(hwItem){
        var subj = findSubjectById(hwItem.subjectId);
        var nm = subj ? displayName(subj) : '—';
        var pc = hwItem.priority === 'urgent' ? 'prio-urgent' : hwItem.priority === 'medium' ? 'prio-medium' : 'prio-normal';
        var pl = hwItem.priority === 'urgent' ? 'عاجل' : hwItem.priority === 'medium' ? 'متوسط' : 'عادي';
        var dt = hwItem.due ? formatDue(hwItem.due) : 'بدون موعد';
        var isOverdue = false;
        if (hwItem.due && !hwItem.completed) {
            var dd = parseLocalDate(hwItem.due);
            if (dd) { dd.setHours(0,0,0,0); var tt = new Date(); tt.setHours(0,0,0,0); if (dd < tt) isOverdue = true; }
        }
        var card = document.createElement('div');
        card.className = 'border rounded-xl p-2.5 flex items-start gap-2 group ' + (isOverdue ? 'border-red-300 dark:border-red-800 bg-red-50/60 dark:bg-red-950/20' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800');
        card.innerHTML = '' +
            '<button onclick="toggleHw(\'' + hwItem.id + '\')" class="mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ' +
                (hwItem.completed ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-400') + '">' +
                (hwItem.completed ? '<i class="fa-solid fa-check text-xs"></i>' : '') + '</button>' +
            '<div class="flex-1 min-w-0 ' + (hwItem.completed ? 'hw-done' : '') + '">' +
                '<div class="flex flex-wrap items-center gap-1.5 mb-1">' +
                    '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md ' + pc + '">' + pl + '</span>' +
                    '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">' + escapeHtml(nm) + '</span>' +
                    '<span class="text-[10px] font-semibold text-slate-400"><i class="fa-regular fa-clock me-0.5"></i>' + escapeHtml(dt) + '</span>' +
                '</div>' +
                '<h4 class="font-bold text-sm text-slate-900 dark:text-white">' + escapeHtml(hwItem.title) + '</h4>' +
                (hwItem.details ? '<p class="text-xs text-slate-500 mt-1 whitespace-pre-wrap">' + escapeHtml(hwItem.details) + '</p>' : '') +
                (hwItem.file ? '<button onclick="openHwFile(\'' + hwItem.id + '\')" class="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold"><i class="fa-solid fa-paperclip"></i>' + escapeHtml(hwItem.file.name || 'مرفق') + '</button>' : '') +
            '</div>' +
            '<div class="flex gap-1 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">' +
                '<button onclick="openEditHw(\'' + hwItem.id + '\')" class="w-6 h-6 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 text-[10px]"><i class="fa-solid fa-pen"></i></button>' +
                '<button onclick="deleteHw(\'' + hwItem.id + '\')" class="w-6 h-6 rounded-md text-slate-500 hover:bg-red-100 dark:hover:bg-red-900/40 hover:text-red-600 text-[10px]"><i class="fa-solid fa-trash-can"></i></button>' +
            '</div>';
        list.appendChild(card);
    });
    updateHwBadge();
}
function formatDue(due) {
    var today = new Date(); today.setHours(0,0,0,0);
    var d = parseLocalDate(due); if (!d) return due || 'بدون موعد'; d.setHours(0,0,0,0);
    var diff = Math.round((d - today) / 86400000);
    if (diff < 0) return 'متأخر · ' + due;
    if (diff === 0) return 'اليوم · ' + due;
    if (diff === 1) return 'غداً · ' + due;
    if (diff <= 3) return 'بعد ' + diff + ' يوم';
    return due;
}
function setHwFilter(f) { hwFilter = f; renderHomework(); }
function updateHwBadge() {
    var pending = (appState.homework || []).filter(function(h){return !h.completed;}).length;
    var b = document.getElementById('hwBadge');
    if (!b) return;
    if (pending > 0) { b.textContent = pending; b.classList.remove('hidden'); }
    else b.classList.add('hidden');
}
function openAddHomeworkModal() {
    editingHomeworkId = null;
    pendingHomeworkFile = null;
    renderPendingFileUI('hw');
    document.getElementById('homeworkModalTitle').textContent = 'واجب جديد';
    renderHomework();
    if (document.getElementById('hwSubjectSelect').options.length) document.getElementById('hwSubjectSelect').selectedIndex = 0;
    document.getElementById('hwTitleInput').value = '';
    document.getElementById('hwDetailsInput').value = '';
    var _d = new Date(); _d.setDate(_d.getDate() + 3);
    document.getElementById('hwDueInput').value = _d.toISOString().slice(0, 10);
    document.getElementById('hwPriorityInput').value = 'normal';
    document.getElementById('homeworkModal').classList.remove('hidden');
}
function openEditHw(id) {
    var h = (appState.homework || []).find(function(x){return x.id === id;});
    if (!h) return;
    editingHomeworkId = id;
    document.getElementById('homeworkModalTitle').textContent = 'تعديل الواجب';
    renderHomework();
    document.getElementById('hwSubjectSelect').value = h.subjectId || '';
    document.getElementById('hwTitleInput').value = h.title || '';
    document.getElementById('hwDetailsInput').value = h.details || '';
    document.getElementById('hwDueInput').value = h.due || '';
    document.getElementById('hwPriorityInput').value = h.priority || 'normal';
    pendingHomeworkFile = h.file || null;
    renderPendingFileUI('hw');
    document.getElementById('homeworkModal').classList.remove('hidden');
}
function closeHomeworkModal() {
    document.getElementById('homeworkModal').classList.add('hidden');
    editingHomeworkId = null;
    pendingHomeworkFile = null;
    if (typeof checkTutorialCompletionAfterAdd === 'function') {
        checkTutorialCompletionAfterAdd();
    }
}
function saveHomework(e) {
    e.preventDefault();
    var subjectId = document.getElementById('hwSubjectSelect').value;
    var title = document.getElementById('hwTitleInput').value.trim();
    var details = document.getElementById('hwDetailsInput').value.trim();
    var due = document.getElementById('hwDueInput').value;
    var priority = document.getElementById('hwPriorityInput').value;
    if (!subjectId || !title) return;
    if (editingHomeworkId) {
        var h = appState.homework.find(function(x){return x.id === editingHomeworkId;});
        if (h) { h.subjectId = subjectId; h.title = title; h.details = details; h.due = due; h.priority = priority; h.file = pendingHomeworkFile || null; }
    } else {
        appState.homework.push({id:'hw_'+Date.now(), subjectId:subjectId, title:title, details:details, due:due, priority:priority, completed:false, file: pendingHomeworkFile || null});
    }
    closeHomeworkModal();
    renderHomework();
    renderSmartAssistant();
    saveState();
}
function toggleHw(id) {
    var h = appState.homework.find(function(x){return x.id === id;});
    if (!h) return;
    h.completed = !h.completed;
    h.completedAt = h.completed ? Date.now() : null;
    renderHomework();
    renderSmartAssistant();
    saveState();
}
function deleteHw(id) {
    if (!confirm('حذف الواجب؟')) return;
    appState.homework = appState.homework.filter(function(x){return x.id !== id;});
    renderHomework();
    renderSmartAssistant();
    saveState();
}

/* ============================================================
   الجزء 16: الإحصائيات
   ============================================================ */
function renderStats() {
    var total = 0, done = 0;
    appState.subjects.forEach(function(s){
        if (s.sections) s.sections.forEach(function(sec){ sec.items.forEach(function(it){ total++; if (it.checked) done++; }); });
        else if (s.items) s.items.forEach(function(it){ total++; if (it.checked) done++; });
    });
    document.getElementById('statsTotalItems').textContent = total;
    document.getElementById('statsDoneItems').textContent = done;
    document.getElementById('statsActiveHw').textContent = (appState.homework||[]).filter(function(h){return !h.completed;}).length;
    var c = document.getElementById('statsBySubject');
    c.innerHTML = '';
    appState.subjects.forEach(function(s){
        var d = 0, tot = 0;
        if (s.sections) s.sections.forEach(function(sec){ sec.items.forEach(function(it){ tot++; if (it.checked) d++; }); });
        else if (s.items) s.items.forEach(function(it){ tot++; if (it.checked) d++; });
        var pct = tot > 0 ? Math.round(d/tot*100) : 0;
        var row = document.createElement('div');
        row.innerHTML = '<div class="flex justify-between text-xs font-bold mb-1"><span class="text-slate-700 dark:text-slate-300 uppercase">' + escapeHtml(displayName(s)) + '</span><span class="text-brand-600 dark:text-brand-400">' + d + '/' + tot + ' · ' + pct + '%</span></div>' +
            '<div class="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2 overflow-hidden"><div class="bg-brand-500 h-2 rounded-full" style="width:' + pct + '%"></div></div>';
        c.appendChild(row);
    });
}

/* ============================================================
   الجزء 17: التبويبات
   ============================================================ */
function switchTab(tab) {
    /* ألغِ أي إضافة سريعة نشطة */
    if (typeof quickAddState !== 'undefined' && quickAddState.active) {
        cancelQuickAdd();
    }
    
    /* أغلق نافذة التمارين إن كانت مفتوحة */
    if (typeof exercisesModalState !== 'undefined' && exercisesModalState.subjectId != null) {
        closeExercisesModal();
    }
    
    currentTab = tab;
    ['checklist','timetable','homework','stats','tutoring','progress','social','results','fards','extract','preparation','series','notes','exams','calculator','reports','store'].forEach(function(x) {
     var el = document.getElementById('tab-'+x);
        if (el) el.classList.toggle('hidden', x !== tab);
    });
    document.querySelectorAll('.tab-btn').forEach(function(b){
        b.classList.toggle('active', b.dataset.tab === tab);
    });
    document.querySelectorAll('.wael-nav-btn[data-tab]').forEach(function(b){
        b.classList.toggle('active', b.dataset.tab === tab);
    });
    if (tab === 'timetable') renderTimetable();
    if (tab === 'homework') renderHomework();
    if (tab === 'stats') renderStats();
    if (tab === 'checklist') renderSubjects();
    if (tab === 'tutoring') renderTutoringList();
    if (tab === 'progress') renderStats();
    if (tab === 'fards') { renderExamSchedule(); loadExamSchedule(); }
    if (tab === 'extract') { renderExtractPreview(); loadExamSchedule(); loadResults(); }
}

/* ============================================================
   الجزء 18: العدّاد
   ============================================================ */
function renderCountdown() {
    var d = document.getElementById('countdownDisplay');
    var s = document.getElementById('countdownSubject');
    if (!d) return;
    var today = new Date(); today.setHours(0,0,0,0);
    var up = [];
    appState.subjects.forEach(function(sub){
        if (!sub.examDate) return;
        var dd = new Date(sub.examDate); dd.setHours(0,0,0,0);
        var diff = Math.round((dd - today) / 86400000);
        if (diff >= 0) up.push({name:displayName(sub), date:dd, diff:diff});
    });
    if (up.length === 0) {
        d.textContent = t('notSet');
        s.textContent = t('addExamDateHint');
        return;
    }
    up.sort(function(a,b){return a.diff - b.diff;});
    var n = up[0];
    if (n.diff === 0) d.textContent = t('dayToday');
    else if (n.diff === 1) d.textContent = t('dayTomorrow');
    else d.textContent = n.diff + ' ' + t('dayCount');
    s.textContent = n.name + ' · ' + n.date.toLocaleDateString(localeTag());
}

/* ============================================================
   الجزء 19: المساعد الذكي
   ============================================================ */
function renderSmartAssistant() {
    var now = new Date();
    var hh = String(now.getHours()).padStart(2, '0');
    var mm = String(now.getMinutes()).padStart(2, '0');
    var ss = String(now.getSeconds()).padStart(2, '0');
    var hr = now.getHours();
    
    /* الساعة والتاريخ */
    setText('saClock', hh + ':' + mm + ':' + ss);
    setText('saDate', now.toLocaleDateString(localeTag(), {weekday: 'long', day: 'numeric', month: 'long'}));
    
    /* الأفاتار يتغير حسب الوقت */
    var av = document.getElementById('saAvatar');
    if (av) {
        var icon = 'fa-wand-magic-sparkles';
        var rot = '0deg';
        if (hr >= 5 && hr < 12) icon = 'fa-sun';
        else if (hr >= 12 && hr < 17) icon = 'fa-cloud-sun';
        else if (hr >= 17 && hr < 22) icon = 'fa-moon';
        else icon = 'fa-star';
        av.innerHTML = '<i class="fa-solid ' + icon + '"></i>';
    }
    
    /* الترحيب حسب الوقت */
    var greet, mood;
    if (hr >= 5 && hr < 12) {
        greet = 'صباح الخير';
        mood = 'بداية يوم جديد — لنبدأ بقوة!';
    } else if (hr >= 12 && hr < 17) {
        greet = 'نهارك سعيد';
        mood = 'استمر في التقدم — أنت في منتصف الطريق';
    } else if (hr >= 17 && hr < 22) {
        greet = 'مساء الخير';
        mood = 'وقت المراجعة المسائي — ركز قليلاً';
    } else {
        greet = 'ليلة هادئة';
        mood = 'وقت الراحة — نم جيداً لتصحو نشيطاً';
    }
    
    var userName = CURRENT_USER ? CURRENT_USER.name : '';
    setText('saGreeting', greet + ' ' + userName + '!');
    setText('saMood', mood);
    
    /* النقاط والـ Streak */
    setText('saPoints', CURRENT_STATS.points || 0);
    setText('saStreak', CURRENT_STATS.currentStreak || 0);
    
    var progress = CURRENT_STATS.todayProgress;
    var goalText = '0/0';
    var goalChip = document.getElementById('saGoalChip');
    if (progress) {
        goalText = (progress.current_value || 0) + '/' + (progress.goal_value || 0);
        if (goalChip) {
            if (progress.goal_met) {
                goalChip.classList.add('bg-emerald-500/30');
            } else {
                goalChip.classList.remove('bg-emerald-500/30');
            }
        }
    }
    setText('saGoalProgress', goalText);
    
    /* السطر 1: حصص اليوم */
    var week = currentWeekLetter();
    var dayKey = mapDayToKey(now.getDay());
    var todaySlots = (appState.timetable[dayKey] || []).filter(function(s){ return s.week === 'AB' || s.week === week; });
    var todayLabel = dayLabel(dayKey);
    
    var todayMsg = '';
    if (todaySlots.length === 0) {
        todayMsg = todayLabel + ': لا حصص — يوم راحة.';
    } else {
        var sorted = todaySlots.slice().sort(function(a,b){ return a.start.localeCompare(b.start); });
        var nowM = hr * 60 + now.getMinutes();
        var nextSlot = null;
        for (var i = 0; i < sorted.length; i++) {
            if (timeToMins(sorted[i].start) > nowM) { nextSlot = sorted[i]; break; }
        }
        if (nextSlot) {
            var sub = findSubjectById(nextSlot.subjectId);
            var nm = sub ? displayName(sub) : '';
            var dd = timeToMins(nextSlot.start) - nowM;
            if (dd <= 30) {
                todayMsg = 'الحصة القادمة بعد ' + dd + ' دقيقة: ' + nm + ' في ' + displayRoom(nextSlot.room);
            } else if (dd <= 120) {
                todayMsg = 'الحصة القادمة: ' + nm + ' على ' + nextSlot.start;
            } else {
                todayMsg = 'لديك ' + todaySlots.length + ' حصة اليوم، أولها ' + nm + ' على ' + nextSlot.start;
            }
        } else {
            todayMsg = 'انتهت حصص اليوم (' + todaySlots.length + ' حصة). وقت المراجعة!';
        }
    }
    var el1 = document.getElementById('saTodayLine');
    if (el1) el1.querySelector('span').textContent = todayMsg;
    
    /* السطر 2: حصص الغد */
    var tom = new Date(now.getTime() + 86400000);
    var tomKey = mapDayToKey(tom.getDay());
    var tomSlots = (appState.timetable[tomKey] || []).filter(function(s){ return s.week === 'AB' || s.week === week; });
    var tomLabel = dayLabel(tomKey);
    
    var tomMsg = '';
    if (tomSlots.length === 0) {
        tomMsg = tomLabel + ': لا حصص — فرصة للمراجعة.';
    } else {
        var sortedT = tomSlots.slice().sort(function(a,b){ return a.start.localeCompare(b.start); });
        var first = sortedT[0];
        var sub1 = findSubjectById(first.subjectId);
        var nm1 = sub1 ? displayName(sub1) : '';
        tomMsg = 'غداً (' + tomLabel + '): ' + tomSlots.length + ' حصة، تبدأ بـ ' + nm1 + ' على ' + first.start + '. جهّز أدواتك الليلة!';
    }
    var el2 = document.getElementById('saTomorrowLine');
    if (el2) el2.querySelector('span').textContent = tomMsg;
    
    /* السطر 3: الواجبات أو الأهداف */
    var pendingHw = (appState.homework || []).filter(function(h){ return !h.completed; });
    var hwMsg = '';
    
    if (pendingHw.length > 0) {
        /* فرز حسب الأولوية والموعد */
        pendingHw.sort(function(a,b){
            var rank = {urgent:0, medium:1, normal:2};
            var ra = rank[a.priority] || 2;
            var rb = rank[b.priority] || 2;
            if (ra !== rb) return ra - rb;
            return (a.due || '9999').localeCompare(b.due || '9999');
        });
        var urgent = pendingHw.filter(function(h){ return h.priority === 'urgent'; }).length;
        var top = pendingHw[0];
        hwMsg = 'لديك ' + pendingHw.length + ' واجب معلق' + (urgent > 0 ? ' (منها ' + urgent + ' عاجل)' : '') + '. الأهم: ' + top.title;
    } else {
        hwMsg = 'ما شاء الله! لا واجبات معلقة.';
    }
    var el3 = document.getElementById('saHomeworkLine');
    if (el3) el3.querySelector('span').textContent = hwMsg;
    
    /* السطر 4: نصيحة اليوم */
    var tip = getDailyTip(hr, progress);
    var el4 = document.getElementById('saTipLine');
    if (el4) el4.querySelector('span').textContent = tip;
}

/* نصائح متغيرة حسب الوقت والحالة */
function getDailyTip(hr, progress) {
    var missed = (CURRENT_STATS.missedDays || []).length;
    var streak = CURRENT_STATS.currentStreak || 0;
    
    /* 1. إذا كان هناك تحذير فوري */
    if (missed > 0) {
        return 'لديك ' + missed + ' يوم فائت. انقر تبويب "التقدم" لإصلاحه بالنقاط.';
    }
    
    /* 2. إذا كان الـ Streak عاليًا */
    if (streak >= 30) {
        return 'شهر كامل من الانتظام! أنت أسطورة 🔥';
    }
    if (streak >= 7) {
        return 'Streak = ' + streak + ' يوم! استمر في هذه العادة الرائعة.';
    }
    
    /* 3. تحذيرات حسب الوقت */
    if (hr >= 20 && hr < 24) {
        if (progress && !progress.goal_met) {
            var rem = progress.goal_value - progress.current_value;
            return 'بقي القليل على نهاية اليوم! لديك ' + rem + ' مهمة لتحقيق الهدف.';
        }
    }
    
    /* 4. حسب ساعات اليوم */
    if (hr >= 5 && hr < 9) {
        var tips = [
            'ابدأ يومك بأصعب مادة — عقلك في أفضل حالاته الآن.',
            'قبل أي شيء: اشرب كوب ماء وراجع ورقة واحدة.',
            'لا تفتح الهاتف أول الصباح. ابدأ بمهمة واحدة فقط.',
            'الصباح الباكر = 3 أضعاف الإنتاجية.'
        ];
        return tips[new Date().getDate() % tips.length];
    }
    
    if (hr >= 12 && hr < 15) {
        var tips2 = [
            'بعد الغداء، خذ 10 دقائق راحة قبل المراجعة.',
            'المذاكرة بعد الغداء صعبة — ابدأ بمادة سهلة.',
            'ساعة دراسة في الظهر = ساعتان في الليل.'
        ];
        return tips2[new Date().getDate() % tips2.length];
    }
    
    if (hr >= 17 && hr < 22) {
        var tips3 = [
            'المساء للتركيز العميق — أغلق كل التطبيقات.',
            'قم بمراجعة ما درسته هذا الصباح الآن.',
            'قبل النوم: راجع ملاحظات اليوم لمدة 10 دقائق.',
            'استخدم تقنية Pomodoro — 25 دقيقة تركيز، 5 راحة.'
        ];
        return tips3[new Date().getDate() % tips3.length];
    }
    
    /* 5. النصيحة الافتراضية */
    var defaultTips = [
        'قاعدة 2 دقيقة: ابدأ المهمة لدقيقتين، ستكملها تلقائياً.',
        'لا تذاكر لمدة 4 ساعات متواصلة. قسّمها إلى 4 × 50 دقيقة.',
        'اكتب ما تعلمته اليوم بكلماتك — أقوى طريقة للحفظ.',
        'النوم 7 ساعات = ذاكرة أقوى بنسبة 40%.',
        'راجع بشكل متكرر — الأفضل من الجلسة الطويلة.',
        'اشرب ماء كل 30 دقيقة أثناء الدراسة.'
    ];
    return defaultTips[new Date().getDate() % defaultTips.length];
}

/* تحديث المساعد كل 30 ثانية */
setInterval(function() {
    if (CURRENT_USER) renderSmartAssistant();
}, 30000);


/* ============================================================
   الجزء 20: الإعدادات
   ============================================================ */
/* صفوف العطل المدرسية في الإعدادات */
function renderHolidayRows(list) {
    var box = document.getElementById('holidayList');
    if (!box) return;
    box.innerHTML = '';
    (list || []).forEach(function(h) {
        addHolidayRow(h.start || '', h.end || '', h.name || '');
    });
}
function addHolidayRow(start, end, name) {
    var box = document.getElementById('holidayList');
    if (!box) return;
    var row = document.createElement('div');
    row.className = 'holiday-row space-y-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600';
    row.innerHTML =
        '<div class="flex gap-1 items-center">' +
            '<input type="date" class="h-start flex-1 min-w-0 px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-[11px]">' +
            '<span class="text-slate-400 text-[10px]">←</span>' +
            '<input type="date" class="h-end flex-1 min-w-0 px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-[11px]">' +
            '<button type="button" onclick="this.closest(\'.holiday-row\').remove()" class="w-7 h-7 flex-shrink-0 rounded-md text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"><i class="fa-solid fa-trash text-[11px]"></i></button>' +
        '</div>' +
        '<input type="text" class="h-name w-full px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-[11px]" placeholder="اسم العطلة (اختياري)">';
    row.querySelector('.h-start').value = start || '';
    row.querySelector('.h-end').value = end || '';
    row.querySelector('.h-name').value = name || '';
    box.appendChild(row);
}
function collectHolidayRows() {
    var out = [];
    document.querySelectorAll('#holidayList .holiday-row').forEach(function(row) {
        var s = row.querySelector('.h-start').value;
        var e = row.querySelector('.h-end').value || s;
        if (!s) return;
        out.push({ start: s, end: e, name: row.querySelector('.h-name').value.trim() });
    });
    return out;
}
function openSettingsModal() {
    if (!CURRENT_USER) return;
    document.getElementById('settingUsername').value = CURRENT_USER.name || '';
    document.getElementById('settingGrade').value = CURRENT_USER.grade || '';
    document.getElementById('settingTerm').value = CURRENT_USER.term || '';
    document.getElementById('settingExamType').value = CURRENT_USER.examType || 'مراقبة';
    document.getElementById('settingSchoolYear').value = CURRENT_USER.schoolYear || '';
    document.getElementById('settingWeekAStart').value = appState.weekAStart || '';
    renderHolidayRows(appState.holidays || []);
    document.getElementById('settingsAvatarPreview').src = CURRENT_USER.avatar || DEFAULT_AVATAR;
    document.getElementById('settingsModal').classList.remove('hidden');
}
function closeSettingsModal() {
    document.getElementById('settingsModal').classList.add('hidden');
}
function handleAvatarUpload(e) {
    var f = e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function(ev){ document.getElementById('settingsAvatarPreview').src = ev.target.result; };
    r.readAsDataURL(f);
}
function saveProfileSettings(e) {
    e.preventDefault();
    var newName = document.getElementById('settingUsername').value.trim();
    var oldName = CURRENT_USER.name;
    
    /* حدّث محليا */
    CURRENT_USER.grade = document.getElementById('settingGrade').value.trim();
    CURRENT_USER.term = document.getElementById('settingTerm').value.trim();
    CURRENT_USER.examType = document.getElementById('settingExamType').value;
    CURRENT_USER.schoolYear = document.getElementById('settingSchoolYear').value.trim();
    CURRENT_USER.avatar = document.getElementById('settingsAvatarPreview').src;
    appState.weekAStart = document.getElementById('settingWeekAStart').value;
    appState.holidays = collectHolidayRows();
    
    /* إذا تغير الاسم، أرسله للسيرفر */
    var namePromise = Promise.resolve();
    if (newName && newName !== oldName) {
        namePromise = fetch('/api/me/name', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ name: newName })
        }).then(function(r) { return r.json().then(function(j){ return {ok: r.ok, data: j}; }); })
        .then(function(res) {
            if (!res.ok) throw new Error(res.data.message || 'فشل تغيير الاسم');
            CURRENT_USER.name = newName;
        });
    }
    
    namePromise.then(function() {
        /* حدّث البيانات */
        saveState();
        closeSettingsModal();
        renderApp();
    }).catch(function(err) {
        alert(err.message);
    });
}

/* نافذة تغيير كلمة السر */
function openChangePasswordModal() {
    document.getElementById('cpOldPassword').value = '';
    document.getElementById('cpNewPassword').value = '';
    document.getElementById('cpNewPassword2').value = '';
    document.getElementById('cpError').classList.add('hidden');
    document.getElementById('changePasswordModal').classList.remove('hidden');
}
function closeChangePasswordModal() {
    document.getElementById('changePasswordModal').classList.add('hidden');
}
function submitChangePassword(e) {
    e.preventDefault();
    var oldPwd = document.getElementById('cpOldPassword').value;
    var newPwd = document.getElementById('cpNewPassword').value;
    var newPwd2 = document.getElementById('cpNewPassword2').value;
    var err = document.getElementById('cpError');
    var btn = document.getElementById('cpSubmitBtn');
    
    err.classList.add('hidden');
    if (newPwd !== newPwd2) {
        err.textContent = 'كلمتا السر الجديدتان مختلفتان';
        err.classList.remove('hidden');
        return;
    }
    if (newPwd.length < 4) {
        err.textContent = 'كلمة السر قصيرة (4 أحرف على الأقل)';
        err.classList.remove('hidden');
        return;
    }
    
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    
    fetch('/api/me/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ oldPassword: oldPwd, newPassword: newPwd })
    })
    .then(function(r) { return r.json().then(function(j){ return {ok: r.ok, data: j}; }); })
    .then(function(res) {
        btn.disabled = false;
        btn.innerHTML = 'تغيير';
        if (!res.ok) {
            err.textContent = res.data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        closeChangePasswordModal();
        alert('تم تغيير كلمة السر بنجاح');
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = 'تغيير';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}
function deleteCurrentUser() {
    if (!CURRENT_USER) return;
    var id = CURRENT_USER.id;
    closeSettingsModal();
    deleteUser(id);
    backToUsers();
}

/* ============================================================
   الجزء 21: تبديل اللغة والوضع
   ============================================================ */
function applyDirection() {
    var l = appState.lang || 'ar';
    document.documentElement.setAttribute('lang', l);
    document.documentElement.setAttribute('dir', l === 'ar' ? 'rtl' : 'ltr');
}
function changeLanguage(l) {
    appState.lang = l;
    applyDirection();
    var sel = document.getElementById('langSelect');
    if (sel) sel.value = l;
    applyLanguage();
    renderApp();
    saveState();
    try { spGoogleTranslate(l); } catch (e) {}
}
function applyLanguage() {
    document.title = t('pageTitle');
    var elts = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < elts.length; i++) {
        var k = elts[i].getAttribute('data-i18n');
        var v = t(k);
        if (v) elts[i].textContent = v;
    }
    try { spGoogleTranslate(appState.lang); } catch (e) {}
}
/* ترجمة جوجل: تعمل فقط عند تغيير اللغة (ar/fr/en) من إعدادات اللغة، بلا شعار */
var _spGoogleTimer = null;
function spGoogleTranslate(l) {
    l = (l === 'fr' || l === 'en') ? l : 'ar';
    function applyOnce() {
        var combo = document.querySelector('.goog-te-combo');
        if (!combo) return false;
        try {
            if (combo.value === l) return true;
            if (l === 'ar' && !combo.value) return true;
            combo.value = l;
            combo.dispatchEvent(new Event('change'));
            return true;
        } catch (e) { return false; }
    }
    if (applyOnce()) return;
    if (_spGoogleTimer) clearInterval(_spGoogleTimer);
    var tries = 0;
    _spGoogleTimer = setInterval(function () {
        if (applyOnce() || ++tries > 60) { clearInterval(_spGoogleTimer); _spGoogleTimer = null; }
    }, 250);
}
function toggleDarkMode() {
    appState.darkMode = !appState.darkMode;
    applyTheme();
    saveState();
}
function applyTheme() {
    var icon = document.getElementById('themeIcon');
    if (appState.darkMode) {
        document.documentElement.classList.add('dark');
        if (icon) icon.className = 'fa-solid fa-sun text-amber-400 text-xs';
    } else {
        document.documentElement.classList.remove('dark');
        if (icon) icon.className = 'fa-solid fa-moon text-xs';
    }
}

/* ============================================================
   الجزء 22: التنقل
   ============================================================ */
function backToUsers() {
    document.getElementById('app').classList.add('hidden');
    document.getElementById('usersScreen').classList.remove('hidden');
    CURRENT_USER = null;
    if (SYNC_INTERVAL) { clearInterval(SYNC_INTERVAL); SYNC_INTERVAL = null; }
    loadUsers();
}

function logoutAccount() {
    if (!confirm('تسجيل الخروج من الحساب؟')) return;
    fetch('/api/account/logout', { method:'POST', credentials:'include' })
    .then(function(){ 
        AUTH_TOKEN = null;
        CURRENT_ACCOUNT = null;
        try { localStorage.removeItem('acc_token'); } catch(e){}
        location.reload();
    })
    .catch(function(){ location.reload(); });
}

/* ============================================================
   الجزء 23: الحفظ على السيرفر
   ============================================================ */
function saveState() {
    if (!CURRENT_USER) return Promise.resolve(false);
    
    /* مؤشر الحفظ (اختياري) */
    if (typeof showSaveIndicator === 'function') {
        showSaveIndicator();
    }
    
    var body = {
        name: CURRENT_USER.name,
        avatar: CURRENT_USER.avatar,
        grade: CURRENT_USER.grade,
        term: CURRENT_USER.term,
        examType: CURRENT_USER.examType,
        schoolYear: CURRENT_USER.schoolYear,
        subjects: appState.subjects,
        timetable: appState.timetable,
        homework: appState.homework,
        preparation: appState.preparation,
        prepChecked: appState.prepChecked,
                      extras: { 
            series: appState.series || [], 
            notes: appState.notes || [],
            tutorial: appState.tutorial || null,
            notifications: appState.notifications || null,
            exams: appState.exams || [],
            theme: appState.theme || 'orange',
            tutoringAttendance: appState.tutoringAttendance || {},
            holidays: appState.holidays || [],
            badgeCounters: appState.badgeCounters || {},
            p14: (typeof p14GetPrefs === 'function') ? p14GetPrefs() : null,
            p15: (typeof p15GetPrefs === 'function') ? p15GetPrefs() : null
        },
        lang: appState.lang,
        darkMode: appState.darkMode
    };
    /* اسم الجلسة (مراقبة/تأليفي × الثلاثي): يرسله السيرفر مع الطلبات التي لا تمر عبر الواجهة (SW) */
    try {
        if (typeof p44GetSession === 'function') {
            var _p44s = p44GetSession();
            body.spSessionKey = _p44s.scope + ':' + _p44s.term;
        }
    } catch (e) { }
    /* حفظ نسخة محلية في IndexedDB (وضع عدم الاتصال) */
    var snapUser = offlineBuildSnapUser(body);
    offlineSaveSnapshot(snapUser, true, body);
    offlinePendingSync = true;
    if (navigator.onLine === false) {
        offlineUpdateIndicator();
        offlineRequestBackgroundSync();
        if (typeof showToast === 'function') showToast('📴 بدون اتصال — تم الحفظ على جهازك');
        return Promise.resolve(false);
    }
    return fetch('/api/me', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    }).then(function(r){ return r.json(); }).then(function(d){
        var ok = !!(d && d.ok);
        if (ok) { console.log('✓ تم الحفظ'); offlinePendingSync = false; offlineSaveSnapshot(snapUser, false); }
        offlineUpdateIndicator();
        return ok;
    }).catch(function(err){ console.error('Save error:', err); offlineUpdateIndicator(); offlineRequestBackgroundSync(); return false; });
}

    
function manualSave() {
    if (!CURRENT_USER) return;
    var btn = document.getElementById('btnManualSave');
    var orig = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    saveState();
    setTimeout(function(){
        btn.innerHTML = '<i class="fa-solid fa-check"></i> تم';
        btn.classList.add('bg-emerald-500', 'text-white');
        setTimeout(function(){
            btn.innerHTML = orig;
            btn.classList.remove('bg-emerald-500', 'text-white');
            btn.disabled = false;
        }, 1500);
    }, 800);
}

/* ============================================================
   الجزء 24: التصدير والاستيراد
   ============================================================ */
/* ============================================================
   نظام التصدير بخيارات
   ============================================================ */


    
   
 /* ============================================================
   نظام التصدير بخيارات
   ============================================================ */

var EXPORT_OPTIONS = [
    { id: 'subjects',      label: 'المواد والأوراق',      icon: 'fa-list-check',   default: true,  source: function() { return appState.subjects || []; } },
    { id: 'timetable',     label: 'الجدول الأسبوعي',       icon: 'fa-table-cells',  default: true,  source: function() { return appState.timetable || {}; } },
    { id: 'homework',      label: 'الواجبات',              icon: 'fa-book-bookmark',default: true,  source: function() { return appState.homework || []; } },
    { id: 'preparation',   label: 'التحضير والأدوات',      icon: 'fa-clipboard-check', default: true, source: function() { return appState.preparation || {}; } },
    { id: 'prepChecked',   label: 'حالة التحضير اليومية', icon: 'fa-check-square', default: false, source: function() { return appState.prepChecked || {}; } },
    { id: 'series',        label: 'السلاسل',               icon: 'fa-pen-ruler',    default: true,  source: function() { return appState.series || []; } },
    { id: 'notes',         label: 'الملاحظات',             icon: 'fa-note-sticky',  default: true,  source: function() { return appState.notes || []; } },
    { id: 'exams',         label: 'الامتحانات',            icon: 'fa-calendar-days',default: true,  source: function() { return appState.exams || []; } },
    { id: 'results',       label: 'النتائج والمعاملات',    icon: 'fa-graduation-cap', default: true, source: function() { return { results: CURRENT_RESULTS, coefficients: CURRENT_COEFFICIENTS }; } },
    { id: 'stats',         label: 'النقاط والإحصائيات',    icon: 'fa-star',         default: true,  source: function() { return { points: CURRENT_STATS.points, currentStreak: CURRENT_STATS.currentStreak, longestStreak: CURRENT_STATS.longestStreak }; } },
    { id: 'badges',        label: 'الشارات',               icon: 'fa-trophy',       default: true,  source: function() { return (typeof badgesState !== 'undefined' ? badgesState.unlocked : {}) || {}; } },
    { id: 'tutoring',      label: 'دروس خصوصية',           icon: 'fa-chalkboard-user', default: true, source: function() { return CURRENT_TUTORING || []; } },
    { id: 'settings',      label: 'الإعدادات (لغة، مظهر)', icon: 'fa-gear',        default: true,  source: function() { return { lang: appState.lang, darkMode: appState.darkMode, theme: appState.theme, weekAStart: appState.weekAStart, holidays: appState.holidays || [] }; } },
    { id: 'profile',       label: 'الملف الشخصي',          icon: 'fa-user',         default: true,  source: function() { return { name: CURRENT_USER ? CURRENT_USER.name : '', grade: CURRENT_USER ? CURRENT_USER.grade : '', term: CURRENT_USER ? CURRENT_USER.term : '', examType: CURRENT_USER ? CURRENT_USER.examType : '', schoolYear: CURRENT_USER ? CURRENT_USER.schoolYear : '', avatar: CURRENT_USER ? CURRENT_USER.avatar : '' }; } }
];

var exportSelected = {};

function openExportModal() {
    exportSelected = {};
    EXPORT_OPTIONS.forEach(function(opt) { exportSelected[opt.id] = opt.default; });
    renderExportOptions();
    updateExportSizeEstimate();
    document.getElementById('exportModal').classList.remove('hidden');
}

function closeExportModal() {
    document.getElementById('exportModal').classList.add('hidden');
}

function renderExportOptions() {
    var container = document.getElementById('exportOptions');
    if (!container) return;
    container.innerHTML = '';
    
    EXPORT_OPTIONS.forEach(function(opt) {
        var isChecked = !!exportSelected[opt.id];
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.onclick = function() { toggleExportOption(opt.id); };
        btn.className = 'w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-colors text-start ' + 
            (isChecked 
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800' 
                : 'bg-slate-50 dark:bg-slate-700/40 border-slate-200 dark:border-slate-600');
        
        btn.innerHTML = 
            '<div class="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ' +
                (isChecked ? 'bg-emerald-500 text-white' : 'bg-slate-200 dark:bg-slate-600 text-slate-500 dark:text-slate-400') + '">' +
                '<i class="fa-solid ' + (isChecked ? 'fa-check' : opt.icon) + ' text-sm"></i>' +
            '</div>' +
            '<div class="flex-1 min-w-0">' +
                '<p class="text-sm font-bold ' + (isChecked ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-700 dark:text-slate-200') + '">' + opt.label + '</p>' +
                '<p class="text-[10px] ' + (isChecked ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400') + '">' + getExportCount(opt.id) + '</p>' +
            '</div>';
        
        container.appendChild(btn);
    });
}

function getExportCount(optId) {
    try {
        var data = EXPORT_OPTIONS.find(function(o) { return o.id === optId; }).source();
        if (Array.isArray(data)) return data.length + ' عنصر';
        if (data && typeof data === 'object') return Object.keys(data).length + ' عنصر';
        return '0 عنصر';
    } catch(e) { return '—'; }
}

function toggleExportOption(optId) {
    exportSelected[optId] = !exportSelected[optId];
    renderExportOptions();
    updateExportSizeEstimate();
}

function toggleExportAll(value) {
    EXPORT_OPTIONS.forEach(function(opt) { exportSelected[opt.id] = value; });
    renderExportOptions();
    updateExportSizeEstimate();
}

function updateExportSizeEstimate() {
    var el = document.getElementById('exportSizeEstimate');
    if (!el) return;
    var preview = buildExportData();
    var size = new Blob([JSON.stringify(preview)]).size;
    if (size < 1024) el.textContent = size + ' B';
    else if (size < 1024 * 1024) el.textContent = (size / 1024).toFixed(1) + ' KB';
    else el.textContent = (size / (1024 * 1024)).toFixed(2) + ' MB';
}

function buildExportData() {
    var data = {
        version: 3,
        exportedAt: new Date().toISOString(),
        exportedBy: CURRENT_USER ? CURRENT_USER.name : 'User',
        selectedOptions: Object.keys(exportSelected).filter(function(k) { return exportSelected[k]; })
    };
    
    EXPORT_OPTIONS.forEach(function(opt) {
        if (!exportSelected[opt.id]) return;
        try { data[opt.id] = opt.source(); }
        catch(e) { console.warn('Export error for', opt.id, e); data[opt.id] = null; }
    });
    
    return data;
}

function confirmExport() {
    var selected = Object.keys(exportSelected).filter(function(k) { return exportSelected[k]; });
    if (selected.length === 0) {
        showToast('⚠️ اختر عنصراً واحداً على الأقل');
        return;
    }
    
    var btn = document.getElementById('exportConfirmBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري التحضير...';
    
    setTimeout(function() {
        try {
            var data = buildExportData();
            var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            var userName = (CURRENT_USER && CURRENT_USER.name) ? CURRENT_USER.name.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, '_') : 'user';
            a.download = 'study_portal_' + userName + '_' + new Date().toISOString().slice(0, 10) + '.json';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            closeExportModal();
            showToast('✓ تم تصدير ' + selected.length + ' قسم');
        } catch(e) {
            console.error('Export error:', e);
            showToast('❌ فشل التصدير');
        }
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-download me-1"></i> تصدير';
    }, 100);
}   
function applyImportedData(parsed) {
    var imported = [];

    /* المواد */
    if (Array.isArray(parsed.subjects)) {
        appState.subjects = parsed.subjects;
        imported.push('المواد (' + parsed.subjects.length + ')');
    }
    /* الجدول */
    if (parsed.timetable && typeof parsed.timetable === 'object') {
        appState.timetable = parsed.timetable;
        imported.push('الجدول');
    }
    /* الواجبات */
    if (Array.isArray(parsed.homework)) {
        appState.homework = parsed.homework;
        imported.push('الواجبات (' + parsed.homework.length + ')');
    }
    /* التحضير */
    if (parsed.preparation && typeof parsed.preparation === 'object') {
        appState.preparation = parsed.preparation;
        imported.push('التحضير');
    }
    if (parsed.prepChecked && typeof parsed.prepChecked === 'object') {
        appState.prepChecked = parsed.prepChecked;
    }
    /* السلاسل */
    if (Array.isArray(parsed.series)) {
        appState.series = parsed.series;
        imported.push('السلاسل (' + parsed.series.length + ')');
    } else if (parsed.extras && Array.isArray(parsed.extras.series)) {
        appState.series = parsed.extras.series;
        imported.push('السلاسل (' + parsed.extras.series.length + ')');
    }
    /* الملاحظات */
    if (Array.isArray(parsed.notes)) {
        appState.notes = parsed.notes;
        imported.push('الملاحظات (' + parsed.notes.length + ')');
    } else if (parsed.extras && Array.isArray(parsed.extras.notes)) {
        appState.notes = parsed.extras.notes;
        imported.push('الملاحظات (' + parsed.extras.notes.length + ')');
    }
    /* الامتحانات */
    if (Array.isArray(parsed.exams)) {
        appState.exams = parsed.exams;
        imported.push('الامتحانات (' + parsed.exams.length + ')');
    }
    /* النتائج والمعاملات (تُرسل للخادم) */
    var resList = null, coefs = null;
    if (parsed.results) {
        if (Array.isArray(parsed.results)) {
            resList = parsed.results;
        } else if (typeof parsed.results === 'object') {
            if (Array.isArray(parsed.results.results)) resList = parsed.results.results;
            if (parsed.results.coefficients) coefs = parsed.results.coefficients;
        }
    }
    if (parsed.coefficients) coefs = parsed.coefficients;
    if (resList) {
        CURRENT_RESULTS = resList;
        imported.push('النتائج (' + resList.length + ')');
        resList.forEach(function(r) {
            var body = {
                subjectId: r.subject_id || r.subjectId,
                subjectName: r.subject_name || r.subjectName || '',
                examType: r.exam_type || r.examType,
                examDate: (r.exam_date || r.examDate || '').slice(0, 10),
                score: r.score,
                maxScore: r.max_score || r.maxScore || 20,
                coefficient: r.coefficient || 1,
                note: r.note || ''
            };
            if (body.subjectId && body.examType && body.examDate && body.score != null) {
                fetch('/api/results', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(body) }).catch(function(){});
            }
        });
        setTimeout(function(){ if (typeof loadResults === 'function') loadResults(); }, 800);
    }
    if (coefs && typeof coefs === 'object') {
        CURRENT_COEFFICIENTS = coefs;
        Object.keys(coefs).forEach(function(sid) {
            fetch('/api/results/coefficient', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ subjectId: sid, coefficient: coefs[sid] }) }).catch(function(){});
        });
        imported.push('المعاملات');
    }
    /* النقاط والإحصائيات (عرض فقط) */
    if (parsed.stats && typeof parsed.stats === 'object') {
        if (typeof parsed.stats.points === 'number') CURRENT_STATS.points = parsed.stats.points;
        if (parsed.stats.currentStreak != null) CURRENT_STATS.currentStreak = parsed.stats.currentStreak;
        if (parsed.stats.longestStreak != null) CURRENT_STATS.longestStreak = parsed.stats.longestStreak;
        imported.push('النقاط والإحصائيات');
    }
    /* الشارات */
    if (parsed.badges && typeof parsed.badges === 'object') {
        badgesState.unlocked = parsed.badges;
        imported.push('الشارات (' + Object.keys(parsed.badges).length + ')');
    }
    /* دروس خصوصية (تُرسل للخادم) */
    if (Array.isArray(parsed.tutoring)) {
        imported.push('دروس خصوصية (' + parsed.tutoring.length + ')');
        parsed.tutoring.forEach(function(t) {
            var body = {
                subjectId: t.subject_id || t.subjectId,
                name: t.name,
                scheduleType: t.schedule_type || t.scheduleType || 'weekly',
                weekDay: t.week_day || t.weekDay || '',
                intervalDays: t.interval_days || t.intervalDays || 7,
                startDate: (t.start_date || t.startDate || '').slice(0, 10),
                endDate: (t.end_date || t.endDate || '').slice(0, 10),
                timeStart: t.time_start || t.timeStart || '',
                timeEnd: t.time_end || t.timeEnd || '',
                room: t.room || '',
                addToTimetable: false
            };
            if (body.subjectId && body.startDate && body.endDate) {
                fetch('/api/tutoring', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(body) }).catch(function(){});
            }
        });
        setTimeout(function(){ if (typeof loadTutoring === 'function') loadTutoring(); }, 800);
    }
    /* الإعدادات */
    if (parsed.settings && typeof parsed.settings === 'object') {
        if (parsed.settings.lang) appState.lang = parsed.settings.lang;
        if (typeof parsed.settings.darkMode !== 'undefined') appState.darkMode = parsed.settings.darkMode;
        if (parsed.settings.theme) appState.theme = parsed.settings.theme;
        if (parsed.settings.weekAStart) appState.weekAStart = parsed.settings.weekAStart;
        if (Array.isArray(parsed.settings.holidays)) appState.holidays = parsed.settings.holidays;
        imported.push('الإعدادات');
    }
    /* الملف الشخصي */
    if (parsed.profile && typeof parsed.profile === 'object' && CURRENT_USER) {
        ['name', 'grade', 'term', 'examType', 'schoolYear', 'avatar'].forEach(function(k) {
            if (typeof parsed.profile[k] !== 'undefined') CURRENT_USER[k] = parsed.profile[k];
        });
        imported.push('الملف الشخصي');
    }
    /* دعم البنية القديمة */
    if (parsed.lang) appState.lang = parsed.lang;
    if (typeof parsed.darkMode !== 'undefined') appState.darkMode = parsed.darkMode;

    /* Migration */
    try { migrateSubjectItems(); } catch (e) {}
    try { if (typeof migrateSeriesItems === 'function') migrateSeriesItems(); } catch (e) {}

    /* إعادة العرض */
    applyDirection();
    applyTheme();
    applyThemeColor();
    applyLanguage();
    renderApp();

    /* حفظ على السيرفر */
    saveState();

    return { imported: imported };
}

function importJSON() {
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'application/json,.json';
    inp.onchange = function(e) {
        var f = e.target.files[0];
        if (!f) return;

        /* تحقق من الحجم */
        if (f.size > 10 * 1024 * 1024) {
            alert('❌ الملف كبير جداً (الحد الأقصى 10 MB)');
            return;
        }

        var r = new FileReader();
        r.onload = function(ev) {
            try {
                var parsed = JSON.parse(ev.target.result);
                var res = applyImportedData(parsed);

                var msg = '✅ تم الاستيراد بنجاح!\n\n';
                if (res.imported.length > 0) {
                    msg += '📦 العناصر المُستوردة:\n' + res.imported.map(function(x) { return '  • ' + x; }).join('\n');
                } else {
                    msg += '⚠️ لم يتم استيراد أي عنصر جديد.';
                }
                alert(msg);

                /* حدّث الشارات إذا كانت مستوردة */
                if (parsed.badges) {
                    setTimeout(function() {
                        if (typeof updateBadgesCounters === 'function') updateBadgesCounters();
                    }, 500);
                }
            } catch (err) {
                console.error('Import error:', err);
                alert('❌ ملف غير صالح\n\n' + err.message);
            }
        };
        r.readAsText(f);
    };
    inp.click();
}

/* ============================================================
   الجزء 25: ترجمة تلقائية
   ============================================================ */
async function autoTranslate(fieldId) {
    var inp = document.getElementById(fieldId);
    if (!inp) return;
    var text = inp.value.trim();
    if (!text) return;

    var srcLang = /[\u0600-\u06FF]/.test(text) ? 'ar' : (/[àâçéèêëîïôûùüÿñæœ]/i.test(text) ? 'fr' : 'en');
    var targets = ['ar','fr','en'].filter(function(l){ return l !== srcLang; });

    /* جرّب القاموس المحلي أولاً */
    var dictAll = {};
    ['ar','fr','en'].forEach(function(l){ dictAll[l] = lookupDict(text, l); });
    var hasDict = dictAll.ar || dictAll.fr || dictAll.en;

    if (hasDict) {
        if (fieldId === 'subjectTitleAr' || fieldId === 'subjectTitleFr' || fieldId === 'subjectTitleEn') {
            if (dictAll.ar) document.getElementById('subjectTitleAr').value = dictAll.ar;
            if (dictAll.fr) document.getElementById('subjectTitleFr').value = dictAll.fr;
            if (dictAll.en) document.getElementById('subjectTitleEn').value = dictAll.en;
        }
        return;
    }

    /* إذا لم يكن موجودًا في القاموس، استخدم MyMemory API */
    var btn = (typeof event !== 'undefined' && event) ? event.currentTarget : null;
    if (btn) btn.classList.add('loading');

    var results = {};
    for (var i = 0; i < targets.length; i++) {
        var tr = await myMemoryTranslate(text, srcLang, targets[i]);
        if (tr) results[targets[i]] = tr;
    }
    results[srcLang] = text;

    if (fieldId === 'subjectTitleAr' || fieldId === 'subjectTitleFr' || fieldId === 'subjectTitleEn') {
        if (results.ar !== undefined) document.getElementById('subjectTitleAr').value = results.ar;
        if (results.fr !== undefined) document.getElementById('subjectTitleFr').value = results.fr;
        if (results.en !== undefined) document.getElementById('subjectTitleEn').value = results.en;
    }

    if (btn) btn.classList.remove('loading');
}

/* دالة الترجمة عبر MyMemory */
function myMemoryTranslate(text, from, to) {
    return new Promise(function(resolve){
        try {
            var u = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) + '&langpair=' + from + '|' + to;
            fetch(u)
                .then(function(r){ return r.json(); })
                .then(function(j){
                    resolve((j && j.responseData && j.responseData.translatedText) || null);
                })
                .catch(function(){ resolve(null); });
        } catch (e) { resolve(null); }
    });
}


/* ============================================================
   Pomodoro — نسخة مصححة (بدون تكرار)
   ============================================================ */

var pomodoroInterval = null;      /* مرجع واحد فقط للمؤقت */
var pomodoroSeconds = 25 * 60;
var pomodoroRunning = false;
var pomodoroMode = "focus";

function togglePomodoro() {
    /* 🛑 إيقاف أي مؤقت قديم قبل البدء */
    if (pomodoroInterval) {
        clearInterval(pomodoroInterval);
        pomodoroInterval = null;
    }
    
    if (pomodoroRunning) {
        /* إيقاف مؤقت */
        pomodoroRunning = false;
        var btn = document.getElementById('timerToggleBtn');
        if (btn) btn.innerHTML = '<i class="fa-solid fa-play text-[10px]"></i>';
        return;
    }
    
    /* بدء جديد */
    pomodoroRunning = true;
    var btn = document.getElementById('timerToggleBtn');
    if (btn) btn.innerHTML = '<i class="fa-solid fa-pause text-[10px]"></i>';
    
    /* 🎯 استخدم Date.now() لحساب الوقت بدقة */
    var endTime = Date.now() + (pomodoroSeconds * 1000);
    
    pomodoroInterval = setInterval(function() {
        var now = Date.now();
        var remaining = Math.max(0, Math.round((endTime - now) / 1000));
        
        /* 🛑 إذا انتهى، أوقف */
        if (remaining <= 0) {
            clearInterval(pomodoroInterval);
            pomodoroInterval = null;
            pomodoroRunning = false;
            pomodoroSeconds = 0;
            updatePomodoroDisplay();
            
            if (btn) btn.innerHTML = '<i class="fa-solid fa-play text-[10px]"></i>';
            
            /* انتهت الجلسة */
            if (pomodoroMode === 'focus') {
                alert('🎉 انتهت جلسة التركيز! خذ استراحة 5 دقائق.');
                pomodoroMode = 'break';
                pomodoroSeconds = 5 * 60;
            } else {
                alert('☕ انتهت الاستراحة! لنبدأ جلسة جديدة.');
                pomodoroMode = 'focus';
                pomodoroSeconds = 25 * 60;
            }
            updatePomodoroDisplay();
            return;
        }
        
        /* 🎯 تحديث الرقم فقط إذا تغير */
        if (remaining !== pomodoroSeconds) {
            pomodoroSeconds = remaining;
            updatePomodoroDisplay();
        }
    }, 500);   /* كل نصف ثانية، أدق من ثانية كاملة */
}

function updatePomodoroDisplay() {
    var m = Math.floor(pomodoroSeconds / 60);
    var s = pomodoroSeconds % 60;
    var td = document.getElementById('timerDisplay');
    var pm = document.getElementById('pomodoroMode');
    if (td) td.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    if (pm) pm.textContent = pomodoroMode === 'focus' ? 'تركيز' : 'استراحة';
}

function resetPomodoro() {
    /* 🛑 أوقف أي مؤقت نشط */
    if (pomodoroInterval) {
        clearInterval(pomodoroInterval);
        pomodoroInterval = null;
    }
    pomodoroRunning = false;
    pomodoroMode = 'focus';
    pomodoroSeconds = 25 * 60;
    updatePomodoroDisplay();
    var btn = document.getElementById('timerToggleBtn');
    if (btn) btn.innerHTML = '<i class="fa-solid fa-play text-[10px]"></i>';
}

/* ============================================================
   الجزء 28: بدء التطبيق
   ============================================================ */
window.addEventListener('DOMContentLoaded', function(){
    /* اتجاه الصفحة حسب اللغة المحفوظة */
    applyDirection();
    /* استرجاع الحساب */
    try {
        var saved = localStorage.getItem('acc_token');
        if (saved) {
            AUTH_TOKEN = saved;
            fetch('/api/account/me', {
                credentials: 'include',
                headers: { 'Authorization': 'Bearer ' + AUTH_TOKEN }
            })
            .then(function(r){ 
                if (!r.ok) { var he = new Error('http_' + r.status); he.http = r.status; throw he; }
                return r.json();
            })
            .then(function(data){
                if (data && data.account) {
                    CURRENT_ACCOUNT = data.account;
                    offlineCacheAccount();
                    enterAccountPanel();
                    return;
                }
                showAccountScreen();
            })
            .catch(function(e){
                /* انقطاع الاتصال: لا نحذف الجلسة، نفتح التطبيق من النسخة المحلية */
                if (!e || !e.http) {
                    if (offlineBootFromCache()) return;
                }
                try { localStorage.removeItem('acc_token'); } catch(err){}
                AUTH_TOKEN = null;
                showAccountScreen();
            });
        } else {
            showAccountScreen();
        }
    } catch (e) {
        showAccountScreen();
    }
    
    /* مؤقتات */
    countdownTicker = setInterval(function(){ if (CURRENT_USER) renderCountdown(); }, 60000);
    assistantClockTicker = setInterval(function(){ if (CURRENT_USER) renderSmartAssistant(); }, 1000);
});
/* ============================================================
   دالة مساعدة: كتابة نص في عنصر
   ============================================================ */
function setText(id, txt) {
    var el = document.getElementById(id);
    if (el) el.textContent = txt;
}

/* اختصارات التطبيق والإشعارات: ?tab=... و ?action=pomodoro|exam */
var spLaunchParamsDone = false;
function spHandleLaunchParams() {
    if (spLaunchParamsDone) return;
    spLaunchParamsDone = true;
    var q;
    try { q = new URLSearchParams(location.search || ''); } catch (e) { return; }
    var tab = q.get('tab');
    var act = q.get('action');
    if (!tab && !act) return;
    try {
        if (tab && typeof switchTab === 'function') switchTab(tab);
        if (act === 'pomodoro' && typeof openFocusModal === 'function') openFocusModal();
        if (act === 'exam' && typeof enterExamMode === 'function') enterExamMode();
        if (history && history.replaceState) history.replaceState(null, '', location.pathname);
    } catch (e) { }
}

function showAccountScreen() {
    document.getElementById('accountScreen').classList.remove('hidden');
    document.getElementById('usersScreen').classList.add('hidden');
    document.getElementById('app').classList.add('hidden');
}
    
/* ============================================================
   الجزء 29: التعديلات على الدوال الموجودة
   ============================================================ */

/* تعديل switchTab لدعم tutoring */
var _originalSwitchTab = switchTab;
switchTab = function(tab) {
    _originalSwitchTab(tab);
    if (tab === 'tutoring') renderTutoringList();
};

/* تعديل renderTimetable لإضافة حصص التدارك */
var _originalRenderTimetable = renderTimetable;

/* ============================================================
   الجزء 30: دوال النسخ من حساب
   ============================================================ */
function toggleCopyOptions() {
    var checkbox = document.getElementById('copyFromExisting');
    var options = document.getElementById('copyOptions');
    if (checkbox.checked) {
        options.classList.remove('hidden');
        populateCopySourceSelect();
    } else {
        options.classList.add('hidden');
    }
}

function populateCopySourceSelect() {
    var sel = document.getElementById('copySourceSelect');
    sel.innerHTML = '<option value="">— اختر —</option>';
    CURRENT_USERS.forEach(function(u) {
        var o = document.createElement('option');
        o.value = u.id;
        o.textContent = u.name;
        sel.appendChild(o);
    });
}

/* تعديل openAddUserModal لإعادة تعيين حالة النسخ */
var _originalOpenAddUserModal = openAddUserModal;
openAddUserModal = function() {
    _originalOpenAddUserModal();
    var cb = document.getElementById('copyFromExisting');
    if (cb) cb.checked = false;
    var opts = document.getElementById('copyOptions');
    if (opts) opts.classList.add('hidden');
};

/* تعديل submitAddUser لدعم النسخ */
/* تعديل submitAddUser لدعم النسخ + نسخ الشارات */
var _originalSubmitAddUser = submitAddUser;
submitAddUser = function(e) {
    e.preventDefault();
    var name = document.getElementById('newUserName').value.trim();
    var pwd = document.getElementById('newUserPassword').value.trim();
    var err = document.getElementById('addUserError');
    var btn = document.getElementById('addUserBtn');
    err.classList.add('hidden');
    if (!name) {
        err.textContent = 'اسم الحساب مطلوب';
        err.classList.remove('hidden');
        return;
    }
    
    var copyFrom = document.getElementById('copyFromExisting').checked;
    var sourceUserId = document.getElementById('copySourceSelect').value;
    var copyBadges = document.getElementById('copyBadgesToo') && document.getElementById('copyBadgesToo').checked;
    
    if (copyFrom && !sourceUserId) {
        err.textContent = 'اختر الحساب المصدر';
        err.classList.remove('hidden');
        return;
    }
    
    if (copyBadges && !sourceUserId) {
        err.textContent = 'اختر الحساب المصدر لنسخ الشارات';
        err.classList.remove('hidden');
        return;
    }
    
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    
    var url = copyFrom ? '/api/users/copy' : '/api/users';
    var body = copyFrom 
        ? { sourceUserId: sourceUserId, targetName: name, targetPassword: pwd }
        : { name: name, password: pwd };
    
    fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + AUTH_TOKEN
        },
        credentials: 'include',
        body: JSON.stringify(body)
    })
    .then(function(r) { return r.json().then(function(j) { return { ok: r.ok, data: j }; }); })
    .then(function(res) {
        if (!res.ok) {
            btn.disabled = false;
            btn.innerHTML = 'إضافة';
            err.textContent = res.data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        
        var newUserId = res.data.userId;
        
        /* إذا طُلب نسخ الشارات */
        if (copyBadges && sourceUserId && newUserId) {
            return fetch('/api/users/copy-badges', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer ' + AUTH_TOKEN
                },
                credentials: 'include',
                body: JSON.stringify({ sourceUserId: sourceUserId, targetUserId: newUserId })
            })
            .then(function(r) { return r.json(); })
            .then(function(badgeRes) {
                btn.disabled = false;
                btn.innerHTML = 'إضافة';
                closeAddUserModal();
                loadUsers();
                if (badgeRes.ok && badgeRes.copied > 0) {
                    showToast('✓ تم نسخ ' + badgeRes.copied + ' شارة');
                }
            });
        }
        
        btn.disabled = false;
        btn.innerHTML = 'إضافة';
        closeAddUserModal();
        loadUsers();
    })
    .catch(function(err2) {
        btn.disabled = false;
        btn.innerHTML = 'إضافة';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
        console.error(err2);
    });
};

/* إعادة تعيين checkbox نسخ الشارات عند فتح المودال */
var _originalOpenAddUserModal2 = openAddUserModal;
openAddUserModal = function() {
    _originalOpenAddUserModal2();
    var cb = document.getElementById('copyBadgesToo');
    if (cb) cb.checked = false;
};
/* ============================================================
   الجزء 31: دوال دروس خصوصية (التدارك)
   ============================================================ */

var CURRENT_TUTORING = [];
var editingTutoringId = null;
var currentTutoringForDetail = null;

/* حساب تواريخ جلسات التدارك */
function computeTutoringDates(session) {
    var dates = [];
    var start = new Date(session.start_date);
    var end = new Date(session.end_date);
    start.setHours(0,0,0,0);
    end.setHours(0,0,0,0);
    
    if (session.schedule_type === 'weekly') {
        var targetDay = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].indexOf(session.week_day);
        var current = new Date(start);
        while (current <= end) {
            if (current.getDay() === targetDay) {
                dates.push(new Date(current));
            }
            current.setDate(current.getDate() + 1);
        }
    } else if (session.schedule_type === 'interval') {
        var interval = session.interval_days || 7;
        var current = new Date(start);
        while (current <= end) {
            dates.push(new Date(current));
            current.setDate(current.getDate() + interval);
        }
    }
    
    return dates;
}

/* تنسيق التاريخ */
function formatDateAr(d) {
    var days = ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
    var months = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
    return days[d.getDay()] + ' ' + d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
}

function toDateString(d) {
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + dd;
}
/* ============================================================
   الجزء 32: نظام النقاط والـ Streak
   ============================================================ */

var CURRENT_STATS = {
    points: 0,
    currentStreak: 0,
    longestStreak: 0,
    lastCompletedDay: null,
    repairCost: 20,
    repairCount: 0,
    todayStr: null,
    todayProgress: null,
    missedDays: [],
    repairCostTotal: 0,
    recent: []
};

var selectedRepairDays = {};

/* جلب الإحصائيات من السيرفر */
function loadStats() {
    fetch('/api/stats', { credentials: 'include' })
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(data) {
        if (!data || !data.ok) return;
        CURRENT_STATS = data;
        renderStats();
    })
    .catch(function(err) { console.error('Load stats error:', err); });
}

/* عرض الإحصائيات */
function renderStats() {
    /* البطاقات */
    var el;
    el = document.getElementById('statPoints');
    if (el) el.textContent = CURRENT_STATS.points || 0;
    el = document.getElementById('statStreak');
    if (el) el.textContent = CURRENT_STATS.currentStreak || 0;
    el = document.getElementById('statLongest');
    if (el) el.textContent = CURRENT_STATS.longestStreak || 0;
    el = document.getElementById('statMissed');
    if (el) el.textContent = (CURRENT_STATS.missedDays || []).length;
    
    /* الهدف اليومي */
    var progress = CURRENT_STATS.todayProgress;
    if (progress) {
        var goalType = progress.goal_type === 'papers' ? 'أوراق' : 'مهام';
        document.getElementById('goalDescription').textContent = 'هدف: ' + progress.goal_value + ' ' + goalType;
        document.getElementById('goalCurrent').textContent = progress.current_value || 0;
        document.getElementById('goalTarget').textContent = progress.goal_value || 0;
        
        var pct = 0;
        if (progress.goal_value > 0) {
            pct = Math.min(100, Math.round((progress.current_value || 0) / progress.goal_value * 100));
        }
        var bar = document.getElementById('goalProgressBar');
        if (bar) bar.style.width = pct + '%';
        
        var status = document.getElementById('goalStatus');
        if (status) {
            if (progress.goal_met) {
                status.textContent = '✓ تحقق الهدف!';
                status.parentElement.classList.add('text-emerald-600', 'dark:text-emerald-400');
            } else {
                status.textContent = 'أنجز ' + Math.max(0, progress.goal_value - (progress.current_value || 0)) + ' ' + goalType + ' لتحقيق الهدف';
            }
        }
    } else {
        document.getElementById('goalDescription').textContent = 'لم يُحدد هدف';
        document.getElementById('goalCurrent').textContent = '0';
        document.getElementById('goalTarget').textContent = '0';
        var bar2 = document.getElementById('goalProgressBar');
        if (bar2) bar2.style.width = '0%';
    }
    
    /* تحذير الأيام الفائتة */
    var warning = document.getElementById('missedWarning');
    var missed = CURRENT_STATS.missedDays || [];
    if (warning) {
        if (missed.length > 0) {
            warning.classList.remove('hidden');
            var desc = document.getElementById('missedDescription');
            if (desc) {
                desc.textContent = 'لديك ' + missed.length + ' يوم فائت. ترميمه سيكلفك ' + CURRENT_STATS.repairCostTotal + ' نقطة.';
            }
        } else {
            warning.classList.add('hidden');
        }
    }
    
    /* شبكة الأيام الأخيرة */
    renderRecentDays();
}

/* عرض الأيام الأخيرة */
function renderRecentDays() {
    var grid = document.getElementById('recentDaysGrid');
    if (!grid) return;
    grid.innerHTML = '';
    
    var today = new Date();
    today.setHours(0,0,0,0);
    
    /* آخر 30 يوم من الأقدم للأحدث */
    var days = [];
    for (var i = 29; i >= 0; i--) {
        var d = new Date(today);
        d.setDate(d.getDate() - i);
        var str = d.getFullYear() + '-' + 
                  String(d.getMonth() + 1).padStart(2, '0') + '-' + 
                  String(d.getDate()).padStart(2, '0');
        days.push({ date: str, day: d });
    }
    
    /* خريطة الأيام المسجّلة */
    var map = {};
    (CURRENT_STATS.recent || []).forEach(function(r) {
        var dayStr = typeof r.day === 'string' ? r.day.slice(0,10) : '';
        map[dayStr] = r;
    });
    
    /* خريطة الأيام الفائتة (القابلة للترميم) */
    var missedSet = {};
    (CURRENT_STATS.missedDays || []).forEach(function(d) {
        var dayStr = typeof d === 'string' ? d.slice(0,10) : '';
        if (dayStr) missedSet[dayStr] = true;
    });
    
    var currentCost = CURRENT_STATS.repairCost || 20;
    
    days.forEach(function(item) {
        var cell = document.createElement('div');
        cell.className = 'aspect-square rounded-md flex items-center justify-center text-[10px] font-bold transition-all';
        cell.title = item.date;
        
        var r = map[item.date];
        var isMissed = !!missedSet[item.date];
        
        if (r && r.goal_met) {
            /* ✅ محقق */
            cell.className += ' bg-emerald-500 text-white';
            cell.innerHTML = '<i class="fa-solid fa-check"></i>';
            cell.title = item.date + ' — محقق ✓';
                } else if (isMissed || (r && r.current_value > 0)) {
            /* 🔴 أو 🟡 (فائت أو فيه نشاط) — كلاهما قابل للترميم */
            var isRed = isMissed;
            cell.className += isRed 
                ? ' bg-red-500 text-white cursor-pointer hover:scale-110 hover:shadow-lg hover:shadow-red-500/50 ring-1 ring-red-700' 
                : ' bg-amber-500 text-white cursor-pointer hover:scale-110 hover:shadow-lg hover:shadow-amber-500/50';
            cell.innerHTML = '<i class="fa-solid fa-wrench"></i>';
            var dd = item.day.toLocaleDateString('ar-TN', { day: 'numeric', month: 'short' });
            cell.title = dd + ' — انقر للترميم (' + currentCost + ' نقطة)';
            cell.onclick = (function(dateStr) {
                return function() { repairSpecificDay(dateStr); };
            })(item.date);
        } else {
            /* ⚪ لا نشاط */
            var todayStrLocal = new Date();
            todayStrLocal.setHours(0,0,0,0);
            var todayStrYMD = todayStrLocal.getFullYear() + '-' + String(todayStrLocal.getMonth() + 1).padStart(2, '0') + '-' + String(todayStrLocal.getDate()).padStart(2, '0');
            
            if (item.date < todayStrYMD) {
                /* يوم ماضي رمادي -> نجعله قابلاً للترميم (بأيقونة 🔧) */
                cell.className += ' bg-slate-300 dark:bg-slate-600 text-slate-600 dark:text-slate-300 cursor-pointer hover:scale-110 hover:shadow-lg ring-1 ring-slate-400';
                cell.innerHTML = '<i class="fa-solid fa-wrench"></i>';
                var dd2 = item.day.toLocaleDateString('ar-TN', { day: 'numeric', month: 'short' });
                cell.title = dd2 + ' — انقر للترميم (' + currentCost + ' نقطة)';
                cell.onclick = (function(dateStr) {
                    return function() { repairSpecificDay(dateStr); };
                })(item.date);
            } else {
                /* اليوم الحالي */
                cell.className += ' bg-slate-200 dark:bg-slate-700 text-slate-400';
                cell.textContent = item.day.getDate();
            }
        }
        grid.appendChild(cell);
    });
                }
    /* ═══════════════════════════════════════════════════════
   ترميم يوم واحد محدد بالنقر عليه
   ═══════════════════════════════════════════════════════ */
function repairSpecificDay(dateStr) {
    var cost = CURRENT_STATS.repairCost || 20;
    var points = CURRENT_STATS.points || 0;
    
    /* هل لديه نقاط كافية؟ */
    if (points < cost) {
        showToast('❌ نقاطك غير كافية (' + points + '/' + cost + ' نقطة)');
        return;
    }
    
    /* تنسيق التاريخ للعرض */
    var d = new Date(dateStr);
    var displayDate = d.toLocaleDateString('ar-TN', { 
        weekday: 'long', day: 'numeric', month: 'long' 
    });
    
    var msg = '🔧 ترميم يوم\n\n' +
              displayDate + '\n\n' +
              '💰 التكلفة: ' + cost + ' نقطة\n' +
              '⭐ نقاطك: ' + points + ' نقطة\n' +
              '📊 بعد الترميم: ' + (points - cost) + ' نقطة\n\n' +
              'ملاحظة: السعر يرتفع بـ 10 نقاط بعد كل ترميم.';
    
    if (!confirm(msg)) return;
    
    fetch('/api/stats/repair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ days: [dateStr] })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        if (!data.ok) {
            var errMsg = data.message || 'خطأ';
            if (data.error === 'not_enough_points') {
                errMsg = 'نقاطك غير كافية (' + data.have + '/' + data.needed + ' نقطة)';
            }
            alert('❌ ' + errMsg);
            return;
        }
        
        var successMsg = '✅ تم الترميم بنجاح!\n\n' +
                        '💰 دفعت: ' + data.costPaid + ' نقطة\n' +
                        '⭐ رصيدك: ' + data.newPoints + ' نقطة\n' +
                        '🔥 الستريك: ' + data.newStreak + ' يوم\n' +
                        '💵 السعر القادم: ' + data.newRepairCost + ' نقطة';
        alert(successMsg);
        
        /* إعادة تحميل الإحصائيات */
        loadStats();
    })
    .catch(function(err) {
        console.error('Repair specific day error:', err);
        alert('❌ خطأ في الاتصال');
    });
    }
/* تعيين الهدف اليومي */
function openGoalModal() {
    var progress = CURRENT_STATS.todayProgress || {};
    document.getElementById('goalTypeInput').value = progress.goal_type || 'papers';
    document.getElementById('goalValueInput').value = progress.goal_value || 5;
    document.getElementById('goalError').classList.add('hidden');
    document.getElementById('goalModal').classList.remove('hidden');
}
function closeGoalModal() {
    document.getElementById('goalModal').classList.add('hidden');
}
function submitGoal(e) {
    e.preventDefault();
    var goalType = document.getElementById('goalTypeInput').value;
    var goalValue = parseInt(document.getElementById('goalValueInput').value, 10) || 5;
    var err = document.getElementById('goalError');
    err.classList.add('hidden');
    
    fetch('/api/stats/goal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ goalType: goalType, goalValue: goalValue })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        if (!data.ok) {
            err.textContent = data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        closeGoalModal();
        loadStats();
    })
    .catch(function() {
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}

/* فتح نافذة الترميم */
function openRepairModal() {
    selectedRepairDays = {};
    document.getElementById('repairCurrentPoints').textContent = CURRENT_STATS.points || 0;
    document.getElementById('repairCurrentCost').textContent = CURRENT_STATS.repairCost || 20;
    renderRepairDaysList();
    updateRepairTotal();
    document.getElementById('repairError').classList.add('hidden');
    document.getElementById('repairModal').classList.remove('hidden');
}
function closeRepairModal() {
    document.getElementById('repairModal').classList.add('hidden');
}
function renderRepairDaysList() {
    var c = document.getElementById('repairDaysList');
    if (!c) return;
    c.innerHTML = '';
    
    var missed = CURRENT_STATS.missedDays || [];
    if (missed.length === 0) {
        c.innerHTML = '<p class="text-xs text-slate-400 text-center py-3">لا توجد أيام فائتة</p>';
        return;
    }
    
    /* احسب السعر لكل يوم */
    var cost = CURRENT_STATS.repairCost || 20;
    var costs = [];
    for (var i = 0; i < missed.length; i++) {
        costs.push(cost);
        cost += 10;
    }
    
    missed.forEach(function(day, idx) {
        var item = document.createElement('div');
        item.className = 'flex items-center justify-between p-2 rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer';
        
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'w-4 h-4 rounded accent-red-500';
        cb.checked = !!selectedRepairDays[day];
        cb.onchange = function() {
            if (cb.checked) selectedRepairDays[day] = true;
            else delete selectedRepairDays[day];
            updateRepairTotal();
        };
        
        var lbl = document.createElement('label');
        lbl.className = 'flex-1 flex items-center gap-2 cursor-pointer me-2';
        lbl.appendChild(cb);
        var span = document.createElement('span');
        span.className = 'text-xs font-bold text-slate-800 dark:text-slate-100';
        span.textContent = day;
        lbl.appendChild(span);
        
        var costSpan = document.createElement('span');
        costSpan.className = 'text-xs font-black text-red-600 dark:text-red-400';
        costSpan.textContent = costs[idx] + ' نقطة';
        
        item.appendChild(lbl);
        item.appendChild(costSpan);
        
        /* النقر على البطاقة كاملة يبدل الحالة */
        item.onclick = function(e) {
            if (e.target.tagName !== 'INPUT') {
                cb.checked = !cb.checked;
                cb.onchange();
            }
        };
        
        c.appendChild(item);
    });
}
function updateRepairTotal() {
    var total = 0;
    var cost = CURRENT_STATS.repairCost || 20;
    var missed = CURRENT_STATS.missedDays || [];
    
    for (var i = 0; i < missed.length; i++) {
        if (selectedRepairDays[missed[i]]) {
            total += cost;
        }
        cost += 10;
    }
    
    document.getElementById('repairTotalCost').textContent = total + ' نقطة';
}

function submitRepair() {
    var days = Object.keys(selectedRepairDays);
    var err = document.getElementById('repairError');
    var btn = document.getElementById('repairSubmitBtn');
    err.classList.add('hidden');
    
    if (days.length === 0) {
        err.textContent = 'اختر يومًا واحدًا على الأقل';
        err.classList.remove('hidden');
        return;
    }
    
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    
    fetch('/api/stats/repair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ days: days })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        btn.disabled = false;
        btn.innerHTML = 'ترميم';
        if (!data.ok) {
            var msg = data.message || 'خطأ';
            if (data.error === 'not_enough_points') {
                msg = 'نقاطك غير كافية. تحتاج ' + data.needed + ' نقطة، لديك ' + data.have;
            }
            err.textContent = msg;
            err.classList.remove('hidden');
            return;
        }
        closeRepairModal();
        alert('تم الترميم بنجاح!\nدفعت: ' + data.costPaid + ' نقطة\nStreak الجديد: ' + data.newStreak + ' أيام');
        loadStats();
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = 'ترميم';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}

/* إعادة ضبط السعر */
function openResetRepairModal() {
    document.getElementById('resetCurrentPoints').textContent = CURRENT_STATS.points || 0;
    document.getElementById('resetRepairModal').classList.remove('hidden');
}
function closeResetRepairModal() {
    document.getElementById('resetRepairModal').classList.add('hidden');
}
function submitResetRepairCost() {
    var btn = document.getElementById('resetRepairBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    
    fetch('/api/stats/reset-repair-cost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        btn.disabled = false;
        btn.innerHTML = 'دفع 100 نقطة';
        if (!data.ok) {
            var msg = data.error === 'not_enough_points' 
                ? 'نقاطك غير كافية (' + data.have + '/' + data.needed + ')'
                : 'خطأ';
            alert(msg);
            return;
        }
        closeResetRepairModal();
        alert('تم إعادة ضبط السعر إلى 20 نقطة');
        loadStats();
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = 'دفع 100 نقطة';
        alert('خطأ في الاتصال');
    });
}

/* تسجيل مهمة منجزة (يُستدعى عند إنجاز أي مهمة) */
function reportTaskCompleted(delta) {
    delta = delta || 1;
    fetch('/api/stats/complete-task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ delta: delta })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        if (data.ok) {
            /* تحديث فوري */
            if (data.totalPoints != null) {
                CURRENT_STATS.points = data.totalPoints;
            }
            if (data.currentStreak != null) {
                CURRENT_STATS.currentStreak = data.currentStreak;
            }
            /* إشعارات */
            if (data.goalMet && data.bonusPoints > 0) {
                showToast('🎯 تحقق الهدف! +20 نقطة إضافية');
            }
            if (data.streakBonus > 0) {
                showToast('🔥 7 أيام متتالية! +50 نقطة');
            }
            
            /* 🏅 إشعارات الشارات الجديدة */
            if (data.newBadges && data.newBadges.length > 0) {
                data.newBadges.forEach(function(id) {
                    badgesState.unlocked[id] = new Date().toISOString();
                });
                showBadgeUnlockToast(data.newBadges);
                updateBadgesCounters();
            }
            
            loadStats();
        }
    })
    .catch(function(err) { console.error(err); });
}
/* مؤشر الحفظ الصغير (Dot) */
var _saveIndicatorTimeout = null;
function showSaveIndicator() {
    var indicator = document.getElementById('saveIndicator');
    if (!indicator) {
        /* أنشئه إذا لم يكن موجودًا */
        indicator = document.createElement('div');
        indicator.id = 'saveIndicator';
        indicator.className = 'fixed bottom-4 left-4 z-[200] flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 text-white text-[10px] font-bold shadow-lg transition-all opacity-0 pointer-events-none';
        indicator.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i><span>جاري الحفظ...</span>';
        document.body.appendChild(indicator);
    }
    
    indicator.classList.remove('opacity-0');
    indicator.classList.add('opacity-100');
    
    if (_saveIndicatorTimeout) clearTimeout(_saveIndicatorTimeout);
    
    _saveIndicatorTimeout = setTimeout(function() {
        indicator.classList.add('opacity-0');
        indicator.classList.remove('opacity-100');
    }, 1500);
}

/* إشعار صغير */
function showToast(msg) {
    var toast = document.createElement('div');
    toast.className = 'fixed top-20 left-1/2 -translate-x-1/2 z-[200] bg-slate-900 dark:bg-slate-700 text-white px-4 py-2.5 rounded-xl shadow-2xl font-bold text-sm';
    toast.style.animation = 'fadeIn 0.3s ease-out';
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(function() {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.3s';
        setTimeout(function() { toast.remove(); }, 300);
    }, 2500);
}

/* ============================================================
   ربط المهام بنظام النقاط
   ============================================================ */

/* عند إتمام ورقة في قائمة المراجعة */
var _originalToggleItem = toggleItem;
toggleItem = function(sid, sk, i) {
    var arr = getItemsContainer(sid, sk);
    if (!arr || !arr[i]) return;
    var wasChecked = arr[i].checked;
    
    _originalToggleItem(sid, sk, i);
    
    /* إذا كان الآن محققاً (لم يكن سابقاً) */
    if (!wasChecked && arr[i].checked) {
        reportTaskCompleted(1);
        /* افحص الشارات بعد 1.5 ثانية */
        setTimeout(refreshBadgesAfterTask, 1500);
    } else if (wasChecked && !arr[i].checked) {
        /* ألغى التحقق - نخصم */
        fetch('/api/stats/complete-task', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ delta: -1 })
        }).then(function(r) { return r.json(); }).then(function(){ loadStats(); });
    }
};

/* عند إتمام تمرين تدارك */
var _originalToggleTutoringItem = toggleTutoringItem;
toggleTutoringItem = function(itemId, newChecked) {
    if (newChecked) {
        reportTaskCompleted(1);
    }
    _originalToggleTutoringItem(itemId, newChecked);
};

/* عند إتمام واجب */
var _originalToggleHw = toggleHw;
toggleHw = function(id) {
    var h = appState.homework.find(function(x){return x.id === id;});
    var wasCompleted = h ? h.completed : false;
    
    _originalToggleHw(id);
    
    if (!wasCompleted && h && h.completed) {
        reportTaskCompleted(1);
    } else if (wasCompleted && h && !h.completed) {
        fetch('/api/stats/complete-task', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ delta: -1 })
        }).then(function(r) { return r.json(); }).then(function(){ loadStats(); });
    }
};

/* عند الدخول للتطبيق - فحص الفوات */
var _originalEnterUserApp2 = enterUserApp;
enterUserApp = function() {
    _originalEnterUserApp2();
    loadStats();
    if (typeof loadRewards === 'function') loadRewards();
    /* إشعار الأيام الفائتة بعد 2 ثانية */
    setTimeout(function() {
        var missed = CURRENT_STATS.missedDays || [];
        if (missed.length > 0) {
            showToast('⚠ لديك ' + missed.length + ' يوم فائت. انقر التقدم لإصلاحه.');
        }
    }, 2000);
};

/* إضافة support to switchTab */
var _originalSwitchTab2 = switchTab;
switchTab = function(tab) {
    _originalSwitchTab2(tab);
    if (tab === 'progress') renderStats();
};

/* ============================================================
   الجزء 39: المكافآت (مستويات + صندوق يومي + متجر + مضاعفات)
   ============================================================ */
var rewardsState = { points: 0, level: null, canOpenBox: true, rewards: { boosts: [], history: [], boxesOpened: 0, purchases: 0 }, shop: [], levels: [] };

function loadRewards() {
    fetch('/api/rewards', { credentials: 'include' })
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(data) {
        if (!data || !data.ok) return;
        rewardsState = data;
        renderRewards();
    })
    .catch(function(err) { console.error('Load rewards error:', err); });
}

function renderRewards() {
    var d = rewardsState;
    if (!d) return;
    var lvl = d.level || { level: 1, progress: 0, nextLevelPoints: 150 };
    setText('rewardLevelBadge', 'المستوى ' + lvl.level);
    setText('rewardLevelText', 'المستوى ' + lvl.level + ' — ' + (d.points || 0) + ' نقطة');
    setText('rewardLevelNext', lvl.nextLevelPoints != null ? ('المستوى التالي عند ' + lvl.nextLevelPoints + ' نقطة') : 'أعلى مستوى!');
    var bar = document.getElementById('rewardLevelBar');
    if (bar) bar.style.width = Math.max(0, Math.min(100, lvl.progress || 0)) + '%';

    var boxBtn = document.getElementById('rewardBoxBtn');
    if (boxBtn) {
        boxBtn.classList.toggle('opacity-60', !d.canOpenBox);
    }
    setText('rewardBoxHint', d.canOpenBox ? 'افتح صندوقك واربح نقاطاً أو مضاعفاً' : 'فتحت صندوق اليوم — عد غداً');

    /* المضاعفات النشطة */
    var boostsBox = document.getElementById('rewardActiveBoosts');
    if (boostsBox) {
        var now = Date.now();
        var active = ((d.rewards && d.rewards.boosts) || []).filter(function(b) { return b.expiresAt > now; });
        if (active.length) {
            boostsBox.classList.remove('hidden');
            boostsBox.innerHTML = active.map(function(b) {
                var mins = Math.max(1, Math.ceil((b.expiresAt - now) / 60000));
                return '<div class="flex items-center justify-between mb-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50">' +
                    '<span class="text-xs font-black text-amber-700 dark:text-amber-300"><i class="fa-solid fa-bolt me-1"></i>' + escapeHtml(b.label || ('مضاعف ×' + b.mult)) + '</span>' +
                    '<span class="text-[11px] font-bold text-amber-600 dark:text-amber-400">باقي ' + mins + ' دقيقة</span></div>';
            }).join('');
        } else {
            boostsBox.classList.add('hidden');
            boostsBox.innerHTML = '';
        }
    }

    /* المتجر */
    var shop = document.getElementById('rewardShopList');
    if (shop) {
        shop.innerHTML = '';
        (d.shop || []).forEach(function(it) {
            var can = (d.points || 0) >= it.cost;
            var card = document.createElement('div');
            card.className = 'rounded-xl border border-slate-200 dark:border-slate-700 p-3 flex flex-col gap-2';
            card.innerHTML =
                '<div class="flex items-center gap-2"><i class="fa-solid ' + escapeHtml(it.icon || 'fa-star') + ' text-brand-500"></i><p class="font-black text-xs text-slate-900 dark:text-white">' + escapeHtml(it.name) + '</p></div>' +
                '<p class="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed flex-1">' + escapeHtml(it.desc || '') + '</p>' +
                '<button type="button" class="px-2 py-1.5 rounded-lg text-[11px] font-bold text-white ' + (can ? 'bg-brand-600 hover:bg-brand-700' : 'bg-slate-400') + '">' +
                '<i class="fa-solid fa-star me-1"></i>' + it.cost + ' نقطة</button>';
            var btn = card.querySelector('button');
            if (btn) btn.onclick = function() { buyReward(it.id); };
            shop.appendChild(card);
        });
    }

    /* السجل */
    var hist = document.getElementById('rewardHistory');
    if (hist) {
        var h = (d.rewards && d.rewards.history) || [];
        if (!h.length) { hist.innerHTML = ''; return; }
        hist.innerHTML = '<p class="text-[10px] font-bold text-slate-400 mb-1">آخر المكافآت</p><ul class="space-y-1">' +
            h.slice().reverse().slice(0,5).map(function(x) {
                return '<li class="text-[11px] text-slate-500 dark:text-slate-400 flex justify-between"><span>' + escapeHtml(x.label || '') + '</span><span class="text-slate-400">' + escapeHtml(x.day || '') + '</span></li>';
            }).join('') + '</ul>';
    }
}

function openRewardBox() {
    if (!rewardsState.canOpenBox) {
        showToast('🎁 فتحت صندوق اليوم — عد غداً');
        return;
    }
    var btn = document.getElementById('rewardBoxBtn');
    if (btn) btn.classList.add('opacity-60');
    fetch('/api/rewards/box', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include' })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        if (!data.ok) {
            showToast('❌ ' + (data.message || 'تعذر فتح الصندوق'));
            loadRewards();
            return;
        }
        showToast('🎁 ' + (data.reward && data.reward.label ? data.reward.label : 'مكافأة!'));
        rewardsState.points = data.points;
        rewardsState.level = data.level;
        rewardsState.canOpenBox = data.canOpenBox;
        rewardsState.rewards = data.rewards;
        renderRewards();
        CURRENT_STATS.points = data.points;
        renderStats();
    })
    .catch(function() { showToast('❌ خطأ في الاتصال'); if (btn) btn.disabled = false; });
}

function buyReward(itemId) {
    var item = (rewardsState.shop || []).filter(function(x) { return x.id === itemId; })[0];
    if (!item) return;
    if ((rewardsState.points || 0) < item.cost) {
        showToast('❌ نقاطك غير كافية (' + (rewardsState.points || 0) + '/' + item.cost + ' نقطة)');
        return;
    }
    if (!confirm('شراء «' + item.name + '» بـ ' + item.cost + ' نقطة؟')) return;
    fetch('/api/rewards/buy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ itemId: itemId }) })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        if (!data.ok) {
            var m = data.message || 'خطأ';
            if (data.error === 'not_enough_points' && data.have != null) m = 'نقاطك غير كافية (' + data.have + '/' + data.needed + ' نقطة)';
            showToast('❌ ' + m);
            return;
        }
        showToast('✓ تم شراء ' + item.name);
        rewardsState.points = data.points;
        rewardsState.level = data.level;
        rewardsState.rewards = data.rewards;
        renderRewards();
        loadStats();
    })
    .catch(function() { showToast('❌ خطأ في الاتصال'); });
}

var _originalSwitchTab3 = switchTab;
switchTab = function(tab) {
    _originalSwitchTab3(tab);
    if (tab === 'progress') { renderRewards(); loadRewards(); }
};

/* تحميل قائمة التدارك */
function loadTutoring() {
    fetch('/api/tutoring', { credentials: 'include' })
    .then(function(r) { return r.ok ? r.json() : { sessions: [] }; })
    .then(function(data) {
        CURRENT_TUTORING = data.sessions || [];
        renderTutoringList();
    })
    .catch(function(err) { console.error(err); });
}

/* ============================================================
   حضور الدروس الخصوصية
   ============================================================ */
function getTutoringAttendance(sessionId, dateStr) {
    var todayStr = toDateString(new Date());
    var key = String(sessionId) + '|' + dateStr;
    var map = appState.tutoringAttendance || {};
    if (map[key]) return map[key];
    /* الحضور الأوتوماتيكي: أي حصة اليوم أو في الماضي = حضر */
    return dateStr <= todayStr ? 'present' : 'upcoming';
}

function setTutoringAttendance(sessionId, dateStr, status) {
    if (!appState.tutoringAttendance) appState.tutoringAttendance = {};
    appState.tutoringAttendance[String(sessionId) + '|' + dateStr] = status;
    saveState();
    renderTutoringList();
    renderTutoringDetail();
}

function toggleTutoringAttendance(sessionId, dateStr) {
    var cur = getTutoringAttendance(sessionId, dateStr);
    setTutoringAttendance(sessionId, dateStr, cur === 'present' ? 'absent' : 'present');
}

/* عرض قائمة التدارك */
function renderTutoringList() {
    var c = document.getElementById('tutoringList');
    if (!c) return;
    
    /* إذا لم تكن محمّلة بعد، حمّلها */
    if (CURRENT_TUTORING.length === 0) {
        loadTutoring();
    }
    
    if (CURRENT_TUTORING.length === 0) {
        c.innerHTML = '<div class="text-center py-8 text-slate-500 dark:text-slate-400"><i class="fa-solid fa-chalkboard-user text-3xl mb-2 opacity-30"></i><p class="text-sm">لا توجد دروس خصوصية بعد</p><p class="text-xs mt-1">انقر "درس جديد" للبدء</p></div>';
        return;
    }
    
    c.innerHTML = '';
    CURRENT_TUTORING.forEach(function(s) {
        var subj = findSubjectById(s.subject_id);
        var nm = subj ? displayName(subj) : '—';
        var dates = computeTutoringDates(s);
        var count = dates.length;
        var presentCount = 0;
        dates.forEach(function(d) {
            if (getTutoringAttendance(s.id, toDateString(d)) === 'present') presentCount++;
        });
        
        var card = document.createElement('div');
        card.className = 'border border-slate-200 dark:border-slate-700 rounded-xl p-3 bg-white dark:bg-slate-800 hover:shadow-md transition-shadow';
        
        var html = '';
        html += '<div class="flex items-start justify-between gap-2 mb-2">';
        html += '<div class="flex-1 min-w-0">';
        html += '<h4 class="font-bold text-sm text-slate-900 dark:text-white truncate">' + escapeHtml(s.name) + '</h4>';
        html += '<div class="flex flex-wrap items-center gap-1.5 mt-1">';
        html += '<span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-brand-100 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300">' + escapeHtml(nm) + '</span>';
        html += '<span class="text-[10px] font-semibold text-slate-500 dark:text-slate-400">' + count + ' حصة</span>';
        html += '<span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">حضر ' + presentCount + '/' + count + '</span>';
        html += '<span class="text-[10px] font-semibold text-slate-500 dark:text-slate-400">' + (s.schedule_type === 'weekly' ? 'أسبوعي' : 'كل ' + s.interval_days + ' أيام') + '</span>';
        html += '</div>';
        html += '<p class="text-[10px] text-slate-400 mt-1">' + s.start_date + ' → ' + s.end_date + '</p>';
        html += '</div>';
        html += '<div class="flex items-center gap-1 flex-shrink-0">';
        html += '<button onclick="openEditTutoring(\'' + s.id + '\')" class="w-7 h-7 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs"><i class="fa-solid fa-pen"></i></button>';
        html += '<button onclick="deleteTutoringSession(\'' + s.id + '\')" class="w-7 h-7 rounded-md text-slate-500 hover:bg-red-100 dark:hover:bg-red-900/40 hover:text-red-600 text-xs"><i class="fa-solid fa-trash-can"></i></button>';
        html += '</div>';
        html += '</div>';
        
        html += '<button onclick="openTutoringDetail(\'' + s.id + '\')" class="w-full mt-2 py-2 rounded-lg bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400 hover:bg-brand-100 dark:hover:bg-brand-900/50 text-xs font-bold transition-colors">';
        html += '<i class="fa-solid fa-list-check me-1"></i> عرض الحصص والتمارين';
        html += '</button>';
        
        card.innerHTML = html;
        c.appendChild(card);
    });
}

/* فتح نافذة إضافة تدارك */
function openAddTutoringModal() {
    editingTutoringId = null;
    document.getElementById('tutoringModalTitle').textContent = 'درس خصوصي جديد';
    document.getElementById('tutoringNameInput').value = '';
    document.getElementById('tutoringScheduleType').value = 'weekly';
    document.getElementById('tutoringWeekDay').value = 'saturday';
    document.getElementById('tutoringIntervalDays').value = 7;
    document.getElementById('tutoringStartDate').value = toDateString(new Date());
    var endDate = new Date();
    endDate.setMonth(endDate.getMonth() + 3);
    document.getElementById('tutoringEndDate').value = toDateString(endDate);
    document.getElementById('tutoringTimeStart').value = '';
    document.getElementById('tutoringTimeEnd').value = '';
    document.getElementById('tutoringRoom').value = '';
    document.getElementById('tutoringAddToTimetable').checked = true;
    document.getElementById('tutoringError').classList.add('hidden');
    
    /* ملء قائمة المواد */
    var sel = document.getElementById('tutoringSubjectSelect');
    sel.innerHTML = '';
    appState.subjects.forEach(function(s) {
        var o = document.createElement('option');
        o.value = s.id;
        o.textContent = displayName(s);
        sel.appendChild(o);
    });
    
    toggleTutoringSchedule();
    document.getElementById('tutoringModal').classList.remove('hidden');
}

/* فتح نافذة تعديل تدارك */
function openEditTutoring(id) {
    var s = CURRENT_TUTORING.find(function(x){ return String(x.id) === String(id); });
    if (!s) return;
    editingTutoringId = id;
    document.getElementById('tutoringModalTitle').textContent = 'تعديل الدرس';
    document.getElementById('tutoringNameInput').value = s.name || '';
    document.getElementById('tutoringScheduleType').value = s.schedule_type || 'weekly';
    document.getElementById('tutoringWeekDay').value = s.week_day || 'saturday';
    document.getElementById('tutoringIntervalDays').value = s.interval_days || 7;
    document.getElementById('tutoringStartDate').value = s.start_date || '';
    document.getElementById('tutoringEndDate').value = s.end_date || '';
    document.getElementById('tutoringTimeStart').value = s.time_start || '';
    document.getElementById('tutoringTimeEnd').value = s.time_end || '';
    document.getElementById('tutoringRoom').value = s.room || '';
    document.getElementById('tutoringAddToTimetable').checked = !!s.add_to_timetable;
    document.getElementById('tutoringError').classList.add('hidden');
    
    var sel = document.getElementById('tutoringSubjectSelect');
    sel.innerHTML = '';
    appState.subjects.forEach(function(sub) {
        var o = document.createElement('option');
        o.value = sub.id;
        o.textContent = displayName(sub);
        sel.appendChild(o);
    });
    sel.value = s.subject_id;
    
    toggleTutoringSchedule();
    document.getElementById('tutoringModal').classList.remove('hidden');
}

function closeTutoringModal() {
    document.getElementById('tutoringModal').classList.add('hidden');
    editingTutoringId = null;
    if (typeof checkTutorialCompletionAfterAdd === 'function') {
        checkTutorialCompletionAfterAdd();
    }
}

function toggleTutoringSchedule() {
    var type = document.getElementById('tutoringScheduleType').value;
    document.getElementById('weeklyOptions').classList.toggle('hidden', type !== 'weekly');
    document.getElementById('intervalOptions').classList.toggle('hidden', type !== 'interval');
}

function saveTutoring(e) {
    e.preventDefault();
    var name = document.getElementById('tutoringNameInput').value.trim();
    var subjectId = document.getElementById('tutoringSubjectSelect').value;
    var scheduleType = document.getElementById('tutoringScheduleType').value;
    var weekDay = document.getElementById('tutoringWeekDay').value;
    var intervalDays = parseInt(document.getElementById('tutoringIntervalDays').value, 10) || 7;
    var startDate = document.getElementById('tutoringStartDate').value;
    var endDate = document.getElementById('tutoringEndDate').value;
    var timeStart = document.getElementById('tutoringTimeStart').value;
    var timeEnd = document.getElementById('tutoringTimeEnd').value;
    var room = document.getElementById('tutoringRoom').value.trim();
    var addToTimetable = document.getElementById('tutoringAddToTimetable').checked;
    var err = document.getElementById('tutoringError');
    var btn = document.getElementById('tutoringSubmitBtn');
    
    err.classList.add('hidden');
    if (!name || !subjectId || !startDate || !endDate) {
        err.textContent = 'املأ كل الحقول المطلوبة';
        err.classList.remove('hidden');
        return;
    }
    if (startDate > endDate) {
        err.textContent = 'تاريخ النهاية يجب أن يكون بعد البداية';
        err.classList.remove('hidden');
        return;
    }
    
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    
    var body = {
        subjectId: subjectId,
        name: name,
        scheduleType: scheduleType,
        weekDay: weekDay,
        intervalDays: intervalDays,
        startDate: startDate,
        endDate: endDate,
        timeStart: timeStart,
        timeEnd: timeEnd,
        room: room,
        addToTimetable: addToTimetable
    };
    
    var url = editingTutoringId ? '/api/tutoring/' + editingTutoringId : '/api/tutoring';
    var method = editingTutoringId ? 'PUT' : 'POST';
    
    fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body)
    })
    .then(function(r) { return r.json().then(function(j){ return { ok: r.ok, data: j }; }); })
    .then(function(res) {
        btn.disabled = false;
        btn.innerHTML = 'حفظ';
        if (!res.ok) {
            err.textContent = res.data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        closeTutoringModal();
        loadTutoring();
        
        /* إذا كان يجب إضافتها للجدول */
        if (addToTimetable) {
            addTutoringToTimetable(subjectId, name, timeStart, timeEnd, room, weekDay, scheduleType, intervalDays);
        }
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = 'حفظ';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}

/* إضافة التدارك إلى الجدول الأسبوعي */
function addTutoringToTimetable(subjectId, name, timeStart, timeEnd, room, weekDay, scheduleType, intervalDays) {
    if (!timeStart || !timeEnd) return;
    if (scheduleType !== 'weekly') return; /* فقط الأسبوعي يُضاف للجدول */
    if (!weekDay) return;
    
    if (!appState.timetable[weekDay]) appState.timetable[weekDay] = [];
    
    /* تحقق أن الحصة غير موجودة */
    var exists = appState.timetable[weekDay].some(function(s) {
        return s.subjectId === subjectId && s.start === timeStart && s.end === timeEnd;
    });
    if (exists) return;
    
    appState.timetable[weekDay].push({
        subjectId: subjectId,
        room: room || '',
        start: timeStart,
        end: timeEnd,
        week: 'AB'
    });
    appState.timetable[weekDay].sort(function(a,b){ return a.start.localeCompare(b.start); });
    saveState();
}

function deleteTutoringSession(id) {
    if (!confirm('حذف الدرس وكل حصصه وتمارينه؟')) return;
    fetch('/api/tutoring/' + id, {
        method: 'DELETE',
        credentials: 'include'
    })
    .then(function(r) { return r.json(); })
    .then(function() { loadTutoring(); })
    .catch(function(err) { console.error(err); });
}

/* فتح نافذة التفاصيل */
function openTutoringDetail(id) {
    var s = CURRENT_TUTORING.find(function(x){ return String(x.id) === String(id); });
    if (!s) return;
    currentTutoringForDetail = s;
    
    var subj = findSubjectById(s.subject_id);
    var nm = subj ? displayName(subj) : '—';
    document.getElementById('tutoringDetailTitle').textContent = s.name;
    document.getElementById('tutoringDetailSubtitle').textContent = nm + ' · ' + (s.schedule_type === 'weekly' ? 'أسبوعي' : 'كل ' + s.interval_days + ' أيام');
    
    document.getElementById('tutoringDetailModal').classList.remove('hidden');
    renderTutoringDetail();
}

function closeTutoringDetailModal() {
    document.getElementById('tutoringDetailModal').classList.add('hidden');
    currentTutoringForDetail = null;
}

function renderTutoringDetail() {
    var s = currentTutoringForDetail;
    if (!s) return;
    var c = document.getElementById('tutoringDetailContent');
    c.innerHTML = '<p class="text-center text-slate-500 py-4"><i class="fa-solid fa-spinner loading"></i></p>';
    
    fetch('/api/tutoring/' + s.id + '/items', { credentials: 'include' })
    .then(function(r) { return r.ok ? r.json() : { items: [] }; })
    .then(function(data) {
        var items = data.items || [];
        var dates = computeTutoringDates(s);
        
        if (dates.length === 0) {
            c.innerHTML = '<p class="text-center text-slate-500 py-4">لا توجد حصص</p>';
            return;
        }
        
        var html = '';
        dates.forEach(function(d) {
            var dateStr = toDateString(d);
            var dayItems = items.filter(function(it) {
                var itDate = typeof it.session_date === 'string' ? it.session_date.slice(0,10) : '';
                return itDate === dateStr;
            });
            
            html += '<div class="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">';
            html += '<div class="bg-slate-50 dark:bg-slate-700/40 px-3 py-2 flex items-center justify-between">';
            html += '<div class="flex items-center gap-2">';
            html += '<i class="fa-solid fa-calendar-day text-brand-500 text-xs"></i>';
            html += '<span class="font-bold text-xs text-slate-900 dark:text-white">' + formatDateAr(d) + '</span>';
            var att = getTutoringAttendance(s.id, dateStr);
            var attLabel = att === 'present' ? 'حضر' : (att === 'absent' ? 'غائب' : 'قادم');
            var attClass = att === 'present'
                ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                : (att === 'absent' ? 'bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300' : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400');
            html += '</div>';
            html += '<div class="flex items-center gap-1.5">';
            html += '<button onclick="toggleTutoringAttendance(\'' + s.id + '\', \'' + dateStr + '\')" title="تعديل الحضور" class="text-[10px] font-bold px-2 py-0.5 rounded-md ' + attClass + '">' + attLabel + '</button>';
            html += '<span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-brand-100 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300">' + dayItems.length + ' تمرين</span>';
            html += '</div>';
            html += '</div>';
            html += '<div class="p-2 space-y-1">';
            
            if (dayItems.length === 0) {
                html += '<p class="text-xs text-slate-400 text-center py-2">لا توجد تمارين</p>';
            } else {
                dayItems.forEach(function(it) {
                    html += '<div class="flex items-center gap-2 py-1.5 px-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/50 group">';
                    html += '<button onclick="toggleTutoringItem(' + it.id + ', ' + (it.checked ? 'false' : 'true') + ')" class="w-6 h-6 rounded-lg flex items-center justify-center text-xs flex-shrink-0 ' +
                        (it.checked ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 text-slate-400') + '">' +
                        (it.checked ? '<i class="fa-solid fa-check"></i>' : '') + '</button>';
                    html += '<span class="flex-1 text-xs font-semibold ' + (it.checked ? 'line-through opacity-60' : '') + ' text-slate-800 dark:text-slate-100">' + escapeHtml(it.label) + '</span>';
                    if (it.note) {
                        html += '<span class="text-[10px] text-slate-400">' + escapeHtml(it.note) + '</span>';
                    }
                    html += '<button onclick="deleteTutoringItem(' + it.id + ')" class="w-6 h-6 rounded-md text-slate-400 hover:text-red-500 text-xs opacity-0 group-hover:opacity-100 transition-opacity"><i class="fa-solid fa-trash-can"></i></button>';
                    html += '</div>';
                });
            }
            
            html += '<button onclick="quickAddTutoringItem(\'' + dateStr + '\')" class="w-full py-1.5 mt-1 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 hover:border-brand-500 hover:text-brand-600 text-[11px] font-semibold transition-colors">';
            html += '<i class="fa-solid fa-plus me-1"></i> إضافة تمرين في هذا التاريخ';
            html += '</button>';
            
            html += '</div></div>';
        });
        
        c.innerHTML = html;
    })
    .catch(function(err) {
        console.error(err);
        c.innerHTML = '<p class="text-center text-red-500 py-4">خطأ في التحميل</p>';
    });
}

/* إضافة تمرين سريعًا */
function quickAddTutoringItem(dateStr) {
    var s = currentTutoringForDetail;
    if (!s) return;
    var label = prompt('اسم التمرين:', 'Exercice 1');
    if (!label || !label.trim()) return;
    
    fetch('/api/tutoring/' + s.id + '/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
            sessionDate: dateStr,
            label: label.trim(),
            checked: false
        })
    })
    .then(function(r) { return r.json(); })
    .then(function(res) {
        if (res.ok) renderTutoringDetail();
    })
    .catch(function(err) { console.error(err); });
}

function toggleTutoringItem(itemId, newChecked) {
    fetch('/api/tutoring/items/' + itemId, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ checked: newChecked })
    })
    .then(function() { renderTutoringDetail(); })
    .catch(function(err) { console.error(err); });
}

function deleteTutoringItem(itemId) {
    if (!confirm('حذف التمرين؟')) return;
    fetch('/api/tutoring/items/' + itemId, {
        method: 'DELETE',
        credentials: 'include'
    })
    .then(function() { renderTutoringDetail(); })
    .catch(function(err) { console.error(err); });
}

/* ============================================================
   تحميل التدارك عند الدخول
   ============================================================ */
var _originalEnterUserApp = enterUserApp;
enterUserApp = function() {
    _originalEnterUserApp();
    loadTutoring();
    loadTerms();
};
/* ============================================================
   الجزء 33: نظام تسجيل النتائج
   ============================================================ */

var CURRENT_RESULTS = [];
var CURRENT_COEFFICIENTS = {};
var CURRENT_TERMS = [];
var CURRENT_RESULTS_TERM = 'all';
var editingResultId = null;

/* تحميل النتائج من السيرفر */
function loadResults() {
    fetch('/api/results', { credentials: 'include' })
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(data) {
        if (!data || !data.ok) return;
        CURRENT_RESULTS = data.results || [];
        
        /* تحويل المعاملات إلى قاموس */
        CURRENT_COEFFICIENTS = {};
        (data.coefficients || []).forEach(function(c) {
            CURRENT_COEFFICIENTS[c.subject_id] = parseFloat(c.coefficient);
        });
        
        renderResults();
        if (currentTab === 'extract' && typeof renderExtractPreview === 'function') renderExtractPreview();
    })
    .catch(function(err) { console.error('Load results error:', err); });
}

/* حساب المعدل الموزون */
function calculateWeightedAverage(results) {
    if (!results || results.length === 0) return null;
    
    var totalScore = 0;
    var totalWeight = 0;
    
    results.forEach(function(r) {
        var normalized = (parseFloat(r.score) / parseFloat(r.max_score)) * 20;
        var coef = parseFloat(r.coefficient) || 1;
        totalScore += normalized * coef;
        totalWeight += coef;
    });
    
    if (totalWeight === 0) return null;
    return totalScore / totalWeight;
}

/* حساب المعدل لكل مادة */
function calculateSubjectAverages(results) {
    var bySubject = {};
    
    results.forEach(function(r) {
        if (!bySubject[r.subject_id]) {
            bySubject[r.subject_id] = {
                name: r.subject_name,
                results: []
            };
        }
        bySubject[r.subject_id].results.push(r);
    });
    
    /* حساب المعدل لكل مادة */
    Object.keys(bySubject).forEach(function(sid) {
        var subj = bySubject[sid];
        var total = 0;
        var count = 0;
        subj.results.forEach(function(r) {
            total += (parseFloat(r.score) / parseFloat(r.max_score)) * 20;
            count++;
        });
        subj.average = count > 0 ? total / count : 0;
    });
    
    return bySubject;
}

/* جلب الثلاثي المطابق لتاريخ */
function getTermForDate(dateStr) {
    if (!dateStr) return null;
    var d = String(dateStr).slice(0, 10);
    for (var i = 0; i < CURRENT_TERMS.length; i++) {
        var t = CURRENT_TERMS[i];
        var s = t.start_date ? String(t.start_date).slice(0, 10) : null;
        var e = t.end_date ? String(t.end_date).slice(0, 10) : null;
        if (s && e && d >= s && d <= e) return parseInt(t.term_number, 10);
    }
    return null;
}

/* نتائج مفلترة حسب الثلاثي المختار */
function getFilteredResults() {
    if (CURRENT_RESULTS_TERM === 'all') return CURRENT_RESULTS;
    var tn = parseInt(CURRENT_RESULTS_TERM, 10);
    return CURRENT_RESULTS.filter(function(r) {
        return getTermForDate(r.exam_date) === tn;
    });
}

/* حساب المعدل السنوي (T1×1 + T2×2 + T3×2) مع تجاهل الثلاثيات الفارغة */
function calculateAnnualAverage() {
    var weights = { 1: 1, 2: 2, 3: 2 };
    var total = 0;
    var wsum = 0;
    var parts = [];
    [1, 2, 3].forEach(function(tn) {
        var tr = CURRENT_RESULTS.filter(function(r) { return getTermForDate(r.exam_date) === tn; });
        var avg = calculateWeightedAverage(tr);
        if (avg === null) return;
        var w = weights[tn];
        total += avg * w;
        wsum += w;
        parts.push('T' + tn + ': ' + avg.toFixed(2));
    });
    if (wsum === 0) return { annual: null, parts: parts };
    return { annual: total / wsum, parts: parts };
}

/* تحميل Threeيات */
function loadTerms() {
    fetch('/api/terms', { credentials: 'include' })
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(data) {
        if (!data || !data.ok) return;
        CURRENT_TERMS = data.terms || [];
        renderResults();
    })
    .catch(function(err) { console.error('Load terms error:', err); });
}

/* تعيين فلتر الثلاثي */
function setResultsTermFilter(v) {
    CURRENT_RESULTS_TERM = v;
    updateResultsTermFilterButtons();
    renderResults();
}

function updateResultsTermFilterButtons() {
    ['all','1','2','3'].forEach(function(v) {
        var btn = document.getElementById('resFilterBtn_' + v);
        if (!btn) return;
        var active = String(CURRENT_RESULTS_TERM) === String(v);
        btn.className = active
            ? 'px-3 py-1.5 rounded-lg text-xs font-bold bg-brand-600 text-white'
            : 'px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200';
    });
}

/* عرض النتائج */
function renderResults() {
    var filtered = getFilteredResults();
    
    /* المعدل العام */
    var avg = calculateWeightedAverage(filtered);
    var avgEl = document.getElementById('resAverage');
    if (avgEl) {
        if (avg === null) {
            avgEl.textContent = '—';
        } else {
            avgEl.textContent = avg.toFixed(2);
            /* لون حسب النتيجة */
            if (avg >= 14) avgEl.className = 'text-2xl font-black text-emerald-600 dark:text-emerald-400';
            else if (avg >= 10) avgEl.className = 'text-2xl font-black text-amber-600 dark:text-amber-400';
            else avgEl.className = 'text-2xl font-black text-red-600 dark:text-red-400';
        }
    }
    
    /* عدد الامتحانات */
    var countEl = document.getElementById('resCount');
    if (countEl) countEl.textContent = filtered.length;
    
    /* المعدل السنوي */
    var ann = calculateAnnualAverage();
    var annEl = document.getElementById('resAnnual');
    if (annEl) {
        if (ann.annual === null) {
            annEl.textContent = '—';
        } else {
            annEl.textContent = ann.annual.toFixed(2);
            if (ann.annual >= 14) annEl.className = 'text-2xl font-black text-emerald-600 dark:text-emerald-400';
            else if (ann.annual >= 10) annEl.className = 'text-2xl font-black text-amber-600 dark:text-amber-400';
            else annEl.className = 'text-2xl font-black text-red-600 dark:text-red-400';
        }
    }
    var partsEl = document.getElementById('resAnnualParts');
    if (partsEl) partsEl.textContent = ann.parts.length ? ann.parts.join('  •  ') : 'حدد تواريخ الثلاثيات من لوحة المدير';
    
    /* الأفضل والأضعف */
    var subjectAvgs = calculateSubjectAverages(filtered);
    var subjectsArr = Object.keys(subjectAvgs).map(function(sid) {
        return {
            id: sid,
            name: subjectAvgs[sid].name,
            average: subjectAvgs[sid].average
        };
    });
    
    if (subjectsArr.length > 0) {
        subjectsArr.sort(function(a, b) { return b.average - a.average; });
        var best = subjectsArr[0];
        var worst = subjectsArr[subjectsArr.length - 1];
        
        var bestEl = document.getElementById('resBest');
        var bestSubEl = document.getElementById('resBestSubject');
        if (bestEl) bestEl.textContent = best.average.toFixed(2);
        if (bestSubEl) bestSubEl.textContent = best.name;
        
        var worstEl = document.getElementById('resWorst');
        var worstSubEl = document.getElementById('resWorstSubject');
        if (worstEl) worstEl.textContent = worst.average.toFixed(2);
        if (worstSubEl) worstSubEl.textContent = worst.name;
    } else {
        document.getElementById('resBest').textContent = '—';
        document.getElementById('resBestSubject').textContent = '—';
        document.getElementById('resWorst').textContent = '—';
        document.getElementById('resWorstSubject').textContent = '—';
    }
    
    /* معدلات المواد */
    renderSubjectAverages(subjectAvgs);
    
    /* قائمة النتائج */
    renderResultsList();
    
    updateResultsTermFilterButtons();
}

/* عرض معدلات المواد */
function renderSubjectAverages(subjectAvgs) {
    var c = document.getElementById('subjectAverages');
    if (!c) return;
    c.innerHTML = '';
    
    var subjects = Object.keys(subjectAvgs);
    if (subjects.length === 0) {
        c.innerHTML = '<p class="text-xs text-slate-400 text-center py-3">لا توجد نتائج بعد</p>';
        return;
    }
    
    /* ترتيب حسب المعدل */
    subjects.sort(function(a, b) {
        return subjectAvgs[b].average - subjectAvgs[a].average;
    });
    
    subjects.forEach(function(sid) {
        var subj = subjectAvgs[sid];
        var pct = Math.min(100, (subj.average / 20) * 100);
        
        var colorClass = 'bg-brand-500';
        if (subj.average >= 14) colorClass = 'bg-emerald-500';
        else if (subj.average >= 10) colorClass = 'bg-amber-500';
        else colorClass = 'bg-red-500';
        
        var row = document.createElement('div');
        row.innerHTML = '<div class="flex items-center justify-between text-xs font-bold mb-1.5">' +
            '<span class="text-slate-700 dark:text-slate-300">' + escapeHtml(subj.name) + '</span>' +
            '<span class="text-slate-900 dark:text-white">' + subj.average.toFixed(2) + '/20</span>' +
            '</div>' +
            '<div class="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2 overflow-hidden">' +
            '<div class="' + colorClass + ' h-2 rounded-full transition-all duration-500" style="width: ' + pct + '%"></div>' +
            '</div>';
        c.appendChild(row);
    });
}

/* عرض قائمة النتائج */
function renderResultsList() {
    var c = document.getElementById('resultsList');
    if (!c) return;
    c.innerHTML = '';
    
    var filtered = getFilteredResults();
    if (filtered.length === 0) {
        c.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">لا توجد نتائج مسجلة بعد. انقر "إضافة نتيجة" للبدء.</p>';
        return;
    }
    
    filtered.forEach(function(r) {
        var normalized = (parseFloat(r.score) / parseFloat(r.max_score)) * 20;
        var scoreColor = normalized >= 14 ? 'text-emerald-600 dark:text-emerald-400' 
                       : normalized >= 10 ? 'text-amber-600 dark:text-amber-400' 
                       : 'text-red-600 dark:text-red-400';
        
        var typeLabel = {
            'control1': 'المراقبة 1',
            'control2': 'المراقبة 2',
            'synthesis': 'التأليفي',
            'other': 'أخرى'
        }[r.exam_type] || r.exam_type;
        
        var card = document.createElement('div');
        card.className = 'border border-slate-200 dark:border-slate-700 rounded-xl p-3 bg-white dark:bg-slate-800 hover:shadow-md transition-shadow flex items-center gap-3';
        card.innerHTML = 
            '<div class="flex-1 min-w-0">' +
                '<div class="flex items-center gap-2 flex-wrap mb-1">' +
                    '<span class="text-xs font-bold text-slate-900 dark:text-white">' + escapeHtml(r.subject_name) + '</span>' +
                    '<span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-brand-100 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300">' + typeLabel + '</span>' +
                    '<span class="text-[10px] text-slate-400">' + r.exam_date + '</span>' +
                    (parseFloat(r.coefficient) > 1 ? '<span class="text-[10px] text-slate-400">× ' + r.coefficient + '</span>' : '') +
                '</div>' +
                (r.note ? '<p class="text-[11px] text-slate-500 dark:text-slate-400">' + escapeHtml(r.note) + '</p>' : '') +
            '</div>' +
            '<div class="text-start flex-shrink-0">' +
                '<p class="text-lg font-black ' + scoreColor + '">' + parseFloat(r.score).toFixed(2) + '</p>' +
                '<p class="text-[10px] text-slate-400">من ' + parseFloat(r.max_score).toFixed(0) + '</p>' +
            '</div>' +
            '<button onclick="deleteResult(\'' + r.id + '\')" title="حذف" class="w-8 h-8 rounded-lg text-slate-400 hover:bg-red-100 dark:hover:bg-red-900/40 hover:text-red-600 flex items-center justify-center flex-shrink-0 transition-colors">' +
                '<i class="fa-solid fa-trash-can text-xs"></i>' +
            '</button>';
        c.appendChild(card);
    });
}

/* فتح نافذة إضافة نتيجة */
function openAddResultModal() {
    editingResultId = null;
    document.getElementById('resultModalTitle').textContent = 'إضافة نتيجة';
    document.getElementById('resultSubjectSelect').value = appState.subjects.length > 0 ? appState.subjects[0].id : '';
    document.getElementById('resultTypeSelect').value = 'control1';
    document.getElementById('resultDateInput').value = toDateString(new Date());
    document.getElementById('resultScoreInput').value = '';
    document.getElementById('resultMaxInput').value = '20';
    document.getElementById('resultCoefInput').value = '1';
    document.getElementById('resultNoteInput').value = '';
    document.getElementById('resultError').classList.add('hidden');
    
    populateResultSubjects();
    document.getElementById('resultModal').classList.remove('hidden');
}

/* فتح نافذة تعديل */
function openEditResult(id) {
    var r = CURRENT_RESULTS.find(function(x){ return String(x.id) === String(id); });
    if (!r) return;
    editingResultId = id;
    document.getElementById('resultModalTitle').textContent = 'تعديل النتيجة';
    populateResultSubjects();
    document.getElementById('resultSubjectSelect').value = r.subject_id;
    document.getElementById('resultTypeSelect').value = r.exam_type;
    document.getElementById('resultDateInput').value = r.exam_date;
    document.getElementById('resultScoreInput').value = r.score;
    document.getElementById('resultMaxInput').value = r.max_score;
    document.getElementById('resultCoefInput').value = r.coefficient;
    document.getElementById('resultNoteInput').value = r.note || '';
    document.getElementById('resultError').classList.add('hidden');
    document.getElementById('resultModal').classList.remove('hidden');
}

/* ملء قائمة المواد */
function populateResultSubjects() {
    var sel = document.getElementById('resultSubjectSelect');
    sel.innerHTML = '';
    appState.subjects.forEach(function(s) {
        var o = document.createElement('option');
        o.value = s.id;
        o.textContent = displayName(s);
        sel.appendChild(o);
    });
}

function closeResultModal() {
    document.getElementById('resultModal').classList.add('hidden');
    editingResultId = null;
    if (typeof checkTutorialCompletionAfterAdd === 'function') {
        checkTutorialCompletionAfterAdd();
    }
}
/* حفظ النتيجة */
function submitResult(e) {
    e.preventDefault();
    var subjectId = document.getElementById('resultSubjectSelect').value;
    var subjectName = '';
    for (var i = 0; i < appState.subjects.length; i++) {
        if (appState.subjects[i].id === subjectId) {
            subjectName = displayName(appState.subjects[i]);
            break;
        }
    }
    
    var body = {
        subjectId: subjectId,
        subjectName: subjectName,
        examType: document.getElementById('resultTypeSelect').value,
        examDate: document.getElementById('resultDateInput').value,
        score: parseFloat(document.getElementById('resultScoreInput').value),
        maxScore: parseFloat(document.getElementById('resultMaxInput').value),
        coefficient: parseFloat(document.getElementById('resultCoefInput').value) || 1,
        note: document.getElementById('resultNoteInput').value.trim()
    };
    
    var err = document.getElementById('resultError');
    var btn = document.getElementById('resultSubmitBtn');
    err.classList.add('hidden');
    
    if (!subjectId || !body.examDate || isNaN(body.score)) {
        err.textContent = 'املأ كل الحقول المطلوبة';
        err.classList.remove('hidden');
        return;
    }
    
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    
    var url = editingResultId ? '/api/results/' + editingResultId : '/api/results';
    var method = editingResultId ? 'PUT' : 'POST';
    
    fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body)
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        btn.disabled = false;
        btn.innerHTML = 'حفظ';
        if (!data.ok) {
            err.textContent = data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        closeResultModal();
        loadResults();
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = 'حفظ';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}

function deleteResult(id) {
    if (!confirm('حذف هذه النتيجة؟')) return;
    fetch('/api/results/' + id, {
        method: 'DELETE',
        credentials: 'include'
    })
    .then(function(r) { return r.json(); })
    .then(function() { loadResults(); })
    .catch(function(err) { console.error(err); });
}

/* فتح نافذة المعاملات */
function openCoefficientsModal() {
    var c = document.getElementById('coefficientsList');
    c.innerHTML = '';
    
    appState.subjects.forEach(function(s) {
        var currentCoef = CURRENT_COEFFICIENTS[s.id] || 1;
        var row = document.createElement('div');
        row.className = 'flex items-center gap-3 p-2 rounded-lg bg-slate-50 dark:bg-slate-700/40';
        row.innerHTML = '<span class="flex-1 text-xs font-bold text-slate-800 dark:text-slate-100">' + escapeHtml(displayName(s)) + '</span>' +
            '<input type="number" data-subject-id="' + s.id + '" value="' + currentCoef + '" step="0.5" min="0.5" max="10" class="w-20 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-xs text-center font-bold">';
        c.appendChild(row);
    });
    
    document.getElementById('coefficientsModal').classList.remove('hidden');
}

function closeCoefficientsModal() {
    document.getElementById('coefficientsModal').classList.add('hidden');
}

function saveCoefficients() {
    var inputs = document.querySelectorAll('#coefficientsList input[data-subject-id]');
    var promises = [];
    
    inputs.forEach(function(inp) {
        var subjectId = inp.getAttribute('data-subject-id');
        var coef = parseFloat(inp.value) || 1;
        
        promises.push(fetch('/api/results/coefficient', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ subjectId: subjectId, coefficient: coef })
        }));
    });
    
    Promise.all(promises).then(function() {
        closeCoefficientsModal();
        loadResults();
    }).catch(function(err) {
        console.error(err);
        alert('خطأ في الحفظ');
    });
}

/* عند الدخول للتطبيق - تحميل النتائج */
var _originalEnterUserApp3 = enterUserApp;
enterUserApp = function() {
    _originalEnterUserApp3();
    loadResults();
};

/* إضافة support to switchTab */
var _originalSwitchTab4 = switchTab;
switchTab = function(tab) {
    _originalSwitchTab4(tab);
    if (tab === 'results') renderResults();
};
/* ============================================================
   الجزء 34: لوحة ولي الأمر
   ============================================================ */

var CURRENT_PARENT = null;
var CURRENT_CHILDREN = [];
var CURRENT_SELECTED_CHILD = null;

/* فتح نافذة الدخول */
function openParentAuth() {
    document.getElementById('parentAuthModal').classList.remove('hidden');
    showParentTab('login');
}
function closeParentAuth() {
    document.getElementById('parentAuthModal').classList.add('hidden');
}
function showParentTab(tab) {
    var loginBtn = document.getElementById('parentTabLoginBtn');
    var registerBtn = document.getElementById('parentTabRegisterBtn');
    var loginForm = document.getElementById('parentLoginForm');
    var registerForm = document.getElementById('parentRegisterForm');
    
    if (tab === 'login') {
        loginBtn.classList.add('bg-white', 'dark:bg-slate-800', 'text-slate-900', 'dark:text-white', 'shadow-sm');
        loginBtn.classList.remove('text-slate-600', 'dark:text-slate-300');
        registerBtn.classList.remove('bg-white', 'dark:bg-slate-800', 'text-slate-900', 'dark:text-white', 'shadow-sm');
        registerBtn.classList.add('text-slate-600', 'dark:text-slate-300');
        loginForm.classList.remove('hidden');
        registerForm.classList.add('hidden');
    } else {
        registerBtn.classList.add('bg-white', 'dark:bg-slate-800', 'text-slate-900', 'dark:text-white', 'shadow-sm');
        registerBtn.classList.remove('text-slate-600', 'dark:text-slate-300');
        loginBtn.classList.remove('bg-white', 'dark:bg-slate-800', 'text-slate-900', 'dark:text-white', 'shadow-sm');
        loginBtn.classList.add('text-slate-600', 'dark:text-slate-300');
        registerForm.classList.remove('hidden');
        loginForm.classList.add('hidden');
    }
}

/* تسجيل الدخول */
function submitParentLogin(e) {
    e.preventDefault();
    var email = document.getElementById('parentLoginEmail').value.trim();
    var password = document.getElementById('parentLoginPassword').value;
    var err = document.getElementById('parentLoginError');
    var btn = document.getElementById('parentLoginBtn');
    err.classList.add('hidden');
    
    if (!email || !password) {
        err.textContent = 'املأ الحقول';
        err.classList.remove('hidden');
        return;
    }
    
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    
    fetch('/api/parent/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: email, password: password })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-right-to-bracket me-1"></i> دخول';
        if (!data.ok) {
            err.textContent = data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        CURRENT_PARENT = data.parent;
        closeParentAuth();
        enterParentDashboard();
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-right-to-bracket me-1"></i> دخول';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}

/* التسجيل */
function submitParentRegister(e) {
    e.preventDefault();
    var name = document.getElementById('parentRegisterName').value.trim();
    var email = document.getElementById('parentRegisterEmail').value.trim();
    var phone = document.getElementById('parentRegisterPhone').value.trim();
    var password = document.getElementById('parentRegisterPassword').value;
    var err = document.getElementById('parentRegisterError');
    var btn = document.getElementById('parentRegisterBtn');
    err.classList.add('hidden');
    
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    
    fetch('/api/parent/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ name: name, email: email, phone: phone, password: password })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-user-plus me-1"></i> إنشاء الحساب';
        if (!data.ok) {
            err.textContent = data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        CURRENT_PARENT = data.parent;
        closeParentAuth();
        enterParentDashboard();
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-user-plus me-1"></i> إنشاء الحساب';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}

/* دخول لوحة ولي الأمر */
function enterParentDashboard() {
    document.getElementById('accountScreen').classList.add('hidden');
    document.getElementById('usersScreen').classList.add('hidden');
    document.getElementById('app').classList.add('hidden');
    document.getElementById('parentDashboard').classList.remove('hidden');
    document.getElementById('parentNameDisplay').textContent = CURRENT_PARENT.name + ' · ' + CURRENT_PARENT.email;
    loadParentChildren();
}

/* خروج ولي الأمر */
function logoutParent() {
    if (!confirm('تسجيل الخروج؟')) return;
    fetch('/api/parent/logout', { method: 'POST', credentials: 'include' })
    .then(function() {
        CURRENT_PARENT = null;
        location.reload();
    })
    .catch(function() { location.reload(); });
}

/* جلب الأبناء */
function loadParentChildren() {
    fetch('/api/parent/children', { credentials: 'include' })
    .then(function(r) { return r.ok ? r.json() : { children: [] }; })
    .then(function(data) {
        CURRENT_CHILDREN = data.children || [];
        renderParentChildren();
    })
    .catch(function(err) { console.error('Load children error:', err); });
}

/* عرض الأبناء */
function renderParentChildren() {
    var c = document.getElementById('parentChildrenList');
    if (!c) return;
    c.innerHTML = '';
    
    if (CURRENT_CHILDREN.length === 0) {
        c.innerHTML = '<div class="col-span-full text-center py-8 text-slate-500 dark:text-slate-400"><i class="fa-solid fa-user-plus text-3xl mb-2 opacity-30"></i><p class="text-sm">لم تربط أي ابن بعد</p><p class="text-xs mt-1">انقر "ربط ابن" واستخدم الكود الذي حصلت عليه</p></div>';
        return;
    }
    
    CURRENT_CHILDREN.forEach(function(child) {
        var card = document.createElement('div');
        card.className = 'bg-white dark:bg-slate-800 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700 p-4 hover:shadow-lg transition-shadow';
        
        var statusBadge = child.confirmed 
            ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">مؤكد</span>'
            : '<span class="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">في الانتظار</span>';
        
        var html = '';
        html += '<div class="flex items-start gap-3 mb-3">';
        html += '<img class="w-12 h-12 rounded-xl object-cover border-2 border-emerald-500/30" src="' + escapeHtml(child.avatar || DEFAULT_AVATAR) + '" alt="">';
        html += '<div class="flex-1 min-w-0">';
        html += '<div class="flex items-center gap-2 flex-wrap">';
        html += '<h4 class="font-bold text-sm text-slate-900 dark:text-white">' + escapeHtml(child.name) + '</h4>';
        html += statusBadge;
        html += '</div>';
        html += '<p class="text-[11px] text-slate-500 dark:text-slate-400">' + escapeHtml(child.grade || '—') + '</p>';
        html += '</div>';
        html += '</div>';
        
        if (child.confirmed) {
            html += '<button onclick="openChildDetail(' + child.id + ')" class="w-full py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-xs font-bold transition-colors">';
            html += '<i class="fa-solid fa-chart-line me-1"></i> عرض التفاصيل';
            html += '</button>';
        } else {
            html += '<p class="text-[11px] text-slate-500 dark:text-slate-400 text-center py-2">في انتظار موافقة ' + escapeHtml(child.name) + '</p>';
        }
        
        html += '<button onclick="unlinkChild(' + child.id + ', \'' + escapeHtml(child.name) + '\')" class="w-full mt-2 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-bold transition-colors">';
        html += '<i class="fa-solid fa-link-slash me-1"></i> إلغاء الربط';
        html += '</button>';
        
        card.innerHTML = html;
        c.appendChild(card);
    });
}

/* إلغاء ربط */
function unlinkChild(userId, name) {
    if (!confirm('إلغاء ربط ' + name + '؟')) return;
    fetch('/api/parent/children/' + userId, {
        method: 'DELETE',
        credentials: 'include'
    })
    .then(function() { loadParentChildren(); })
    .catch(function(err) { console.error(err); });
}

/* فتح تفاصيل ابن */
function openChildDetail(userId) {
    CURRENT_SELECTED_CHILD = userId;
    
    fetch('/api/parent/children/' + userId + '/data', { credentials: 'include' })
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(data) {
        if (!data || !data.ok) {
            alert('تعذر جلب البيانات');
            return;
        }
        
        var detail = document.getElementById('parentChildDetail');
        detail.classList.remove('hidden');
        
        /* الإحصائيات */
        var statsGrid = document.getElementById('childStatsGrid');
        statsGrid.innerHTML = '';
        
        var stats = [
            { label: 'التقدم', value: data.progress.percent + '%', icon: 'fa-chart-line', color: 'brand' },
            { label: 'النقاط', value: data.stats.points, icon: 'fa-star', color: 'amber' },
            { label: 'Streak', value: data.stats.currentStreak, icon: 'fa-fire', color: 'orange' },
            { label: 'أطول Streak', value: data.stats.longestStreak, icon: 'fa-medal', color: 'yellow' }
        ];
        
        stats.forEach(function(s) {
            var box = document.createElement('div');
            box.className = 'bg-white dark:bg-slate-800 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700 p-3';
            box.innerHTML = '<div class="flex items-center gap-2 mb-1">' +
                '<i class="fa-solid ' + s.icon + ' text-' + s.color + '-500 text-xs"></i>' +
                '<p class="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">' + s.label + '</p>' +
                '</div>' +
                '<p class="text-2xl font-black text-slate-900 dark:text-white">' + s.value + '</p>';
            statsGrid.appendChild(box);
        });
        
        /* الواجبات */
        var hwDiv = document.getElementById('childPendingHw');
        hwDiv.innerHTML = '';
        if (data.homework.pendingList.length === 0) {
            hwDiv.innerHTML = '<p class="text-xs text-slate-400 text-center py-3">لا واجبات معلقة ✓</p>';
        } else {
            data.homework.pendingList.forEach(function(hw) {
                var item = document.createElement('div');
                item.className = 'flex items-center gap-2 py-2 px-3 rounded-lg bg-slate-50 dark:bg-slate-700/40';
                item.innerHTML = '<i class="fa-solid fa-circle text-[6px] text-amber-500"></i>' +
                    '<span class="flex-1 text-xs font-bold text-slate-800 dark:text-slate-100">' + escapeHtml(hw.title) + '</span>' +
                    (hw.due ? '<span class="text-[10px] text-slate-400">' + hw.due + '</span>' : '');
                hwDiv.appendChild(item);
            });
        }
        
        /* النتائج */
        var resultsDiv = document.getElementById('childResultsList');
        resultsDiv.innerHTML = '';
        if (data.results.length === 0) {
            resultsDiv.innerHTML = '<p class="text-xs text-slate-400 text-center py-3">لا نتائج مسجلة</p>';
        } else {
            data.results.slice(0, 10).forEach(function(r) {
                var norm = (parseFloat(r.score) / parseFloat(r.max_score)) * 20;
                var color = norm >= 14 ? 'text-emerald-600 dark:text-emerald-400' 
                          : norm >= 10 ? 'text-amber-600 dark:text-amber-400' 
                          : 'text-red-600 dark:text-red-400';
                var item = document.createElement('div');
                item.className = 'flex items-center justify-between py-2 px-3 rounded-lg bg-slate-50 dark:bg-slate-700/40';
                item.innerHTML = '<div class="flex-1"><span class="text-xs font-bold text-slate-800 dark:text-slate-100">' + escapeHtml(r.subject_name) + '</span>' +
                    '<span class="text-[10px] text-slate-400 ms-2"> · ' + r.exam_date + '</span></div>' +
                    '<span class="text-sm font-black ' + color + '">' + parseFloat(r.score).toFixed(2) + '/' + parseFloat(r.max_score).toFixed(0) + '</span>';
                resultsDiv.appendChild(item);
            });
        }
        
        /* التمرير للتفاصيل */
        detail.scrollIntoView({ behavior: 'smooth' });
    })
    .catch(function(err) {
        console.error(err);
        alert('خطأ في الاتصال');
    });
}

function closeChildDetail() {
    document.getElementById('parentChildDetail').classList.add('hidden');
    CURRENT_SELECTED_CHILD = null;
}


/* فتح نافذة ربط ابن */
function openAddChildModal() {
    document.getElementById('linkCodeInput').value = '';
    document.getElementById('linkCodeError').classList.add('hidden');
    document.getElementById('addChildModal').classList.remove('hidden');
    setTimeout(function() { document.getElementById('linkCodeInput').focus(); }, 100);
}
function closeAddChildModal() {
    document.getElementById('addChildModal').classList.add('hidden');
}
function submitLinkChild(e) {
    e.preventDefault();
    var code = document.getElementById('linkCodeInput').value.trim();
    var err = document.getElementById('linkCodeError');
    var btn = document.getElementById('linkSubmitBtn');
    err.classList.add('hidden');
    
    if (!/^\d{6}$/.test(code)) {
        err.textContent = 'الكود يجب أن يكون 6 أرقام';
        err.classList.remove('hidden');
        return;
    }
    
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    
    fetch('/api/parent/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ code: code })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        btn.disabled = false;
        btn.innerHTML = 'ربط';
        if (!data.ok) {
            err.textContent = data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        closeAddChildModal();
        alert(data.message || 'تم إرسال الطلب!');
        loadParentChildren();
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = 'ربط';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}

/* ============================================================
   من جهة الابن - إدارة أولياء الأمور
   ============================================================ */

function openMyParentsModal() {
    document.getElementById('myParentsModal').classList.remove('hidden');
    document.getElementById('linkCodeDisplay').classList.add('hidden');
    loadMyParents();
}
function closeMyParentsModal() {
    document.getElementById('myParentsModal').classList.add('hidden');
}

function loadMyParents() {
    /* طلبات معلقة */
    fetch('/api/me/parent-requests', { credentials: 'include' })
    .then(function(r) { return r.ok ? r.json() : { requests: [] }; })
    .then(function(data) {
        var sec = document.getElementById('pendingRequestsSection');
        var list = document.getElementById('pendingRequestsList');
        list.innerHTML = '';
        if (data.requests.length === 0) {
            sec.classList.add('hidden');
        } else {
            sec.classList.remove('hidden');
            data.requests.forEach(function(req) {
                var item = document.createElement('div');
                item.className = 'flex items-center gap-2 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50';
                item.innerHTML = '<div class="flex-1"><p class="text-xs font-bold text-slate-800 dark:text-slate-100">' + escapeHtml(req.name) + '</p>' +
                    '<p class="text-[10px] text-slate-500">' + escapeHtml(req.email) + '</p></div>' +
                    '<button onclick="acceptParentRequest(' + req.parent_id + ')" class="px-2 py-1 rounded-md bg-emerald-600 text-white text-[10px] font-bold">قبول</button>' +
                    '<button onclick="rejectParentRequest(' + req.parent_id + ')" class="px-2 py-1 rounded-md bg-red-600 text-white text-[10px] font-bold">رفض</button>';
                list.appendChild(item);
            });
        }
    })
    .catch(function(err) { console.error(err); });
    
    /* أولياء الأمر المؤكدون */
    fetch('/api/me/parents', { credentials: 'include' })
    .then(function(r) { return r.ok ? r.json() : { parents: [] }; })
    .then(function(data) {
        var list = document.getElementById('myParentsList');
        list.innerHTML = '';
        var confirmed = data.parents.filter(function(p) { return p.confirmed; });
        if (confirmed.length === 0) {
            list.innerHTML = '<p class="text-xs text-slate-400 text-center py-3">لا أولياء أمور مرتبطون بعد</p>';
        } else {
            confirmed.forEach(function(p) {
                var item = document.createElement('div');
                item.className = 'flex items-center gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-700/40';
                item.innerHTML = '<i class="fa-solid fa-user-shield text-emerald-500"></i>' +
                    '<div class="flex-1"><p class="text-xs font-bold text-slate-800 dark:text-slate-100">' + escapeHtml(p.name) + '</p>' +
                    '<p class="text-[10px] text-slate-500">' + escapeHtml(p.email) + '</p></div>';
                list.appendChild(item);
            });
        }
    })
    .catch(function(err) { console.error(err); });
}

function generateLinkCode() {
    var btn = document.getElementById('genCodeBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    
    fetch('/api/me/generate-link-code', {
        method: 'POST',
        credentials: 'include'
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-key me-1"></i> توليد كود 6 أرقام';
        if (data.ok && data.code) {
            document.getElementById('linkCodeValue').textContent = data.code;
            document.getElementById('linkCodeDisplay').classList.remove('hidden');
        }
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-key me-1"></i> توليد كود 6 أرقام';
    });
}

function acceptParentRequest(parentId) {
    fetch('/api/me/parent-requests/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ parentId: parentId })
    })
    .then(function() { loadMyParents(); })
    .catch(function(err) { console.error(err); });
}

function rejectParentRequest(parentId) {
    fetch('/api/me/parent-requests/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ parentId: parentId })
    })
    .then(function() { loadMyParents(); })
    .catch(function(err) { console.error(err); });
}

/* إضافة زر أولياء الأمور في نافذة الإعدادات */
var _originalOpenSettingsModal = openSettingsModal;
openSettingsModal = function() {
    _originalOpenSettingsModal();
    /* إذا لم يكن الزر موجوداً، أضفه */
    if (!document.getElementById('btnManageParents')) {
        var form = document.querySelector('#settingsModal form');
        if (form) {
            var div = document.createElement('div');
            div.className = 'pt-3 border-t border-slate-200 dark:border-slate-700';
            div.innerHTML = '<button type="button" id="btnManageParents" onclick="openMyParentsModal()" class="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors">' +
                '<i class="fa-solid fa-user-shield"></i>' +
                '<span>إدارة أولياء الأمور</span>' +
                '</button>';
            /* أضف قبل آخر div (أزرار الحفظ) */
            var lastDiv = form.querySelector('.pt-4, .pt-3');
            if (lastDiv) {
                form.insertBefore(div, lastDiv);
            } else {
                form.appendChild(div);
            }
        }
    }
};

/* تحميل أولياء الأمور عند فتح الإعدادات */
var _originalOpenSettingsModal2 = openSettingsModal;
openSettingsModal = function() {
    _originalOpenSettingsModal2();
};

/* استرجاع جلسة ولي الأمر عند التحميل (فقط إذا كانت هناك جلسة محفوظة) */
window.addEventListener('DOMContentLoaded', function() {
    /* لا نطلب /api/parent/me إذا لم يكن هناك كوكي */
    try {
        if (document.cookie.indexOf('parent_token') === -1) {
            return;
        }
    } catch(e) {
        return;
    }
    
    fetch('/api/parent/me', { credentials: 'include' })
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(data) {
        if (data && data.parent) {
            CURRENT_PARENT = data.parent;
        }
    })
    .catch(function() {});
});
/* ============================================================
   الجزء 35: نظام جلسات التركيز (Pomodoro)
   ============================================================ */

var FOCUS = {
    currentSession: null,
    timerInterval: null,
    secondsRemaining: 0,
    totalSeconds: 0,
    endTime: null,
    completedGuard: false,
    isPaused: false,
    isMinimized: false,
    sessionType: 'focus',   /* focus أو break */
    selectedDuration: 25,
    audioContext: null
};

var FOCUS_DURATIONS = {
    focus: [15, 25, 30, 45, 60],
    break: [5, 10, 15, 20]
};

/* فتح نافذة التركيز */
function openFocusModal() {
    /* تحقق من وجود جلسة نشطة */
    fetch('/api/focus/active', { credentials: 'include' })
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(data) {
        if (data && data.session) {
            /* استئناف الجلسة النشطة */
            resumeActiveSession(data.session);
        } else {
            /* جلسة جديدة */
            showFocusSetup();
        }
    })
    .catch(function() { showFocusSetup(); });
    
    document.getElementById('focusModal').classList.remove('hidden');
    document.getElementById('focusFloat').classList.add('hidden');
}

/* استئناف جلسة موجودة */
function resumeActiveSession(session) {
    FOCUS.currentSession = session;
    FOCUS.sessionType = session.session_type;
    
    var startTime = new Date(session.started_at).getTime();
    var now = Date.now();
    var elapsedSeconds = Math.floor((now - startTime) / 1000);
    var totalSeconds = session.planned_minutes * 60;
    
    FOCUS.totalSeconds = totalSeconds;
    FOCUS.secondsRemaining = Math.max(0, totalSeconds - elapsedSeconds);
    FOCUS.isPaused = false;
    
    showFocusRunning();
    startFocusTimer();
}

/* عرض شاشة الإعداد */
function showFocusSetup() {
    document.getElementById('focusSetupStage').classList.remove('hidden');
    document.getElementById('focusRunningStage').classList.add('hidden');
    
    /* ملء المواد */
    var sel = document.getElementById('focusSubjectSelect');
    sel.innerHTML = '<option value="">— بدون مادة —</option>';
    appState.subjects.forEach(function(s) {
        var o = document.createElement('option');
        o.value = s.id;
        o.textContent = displayName(s);
        sel.appendChild(o);
    });
    
    /* أزرار المدد */
    renderDurationButtons();
    selectSessionType('focus');
}

/* عرض المدد حسب النوع */
function renderDurationButtons() {
    var durations = FOCUS_DURATIONS[FOCUS.sessionType];
    var c = document.getElementById('durationButtons');
    c.innerHTML = '';
    
    durations.forEach(function(min) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = min;
        btn.className = 'py-2.5 rounded-lg text-sm font-bold transition-colors ' +
            (min === FOCUS.selectedDuration 
                ? 'bg-brand-600 text-white shadow-md' 
                : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600');
        btn.onclick = function() {
            FOCUS.selectedDuration = min;
            document.getElementById('focusCustomDuration').value = '';
            renderDurationButtons();
        };
        c.appendChild(btn);
    });
}

/* اختيار النوع */
function selectSessionType(type) {
    FOCUS.sessionType = type;
    FOCUS.selectedDuration = type === 'focus' ? 25 : 5;
    
    var fBtn = document.getElementById('typeFocusBtn');
    var bBtn = document.getElementById('typeBreakBtn');
    
    if (type === 'focus') {
        fBtn.className = 'py-3 rounded-lg text-sm font-bold bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm transition-colors';
        bBtn.className = 'py-3 rounded-lg text-sm font-bold text-slate-600 dark:text-slate-300 transition-colors';
    } else {
        bBtn.className = 'py-3 rounded-lg text-sm font-bold bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm transition-colors';
        fBtn.className = 'py-3 rounded-lg text-sm font-bold text-slate-600 dark:text-slate-300 transition-colors';
    }
    
    renderDurationButtons();
}

/* بدء الجلسة */
function startFocusSession() {
    var custom = parseInt(document.getElementById('focusCustomDuration').value, 10);
    var duration = custom > 0 ? custom : FOCUS.selectedDuration;
    
    if (duration < 1 || duration > 180) {
        alert('المدة يجب أن تكون بين 1 و 180 دقيقة');
        return;
    }
    
    var subjectId = document.getElementById('focusSubjectSelect').value;
    var subjectName = '';
    if (subjectId) {
        for (var i = 0; i < appState.subjects.length; i++) {
            if (appState.subjects[i].id === subjectId) {
                subjectName = displayName(appState.subjects[i]);
                break;
            }
        }
    }
    
    var goal = document.getElementById('focusGoalInput').value.trim();
    
    fetch('/api/focus/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
            subjectId: subjectId,
            subjectName: subjectName,
            goal: goal,
            sessionType: FOCUS.sessionType,
            plannedMinutes: duration
        })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        if (!data.ok) {
            alert(data.message || 'خطأ');
            return;
        }
        
        FOCUS.currentSession = data.session;
        FOCUS.totalSeconds = duration * 60;
        FOCUS.secondsRemaining = duration * 60;
        FOCUS.isPaused = false;
        
        showFocusRunning();
        startFocusTimer();
    })
    .catch(function() { alert('خطأ في الاتصال'); });
}

/* عرض شاشة التشغيل */
function showFocusRunning() {
    document.getElementById('focusSetupStage').classList.add('hidden');
    document.getElementById('focusRunningStage').classList.remove('hidden');
    
    var label = FOCUS.sessionType === 'focus' ? 'جاري التركيز' : 'استراحة';
    document.getElementById('focusTimerLabel').textContent = label;
    document.getElementById('focusFloatLabel').textContent = label;
    
    /* معلومات إضافية */
    var info = document.getElementById('focusSessionInfo');
    if (FOCUS.currentSession) {
        var parts = [];
        if (FOCUS.currentSession.subject_name) parts.push('📚 ' + FOCUS.currentSession.subject_name);
        if (FOCUS.currentSession.goal) parts.push('🎯 ' + FOCUS.currentSession.goal);
        info.textContent = parts.join(' · ');
    }
    
    updateFocusDisplay();
}

/* بدء المؤقت */
function startFocusTimer() {
    if (FOCUS.timerInterval) clearInterval(FOCUS.timerInterval);
    FOCUS.completedGuard = false;
    
    /* وقت دقيق: نحسب المتبقي من الطابع الزمني لا من العد التنازلي */
    if (!FOCUS.isPaused && !FOCUS.endTime) {
        FOCUS.endTime = Date.now() + FOCUS.secondsRemaining * 1000;
    }
    
    FOCUS.timerInterval = setInterval(function() {
        if (FOCUS.isPaused) return;
        
        var remaining = Math.max(0, Math.round((FOCUS.endTime - Date.now()) / 1000));
        
        if (remaining > 0) {
            if (remaining !== FOCUS.secondsRemaining) {
                FOCUS.secondsRemaining = remaining;
                updateFocusDisplay();
            }
        } else {
            /* انتهى الوقت */
            FOCUS.secondsRemaining = 0;
            updateFocusDisplay();
            clearInterval(FOCUS.timerInterval);
            FOCUS.timerInterval = null;
            FOCUS.endTime = null;
            onFocusComplete();
        }
    }, 250);
}

/* تحديث العرض */
function updateFocusDisplay() {
    var m = Math.floor(FOCUS.secondsRemaining / 60);
    var s = FOCUS.secondsRemaining % 60;
    var timeStr = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    
    /* في النافذة الكبيرة */
    var display = document.getElementById('focusTimerDisplay');
    if (display) display.textContent = timeStr;
    
    /* في الشريط العائم */
    var floatTimer = document.getElementById('focusFloatTimer');
    if (floatTimer) floatTimer.textContent = timeStr;
    
    /* الدائرة */
    var ring = document.getElementById('focusProgressRing');
    if (ring && FOCUS.totalSeconds > 0) {
        var circumference = 2 * Math.PI * 112; /* 703.7 */
        var progress = FOCUS.secondsRemaining / FOCUS.totalSeconds;
        var offset = circumference * (1 - progress);
        ring.style.strokeDashoffset = offset;
    }
    
    /* تحديث العنوان */
    document.title = timeStr + ' - جلسة تركيز';
}

/* إيقاف مؤقت */
function pauseFocusSession() {
    FOCUS.isPaused = !FOCUS.isPaused;
    if (FOCUS.isPaused) {
        FOCUS.endTime = null;
    } else {
        FOCUS.endTime = Date.now() + FOCUS.secondsRemaining * 1000;
    }
    var btn = document.getElementById('focusPauseBtn');
    if (FOCUS.isPaused) {
        btn.innerHTML = '<i class="fa-solid fa-play me-1"></i> استئناف';
        document.getElementById('focusTimerLabel').textContent = 'متوقف مؤقتاً';
        document.getElementById('focusFloatLabel').textContent = 'متوقف';
    } else {
        btn.innerHTML = '<i class="fa-solid fa-pause me-1"></i> إيقاف مؤقت';
        var label = FOCUS.sessionType === 'focus' ? 'جاري التركيز' : 'استراحة';
        document.getElementById('focusTimerLabel').textContent = label;
        document.getElementById('focusFloatLabel').textContent = label;
    }
}

/* انتهى الوقت */
function onFocusComplete() {
    /* منع تكرار النافذة المنبثقة */
    if (FOCUS.completedGuard) return;
    FOCUS.completedGuard = true;
    
    /* احسب الوقت الفعلي */
    var actualMinutes = Math.round(FOCUS.totalSeconds / 60);
    
    /* إشعار صوتي */
    playBeep();
    
    /* أرسل للخادم */
    if (FOCUS.currentSession) {
        fetch('/api/focus/end', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
                sessionId: FOCUS.currentSession.id,
                actualMinutes: actualMinutes,
                completed: true
            })
        })
        .then(function(r) { return r.json(); })
        .then(function(data) {
            if (data.ok && data.pointsEarned > 0) {
                showToast('🎉 أكملت الجلسة! +' + data.pointsEarned + ' نقطة');
                loadStats();
            } else {
                showToast('🎉 أكملت الجلسة!');
            }
        });
    }
    
    /* أعد ضبط */
    FOCUS.currentSession = null;
    FOCUS.timerInterval = null;
    FOCUS.endTime = null;
    FOCUS.secondsRemaining = 0;
    document.title = 'Study Portal - بوابة المساعد الدراسي';
    
    /* أغلق النافذة بعد الانتهاء (بدون نافذة منبثقة) */
    closeFocusModal();
    showToast('🎉 أكملت جلسة التركيز!');
}

/* إشعار صوتي باستخدام Web Audio API */
function playBeep() {
    try {
        if (!FOCUS.audioContext) {
            FOCUS.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }
        
        var ctx = FOCUS.audioContext;
        var notes = [523.25, 659.25, 783.99]; /* C, E, G */
        
        notes.forEach(function(freq, i) {
            var osc = ctx.createOscillator();
            var gain = ctx.createGain();
            
            osc.type = 'sine';
            osc.frequency.value = freq;
            
            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
            
            osc.connect(gain);
            gain.connect(ctx.destination);
            
            osc.start(ctx.currentTime + i * 0.15);
            osc.stop(ctx.currentTime + i * 0.15 + 0.4);
        });
    } catch (e) {
        console.error('Audio error:', e);
    }
}

/* إنهاء الجلسة يدوياً */
function stopFocusSession() {
    if (!FOCUS.currentSession) {
        closeFocusModal();
        return;
    }
    
    if (!confirm('إنهاء الجلسة الآن؟ سيُحتسب الوقت المستغرق.')) return;
    
    /* احسب الوقت الفعلي */
    var startTime = new Date(FOCUS.currentSession.started_at).getTime();
    var elapsedSeconds = Math.floor((Date.now() - startTime) / 1000);
    var actualMinutes = Math.floor(elapsedSeconds / 60);
    
    /* إذا أقل من دقيقة، احسب 0 */
    if (actualMinutes < 1) actualMinutes = 0;
    
    fetch('/api/focus/end', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
            sessionId: FOCUS.currentSession.id,
            actualMinutes: actualMinutes,
            completed: false
        })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        if (data.ok && data.pointsEarned > 0) {
            showToast('✓ أنهيت الجلسة · +' + data.pointsEarned + ' نقطة');
            loadStats();
        }
        
        FOCUS.currentSession = null;
        FOCUS.timerInterval = null;
        FOCUS.endTime = null;
        document.title = 'Study Portal - بوابة المساعد الدراسي';
        closeFocusModal();
        document.getElementById('focusFloat').classList.add('hidden');
    })
    .catch(function() {
        alert('خطأ في الاتصال');
    });
}

/* تصغير النافذة */
function minimizeFocusModal() {
    document.getElementById('focusModal').classList.add('hidden');
    document.getElementById('focusFloat').classList.remove('hidden');
    FOCUS.isMinimized = true;
}

/* تكبير النافذة */
function maximizeFocusModal() {
    document.getElementById('focusFloat').classList.add('hidden');
    document.getElementById('focusModal').classList.remove('hidden');
    FOCUS.isMinimized = false;
}

/* إغلاق النافذة */
function closeFocusModal() {
    document.getElementById('focusModal').classList.add('hidden');
    document.getElementById('focusFloat').classList.add('hidden');
}

/* ============================================================
   سحب الشريط العائم (Drag & Drop)
   ============================================================ */
(function initFocusFloatDrag() {
    var isDragging = false;
    var offsetX = 0;
    var offsetY = 0;
    
    document.addEventListener('DOMContentLoaded', function() {
        var float = document.getElementById('focusFloat');
        if (!float) return;
        
        /* استرجاع الموضع المحفوظ */
        try {
            var saved = localStorage.getItem('focus_float_position');
            if (saved) {
                var pos = JSON.parse(saved);
                float.style.top = pos.top;
                float.style.left = pos.left;
                float.style.right = 'auto';
            }
        } catch(e) {}
        
        /* بدء السحب */
        float.addEventListener('mousedown', function(e) {
            if (e.target.tagName === 'BUTTON' || e.target.tagName === 'I') return;
            isDragging = true;
            var rect = float.getBoundingClientRect();
            offsetX = e.clientX - rect.left;
            offsetY = e.clientY - rect.top;
            e.preventDefault();
        });
        
        /* للمس */
        float.addEventListener('touchstart', function(e) {
            if (e.target.tagName === 'BUTTON' || e.target.tagName === 'I') return;
            isDragging = true;
            var rect = float.getBoundingClientRect();
            offsetX = e.touches[0].clientX - rect.left;
            offsetY = e.touches[0].clientY - rect.top;
        }, { passive: true });
        
        /* حركة الفأرة */
        document.addEventListener('mousemove', function(e) {
            if (!isDragging) return;
            moveFloat(float, e.clientX, e.clientY, offsetX, offsetY);
        });
        
        /* حركة اللمس */
        document.addEventListener('touchmove', function(e) {
            if (!isDragging) return;
            moveFloat(float, e.touches[0].clientX, e.touches[0].clientY, offsetX, offsetY);
        }, { passive: true });
        
        /* إنهاء السحب */
        document.addEventListener('mouseup', function() {
            if (isDragging) saveFloatPosition(float);
            isDragging = false;
        });
        document.addEventListener('touchend', function() {
            if (isDragging) saveFloatPosition(float);
            isDragging = false;
        });
    });
    
    function moveFloat(el, clientX, clientY, offX, offY) {
        var newLeft = clientX - offX;
        var newTop = clientY - offY;
        
        /* حدود الشاشة */
        var maxLeft = window.innerWidth - el.offsetWidth;
        var maxTop = window.innerHeight - el.offsetHeight;
        
        newLeft = Math.max(0, Math.min(newLeft, maxLeft));
        newTop = Math.max(0, Math.min(newTop, maxTop));
        
        el.style.left = newLeft + 'px';
        el.style.top = newTop + 'px';
        el.style.right = 'auto';
    }
    
    function saveFloatPosition(el) {
        try {
            var rect = el.getBoundingClientRect();
            localStorage.setItem('focus_float_position', JSON.stringify({
                top: rect.top + 'px',
                left: rect.left + 'px'
            }));
        } catch(e) {}
    }
})();

/* ============================================================
   استرجاع الجلسة عند إعادة تحميل الصفحة
   ============================================================ */
window.addEventListener('DOMContentLoaded', function() {
    /* إذا كان الحساب مسجلاً، تحقق من جلسة نشطة */
    setTimeout(function() {
        if (!CURRENT_USER) return;
        
        fetch('/api/focus/active', { credentials: 'include' })
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(data) {
            if (data && data.session) {
                /* استئناف الجلسة في الشريط العائم */
                FOCUS.currentSession = data.session;
                FOCUS.sessionType = data.session.session_type;
                
                var startTime = new Date(data.session.started_at).getTime();
                var now = Date.now();
                var elapsedSeconds = Math.floor((now - startTime) / 1000);
                var totalSeconds = data.session.planned_minutes * 60;
                
                if (elapsedSeconds >= totalSeconds) {
                    /* الجلسة انتهت أثناء الغياب */
                    stopFocusSession();
                } else {
                    FOCUS.totalSeconds = totalSeconds;
                    FOCUS.secondsRemaining = totalSeconds - elapsedSeconds;
                    showFocusRunning();
                    startFocusTimer();
                    minimizeFocusModal();
                }
            }
        })
        .catch(function() {});
    }, 2000);
});

/* تعديل زر التركيز في الهيدر */
var _originalFocusBtnClick = null;

document.addEventListener('DOMContentLoaded', function() {
    /* ابحث عن زر التركيز الحالي */
    var focusBtn = document.querySelector('button[onclick*="togglePomodoro"], #timerToggleBtn');
    
    /* العداد الأصلي سيبقى، لكن سنغير زر الرقم والنقر */
    setTimeout(function() {
        var pomoWidget = document.getElementById('pomodoroWidget');
        if (pomoWidget) {
            /* اجعل الشريط كله قابلاً للنقر */
            pomoWidget.style.cursor = 'pointer';
            pomoWidget.onclick = function(e) {
                /* تجاهل النقر على الأزرار الداخلية */
                if (e.target.tagName === 'BUTTON') return;
                openFocusModal();
            };
        }
    }, 500);
});
    /* ============================================================
   الجزء 36-أ: نظام التحضير (Preparation)
   ============================================================ */

/* -------- دوال مساعدة -------- */

/* تاريخ اليوم بصيغة YYYY-MM-DD */
function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' +
        String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0');
}

/* تاريخ غدًا بصيغة YYYY-MM-DD */
function tomorrowStr() {
    var d = new Date();
    d.setDate(d.getDate() + 1);
    return d.getFullYear() + '-' +
        String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0');
}

/* مفتاح اليوم من التاريخ (monday, tuesday...) */
function dayKeyFromDate(d) {
    var days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    return days[d.getDay()];
}

/* -------- التصفير اليومي -------- */

function resetPrepIfNewDay() {
    var today = todayStr();
    if (!appState.prepChecked) {
        appState.prepChecked = { date: null, checked: {} };
    }
    if (appState.prepChecked.date !== today) {
        appState.prepChecked.date = today;
        appState.prepChecked.checked = {};
    }
}
/* -------- حساب مواد الغد -------- */

function getTomorrowSubjects() {
    var tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    var dayKey = dayKeyFromDate(tomorrow);
    var week = currentWeekLetter();
    
    /* حصص الغد */
    var slots = (appState.timetable[dayKey] || []).filter(function(s) {
        return s.week === 'AB' || s.week === week;
    });
    
    /* استخرج المواد الفريدة */
    var seen = {};
    var subjects = [];
    slots.forEach(function(slot) {
        if (seen[slot.subjectId]) return;
        seen[slot.subjectId] = true;
        var subj = findSubjectById(slot.subjectId);
        if (subj) {
            subjects.push({
                subject: subj,
                slots: slots.filter(function(x) { return x.subjectId === slot.subjectId; })
            });
        }
    });
    
    /* رتّب حسب أول وقت */
    subjects.sort(function(a, b) {
        return (a.slots[0].start || '00:00').localeCompare(b.slots[0].start || '00:00');
    });
    
    return subjects;
}

/* -------- عرض قائمة التحضير -------- */

function renderPreparation() {
    resetPrepIfNewDay();
    
    /* رأس الصفحة: التاريخ */
    var dateEl = document.getElementById('prepTomorrowDate');
    if (dateEl) {
        var tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        dateEl.textContent = tomorrow.toLocaleDateString(localeTag(), {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
        });
    }
    
    var list = document.getElementById('prepSubjectsList');
    if (!list) return;
    list.innerHTML = '';
    
    var subjects = getTomorrowSubjects();
    
    /* إحصائيات */
    var totalTools = 0;
    var readyTools = 0;
    var totalHw = 0;
    
    /* إذا لا حصص غدًا */
    if (subjects.length === 0) {
        list.innerHTML = '<div class="text-center py-10 bg-white dark:bg-slate-800 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700">' +
            '<i class="fa-solid fa-mug-hot text-4xl text-slate-300 dark:text-slate-600 mb-3"></i>' +
            '<p class="font-bold text-slate-700 dark:text-slate-300">غدًا يوم راحة 🎉</p>' +
            '<p class="text-xs text-slate-500 dark:text-slate-400 mt-1">لا حصص — لا تحضير مطلوب</p>' +
            '</div>';
        setText('prepSubjectsCount', '0');
        setText('prepToolsReady', '0');
        setText('prepToolsTotal', '0');
        setText('prepHomeworkCount', '0');
        return;
    }
    
    /* لكل مادة */
    subjects.forEach(function(item) {
        var subj = item.subject;
        var subjectId = subj.id;
        var subjectName = displayName(subj);
        
        /* أدوات المادة */
        var tools = appState.preparation[subjectId] || [];
        
        /* الواجبات المعلقة لهذه المادة */
        var homeworks = (appState.homework || []).filter(function(h) {
            return h.subjectId === subjectId && !h.completed;
        });
        
        /* حسابات */
        var toolsReady = 0;
        tools.forEach(function(t) {
            if (appState.prepChecked.checked[t.id]) toolsReady++;
        });
        totalTools += tools.length;
        readyTools += toolsReady;
        totalHw += homeworks.length;
        
        var allReady = tools.length > 0 && toolsReady === tools.length;
        
        /* بناء الكارد */
        var card = document.createElement('div');
        card.className = 'bg-white dark:bg-slate-800 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700 overflow-hidden';
        
        var html = '';
        
        /* رأس الكارد */
        html += '<div class="p-3 sm:p-4 border-b border-slate-200 dark:border-slate-700 ' +
            (allReady ? 'bg-emerald-50 dark:bg-emerald-950/30' : 'bg-slate-50 dark:bg-slate-700/40') + '">';
        html += '<div class="flex items-center justify-between gap-2">';
        html += '<div class="flex items-center gap-2 min-w-0 flex-1">';
        html += '<div class="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-600 text-white flex items-center justify-center flex-shrink-0 shadow">';
        html += '<i class="fa-solid fa-book text-sm"></i>';
        html += '</div>';
        html += '<div class="min-w-0 flex-1">';
        html += '<h4 class="font-bold text-sm text-slate-900 dark:text-white truncate">' + escapeHtml(subjectName) + '</h4>';
        html += '<p class="text-[10px] text-slate-500 dark:text-slate-400">';
        html += item.slots.length + ' حصة · ';
        html += item.slots.map(function(s) { return s.start; }).join('، ');
        html += '</p>';
        html += '</div>';
        html += '</div>';
        
        /* شارة "محضّر" */
        if (tools.length > 0) {
            if (allReady) {
                html += '<span class="text-[10px] font-black px-2 py-1 rounded-full bg-emerald-500 text-white flex items-center gap-1 flex-shrink-0">';
                html += '<i class="fa-solid fa-check"></i> جاهز';
                html += '</span>';
            } else {
                html += '<span class="text-[10px] font-bold px-2 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex-shrink-0">';
                html += toolsReady + '/' + tools.length;
                html += '</span>';
            }
        }
        html += '</div></div>';
        
        /* الأدوات */
        html += '<div class="p-3 space-y-1.5">';
        
        if (tools.length === 0) {
            html += '<p class="text-xs text-slate-400 text-center py-2">';
            html += '<i class="fa-solid fa-circle-info me-1"></i>';
            html += 'لم تُضف أدوات لهذه المادة بعد';
            html += '</p>';
        } else {
            tools.forEach(function(tool) {
                var checked = !!appState.prepChecked.checked[tool.id];
                html += '<button onclick="togglePrepTool(\'' + subjectId + '\', \'' + tool.id + '\')" class="w-full flex items-center gap-2.5 py-2 px-3 rounded-xl transition-colors ' +
                    (checked ? 'bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40' : 'bg-slate-50 dark:bg-slate-700/40 hover:bg-slate-100 dark:hover:bg-slate-700') + '">';
                
                html += '<span class="w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ' +
                    (checked ? 'bg-emerald-500 text-white' : 'bg-white dark:bg-slate-600 border-2 border-slate-300 dark:border-slate-500 text-transparent') + '">';
                html += '<i class="fa-solid fa-check text-xs"></i>';
                html += '</span>';
                
                html += '<span class="flex-1 text-start text-xs font-semibold ' +
                    (checked ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-700 dark:text-slate-200') + '">';
                html += escapeHtml(tool.label);
                html += '</span>';
                
                if (checked) {
                    html += '<i class="fa-solid fa-check-circle text-emerald-500 text-sm"></i>';
                }
                
                html += '</button>';
            });
        }
        html += '</div>';
        
        /* الواجبات */
        if (homeworks.length > 0) {
            html += '<div class="border-t border-slate-200 dark:border-slate-700 p-3 bg-amber-50/50 dark:bg-amber-950/20">';
            html += '<p class="text-[10px] font-black uppercase text-amber-700 dark:text-amber-300 mb-2">';
            html += '<i class="fa-solid fa-book-bookmark me-1"></i> واجبات للمادة:';
            html += '</p>';
            html += '<div class="space-y-1.5">';
            
            homeworks.forEach(function(hw) {
                var priorityColor = hw.priority === 'urgent' ? 'red' : hw.priority === 'medium' ? 'amber' : 'slate';
                var priorityLabel = hw.priority === 'urgent' ? 'عاجل' : hw.priority === 'medium' ? 'متوسط' : '';
                
                html += '<div class="flex items-start gap-2 py-1.5 px-2 rounded-lg bg-white dark:bg-slate-800">';
                html += '<i class="fa-solid fa-circle text-[' + (hw.priority === 'urgent' ? '8px' : '6px') + '] text-' + priorityColor + '-500 mt-1.5 flex-shrink-0"></i>';
                html += '<div class="flex-1 min-w-0">';
                html += '<p class="text-xs font-bold text-slate-800 dark:text-slate-100">' + escapeHtml(hw.title) + '</p>';
                if (hw.due) {
                    html += '<p class="text-[10px] text-slate-500 dark:text-slate-400">';
                    html += '<i class="fa-regular fa-clock me-0.5"></i> ' + formatDue(hw.due);
                    html += '</p>';
                }
                html += '</div>';
                if (priorityLabel) {
                    html += '<span class="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-' + priorityColor + '-100 dark:bg-' + priorityColor + '-950/60 text-' + priorityColor + '-700 dark:text-' + priorityColor + '-300 flex-shrink-0">' + priorityLabel + '</span>';
                }
                html += '</div>';
            });
            
            html += '</div></div>';
        }
        
        card.innerHTML = html;
        list.appendChild(card);
    });
    
    /* إحصائيات */
    setText('prepSubjectsCount', subjects.length);
    setText('prepToolsReady', readyTools);
    setText('prepToolsTotal', totalTools);
    setText('prepHomeworkCount', totalHw);
}

/* -------- تفعيل/تعطيل أداة -------- */

function togglePrepTool(subjectId, toolId) {
    resetPrepIfNewDay();
    
    if (!appState.prepChecked.checked) appState.prepChecked.checked = {};
    
    if (appState.prepChecked.checked[toolId]) {
        delete appState.prepChecked.checked[toolId];
    } else {
        appState.prepChecked.checked[toolId] = true;
    }
    
    /* إعادة عرض */
    renderPreparation();
    
    /* حفظ على السيرفر */
    saveState();
}
    /* -------- حفظ الأدوات مع تحقق من السيرفر -------- */
/* مقارنة مستقلة عن ترتيب المفاتيح */
function stableStringify(v) {
    if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
    if (v && typeof v === 'object') {
        return '{' + Object.keys(v).sort().map(function(k) {
            return JSON.stringify(k) + ':' + stableStringify(v[k]);
        }).join(',') + '}';
    }
    return JSON.stringify(v);
}
function savePrepVerified() {
    if (!CURRENT_USER) { showToast('❌ سجّل الدخول أولاً'); return; }

    var btn = document.getElementById('prepSaveBtn');
    var orig = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>جارٍ الحفظ...</span>';
    }

    function finish(ok, msg) {
        showToast(msg);
        if (btn) {
            btn.innerHTML = ok
                ? '<i class="fa-solid fa-check"></i> <span>تم الحفظ</span>'
                : '<i class="fa-solid fa-triangle-exclamation"></i> <span>فشل — أعد المحاولة</span>';
            setTimeout(function() { btn.innerHTML = orig; btn.disabled = false; }, 2000);
        }
    }

    var sent = stableStringify(appState.preparation || {});

    /* 1) أرسل إلى السيرفر */
    fetch('/api/me', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            name: CURRENT_USER.name,
            avatar: CURRENT_USER.avatar,
            grade: CURRENT_USER.grade,
            term: CURRENT_USER.term,
            examType: CURRENT_USER.examType,
            schoolYear: CURRENT_USER.schoolYear,
            subjects: appState.subjects,
            timetable: appState.timetable,
            homework: appState.homework,
            preparation: appState.preparation,
            prepChecked: appState.prepChecked,
            lang: appState.lang,
            darkMode: appState.darkMode
        })
    })
    .then(function(r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
    })
    .then(function(d) {
        if (!d.ok) throw new Error('server_not_ok');
        /* 2) اقرأ من السيرفر للتأكد */
        return fetch('/api/me', { credentials: 'include', cache: 'no-store' });
    })
    .then(function(r) {
        if (!r.ok) throw new Error('verify HTTP ' + r.status);
        return r.json();
    })
    .then(function(d) {
        var saved = stableStringify((d.user && d.user.preparation) || {});
        /* 3) قارن */
        if (saved === sent) {
            finish(true, '✅ تم الحفظ والتأكد من السيرفر');
        } else {
            console.error('محليًا:', sent, '\nعلى السيرفر:', saved);
            finish(false, '❌ السيرفر لم يحفظ الأدوات');
        }
    })
    .catch(function(err) {
        console.error('savePrepVerified error:', err);
        finish(false, '❌ فشل الحفظ: ' + err.message);
    });
}
/* -------- إدارة الأدوات (Modal) -------- */

function openPrepManager() {
    var modal = document.getElementById('prepManagerModal');
    if (!modal) return;
    
    /* ملء قائمة المواد */
    var sel = document.getElementById('prepManagerSubjectSelect');
    sel.innerHTML = '<option value="">— اختر —</option>';
    appState.subjects.forEach(function(s) {
        var o = document.createElement('option');
        o.value = s.id;
        o.textContent = displayName(s);
        sel.appendChild(o);
    });
    
    /* تفريغ القائمة + حقل الإدخال */
    document.getElementById('prepManagerToolsList').innerHTML =
        '<p class="text-xs text-slate-400 text-center py-6">اختر مادة لعرض أدواتها</p>';
    document.getElementById('prepNewToolInput').value = '';
    
    modal.classList.remove('hidden');
}

function closePrepManager() {
    saveState();
    var modal = document.getElementById('prepManagerModal');
    if (modal) modal.classList.add('hidden');
}

function renderPrepManagerList() {
    var sel = document.getElementById('prepManagerSubjectSelect');
    var list = document.getElementById('prepManagerToolsList');
    if (!sel || !list) return;
    
    var subjectId = sel.value;
    
    if (!subjectId) {
        list.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">اختر مادة لعرض أدواتها</p>';
        return;
    }
    
    var tools = appState.preparation[subjectId] || [];
    
    if (tools.length === 0) {
        list.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">' +
            '<i class="fa-solid fa-inbox me-1"></i>' +
            'لا توجد أدوات لهذه المادة بعد' +
            '</p>';
        return;
    }
    
    list.innerHTML = '';
    tools.forEach(function(tool, idx) {
        var item = document.createElement('div');
        item.className = 'flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600';
        
        item.innerHTML = 
            '<div class="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center flex-shrink-0">' +
                '<i class="fa-solid fa-toolbox text-xs"></i>' +
            '</div>' +
            '<span class="flex-1 text-sm font-bold text-slate-800 dark:text-slate-100">' + escapeHtml(tool.label) + '</span>' +
            '<button onclick="deletePrepTool(\'' + subjectId + '\', ' + idx + ')" class="w-8 h-8 rounded-lg text-slate-400 hover:bg-red-100 dark:hover:bg-red-900/40 hover:text-red-600 flex items-center justify-center transition-colors" title="حذف">' +
                '<i class="fa-solid fa-trash-can text-xs"></i>' +
            '</button>';
        
        list.appendChild(item);
    });
}

function addPrepTool() {
    var sel = document.getElementById('prepManagerSubjectSelect');
    var input = document.getElementById('prepNewToolInput');
    if (!sel || !input) return;
    
    var subjectId = sel.value;
    var label = input.value.trim();
    
    if (!subjectId) {
        alert('اختر مادة أولاً');
        return;
    }
    if (!label) {
        input.focus();
        return;
    }
    
    /* تأكد من وجود المصفوفة */
    if (!appState.preparation[subjectId]) {
        appState.preparation[subjectId] = [];
    }
    
    /* تحقق من عدم التكرار */
    var exists = appState.preparation[subjectId].some(function(t) {
        return t.label.toLowerCase() === label.toLowerCase();
    });
    if (exists) {
        alert('هذه الأداة موجودة بالفعل');
        return;
    }
    
    /* أضف الأداة */
    var toolId = 'tool_' + subjectId + '_' + Date.now();
    appState.preparation[subjectId].push({
        id: toolId,
        label: label
    });
    
    /* فرّغ الحقل */
    input.value = '';
    input.focus();
    
    /* أعد العرض */
    renderPrepManagerList();
    
    /* احفظ */
    saveState();
}

function deletePrepTool(subjectId, toolIndex) {
    var tools = appState.preparation[subjectId];
    if (!tools || !tools[toolIndex]) return;
    
    var tool = tools[toolIndex];
    if (!confirm('حذف الأداة: ' + tool.label + '؟')) return;
    
    /* احذف من الحالة */
    tools.splice(toolIndex, 1);
    
    /* احذف من الحالة المُحضّرة (إن كانت موجودة) */
    if (appState.prepChecked.checked && appState.prepChecked.checked[tool.id]) {
        delete appState.prepChecked.checked[tool.id];
    }
    
    /* إذا كانت المصفوفة فارغة، احذف المفتاح */
    if (tools.length === 0) {
        delete appState.preparation[subjectId];
    }
    
    /* أعد العرض */
    renderPrepManagerList();
    
    /* احفظ */
    saveState();
}
/* -------- ربط مع switchTab -------- */

var _originalSwitchTabPrep = switchTab;
switchTab = function(tab) {
    _originalSwitchTabPrep(tab);
    if (tab === 'preparation') renderPreparation();
};

/* -------- ربط مع enterUserApp -------- */

var _originalEnterUserAppPrep = enterUserApp;
enterUserApp = function() {
    _originalEnterUserAppPrep();
    /* تصفير إن كان يومًا جديدًا */
    setTimeout(resetPrepIfNewDay, 500);
};
/* -------- ربط زر Enter لحقل إضافة أداة -------- */

document.addEventListener('DOMContentLoaded', function() {
    var input = document.getElementById('prepNewToolInput');
    if (input) {
        input.addEventListener('keydown', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                addPrepTool();
            }
        });
    }
});

/* -------- إغلاق المودال بمفتاح Escape -------- */

document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        var modal = document.getElementById('prepManagerModal');
        if (modal && !modal.classList.contains('hidden')) {
            closePrepManager();
        }
    }
});

/* -------- إغلاق المودال عند النقر خارج المحتوى -------- */

document.addEventListener('click', function(e) {
    var modal = document.getElementById('prepManagerModal');
    if (!modal || modal.classList.contains('hidden')) return;
    
    /* إذا كان النقر على الخلفية المعتمة (ليس داخل المحتوى) */
    if (e.target === modal) {
        closePrepManager();
    }
});
/* ============================================================
   الجزء 36-ب: السلاسل + Notes + حذف الواجبات القديمة + لوحة المدير
   ============================================================ */

/* -------- أدوات مشتركة -------- */
function fillSubjectSelect(selId, firstLabel, keepValue) {
    var sel = document.getElementById(selId);
    if (!sel) return;
    var cur = keepValue ? sel.value : '';
    sel.innerHTML = '';
    var first = document.createElement('option');
    first.value = '';
    first.textContent = firstLabel;
    sel.appendChild(first);
    (appState.subjects || []).forEach(function(s) {
        var o = document.createElement('option');
        o.value = s.id;
        o.textContent = displayName(s);
        sel.appendChild(o);
    });
    sel.value = cur;
}

function subjectNameById(id) {
    var s = (appState.subjects || []).find(function(x) { return x.id === id; });
    return s ? displayName(s) : 'عام';
}

/* -------- حذف الواجب بعد 3 أيام من إنجازه -------- */
function purgeOldHomework() {
    var LIMIT = 3 * 24 * 60 * 60 * 1000;
    var now = Date.now();
    var changed = false;
    var kept = [];
    (appState.homework || []).forEach(function(h) {
        if (h.completed) {
            if (!h.completedAt) {
                h.completedAt = now;      /* واجب منجز قديم: يبدأ العد من الآن */
                changed = true;
            } else if (now - h.completedAt >= LIMIT) {
                changed = true;
                return;                   /* لا تحتفظ به */
            }
        }
        kept.push(h);
    });
    if (changed) {
        appState.homework = kept;
        saveState();
    }
    return changed;
}

/* ================== سلاسل التمارين (Checklist) ================== */
var editingSeriesId = null;

/* Migration تلقائي: إنشاء items من total/done إن لم تكن موجودة */
function migrateSeriesItems() {
    if (!appState.series) return;
    var changed = false;
    appState.series.forEach(function(s) {
        if (!s.items) {
            s.items = [];
            var total = s.total || 0;
            var done = s.done || 0;
            for (var i = 1; i <= total; i++) {
                s.items.push({ n: i, checked: i <= done });
            }
            changed = true;
        }
        /* تحديث done و total من items */
        s.done = s.items.filter(function(it) { return it.checked; }).length;
        s.total = s.items.length;
    });
    if (changed) saveState();
}

function openSeriesModal(id) {
    editingSeriesId = id || null;
    var s = id ? (appState.series || []).find(function(x) { return x.id === id; }) : null;
    fillSubjectSelect('serSubject', '— اختر المادة —', false);
    document.getElementById('seriesModalTitle').textContent = s ? 'تعديل السلسلة' : 'سلسلة جديدة';
    document.getElementById('serSubject').value = s ? s.subjectId : '';
    document.getElementById('serTitle').value = s ? s.title : '';
    document.getElementById('serRef').value = s ? (s.ref || '') : '';
    document.getElementById('serTotal').value = s ? (s.items ? s.items.length : (s.total || 10)) : 10;
    pendingSeriesFile = s && s.file ? s.file : null;
    renderPendingFileUI('series');
    document.getElementById('seriesModal').classList.remove('hidden');
}

function closeSeriesModal() {
    document.getElementById('seriesModal').classList.add('hidden');
    pendingSeriesFile = null;
    if (typeof checkTutorialCompletionAfterAdd === 'function') {
        checkTutorialCompletionAfterAdd();
    }
}

function saveSeries() {
    var subjectId = document.getElementById('serSubject').value;
    var title = document.getElementById('serTitle').value.trim();
    var ref = document.getElementById('serRef').value.trim();
    var total = Math.max(1, Math.min(200, parseInt(document.getElementById('serTotal').value, 10) || 10));
    
    if (!subjectId) { alert('اختر مادة أولاً'); return; }
    if (!title) { alert('اكتب عنوان السلسلة'); return; }

    if (!appState.series) appState.series = [];
    
    if (editingSeriesId) {
        var s = appState.series.find(function(x) { return x.id === editingSeriesId; });
        if (s) {
            s.subjectId = subjectId;
            s.title = title;
            s.ref = ref;
            s.file = pendingSeriesFile || null;
            
            /* أعِد بناء items إذا تغير العدد */
            var oldItems = s.items || [];
            var newItems = [];
            for (var i = 1; i <= total; i++) {
                if (oldItems[i - 1] && oldItems[i - 1].n === i) {
                    newItems.push(oldItems[i - 1]);  /* احتفظ بحالة الـ checked */
                } else {
                    newItems.push({ n: i, checked: false });
                }
            }
            s.items = newItems;
            s.total = total;
            s.done = s.items.filter(function(it) { return it.checked; }).length;
        }
    } else {
        var items = [];
        for (var j = 1; j <= total; j++) {
            items.push({ n: j, checked: false });
        }
        appState.series.push({
            id: 'ser_' + Date.now(),
            subjectId: subjectId,
            title: title,
            ref: ref,
            file: pendingSeriesFile || null,
            total: total,
            done: 0,
            items: items,
            createdAt: Date.now()
        });
    }
    closeSeriesModal();
    renderSeries();
    saveState();
}

/* تبديل حالة تمرين */
function toggleSeriesItem(seriesId, itemIndex) {
    var s = (appState.series || []).find(function(x) { return x.id === seriesId; });
    if (!s || !s.items || !s.items[itemIndex]) return;
    s.items[itemIndex].checked = !s.items[itemIndex].checked;
    s.done = s.items.filter(function(it) { return it.checked; }).length;
    renderSeries();
    saveState();
}

/* إعادة ضبط كل التمارين */
function resetSeriesItems(seriesId) {
    var s = (appState.series || []).find(function(x) { return x.id === seriesId; });
    if (!s || !s.items) return;
    if (!confirm('إلغاء تحديد كل التمارين؟')) return;
    s.items.forEach(function(it) { it.checked = false; });
    s.done = 0;
    renderSeries();
    saveState();
}

/* تحديد الكل كمُنجز */
function completeAllSeriesItems(seriesId) {
    var s = (appState.series || []).find(function(x) { return x.id === seriesId; });
    if (!s || !s.items) return;
    s.items.forEach(function(it) { it.checked = true; });
    s.done = s.items.length;
    renderSeries();
    saveState();
}

function deleteSeries(id) {
    if (!confirm('حذف هذه السلسلة؟')) return;
    appState.series = (appState.series || []).filter(function(x) { return x.id !== id; });
    renderSeries();
    saveState();
}

function renderSeries() {
    fillSubjectSelect('seriesFilter', 'كل المواد', true);
    
    /* Migration تلقائي قبل العرض */
    migrateSeriesItems();
    
    var list = document.getElementById('seriesList');
    if (!list) return;
    var filter = document.getElementById('seriesFilter').value;
    var allItems = (appState.series || []).filter(function(s) { return !filter || s.subjectId === filter; });
    /* السلاسل المكتملة تُنقل إلى أيقونة أعلى التبويب */
    var isFinishedSeries = function(s) {
        var arr = s.items || [];
        if (!arr.length) return false;
        return arr.filter(function(it) { return it.checked; }).length >= arr.length;
    };
    var doneItems = allItems.filter(isFinishedSeries);
    var items = allItems.filter(function(s) { return !isFinishedSeries(s); });
    if (typeof p43RenderSeriesDone === 'function') p43RenderSeriesDone(doneItems);

    if (items.length === 0) {
        list.innerHTML = '<div class="text-center py-10 bg-white dark:bg-slate-800 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700">' +
            '<i class="fa-solid fa-pen-ruler text-4xl text-slate-300 dark:text-slate-600 mb-3"></i>' +
            '<p class="font-bold text-slate-700 dark:text-slate-300">' + (doneItems.length ? 'كل السلاسل مكتملة ✓' : 'لا توجد سلاسل بعد') + '</p>' +
            '<p class="text-xs text-slate-500 dark:text-slate-400 mt-1">' + (doneItems.length ? 'اضغط الأيقونة أعلى التبويب لرؤية السلاسل المكتملة' : 'اضغط "+ سلسلة" للبدء') + '</p></div>';
        return;
    }

    /* جمع حسب المادة */
    var groups = {};
    var order = [];
    items.forEach(function(s) {
        if (!groups[s.subjectId]) { groups[s.subjectId] = []; order.push(s.subjectId); }
        groups[s.subjectId].push(s);
    });

    var html = '';
    order.forEach(function(sid) {
        html += '<div class="bg-white dark:bg-slate-800 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700 overflow-hidden">';
        html += '<div class="px-4 py-2.5 bg-slate-50 dark:bg-slate-700/40 border-b border-slate-200 dark:border-slate-700 font-bold text-sm text-slate-900 dark:text-white">' +
            '<i class="fa-solid fa-book text-emerald-500 me-1.5"></i>' + escapeHtml(subjectNameById(sid)) + '</div>';
        html += '<div class="p-3 space-y-3">';
        
        groups[sid].forEach(function(s) {
            var itemsArr = s.items || [];
            var doneCount = itemsArr.filter(function(it) { return it.checked; }).length;
            var totalCount = itemsArr.length;
            var pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
            var finished = totalCount > 0 && doneCount >= totalCount;
            
            var badge = finished
                ? '<span class="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500 text-white">مكتملة ✓</span>'
                : (doneCount > 0
                    ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">' + doneCount + '/' + totalCount + '</span>'
                    : '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300">لم تبدأ</span>');

            html += '<div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600">';
            
            /* رأس السلسلة */
            html += '<div class="flex items-start justify-between gap-2 mb-2">';
            html += '<div class="min-w-0 flex-1"><p class="text-sm font-bold text-slate-900 dark:text-white">' + escapeHtml(s.title) + '</p>';
            if (s.ref) html += '<p class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">' + escapeHtml(s.ref) + '</p>';
            if (s.file) html += '<button onclick="openSeriesFile(\'' + s.id + '\')" class="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold"><i class="fa-solid fa-paperclip"></i>' + escapeHtml(s.file.name || 'مرفق') + '</button>';
            html += '</div>' + badge + '</div>';

            /* شريط التقدم */
            html += '<div class="h-2 rounded-full bg-slate-200 dark:bg-slate-600 overflow-hidden mb-3">' +
                '<div class="h-full bg-emerald-500 transition-all duration-300" style="width:' + pct + '%"></div></div>';

            /* شبكة الأرقام (Checklist) */
            html += '<div class="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-10 gap-1.5 mb-3">';
            itemsArr.forEach(function(item, idx) {
                var checkedClass = item.checked
                    ? 'bg-emerald-500 text-white border-emerald-500 shadow-sm'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30';
                
                html += '<button onclick="toggleSeriesItem(\'' + s.id + '\', ' + idx + ')" ' +
                    'class="aspect-square rounded-lg border-2 font-bold text-xs flex items-center justify-center transition-all ' + checkedClass + '" ' +
                    'title="تمرين ' + item.n + '">';
                html += item.checked ? '<i class="fa-solid fa-check text-[10px]"></i>' : item.n;
                html += '</button>';
            });
            html += '</div>';

            /* أزرار التحكم */
            html += '<div class="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-600">';
            
            html += '<div class="flex items-center gap-1">';
            html += '<button onclick="completeAllSeriesItems(\'' + s.id + '\')" title="إنجاز الكل" ' +
                'class="px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors">' +
                '<i class="fa-solid fa-check-double"></i> الكل</button>';
            html += '<button onclick="resetSeriesItems(\'' + s.id + '\')" title="إلغاء الكل" ' +
                'class="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors">' +
                '<i class="fa-solid fa-rotate-left"></i> صفر</button>';
            html += '</div>';

            html += '<div class="flex items-center gap-1">';
            html += '<button onclick="openSeriesModal(\'' + s.id + '\')" title="تعديل" ' +
                'class="w-7 h-7 rounded-md text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-600 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center transition-colors">' +
                '<i class="fa-solid fa-pen text-xs"></i></button>';
            html += '<button onclick="deleteSeries(\'' + s.id + '\')" title="حذف" ' +
                'class="w-7 h-7 rounded-md text-slate-400 hover:bg-red-100 dark:hover:bg-red-900/40 hover:text-red-600 flex items-center justify-center transition-colors">' +
                '<i class="fa-solid fa-trash-can text-xs"></i></button>';
            html += '</div>';

            html += '</div>'; /* نهاية أزرار التحكم */
            html += '</div>'; /* نهاية كارد السلسلة */
        });
        
        html += '</div></div>';
    });
    list.innerHTML = html;
}

/* ================== Notes ================== */
var editingNoteId = null;
var NOTE_COLORS = {
    amber: 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800',
    sky: 'bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800',
    emerald: 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800',
    rose: 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
};

function openNoteModal(id) {
    editingNoteId = id || null;
    var n = id ? (appState.notes || []).find(function(x) { return x.id === id; }) : null;
    fillSubjectSelect('noteSubject', 'عام (بدون مادة)', false);
    document.getElementById('noteModalTitle').textContent = n ? 'تعديل الملاحظة' : 'ملاحظة جديدة';
    document.getElementById('noteSubject').value = n ? (n.subjectId || '') : '';
    document.getElementById('noteTitle').value = n ? n.title : '';
    document.getElementById('noteContent').value = n ? n.content : '';
    document.getElementById('noteColor').value = n ? (n.color || 'amber') : 'amber';
    document.getElementById('notePin').checked = n ? !!n.pinned : false;
    pendingNoteFile = n && n.file ? n.file : null;
    renderPendingFileUI('note');
    document.getElementById('noteModal').classList.remove('hidden');
}

function closeNoteModal() {
    document.getElementById('noteModal').classList.add('hidden');
    pendingNoteFile = null;
    if (typeof checkTutorialCompletionAfterAdd === 'function') {
        checkTutorialCompletionAfterAdd();
    }
}

function saveNote() {
    var title = document.getElementById('noteTitle').value.trim();
    var content = document.getElementById('noteContent').value.trim();
    if (!title && !content) { alert('اكتب عنوانًا أو نصًا'); return; }
    var data = {
        subjectId: document.getElementById('noteSubject').value,
        title: title,
        content: content,
        color: document.getElementById('noteColor').value,
        pinned: document.getElementById('notePin').checked,
        file: pendingNoteFile || null,
        updatedAt: Date.now()
    };
    if (!appState.notes) appState.notes = [];
    if (editingNoteId) {
        var n = appState.notes.find(function(x) { return x.id === editingNoteId; });
        if (n) { Object.keys(data).forEach(function(k) { n[k] = data[k]; }); }
    } else {
        data.id = 'note_' + Date.now();
        appState.notes.push(data);
    }
    closeNoteModal();
    renderNotes();
    saveState();
}

function toggleNotePin(id) {
    var n = (appState.notes || []).find(function(x) { return x.id === id; });
    if (!n) return;
    n.pinned = !n.pinned;
    renderNotes();
    saveState();
}

function deleteNote(id) {
    if (!confirm('حذف هذه الملاحظة؟')) return;
    appState.notes = (appState.notes || []).filter(function(x) { return x.id !== id; });
    renderNotes();
    saveState();
}

function renderNotes() {
    fillSubjectSelect('notesFilter', 'كل المواد', true);
    var list = document.getElementById('notesList');
    if (!list) return;
    var q = (document.getElementById('notesSearch').value || '').trim().toLowerCase();
    var filter = document.getElementById('notesFilter').value;

    var items = (appState.notes || []).filter(function(n) {
        if (filter && n.subjectId !== filter) return false;
        if (q && (n.title + ' ' + n.content).toLowerCase().indexOf(q) === -1) return false;
        return true;
    });
    items.sort(function(a, b) {
        if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

    if (items.length === 0) {
        list.innerHTML = '<div class="sm:col-span-2 text-center py-10 bg-white dark:bg-slate-800 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700">' +
            '<i class="fa-solid fa-note-sticky text-4xl text-slate-300 dark:text-slate-600 mb-3"></i>' +
            '<p class="font-bold text-slate-700 dark:text-slate-300">لا توجد ملاحظات</p></div>';
        return;
    }

    var html = '';
    items.forEach(function(n) {
        var cls = NOTE_COLORS[n.color] || NOTE_COLORS.amber;
        html += '<div class="rounded-2xl border p-3 shadow-sm ' + cls + '" data-p13-note="' + escapeHtml(n.id) + '">';
        html += '<div class="flex items-start justify-between gap-2 mb-1">';
        html += '<p class="text-sm font-black text-slate-900 dark:text-white">' + (n.pinned ? '📌 ' : '') + escapeHtml(n.title || 'بدون عنوان') + '</p>';
        html += '<div class="flex items-center gap-1 flex-shrink-0">' +
            '<button onclick="toggleNotePin(\'' + n.id + '\')" class="w-7 h-7 rounded-lg text-slate-500 hover:bg-white/60 dark:hover:bg-slate-700"><i class="fa-solid fa-thumbtack text-xs"></i></button>' +
            '<button onclick="openNoteModal(\'' + n.id + '\')" class="w-7 h-7 rounded-lg text-slate-500 hover:bg-white/60 dark:hover:bg-slate-700"><i class="fa-solid fa-pen text-xs"></i></button>' +
            '<button onclick="deleteNote(\'' + n.id + '\')" class="w-7 h-7 rounded-lg text-slate-500 hover:bg-red-100 hover:text-red-600"><i class="fa-solid fa-trash-can text-xs"></i></button></div>';
        html += '</div>';
        html += '<p class="text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">' + escapeHtml(subjectNameById(n.subjectId)) + '</p>';
        html += '<p class="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">' + escapeHtml(n.content) + '</p>';
        if (n.file) html += '<button onclick="openNoteFile(\'' + n.id + '\')" class="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-[10px] font-bold"><i class="fa-solid fa-paperclip"></i>' + escapeHtml(n.file.name || 'مرفق') + '</button>';
        html += '</div>';
    });
    list.innerHTML = html;
}

/* -------- ربط التبويبات الجديدة -------- */
var _origSwitchTabExtras = switchTab;
switchTab = function(tab) {
    _origSwitchTabExtras(tab);
    if (tab === 'series') renderSeries();
    if (tab === 'notes') renderNotes();
    if (tab === 'homework' && purgeOldHomework()) renderHomework();
};

/* ================== لوحة المدير ================== */
var ADMIN_USERNAME_CLIENT = 'ayoub_jawedi';
var _adminUsers = [];

/* إظهار زر المدير عند دخول شاشة الحساب (للمدير فقط) */
var _origEnterAccountPanel = enterAccountPanel;
enterAccountPanel = function() {
    _origEnterAccountPanel();
    var b = document.getElementById('adminBtn');
    if (b) {
        var isAdmin = !!CURRENT_ACCOUNT && CURRENT_ACCOUNT.role === 'admin';
        b.classList.toggle('hidden', !isAdmin);
    }
};

function loadAdminOverview() {
    switchAdminTab(_currentAdminTab || 'overview');
}
/* ============================================================
   فتح لوحة المدير
   ============================================================ */
function openAdminPanel() {
    var modal = document.getElementById('adminModal');
    if (!modal) {
        console.error('❌ adminModal غير موجود');
        return;
    }
    modal.classList.remove('hidden');
    switchAdminTab('overview');
}

function closeAdminPanel() {
    document.getElementById('adminModal').classList.add('hidden');
}

function adminAgo(v) {
    if (!v) return '—';
    var m = Math.floor((Date.now() - new Date(v).getTime()) / 60000);
    if (m < 1) return 'الآن';
    if (m < 60) return 'منذ ' + m + ' د';
    var h = Math.floor(m / 60);
    if (h < 24) return 'منذ ' + h + ' س';
    return 'منذ ' + Math.floor(h / 24) + ' يوم';
}

function loadAdminOverview() {
    var box = document.getElementById('adminContent');
    box.innerHTML = '<p class="text-center py-8 text-slate-400 text-sm">جارٍ التحميل...</p>';
    fetch('/api/admin/overview', {
        credentials: 'include',
        cache: 'no-store',
        headers: AUTH_TOKEN ? { 'Authorization': 'Bearer ' + AUTH_TOKEN } : {}
    })
    .then(function(r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
    })
    .then(function(d) {
        _adminUsers = d.users || [];
    })
    .catch(function(e) {
        box.innerHTML = '<p class="text-center py-8 text-red-500 text-sm">تعذّر التحميل: ' + escapeHtml(e.message) + '</p>';
    });
}

function renderAdmin(t) {
    function card(label, val, color) {
        return '<div class="rounded-xl p-3 bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600">' +
            '<p class="text-[10px] font-bold text-slate-500 dark:text-slate-400">' + label + '</p>' +
            '<p class="text-2xl font-black text-' + color + '-600 dark:text-' + color + '-400">' + (val || 0) + '</p></div>';
    }
    var html = '<div class="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">' +
        card('الحسابات', t.accounts, 'indigo') +
        card('أولياء الأمور', t.parents, 'amber') +
        card('جدد هذا الأسبوع', t.newWeek, 'sky') +
        card('نشطون اليوم', t.activeDay, 'rose') +
        card('نشطون هذا الأسبوع', t.activeWeek, 'teal') +
        '</div>';
    html += '<input id="adminSearch" oninput="renderAdminUsers()" type="text" placeholder="بحث باسم الحساب..." class="w-full mb-3 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm">';
    html += '<div id="adminUsersList" class="space-y-2"></div>';
    document.getElementById('adminContent').innerHTML = html;
    
}
/* ============================================================
   لوحة المدير — الجديدة (تبويبات + رسم بياني + محادثات + إعلان)
   ============================================================ */

var _currentAdminTab = 'overview';
var _adminActivityChart = null;
var _adminUsersCache = [];
var _adminSortBy = 'active';  // active | points | oldest | inactive

/* تبديل التبويبات داخل لوحة المدير */
function switchAdminTab(tab) {
    _currentAdminTab = tab;
    document.querySelectorAll('.admin-tab-btn').forEach(function(b) {
        var isActive = b.dataset.adminTab === tab;
        b.classList.toggle('text-indigo-600', isActive);
        b.classList.toggle('dark:text-indigo-400', isActive);
        b.classList.toggle('border-indigo-600', isActive);
        b.classList.toggle('text-slate-500', !isActive);
        b.classList.toggle('dark:text-slate-400', !isActive);
        b.classList.toggle('border-transparent', !isActive);
    });
    
    var box = document.getElementById('adminContent');
    
    if (tab === 'overview') renderAdminOverviewTab(box);
    else if (tab === 'users') renderAdminUsersTab(box);
    else if (tab === 'messages') renderAdminMessagesTab(box);
    else if (tab === 'announcement') renderAdminAnnouncementTab(box);
    else if (tab === 'terms') renderAdminTermsTab(box);
}

/* ---------- تبويب: نظرة عامة ---------- */
function renderAdminOverviewTab(box) {
    box.innerHTML = `
        <div id="adminTotalsGrid" class="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-5">
            <div class="rounded-xl p-3 bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600 animate-pulse h-20"></div>
            <div class="rounded-xl p-3 bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600 animate-pulse h-20"></div>
            <div class="rounded-xl p-3 bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600 animate-pulse h-20"></div>
        </div>
        <div class="bg-slate-50 dark:bg-slate-700/40 rounded-xl p-4 border border-slate-200 dark:border-slate-600">
            <h4 class="font-bold text-sm text-slate-900 dark:text-white mb-3">
                <i class="fa-solid fa-chart-line text-indigo-500 me-1"></i>
                النشاط اليومي (آخر 30 يومًا)
            </h4>
            <div style="height: 220px;">
                <canvas id="adminActivityChart"></canvas>
            </div>
        </div>
    `;
    
    Promise.all([
        fetch('/api/admin/overview', { credentials: 'include', cache: 'no-store' }).then(r => r.json()),
        fetch('/api/admin/activity?days=30', { credentials: 'include', cache: 'no-store' }).then(r => r.json()),
        fetch('/api/admin/conversations', { credentials: 'include', cache: 'no-store' }).then(r => r.json()).catch(() => ({ totalUnread: 0 }))
    ]).then(function([overview, activity, conv]) {
        /* بطاقات الإحصائيات */
        var t = overview.totals || {};
        var grid = document.getElementById('adminTotalsGrid');
        function card(label, val, color, icon) {
            return `<div class="rounded-xl p-3 bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600">
                <div class="flex items-center gap-1.5 mb-1">
                    <i class="fa-solid ${icon} text-${color}-500 text-[10px]"></i>
                    <p class="text-[10px] font-bold text-slate-500 dark:text-slate-400">${label}</p>
                </div>
                <p class="text-2xl font-black text-${color}-600 dark:text-${color}-400">${val || 0}</p>
            </div>`;
        }
        grid.innerHTML =
            card('الحسابات', t.accounts, 'indigo', 'fa-user-tie') +
            card('أولياء الأمور', t.parents, 'amber', 'fa-user-shield') +
            card('جدد هذا الأسبوع', t.newWeek, 'sky', 'fa-user-plus') +
            card('نشطون اليوم', t.activeDay, 'rose', 'fa-fire') +
            card('رسائل غير مقروءة', conv.totalUnread || 0, 'purple', 'fa-envelope');
        
        /* Badge للرسائل */
        var badge = document.getElementById('adminMsgBadge');
        if (badge) {
            if (conv.totalUnread > 0) {
                badge.textContent = conv.totalUnread;
                badge.classList.remove('hidden');
            } else {
                badge.classList.add('hidden');
            }
        }
        
        /* الرسم البياني */
        var act = activity.activity || [];
        if (_adminActivityChart) _adminActivityChart.destroy();
        var ctx = document.getElementById('adminActivityChart');
        if (ctx) {
            _adminActivityChart = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: act.map(function(a) { return a.date.substring(5); }),
                    datasets: [{
                        label: 'حسابات نشطة',
                        data: act.map(function(a) { return a.active_users; }),
                        borderColor: '#6366f1',
                        backgroundColor: 'rgba(99, 102, 241, 0.1)',
                        tension: 0.3,
                        fill: true,
                        pointRadius: 3,
                        pointBackgroundColor: '#6366f1'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                        y: { beginAtZero: true, ticks: { precision: 0 } },
                        x: { ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 10 } }
                    }
                }
            });
        }
    }).catch(function(err) {
        console.error('Admin overview error:', err);
    });
}

/* ---------- تبويب: الحسابات ---------- */
function renderAdminUsersTab(box) {
    box.innerHTML = `
        <div class="flex flex-col sm:flex-row gap-2 mb-4">
            <input id="adminUserSearch" oninput="filterAdminUsers()" type="text" placeholder="بحث بالاسم..." 
                class="flex-1 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white text-sm">
            <select id="adminUserSort" onchange="filterAdminUsers()" 
                class="px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white text-sm font-bold">
                <option value="active">الأكثر نشاطًا</option>
                <option value="points">الأكثر نقاطًا</option>
                <option value="oldest">الأقدم</option>
                <option value="inactive">الأقل نشاطًا</option>
            </select>
            <button onclick="exportAdminCSV()" class="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-1.5">
                <i class="fa-solid fa-file-csv"></i>
                <span>CSV</span>
            </button>
        </div>
        <div id="adminUsersListFull" class="space-y-2"></div>
    `;
    
    fetch('/api/admin/overview', { credentials: 'include', cache: 'no-store' })
        .then(r => r.json())
        .then(function(d) {
            _adminUsersCache = d.users || [];
            filterAdminUsers();
        })
        .catch(function(err) { console.error(err); });
}

function filterAdminUsers() {
    var q = (document.getElementById('adminUserSearch')?.value || '').trim().toLowerCase();
    var sort = document.getElementById('adminUserSort')?.value || 'active';
    _adminSortBy = sort;
    
    var rows = _adminUsersCache.slice();
    
    if (q) {
        rows = rows.filter(function(u) {
            return ((u.name || '') + ' ' + (u.account || '')).toLowerCase().indexOf(q) !== -1;
        });
    }
    
    rows.sort(function(a, b) {
        if (sort === 'points') return (b.points || 0) - (a.points || 0);
        if (sort === 'oldest') return new Date(a.created_at || 0) - new Date(b.created_at || 0);
        if (sort === 'inactive') return new Date(a.last_active || 0) - new Date(b.last_active || 0);
        // active (default)
        return new Date(b.last_active || 0) - new Date(a.last_active || 0);
    });
    
    var box = document.getElementById('adminUsersListFull');
    if (!box) return;
    
    if (rows.length === 0) {
        box.innerHTML = '<p class="text-center py-6 text-slate-400 text-sm">لا نتائج</p>';
        return;
    }
    
    box.innerHTML = '';
    rows.forEach(function(u) {
        var disabledBadge = u.disabled 
            ? '<span class="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300">معطّل</span>' 
            : '';
        
        var card = document.createElement('div');
        card.className = 'flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600' + (u.disabled ? ' opacity-60' : '');
        card.innerHTML = `
            <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5 flex-wrap mb-0.5">
                    <p class="text-sm font-bold text-slate-900 dark:text-white truncate">${escapeHtml(u.name || '—')}</p>
                    ${disabledBadge}
                </div>
                <p class="text-[10px] text-slate-500 dark:text-slate-400">
                    ${escapeHtml(u.account || '—')}${u.grade ? ' · ' + escapeHtml(u.grade) : ''}
                </p>
            </div>
            <div class="text-end flex-shrink-0 ms-2">
                <p class="text-[10px] font-bold text-slate-600 dark:text-slate-300">⭐ ${u.points || 0} · 🔥 ${u.streak || 0}</p>
                <p class="text-[10px] text-slate-400">${adminAgo(u.last_active)}</p>
            </div>
            <div class="flex items-center gap-1 flex-shrink-0">
                <button onclick="toggleUserDisabled(${u.id}, ${u.disabled ? 'true' : 'false'}, '${escapeHtml(u.name)}')" 
                    title="${u.disabled ? 'تفعيل' : 'تعطيل'}"
                    class="w-8 h-8 rounded-lg text-slate-400 hover:bg-${u.disabled ? 'emerald' : 'red'}-100 dark:hover:bg-${u.disabled ? 'emerald' : 'red'}-900/40 hover:text-${u.disabled ? 'emerald' : 'red'}-600 flex items-center justify-center transition-colors">
                    <i class="fa-solid ${u.disabled ? 'fa-circle-check' : 'fa-ban'} text-xs"></i>
                </button>
                <button onclick="openResetPwd(${u.id}, '${escapeHtml(u.name)}')" 
                    title="إعادة كلمة السر"
                    class="w-8 h-8 rounded-lg text-slate-400 hover:bg-amber-100 dark:hover:bg-amber-900/40 hover:text-amber-600 flex items-center justify-center transition-colors">
                    <i class="fa-solid fa-key text-xs"></i>
                </button>
            </div>
        `;
        box.appendChild(card);
    });
}

/* ---------- تبويب: المحادثات ---------- */
function renderAdminMessagesTab(box) {
    box.innerHTML = '<p class="text-center py-8 text-slate-400 text-sm"><i class="fa-solid fa-spinner fa-spin me-2"></i> جارٍ التحميل...</p>';
    
    fetch('/api/admin/conversations', { credentials: 'include', cache: 'no-store' })
        .then(r => r.json())
        .then(function(d) {
            var badge = document.getElementById('adminMsgBadge');
            if (badge) {
                if (d.totalUnread > 0) { badge.textContent = d.totalUnread; badge.classList.remove('hidden'); }
                else badge.classList.add('hidden');
            }
            
            var conv = d.conversations || [];
            if (conv.length === 0) {
                box.innerHTML = '<div class="text-center py-10"><i class="fa-solid fa-inbox text-4xl text-slate-300 dark:text-slate-600 mb-3"></i><p class="font-bold text-slate-700 dark:text-slate-300">لا محادثات بعد</p><p class="text-xs text-slate-500 dark:text-slate-400 mt-1">ستظهر هنا عندما يرسل حساب رسالة</p></div>';
                return;
            }
            
            var html = '<div class="space-y-2">';
            conv.forEach(function(c) {
                var isUnread = c.unread_count > 0;
                var lastAt = c.last_at ? adminAgo(c.last_at) : '—';
                html += `
                    <button onclick="openAdminChat(${c.user_id}, '${escapeHtml(c.user_name)}')" 
                        class="w-full text-start flex items-start gap-3 p-3 rounded-xl border transition-colors ${isUnread ? 'bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-900/50' : 'bg-slate-50 dark:bg-slate-700/40 border-slate-200 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700'}">
                        <div class="w-10 h-10 rounded-xl bg-indigo-500 text-white flex items-center justify-center flex-shrink-0">
                            <i class="fa-solid fa-user"></i>
                        </div>
                        <div class="flex-1 min-w-0">
                            <div class="flex items-center justify-between gap-2 mb-0.5">
                                <p class="text-sm font-bold text-slate-900 dark:text-white truncate">${escapeHtml(c.user_name)}</p>
                                <span class="text-[10px] text-slate-400 flex-shrink-0">${lastAt}</span>
                            </div>
                            <p class="text-xs text-slate-600 dark:text-slate-300 truncate">${escapeHtml(c.last_message || '—')}</p>
                        </div>
                        ${isUnread ? '<span class="text-[10px] font-black px-2 py-1 rounded-full bg-red-500 text-white flex-shrink-0">' + c.unread_count + '</span>' : ''}
                    </button>
                `;
            });
            html += '</div>';
            box.innerHTML = html;
        })
        .catch(function(err) {
            box.innerHTML = '<p class="text-center py-6 text-red-500 text-sm">خطأ في التحميل</p>';
            console.error(err);
        });
}

/* ---------- تبويب: الإعلان ---------- */
function renderAdminAnnouncementTab(box) {
    box.innerHTML = '<p class="text-center py-8 text-slate-400 text-sm"><i class="fa-solid fa-spinner fa-spin me-2"></i> جارٍ التحميل...</p>';
    
    fetch('/api/announcement', { credentials: 'include', cache: 'no-store' })
        .then(r => r.json())
        .then(function(d) {
            var ann = d.announcement || { text: '', id: null };
            var hasAnn = !!ann.text;
            
            box.innerHTML = `
                <div class="mb-4 p-3 rounded-xl ${hasAnn ? 'bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50' : 'bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600'}">
                    <p class="text-xs font-bold ${hasAnn ? 'text-amber-700 dark:text-amber-300' : 'text-slate-500 dark:text-slate-400'}">
                        <i class="fa-solid fa-info-circle me-1"></i>
                        ${hasAnn ? 'يوجد إعلان نشط حاليًا' : 'لا يوجد إعلان حاليا'}
                    </p>
                    ${hasAnn ? '<p class="text-xs text-amber-800 dark:text-amber-200 mt-2 whitespace-pre-wrap">' + escapeHtml(ann.text) + '</p>' : ''}
                </div>
                <form onsubmit="submitAnnouncement(event)">
                    <label class="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-2">نص الإعلان</label>
                    <textarea id="announcementInput" rows="4" maxlength="500" placeholder="اكتب الإعلان الذي سيظهر لكل الحسابات..." 
                        class="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white text-sm">${hasAnn ? escapeHtml(ann.text) : ''}</textarea>
                    <p class="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5">
                        <i class="fa-solid fa-lightbulb me-0.5"></i>
                        سيظهر كبانر أعلى الشاشة لكل الحسابات. 500 حرف كحد أقصى.
                    </p>
                    <p id="announcementError" class="text-xs font-semibold text-red-500 mt-2 hidden"></p>
                    <div class="flex gap-2 justify-end pt-3 mt-3 border-t border-slate-200 dark:border-slate-700">
                        ${hasAnn ? '<button type="button" onclick="deleteAnnouncement()" class="px-4 py-2 rounded-lg border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 text-xs font-semibold">حذف الإعلان</button>' : ''}
                        <button type="submit" id="announcementBtn" class="px-5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold">
                            <i class="fa-solid fa-bullhorn me-1"></i>
                            ${hasAnn ? 'تحديث' : 'نشر'} الإعلان
                        </button>
                    </div>
                </form>
            `;
        })
        .catch(function(err) { console.error(err); });
}

/* ---------- تبويب: الثلاثيات ---------- */
function renderAdminTermsTab(box) {
    box.innerHTML = '<p class="text-center py-8 text-slate-400 text-sm"><i class="fa-solid fa-spinner fa-spin me-2"></i> جارٍ التحميل...</p>';
    
    fetch('/api/terms', { credentials: 'include', cache: 'no-store' })
        .then(function(r) { return r.json(); })
        .then(function(d) {
            var terms = (d && d.terms) || [];
            var byNum = {};
            terms.forEach(function(t) { byNum[t.term_number] = t; });
            
            var html = '<form onsubmit="submitTerms(event)">';
            html += '<p class="text-xs text-slate-500 dark:text-slate-400 mb-3"><i class="fa-solid fa-info-circle me-1"></i> حدد تواريخ بداية ونهاية كل ثلاثي. تُستخدم لربط النتائج بالثلاثي تلقائياً حسب تاريخ الامتحان.</p>';
            for (var n = 1; n <= 3; n++) {
                var t = byNum[n] || {};
                var sVal = t.start_date ? String(t.start_date).slice(0, 10) : '';
                var eVal = t.end_date ? String(t.end_date).slice(0, 10) : '';
                var nameVal = t.name ? String(t.name) : ('الثلاثي ' + n);
                html += '<div class="mb-3 p-3 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700/40">';
                html += '<p class="font-bold text-sm text-slate-900 dark:text-white mb-2">الثلاثي ' + n + '</p>';
                html += '<label class="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">الاسم</label>';
                html += '<input id="termName' + n + '" type="text" value="' + escapeHtml(nameVal) + '" class="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm mb-2">';
                html += '<div class="grid grid-cols-2 gap-2">';
                html += '<div><label class="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">البداية</label>';
                html += '<input id="termStart' + n + '" type="date" value="' + sVal + '" class="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm"></div>';
                html += '<div><label class="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1">النهاية</label>';
                html += '<input id="termEnd' + n + '" type="date" value="' + eVal + '" class="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm"></div>';
                html += '</div></div>';
            }
            html += '<p id="termsError" class="text-xs font-semibold text-red-500 mt-2 hidden"></p>';
            html += '<div class="flex gap-2 justify-end pt-3 mt-3 border-t border-slate-200 dark:border-slate-700">';
            html += '<button type="submit" id="termsBtn" class="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"><i class="fa-solid fa-floppy-disk me-1"></i> حفظ</button>';
            html += '</div></form>';
            box.innerHTML = html;
        })
        .catch(function(err) { console.error(err); box.innerHTML = '<p class="text-xs text-red-500 text-center py-4">خطأ في التحميل</p>'; });
}

function submitTerms(e) {
    e.preventDefault();
    var err = document.getElementById('termsError');
    err.classList.add('hidden');
    var terms = [];
    for (var n = 1; n <= 3; n++) {
        var name = (document.getElementById('termName' + n).value || '').trim();
        if (!name) name = 'الثلاثي ' + n;
        var s = document.getElementById('termStart' + n).value;
        var en = document.getElementById('termEnd' + n).value;
        if (s && en && s > en) {
            err.textContent = 'تاريخ البداية بعد النهاية في الثلاثي ' + n;
            err.classList.remove('hidden');
            return;
        }
        terms.push({ term_number: n, name: name, start_date: s || null, end_date: en || null });
    }
    var btn = document.getElementById('termsBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    fetch('/api/admin/terms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ terms: terms })
    })
    .then(function(r) { return r.json(); })
    .then(function(d) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-floppy-disk me-1"></i> حفظ';
        if (!d || !d.ok) {
            err.textContent = (d && d.message) || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        if (typeof showToast === 'function') showToast('✓ تم حفظ الثلاثيات');
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-floppy-disk me-1"></i> حفظ';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}

/* ---------- إجراءات ---------- */

function toggleUserDisabled(userId, isDisabled, userName) {
    var action = isDisabled ? 'تفعيل' : 'تعطيل';
    if (!confirm(action + ' الحساب "' + userName + '"؟')) return;
    
    var url = '/api/admin/users/' + userId + (isDisabled ? '/enable' : '/disable');
    
    fetch(url, { method: 'POST', credentials: 'include' })
        .then(r => r.json())
        .then(function(d) {
            if (d.ok) {
                showToast('✓ تم ' + action + ' الحساب');
                renderAdminUsersTab(document.getElementById('adminContent'));
            } else {
                showToast('❌ ' + (d.message || 'خطأ'));
            }
        })
        .catch(function() { showToast('❌ خطأ في الاتصال'); });
}

var _resetPwdUserId = null;
function openResetPwd(userId, userName) {
    _resetPwdUserId = userId;
    document.getElementById('resetPwdUserName').textContent = userName;
    document.getElementById('resetPwdInput').value = '';
    document.getElementById('resetPwdError').classList.add('hidden');
    document.getElementById('resetPwdModal').classList.remove('hidden');
    setTimeout(function() { document.getElementById('resetPwdInput').focus(); }, 100);
}
function closeResetPwd() {
    document.getElementById('resetPwdModal').classList.add('hidden');
    _resetPwdUserId = null;
}
function submitResetPwd(e) {
    e.preventDefault();
    var newPwd = document.getElementById('resetPwdInput').value.trim();
    var err = document.getElementById('resetPwdError');
    var btn = document.getElementById('resetPwdBtn');
    
    err.classList.add('hidden');
    if (newPwd.length < 4) {
        err.textContent = 'كلمة السر قصيرة (4 أحرف على الأقل)';
        err.classList.remove('hidden');
        return;
    }
    
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    
    fetch('/api/admin/users/' + _resetPwdUserId + '/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ newPassword: newPwd })
    })
    .then(r => r.json())
    .then(function(d) {
        btn.disabled = false;
        btn.innerHTML = 'تعيين';
        if (!d.ok) {
            err.textContent = d.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        closeResetPwd();
        alert('✅ تم إعادة تعيين كلمة السر إلى:\n\n' + newPwd + '\n\nأعطها للحساب.');
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = 'تعيين';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}

/* محادثة المدير */
var _adminChatUserId = null;
function openAdminChat(userId, userName) {
    _adminChatUserId = userId;
    document.getElementById('adminChatName').textContent = userName;
    document.getElementById('adminChatSubtitle').textContent = 'جارٍ التحميل...';
    document.getElementById('adminChatMessages').innerHTML = '<p class="text-center text-slate-400 text-sm py-6"><i class="fa-solid fa-spinner fa-spin"></i></p>';
    document.getElementById('adminChatModal').classList.remove('hidden');
    loadAdminChat(userId);
}
function closeAdminChat() {
    document.getElementById('adminChatModal').classList.add('hidden');
    _adminChatUserId = null;
    if (_currentAdminTab === 'messages') {
        renderAdminMessagesTab(document.getElementById('adminContent'));
    }
}
function loadAdminChat(userId) {
    fetch('/api/admin/conversations/' + userId, { credentials: 'include', cache: 'no-store' })
        .then(r => r.json())
        .then(function(d) {
            if (!d.ok) return;
            document.getElementById('adminChatSubtitle').textContent = (d.messages || []).length + ' رسالة';
            var container = document.getElementById('adminChatMessages');
            container.innerHTML = '';
            
            if (!d.messages || d.messages.length === 0) {
                container.innerHTML = '<p class="text-center text-slate-400 text-sm py-6">لا رسائل بعد</p>';
                return;
            }
            
            d.messages.forEach(function(m) {
                var isAdmin = m.sender === 'admin';
                var bubble = document.createElement('div');
                bubble.className = 'flex ' + (isAdmin ? 'justify-start' : 'justify-end');
                bubble.innerHTML = `
                    <div class="max-w-[80%] rounded-2xl px-3 py-2 ${isAdmin ? 'bg-indigo-100 dark:bg-indigo-950/60 text-slate-900 dark:text-slate-100' : 'bg-slate-100 dark:bg-slate-700 text-slate-900 dark:text-slate-100'}">
                        <p class="text-sm whitespace-pre-wrap break-words">${escapeHtml(m.body)}</p>
                        <p class="text-[10px] text-slate-500 dark:text-slate-400 mt-1">${adminAgo(m.created_at)}</p>
                    </div>
                `;
                container.appendChild(bubble);
            });
            container.scrollTop = container.scrollHeight;
        })
        .catch(function(err) { console.error(err); });
}
function submitAdminReply(e) {
    e.preventDefault();
    var input = document.getElementById('adminReplyInput');
    var body = input.value.trim();
    if (!body || !_adminChatUserId) return;
    
    input.disabled = true;
    fetch('/api/admin/conversations/' + _adminChatUserId + '/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ body: body })
    })
    .then(r => r.json())
    .then(function(d) {
        input.disabled = false;
        if (d.ok) {
            input.value = '';
            loadAdminChat(_adminChatUserId);
        } else {
            showToast('❌ ' + (d.message || 'خطأ'));
        }
    })
    .catch(function() {
        input.disabled = false;
        showToast('❌ خطأ في الاتصال');
    });
}

/* الإعلان */
function submitAnnouncement(e) {
    e.preventDefault();
    var text = document.getElementById('announcementInput').value.trim();
    var err = document.getElementById('announcementError');
    var btn = document.getElementById('announcementBtn');
    
    err.classList.add('hidden');
    if (!text) {
        err.textContent = 'النص فارغ';
        err.classList.remove('hidden');
        return;
    }
    
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    
    fetch('/api/admin/announcement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ text: text })
    })
    .then(r => r.json())
    .then(function(d) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-bullhorn me-1"></i> نشر الإعلان';
        if (!d.ok) {
            err.textContent = d.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        showToast('✓ تم نشر الإعلان');
        renderAdminAnnouncementTab(document.getElementById('adminContent'));
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-bullhorn me-1"></i> نشر الإعلان';
        err.textContent = 'خطأ في الاتصال';
        err.classList.remove('hidden');
    });
}
function deleteAnnouncement() {
    if (!confirm('حذف الإعلان العام؟')) return;
    
    fetch('/api/admin/announcement', { method: 'DELETE', credentials: 'include' })
        .then(r => r.json())
        .then(function(d) {
            if (d.ok) {
                showToast('✓ تم حذف الإعلان');
                renderAdminAnnouncementTab(document.getElementById('adminContent'));
            }
        })
        .catch(function(err) { console.error(err); });
}

/* تصدير CSV */
function exportAdminCSV() {
    if (_adminUsersCache.length === 0) {
        showToast('لا توجد بيانات للتصدير');
        return;
    }
    
    var headers = ['الاسم', 'الحساب', 'المستوى', 'النقاط', 'Streak', 'آخر نشاط', 'معطّل', 'أُنشئ في'];
    var lines = [headers.join(',')];
    
    _adminUsersCache.forEach(function(u) {
        var row = [
            '"' + (u.name || '').replace(/"/g, '""') + '"',
            '"' + (u.account || '').replace(/"/g, '""') + '"',
            '"' + (u.grade || '').replace(/"/g, '""') + '"',
            u.points || 0,
            u.streak || 0,
            u.last_active || '',
            u.disabled ? 'نعم' : 'لا',
            u.created_at || ''
        ];
        lines.push(row.join(','));
    });
    
    var csvContent = '\uFEFF' + lines.join('\n');  // BOM للعربية
    var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'users_' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('✓ تم تصدير الملف');
}
function renderAdminUsers() {
    var q = ((document.getElementById('adminSearch') || {}).value || '').trim().toLowerCase();
    var box = document.getElementById('adminUsersList');
    if (!box) return;
    var rows = _adminUsers.filter(function(u) {
        return !q || ((u.name || '') + ' ' + (u.account || '')).toLowerCase().indexOf(q) !== -1;
    });
    if (rows.length === 0) {
        box.innerHTML = '<p class="text-center py-6 text-slate-400 text-sm">لا نتائج</p>';
        return;
    }
    var html = '';
    rows.forEach(function(u) {
        html += '<div class="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-600">' +
            '<div class="min-w-0 flex-1">' +
            '<p class="text-sm font-bold text-slate-900 dark:text-white truncate">' + escapeHtml(u.name || '—') + '</p>' +
            '<p class="text-[10px] text-slate-500 dark:text-slate-400">الحساب: ' + escapeHtml(u.account || '—') +
            (u.grade ? ' · ' + escapeHtml(u.grade) : '') + '</p></div>' +
            '<div class="text-end flex-shrink-0">' +
            '<p class="text-[10px] font-bold text-slate-600 dark:text-slate-300">⭐ ' + (u.points || 0) + ' · 🔥 ' + (u.streak || 0) + '</p>' +
            '<p class="text-[10px] text-slate-400">' + adminAgo(u.last_active) + '</p></div></div>';
    });
    box.innerHTML = html;
}
/* ============================================================
   محادثة الحساب مع المدير
   ============================================================ */

var _userChatInterval = null;

/* فتح نافذة المحادثة */
function openUserChat() {
    var modal = document.getElementById('userChatModal');
    if (!modal) return;
    
    modal.classList.remove('hidden');
    document.getElementById('userChatInput').value = '';
    document.getElementById('userChatInput').focus();
    
    /* حمّل الرسائل */
    loadUserMessages();
    
    /* حدّد كمقروءة */
    markUserMessagesRead();
    
    /* تحديث كل 10 ثوان */
    if (_userChatInterval) clearInterval(_userChatInterval);
    _userChatInterval = setInterval(loadUserMessages, 10000);
}

/* إغلاق نافذة المحادثة */
function closeUserChat() {
    var modal = document.getElementById('userChatModal');
    if (modal) modal.classList.add('hidden');
    
    if (_userChatInterval) {
        clearInterval(_userChatInterval);
        _userChatInterval = null;
    }
}

/* جلب رسائل الحساب */
function loadUserMessages() {
    fetch('/api/messages', { credentials: 'include', cache: 'no-store' })
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(data) {
            if (!data || !data.ok) return;
            renderUserMessages(data.messages || []);
            updateUserChatBadge(data.unreadCount || 0);
        })
        .catch(function(err) { console.error('Load messages error:', err); });
}

/* عرض الرسائل */
/* عرض الرسائل */
function renderUserMessages(messages) {
    var container = document.getElementById('userChatMessages');
    if (!container) return;
    
    if (messages.length === 0) {
        container.innerHTML = `
            <div class="text-center py-10">
                <i class="fa-solid fa-comments text-4xl text-slate-300 dark:text-slate-600 mb-3"></i>
                <p class="font-bold text-slate-700 dark:text-slate-300">لا رسائل بعد</p>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">اكتب رسالتك للمدير في الأسفل 👇</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = '';
    messages.forEach(function(m) {
        var isAdmin = m.sender === 'admin';
        var bubble = document.createElement('div');
        bubble.className = 'flex ' + (isAdmin ? 'justify-start' : 'justify-end');
        bubble.innerHTML = `
            <div class="max-w-[80%] rounded-2xl px-3 py-2 ${isAdmin ? 'bg-indigo-100 dark:bg-indigo-950/60' : 'bg-slate-100 dark:bg-slate-700'}">
                ${isAdmin ? '<p class="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 mb-1"><i class="fa-solid fa-user-shield me-1"></i> المدير</p>' : ''}
                <p class="text-sm text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">${escapeHtml(m.body)}</p>
                <p class="text-[10px] text-slate-500 dark:text-slate-400 mt-1">${formatChatTime(m.created_at)}</p>
            </div>
        `;
        container.appendChild(bubble);
    });
    
    container.scrollTop = container.scrollHeight;
}

/* تنسيق الوقت للرسالة */
function formatChatTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    var now = new Date();
    var diffMs = now - d;
    var diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return 'الآن';
    if (diffMins < 60) return 'منذ ' + diffMins + ' دقيقة';
    if (diffMins < 1440) return 'منذ ' + Math.floor(diffMins / 60) + ' ساعة';
    
    return d.toLocaleDateString(localeTag(), { day: 'numeric', month: 'short' }) + ' ' +
           d.toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' });
}

/* إرسال رسالة */
function submitUserMessage(e) {
    e.preventDefault();
    var input = document.getElementById('userChatInput');
    var btn = document.getElementById('userChatSendBtn');
    var body = input.value.trim();
    
    if (!body) return;
    
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    
    fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ body: body })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> <span class="hidden sm:inline">إرسال</span>';
        
        if (!data.ok) {
            showToast('❌ ' + (data.message || 'فشل الإرسال'));
            return;
        }
        
        input.value = '';
        loadUserMessages();
    })
    .catch(function(err) {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> <span class="hidden sm:inline">إرسال</span>';
        showToast('❌ خطأ في الاتصال');
        console.error(err);
    });
}

/* تحديد الرسائل كمقروءة */
function markUserMessagesRead() {
    fetch('/api/messages/read', {
        method: 'POST',
        credentials: 'include'
    })
    .then(function() {
        updateUserChatBadge(0);
    })
    .catch(function(err) { console.error(err); });
}

/* تحديث Badge */
function updateUserChatBadge(count) {
    var badge = document.getElementById('userChatBadge');
    var badgeMobile = document.getElementById('userChatBadgeMobile');
    
    if (count > 0) {
        if (badge) {
            badge.textContent = count > 99 ? '99+' : count;
            badge.classList.remove('hidden');
        }
        if (badgeMobile) {
            badgeMobile.textContent = count;
            badgeMobile.classList.remove('hidden');
        }
    } else {
        if (badge) badge.classList.add('hidden');
        if (badgeMobile) badgeMobile.classList.add('hidden');
    }
}

/* تحديث Badge دوريًا */
var _chatBadgeFailures = 0;
function refreshUserChatBadge() {
    if (!CURRENT_USER) return;
    fetch('/api/messages', { credentials: 'include', cache: 'no-store' })
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(data) {
            if (data && data.ok) {
                _chatBadgeFailures = 0;  /* إعادة التصفير عند النجاح */
                updateUserChatBadge(data.unreadCount || 0);
            }
        })
        .catch(function(err) {
            /* تجاهل الأخطاء المؤقتة (Render restart) */
            _chatBadgeFailures++;
            if (_chatBadgeFailures <= 3) {
                console.warn('Chat badge: تعذر الاتصال (محاولة ' + _chatBadgeFailures + ')');
            }
            /* لا نطبع الخطأ بعد 3 محاولات */
        });
}
/* تحميل الشارات عند الدخول */
var _originalEnterUserAppForBadges = enterUserApp;
enterUserApp = function() {
    _originalEnterUserAppForBadges();
    
    /* حمّل الشارات بعد 2 ثانية */
    setTimeout(function() {
        fetch('/api/badges', { credentials: 'include', cache: 'no-store' })
            .then(function(r) { return r.ok ? r.json() : null; })
            .then(function(data) {
                if (data && data.ok) {
                    badgesState.unlocked = {};
                    (data.badges || []).forEach(function(b) {
                        badgesState.unlocked[b.badge_id] = b.unlocked_at;
                    });
                    badgesState.loaded = true;
                    updateBadgesCounters();
                    
                    /* إذا فتحت شارات جديدة عند الدخول */
                    if (data.newlyUnlocked && data.newlyUnlocked.length > 0) {
                        showBadgeUnlockToast(data.newlyUnlocked);
                    }
                }
            })
            .catch(function() {});
    }, 2000);
};

/* عند دخول الحساب للتطبيق — فعّل التحديث الدوري */
var _originalEnterUserAppForChat = enterUserApp;
var _chatBadgeInterval = null;
enterUserApp = function() {
    _originalEnterUserAppForChat();
    
    /* انتظر 3 ثواني قبل أول طلب (بعد دخول الحساب) */
    setTimeout(refreshUserChatBadge, 3000);
    
    /* أوقف المؤقت القديم إن وجد */
    if (_chatBadgeInterval) clearInterval(_chatBadgeInterval);
    
    /* كل 60 ثانية (بدل 30 لتقليل الحمل) */
    _chatBadgeInterval = setInterval(refreshUserChatBadge, 60000);
};

/* إغلاق المحادثة بمفتاح Escape */
document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        var modal = document.getElementById('userChatModal');
        if (modal && !modal.classList.contains('hidden')) {
            closeUserChat();
        }
    }
});

/* ============================================================
   البانر العلوي — الإعلان العام
   ============================================================ */

var _currentAnnouncementId = null;

/* جلب الإعلان من السيرفر وإظهاره */
function loadAnnouncement() {
    fetch('/api/announcement', { credentials: 'include', cache: 'no-store' })
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(data) {
            if (!data || !data.ok) return;
            var ann = data.announcement || {};
            if (!ann.text || !ann.id) {
                /* لا يوجد إعلان — أخفِ البانر */
                hideAnnouncementBanner();
                return;
            }
            
            /* تحقق: هل أُغلق هذا الإعلان مسبقًا؟ */
            var dismissedId = null;
            try { dismissedId = localStorage.getItem('dismissed_announcement'); } catch(e) {}
            
            if (dismissedId === ann.id) {
                /* أُغلق من قبل — أخفِ */
                hideAnnouncementBanner();
                return;
            }
            
            /* أظهر البانر */
            _currentAnnouncementId = ann.id;
            showAnnouncementBanner(ann.text);
        })
        .catch(function(err) { console.error('Load announcement error:', err); });
}

/* إظهار البانر */
function showAnnouncementBanner(text) {
    var banner = document.getElementById('announcementBanner');
    var textEl = document.getElementById('announcementText');
    if (!banner || !textEl) return;
    
    textEl.textContent = text;
    banner.classList.remove('hidden');
    
    /* دفع باقي الصفحة للأسفل (لتجنب التغطية) */
    document.body.style.paddingTop = banner.offsetHeight + 'px';
}

/* إخفاء البانر */
function hideAnnouncementBanner() {
    var banner = document.getElementById('announcementBanner');
    if (banner) banner.classList.add('hidden');
    document.body.style.paddingTop = '';
}

/* إغلاق الإعلان (يُخزَّن في localStorage) */
function dismissAnnouncement() {
    if (_currentAnnouncementId) {
        try {
            localStorage.setItem('dismissed_announcement', _currentAnnouncementId);
        } catch(e) {}
    }
    hideAnnouncementBanner();
}

/* جلب الإعلان عند تحميل التطبيق */
window.addEventListener('DOMContentLoaded', function() {
    setTimeout(loadAnnouncement, 800);
});

/* جلب الإعلان كل دقيقتين (للتحديثات الجديدة) */
setInterval(loadAnnouncement, 120000);
/* ============================================================
   الجزء 36: الجولة التعليمية (Tutorial)
   ============================================================ */

var TUTORIAL_STEPS = [
    {
        id: 'welcome',
        icon: 'fa-hand-sparkles',
        color: 'linear-gradient(135deg, #6366f1, #a855f7)',
        title: 'مرحبًا بك',
        subtitle: 'بوابة المساعد الدراسي',
        content: function() {
            var name = CURRENT_USER ? CURRENT_USER.name : '';
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #6366f1, #a855f7);">
                    <i class="fa-solid fa-hand-sparkles"></i>
                </div>
                <h2 class="text-2xl font-black text-center text-slate-900 dark:text-white mb-3">أهلاً ${escapeHtml(name)}! 🎓</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
                    هذه بوابتك الدراسية الشخصية — <strong>فارغة تمامًا</strong>، جاهزة لتبنيها كما تحب.
                </p>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    سنأخذك في <strong>جولة سريعة</strong> (3 دقائق) لتتعلم كيف تستعمل التطبيق.
                </p>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-lightbulb"></i>
                    يمكنك تخطي أي خطوة، والعودة للجولة من الإعدادات.
                </div>
                <p class="text-center font-bold text-slate-900 dark:text-white mt-5">هل أنت مستعد؟ 🚀</p>
            `;
        },
        actions: 'welcome'
    },
    {
        id: 'checklist',
        icon: 'fa-list-check',
        color: 'linear-gradient(135deg, #f97316, #ea580c)',
        title: 'قائمة المراجعة',
        subtitle: 'القسم الأساسي',
        tab: 'checklist',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #f97316, #ea580c);">
                    <i class="fa-solid fa-list-check"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">📋 قائمة المراجعة</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>هنا تضع الامتحانات القديمة التي تملكها.</strong>
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-1"></i><span><strong>أضف مادة</strong> → اسم عربي + فرنسي + إنجليزي</span></li>
                    <li><i class="fa-solid fa-2"></i><span><strong>أضف الامتحانات</strong> → سطر لكل امتحان (2024, 2023...)</span></li>
                    <li><i class="fa-solid fa-3"></i><span><strong>علّم ✓</strong> عند إنجاز كل امتحان</span></li>
                    <li><i class="fa-solid fa-4"></i><span><strong>أضف ملاحظات</strong> و<strong>روابط</strong> لكل امتحان</span></li>
                </ul>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-lightbulb"></i>
                    ابدأ بموادك الأساسية (رياضيات، فيزياء...).
                </div>
            `;
        },
        actions: 'default-with-na',
        naText: 'لا أملك امتحانات قديمة',
        completionCheck: function() {
            return appState.subjects && appState.subjects.length > 0;
        }
    },
    {
        id: 'timetable',
        icon: 'fa-table-cells',
        color: 'linear-gradient(135deg, #3b82f6, #2563eb)',
        title: 'جدول الأوقات',
        subtitle: 'أسبوعك بصريًا',
        tab: 'timetable',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #3b82f6, #2563eb);">
                    <i class="fa-solid fa-table-cells"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">📅 جدول الأوقات الأسبوعي</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>جدولك الأسبوعي بشكل بصري</strong> — 6 أيام × 10 ساعات.
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-hand-pointer"></i><span><strong>انقر على أي خانة فارغة</strong> → لإضافة حصة</span></li>
                    <li><i class="fa-solid fa-pen"></i><span><strong>انقر على أي حصة</strong> → لتعديلها أو حذفها</span></li>
                    <li><i class="fa-solid fa-shuffle"></i><span><strong>بدّل بين A و B</strong> → للأسبوعين المتناوبين</span></li>
                    <li><i class="fa-solid fa-wand-magic-sparkles"></i><span><strong>زر "تلقائي"</strong> → يحسب الأسبوع الحالي تلقائيًا</span></li>
                </ul>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-lightbulb"></i>
                    املأ الجدول أولًا، سيساعدك في التحضير اليومي.
                </div>
            `;
        },
        actions: 'default',
        completionCheck: function() {
            return appState.timetable && Object.keys(appState.timetable).length > 0;
        }
    },
    {
        id: 'homework',
        icon: 'fa-book-bookmark',
        color: 'linear-gradient(135deg, #10b981, #059669)',
        title: 'الواجبات',
        subtitle: 'لا تنسى شيئًا',
        tab: 'homework',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #10b981, #059669);">
                    <i class="fa-solid fa-book-bookmark"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">📚 الواجبات المنزلية</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>تابع كل واجباتك في مكان واحد</strong> — لا تنسى شيئًا.
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-plus"></i><span><strong>أضف واجبًا</strong> → المادة، العنوان، الموعد، الأولوية</span></li>
                    <li><i class="fa-solid fa-circle text-red-500"></i><span><strong>عاجل</strong> → للموعد القريب</span></li>
                    <li><i class="fa-solid fa-circle text-amber-500"></i><span><strong>متوسط</strong> → خلال الأسبوع</span></li>
                    <li><i class="fa-solid fa-circle text-emerald-500"></i><span><strong>عادي</strong> → لا يوجد ضغط</span></li>
                    <li><i class="fa-solid fa-trash-can"></i><span>الواجبات المنجزة <strong>تُحذف تلقائيًا</strong> بعد 3 أيام</span></li>
                </ul>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-lightbulb"></i>
                    راجع واجباتك كل مساء قبل النوم.
                </div>
            `;
        },
        actions: 'default-with-na',
        naText: 'لا أملك واجبات حاليًا',
        completionCheck: function() {
            return appState.homework && appState.homework.length > 0;
        }
    },
    {
        id: 'stats',
        icon: 'fa-chart-line',
        color: 'linear-gradient(135deg, #8b5cf6, #7c3aed)',
        title: 'الإحصائيات',
        subtitle: 'تقدمك بالأرقام',
        tab: 'stats',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #8b5cf6, #7c3aed);">
                    <i class="fa-solid fa-chart-line"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">📊 الإحصائيات</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>شاهد تقدمك بالأرقام والنسب.</strong>
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-list-check"></i><span><strong>إجمالي</strong> الأوراق التي راجعتها</span></li>
                    <li><i class="fa-solid fa-chart-simple"></i><span><strong>نسبة الإنجاز</strong> لكل مادة</span></li>
                    <li><i class="fa-solid fa-book-bookmark"></i><span><strong>الواجبات النشطة</strong> حاليًا</span></li>
                </ul>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-lightbulb"></i>
                    الإحصائيات تُحدَّث <strong>تلقائيًا</strong> عند إنجاز أي مهمة.
                </div>
            `;
        },
        actions: 'simple'
    },
    {
        id: 'tutoring',
        icon: 'fa-chalkboard-user',
        color: 'linear-gradient(135deg, #ec4899, #db2777)',
        title: 'دروس خصوصية',
        subtitle: 'التدارك',
        tab: 'tutoring',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #ec4899, #db2777);">
                    <i class="fa-solid fa-chalkboard-user"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">🎓 دروس خصوصية (تدارك)</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>نظّم دروسك الخصوصية وحصص التدارك.</strong>
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-plus"></i><span><strong>أضف درسًا</strong> → المادة، الاسم، تاريخ البداية والنهاية</span></li>
                    <li><i class="fa-solid fa-calendar-week"></i><span><strong>أسبوعي</strong> → كل يوم محدد (كل سبت مثلاً)</span></li>
                    <li><i class="fa-solid fa-clock"></i><span><strong>كل X أيام</strong> → كل 5 أيام، 10 أيام...</span></li>
                    <li><i class="fa-solid fa-list-check"></i><span><strong>أضف تمارين</strong> لكل حصة</span></li>
                </ul>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-lightbulb"></i>
                    استعملها للدروس خارج المدرسة فقط.
                </div>
            `;
        },
        actions: 'default-with-na',
        naText: 'لا أدرس دروسًا خصوصية',
        completionCheck: function() {
            return CURRENT_TUTORING && CURRENT_TUTORING.length > 0;
        }
    },
    {
        id: 'progress',
        icon: 'fa-trophy',
        color: 'linear-gradient(135deg, #f59e0b, #d97706)',
        title: 'التقدم والنقاط',
        subtitle: 'Streak',
        tab: 'progress',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #f59e0b, #d97706);">
                    <i class="fa-solid fa-trophy"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">🏆 التقدم والنقاط</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>اجعل الدراسة عادة يومية ممتعة!</strong> 🔥
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-bullseye"></i><span><strong>هدف يومي</strong> → حدده (5 أوراق، 10 مهام...)</span></li>
                    <li><i class="fa-solid fa-plus"></i><span><strong>+15 نقطة</strong> → لكل ورقة/مهمة منجزة</span></li>
                    <li><i class="fa-solid fa-gift"></i><span><strong>+20 نقطة</strong> → عند تحقيق الهدف اليومي</span></li>
                    <li><i class="fa-solid fa-fire"></i><span><strong>+50 نقطة</strong> → لكل 7 أيام متتالية</span></li>
                </ul>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-fire"></i>
                    حتى 5 دقائق يوميًا تحافظ على الـ Streak.
                </div>
            `;
        },
        actions: 'default-with-na',
        naText: 'سأضع هدفًا لاحقًا',
        completionCheck: function() {
            return CURRENT_STATS && CURRENT_STATS.todayProgress != null;
        }
    },
    {
        id: 'results',
        icon: 'fa-graduation-cap',
        color: 'linear-gradient(135deg, #06b6d4, #0891b2)',
        title: 'النتائج',
        subtitle: 'المعدلات',
        tab: 'results',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #06b6d4, #0891b2);">
                    <i class="fa-solid fa-graduation-cap"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">📝 النتائج والمعدلات</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>سجّل كل امتحان واحسب معدلك تلقائيًا.</strong>
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-plus"></i><span><strong>أضف نتيجة</strong> → المادة، النوع، التاريخ، النقطة</span></li>
                    <li><i class="fa-solid fa-list"></i><span><strong>الأنواع:</strong> المراقبة 1، المراقبة 2، التأليفي، أخرى</span></li>
                    <li><i class="fa-solid fa-sliders"></i><span><strong>المعامل</strong> → يمثل أهمية المادة في المعدل</span></li>
                    <li><i class="fa-solid fa-calculator"></i><span><strong>المعدل العام</strong> يُحسب موزونًا تلقائيًا</span></li>
                </ul>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-lightbulb"></i>
                    سجّل النتائج فورًا — لا تنتظر نهاية الثلاثي.
                </div>
            `;
        },
        actions: 'default-with-na',
        naText: 'لم أحصل على نتائج بعد',
        completionCheck: function() {
            return CURRENT_RESULTS && CURRENT_RESULTS.length > 0;
        }
    },
    {
        id: 'preparation',
        icon: 'fa-clipboard-check',
        color: 'linear-gradient(135deg, #6366f1, #4f46e5)',
        title: 'التحضير',
        subtitle: 'لغدًا',
        tab: 'preparation',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #6366f1, #4f46e5);">
                    <i class="fa-solid fa-clipboard-check"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">🎒 التحضير لغدًا</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>لا تنسى أدواتك مرة أخرى!</strong> 🎒
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-toolbox"></i><span><strong>حدد الأدوات</strong> لكل مادة (كتاب، آلة حاسبة...)</span></li>
                    <li><i class="fa-solid fa-calendar-day"></i><span><strong>كل مساء يعرض:</strong> المواد المقررة غدًا + الأدوات</span></li>
                    <li><i class="fa-solid fa-list-check"></i><span><strong>علّم ✓</strong> على كل أداة جهزتها</span></li>
                    <li><i class="fa-solid fa-rotate"></i><span><strong>يتصفّر تلقائيًا</strong> كل يوم</span></li>
                </ul>
            `;
        },
        actions: 'default'
    },
    {
        id: 'series',
        icon: 'fa-pen-ruler',
        color: 'linear-gradient(135deg, #10b981, #14b8a6)',
        title: 'السلاسل',
        subtitle: 'تمارين',
        tab: 'series',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #10b981, #14b8a6);">
                    <i class="fa-solid fa-pen-ruler"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">✏️ سلاسل التمارين</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>تابع سلاسل تمارينك بسهولة.</strong>
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-plus"></i><span><strong>أضف سلسلة</strong> → المادة، العنوان، عدد التمارين</span></li>
                    <li><i class="fa-solid fa-table-cells"></i><span><strong>ستُنشأ شبكة أرقام</strong> تلقائيًا (1, 2, 3...)</span></li>
                    <li><i class="fa-solid fa-check"></i><span><strong>انقر على رقم</strong> → يتحول إلى ✓ عند الإنجاز</span></li>
                    <li><i class="fa-solid fa-check-double"></i><span><strong>أزرار سريعة:</strong> "الكل" و"صفر"</span></li>
                </ul>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-lightbulb"></i>
                    اعمل سلسلة كل أسبوع لتحسين مستواك.
                </div>
            `;
        },
        actions: 'default-with-na',
        naText: 'لا أملك سلاسل حاليًا',
        completionCheck: function() {
            return appState.series && appState.series.length > 0;
        }
    },
    {
        id: 'notes',
        icon: 'fa-note-sticky',
        color: 'linear-gradient(135deg, #f59e0b, #ea580c)',
        title: 'Notes',
        subtitle: 'ملاحظاتك',
        tab: 'notes',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #f59e0b, #ea580c);">
                    <i class="fa-solid fa-note-sticky"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">📒 Notes — ملاحظاتك</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>ملاحظات سريعة لكل مادة أو عامة.</strong>
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-plus"></i><span><strong>أضف ملاحظة</strong> → اختر المادة، اكتب العنوان والنص</span></li>
                    <li><i class="fa-solid fa-palette"></i><span><strong>الألوان:</strong> 🟨 أصفر · 🟦 أزرق · 🟩 أخضر · 🟥 وردي</span></li>
                    <li><i class="fa-solid fa-thumbtack"></i><span><strong>ثبّت المهمة</strong> → تظهر أولًا</span></li>
                    <li><i class="fa-solid fa-search"></i><span><strong>ابحث</strong> في كل ملاحظاتك</span></li>
                </ul>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-lightbulb"></i>
                    استعملها لحفظ الصيغ، القواعد، أو الأسئلة.
                </div>
            `;
        },
        actions: 'default-with-na',
        naText: 'لا أملك ملاحظات حاليًا',
        completionCheck: function() {
            return appState.notes && appState.notes.length > 0;
        }
    },
    {
        id: 'focus',
        icon: 'fa-hourglass-half',
        color: 'linear-gradient(135deg, #f97316, #ea580c)',
        title: 'جلسات التركيز',
        subtitle: 'Pomodoro',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #f97316, #ea580c);">
                    <i class="fa-solid fa-hourglass-half"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">🕐 جلسات التركيز (Pomodoro)</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>تقنية Pomodoro للتركيز العميق.</strong>
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-play"></i><span><strong>ابدأ جلسة</strong> → 25 دقيقة تركيز + 5 استراحة</span></li>
                    <li><i class="fa-solid fa-clock"></i><span><strong>اختر المدة</strong> → 15، 25، 30، 45، 60 دقيقة أو مخصصة</span></li>
                    <li><i class="fa-solid fa-book"></i><span><strong>حدد المادة والهدف</strong> → لتتبع جلساتك</span></li>
                    <li><i class="fa-solid fa-window-minimize"></i><span><strong>صغّر النافذة</strong> → تصبح شريطًا عائمًا</span></li>
                    <li><i class="fa-solid fa-plus"></i><span><strong>+15 نقطة</strong> → لكل جلسة 30+ دقيقة</span></li>
                </ul>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-lightbulb"></i>
                    أغلق كل التطبيقات أثناء الجلسة.
                </div>
            `;
        },
        actions: 'simple'
    },
    {
        id: 'settings',
        icon: 'fa-gear',
        color: 'linear-gradient(135deg, #64748b, #475569)',
        title: 'الإعدادات',
        subtitle: 'خصّص التطبيق',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #64748b, #475569);">
                    <i class="fa-solid fa-gear"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">⚙️ الإعدادات</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>خصّص تجربتك:</strong>
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-camera"></i><span><strong>الصورة الشخصية</strong> → ارفع صورتك</span></li>
                    <li><i class="fa-solid fa-user"></i><span><strong>الاسم، المستوى، الثلاثي، السنة</strong></span></li>
                    <li><i class="fa-solid fa-key"></i><span><strong>تغيير كلمة السر</strong></span></li>
                    <li><i class="fa-solid fa-globe"></i><span><strong>اللغة</strong> → عربي / فرنسي / إنجليزي</span></li>
                    <li><i class="fa-solid fa-moon"></i><span><strong>الوضع الليلي</strong> → مريح للعين ليلًا</span></li>
                    <li><i class="fa-solid fa-download"></i><span><strong>تصدير/استيراد</strong> نسخة احتياطية</span></li>
                </ul>
            `;
        },
        actions: 'simple'
    },
    {
        id: 'chat',
        icon: 'fa-comments',
        color: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
        title: 'التواصل',
        subtitle: 'مع المدير',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #6366f1, #8b5cf6);">
                    <i class="fa-solid fa-comments"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">💬 التواصل مع المدير</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>عندك سؤال أو مشكلة؟ راسل المدير مباشرة.</strong>
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-comments"></i><span><strong>انقر زر "تواصل مع المدير"</strong> (في الأعلى)</span></li>
                    <li><i class="fa-solid fa-paper-plane"></i><span><strong>اكتب رسالتك</strong> → ستصلك إشعارات عند الرد</span></li>
                    <li><i class="fa-solid fa-bell"></i><span><strong>Badge أحمر</strong> → يظهر عند وجود رسائل جديدة</span></li>
                </ul>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-lightbulb"></i>
                    اقترح ميزات جديدة أو أبلغ عن مشاكل.
                </div>
            `;
        },
        actions: 'simple'
    },
    {
        id: 'parent',
        icon: 'fa-user-shield',
        color: 'linear-gradient(135deg, #10b981, #059669)',
        title: 'ولي الأمر',
        subtitle: 'بوابة العائلة',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #10b981, #059669);">
                    <i class="fa-solid fa-user-shield"></i>
                </div>
                <h2 class="text-xl font-black text-center text-slate-900 dark:text-white mb-3">👨‍👩‍👧 بوابة ولي الأمر</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-4">
                    <strong>هل تريد أن يتابع والدك/والدتك تقدمك؟</strong> 👀
                </p>
                <ul class="tutorial-list">
                    <li><i class="fa-solid fa-gear"></i><span><strong>افتح "إدارة أولياء الأمور"</strong> → من القائمة ⋮</span></li>
                    <li><i class="fa-solid fa-key"></i><span><strong>ولّد كودًا من 6 أرقام</strong> → صالح لمدة 24 ساعة</span></li>
                    <li><i class="fa-solid fa-share"></i><span><strong>أعط الكود لوالدك</strong> → يسجّل في "بوابة ولي الأمر"</span></li>
                    <li><i class="fa-solid fa-bell"></i><span><strong>ستصلك طلبات</strong> للقبول أو الرفض</span></li>
                </ul>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-lightbulb"></i>
                    هذا يزيد من دعم عائلتك لك.
                </div>
            `;
        },
        actions: 'simple'
    },
    {
        id: 'final',
        icon: 'fa-rocket',
        color: 'linear-gradient(135deg, #10b981, #059669)',
        title: 'مبروك!',
        subtitle: 'أنت جاهز',
        content: function() {
            return `
                <div class="tutorial-hero-icon" style="background: linear-gradient(135deg, #10b981, #059669);">
                    <i class="fa-solid fa-rocket"></i>
                </div>
                <h2 class="text-2xl font-black text-center text-slate-900 dark:text-white mb-3">🎉 مبروك! أنت جاهز</h2>
                <p class="text-center text-sm text-slate-600 dark:text-slate-300 mb-5">
                    <strong>أنهيت الجولة بنجاح!</strong> 🎓
                </p>
                <div class="bg-slate-50 dark:bg-slate-700/40 rounded-2xl p-4 mb-4">
                    <p class="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase mb-3 text-center">خلاصة سريعة</p>
                    <ul class="tutorial-list">
                        <li><i class="fa-solid fa-list-check text-orange-500"></i><span><strong>رتّب مراجعتك</strong> في قائمة المراجعة</span></li>
                        <li><i class="fa-solid fa-book-bookmark text-emerald-500"></i><span><strong>تابع واجباتك</strong> بلا نسيان</span></li>
                        <li><i class="fa-solid fa-graduation-cap text-cyan-500"></i><span><strong>سجّل نتائجك</strong> واعرف مستواك</span></li>
                        <li><i class="fa-solid fa-fire text-amber-500"></i><span><strong>حافظ على Streak</strong> لتتحفّز يوميًا</span></li>
                        <li><i class="fa-solid fa-clipboard-check text-indigo-500"></i><span><strong>جهّز أدواتك</strong> كل ليلة</span></li>
                        <li><i class="fa-solid fa-trophy text-yellow-500"></i><span><strong>تابع تقدمك</strong> أسبوعيًا</span></li>
                    </ul>
                </div>
                <div class="tutorial-tip">
                    <i class="fa-solid fa-lightbulb"></i>
                    يمكنك <strong>إعادة الجولة</strong> من: الإعدادات → 🔄 إعادة الجولة التعليمية
                </div>
                <p class="text-center font-bold text-lg text-slate-900 dark:text-white mt-5">بالتوفيق! 💪</p>
            `;
        },
        actions: 'final'
    }
];

/* ═══════════════════════════════════════════════════════════
   حالة الجولة
   ═══════════════════════════════════════════════════════════ */

var TUTORIAL_NA_STEPS = ['checklist', 'homework', 'tutoring', 'results', 'progress', 'series', 'notes'];

var tutorialState = {
    currentIndex: 0,
    running: false
};

/* ═══════════════════════════════════════════════════════════
   الحصول على الحالة الافتراضية
   ═══════════════════════════════════════════════════════════ */

function getDefaultTutorial() {
    var steps = {};
    TUTORIAL_STEPS.forEach(function(s) {
        steps[s.id] = {
            seen: false,
            skipped: false,
            na: false,
            completed: false
        };
    });
    return {
        completed: false,
        started: false,
        currentStep: 0,
        steps: steps,
        lastUpdated: null
    };
}

/* ═══════════════════════════════════════════════════════════
   هل يجب عرض الجولة؟
   ═══════════════════════════════════════════════════════════ */

function shouldShowTutorial() {
    if (!CURRENT_USER) return false;
    if (!appState.tutorial) return true;         /* لم تُشغَّل بعد */
    if (appState.tutorial.completed) return false; /* أكملها */
    
    /* إذا بدأها ولم يُكملها → اعرضها من حيث توقف */
    if (appState.tutorial.started) return true;
    
    return true;
}

/* ═══════════════════════════════════════════════════════════
   بدء الجولة
   ═══════════════════════════════════════════════════════════ */

function startTutorial(fromIndex) {
    if (!appState.tutorial) {
        appState.tutorial = getDefaultTutorial();
    }
    
    /* إذا لم يُحدَّد index، ابدأ من آخر خطوة وصل إليها */
    if (fromIndex == null) {
        fromIndex = appState.tutorial.currentStep || 0;
    }
    
    tutorialState.currentIndex = fromIndex;
    tutorialState.running = true;
    
    appState.tutorial.started = true;
    
    document.getElementById('tutorialModal').classList.remove('hidden');
    renderTutorialStep();
    saveState();
}

/* ═══════════════════════════════════════════════════════════
   عرض خطوة
   ═══════════════════════════════════════════════════════════ */

function renderTutorialStep() {
    var step = TUTORIAL_STEPS[tutorialState.currentIndex];
    if (!step) return;
    
    /* انتقل للتبويب إذا كان محددًا */
    if (step.tab) {
        try {
            switchTab(step.tab);
        } catch (e) {
            console.warn('switchTab error:', e);
        }
    }
    
    /* شريط علوي */
    document.getElementById('tutorialHeaderIcon').className = 'fa-solid ' + step.icon;
    document.getElementById('tutorialStepLabel').textContent = step.title;
    
    /* المحتوى */
    document.getElementById('tutorialContent').innerHTML = step.content();
    
    /* الأزرار */
    renderTutorialActions(step);
    
    /* علّم كـ "شوهدت" */
    if (appState.tutorial && appState.tutorial.steps[step.id]) {
        appState.tutorial.steps[step.id].seen = true;
        appState.tutorial.currentStep = tutorialState.currentIndex;
        saveState();
    }
}

/* ═══════════════════════════════════════════════════════════
   عرض الأزرار
   ═══════════════════════════════════════════════════════════ */

function renderTutorialActions(step) {
    var container = document.getElementById('tutorialActions');
    var isFirst = tutorialState.currentIndex === 0;
    var isLast = tutorialState.currentIndex === TUTORIAL_STEPS.length - 1;
    var actions = step.actions || 'default';
    
    var html = '';
    
    /* زر التخطي (في المنتصف) */
    if (!isFirst && !isLast) {
        html += '<button onclick="skipTutorialStep()" class="tutorial-btn-skip"><i class="fa-solid fa-forward"></i> تخطي</button>';
    } else {
        html += '<div></div>';
    }
    
    /* الأزرار اليمنى */
    html += '<div class="flex flex-wrap gap-2">';
    
    if (actions === 'welcome') {
        html += '<button onclick="skipTutorialFull()" class="tutorial-btn-skip"><i class="fa-solid fa-xmark"></i> تخطي الجولة كاملة</button>';
        html += '<button onclick="nextTutorialStep()" class="tutorial-btn-primary"><i class="fa-solid fa-play"></i> ابدأ الجولة</button>';
    }
    else if (actions === 'final') {
        html += '<button onclick="openResetTutorialDialog()" class="tutorial-btn-skip"><i class="fa-solid fa-rotate"></i> إعادة الجولة</button>';
        html += '<button onclick="finishTutorial()" class="tutorial-btn-primary"><i class="fa-solid fa-rocket"></i> ابدأ رحلتك</button>';
    }
            else if (actions === 'default-with-na') {
            /* زر "لا أملك" */
            var naText = step.naText || 'لا أملك';
            /* زر "إضافة" يفتح النافذة الحقيقية */
            var addFunction = getTutorialAddFunction(step.id);
            if (addFunction) {
                html += '<button onclick="openTutorialAdd(\'' + addFunction + '\')" class="tutorial-btn-primary"><i class="fa-solid fa-plus"></i> ' + (step.addText || 'إضافة') + '</button>';
            }
            html += '<button onclick="skipTutorialAsNA()" class="tutorial-btn-na"><i class="fa-solid fa-inbox"></i> ' + naText + '</button>';
            html += '<button onclick="nextTutorialStep()" class="tutorial-btn-skip"><i class="fa-solid fa-forward"></i> تخطي</button>';
        }
    else if (actions === 'simple') {
        html += '<button onclick="nextTutorialStep()" class="tutorial-btn-primary"><i class="fa-solid fa-check"></i> فهمت، التالي</button>';
    }
    else {
        html += '<button onclick="nextTutorialStep()" class="tutorial-btn-primary"><i class="fa-solid fa-check"></i> فهمت، التالي</button>';
    }
    
    html += '</div>';
    
    container.innerHTML = html;
}

/* ═══════════════════════════════════════════════════════════
   التنقل
   ═══════════════════════════════════════════════════════════ */

function nextTutorialStep() {
    /* قبل الانتقال، تحقق إذا الخطوة الحالية اكتملت */
    var currentStep = TUTORIAL_STEPS[tutorialState.currentIndex];
    
    if (currentStep && currentStep.completionCheck) {
        var isCompleted = false;
        try {
            isCompleted = currentStep.completionCheck();
        } catch (e) {
            console.warn('completionCheck error:', e);
        }
        
        if (isCompleted && appState.tutorial && appState.tutorial.steps[currentStep.id]) {
            appState.tutorial.steps[currentStep.id].completed = true;
            saveState();
        }
    }
    
    /* انتقل للخطوة التالية */
    if (tutorialState.currentIndex < TUTORIAL_STEPS.length - 1) {
        tutorialState.currentIndex++;
        renderTutorialStep();
    } else {
        finishTutorial();
    }
}

function skipTutorialStep() {
    var step = TUTORIAL_STEPS[tutorialState.currentIndex];
    if (appState.tutorial && appState.tutorial.steps[step.id]) {
        appState.tutorial.steps[step.id].skipped = true;
    }
    nextTutorialStep();
}

function skipTutorialAsNA() {
    var step = TUTORIAL_STEPS[tutorialState.currentIndex];
    if (appState.tutorial && appState.tutorial.steps[step.id]) {
        appState.tutorial.steps[step.id].na = true;
        appState.tutorial.steps[step.id].completed = true;
    }
    saveState();
    nextTutorialStep();
}
/* ═══════════════════════════════════════════════════════════
   ربط أزرار "إضافة" في الجولة
   ═══════════════════════════════════════════════════════════ */

function getTutorialAddFunction(stepId) {
    var map = {
        'checklist': 'openAddSubjectModal',
        'timetable': null, /* الجدول يُفتح بالنقر على خانة فارغة */
        'homework': 'openAddHomeworkModal',
        'tutoring': 'openAddTutoringModal',
        'results': 'openAddResultModal',
        'series': 'openSeriesModal',
        'notes': 'openNoteModal'
    };
    return map[stepId] || null;
}

function openTutorialAdd(fnName) {
    /* احفظ موقع الجولة */
    tutorialState.savedIndex = tutorialState.currentIndex;
    
    /* أغلق الجولة مؤقتًا */
    document.getElementById('tutorialModal').classList.add('hidden');
    tutorialState.running = false;
    
    /* شغّل الدالة */
    try {
        if (typeof window[fnName] === 'function') {
            window[fnName]();
        } else {
            console.error('دالة غير موجودة:', fnName);
            showToast('⚠️ تعذر فتح النافذة');
            /* أعد الجولة */
            document.getElementById('tutorialModal').classList.remove('hidden');
            tutorialState.running = true;
        }
    } catch (e) {
        console.error('خطأ في فتح النافذة:', e);
    }
}

/* يُستدعى بعد إضافة العنصر بنجاح */
function checkTutorialCompletionAfterAdd() {
    /* إذا الجولة لم تكن نشطة، لا تفعل شيئًا */
    if (tutorialState.savedIndex == null) return;
    
    var step = TUTORIAL_STEPS[tutorialState.savedIndex];
    if (!step) return;
    
    /* إذا كان للخطوة شرط اكتمال */
    if (step.completionCheck && step.completionCheck()) {
        /* علّم كمكتملة */
        if (appState.tutorial && appState.tutorial.steps[step.id]) {
            appState.tutorial.steps[step.id].completed = true;
        }
        saveState();
    }
    
    /* أعد فتح الجولة في الخطوة التالية */
    setTimeout(function() {
        var saved = tutorialState.savedIndex;
        tutorialState.savedIndex = null;
        if (saved != null) {
            tutorialState.currentIndex = saved;
            startTutorial(saved);
            /* انتقل للخطوة التالية تلقائيًا إذا اكتمل */
            if (step.completionCheck && step.completionCheck()) {
                setTimeout(function() {
                    nextTutorialStep();
                }, 800);
            }
        }
    }, 400);
}

/* ═══════════════════════════════════════════════════════════
   إنهاء الجولة
   ═══════════════════════════════════════════════════════════ */

function finishTutorial() {
    if (appState.tutorial) {
        appState.tutorial.completed = true;
        appState.tutorial.lastUpdated = new Date().toISOString();
    }
    closeTutorial();
    showToast('🎉 مبروك! أنت جاهز لاستعمال التطبيق');
    saveState();
}

function closeTutorial() {
    document.getElementById('tutorialModal').classList.add('hidden');
    tutorialState.running = false;
    saveState();
}

/* ═══════════════════════════════════════════════════════════
   تأكيد التخطي الكامل
   ═══════════════════════════════════════════════════════════ */

function skipTutorialFull() {
    document.getElementById('tutorialSkipConfirm').classList.remove('hidden');
}

function confirmSkipTutorial() {
    document.getElementById('tutorialSkipConfirm').classList.add('hidden');
    if (appState.tutorial) {
        appState.tutorial.completed = true;
        appState.tutorial.lastUpdated = new Date().toISOString();
    }
    closeTutorial();
    showToast('⚠️ تم تخطي الجولة — يمكنك إعادتها من الإعدادات');
    saveState();
}

function cancelSkipTutorial() {
    document.getElementById('tutorialSkipConfirm').classList.add('hidden');
}

/* ═══════════════════════════════════════════════════════════
   إعادة الجولة
   ═══════════════════════════════════════════════════════════ */

function openResetTutorialDialog() {
    document.getElementById('tutorialResetDialog').classList.remove('hidden');
    /* حدّث حالة العرض */
    setTimeout(function() {
        /* اختر الزر المناسب حسب الحالة */
        var incompleteBtn = document.querySelector('#tutorialResetDialog button[onclick*="incomplete"]');
        if (incompleteBtn) {
            var steps = (appState.tutorial && appState.tutorial.steps) || {};
            var hasIncomplete = false;
            TUTORIAL_STEPS.forEach(function(step) {
                var s = steps[step.id] || {};
                if (!s.completed && !s.na) {
                    hasIncomplete = true;
                }
            });
            
            /* إذا لا يوجد غير مكتمل، اجعل الزر باهتًا */
            if (!hasIncomplete) {
                incompleteBtn.disabled = true;
                incompleteBtn.style.opacity = '0.5';
                incompleteBtn.style.cursor = 'not-allowed';
            } else {
                incompleteBtn.disabled = false;
                incompleteBtn.style.opacity = '1';
                incompleteBtn.style.cursor = 'pointer';
            }
        }
    }, 100);
}

function closeResetTutorialDialog() {
    document.getElementById('tutorialResetDialog').classList.add('hidden');
}

function resetTutorial(mode) {
    closeResetTutorialDialog();
    
    if (!appState.tutorial) {
        appState.tutorial = getDefaultTutorial();
    }
    
    if (mode === 'full') {
        /* إعادة كاملة */
        appState.tutorial = getDefaultTutorial();
        startTutorial(0);
    } else if (mode === 'incomplete') {
        /* 
           ابحث عن أول خطوة لم تُعمَّر (ليس لها completed أو na)
           تخطّى الخطوات:
           - التي اكتملت (completed: true)
           - التي قال "لا أملك" فيها (na: true)
           - التي شرحتها فقط (simple / بدون completionCheck) إذا شوهدت
        */
        var steps = appState.tutorial.steps || {};
        var firstIncomplete = -1;
        
        for (var i = 0; i < TUTORIAL_STEPS.length; i++) {
            var stepId = TUTORIAL_STEPS[i].id;
            var stepDef = TUTORIAL_STEPS[i];
            var s = steps[stepId] || {};
            
            /* تخطّى إذا: لا أملك أو اكتمل */
            if (s.na || s.completed) continue;
            
            /* تخطّى الخطوات البسيطة إذا شوهدت */
            if (!stepDef.completionCheck && s.seen) continue;
            
            /* وجدنا أول خطوة غير مكتملة */
            firstIncomplete = i;
            break;
        }
        
        /* إذا لم يجد شيئًا، ابدأ من الأول */
        if (firstIncomplete === -1) {
            firstIncomplete = 0;
        }
        
        startTutorial(firstIncomplete);
    }
    
    saveState();
}
/* ═══════════════════════════════════════════════════════════
   دمج: عرض الجولة عند الدخول
   ═══════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════════
   فحص شامل: هل كل شيء مُعمَّر؟
   ═══════════════════════════════════════════════════════════ */

function checkAllTutorialCompletions() {
    if (!appState.tutorial) return;
    
    var updated = false;
    TUTORIAL_STEPS.forEach(function(step) {
        if (!step.completionCheck) return;
        var state = appState.tutorial.steps[step.id];
        if (!state) return;
        
        /* إذا كانت الخطوة لم تكتمل بعد */
        if (!state.completed && !state.na) {
            var isNowComplete = false;
            try {
                isNowComplete = step.completionCheck();
            } catch (e) {}
            
            if (isNowComplete) {
                state.completed = true;
                updated = true;
            }
        }
    });
    
    if (updated) {
        saveState();
    }
}

/* ═══════════════════════════════════════════════════════════
   دمج: عرض الجولة عند الدخول
   ═══════════════════════════════════════════════════════════ */

var _origEnterUserAppForTutorial = enterUserApp;
enterUserApp = function() {
    _origEnterUserAppForTutorial();
    
    /* انتظر قليلًا حتى تُحمَّل البيانات */
    setTimeout(function() {
        /* 1. حدّث حالة التعمير */
        checkAllTutorialCompletions();
        
        /* 2. اعرض الجولة إذا لزم */
        if (shouldShowTutorial()) {
            /* استئناف من آخر خطوة (إن كانت بدأت) */
            var startFrom = 0;
            if (appState.tutorial && appState.tutorial.started && appState.tutorial.currentStep) {
                startFrom = appState.tutorial.currentStep;
            }
            startTutorial(startFrom);
        }
    }, 1500);
};
    /* ============================================================
   المساعد الذكي (AI Assistant)
   ============================================================ */

var aiState = {
    messages: [],
    isSending: false,
    expiresAt: 0,
    timerInterval: null
};

/* -- فتح/إغلاق -- */
function openAIModal() {
    var modal = document.getElementById('aiModal');
    if (!modal) return;
    
    modal.classList.remove('hidden');
    
    /* جلب المحادثة السابقة */
    loadAIChat();
    
    /* ركّز على الحقل (مع حماية) */
    setTimeout(function() {
        var input = document.getElementById('aiInput');
        if (input) input.focus();
    }, 200);
}

function closeAIModal() {
    document.getElementById('aiModal').classList.add('hidden');
    if (aiState.timerInterval) {
        clearInterval(aiState.timerInterval);
        aiState.timerInterval = null;
    }
}

/* -- تحميل المحادثة -- */
function loadAIChat() {
    fetch('/api/ai/chat', { credentials: 'include', cache: 'no-store' })
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(data) {
            if (!data || !data.ok) return;
            
            aiState.messages = data.messages || [];
            aiState.expiresAt = Date.now() + (data.remainingMs || 0);
            
            renderAIMessages();
            
            if (aiState.expiresAt > 0 && data.remainingMs > 0) {
                startAITimer();
            } else {
                document.getElementById('aiTimerBar').classList.add('hidden');
            }
        })
        .catch(function(err) { console.error('Load AI chat error:', err); });
}

/* -- عرض الرسائل -- */
function renderAIMessages() {
    var container = document.getElementById('aiMessages');
    if (!container) return;
    
    if (aiState.messages.length === 0) {
        /* لا رسائل → شاشة الترحيب */
                        container.innerHTML = `
            <div class="text-center py-8">
                <div class="w-16 h-16 rounded-full bg-gradient-to-tr from-purple-500 to-indigo-500 mx-auto flex items-center justify-center mb-3">
                    <i class="fa-solid fa-wand-magic-sparkles text-white text-2xl"></i>
                </div>
                <h4 class="font-black text-sm text-slate-900 dark:text-white mb-1">مرحبًا! 👋</h4>
                <p class="text-xs text-slate-500 dark:text-slate-400">اكتب سؤالك في الأسفل وسأجيبك</p>
                <p class="text-[10px] text-slate-400 mt-3">💡 يمكنك أن تسأل عن أي شيء دراسي</p>
            </div>
        `;
        return;
    }
    container.innerHTML = '';
    aiState.messages.forEach(function(m) {
        var isUser = m.role === 'user';
        var bubble = document.createElement('div');
        bubble.className = 'flex ' + (isUser ? 'justify-end' : 'justify-start');
        
        var content = escapeHtml(m.content)
            .replace(/\n/g, '<br>')
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/`([^`]+)`/g, '<code class="bg-slate-200 dark:bg-slate-700 px-1 rounded text-xs">$1</code>');
        
        bubble.innerHTML = 
            '<div class="max-w-[85%] rounded-2xl px-4 py-2.5 ' + 
                (isUser 
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white' 
                    : 'bg-slate-100 dark:bg-slate-700 text-slate-900 dark:text-slate-100') + 
            '">' +
                (isUser ? '' : '<div class="flex items-center gap-2 mb-1.5"><i class="fa-solid fa-wand-magic-sparkles text-purple-500 text-xs"></i><span class="text-[10px] font-bold text-purple-600 dark:text-purple-400">المساعد</span></div>') +
                '<p class="text-sm whitespace-pre-wrap break-words leading-relaxed">' + content + '</p>' +
            '</div>';
        container.appendChild(bubble);
    });
    
    container.scrollTop = container.scrollHeight;
}

/* -- إدخال صوتي (Web Speech API) -- */
var aiVoiceRec = null;
var aiVoiceListening = false;
function toggleAIVoice() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var btn = document.getElementById('aiMicBtn');
    if (!SR) {
        showToast('⚠️ الإدخال الصوتي غير مدعوم في هذا المتصفح');
        return;
    }
    if (aiVoiceListening && aiVoiceRec) {
        aiVoiceRec.stop();
        return;
    }
    aiVoiceRec = new SR();
    aiVoiceRec.lang = (appState.lang === 'fr') ? 'fr-FR' : (appState.lang === 'en' ? 'en-US' : 'ar-DZ');
    aiVoiceRec.interimResults = false;
    aiVoiceRec.maxAlternatives = 1;
    aiVoiceRec.onstart = function() {
        aiVoiceListening = true;
        if (btn) btn.classList.add('text-red-600', 'animate-pulse');
    };
    aiVoiceRec.onresult = function(ev) {
        var txt = '';
        for (var i = ev.resultIndex; i < ev.results.length; i++) {
            txt += ev.results[i][0].transcript;
        }
        var input = document.getElementById('aiInput');
        if (input && txt) input.value = (input.value + ' ' + txt).trim();
    };
    aiVoiceRec.onerror = function() {
        showToast('⚠️ خطأ في الإدخال الصوتي');
    };
    aiVoiceRec.onend = function() {
        aiVoiceListening = false;
        if (btn) btn.classList.remove('text-red-600', 'animate-pulse');
    };
    try { aiVoiceRec.start(); } catch (e) {}
}

/* -- إرسال سؤال جاهز -- */
function sendAIPreset(text) {
    var input = document.getElementById('aiInput');
    if (!input) return;
    input.value = text;
    submitAIQuestion();
}

/* -- إرسال سؤال -- */
function submitAIQuestion(e) {
    if (e && e.preventDefault) e.preventDefault();
    
    var input = document.getElementById('aiInput');
    var btn = document.getElementById('aiSendBtn');
    var message = input.value.trim();
    
    if (!message || aiState.isSending) return;
    
    /* أضف رسالة الحساب فورًا */
    aiState.messages.push({ role: 'user', content: message, timestamp: Date.now() });
    renderAIMessages();
    
    input.value = '';
    aiState.isSending = true;
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    
    /* أضف مؤشر الكتابة */
    var container = document.getElementById('aiMessages');
    var typingIndicator = document.createElement('div');
    typingIndicator.id = 'aiTyping';
    typingIndicator.className = 'flex justify-start';
    typingIndicator.innerHTML = 
        '<div class="bg-slate-100 dark:bg-slate-700 rounded-2xl px-4 py-3">' +
            '<div class="flex items-center gap-2">' +
                '<i class="fa-solid fa-wand-magic-sparkles text-purple-500 text-xs"></i>' +
                '<div class="flex gap-1">' +
                    '<div class="w-1.5 h-1.5 rounded-full bg-purple-500 animate-bounce"></div>' +
                    '<div class="w-1.5 h-1.5 rounded-full bg-purple-500 animate-bounce" style="animation-delay: 0.1s"></div>' +
                    '<div class="w-1.5 h-1.5 rounded-full bg-purple-500 animate-bounce" style="animation-delay: 0.2s"></div>' +
                '</div>' +
            '</div>' +
        '</div>';
    container.appendChild(typingIndicator);
    container.scrollTop = container.scrollHeight;
    
    /* أرسل */
    fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ message: message })
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        aiState.isSending = false;
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i><span class="hidden sm:inline">إرسال</span>';
        
        /* أزل مؤشر الكتابة */
        var typing = document.getElementById('aiTyping');
        if (typing) typing.remove();
        
       if (!data.ok) {
    var errMsg = data.message || 'خطأ';
    if (data.error === 'ai_unavailable') {
        errMsg = '⏳ المساعد مشغول، حاول بعد دقيقة';
    } else if (data.error === 'ai_not_configured') {
        errMsg = 'المساعد غير مفعّل حالياً.';
    }
    showToast('❌ ' + errMsg);
    aiState.messages.pop();
    renderAIMessages();
    return;
}
        
        /* أضف الرد */
        aiState.messages.push({ role: 'model', content: data.reply, timestamp: Date.now() });
        aiState.expiresAt = data.expiresAt || Date.now() + 30*60*1000;
        renderAIMessages();
        startAITimer();
    })
    .catch(function(err) {
        aiState.isSending = false;
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i><span class="hidden sm:inline">إرسال</span>';
        
        var typing = document.getElementById('aiTyping');
        if (typing) typing.remove();
        
        showToast('❌ خطأ في الاتصال');
        console.error(err);
    });
}



/* -- مسح المحادثة -- */
function clearAIChat() {
    if (!confirm('مسح المحادثة والبدء من جديد؟')) return;
    
    fetch('/api/ai/chat', {
        method: 'DELETE',
        credentials: 'include'
    })
    .then(function(r) { return r.json(); })
    .then(function() {
        aiState.messages = [];
        aiState.expiresAt = 0;
        renderAIMessages();
        document.getElementById('aiTimerBar').classList.add('hidden');
        showToast('✓ محادثة جديدة');
    })
    .catch(function(err) { console.error(err); });
}

/* -- مؤقت الحذف -- */
function startAITimer() {
    if (aiState.timerInterval) {
        clearInterval(aiState.timerInterval);
    }
    
    var timerBar = document.getElementById('aiTimerBar');
    var timerText = document.getElementById('aiTimerText');
    
    if (!timerBar || !timerText) return;
    
    timerBar.classList.remove('hidden');
    
    function update() {
        var remaining = Math.max(0, aiState.expiresAt - Date.now());
        
        if (remaining <= 0) {
            clearInterval(aiState.timerInterval);
            aiState.timerInterval = null;
            timerBar.classList.add('hidden');
            aiState.messages = [];
            renderAIMessages();
            return;
        }
        
        var mins = Math.floor(remaining / 60000);
        var secs = Math.floor((remaining % 60000) / 1000);
        timerText.textContent = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
    }
    
    update();
    aiState.timerInterval = setInterval(update, 1000);
}

/* -- إغلاق بـ Escape -- */
document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        var modal = document.getElementById('aiModal');
        if (modal && !modal.classList.contains('hidden')) {
            closeAIModal();
        }
    }
});
    /* ============================================================
   جدول الامتحانات (Exams Calendar)
   ============================================================ */

var examsState = {
    view: 'calendar',
    currentMonth: new Date(),
    editingId: null
};

/* -- ضبط العرض -- */
function setExamsView(view) {
    examsState.view = view || 'calendar';
    
    document.querySelectorAll('.exams-view-btn').forEach(function(b) {
        var isActive = b.getAttribute('data-exam-view') === view;
        b.classList.toggle('bg-cyan-500', isActive);
        b.classList.toggle('text-white', isActive);
        b.classList.toggle('text-slate-600', !isActive);
        b.classList.toggle('dark:text-slate-300', !isActive);
    });
    
    var calView = document.getElementById('examsCalendarView');
    var listView = document.getElementById('examsListView');
    
    if (calView) calView.classList.toggle('hidden', view !== 'calendar');
    if (listView) listView.classList.toggle('hidden', view !== 'list');
    
    if (view === 'calendar') {
        renderExamsCalendar();
    } else {
        renderExamsList();
    }
    
    updateExamsBadge();
}

/* -- جلب كل الامتحانات -- */
function getAllExams() {
    var exams = [];
    
    /* من المواد */
    (appState.subjects || []).forEach(function(s) {
        if (!s.examDate) return;
        exams.push({
            id: 'subj_' + s.id,
            title: displayName(s),
            subjectId: s.id,
            date: s.examDate,
            type: 'subject',
            fromSubject: true
        });
    });
    
    /* من الامتحانات المخصصة */
    var custom = (appState.exams || []);
    custom.forEach(function(e) {
        exams.push(e);
    });
    
    /* رتب حسب التاريخ */
    exams.sort(function(a, b) {
        return (a.date || '').localeCompare(b.date || '');
    });
    
    return exams;
}

/* -- عرض كل الامتحانات -- */
function renderExams() {
    if (examsState.view === 'calendar') {
        renderExamsCalendar();
    } else {
        renderExamsList();
    }
    
    updateExamsBadge();
}

/* -- عرض التقويم -- */
function renderExamsCalendar() {
    var grid = document.getElementById('calendarGrid');
    var label = document.getElementById('calendarMonthLabel');
    if (!grid || !label) return;
    
    var year = examsState.currentMonth.getFullYear();
    var month = examsState.currentMonth.getMonth();
    
    var monthNames = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
    label.textContent = monthNames[month] + ' ' + year;
    
    var firstDay = new Date(year, month, 1);
    var lastDay = new Date(year, month + 1, 0);
    var startWeekday = firstDay.getDay();
    var daysInMonth = lastDay.getDate();
    
    var exams = getAllExams();
    var examsByDay = {};
    exams.forEach(function(e) {
        var d = parseLocalDate(e.date);
        if (!d) return;
        if (d.getFullYear() === year && d.getMonth() === month) {
            var day = d.getDate();
            if (!examsByDay[day]) examsByDay[day] = [];
            examsByDay[day].push(e);
        }
    });
    
    grid.innerHTML = '';
    
    /* أيام فارغة قبل الشهر */
    for (var i = 0; i < startWeekday; i++) {
        var empty = document.createElement('div');
        empty.className = 'aspect-square';
        grid.appendChild(empty);
    }
    
    /* أيام الشهر */
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    
    for (var day = 1; day <= daysInMonth; day++) {
        var d = new Date(year, month, day);
        var cell = document.createElement('button');
        cell.className = 'aspect-square rounded-lg flex flex-col items-center justify-center text-xs font-bold transition-all hover:scale-105 relative';
        
        var isToday = d.getTime() === today.getTime();
        var hasExams = examsByDay[day];
        
        if (hasExams) {
            cell.className += ' bg-cyan-500 text-white shadow-md';
            cell.innerHTML = '<span>' + day + '</span>' +
                '<span class="absolute bottom-1 text-[8px] font-black">' + hasExams.length + ' 📝</span>';
            cell.onclick = (function(exams) {
                return function() { showExamsDayDetails(exams); };
            })(hasExams);
        } else if (isToday) {
            cell.className += ' bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-2 border-amber-400';
            cell.textContent = day;
        } else {
            cell.className += ' bg-slate-50 dark:bg-slate-700/40 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700';
            cell.textContent = day;
        }
        
        grid.appendChild(cell);
    }
}

/* -- عرض تفاصيل يوم -- */
function showExamsDayDetails(exams) {
    var text = exams.map(function(e) {
        return '📝 ' + e.title + (e.time ? ' - ' + e.time : '');
    }).join('\n');
    alert(text);
}

/* -- التنقل بين الشهور -- */
function prevMonth() {
    examsState.currentMonth.setMonth(examsState.currentMonth.getMonth() - 1);
    renderExamsCalendar();
}

function nextMonth() {
    examsState.currentMonth.setMonth(examsState.currentMonth.getMonth() + 1);
    renderExamsCalendar();
}

/* -- عرض القائمة -- */
function renderExamsList() {
    var container = document.getElementById('examsListView');
    if (!container) return;
    
    var exams = getAllExams();
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    
    /* فلتر القادمة فقط */
    var upcoming = exams.filter(function(e) {
        var d = parseLocalDate(e.date);
        if (!d) return false;
        d.setHours(0, 0, 0, 0);
        return d >= today;
    });
    
    if (upcoming.length === 0) {
        container.innerHTML = 
    

            '<div class="text-center py-10 bg-white dark:bg-slate-800 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700">' +
                '<i class="fa-solid fa-calendar-check text-4xl text-slate-300 dark:text-slate-600 mb-3"></i>' +
                '<p class="font-bold text-slate-700 dark:text-slate-300">لا امتحانات قادمة</p>' +
                '<p class="text-xs text-slate-500 dark:text-slate-400 mt-1">أضف امتحانًا جديدًا للبدء</p>' +
            '</div>';
        return;
    }
    
    container.innerHTML = '';
    upcoming.forEach(function(e) {
        var d = parseLocalDate(e.date);
        if (!d) d = new Date();
        d.setHours(0, 0, 0, 0);
        var diff = Math.ceil((d - today) / 86400000);
        
        var urgency = diff === 0 ? 'red' : diff <= 3 ? 'amber' : 'cyan';
        var urgencyText = diff === 0 ? 'اليوم!' : diff === 1 ? 'غدًا' : 'بعد ' + diff + ' يوم';
        
        var card = document.createElement('div');
        card.className = 'bg-white dark:bg-slate-800 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700 p-3';
        card.innerHTML = 
            '<div class="flex items-start gap-3">' +
                '<div class="w-12 h-12 rounded-xl bg-' + urgency + '-100 dark:bg-' + urgency + '-950/60 text-' + urgency + '-600 dark:text-' + urgency + '-400 flex items-center justify-center flex-shrink-0">' +
                    '<i class="fa-solid fa-graduation-cap text-lg"></i>' +
                '</div>' +
                '<div class="flex-1 min-w-0">' +
                    '<div class="flex items-center gap-2 mb-1 flex-wrap">' +
                        '<h4 class="font-bold text-sm text-slate-900 dark:text-white truncate">' + escapeHtml(e.title) + '</h4>' +
                        '<span class="text-[10px] font-black px-2 py-0.5 rounded-md bg-' + urgency + '-100 dark:bg-' + urgency + '-950/60 text-' + urgency + '-700 dark:text-' + urgency + '-300">' + urgencyText + '</span>' +
                    '</div>' +
                    '<p class="text-[11px] text-slate-500 dark:text-slate-400">' +
                        '<i class="fa-regular fa-calendar me-1"></i>' + e.date +
                        (e.time ? ' - ' + e.time : '') +
                    '</p>' +
                '</div>' +
                '<div class="flex items-center gap-1 flex-shrink-0">' +
                    '<button onclick="startExamPrep(\'' + e.id + '\')" title="بدء التحضير" ' +
                        'class="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 flex items-center justify-center transition-colors">' +
                        '<i class="fa-solid fa-play text-xs"></i>' +
                    '</button>' +
                    (!e.fromSubject ? 
                        '<button onclick="deleteExam(\'' + e.id + '\')" title="حذف" ' +
                            'class="w-9 h-9 rounded-lg text-slate-400 hover:bg-red-100 dark:hover:bg-red-900/40 hover:text-red-600 flex items-center justify-center transition-colors">' +
                            '<i class="fa-solid fa-trash-can text-xs"></i>' +
                        '</button>' : '') +
                '</div>' +
            '</div>';
        container.appendChild(card);
    });
}

/* -- بدء التحضير -- */
function startExamPrep(examId) {
    var exam = getAllExams().find(function(e) { return e.id === examId; });
    if (!exam) return;
    
    /* عرض تأكيد */
    if (confirm('هل تريد بدء جلسة تحضير لهذا الامتحان؟\n\nسيُفعّل وضع الامتحان.\n\n' + exam.title)) {
        /* ادخل وضع الامتحان */
        if (typeof enterExamMode === 'function') {
            enterExamMode();
        } else {
            showToast('⚠️ وضع الامتحان غير متاح');
        }
    }
}

/* -- Badge -- */
function updateExamsBadge() {
    var badge = document.getElementById('examsBadge');
    var countText = document.getElementById('examsCountText');
    if (!badge) return;
    
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    
    var upcoming = getAllExams().filter(function(e) {
        var d = parseLocalDate(e.date);
        if (!d) return false;
        d.setHours(0, 0, 0, 0);
        var diff = Math.ceil((d - today) / 86400000);
        return diff >= 0 && diff <= 7;
    });
    
    if (upcoming.length > 0) {
        badge.textContent = upcoming.length;
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }
    
    var total = getAllExams().filter(function(e) {
        var d = parseLocalDate(e.date);
        if (!d) return false;
        d.setHours(0, 0, 0, 0);
        return d >= today;
    }).length;
    
    if (countText) countText.textContent = total + ' امتحان قادم';
}

/* -- فتح نافذة إضافة -- */
function openAddExamModal() {
    examsState.editingId = null;
    document.getElementById('addExamModalTitle').innerHTML = 
        '<i class="fa-solid fa-calendar-plus text-cyan-500 me-2"></i><span>امتحان جديد</span>';
    document.getElementById('examTitleInput').value = '';
    document.getElementById('examDateInput').value = '';
    document.getElementById('examTimeInput').value = '';
    document.getElementById('examTypeInput').value = 'control1';
    document.getElementById('addExamError').classList.add('hidden');
    
    /* ملء قائمة المواد */
    var sel = document.getElementById('examSubjectSelect');
    sel.innerHTML = '<option value="">— بدون مادة —</option>';
    (appState.subjects || []).forEach(function(s) {
        var o = document.createElement('option');
        o.value = s.id;
        o.textContent = displayName(s);
        sel.appendChild(o);
    });
    
    document.getElementById('addExamModal').classList.remove('hidden');
}

function closeAddExamModal() {
    document.getElementById('addExamModal').classList.add('hidden');
}

/* -- حفظ امتحان -- */
function saveExam(e) {
    e.preventDefault();
    
    var title = document.getElementById('examTitleInput').value.trim();
    var date = document.getElementById('examDateInput').value;
    var time = document.getElementById('examTimeInput').value;
    var type = document.getElementById('examTypeInput').value;
    var subjectId = document.getElementById('examSubjectSelect').value;
    
    var err = document.getElementById('addExamError');
    err.classList.add('hidden');
    
    if (!title || !date) {
        err.textContent = 'املأ العنوان والتاريخ';
        err.classList.remove('hidden');
        return;
    }
    
    if (!appState.exams) appState.exams = [];
    
    if (examsState.editingId) {
        var ex = appState.exams.find(function(x) { return x.id === examsState.editingId; });
        if (ex) {
            ex.title = title;
            ex.date = date;
            ex.time = time;
            ex.type = type;
            ex.subjectId = subjectId;
        }
    } else {
        appState.exams.push({
            id: 'exam_' + Date.now(),
            title: title,
            date: date,
            time: time,
            type: type,
            subjectId: subjectId,
            fromSubject: false
        });
    }
    
    closeAddExamModal();
    renderExams();
    saveState();
    showToast('✓ تم حفظ الامتحان');
}

/* -- حذف امتحان -- */
function deleteExam(id) {
    if (!confirm('حذف هذا الامتحان؟')) return;
    appState.exams = (appState.exams || []).filter(function(x) { return x.id !== id; });
    renderExams();
    saveState();
    showToast('🗑️ تم الحذف');
}

/* -- دمج مع switchTab -- */
var _origSwitchTabForExams = switchTab;
switchTab = function(tab) {
    _origSwitchTabForExams(tab);
    if (tab === 'exams') {
        setTimeout(function() {
            examsState.view = examsState.view || 'calendar';
            setExamsView(examsState.view);
        }, 200);
    }
};

/* -- دمج مع loadUserData (تحميل الامتحانات) -- */
var _origLoadUserDataForExams = loadUserData;
loadUserData = function() {
    _origLoadUserDataForExams();
    setTimeout(function() {
        if (appState.exams === undefined) appState.exams = [];
        updateExamsBadge();
    }, 500);
};
    /* ============================================================
   الإحصائيات المتقدمة (Advanced Stats)
   ============================================================ */

var statsState = {
    period: 30,
    progressChart: null,
    barChart: null
};

/* -- ضبط الفترة -- */
function setStatsPeriod(days) {
    statsState.period = days;
    
    document.querySelectorAll('.stats-period-btn').forEach(function(b) {
        var isActive = b.getAttribute('data-period') == days;
        b.classList.toggle('bg-brand-500', isActive);
        b.classList.toggle('text-white', isActive);
        b.classList.toggle('border-brand-500', isActive);
    });
    
    renderAdvancedStats();
}

/* -- عرض كل الإحصائيات -- */

function renderAdvancedStats() {
    renderProgressLineChart();
    renderSubjectsBarChart();
    renderActivityHeatmap();
    renderStatsKPIs();
}

/* -- الرسم البياني الخطي -- */

function renderProgressLineChart() {
    var ctx = document.getElementById('progressLineChart');
    if (!ctx) return;
    
    /* اجمع النشاط اليومي من CURRENT_STATS.recent */
    var recent = (CURRENT_STATS && CURRENT_STATS.recent) || [];
    
    /* رتب تصاعديًا */
    recent.sort(function(a, b) {
        return (a.day || '').localeCompare(b.day || '');
    });
    
    /* فلتر بالفترة */
    var days = statsState.period === 'all' ? 365 : statsState.period;
    var cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    var cutoffStr = cutoff.toISOString().slice(0, 10);
    
    var filtered = recent.filter(function(r) {
        var day = typeof r.day === 'string' ? r.day.slice(0, 10) : '';
        return day >= cutoffStr;
    });
    
    var noData = document.getElementById('noProgressData');
    
    if (filtered.length === 0) {
        if (statsState.progressChart) {
            statsState.progressChart.destroy();
            statsState.progressChart = null;
        }
        if (noData) noData.classList.remove('hidden');
        return;
    }
    
    if (noData) noData.classList.add('hidden');
    
    var labels = filtered.map(function(r) {
        var d = typeof r.day === 'string' ? r.day.slice(0, 10) : '';
        return d.substring(5); /* MM-DD */
    });
    
    var data = filtered.map(function(r) {
        return r.current_value || 0;
    });
    
    if (statsState.progressChart) {
        statsState.progressChart.destroy();
    }
    
    statsState.progressChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'المهام المنجزة',
                data: data,
                borderColor: '#f97316',
                backgroundColor: 'rgba(249, 115, 22, 0.1)',
                tension: 0.3,
                fill: true,
                pointRadius: 3,
                pointBackgroundColor: '#f97316'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, ticks: { precision: 0 } },
                x: { ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 10 } }
            }
        }
    });
}

/* -- رسم أعمدة المواد -- */

function renderSubjectsBarChart() {
    var ctx = document.getElementById('subjectsBarChart');
    if (!ctx) return;
    
    var subjects = appState.subjects || [];
    var labels = [];
    var data = [];
    var colors = [];
    
    subjects.forEach(function(s) {
        var total = 0, done = 0;
        if (s.sections) {
            s.sections.forEach(function(sec) {
                sec.items.forEach(function(it) { total++; if (it.checked) done++; });
            });
        } else if (s.items) {
            s.items.forEach(function(it) { total++; if (it.checked) done++; });
        }
        if (total === 0) return;
        
        labels.push(displayName(s));
        data.push(Math.round((done / total) * 100));
        
        var pct = (done / total) * 100;
        if (pct >= 70) colors.push('#10b981');
        else if (pct >= 40) colors.push('#f59e0b');
        else colors.push('#ef4444');
    });
    
    if (statsState.barChart) statsState.barChart.destroy();
    
    statsState.barChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'نسبة الإنجاز %',
                data: data,
                backgroundColor: colors,
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                y: { beginAtZero: true, max: 100, ticks: { callback: function(v) { return v + '%'; } } },
                x: { ticks: { maxRotation: 45, minRotation: 45, autoSkip: false } }
            }
        }
    });
}

/* -- Heatmap -- */

function renderActivityHeatmap() {
    var container = document.getElementById('activityHeatmap');
    if (!container) return;
    
    container.innerHTML = '';
    
    var recent = (CURRENT_STATS && CURRENT_STATS.recent) || [];
    var map = {};
    recent.forEach(function(r) {
        var day = typeof r.day === 'string' ? r.day.slice(0, 10) : '';
        map[day] = r;
    });
    
    /* آخر 30 يوم */
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    
    for (var i = 29; i >= 0; i--) {
        var d = new Date(today);
        d.setDate(d.getDate() - i);
        var dayStr = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        
        var cell = document.createElement('div');
        cell.className = 'aspect-square rounded-md flex items-center justify-center text-[9px] font-bold cursor-pointer transition-all hover:scale-110';
        cell.title = dayStr;
        
        var r = map[dayStr];
        var value = r ? (r.current_value || 0) : 0;
        var goalMet = r && r.goal_met;
        
        if (goalMet) {
            cell.className += ' bg-emerald-600 text-white';
            cell.innerHTML = '<i class="fa-solid fa-check"></i>';
        } else if (value >= 10) {
            cell.className += ' bg-emerald-800 text-white';
            cell.textContent = value;
        } else if (value >= 5) {
            cell.className += ' bg-emerald-600 text-white';
            cell.textContent = value;
        } else if (value >= 1) {
            cell.className += ' bg-emerald-400 text-white';
            cell.textContent = value;
        } else {
            cell.className += ' bg-slate-100 dark:bg-slate-700 text-slate-400';
            cell.textContent = d.getDate();
        }
        
        container.appendChild(cell);
    }
}

/* -- KPIs -- */

function renderStatsKPIs() {
    var container = document.getElementById('statsKPIs');
    if (!container) return;
    
    /* احسب متوسط الإنجاز اليومي */
    var recent = (CURRENT_STATS && CURRENT_STATS.recent) || [];
    var daysWithActivity = recent.filter(function(r) { return (r.current_value || 0) > 0; }).length;
    var totalTasks = recent.reduce(function(sum, r) { return sum + (r.current_value || 0); }, 0);
    var avgDaily = daysWithActivity > 0 ? Math.round(totalTasks / daysWithActivity) : 0;
    
    /* نسبة الأهداف المحققة */
    var goalsMet = recent.filter(function(r) { return r.goal_met; }).length;
    var goalRate = recent.length > 0 ? Math.round((goalsMet / recent.length) * 100) : 0;
    
    var kpis = [
        { label: 'معدل يومي', value: avgDaily, icon: 'fa-chart-line', color: 'brand' },
        { label: 'أطول Streak', value: (CURRENT_STATS && CURRENT_STATS.longestStreak) || 0, icon: 'fa-medal', color: 'yellow' },
        { label: 'نقاطك', value: (CURRENT_STATS && CURRENT_STATS.points) || 0, icon: 'fa-star', color: 'amber' },
        { label: 'أهداف محققة', value: goalRate + '%', icon: 'fa-bullseye', color: 'emerald' }
    ];
    
    container.innerHTML = '';
    kpis.forEach(function(kpi) {
        var div = document.createElement('div');
        div.className = 'bg-slate-50 dark:bg-slate-700/40 rounded-xl p-3 border border-slate-200 dark:border-slate-600';
        div.innerHTML = 
            '<div class="flex items-center gap-2 mb-1">' +
                '<i class="fa-solid ' + kpi.icon + ' text-' + kpi.color + '-500 text-xs"></i>' +
                '<p class="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">' + kpi.label + '</p>' +
            '</div>' +
            '<p class="text-xl font-black text-slate-900 dark:text-white">' + kpi.value + '</p>';
        container.appendChild(div);
    });
}

/* -- دمج مع switchTab -- */

var _origSwitchTabForStats = switchTab;
switchTab = function(tab) {
    _origSwitchTabForStats(tab);
    if (tab === 'stats') {
        setTimeout(renderAdvancedStats, 100);
    }
};
    /* ============================================================
   وضع الامتحان (Exam Mode)
   ============================================================ */

var examModeState = {
    active: false,
    startTime: null,
    timerInterval: null,
    clockInterval: null,
    statsInterval: null
};

var EXAM_MODE_MOTIVATIONS = [
    "التركيز العميق هو مفتاح النجاح 🔑",
    "أنت أقوى من المشتتات 💪",
    "25 دقيقة تركيز = ساعة من العمل العادي ⚡",
    "عقلك قادر على أكثر مما تتصور 🧠",
    "النجاح يبدأ من هنا 🚀",
    "لا تفكر في النتيجة — فكّر في الخطوة القادمة 👣",
    "الاستمرارية أهم من الكمال ✨",
    "كل دقيقة تركيز تقربك من هدفك 🎯"
];

function enterExamMode() {
    /* اطلب الوضع الكامل */
    try {
        var el = document.documentElement;
        if (el.requestFullscreen) el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
        else if (el.msRequestFullscreen) el.msRequestFullscreen();
    } catch (e) {}
    
    examModeState.active = true;
    examModeState.startTime = Date.now();
    
    document.getElementById('examModeScreen').classList.remove('hidden');
    document.getElementById('examModeScreen').classList.add('flex');
    
    /* ابدأ المؤقتات */
    updateExamModeClock();
    updateExamModeStats();
    updateExamModeMotivation();
    
    examModeState.timerInterval = setInterval(updateExamModeTimer, 1000);
    examModeState.clockInterval = setInterval(updateExamModeClock, 1000);
    examModeState.statsInterval = setInterval(updateExamModeStats, 30000);
    
    /* منع الإغلاق */
    window.addEventListener('beforeunload', examModeBeforeUnload);
    
    showToast('🎯 وضع الامتحان مُفعّل');
}

function tryExitExamMode() {
    /* عرض الوقت المنقضي */
    var elapsed = Math.floor((Date.now() - examModeState.startTime) / 1000);
    var h = Math.floor(elapsed / 3600);
    var m = Math.floor((elapsed % 3600) / 60);
    var s = elapsed % 60;
    var timeStr = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    
    document.getElementById('examModeElapsed').textContent = timeStr;
    document.getElementById('examModeExitConfirm').classList.remove('hidden');
}

function exitExamMode() {
    examModeState.active = false;
    
    /* أوقف المؤقتات */
    clearInterval(examModeState.timerInterval);
    clearInterval(examModeState.clockInterval);
    clearInterval(examModeState.statsInterval);
    
    document.getElementById('examModeExitConfirm').classList.add('hidden');
    document.getElementById('examModeScreen').classList.add('hidden');
    document.getElementById('examModeScreen').classList.remove('flex');
    
    /* اخرج من Fullscreen */
    try {
        if (document.fullscreenElement) document.exitFullscreen();
    } catch (e) {}
    
    /* أزل منع الإغلاق */
    window.removeEventListener('beforeunload', examModeBeforeUnload);
    
    var elapsed = Math.floor((Date.now() - examModeState.startTime) / 1000);
    var mins = Math.floor(elapsed / 60);
    showToast('👋 خرجت من وضع الامتحان بعد ' + mins + ' دقيقة');
}

function cancelExitExamMode() {
    document.getElementById('examModeExitConfirm').classList.add('hidden');
    showToast('✓ استمر في التركيز!');
}

function examModeBeforeUnload(e) {
    e.preventDefault();
    e.returnValue = 'هل تريد الخروج من وضع الامتحان؟';
    return e.returnValue;
}

function updateExamModeTimer() {
    var elapsed = Math.floor((Date.now() - examModeState.startTime) / 1000);
    var h = Math.floor(elapsed / 3600);
    var m = Math.floor((elapsed % 3600) / 60);
    var s = elapsed % 60;
    document.getElementById('examModeTimer').textContent = 
        String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function updateExamModeClock() {
    var now = new Date();
    var hh = String(now.getHours()).padStart(2, '0');
    var mm = String(now.getMinutes()).padStart(2, '0');
    document.getElementById('examModeClock').textContent = hh + ':' + mm;
}

function updateExamModeStats() {
    /* عدد المواد */
    document.getElementById('examModeSubjects').textContent = appState.subjects ? appState.subjects.length : 0;
   
    /* الأوراق غير المكتملة */
    var pending = 0;
    (appState.subjects || []).forEach(function(s) {
        if (s.sections) {
            s.sections.forEach(function(sec) {
                sec.items.forEach(function(it) { if (!it.checked) pending++; });
            });
        } else if (s.items) {
            s.items.forEach(function(it) { if (!it.checked) pending++; });
        }
    });
    document.getElementById('examModePending').textContent = pending;
    
    /* النقاط */
    document.getElementById('examModePoints').textContent = (CURRENT_STATS && CURRENT_STATS.points) || 0;
}

function updateExamModeMotivation() {
    var idx = Math.floor(Math.random() * EXAM_MODE_MOTIVATIONS.length);
    document.getElementById('examModeMotivation').textContent = '"' + EXAM_MODE_MOTIVATIONS[idx] + '"';
    
    /* تغيير الرسالة كل 5 دقائق */
    setInterval(function() {
        if (!examModeState.active) return;
        var i = Math.floor(Math.random() * EXAM_MODE_MOTIVATIONS.length);
        var el = document.getElementById('examModeMotivation');
        if (el) el.textContent = '"' + EXAM_MODE_MOTIVATIONS[i] + '"';
    }, 300000);
}

/* فتح من داخل التطبيق */
function openFocusModalFromExamMode() {
    tryExitExamMode();
    setTimeout(function() {
        if (typeof openFocusModal === 'function') openFocusModal();
    }, 300);
}
    /* ============================================================
   نظام الإشعارات (Notifications)
   ============================================================ */

var NOTIF_DEFAULTS = {
    enabled: false,
    dailyEnabled: true,
    dailyTime: '18:00',
    examEnabled: true,
    goalEnabled: true,
    lastDailySent: null,
    lastExamSent: {},
    lastGoalSent: null
};

var notifState = {
    timers: {}
};

/* -- فتح/إغلاق النافذة -- */

function openNotificationsModal() {
    if (!appState.notifications) {
        appState.notifications = { ...NOTIF_DEFAULTS };
    }
    
    var n = appState.notifications;
    
    document.getElementById('notifEnabledToggle').checked = !!n.enabled;
    document.getElementById('notifDailyToggle').checked = n.dailyEnabled !== false;
    document.getElementById('notifDailyTime').value = n.dailyTime || '18:00';
    document.getElementById('notifExamToggle').checked = n.examEnabled !== false;
    document.getElementById('notifGoalToggle').checked = n.goalEnabled !== false;
    
    var options = document.getElementById('notifOptions');
    if (n.enabled) options.classList.remove('hidden');
    else options.classList.add('hidden');
    
    /* افحص حالة الإذن */
    if ('Notification' in window && Notification.permission === 'denied') {
        document.getElementById('notifDeniedNotice').classList.remove('hidden');
    } else {
        document.getElementById('notifDeniedNotice').classList.add('hidden');
    }
    
    document.getElementById('notificationsModal').classList.remove('hidden');
}

function closeNotificationsModal() {
    document.getElementById('notificationsModal').classList.add('hidden');
    saveState();
}

/* -- تفعيل/تعطيل -- */

function toggleNotificationsEnabled(enabled) {
    if (!('Notification' in window)) {
        showToast('❌ متصفحك لا يدعم الإشعارات');
        document.getElementById('notifEnabledToggle').checked = false;
        return;
    }
    
    if (enabled) {
        if (Notification.permission === 'granted') {
            if (!appState.notifications) appState.notifications = { ...NOTIF_DEFAULTS };
            appState.notifications.enabled = true;
            document.getElementById('notifOptions').classList.remove('hidden');
            scheduleNotifications();
            saveState();
            showToast('✓ تم تفعيل الإشعارات');
        } else {
            Notification.requestPermission().then(function(permission) {
                if (permission === 'granted') {
                    if (!appState.notifications) appState.notifications = { ...NOTIF_DEFAULTS };
                    appState.notifications.enabled = true;
                    document.getElementById('notifOptions').classList.remove('hidden');
                    scheduleNotifications();
                    saveState();
                    showToast('✓ تم تفعيل الإشعارات');
                } else {
                    document.getElementById('notifEnabledToggle').checked = false;
                    showToast('❌ لم تسمح بالإشعارات');
                }
            });
        }
    } else {
        if (!appState.notifications) appState.notifications = { ...NOTIF_DEFAULTS };
        appState.notifications.enabled = false;
        document.getElementById('notifOptions').classList.add('hidden');
        stopAllNotifTimers();
        saveState();
    }
}

function toggleNotifOption(option, value) {
    if (!appState.notifications) appState.notifications = { ...NOTIF_DEFAULTS };
    if (option === 'daily') appState.notifications.dailyEnabled = value;
    if (option === 'exam') appState.notifications.examEnabled = value;
    if (option === 'goal') appState.notifications.goalEnabled = value;
    scheduleNotifications();
    saveState();
}

function updateNotifTime(time) {
    if (!appState.notifications) appState.notifications = { ...NOTIF_DEFAULTS };
    appState.notifications.dailyTime = time;
    scheduleNotifications();
    saveState();
}

/* -- عرض الإشعار -- */

function showNotification(title, body, tag) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    if (!appState.notifications || !appState.notifications.enabled) return;
    
    try {
        var notif = new Notification(title, {
            body: body,
            icon: '/icon-192.png',
            badge: '/icon-192.png',
            tag: tag || 'study-portal'
        });
        
        notif.onclick = function() {
            window.focus();
            notif.close();
        };
        
        setTimeout(function() { notif.close(); }, 10000);
    } catch (e) {
        console.error('Notification error:', e);
    }
}

/* -- جدولة الإشعارات -- */

function scheduleNotifications() {
    stopAllNotifTimers();
    
    if (!appState.notifications || !appState.notifications.enabled) return;
    
    /* 1. تذكير يومي — يفحص كل دقيقة */
    notifState.timers.daily = setInterval(checkDailyNotification, 60000);
    checkDailyNotification();
    
    /* 2. تذكير امتحان — يفحص كل ساعة */
    notifState.timers.exam = setInterval(checkExamNotifications, 3600000);
    checkExamNotifications();
    
    /* 3. تحذير الهدف — يفحص كل 30 دقيقة */
    notifState.timers.goal = setInterval(checkGoalNotification, 1800000);
    checkGoalNotification();
}

function stopAllNotifTimers() {
    Object.keys(notifState.timers).forEach(function(key) {
        clearInterval(notifState.timers[key]);
    });
    notifState.timers = {};
}

/* -- فحوصات -- */

function checkDailyNotification() {
    var n = appState.notifications;
    if (!n || !n.enabled || !n.dailyEnabled) return;
    
    var now = new Date();
    var todayStr = now.toDateString();
    
    /* تجنّب التكرار */
    if (n.lastDailySent === todayStr) return;
    
    var currentTime = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    var targetTime = n.dailyTime || '18:00';
    
    /* هل حان الوقت؟ */
    if (currentTime >= targetTime) {
        /* احسب عدد الأوراق */
        var total = 0, done = 0;
        appState.subjects.forEach(function(s) {
            if (s.sections) {
                s.sections.forEach(function(sec) {
                    sec.items.forEach(function(it) { total++; if (it.checked) done++; });
                });
            } else if (s.items) {
                s.items.forEach(function(it) { total++; if (it.checked) done++; });
            }
        });
        var remaining = total - done;
        
        if (remaining > 0) {
            showNotification(
                '📚 وقت المراجعة!',
                'لديك ' + remaining + ' ورقة لم تراجعها. ابدأ الآن!',
                'daily-reminder'
            );
        }
        
        n.lastDailySent = todayStr;
        saveState();
    }
}

function checkExamNotifications() {
    var n = appState.notifications;
    if (!n || !n.enabled || !n.examEnabled) return;
    
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    
    if (!n.lastExamSent) n.lastExamSent = {};
    
    appState.subjects.forEach(function(sub) {
        if (!sub.examDate) return;
        
        var examDate = new Date(sub.examDate);
        examDate.setHours(0, 0, 0, 0);
        var diff = Math.ceil((examDate - today) / 86400000);
        
        /* قبل 3 أيام بالضبط */
        if (diff === 3) {
            var examKey = sub.id + '_' + sub.examDate;
            if (n.lastExamSent[examKey]) return;
            
            showNotification(
                '⚠️ امتحان قريب',
                'بقي 3 أيام على امتحان ' + displayName(sub) + '. هل راجعت كل الأوراق؟',
                'exam-' + sub.id
            );
            
            n.lastExamSent[examKey] = Date.now();
        }
    });
    
    saveState();
}

function checkGoalNotification() {
    var n = appState.notifications;
    if (!n || !n.enabled || !n.goalEnabled) return;
    
    var now = new Date();
    var todayStr = now.toDateString();
    
    /* تجنّب التكرار */
    if (n.lastGoalSent === todayStr) return;
    
    /* بعد 20:00 */
    if (now.getHours() < 20) return;
    
    /* هل هناك هدف؟ */
    var progress = CURRENT_STATS.todayProgress;
    if (!progress) return;
    
    /* لم يتحقق؟ */
    if (progress.goal_met) return;
    
    var remaining = (progress.goal_value || 0) - (progress.current_value || 0);
    if (remaining <= 0) return;
    
    showNotification(
        '🔥 هدفك اليومي لم يتحقق!',
        'بقي ' + remaining + ' مهمة. لا تكسر الـ Streak!',
        'goal-reminder'
    );
    
    n.lastGoalSent = todayStr;
    saveState();
}

/* -- زر الاختبار -- */

function testNotification() {
    if (!('Notification' in window)) {
        showToast('❌ متصفحك لا يدعم الإشعارات');
        return;
    }
    
    if (Notification.permission === 'denied') {
        showToast('❌ أنت رفضت الإشعارات — افتح إعدادات المتصفح');
        return;
    }
    
    if (Notification.permission === 'granted') {
        showNotification(
            '🔔 اختبار ناجح',
            'الإشعارات تعمل بشكل صحيح! 🎉',
            'test-' + Date.now()  /* tag فريد لتجنب الاستبدال */
        );
        showToast('✓ تم إرسال الإشعار');
        return;
    }
    
    /* طلب الإذن */
    Notification.requestPermission().then(function(permission) {
        if (permission === 'granted') {
            setTimeout(function() {
                showNotification(
                    '🔔 اختبار ناجح',
                    'الإشعارات تعمل بشكل صحيح! 🎉',
                    'test-' + Date.now()
                );
                showToast('✓ تم تفعيل الإشعارات');
            }, 500);
        } else {
            showToast('❌ لم تسمح بالإشعارات');
        }
    });
}

/* -- دمج مع enterUserApp -- */

var _origEnterUserAppForNotif = enterUserApp;
enterUserApp = function() {
    _origEnterUserAppForNotif();
    
    setTimeout(function() {
        if (appState.notifications && appState.notifications.enabled) {
            scheduleNotifications();
        }
    }, 2000);
};
/* ============================================================
   الجزء 36: القائمة المنسدلة للهاتف (نسخة موحدة ومصلحة)
   ============================================================ */

function toggleMobileMenu() {
    var menu = document.getElementById('mobileMenu');
    if (!menu) {
        console.error('❌ mobileMenu غير موجود');
        return;
    }
    
    if (menu.classList.contains('hidden')) {
        /* فتح القائمة */
        menu.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
        console.log('✓ فتح القائمة');
    } else {
        /* إغلاق القائمة */
        menu.classList.add('hidden');
        document.body.style.overflow = '';
        console.log('✓ إغلاق القائمة');
    }
}

function closeMobileMenu() {
    var menu = document.getElementById('mobileMenu');
    if (menu) menu.classList.add('hidden');
    document.body.style.overflow = '';
}

/* إغلاق القائمة عند النقر خارجها */
document.addEventListener('click', function(e) {
    var menu = document.getElementById('mobileMenu');
    var btn = document.getElementById('mobileMenuBtn');
    
    if (!menu || menu.classList.contains('hidden')) return;
    if (menu.contains(e.target)) return;
    if (btn && btn.contains(e.target)) return;
    
    closeMobileMenu();
});

/* إغلاق القائمة بمفتاح Escape */
document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') closeMobileMenu();
});
/* إغلاق نوافذ الجولة بمفتاح Escape */
document.addEventListener('keydown', function(e) {
    if (e.key !== 'Escape') return;
    
    /* أولوية 1: الإضافة السريعة */
    if (typeof quickAddState !== 'undefined' && quickAddState.active) {
        cancelQuickAdd();
        return;
    }
    
    /* أولوية 2: نوافذ الجولة */
    var skipConfirm = document.getElementById('tutorialSkipConfirm');
    var resetDialog = document.getElementById('tutorialResetDialog');
    
    if (skipConfirm && !skipConfirm.classList.contains('hidden')) {
        cancelSkipTutorial();
    } else if (resetDialog && !resetDialog.classList.contains('hidden')) {
        closeResetTutorialDialog();
    }
});
/* ============================================================
   ربط زر القائمة (احتياطي)
   ============================================================ */
document.addEventListener('DOMContentLoaded', function() {
    setTimeout(function() {
        var btn = document.getElementById('mobileMenuBtn');
        if (btn) {
            /* أزل onclick القديم وأضف مستمع جديد */
            btn.onclick = null;
            btn.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                console.log('🖱️ تم النقر على زر القائمة');
                toggleMobileMenu();
            });
            console.log('✓ تم ربط زر القائمة');
        } else {
            console.error('❌ لم يتم العثور على mobileMenuBtn');
        }
    }, 1500);
});
/* ============================================================
   حفظ واسترجاع الوضع الليلي من السيرفر
   ============================================================ */

/* تعديل toggleDarkMode لحفظها على السيرفر */
var _originalToggleDarkMode = toggleDarkMode;
toggleDarkMode = function() {
    _originalToggleDarkMode();
    /* احفظ على السيرفر */
    if (typeof CURRENT_USER !== 'undefined' && CURRENT_USER) {
        saveState();
    }
    /* احفظ في localStorage كنسخة احتياطية */
    try {
        localStorage.setItem('darkMode', appState.darkMode ? '1' : '0');
    } catch(e) {}
};

/* استرجاع الوضع الليلي عند التحميل */
window.addEventListener('DOMContentLoaded', function() {
    try {
        var saved = localStorage.getItem('darkMode');
        if (saved === '1' && !appState.darkMode) {
            appState.darkMode = true;
            applyTheme();
        }
    } catch(e) {}
    
    /* أغلق القائمة عند النقر خارجها */
    document.addEventListener('click', function(e) {
        var menu = document.getElementById('mobileMenu');
        var toggle = document.getElementById('mobileMenuToggle');
        if (!menu || menu.classList.contains('hidden')) return;
        if (menu.contains(e.target)) return;
        if (toggle && toggle.contains(e.target)) return;
        closeMobileMenu();
    });
});

/* ربط الأزرار داخل القائمة */
var _originalEnterUserAppForMenu = enterUserApp;
enterUserApp = function() {
    _originalEnterUserAppForMenu();
    /* أعد ملء القائمة */
    setTimeout(refreshMobileMenu, 100);
};

function refreshMobileMenu() {
    /* حدّث محتوى القائمة المنسدلة إذا كانت موجودة */
    var menu = document.getElementById('mobileMenu');
    if (!menu) return;
    
    /* يمكن إضافة محتوى ديناميكي هنا إذا لزم الأمر */
}



/* ============================================================
   تسجيل Service Worker (PWA)
   ============================================================ */
if ('serviceWorker' in navigator) {
    window.addEventListener('load', function() {
        navigator.serviceWorker.register('/service-worker.js')
            .then(function(registration) {
                console.log('✓ Service Worker registered:', registration.scope);
            })
            .catch(function(err) {
                console.log('✗ Service Worker registration failed:', err);
            });
    });
}
/* ============================================================
   🏅 نظام الشارات (Badges) — النسخة الكاملة
   ============================================================ */

/* قائمة كل الشارات (44 شارة) */
var BADGES_LIST = [
    /* ════════ المهام الأساسية ════════ */
    { id: 'first_task', name: 'البداية', desc: 'أنجز أول مهمة', icon: 'fa-seedling', color: 'linear-gradient(135deg, #22c55e, #16a34a)', metric: 'papers', target: 1 },
    { id: 'first_paper', name: 'أول ورقة', desc: 'أنهِ ورقة واحدة', icon: 'fa-file-lines', color: 'linear-gradient(135deg, #06b6d4, #0891b2)', metric: 'papers', target: 1 },
    
    /* ════════ الأوراق ════════ */
    { id: 'papers_10', name: 'عشرة', desc: 'أنجز 10 أوراق', icon: 'fa-layer-group', color: 'linear-gradient(135deg, #3b82f6, #2563eb)', metric: 'papers', target: 10 },
    { id: 'papers_50', name: 'خمسون', desc: 'أنجز 50 ورقة', icon: 'fa-book', color: 'linear-gradient(135deg, #8b5cf6, #7c3aed)', metric: 'papers', target: 50 },
    { id: 'papers_100', name: 'مئة', desc: 'أنجز 100 ورقة', icon: 'fa-book-open', color: 'linear-gradient(135deg, #ec4899, #db2777)', metric: 'papers', target: 100 },
    { id: 'papers_500', name: 'خمسمئة', desc: 'أنجز 500 ورقة', icon: 'fa-crown', color: 'linear-gradient(135deg, #f59e0b, #d97706)', metric: 'papers', target: 500 },
    { id: 'papers_1000', name: 'ألف ورقة', desc: 'أنجز 1000 ورقة', icon: 'fa-gem', color: 'linear-gradient(135deg, #facc15, #eab308)', metric: 'papers', target: 1000 },
    
    /* ════════ Streak ════════ */
    { id: 'streak_3', name: '3 أيام', desc: 'حافظ على Streak لـ 3 أيام', icon: 'fa-fire', color: 'linear-gradient(135deg, #f97316, #ea580c)', metric: 'streak', target: 3 },
    { id: 'streak_7', name: 'أسبوع', desc: 'حافظ على Streak لأسبوع', icon: 'fa-fire-flame-curved', color: 'linear-gradient(135deg, #ef4444, #dc2626)', metric: 'streak', target: 7 },
    { id: 'streak_14', name: 'أسبوعان', desc: 'حافظ على Streak لأسبوعين', icon: 'fa-bolt', color: 'linear-gradient(135deg, #f43f5e, #e11d48)', metric: 'streak', target: 14 },
    { id: 'streak_30', name: 'شهر', desc: 'حافظ على Streak لشهر', icon: 'fa-fire-flame-simple', color: 'linear-gradient(135deg, #dc2626, #991b1b)', metric: 'streak', target: 30 },
    { id: 'streak_60', name: 'شهران', desc: 'حافظ على Streak لشهرين', icon: 'fa-meteor', color: 'linear-gradient(135deg, #b91c1c, #7f1d1d)', metric: 'streak', target: 60 },
    { id: 'streak_100', name: 'مئة يوم', desc: 'حافظ على Streak 100 يوم', icon: 'fa-dragon', color: 'linear-gradient(135deg, #7c3aed, #4c1d95)', metric: 'streak', target: 100 },
    { id: 'streak_365', name: 'سنة كاملة', desc: 'حافظ على Streak لسنة', icon: 'fa-infinity', color: 'linear-gradient(135deg, #1e293b, #0f172a)', metric: 'streak', target: 365 },
    
    /* ════════ النقاط ════════ */
    { id: 'points_100', name: '100 نقطة', desc: 'اجمع 100 نقطة', icon: 'fa-star-half-stroke', color: 'linear-gradient(135deg, #fde047, #facc15)', metric: 'points', target: 100 },
    { id: 'points_1000', name: '1000 نقطة', desc: 'اجمع 1000 نقطة', icon: 'fa-star', color: 'linear-gradient(135deg, #fbbf24, #f59e0b)', metric: 'points', target: 1000 },
    { id: 'points_5000', name: '5000 نقطة', desc: 'اجمع 5000 نقطة', icon: 'fa-star-of-life', color: 'linear-gradient(135deg, #f59e0b, #d97706)', metric: 'points', target: 5000 },
    { id: 'points_10000', name: '10000 نقطة', desc: 'اجمع 10000 نقطة', icon: 'fa-sun', color: 'linear-gradient(135deg, #ea580c, #c2410c)', metric: 'points', target: 10000 },
    
    /* ════════ جلسات التركيز ════════ */
    { id: 'focus_first', name: 'أول جلسة', desc: 'أكمل أول جلسة تركيز', icon: 'fa-play-circle', color: 'linear-gradient(135deg, #14b8a6, #0d9488)', metric: 'focus', target: 1 },
    { id: 'focus_10', name: '10 جلسات', desc: 'أكمل 10 جلسات تركيز', icon: 'fa-hourglass-half', color: 'linear-gradient(135deg, #14b8a6, #0d9488)', metric: 'focus', target: 10 },
    { id: 'focus_50', name: '50 جلسة', desc: 'أكمل 50 جلسة تركيز', icon: 'fa-hourglass-end', color: 'linear-gradient(135deg, #0891b2, #155e75)', metric: 'focus', target: 50 },
    { id: 'focus_100', name: '100 جلسة', desc: 'أكمل 100 جلسة تركيز', icon: 'fa-clock', color: 'linear-gradient(135deg, #0e7490, #164e63)', metric: 'focus', target: 100 },
    
    /* ════════ الأيام الكاملة ════════ */
    { id: 'perfect_day', name: 'يوم كامل', desc: 'حقق هدف يوم كامل', icon: 'fa-bullseye', color: 'linear-gradient(135deg, #10b981, #059669)', metric: 'perfectDays', target: 1 },
    { id: 'perfect_week', name: 'أسبوع كامل', desc: 'حقق هدف 7 أيام', icon: 'fa-calendar-check', color: 'linear-gradient(135deg, #059669, #065f46)', metric: 'perfectDays', target: 7 },
    { id: 'perfect_month', name: 'شهر كامل', desc: 'حقق هدف 30 يوم', icon: 'fa-medal', color: 'linear-gradient(135deg, #6366f1, #4f46e5)', metric: 'perfectDays', target: 30 },
    { id: 'perfect_100', name: '100 يوم كامل', desc: 'حقق هدف 100 يوم', icon: 'fa-shield-halved', color: 'linear-gradient(135deg, #4f46e5, #3730a3)', metric: 'perfectDays', target: 100 },
    
    /* ════════ الواجبات ════════ */
    { id: 'hw_first', name: 'أول واجب', desc: 'أنجز أول واجب', icon: 'fa-check', color: 'linear-gradient(135deg, #84cc16, #65a30d)', metric: 'homework', target: 1 },
    { id: 'hw_10', name: '10 واجبات', desc: 'أنجز 10 واجبات', icon: 'fa-clipboard-check', color: 'linear-gradient(135deg, #84cc16, #4d7c0f)', metric: 'homework', target: 10 },
    { id: 'hw_50', name: '50 واجب', desc: 'أنجز 50 واجب', icon: 'fa-clipboard-list', color: 'linear-gradient(135deg, #65a30d, #3f6212)', metric: 'homework', target: 50 },
    { id: 'hw_100', name: '100 واجب', desc: 'أنجز 100 واجب', icon: 'fa-award', color: 'linear-gradient(135deg, #4d7c0f, #365314)', metric: 'homework', target: 100 },
    
    /* ════════ السلاسل ════════ */
    { id: 'series_first', name: 'أول سلسلة', desc: 'أكمل أول سلسلة', icon: 'fa-pen-ruler', color: 'linear-gradient(135deg, #10b981, #14b8a6)', metric: 'series', target: 1 },
    { id: 'series_10', name: '10 سلاسل', desc: 'أكمل 10 سلاسل', icon: 'fa-list-ol', color: 'linear-gradient(135deg, #059669, #0d9488)', metric: 'series', target: 10 },
    { id: 'series_50', name: '50 سلسلة', desc: 'أكمل 50 سلسلة', icon: 'fa-layer-group', color: 'linear-gradient(135deg, #047857, #115e59)', metric: 'series', target: 50 },
    
    /* ════════ الملاحظات ════════ */
    { id: 'notes_10', name: '10 ملاحظات', desc: 'أضف 10 ملاحظات', icon: 'fa-note-sticky', color: 'linear-gradient(135deg, #f59e0b, #ea580c)', metric: 'notes', target: 10 },
    { id: 'notes_50', name: '50 ملاحظة', desc: 'أضف 50 ملاحظة', icon: 'fa-pen-fancy', color: 'linear-gradient(135deg, #d97706, #c2410c)', metric: 'notes', target: 50 },
    
    /* ════════ النتائج ════════ */
    { id: 'results_first', name: 'أول نتيجة', desc: 'سجّل أول نتيجة', icon: 'fa-pen-to-square', color: 'linear-gradient(135deg, #0891b2, #06b6d4)', metric: 'results', target: 1 },
    { id: 'results_10', name: '10 نتائج', desc: 'سجّل 10 نتائج', icon: 'fa-list', color: 'linear-gradient(135deg, #0e7490, #0891b2)', metric: 'results', target: 10 },
    { id: 'results_50', name: '50 نتيجة', desc: 'سجّل 50 نتيجة', icon: 'fa-graduation-cap', color: 'linear-gradient(135deg, #155e75, #0e7490)', metric: 'results', target: 50 },
    { id: 'avg_14', name: 'معدل 14', desc: 'حقق معدل 14/20', icon: 'fa-arrow-trend-up', color: 'linear-gradient(135deg, #22c55e, #16a34a)', metric: 'average', target: 14 },
    { id: 'avg_16', name: 'معدل 16', desc: 'حقق معدل 16/20', icon: 'fa-chart-line', color: 'linear-gradient(135deg, #10b981, #059669)', metric: 'average', target: 16 },
    { id: 'avg_18', name: 'معدل 18', desc: 'حقق معدل 18/20 — امتياز!', icon: 'fa-crown', color: 'linear-gradient(135deg, #fbbf24, #f59e0b)', metric: 'average', target: 18 },
    { id: 'perfect_score', name: 'علامة كاملة', desc: 'احصل على 20/20 في امتحان', icon: 'fa-trophy', color: 'linear-gradient(135deg, #f59e0b, #d97706)', metric: 'perfectScore', target: 1 },
    { id: 'subjects_10_results', name: 'متعدد النجاحات', desc: 'سجّل نتائج في 10 مواد', icon: 'fa-book-atlas', color: 'linear-gradient(135deg, #6366f1, #4f46e5)', metric: 'resultSubjects', target: 10 },
    
    /* ════════ دروس خصوصية ════════ */
    { id: 'tutoring_first', name: 'أول درس', desc: 'أضف أول درس خصوصي', icon: 'fa-chalkboard-user', color: 'linear-gradient(135deg, #ec4899, #db2777)', metric: 'tutoring', target: 1 },
    { id: 'tutoring_10_items', name: '10 تمارين', desc: 'أنجز 10 تمارين تدارك', icon: 'fa-list-check', color: 'linear-gradient(135deg, #db2777, #be185d)', metric: 'tutoringItems', target: 10 }
];

/* حالة الشارات الحالية */
var badgesState = {
    unlocked: {},       /* badge_id → unlocked_at */
    loaded: false
};

/* فتح / إغلاق النافذة */
function openBadgesModal() {
    document.getElementById('badgesModal').classList.remove('hidden');
    loadBadges();
}
function closeBadgesModal() {
    document.getElementById('badgesModal').classList.add('hidden');
}

/* تحميل الشارات من السيرفر */
function loadBadges() {
    fetch('/api/badges', { credentials: 'include', cache: 'no-store' })
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(data) {
            if (!data || !data.ok) return;
            badgesState.unlocked = {};
            (data.badges || []).forEach(function(b) {
                badgesState.unlocked[b.badge_id] = b.unlocked_at;
            });
            badgesState.loaded = true;
            renderBadges();
            updateBadgesCounters();
            if (data.newlyUnlocked && data.newlyUnlocked.length > 0) {
                showBadgeUnlockToast(data.newlyUnlocked);
            }
        })
        .catch(function(err) { console.error('Load badges error:', err); });
}

/* عرض الشارات (مع Progress Ring) */
function renderBadges() {
    var grid = document.getElementById('badgesGrid');
    if (!grid) return;
    grid.innerHTML = '';
    
    BADGES_LIST.forEach(function(badge) {
        var isUnlocked = !!badgesState.unlocked[badge.id];
        var card = document.createElement('div');
        card.className = 'badge-card ' + (isUnlocked ? 'unlocked' : 'locked');
        
        /* احسب التقدم */
        var current = getBadgeCurrentValue(badge.metric);
        var target = badge.target || 1;
        var progress = Math.min(100, Math.round((current / target) * 100));
        if (isUnlocked) progress = 100;
        
        /* دائرة SVG */
        var radius = 30;
        var circumference = 2 * Math.PI * radius;
        var offset = circumference * (1 - progress / 100);
        
        var html = '';
        html += '<div class="badge-ring-wrapper">';
        html += '<svg class="badge-ring-svg" viewBox="0 0 72 72">';
        html += '<circle class="badge-ring-bg" cx="36" cy="36" r="' + radius + '"></circle>';
        html += '<circle class="badge-ring-fill" cx="36" cy="36" r="' + radius + '" ';
        html += 'stroke-dasharray="' + circumference.toFixed(2) + '" ';
        html += 'stroke-dashoffset="' + offset.toFixed(2) + '" ';
        if (isUnlocked) html += 'style="stroke: #22c55e;"';
        html += '></circle>';
        html += '</svg>';
        html += '<div class="badge-ring-inner" style="' + (isUnlocked ? 'background:' + badge.color + ';' : '') + '">';
        html += '<i class="fa-solid ' + badge.icon + '"></i>';
        html += '</div>';
        if (!isUnlocked && target > 1) {
            html += '<div class="badge-progress-text">' + current + '/' + target + '</div>';
        } else if (isUnlocked) {
            html += '<div class="badge-progress-text" style="background: #22c55e;">✓</div>';
        }
        html += '</div>';
        html += '<p class="badge-name">' + badge.name + '</p>';
        html += '<p class="badge-desc">' + badge.desc + '</p>';
        
        card.innerHTML = html;
        grid.appendChild(card);
    });
    
    var unlockedCount = Object.keys(badgesState.unlocked).length;
    var totalCount = BADGES_LIST.length;
    var pct = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;
    var el;
    el = document.getElementById('badgesUnlockedCount'); if (el) el.textContent = unlockedCount;
    el = document.getElementById('badgesTotalCount'); if (el) el.textContent = totalCount;
    el = document.getElementById('badgesProgressBar'); if (el) el.style.width = pct + '%';
    var subtitle = document.getElementById('badgesSubtitle');
    if (subtitle) {
        subtitle.textContent = (unlockedCount === totalCount)
            ? '🏆 ما شاء الله! جمعت كل الشارات!'
            : 'جمعت ' + unlockedCount + ' من ' + totalCount + ' شارة';
    }
}

/* تحديث العدادات */
function updateBadgesCounters() {
    var count = Object.keys(badgesState.unlocked).length;
    var total = BADGES_LIST.length;
    var el;
    el = document.getElementById('badgesCountHeader'); if (el) el.textContent = count;
    el = document.getElementById('mobileBadgesCount'); if (el) el.textContent = count;
    el = document.getElementById('progressBadgesCount'); if (el) el.textContent = count + '/' + total;
}

/* إشعار فتح شارة جديدة */
function showBadgeUnlockToast(badgeIds) {
    badgeIds.forEach(function(badgeId, index) {
        var badge = BADGES_LIST.find(function(b) { return b.id === badgeId; });
        if (!badge) return;
        setTimeout(function() {
            var toast = document.createElement('div');
            toast.className = 'badge-unlock-toast fixed top-4 left-1/2 -translate-x-1/2 z-[500] flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl';
            toast.style.background = badge.color;
            toast.style.color = '#fff';
            toast.style.minWidth = '280px';
            toast.style.maxWidth = '90vw';
            toast.innerHTML = 
                '<div class="w-11 h-11 rounded-full bg-white/25 flex items-center justify-center flex-shrink-0">' +
                    '<i class="fa-solid ' + badge.icon + ' text-white text-lg"></i>' +
                '</div>' +
                '<div class="flex-1 min-w-0">' +
                    '<p class="text-[10px] font-bold uppercase tracking-wider opacity-90">🎉 شارة جديدة!</p>' +
                    '<p class="text-sm font-black truncate">' + badge.name + '</p>' +
                    '<p class="text-[10px] opacity-90 truncate">' + badge.desc + '</p>' +
                '</div>';
            document.body.appendChild(toast);
            setTimeout(function() {
                toast.style.transition = 'opacity 0.4s';
                toast.style.opacity = '0';
                setTimeout(function() { toast.remove(); }, 400);
            }, 4000);
        }, index * 800);
    });
    try { playBadgeSound(); } catch(e) {}
}

/* صوت احتفالي */
function playBadgeSound() {
    try {
        var ctx = new (window.AudioContext || window.webkitAudioContext)();
        [523.25, 659.25, 783.99, 1046.50].forEach(function(freq, i) {
            var osc = ctx.createOscillator(); var gain = ctx.createGain();
            osc.type = 'sine'; osc.frequency.value = freq;
            gain.gain.setValueAtTime(0.15, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(ctx.currentTime + i * 0.1);
            osc.stop(ctx.currentTime + i * 0.1 + 0.3);
        });
    } catch (e) {}
}

/* فحص الشارات بعد أي مهمة */
function refreshBadgesAfterTask() {
    fetch('/api/badges/check', { method: 'POST', credentials: 'include' })
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(data) {
            if (data && data.ok && data.newlyUnlocked && data.newlyUnlocked.length > 0) {
                data.newlyUnlocked.forEach(function(id) { badgesState.unlocked[id] = new Date().toISOString(); });
                showBadgeUnlockToast(data.newlyUnlocked);
                updateBadgesCounters();
            }
        })
        .catch(function(err) { console.error('Refresh badges error:', err); });
}

/* ============================================================
   حساب القيمة الحالية لكل مقياس
   ============================================================ */
function getBadgeCurrentValue(metric) {
    try {
        switch(metric) {
            case 'papers': return getTotalCompletedPapers();
            case 'streak': return CURRENT_STATS.longestStreak || 0;
            case 'points': return CURRENT_STATS.points || 0;
            case 'focus': return (CURRENT_STATS.focusSessions || 0);
            case 'perfectDays': return getPerfectDaysCount();
            case 'homework': return (appState.homework || []).filter(function(h) { return h.completed; }).length;
            case 'series': return getCompletedSeriesCount();
            case 'notes': return (appState.notes || []).length;
            case 'results': return (CURRENT_RESULTS || []).length;
            case 'average': return calculateWeightedAverage(CURRENT_RESULTS || []) || 0;
            case 'perfectScore': return (CURRENT_RESULTS || []).filter(function(r) { return parseFloat(r.score) >= parseFloat(r.max_score); }).length > 0 ? 1 : 0;
            case 'resultSubjects':
                var s = {};
                (CURRENT_RESULTS || []).forEach(function(r) { s[r.subject_id] = true; });
                return Object.keys(s).length;
            case 'tutoring': return (CURRENT_TUTORING || []).length;
            case 'tutoringItems': return (CURRENT_TUTORING || []).reduce(function(sum, t) { return sum + ((t.items || []).filter(function(it) { return it.checked; }).length); }, 0);
            default: return 0;
        }
    } catch(e) { return 0; }
}

function getTotalCompletedPapers() {
    var total = 0;
    (appState.subjects || []).forEach(function(s) {
        if (s.sections) {
            s.sections.forEach(function(sec) { (sec.items || []).forEach(function(it) { if (it.checked) total++; }); });
        } else if (s.items) {
            s.items.forEach(function(it) { if (it.checked) total++; });
        }
    });
    return total;
}

function getPerfectDaysCount() {
    if (!CURRENT_STATS.recent) return 0;
    return CURRENT_STATS.recent.filter(function(r) { return r.goal_met; }).length;
}

function getCompletedSeriesCount() {
    var count = 0;
    (appState.series || []).forEach(function(s) {
        var items = s.items || [];
        if (items.length > 0 && items.every(function(it) { return it.checked; })) count++;
    });
    return count;
}

/* إغلاق بمفتاح Escape */
document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        var modal = document.getElementById('badgesModal');
        if (modal && !modal.classList.contains('hidden')) {
            closeBadgesModal();
        }
    }
});
/* ============================================================
   عجلة الحظ (Wheel of Fortune)
   ============================================================ */

var wheelState = {
    subjectId: null,
    sectionKey: null,
    items: [],
    colors: [],
    isSpinning: false,
    rotation: 0,
    lastResult: null
};

function openWheelOfFortune(subjectId, sectionKey) {
    var arr = getItemsContainer(subjectId, sectionKey);
    if (!arr) {
        showToast('⚠️ لم يُعثر على القسم');
        return;
    }
    
    var pending = arr
        .map(function(item, idx) { return { item: item, idx: idx }; })
        .filter(function(x) { return !x.item.checked; });
    
    var subj = findSubjectById(subjectId);
    var subjName = subj ? displayName(subj) : '—';
    var titleText = subjName;
    if (sectionKey) {
        titleText += ' — ' + (sectionKey === '1' ? 'المراقبة 1' : sectionKey === '2' ? 'المراقبة 2' : 'القسم ' + sectionKey);
    }
    document.getElementById('wheelTitle').textContent = titleText;
    
    if (pending.length === 0) {
        document.getElementById('wheelEmpty').classList.remove('hidden');
        document.getElementById('wheelResult').classList.add('hidden');
        document.getElementById('wheelControls').classList.add('hidden');
        document.getElementById('wheelModal').classList.remove('hidden');
        return;
    }
    
    wheelState.subjectId = subjectId;
    wheelState.sectionKey = sectionKey;
    wheelState.items = pending;
    wheelState.isSpinning = false;
    wheelState.rotation = 0;
    wheelState.lastResult = null;
    
    var PALETTE = [
        '#8b5cf6', '#ec4899', '#f97316', '#10b981', 
        '#06b6d4', '#f59e0b', '#ef4444', '#3b82f6',
        '#84cc16', '#14b8a6', '#a855f7', '#eab308',
        '#f43f5e', '#6366f1', '#22c55e', '#0ea5e9'
    ];
    wheelState.colors = pending.map(function(_, i) { return PALETTE[i % PALETTE.length]; });
    
    document.getElementById('wheelEmpty').classList.add('hidden');
    document.getElementById('wheelResult').classList.add('hidden');
    document.getElementById('wheelControls').classList.remove('hidden');
    
    drawWheel();
    document.getElementById('wheelModal').classList.remove('hidden');
}

function drawWheel() {
    var svg = document.getElementById('wheelSVG');
    if (!svg) return;
    
    var items = wheelState.items;
    var colors = wheelState.colors;
    var n = items.length;
    
    svg.innerHTML = '';
    if (n === 0) return;
    
    var cx = 100, cy = 100, r = 95;
    var anglePer = 360 / n;
    
    items.forEach(function(x, i) {
        var startAngle = (i * anglePer - 90) * Math.PI / 180;
        var endAngle = ((i + 1) * anglePer - 90) * Math.PI / 180;
        
        var x1 = cx + r * Math.cos(startAngle);
        var y1 = cy + r * Math.sin(startAngle);
        var x2 = cx + r * Math.cos(endAngle);
        var y2 = cy + r * Math.sin(endAngle);
        var largeArc = anglePer > 180 ? 1 : 0;
        
        var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', 
            'M ' + cx + ' ' + cy + 
            ' L ' + x1 + ' ' + y1 + 
            ' A ' + r + ' ' + r + ' 0 ' + largeArc + ' 1 ' + x2 + ' ' + y2 + 
            ' Z'
        );
        path.setAttribute('fill', colors[i]);
        path.setAttribute('stroke', 'white');
        path.setAttribute('stroke-width', '0.8');
        svg.appendChild(path);
        
        var midAngle = (startAngle + endAngle) / 2;
        var textR = r * 0.65;
        var tx = cx + textR * Math.cos(midAngle);
        var ty = cy + textR * Math.sin(midAngle);
        
        var text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', tx);
        text.setAttribute('y', ty);
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('dominant-baseline', 'middle');
        text.setAttribute('fill', 'white');
        text.setAttribute('font-size', n > 20 ? '4' : n > 12 ? '6' : '8');
        text.setAttribute('font-weight', '900');
        text.setAttribute('transform', 'rotate(' + ((i * anglePer + anglePer / 2)) + ' ' + tx + ' ' + ty + ')');
        text.textContent = x.item.code;
        svg.appendChild(text);
    });
}

function spinWheel() {
    if (wheelState.isSpinning) return;
    if (wheelState.items.length === 0) return;
    
    wheelState.isSpinning = true;
    
    var spinBtn = document.getElementById('spinBtn');
    spinBtn.disabled = true;
    spinBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i> جاري الدوران...';
    
    var n = wheelState.items.length;
    var resultIdx = Math.floor(Math.random() * n);
    var anglePer = 360 / n;
    
    var targetAngle = 360 - (resultIdx * anglePer + anglePer / 2);
    var fullSpins = 5 + Math.floor(Math.random() * 3);
    var totalRotation = wheelState.rotation + (fullSpins * 360) + targetAngle - (wheelState.rotation % 360);
    
    wheelState.rotation = totalRotation;
    
    var svg = document.getElementById('wheelSVG');
    svg.style.transform = 'rotate(' + totalRotation + 'deg)';
    
    setTimeout(function() {
        wheelState.isSpinning = false;
        wheelState.lastResult = wheelState.items[resultIdx];
        
        document.getElementById('wheelResult').classList.remove('hidden');
        document.getElementById('wheelResultText').textContent = wheelState.lastResult.item.code;
        document.getElementById('wheelResultSub').textContent = 
            (wheelState.lastResult.item.note || 'ورقة رقم ' + (wheelState.lastResult.idx + 1)) + 
            ' — من أصل ' + n + ' ورقة غير منجزة';
        
        spinBtn.disabled = false;
        spinBtn.innerHTML = '<i class="fa-solid fa-rotate me-2"></i> أدر مرة أخرى';
        
        if (navigator.vibrate) navigator.vibrate(50);
        
        showToast('🎉 ' + wheelState.lastResult.item.code);
    }, 5100);
}

function openCalcApp() {
    var packageName = 'advanced.scientific.calculator.calc991.plus';
    var playStoreUrl = 'https://play.google.com/store/apps/details?id=' + packageName + '&pcampaignid=web_share';
    var appStoreUrl = 'https://apps.apple.com/us/app/scientific-calculator-plus-991/id1449106995';
    
    var ua = navigator.userAgent || '';
    var isAndroid = /Android/i.test(ua);
    var isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    
    if (isAndroid) {
        var intentUrl = 'intent://#Intent;scheme=market;package=' + packageName + 
                       ';S.browser_fallback_url=' + encodeURIComponent(playStoreUrl) + ';end';
        try { window.location.href = intentUrl; }
        catch (e) { window.location.href = playStoreUrl; }
        setTimeout(function() {
            if (!document.hidden) window.location.href = playStoreUrl;
        }, 2500);
    } else if (isIOS) {
        var startTime = Date.now();
        window.location.href = 'scientific-calculator-991://';
        setTimeout(function() {
            if (Date.now() - startTime < 2500 && !document.hidden) {
                window.location.href = appStoreUrl;
            }
        }, 2000);
    } else {
        window.open(playStoreUrl, '_blank');
    }
}
/* ============================================================
   🎨 نظام المظهرات (Themes)
   ============================================================ */

function openThemeModal() {
    document.getElementById('themeModal').classList.remove('hidden');
    updateThemeModalUI();
}

function closeThemeModal() {
    document.getElementById('themeModal').classList.add('hidden');
}

function setTheme(theme) {
    appState.theme = theme || 'navy';
    applyThemeColor();
    updateThemeModalUI();
    saveState();
    showToast('✓ تم تغيير المظهر');
    // إغلاق تلقائي بعد 600ms
    setTimeout(closeThemeModal, 600);
}

function applyThemeColor() {
    var theme = appState.theme || 'navy';
    if (theme === 'navy' || theme === 'orange') {
        document.documentElement.removeAttribute('data-theme');
    } else {
        document.documentElement.setAttribute('data-theme', theme);
    }
}

function updateThemeModalUI() {
    var current = appState.theme || 'navy';
    document.querySelectorAll('.theme-option').forEach(function(btn) {
        var t = btn.getAttribute('data-theme');
        var isActive = t === current;
        btn.classList.toggle('border-brand-500', isActive);
        btn.classList.toggle('bg-brand-50', isActive);
        btn.classList.toggle('dark:bg-brand-950/30', isActive);
        btn.classList.toggle('border-transparent', !isActive);
    });
}


function closeWheelModal() {
    document.getElementById('wheelModal').classList.add('hidden');
    
    var svg = document.getElementById('wheelSVG');
    if (svg) {
        svg.style.transition = 'none';
        svg.style.transform = 'rotate(0deg)';
        setTimeout(function() {
            svg.style.transition = 'transform 5s cubic-bezier(0.17, 0.67, 0.12, 0.99)';
        }, 50);
    }
    
    wheelState.isSpinning = false;
    wheelState.rotation = 0;
    wheelState.lastResult = null;
    
    var spinBtn = document.getElementById('spinBtn');
    if (spinBtn) {
        spinBtn.disabled = false;
        spinBtn.innerHTML = '<i class="fa-solid fa-rotate me-2"></i> أدر العجلة';
    }
}

/* ============================================================
   الجزء 34: توزيع الفروض (جدول الفروض)
   ============================================================ */

var EXAM_SCHEDULE = [];
var editingFardId = null;
var AR_MONTHS = ['جانفي','فيفري','مارس','أفريل','ماي','جوان','جويلية','أوت','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

function getFardSubjectName(f) {
    var subs = appState.subjects || [];
    for (var i = 0; i < subs.length; i++) {
        if (String(subs[i].id) === String(f.subject_id)) return displayName(subs[i]);
    }
    return f.subject_name || '—';
}

function loadExamSchedule() {
    fetch('/api/exam-schedule', { credentials: 'include', cache: 'no-store' })
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(data) {
        if (!data || !data.ok) {
            if (data && data.error === 'table_missing' && typeof showToast === 'function') {
                showToast('⚠️ ' + (data.message || 'جدول exam_schedule غير موجود'));
            }
            return;
        }
        EXAM_SCHEDULE = data.schedule || [];
        try { localStorage.setItem('sp_fards', JSON.stringify(EXAM_SCHEDULE)); } catch (e) {}
        renderExamSchedule();
        updateFardsBadge();
        checkFardNotifications();
        if (currentTab === 'extract' && typeof renderExtractPreview === 'function') renderExtractPreview();
    })
    .catch(function(err) {
        console.error('Load exam schedule error:', err);
        /* وضع عدم الاتصال: استخدام آخر نسخة محفوظة + التعديلات المعلّقة */
        var cached = [];
        try { cached = JSON.parse(localStorage.getItem('sp_fards') || '[]'); } catch (e) { cached = []; }
        try { applyPendingFards(cached); } catch (e) {}
        EXAM_SCHEDULE = cached;
        renderExamSchedule();
        updateFardsBadge();
    });
}

/* تذكير المتصفح قبل يوم (يُمنع التكرار عبر appState.notifications.lastExamSent) */
function checkFardNotifications() {
    var n = appState.notifications;
    if (!n || !n.enabled || !n.examEnabled) return;
    var today = new Date(); today.setHours(0, 0, 0, 0);
    if (!n.lastExamSent) n.lastExamSent = {};
    var changed = false;
    EXAM_SCHEDULE.forEach(function(f) {
        var d = parseLocalDate(f.exam_date);
        if (!d) return;
        d.setHours(0, 0, 0, 0);
        var diff = Math.round((d - today) / 86400000);
        if (diff !== 1) return;
        var key = 'fard_' + f.id + '_' + String(f.exam_date).slice(0, 10);
        if (n.lastExamSent[key]) return;
        showNotification(
            '⏰ فرض غداً',
            'غداً: ' + (f.exam_type || 'فرض') + ' في ' + getFardSubjectName(f) + (f.room ? ' — القاعة ' + f.room : ''),
            'fard-' + f.id
        );
        n.lastExamSent[key] = Date.now();
        changed = true;
    });
    if (changed) saveState();
}

function renderExamSchedule() {
    var list = document.getElementById('fardsList');
    var banner = document.getElementById('fardsReminder');
    if (!list) return;
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var upcoming = [], past = [];
    (EXAM_SCHEDULE || []).forEach(function(f) {
        var d = parseLocalDate(f.exam_date);
        if (!d) return;
        d.setHours(0, 0, 0, 0);
        var item = { f: f, d: d, diff: Math.round((d - today) / 86400000) };
        if (item.diff >= 0) upcoming.push(item); else past.push(item);
    });
    upcoming.sort(function(a, b) { return a.d - b.d; });
    past.sort(function(a, b) { return b.d - a.d; });

    /* لافتة التذكير: اليوم أو غداً */
    if (banner) {
        var due = upcoming.filter(function(x) { return x.diff <= 1; });
        if (due.length > 0) {
            banner.classList.remove('hidden');
            banner.innerHTML = due.map(function(x) {
                var f = x.f;
                var when = x.diff === 0 ? 'اليوم' : 'غداً';
                return '<div class="flex items-center gap-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200">' +
                    '<i class="fa-solid fa-bell text-lg flex-shrink-0"></i>' +
                    '<p class="text-xs font-bold leading-relaxed">' +
                        '<span class="font-black">' + when + ':</span> ' +
                        escapeHtml(f.exam_type || 'فرض') + ' — ' + escapeHtml(getFardSubjectName(f)) +
                        (f.time_start ? ' · ' + escapeHtml(f.time_start) + (f.time_end ? ' - ' + escapeHtml(f.time_end) : '') : '') +
                        (f.room ? ' · القاعة ' + escapeHtml(f.room) : '') +
                    '</p>' +
                '</div>';
            }).join('');
        } else {
            banner.classList.add('hidden');
            banner.innerHTML = '';
        }
    }

    if (upcoming.length === 0 && past.length === 0) {
        list.innerHTML =
            '<div class="text-center py-10 bg-white dark:bg-slate-800 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700">' +
                '<i class="fa-solid fa-file-pen text-4xl text-slate-300 dark:text-slate-600 mb-3"></i>' +
                '<p class="font-bold text-slate-700 dark:text-slate-300">لا توجد فروض مسجلة</p>' +
                '<p class="text-xs text-slate-500 dark:text-slate-400 mt-1">أضف فرضاً جديداً للبدء</p>' +
            '</div>';
        return;
    }

    var html = '';
    if (upcoming.length > 0) {
        html += '<h3 class="font-black text-sm text-slate-900 dark:text-white"><i class="fa-solid fa-hourglass-half text-rose-500 me-1"></i> القادمة</h3><div class="space-y-2">';
        upcoming.forEach(function(x) { html += renderFardCard(x); });
        html += '</div>';
    }
    if (past.length > 0) {
        html += '<h3 class="font-black text-sm text-slate-900 dark:text-white mt-4"><i class="fa-solid fa-clock-rotate-left text-slate-400 me-1"></i> المنتهية</h3><div class="space-y-2">';
        past.forEach(function(x) { html += renderFardCard(x); });
        html += '</div>';
    }
    list.innerHTML = html;
}

function renderFardCard(x) {
    var f = x.f;
    var d = x.d;
    var dayNum = d.getDate();
    var monthName = AR_MONTHS[d.getMonth()];
    var isPast = x.diff < 0;
    var whenTxt = isPast ? 'منتهي' : (x.diff === 0 ? 'اليوم!' : (x.diff === 1 ? 'غداً' : 'بعد ' + x.diff + ' يوم'));
    var chip = isPast
        ? 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300'
        : (x.diff <= 1
            ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
            : (x.diff <= 3
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'));
    var timeTxt = '';
    if (f.time_start || f.time_end) timeTxt = (f.time_start || '') + (f.time_end ? ' - ' + f.time_end : '');
    return '<div class="bg-white dark:bg-slate-800 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700 p-3' + (isPast ? ' opacity-70' : '') + '">' +
        '<div class="flex items-start gap-3">' +
            '<div class="w-14 h-14 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex flex-col items-center justify-center flex-shrink-0">' +
                '<span class="text-lg font-black leading-none">' + dayNum + '</span>' +
                '<span class="text-[9px] font-bold">' + monthName + '</span>' +
            '</div>' +
            '<div class="flex-1 min-w-0">' +
                '<div class="flex items-center gap-2 flex-wrap mb-1">' +
                    '<h4 class="font-bold text-sm text-slate-900 dark:text-white truncate">' + escapeHtml(getFardSubjectName(f)) + '</h4>' +
                    '<span class="text-[10px] font-black px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">' + escapeHtml(f.exam_type || 'فرض') + '</span>' +
                    '<span class="text-[10px] font-black px-2 py-0.5 rounded-md ' + chip + '">' + whenTxt + '</span>' +
                '</div>' +
                '<p class="text-[11px] text-slate-500 dark:text-slate-400">' +
                    '<i class="fa-regular fa-calendar me-1"></i>' + escapeHtml(String(f.exam_date).slice(0, 10)) +
                    (timeTxt ? ' <i class="fa-regular fa-clock ms-2 me-1"></i>' + escapeHtml(timeTxt) : '') +
                    (f.room ? ' <i class="fa-solid fa-location-dot ms-2 me-1"></i>' + escapeHtml(f.room) : '') +
                '</p>' +
                (f.note ? '<p class="text-[11px] text-slate-600 dark:text-slate-300 mt-1">' + escapeHtml(f.note) + '</p>' : '') +
            '</div>' +
            '<div class="flex items-center gap-1 flex-shrink-0">' +
                '<button onclick="openFardModal(\'' + f.id + '\')" title="تعديل" class="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-600 flex items-center justify-center"><i class="fa-solid fa-pen text-xs"></i></button>' +
                '<button onclick="deleteFard(\'' + f.id + '\')" title="حذف" class="w-8 h-8 rounded-lg text-slate-400 hover:bg-red-100 dark:hover:bg-red-900/40 hover:text-red-600 flex items-center justify-center"><i class="fa-solid fa-trash-can text-xs"></i></button>' +
            '</div>' +
        '</div>' +
    '</div>';
}

function populateFardSubjects() {
    var sel = document.getElementById('fardSubjectSelect');
    if (!sel) return;
    sel.innerHTML = '';
    (appState.subjects || []).forEach(function(s) {
        var o = document.createElement('option');
        o.value = s.id;
        o.textContent = displayName(s);
        sel.appendChild(o);
    });
}

function openFardModal(id) {
    editingFardId = null;
    populateFardSubjects();
    var f = null;
    if (id != null) {
        f = (EXAM_SCHEDULE || []).find(function(x) { return String(x.id) === String(id); });
        if (!f) return;
        editingFardId = f.id;
    }
    document.getElementById('fardModalTitle').textContent = f ? 'تعديل الفرض' : 'فرض جديد';
    var firstSub = (appState.subjects && appState.subjects.length > 0) ? appState.subjects[0] : null;
    document.getElementById('fardSubjectSelect').value = f ? String(f.subject_id || '') : (firstSub ? String(firstSub.id) : '');
    document.getElementById('fardTypeSelect').value = f ? (f.exam_type || 'فرض 1') : 'فرض 1';
    document.getElementById('fardDateInput').value = f ? String(f.exam_date).slice(0, 10) : toDateString(new Date());
    document.getElementById('fardStartInput').value = f ? (f.time_start || '') : '';
    document.getElementById('fardEndInput').value = f ? (f.time_end || '') : '';
    document.getElementById('fardRoomInput').value = f ? (f.room || '') : '';
    document.getElementById('fardNoteInput').value = f ? (f.note || '') : '';
    document.getElementById('fardError').classList.add('hidden');
    document.getElementById('fardModal').classList.remove('hidden');
}

function closeFardModal() {
    document.getElementById('fardModal').classList.add('hidden');
    editingFardId = null;
}

function submitFard(e) {
    e.preventDefault();
    var err = document.getElementById('fardError');
    var btn = document.getElementById('fardSubmitBtn');
    err.classList.add('hidden');
    var subjectId = document.getElementById('fardSubjectSelect').value;
    var subjectName = '';
    (appState.subjects || []).forEach(function(s) {
        if (String(s.id) === String(subjectId)) subjectName = displayName(s);
    });
    var body = {
        subjectId: subjectId,
        subjectName: subjectName,
        examType: document.getElementById('fardTypeSelect').value,
        examDate: document.getElementById('fardDateInput').value,
        timeStart: document.getElementById('fardStartInput').value,
        timeEnd: document.getElementById('fardEndInput').value,
        room: document.getElementById('fardRoomInput').value.trim(),
        note: document.getElementById('fardNoteInput').value.trim()
    };
    if (!body.examDate) {
        err.textContent = 'حدد التاريخ';
        err.classList.remove('hidden');
        return;
    }
    if (body.timeStart && body.timeEnd && body.timeStart >= body.timeEnd) {
        err.textContent = 'وقت البداية يجب أن يكون قبل النهاية';
        err.classList.remove('hidden');
        return;
    }
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner loading"></i>';
    var url = editingFardId ? '/api/exam-schedule/' + editingFardId : '/api/exam-schedule';
    var method = editingFardId ? 'PUT' : 'POST';
    fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body)
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        btn.disabled = false;
        btn.innerHTML = 'حفظ';
        if (!data || !data.ok) {
            err.textContent = (data && data.message) || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        closeFardModal();
        loadExamSchedule();
        if (typeof showToast === 'function') showToast('✓ تم حفظ الفرض');
    })
    .catch(function() {
        btn.disabled = false;
        btn.innerHTML = 'حفظ';
        /* انقطاع الاتصال: حفظ محلي وإرسال لاحقاً */
        var action = { kind: 'fard', method: method, url: url, body: body, tempId: 'tmp_' + Date.now() };
        offlineQueueAdd(action);
        applyFardLocally(action);
        renderExamSchedule();
        updateFardsBadge();
        closeFardModal();
        if (typeof showToast === 'function') showToast('📴 بدون اتصال — سيُرسل الفرض عند عودة الاتصال');
    });
}

function deleteFard(id) {
    if (!confirm('حذف هذا الفرض؟')) return;
    fetch('/api/exam-schedule/' + id, {
        method: 'DELETE',
        credentials: 'include'
    })
    .then(function(r) { return r.json(); })
    .then(function(data) {
        if (data && data.ok) loadExamSchedule();
    })
    .catch(function(err) {
        console.error(err);
        /* انقطاع الاتصال: حذف محلي وإرسال لاحقاً */
        var action = { kind: 'fard', method: 'DELETE', url: '/api/exam-schedule/' + id };
        offlineQueueAdd(action);
        applyFardLocally(action);
        renderExamSchedule();
        updateFardsBadge();
        if (typeof showToast === 'function') showToast('📴 بدون اتصال — سيُحذف الفرض عند عودة الاتصال');
    });
}

function updateFardsBadge() {
    var badge = document.getElementById('fardsBadge');
    var countText = document.getElementById('fardsCountText');
    if (!badge && !countText) return;
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var soon = 0, total = 0;
    (EXAM_SCHEDULE || []).forEach(function(f) {
        var d = parseLocalDate(f.exam_date);
        if (!d) return;
        d.setHours(0, 0, 0, 0);
        var diff = Math.round((d - today) / 86400000);
        if (diff >= 0) {
            total++;
            if (diff <= 1) soon++;
        }
    });
    if (badge) {
        if (soon > 0) { badge.textContent = soon; badge.classList.remove('hidden'); }
        else badge.classList.add('hidden');
    }
    if (countText) countText.textContent = total + ' فرض قادم';
}

/* دمج مع enterUserApp */
var _origEnterUserAppForFards = enterUserApp;
enterUserApp = function() {
    _origEnterUserAppForFards();
    loadExamSchedule();
};

/* ============================================================
   الجزء 35: الاستخراج حسب المدة (تقرير PDF / صورة)
   ============================================================ */
var EXTRACT_SCRIPT_URLS = {
    html2canvas: 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
    jspdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
};
var extractBusy = false;

function loadExtractScript(name) {
    return new Promise(function(resolve, reject) {
        if (name === 'html2canvas' && window.html2canvas) { resolve(); return; }
        if (name === 'jspdf' && window.jspdf && window.jspdf.jsPDF) { resolve(); return; }
        var existing = document.querySelector('script[data-extract-lib="' + name + '"]');
        if (existing) {
            existing.addEventListener('load', function() { resolve(); });
            existing.addEventListener('error', function() { reject(new Error('load_failed')); });
            return;
        }
        var s = document.createElement('script');
        s.src = EXTRACT_SCRIPT_URLS[name];
        s.setAttribute('data-extract-lib', name);
        s.onload = function() { resolve(); };
        s.onerror = function() { reject(new Error('load_failed')); };
        document.head.appendChild(s);
    });
}

function initExtractDates() {
    var f = document.getElementById('extractFrom');
    var t = document.getElementById('extractTo');
    var today = new Date();
    if (f && !f.value) f.value = toDateString(new Date(today.getFullYear(), today.getMonth(), 1));
    if (t && !t.value) t.value = toDateString(today);
}

function formatExtractDate(d) {
    var dt = parseLocalDate(String(d || '').slice(0, 10));
    if (!dt) return String(d || '—');
    return String(dt.getDate()).padStart(2, '0') + '/' + String(dt.getMonth() + 1).padStart(2, '0') + '/' + dt.getFullYear();
}

function extractInRange(dateStr, from, to) {
    var d = String(dateStr || '').slice(0, 10);
    if (!d) return false;
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
}

function extractOpt(id) {
    var el = document.getElementById(id);
    return !!(el && el.checked);
}

function getSubjectProgress(s) {
    var items = [];
    if (s.sections && s.sections.length) {
        s.sections.forEach(function(sec) { items = items.concat(sec.items || []); });
    } else {
        items = s.items || [];
    }
    var done = items.filter(function(it) { return it.checked; }).length;
    return { total: items.length, done: done };
}

function renderExtractPreview() {
    var host = document.getElementById('extractPreview');
    if (!host) return;
    initExtractDates();
    var fromEl = document.getElementById('extractFrom');
    var toEl = document.getElementById('extractTo');
    var from = fromEl ? fromEl.value : '';
    var to = toEl ? toEl.value : '';
    if (from && to && from > to) {
        host.innerHTML = '<div class="extract-error">تاريخ البداية يجب أن يكون قبل تاريخ النهاية.</div>';
        return;
    }
    var optChecklist = extractOpt('extractOptChecklist');
    var optHomework = extractOpt('extractOptHomework');
    var optFards = extractOpt('extractOptFards');
    var optExams = extractOpt('extractOptExams');
    var optResults = extractOpt('extractOptResults');
    if (!optChecklist && !optHomework && !optFards && !optExams && !optResults) {
        host.innerHTML = '<div class="extract-error">اختر محتوى واحداً على الأقل للتصدير.</div>';
        return;
    }

    var isAr = appState.lang === 'ar';
    var dir = isAr ? 'rtl' : 'ltr';
    var studentName = (CURRENT_USER && CURRENT_USER.name) ? CURRENT_USER.name : '';
    var rangeTxt = (from ? formatExtractDate(from) : '…') + ' ← ' + (to ? formatExtractDate(to) : '…');
    var html = '<div class="extract-doc" id="extractDoc" dir="' + dir + '">';
    html += '<div class="ex-head">' +
        '<h1>بوابة المساعد الدراسي — تقرير الفترة</h1>' +
        (studentName ? '<p>الطالب: ' + escapeHtml(studentName) + '</p>' : '') +
        '<p>الفترة: ' + escapeHtml(rangeTxt) + '</p>' +
        '<p>تاريخ الإصدار: ' + formatExtractDate(toDateString(new Date())) + '</p>' +
        '</div>';

    /* 1) حالة المراجعة */
    if (optChecklist) {
        html += '<div class="ex-sec"><h2>حالة المراجعة</h2>';
        var subjects = appState.subjects || [];
        if (subjects.length === 0) {
            html += '<p class="ex-empty">لا توجد مواد.</p>';
        } else {
            var totalItems = 0, totalDone = 0;
            var rows = '';
            subjects.forEach(function(s) {
                var p = getSubjectProgress(s);
                totalItems += p.total;
                totalDone += p.done;
                var pct = p.total > 0 ? Math.round((p.done / p.total) * 100) : 0;
                rows += '<tr><td>' + escapeHtml(displayName(s)) + '</td><td>' + p.done + ' / ' + p.total + '</td>' +
                    '<td><div class="ex-bar"><i style="width:' + pct + '%"></i></div></td><td>' + pct + '%</td></tr>';
            });
            var totalPct = totalItems > 0 ? Math.round((totalDone / totalItems) * 100) : 0;
            html += '<table class="ex-table"><thead><tr><th>المادة</th><th>المنجز</th><th>التقدم</th><th>النسبة</th></tr></thead><tbody>' + rows +
                '<tr><td><strong>المجموع</strong></td><td><strong>' + totalDone + ' / ' + totalItems + '</strong></td>' +
                '<td><div class="ex-bar"><i style="width:' + totalPct + '%"></i></div></td><td><strong>' + totalPct + '%</strong></td></tr></tbody></table>';
        }
        html += '</div>';
    }

    /* 2) الواجبات */
    if (optHomework) {
        html += '<div class="ex-sec"><h2>الواجبات</h2>';
        var hws = (appState.homework || []).filter(function(h) { return extractInRange(h.due, from, to); });
        hws.sort(function(a, b) { return String(a.due || '').localeCompare(String(b.due || '')); });
        if (hws.length === 0) {
            html += '<p class="ex-empty">لا توجد واجبات في هذه الفترة.</p>';
        } else {
            var hRows = '';
            hws.forEach(function(h) {
                var sub = findSubjectById(h.subjectId);
                var subName = sub ? displayName(sub) : '—';
                hRows += '<tr><td>' + formatExtractDate(h.due) + '</td><td>' + escapeHtml(subName) + '</td><td>' + escapeHtml(h.title || '') +
                    (h.details ? '<br><span class="ex-empty">' + escapeHtml(h.details) + '</span>' : '') + '</td><td>' +
                    (h.completed ? 'مكتمل ✓' : 'غير مكتمل') + '</td></tr>';
            });
            html += '<table class="ex-table"><thead><tr><th>الموعد</th><th>المادة</th><th>الواجب</th><th>الحالة</th></tr></thead><tbody>' + hRows + '</tbody></table>';
        }
        html += '</div>';
    }

    /* 3) الفروض */
    if (optFards) {
        html += '<div class="ex-sec"><h2>الفروض</h2>';
        var fards = (EXAM_SCHEDULE || []).filter(function(f) { return extractInRange(f.exam_date, from, to); });
        fards.sort(function(a, b) { return String(a.exam_date || '').localeCompare(String(b.exam_date || '')); });
        if (fards.length === 0) {
            html += '<p class="ex-empty">لا توجد فروض في هذه الفترة.</p>';
        } else {
            var fRows = '';
            fards.forEach(function(f) {
                var t = (f.time_start || '') + (f.time_end ? ' - ' + f.time_end : '');
                fRows += '<tr><td>' + formatExtractDate(f.exam_date) + '</td><td>' + escapeHtml(getFardSubjectName(f)) + '</td><td>' + escapeHtml(f.exam_type || 'فرض') +
                    '</td><td>' + escapeHtml(t || '—') + '</td><td>' + escapeHtml(f.room || '—') + '</td><td>' + escapeHtml(f.note || '') + '</td></tr>';
            });
            html += '<table class="ex-table"><thead><tr><th>التاريخ</th><th>المادة</th><th>النوع</th><th>الوقت</th><th>القاعة</th><th>ملاحظة</th></tr></thead><tbody>' + fRows + '</tbody></table>';
        }
        html += '</div>';
    }

    /* 4) الامتحانات */
    if (optExams) {
        html += '<div class="ex-sec"><h2>الامتحانات</h2>';
        var exs = (typeof getAllExams === 'function' ? getAllExams() : []).filter(function(e) { return extractInRange(e.date, from, to); });
        if (exs.length === 0) {
            html += '<p class="ex-empty">لا توجد امتحانات في هذه الفترة.</p>';
        } else {
            var eRows = '';
            exs.forEach(function(e) {
                eRows += '<tr><td>' + formatExtractDate(e.date) + '</td><td>' + escapeHtml(e.title || '—') + '</td><td>' + escapeHtml(e.time || '—') + '</td></tr>';
            });
            html += '<table class="ex-table"><thead><tr><th>التاريخ</th><th>الامتحان</th><th>الوقت</th></tr></thead><tbody>' + eRows + '</tbody></table>';
        }
        html += '</div>';
    }

    /* 5) النتائج */
    if (optResults) {
        html += '<div class="ex-sec"><h2>النتائج</h2>';
        var res = (CURRENT_RESULTS || []).filter(function(r) { return extractInRange(r.exam_date, from, to); });
        res.sort(function(a, b) { return String(a.exam_date || '').localeCompare(String(b.exam_date || '')); });
        if (res.length === 0) {
            html += '<p class="ex-empty">لا توجد نتائج في هذه الفترة.</p>';
        } else {
            var rRows = '';
            res.forEach(function(r) {
                rRows += '<tr><td>' + formatExtractDate(r.exam_date) + '</td><td>' + escapeHtml(r.subject_name || '—') + '</td><td>' + escapeHtml(r.exam_type || '—') +
                    '</td><td>' + escapeHtml(String(r.score)) + ' / ' + escapeHtml(String(r.max_score)) + '</td><td>' + escapeHtml(r.note || '') + '</td></tr>';
            });
            html += '<table class="ex-table"><thead><tr><th>التاريخ</th><th>المادة</th><th>النوع</th><th>النتيجة</th><th>ملاحظة</th></tr></thead><tbody>' + rRows + '</tbody></table>';
        }
        html += '</div>';
    }

    html += '<div class="ex-foot"><span>Study Portal</span><span>' + escapeHtml(studentName || '') + '</span></div>';
    html += '</div>';
    host.innerHTML = html;
}

function setExtractButtonsBusy(busy) {
    extractBusy = busy;
    ['extractPdfBtn', 'extractImgBtn'].forEach(function(id) {
        var b = document.getElementById(id);
        if (b) b.disabled = busy;
    });
}

function exportExtractImage() {
    if (extractBusy) return;
    var doc = document.getElementById('extractDoc');
    if (!doc) return;
    setExtractButtonsBusy(true);
    if (typeof showToast === 'function') showToast('⏳ جاري إنشاء الصورة...');
    loadExtractScript('html2canvas').then(function() {
        return window.html2canvas(doc, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
    }).then(function(canvas) {
        var a = document.createElement('a');
        a.download = 'study_portal_extract_' + toDateString(new Date()) + '.png';
        a.href = canvas.toDataURL('image/png');
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        if (typeof showToast === 'function') showToast('✓ تم تصدير الصورة');
    }).catch(function(err) {
        console.error('Export image error:', err);
        if (typeof showToast === 'function') showToast('❌ تعذّر إنشاء الصورة. تحقق من اتصالك بالإنترنت.');
    }).then(function() {
        setExtractButtonsBusy(false);
    });
}

function exportExtractPDF() {
    if (extractBusy) return;
    var doc = document.getElementById('extractDoc');
    if (!doc) return;
    setExtractButtonsBusy(true);
    if (typeof showToast === 'function') showToast('⏳ جاري إنشاء PDF...');
    Promise.all([loadExtractScript('html2canvas'), loadExtractScript('jspdf')]).then(function() {
        return window.html2canvas(doc, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
    }).then(function(canvas) {
        var jsPDF = window.jspdf.jsPDF;
        var pdf = new jsPDF('p', 'mm', 'a4');
        var pageW = 190, pageH = 277, margin = 10;
        var pxPerMm = canvas.width / pageW;
        var slicePx = Math.floor(pageH * pxPerMm);
        var pageCount = Math.max(1, Math.ceil(canvas.height / slicePx));
        var temp = document.createElement('canvas');
        var ctx = temp.getContext('2d');
        for (var p = 0; p < pageCount; p++) {
            var srcY = p * slicePx;
            var hPx = Math.min(slicePx, canvas.height - srcY);
            temp.width = canvas.width;
            temp.height = hPx;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, temp.width, temp.height);
            ctx.drawImage(canvas, 0, srcY, canvas.width, hPx, 0, 0, canvas.width, hPx);
            if (p > 0) pdf.addPage();
            pdf.addImage(temp.toDataURL('image/jpeg', 0.95), 'JPEG', margin, margin, pageW, hPx / pxPerMm);
        }
        pdf.save('study_portal_extract_' + toDateString(new Date()) + '.pdf');
        if (typeof showToast === 'function') showToast('✓ تم تصدير PDF');
    }).catch(function(err) {
        console.error('Export PDF error:', err);
        if (typeof showToast === 'function') showToast('❌ تعذّر إنشاء PDF. تحقق من اتصالك بالإنترنت.');
    }).then(function() {
        setExtractButtonsBusy(false);
    });
}

/* ============================================================
   الجزء 36: الطباعة (المرحلة 5)
   ============================================================ */
function buildPrintHeader(title, extra) {
    var studentName = (CURRENT_USER && CURRENT_USER.name) ? CURRENT_USER.name : '';
    var html = '<div class="ex-head"><h1>' + escapeHtml(title) + '</h1>';
    if (studentName) html += '<p>الطالب: ' + escapeHtml(studentName) + '</p>';
    if (extra) html += '<p>' + escapeHtml(extra) + '</p>';
    html += '<p>تاريخ الطباعة: ' + formatExtractDate(toDateString(new Date())) + '</p></div>';
    return html;
}

function performPrintFill(fill) {
    var area = document.getElementById('printArea');
    if (!area) {
        area = document.createElement('div');
        area.id = 'printArea';
        document.body.appendChild(area);
    }
    fill(area);
    document.body.classList.add('print-mode');
    var cleaned = false;
    var cleanup = function() {
        if (cleaned) return;
        cleaned = true;
        document.body.classList.remove('print-mode');
        area.innerHTML = '';
        window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(function() {
        var t0 = Date.now();
        try {
            window.print();
        } catch (e) {
            console.error('Print error:', e);
        }
        /* في المتصفحات التي توقف التنفيذ حتى إغلاق نافذة الطباعة */
        if (Date.now() - t0 > 300) setTimeout(cleanup, 200);
        else setTimeout(cleanup, 60000);
    }, 60);
}

function runPrint(html) {
    var dir = appState.lang === 'ar' ? 'rtl' : 'ltr';
    performPrintFill(function(area) {
        area.innerHTML = '<div class="extract-doc print-doc" dir="' + dir + '">' + html + '</div>';
    });
}

function printTimetable() {
    var week = currentWeekLetter();
    var html = buildPrintHeader('جدول الأوقات', 'الأسبوع: ' + week);
    html += '<div class="ex-sec"><h2>جدول الأوقات — الأسبوع ' + escapeHtml(week) + '</h2>';
    html += '<table class="ex-table"><thead><tr><th>اليوم</th>';
    TIME_COLUMNS.forEach(function(h) { html += '<th>' + escapeHtml(h) + '</th>'; });
    html += '</tr></thead><tbody>';
    DAY_KEYS.forEach(function(day) {
        html += '<tr><td><strong>' + escapeHtml(dayLabel(day)) + '</strong></td>';
        var slots = (appState.timetable[day] || []).filter(function(s) { return s.week === 'AB' || s.week === week; });
        var covered = [];
        for (var z = 0; z < TIME_COLUMNS.length; z++) covered[z] = false;
        for (var i = 0; i < TIME_COLUMNS.length; i++) {
            if (covered[i]) continue;
            var hour = TIME_COLUMNS[i];
            var slot = null;
            for (var k = 0; k < slots.length; k++) if (slots[k].start === hour) { slot = slots[k]; break; }
            if (slot) {
                var endIdx = TIME_COLUMNS.indexOf(slot.end);
                var span = (endIdx > i) ? (endIdx - i) : 1;
                var subj = findSubjectById(slot.subjectId);
                var nm = subj ? displayName(subj) : '—';
                var rm = displayRoom(slot.room);
                html += '<td colspan="' + span + '"><strong>' + escapeHtml(nm) + '</strong><br><span style="font-size:10px;color:#4b5563;">' +
                    escapeHtml(rm) + ' · ' + escapeHtml(slot.start) + '-' + escapeHtml(slot.end) +
                    (slot.week && slot.week !== 'AB' ? ' · ' + escapeHtml(slot.week) : '') + '</span></td>';
                for (var kk = i; kk < i + span; kk++) covered[kk] = true;
            } else {
                html += '<td></td>';
            }
        }
        html += '</tr>';
    });
    html += '</tbody></table></div>';
    runPrint(html);
}

function printExams() {
    var html = buildPrintHeader('جدول الامتحانات والفروض', '');

    /* الامتحانات */
    html += '<div class="ex-sec"><h2>الامتحانات</h2>';
    var exams = (typeof getAllExams === 'function' ? getAllExams() : []);
    if (exams.length === 0) {
        html += '<p class="ex-empty">لا توجد امتحانات مسجلة.</p>';
    } else {
        var eRows = '';
        exams.forEach(function(e) {
            eRows += '<tr><td>' + formatExtractDate(e.date) + '</td><td>' + escapeHtml(e.title || '—') + '</td><td>' + escapeHtml(e.time || '—') + '</td></tr>';
        });
        html += '<table class="ex-table"><thead><tr><th>التاريخ</th><th>الامتحان</th><th>الوقت</th></tr></thead><tbody>' + eRows + '</tbody></table>';
    }
    html += '</div>';

    /* الفروض */
    html += '<div class="ex-sec"><h2>الفروض</h2>';
    var fards = (EXAM_SCHEDULE || []).slice().sort(function(a, b) {
        return String(a.exam_date || '').localeCompare(String(b.exam_date || ''));
    });
    if (fards.length === 0) {
        html += '<p class="ex-empty">لا توجد فروض مسجلة.</p>';
    } else {
        var fRows = '';
        fards.forEach(function(f) {
            var t = (f.time_start || '') + (f.time_end ? ' - ' + f.time_end : '');
            fRows += '<tr><td>' + formatExtractDate(f.exam_date) + '</td><td>' + escapeHtml(getFardSubjectName(f)) + '</td><td>' + escapeHtml(f.exam_type || 'فرض') +
                '</td><td>' + escapeHtml(t || '—') + '</td><td>' + escapeHtml(f.room || '—') + '</td><td>' + escapeHtml(f.note || '') + '</td></tr>';
        });
        html += '<table class="ex-table"><thead><tr><th>التاريخ</th><th>المادة</th><th>النوع</th><th>الوقت</th><th>القاعة</th><th>ملاحظة</th></tr></thead><tbody>' + fRows + '</tbody></table>';
    }
    html += '</div>';

    runPrint(html);
}

function printExtract() {
    var host = document.getElementById('extractPreview');
    if (typeof renderExtractPreview === 'function') renderExtractPreview();
    var doc = host ? host.querySelector('.extract-doc') : null;
    if (!doc) {
        if (typeof showToast === 'function') showToast('⚠️ حدّد الفترة والخيارات أولاً');
        return;
    }
    var clone = doc.cloneNode(true);
    clone.id = 'extractDocPrint';
    performPrintFill(function(area) {
        area.innerHTML = '';
        area.appendChild(clone);
    });
}

/* ============================================================
   الجزء 37: رفع الملفات وعارض المرفقات (المرحلة 6)
   ============================================================ */
var uploadTarget = null;
var pendingHomeworkFile = null;
var pendingNoteFile = null;
var pendingSeriesFile = null;

function triggerUpload(kind, meta) {
    uploadTarget = { kind: kind };
    if (meta) Object.keys(meta).forEach(function(k) { uploadTarget[k] = meta[k]; });
    var input = document.getElementById('globalUploadInput');
    if (!input) return;
    input.value = '';
    input.click();
}

function uploadFileToServer(file) {
    return new Promise(function(resolve, reject) {
        if (!file) { reject(new Error('no_file')); return; }
        if (file.size > 10 * 1024 * 1024) { reject(new Error('file_too_large')); return; }
        var fd = new FormData();
        fd.append('file', file);
        fetch('/api/upload', { method: 'POST', credentials: 'include', body: fd })
        .then(function(r) {
            return r.json().then(function(d) { return { ok: r.ok, data: d }; })
                .catch(function() { return { ok: false, data: {} }; });
        })
        .then(function(res) {
            if (!res.ok || !res.data || !res.data.ok) {
                reject(new Error((res.data && res.data.error) || 'upload_failed'));
                return;
            }
            resolve({
                url: res.data.url,
                publicId: res.data.publicId,
                resourceType: res.data.resourceType,
                format: res.data.format,
                name: file.name,
                bytes: file.size
            });
        })
        .catch(function() { reject(new Error('network')); });
    });
}

function uploadErrorMessage(code) {
    if (code === 'file_too_large') return 'الملف أكبر من 10 ميغابايت';
    if (code === 'unsupported_type') return 'الملف يجب أن يكون صورة أو PDF';
    if (code === 'cloudinary_not_configured') return 'خدمة رفع الملفات غير مهيأة بعد';
    if (code === 'network') return 'تعذر الاتصال بالسيرفر';
    return 'فشل رفع الملف';
}

function onGlobalUploadChange(e) {
    var file = e.target.files && e.target.files[0];
    var target = uploadTarget;
    e.target.value = '';
    if (!file || !target) return;
    if (typeof showToast === 'function') showToast('⏳ جاري رفع الملف...');
    uploadFileToServer(file).then(function(meta) {
        applyUploadedFile(target, meta);
        if (typeof showToast === 'function') showToast('✓ تم رفع الملف');
    }).catch(function(err) {
        console.error('Upload error:', err);
        if (typeof showToast === 'function') showToast('❌ ' + uploadErrorMessage(err && err.message));
    });
}

/* حذف ملف قديم من Cloudinary (أفضل جهد، لا يوقف العملية عند الفشل) */
function deleteCloudFileBestEffort(meta) {
    if (!meta || !meta.publicId) return;
    try {
        fetch('/api/upload?publicId=' + encodeURIComponent(meta.publicId) + '&resourceType=' + encodeURIComponent(meta.resourceType || 'raw'), { method: 'DELETE', credentials: 'include' }).catch(function() {});
    } catch (e) {}
}

function applyUploadedFile(target, meta) {
    if (!target) return;
    if (target.kind === 'hw') {
        var oldHw = pendingHomeworkFile;
        pendingHomeworkFile = meta;
        if (oldHw && oldHw.publicId && oldHw.publicId !== meta.publicId) deleteCloudFileBestEffort(oldHw);
        renderPendingFileUI('hw');
    } else if (target.kind === 'note') {
        var oldNote = pendingNoteFile;
        pendingNoteFile = meta;
        if (oldNote && oldNote.publicId && oldNote.publicId !== meta.publicId) deleteCloudFileBestEffort(oldNote);
        renderPendingFileUI('note');
    } else if (target.kind === 'series') {
        var oldSeries = pendingSeriesFile;
        pendingSeriesFile = meta;
        if (oldSeries && oldSeries.publicId && oldSeries.publicId !== meta.publicId) deleteCloudFileBestEffort(oldSeries);
        renderPendingFileUI('series');
    } else if (target.kind === 'item') {
        var arr = getItemsContainer(target.subjId, target.secKey || null);
        if (arr && arr[target.idx]) {
            var oldItemFile = arr[target.idx].file;
            arr[target.idx].file = meta;
            renderSubjects();
            var itemFileToDelete = (oldItemFile && oldItemFile.publicId && oldItemFile.publicId !== meta.publicId) ? oldItemFile : null;
            saveState().then(function(ok) {
                if (ok && itemFileToDelete) deleteCloudFileBestEffort(itemFileToDelete);
            });
        }
    } else if (target.kind === 'exercise') {
        var item = getCurrentExerciseItem();
        if (item) {
            if (!item.exercises) item.exercises = { label: '', items: [] };
            var oldExFile = item.exercises.file;
            item.exercises.file = meta;
            var exFileToDelete = (oldExFile && oldExFile.publicId && oldExFile.publicId !== meta.publicId) ? oldExFile : null;
            renderExercisesFileArea();
            saveExercisesImmediate().then(function(ok) {
                if (ok && exFileToDelete) deleteCloudFileBestEffort(exFileToDelete);
            });
        }
    }
}

function getPendingFile(kind) {
    if (kind === 'hw') return pendingHomeworkFile;
    if (kind === 'note') return pendingNoteFile;
    if (kind === 'series') return pendingSeriesFile;
    return null;
}

function renderPendingFileUI(kind) {
    var f = getPendingFile(kind);
    var nameEl = document.getElementById(kind + 'FileName');
    var rmEl = document.getElementById(kind + 'FileRemove');
    var rpEl = document.getElementById(kind + 'FileReplace');
    if (nameEl) nameEl.textContent = f ? (f.name || 'مرفق') : '';
    if (rmEl) rmEl.classList.toggle('hidden', !f);
    if (rpEl) rpEl.classList.toggle('hidden', !f);
}

function clearPendingFile(kind) {
    if (kind === 'hw') pendingHomeworkFile = null;
    else if (kind === 'note') pendingNoteFile = null;
    else if (kind === 'series') pendingSeriesFile = null;
    renderPendingFileUI(kind);
}

function renderExercisesFileArea() {
    var area = document.getElementById('exercisesFileArea');
    if (!area) return;
    var item = getCurrentExerciseItem();
    if (!item) { area.innerHTML = ''; return; }
    var f = item.exercises && item.exercises.file;
    var html = '<label class="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-300 mb-1.5"><i class="fa-solid fa-paperclip text-amber-500 me-1"></i>مرفق الورقة (صورة أو PDF)</label><div class="flex items-center gap-2 flex-wrap">';
    if (f) {
        html += '<button onclick="openExerciseFile()" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold"><i class="fa-solid fa-eye"></i>' + escapeHtml(f.name || 'عرض المرفق') + '</button>';
        html += '<button onclick="spOpenSmartExerciseFile()" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 text-[11px] font-bold"><i class="fa-solid fa-wand-magic-sparkles"></i>محتوى ذكي</button>';
        html += '<button onclick="removeExerciseFile()" class="text-[11px] font-bold text-red-500 px-1">إزالة</button>';
        html += '<button onclick="triggerUpload(\'exercise\')" class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-[11px] font-bold"><i class="fa-solid fa-rotate me-1"></i>استبدال</button>';
    } else {
        html += '<button onclick="triggerUpload(\'exercise\')" class="px-2.5 py-1.5 rounded-lg border border-dashed border-amber-400 dark:border-amber-700 text-amber-600 dark:text-amber-400 text-[11px] font-bold"><i class="fa-solid fa-paperclip me-1"></i>إرفاق ملف</button>';
    }
    html += '</div>';
    area.innerHTML = html;
}
function spOpenSmartExerciseFile() {
    var item = getCurrentExerciseItem();
    if (item && item.exercises && item.exercises.file && typeof window.p17OpenAttachment === 'function') window.p17OpenAttachment(item.exercises.file);
}

function openExerciseFile() {
    var item = getCurrentExerciseItem();
    if (item && item.exercises && item.exercises.file) openAttachmentViewer(item.exercises.file, { kind: 'exercise' });
}

function removeExerciseFile() {
    var item = getCurrentExerciseItem();
    if (!item || !item.exercises || !item.exercises.file) return;
    if (!confirm('حذف مرفق الورقة؟')) return;
    var oldEx = item.exercises.file;
    delete item.exercises.file;
    renderExercisesFileArea();
    saveExercisesImmediate().then(function(ok) {
        if (ok) deleteCloudFileBestEffort(oldEx);
    });
}

function fileIsPdf(f) {
    if (!f) return false;
    if (f.format && String(f.format).toLowerCase() === 'pdf') return true;
    return /\.pdf(\?|$)/i.test(String(f.url || '').split('?')[0]);
}

var attachmentContext = null;

function openAttachmentViewer(file, ctx) {
    if (!file || !file.url) return;
    var modal = document.getElementById('attachmentViewerModal');
    var body = document.getElementById('attachmentViewerBody');
    var title = document.getElementById('attachmentViewerTitle');
    var openLink = document.getElementById('attachmentViewerOpen');
    var replaceBtn = document.getElementById('attachmentViewerReplace');
    if (!modal || !body) return;
    attachmentContext = ctx || null;
    window.__spCurrentAttachment = file;
    if (replaceBtn) replaceBtn.classList.toggle('hidden', !attachmentContext);
    if (title) title.textContent = file.name || 'مرفق';
    if (openLink) openLink.href = file.url;
    body.innerHTML = '';
    if (fileIsPdf(file)) {
        var ifr = document.createElement('iframe');
        ifr.src = file.url;
        ifr.title = file.name || 'PDF';
        ifr.className = 'w-full h-[70vh] rounded-lg border-0 bg-white';
        body.appendChild(ifr);
    } else if (file.resourceType === 'image' || /\.(png|jpe?g|gif|webp|bmp|svg)(\?|$)/i.test(String(file.url).split('?')[0])) {
        var img = document.createElement('img');
        img.src = file.url;
        img.alt = file.name || 'مرفق';
        img.className = 'max-w-full max-h-[75vh] rounded-lg object-contain';
        body.appendChild(img);
    } else {
        body.innerHTML = '<div class="text-center p-6"><i class="fa-solid fa-file text-4xl text-slate-400 mb-2"></i><p class="text-xs text-slate-500 dark:text-slate-300">لا يمكن معاينة هذا النوع هنا. استخدم «فتح في نافذة».</p></div>';
    }
    modal.classList.remove('hidden');
}

function closeAttachmentViewer() {
    var modal = document.getElementById('attachmentViewerModal');
    var body = document.getElementById('attachmentViewerBody');
    if (modal) modal.classList.add('hidden');
    if (body) body.innerHTML = '';
    attachmentContext = null;
}

function replaceCurrentAttachment() {
    if (!attachmentContext) return;
    var ctx = attachmentContext;
    closeAttachmentViewer();
    triggerUpload(ctx.kind, ctx);
}

function openHwFile(id) {
    var h = (appState.homework || []).find(function(x) { return x.id === id; });
    if (h && h.file) openAttachmentViewer(h.file, { kind: 'hw' });
}
function openNoteFile(id) {
    var n = (appState.notes || []).find(function(x) { return x.id === id; });
    if (n && n.file) openAttachmentViewer(n.file, { kind: 'note' });
}
function openSeriesFile(id) {
    var s = (appState.series || []).find(function(x) { return x.id === id; });
    if (s && s.file) openAttachmentViewer(s.file, { kind: 'series' });
}
function openItemFile(subjId, sk, idx) {
    var arr = getItemsContainer(subjId, sk || null);
    if (arr && arr[idx] && arr[idx].file) openAttachmentViewer(arr[idx].file, { kind: 'item', subjId: subjId, secKey: sk, idx: idx });
}


/* ============================================================
   الجزء 38: وضع عدم الاتصال (IndexedDB + مؤشر الحالة) — المرحلة 7
   ============================================================ */
var OFFLINE_DB_NAME = 'study-portal-offline';
var OFFLINE_DB_VERSION = 2;
var OFFLINE_STORE = 'snapshots';
var OFFLINE_QUEUE_STORE = 'queue';
var offlinePendingSync = false;
var offlineDbPromise = null;

function offlineOpenDb() {
    if (offlineDbPromise) return offlineDbPromise;
    offlineDbPromise = new Promise(function(resolve, reject) {
        if (!('indexedDB' in window)) { reject(new Error('no_indexeddb')); return; }
        var req = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
        req.onupgradeneeded = function(e) {
            var db = e.target.result;
            if (!db.objectStoreNames.contains(OFFLINE_STORE)) {
                db.createObjectStore(OFFLINE_STORE, { keyPath: 'userId' });
            }
            if (!db.objectStoreNames.contains(OFFLINE_QUEUE_STORE)) {
                db.createObjectStore(OFFLINE_QUEUE_STORE, { keyPath: 'id' });
            }
        };
        req.onsuccess = function() { resolve(req.result); };
        req.onerror = function() { offlineDbPromise = null; reject(req.error || new Error('idb_error')); };
    });
    return offlineDbPromise;
}

function offlineSaveSnapshot(user, pending, body) {
    if (!user || !user.id) return Promise.resolve(false);
    var snap = { userId: user.id, user: user, pending: !!pending, body: body || null, savedAt: Date.now() };
    return offlineOpenDb().then(function(db) {
        return new Promise(function(resolve, reject) {
            var tx = db.transaction(OFFLINE_STORE, 'readwrite');
            tx.objectStore(OFFLINE_STORE).put(snap);
            tx.oncomplete = function() { resolve(true); };
            tx.onerror = function() { reject(tx.error || new Error('idb_tx_error')); };
        });
    }).catch(function(err) {
        console.warn('Offline snapshot save error:', err && err.message);
        return false;
    });
}

function offlineLoadSnapshot(userId) {
    if (!userId) return Promise.resolve(null);
    return offlineOpenDb().then(function(db) {
        return new Promise(function(resolve, reject) {
            var tx = db.transaction(OFFLINE_STORE, 'readonly');
            var req = tx.objectStore(OFFLINE_STORE).get(Number(userId));
            req.onsuccess = function() { resolve(req.result || null); };
            req.onerror = function() { reject(req.error || new Error('idb_get_error')); };
        });
    }).catch(function(err) {
        console.warn('Offline snapshot load error:', err && err.message);
        return null;
    });
}

function offlineBuildSnapUser(body) {
    if (!CURRENT_USER) return null;
    var u = {
        id: CURRENT_USER.id,
        name: body.name,
        avatar: body.avatar,
        grade: body.grade,
        term: body.term,
        examType: body.examType,
        schoolYear: body.schoolYear,
        subjects: body.subjects,
        timetable: body.timetable,
        homework: body.homework,
        preparation: body.preparation,
        prepChecked: body.prepChecked,
        extras: body.extras,
        lang: body.lang,
        darkMode: body.darkMode
    };
    return u;
}

function offlineUpdateIndicator() {
    var el = document.getElementById('offlineIndicator');
    if (!el) return;
    var online = navigator.onLine !== false;
    if (!online) {
        el.className = 'hidden sm:flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800';
        el.innerHTML = '<i class="fa-solid fa-plug-circle-xmark"></i><span>بدون اتصال</span>';
        el.title = 'التعديلات تُحفظ على جهازك وتُرسل عند عودة الاتصال';
    } else if (offlinePendingSync || offlineQueueRead().length > 0) {
        el.className = 'hidden sm:flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800';
        el.innerHTML = '<i class="fa-solid fa-clock-rotate-left"></i><span>في انتظار المزامنة</span>';
        el.title = 'هناك تعديلات لم تُحفظ على السيرفر بعد';
    } else {
        el.className = 'hidden sm:flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800';
        el.innerHTML = '<i class="fa-solid fa-cloud"></i><span>متزامن</span>';
        el.title = 'البيانات محفوظة على السيرفر وعلى الجهاز';
    }
}

window.addEventListener('offline', function() {
    offlineUpdateIndicator();
    if (typeof showToast === 'function') showToast('📴 انقطع الاتصال — سنحفظ تعديلاتك على الجهاز');
});

window.addEventListener('online', function() {
    offlineUpdateIndicator();
    if (CURRENT_USER && (offlinePendingSync || offlineQueueRead().length > 0)) {
        if (typeof showToast === 'function') showToast('🔄 عاد الاتصال — جاري المزامنة...');
        offlineQueueFlush().then(function() {
            return saveState();
        }).then(function(ok) {
            if (ok && typeof showToast === 'function') showToast('✓ تمت المزامنة مع السيرفر');
        });
    }
});

document.addEventListener('DOMContentLoaded', function() {
    offlineUpdateIndicator();
});
if (document.readyState === 'complete' || document.readyState === 'interactive') {
    offlineUpdateIndicator();
}

/* ---- جلسة عدم الاتصال: حفظ الحساب وقائمة الحسابات محلياً ---- */
function offlineCacheAccount() {
    try {
        if (CURRENT_ACCOUNT) localStorage.setItem('sp_account', JSON.stringify(CURRENT_ACCOUNT));
    } catch (e) {}
}

function offlineEnterUserFromSnapshot(userId) {
    return offlineLoadSnapshot(userId).then(function(snap) {
        if (!snap || !snap.user) return false;
        CURRENT_USER = snap.user;
        offlinePendingSync = !!snap.pending;
        try { localStorage.setItem('sp_last_user', JSON.stringify({ userId: snap.user.id, accountId: CURRENT_ACCOUNT && CURRENT_ACCOUNT.id })); } catch (e) {}
        enterUserApp();
        return true;
    });
}

function offlineBootFromCache() {
    var acc = null;
    try { acc = JSON.parse(localStorage.getItem('sp_account') || 'null'); } catch (e) {}
    if (!acc) return false;
    CURRENT_ACCOUNT = acc;
    enterAccountPanel();
    offlineUpdateIndicator();
    var last = null;
    try { last = JSON.parse(localStorage.getItem('sp_last_user') || 'null'); } catch (e) {}
    if (last && last.userId) {
        offlineLoadSnapshot(last.userId).then(function(snap) {
            if (!snap || !snap.user) return;
            CURRENT_USER = snap.user;
            offlinePendingSync = !!snap.pending;
            document.getElementById('usersScreen').classList.add('hidden');
            document.getElementById('app').classList.remove('hidden');
            applyUserData(snap.user);
            offlineUpdateIndicator();
            if (typeof showToast === 'function') showToast('📴 بدون اتصال — نعرض آخر نسخة محفوظة');
        });
    }
    return true;
}

/* ---- طابور عدم الاتصال: إجراءات تُرسل للسيرفر عند عودة الاتصال ---- */
var OFFLINE_QUEUE_KEY = 'sp_offline_queue';

function offlineQueueRead() {
    try { return JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]'); } catch (e) { return []; }
}

function offlineQueueWrite(q) {
    try { localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q)); } catch (e) {}
}

function offlineQueueAdd(action) {
    if (!action.id) action.id = 'q_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    try {
        if (!action.scope && typeof p44GetSession === 'function') {
            var _q = p44GetSession();
            action.scope = _q.scope;
            action.term = _q.term;
        }
    } catch (e) { }
    var q = offlineQueueRead();
    q.push(action);
    offlineQueueWrite(q);
    offlineIdbQueuePut(action);
    offlinePendingSync = true;
    offlineUpdateIndicator();
    offlineRequestBackgroundSync();
}

function offlineQueueFlush() {
    var q = offlineQueueRead();
    if (!q.length) return Promise.resolve(true);
    var action = q[0];
    var opts = { method: action.method, credentials: 'include' };
    if (action.scope) {
        opts.headers = { 'X-SP-Scope': action.scope, 'X-SP-Term': String(action.term || 1) };
    }
    if (action.body) {
        opts.headers = opts.headers || {};
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(action.body);
    }
    var hadFard = false;
    return fetch(action.url, opts).then(function(r) {
        return r.json().catch(function() { return { ok: r.ok }; });
    }).then(function(data) {
        var rest = offlineQueueRead();
        rest.shift();
        offlineQueueWrite(rest);
        if (action.id) offlineIdbQueueDelete(action.id);
        if (action.kind === 'fard') hadFard = true;
        if (rest.length) return offlineQueueFlush();
        offlinePendingSync = false;
        offlineUpdateIndicator();
        if (hadFard && typeof loadExamSchedule === 'function') loadExamSchedule();
        return true;
    }).catch(function() {
        offlineUpdateIndicator();
        offlineRequestBackgroundSync();
        return false;
    });
}

/* ---- المرحلة 8: Background Sync — طابور ومزامنة في الخلفية عبر Service Worker ---- */
var OFFLINE_SYNC_TAG = 'sp-sync-offline';
var OFFLINE_PERIODIC_TAG = 'sp-periodic-sync';

function offlineIdbQueuePut(action) {
    if (!action || !action.id) return Promise.resolve(false);
    return offlineOpenDb().then(function(db) {
        return new Promise(function(resolve) {
            var tx = db.transaction(OFFLINE_QUEUE_STORE, 'readwrite');
            tx.objectStore(OFFLINE_QUEUE_STORE).put(action);
            tx.oncomplete = function() { resolve(true); };
            tx.onerror = function() { resolve(false); };
        });
    }).catch(function() { return false; });
}

function offlineIdbQueueDelete(id) {
    if (!id) return Promise.resolve(false);
    return offlineOpenDb().then(function(db) {
        return new Promise(function(resolve) {
            var tx = db.transaction(OFFLINE_QUEUE_STORE, 'readwrite');
            tx.objectStore(OFFLINE_QUEUE_STORE).delete(id);
            tx.oncomplete = function() { resolve(true); };
            tx.onerror = function() { resolve(false); };
        });
    }).catch(function() { return false; });
}

function offlineIdbQueueAll() {
    return offlineOpenDb().then(function(db) {
        return new Promise(function(resolve) {
            var tx = db.transaction(OFFLINE_QUEUE_STORE, 'readonly');
            var req = tx.objectStore(OFFLINE_QUEUE_STORE).getAll();
            req.onsuccess = function() { resolve(req.result || []); };
            req.onerror = function() { resolve([]); };
        });
    }).catch(function() { return []; });
}

function offlineRequestBackgroundSync() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready.then(function(reg) {
        if (reg.sync && reg.sync.register) {
            return reg.sync.register(OFFLINE_SYNC_TAG).catch(function() {});
        }
        /* متصفح بلا Background Sync: نطلب من الـ SW المحاولة فوراً إن كان هناك اتصال */
        if (navigator.onLine !== false && navigator.serviceWorker.controller) {
            navigator.serviceWorker.controller.postMessage({ type: 'SP_FLUSH_OFFLINE' });
        }
        return null;
    }).catch(function() {});
}

function offlineHandleBackgroundResult(result) {
    offlineIdbQueueAll().then(function(items) {
        /* مزامنة الطابور في localStorage مع النسخة التي أرسلها الـ SW */
        var local = offlineQueueRead();
        var ids = {};
        items.forEach(function(a) { if (a && a.id) ids[a.id] = true; });
        var kept = local.filter(function(a) { return !a || !a.id || ids[a.id]; });
        offlineQueueWrite(kept);
        if (!kept.length && navigator.onLine !== false) offlinePendingSync = false;
        offlineUpdateIndicator();
        if (kept.length) offlineRequestBackgroundSync();
        if (result && (result.queueFlushed > 0 || result.snapshotSynced)) {
            if (typeof loadExamSchedule === 'function') loadExamSchedule();
            if (typeof showToast === 'function') showToast('✓ تمت المزامنة في الخلفية');
        }
    });
}

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', function(event) {
        if (event.data && event.data.type === 'SP_BACKGROUND_SYNC') {
            offlineHandleBackgroundResult(event.data.result || {});
        }
    });
    window.addEventListener('load', function() {
        if (!('serviceWorker' in navigator)) return;
        navigator.serviceWorker.ready.then(function(reg) {
            if (reg.periodicSync && reg.periodicSync.register) {
                reg.periodicSync.register(OFFLINE_PERIODIC_TAG, { minInterval: 15 * 60 * 1000 }).catch(function() {});
            }
            if (reg.sync && reg.sync.register && (offlinePendingSync || offlineQueueRead().length > 0)) {
                reg.sync.register(OFFLINE_SYNC_TAG).catch(function() {});
            }
        }).catch(function() {});
    });
}

function applyFardLocally(action) {
    var b = action.body || {};
    if (action.method === 'POST') {
        if (EXAM_SCHEDULE.some(function(f) { return String(f.id) === String(action.tempId); })) return;
        EXAM_SCHEDULE.push({
            id: action.tempId,
            subject_id: b.subjectId,
            subject_name: b.subjectName,
            exam_type: b.examType,
            exam_date: b.examDate,
            time_start: b.timeStart,
            time_end: b.timeEnd,
            room: b.room,
            note: b.note
        });
    } else if (action.method === 'PUT') {
        var id = String(action.url).split('/').pop();
        EXAM_SCHEDULE.forEach(function(f) {
            if (String(f.id) === id) {
                f.subject_id = b.subjectId;
                f.subject_name = b.subjectName;
                f.exam_type = b.examType;
                f.exam_date = b.examDate;
                f.time_start = b.timeStart;
                f.time_end = b.timeEnd;
                f.room = b.room;
                f.note = b.note;
            }
        });
    } else if (action.method === 'DELETE') {
        var did = String(action.url).split('/').pop();
        EXAM_SCHEDULE = EXAM_SCHEDULE.filter(function(f) { return String(f.id) !== did; });
    }
}

function applyPendingFards(list) {
    var q = offlineQueueRead();
    if (!q.length || !list) return;
    q.forEach(function(action) {
        if (!action || action.kind !== 'fard') return;
        var b = action.body || {};
        if (action.method === 'POST') {
            list.push({
                id: action.tempId || ('tmp_' + Date.now()),
                subject_id: b.subjectId,
                subject_name: b.subjectName,
                exam_type: b.examType,
                exam_date: b.examDate,
                time_start: b.timeStart,
                time_end: b.timeEnd,
                room: b.room,
                note: b.note
            });
        } else if (action.method === 'PUT') {
            var id = String(action.url).split('/').pop();
            list.forEach(function(f) {
                if (String(f.id) === id) {
                    f.subject_id = b.subjectId; f.subject_name = b.subjectName; f.exam_type = b.examType;
                    f.exam_date = b.examDate; f.time_start = b.timeStart; f.time_end = b.timeEnd; f.room = b.room; f.note = b.note;
                }
            });
        } else if (action.method === 'DELETE') {
            var did = String(action.url).split('/').pop();
            for (var i = list.length - 1; i >= 0; i--) {
                if (String(list[i].id) === did) list.splice(i, 1);
            }
        }
    });
}

/* ============================================================
   الجزء 40: المرحلة 11 — الاجتماعية (أصدقاء + تحديات + مجموعات + مسابقات WebSocket)
   ============================================================ */
var socialState = {
    social: null, users: [], user: null,
    ws: null, wsStatus: 'disconnected', pending: [],
    realtime: 'local', ably: null, roomsChannel: null, roomChannel: null, roomChannelCode: null,
    room: null, rooms: [], answered: false,
    chatGroupId: null, chatMessages: [], chatChannel: null,
    timer: null
};

function socialNormLocal(s) {
    s = (s && typeof s === 'object') ? s : {};
    return {
        friends: Array.isArray(s.friends) ? s.friends : [],
        requests: Array.isArray(s.requests) ? s.requests : [],
        sentRequests: Array.isArray(s.sentRequests) ? s.sentRequests : [],
        challenges: Array.isArray(s.challenges) ? s.challenges : [],
        groups: Array.isArray(s.groups) ? s.groups : [],
        quizStats: (s.quizStats && typeof s.quizStats === 'object') ? s.quizStats : { played: 0, wins: 0, bestScore: 0 }
    };
}

function socialApi(url, method, body) {
    return fetch(url, {
        method: method || 'GET',
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined
    }).then(function(r) {
        return r.json().catch(function() { return {}; }).then(function(data) {
            if (!r.ok) {
                var err = new Error(data.message || 'تعذر تنفيذ الطلب');
                err.data = data;
                throw err;
            }
            return data;
        });
    });
}

function loadSocial() {
    if (typeof CURRENT_USER === 'undefined' || !CURRENT_USER) return;
    socialApi('/api/social').then(function(data) {
        socialState.social = socialNormLocal(data.social);
        socialState.users = data.users || [];
        socialState.user = data.user || { id: CURRENT_USER.id, name: CURRENT_USER.name };
        socialState.rooms = data.quizRooms || [];
        socialState.realtime = (data.realtime && data.realtime.provider) || 'local';
        renderSocial();
        socialConnectWS();
        socialWsSend({ type: 'quiz:rooms' });
    }).catch(function(err) {
        showToast('❌ ' + (err.message || 'تعذر تحميل المجتمع'));
    });
}

function renderSocial() {
    var s = socialState.social;
    if (!s) return;
    var st = document.getElementById('socialQuizStats');
    if (st) {
        var qs = s.quizStats || {};
        st.innerHTML = '🎮 مسابقات: <b>' + (qs.played || 0) + '</b> · 🏆 فوز: <b>' + (qs.wins || 0) + '</b> · ⭐ أفضل نتيجة: <b>' + (qs.bestScore || 0) + '</b>';
    }
    renderSocialRequests();
    renderSocialFriends();
    renderChallengeFriends();
    renderChallenges();
    renderGroups();
    renderQuizRooms();
    renderQuizRoom();
    socialSetWsStatus(socialState.wsStatus);
}

/* ---------- الأصدقاء ---------- */
function renderSocialRequests() {
    var box = document.getElementById('socialRequestsList');
    if (!box) return;
    var reqs = (socialState.social && socialState.social.requests) || [];
    if (!reqs.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<p class="text-[10px] font-bold text-amber-600 dark:text-amber-400 mb-1">طلبات صداقة واردة</p>' + reqs.map(function(r) {
        return '<div class="flex items-center justify-between gap-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl px-2.5 py-2 mb-1.5">' +
            '<span class="text-xs font-bold text-slate-800 dark:text-slate-100">' + escapeHtml(r.name) + '</span>' +
            '<span class="flex gap-1">' +
            '<button type="button" onclick="respondFriend(' + Number(r.id) + ', true)" class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold">قبول</button>' +
            '<button type="button" onclick="respondFriend(' + Number(r.id) + ', false)" class="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold">رفض</button>' +
            '</span></div>';
    }).join('');
}

function renderSocialFriends() {
    var box = document.getElementById('socialFriendsList');
    if (!box) return;
    var friends = (socialState.social && socialState.social.friends) || [];
    if (!friends.length) {
        box.innerHTML = '<p class="text-[11px] text-slate-500 dark:text-slate-400">لا أصدقاء بعد. اكتب اسم حساب من نفس الحساب وأرسل طلب صداقة.</p>';
        return;
    }
    box.innerHTML = friends.map(function(f) {
        return '<div class="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-700/40 rounded-xl px-3 py-2">' +
            '<span class="text-xs font-bold text-slate-800 dark:text-slate-100"><i class="fa-solid fa-user-group text-brand-500 me-1"></i>' + escapeHtml(f.name) + '</span>' +
            '<span class="flex gap-1">' +
            '<button type="button" onclick="challengeFriend(' + Number(f.id) + ')" class="px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-bold">تحدَّ</button>' +
            '<button type="button" onclick="removeFriend(' + Number(f.id) + ')" class="px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-[10px] font-bold">حذف</button>' +
            '</span></div>';
    }).join('');
}

function requestFriend() {
    var inp = document.getElementById('friendNameInput');
    var name = inp ? inp.value.trim() : '';
    if (!name) { showToast('اكتب اسم الحساب'); return; }
    socialApi('/api/social/friends/request', 'POST', { name: name }).then(function(data) {
        socialState.social = socialNormLocal(data.social);
        if (inp) inp.value = '';
        renderSocial();
        showToast('✅ ' + (data.message || 'تم إرسال الطلب'));
    }).catch(function(err) { showToast('❌ ' + err.message); });
}

function respondFriend(fromId, accept) {
    socialApi('/api/social/friends/respond', 'POST', { fromId: Number(fromId), accept: !!accept }).then(function(data) {
        socialState.social = socialNormLocal(data.social);
        renderSocial();
        showToast('✅ ' + (data.message || 'تم'));
    }).catch(function(err) { showToast('❌ ' + err.message); });
}

function removeFriend(id) {
    if (!confirm('حذف هذا الصديق؟')) return;
    socialApi('/api/social/friends/' + Number(id), 'DELETE').then(function(data) {
        socialState.social = socialNormLocal(data.social);
        renderSocial();
        showToast('تم حذف الصديق');
    }).catch(function(err) { showToast('❌ ' + err.message); });
}

/* ---------- التحديات ---------- */
function renderChallengeFriends() {
    var sel = document.getElementById('challengeFriendSelect');
    if (!sel) return;
    var friends = (socialState.social && socialState.social.friends) || [];
    if (!friends.length) {
        sel.innerHTML = '<option value="">أضف صديقاً أولاً</option>';
        return;
    }
    sel.innerHTML = friends.map(function(f) {
        return '<option value="' + Number(f.id) + '">' + escapeHtml(f.name) + '</option>';
    }).join('');
}

function challengeFriend(id) {
    var sel = document.getElementById('challengeFriendSelect');
    if (sel) sel.value = String(id);
    var inp = document.getElementById('challengeTitleInput');
    if (inp) {
        try { inp.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
        inp.focus();
    }
    showToast('اكتب عنوان التحدي والعدد المستهدف ثم اضغط «إنشاء التحدي»');
}

function createChallenge() {
    var sel = document.getElementById('challengeFriendSelect');
    var friendId = sel ? parseInt(sel.value, 10) : 0;
    if (!friendId) { showToast('أضف صديقاً أولاً'); return; }
    var titleInp = document.getElementById('challengeTitleInput');
    var targetInp = document.getElementById('challengeTargetInput');
    var title = titleInp ? titleInp.value.trim() : '';
    var target = targetInp ? parseInt(targetInp.value, 10) : 10;
    if (!target || target < 1) { showToast('أدخل عدداً صحيحاً (1 أو أكثر)'); return; }
    socialApi('/api/social/challenges', 'POST', { friendId: friendId, title: title, target: target }).then(function(data) {
        socialState.social = socialNormLocal(data.social);
        if (titleInp) titleInp.value = '';
        renderSocial();
        showToast('⚡ ' + (data.message || 'تم إنشاء التحدي'));
    }).catch(function(err) { showToast('❌ ' + err.message); });
}

function renderChallenges() {
    var box = document.getElementById('socialChallengesList');
    if (!box) return;
    var list = (socialState.social && socialState.social.challenges) || [];
    if (!list.length) {
        box.innerHTML = '<p class="text-[11px] text-slate-500 dark:text-slate-400">لا تحديات بعد.</p>';
        return;
    }
    box.innerHTML = list.map(function(c) {
        var tgt = Math.max(1, parseInt(c.target, 10) || 1);
        var mine = Math.min(100, Math.round(((c.myProgress || 0) / tgt) * 100));
        var opp = Math.min(100, Math.round(((c.oppProgress || 0) / tgt) * 100));
        var badge = c.status === 'won'
            ? '<span class="px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[9px] font-black">فزت 🏆</span>'
            : (c.status === 'lost'
                ? '<span class="px-1.5 py-0.5 rounded-full bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300 text-[9px] font-black">خسرت</span>'
                : '<span class="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 text-[9px] font-black">نشط</span>');
        return '<div class="rounded-xl border border-slate-200 dark:border-slate-700 p-3">' +
            '<div class="flex items-center justify-between gap-2 mb-2">' +
                '<span class="text-xs font-black text-slate-900 dark:text-white">' + escapeHtml(c.title || 'تحدي') + '</span>' + badge +
            '</div>' +
            '<div class="text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1 flex justify-between"><span>أنا: ' + (c.myProgress || 0) + '/' + tgt + '</span><span>' + escapeHtml(c.oppName || 'الخصم') + ': ' + (c.oppProgress || 0) + '/' + tgt + '</span></div>' +
            '<div class="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden mb-1"><div class="h-1.5 bg-brand-600" style="width:' + mine + '%"></div></div>' +
            '<div class="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 overflow-hidden"><div class="h-1.5 bg-amber-500" style="width:' + opp + '%"></div></div>' +
            '<div class="flex gap-1.5 mt-2">' +
                (c.status === 'active' ? '<button type="button" onclick="bumpChallenge(\'' + String(c.id) + '\')" class="px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[10px] font-bold">+1 إنجاز</button>' : '') +
                '<button type="button" onclick="deleteChallenge(\'' + String(c.id) + '\')" class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold">حذف</button>' +
            '</div></div>';
    }).join('');
}

function bumpChallenge(id) {
    socialApi('/api/social/challenges/' + encodeURIComponent(id) + '/progress', 'POST', { delta: 1 }).then(function(data) {
        socialState.social = socialNormLocal(data.social);
        renderSocial();
        if (data.bonus > 0) showToast('🏆 أكملت التحدي! +' + data.bonus + ' نقطة');
        else showToast('✅ +1 إنجاز');
    }).catch(function(err) { showToast('❌ ' + err.message); });
}

function deleteChallenge(id) {
    if (!confirm('حذف هذا التحدي؟')) return;
    socialApi('/api/social/challenges/' + encodeURIComponent(id), 'DELETE').then(function(data) {
        socialState.social = socialNormLocal(data.social);
        renderSocial();
        showToast('حُذف التحدي');
    }).catch(function(err) { showToast('❌ ' + err.message); });
}

/* ---------- المجموعات ---------- */
function renderGroups() {
    var box = document.getElementById('socialGroupsList');
    if (!box) return;
    var groups = (socialState.social && socialState.social.groups) || [];
    if (!groups.length) {
        box.innerHTML = '<p class="text-[11px] text-slate-500 dark:text-slate-400">لا مجموعات بعد. أنشئ مجموعة وشارك كودها مع أصدقائك.</p>';
        return;
    }
    box.innerHTML = groups.map(function(g) {
        return '<div class="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-700/40 rounded-xl px-3 py-2">' +
            '<div class="min-w-0"><p class="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">' + escapeHtml(g.name) + '</p>' +
            '<p class="text-[10px] text-slate-500 dark:text-slate-400">كود: <b class="tracking-wider">' + escapeHtml(g.code || '') + '</b> · ' + ((g.members || []).length) + ' عضو</p></div>' +
            '<span class="flex gap-1 flex-shrink-0">' +
            '<button type="button" onclick="openGroupChat(\'' + String(g.id) + '\')" class="px-2 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold">محادثة</button>' +
            '<button type="button" onclick="showGroupBoard(\'' + String(g.id) + '\')" class="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold">الترتيب</button>' +
            '<button type="button" onclick="leaveGroup(\'' + String(g.id) + '\')" class="px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-[10px] font-bold">مغادرة</button>' +
            '</span></div>';
    }).join('');
}

function createGroup() {
    var inp = document.getElementById('groupNameInput');
    var name = inp ? inp.value.trim() : '';
    if (name.length < 2) { showToast('اسم المجموعة قصير (حرفان على الأقل)'); return; }
    socialApi('/api/social/groups', 'POST', { name: name }).then(function(data) {
        socialState.social = socialNormLocal(data.social);
        if (inp) inp.value = '';
        renderSocial();
        showToast('✅ ' + (data.message || 'تم إنشاء المجموعة'));
    }).catch(function(err) { showToast('❌ ' + err.message); });
}

function joinGroup() {
    var inp = document.getElementById('groupCodeInput');
    var code = inp ? inp.value.trim().toUpperCase() : '';
    if (!code) { showToast('أدخل كود المجموعة'); return; }
    socialApi('/api/social/groups/join', 'POST', { code: code }).then(function(data) {
        socialState.social = socialNormLocal(data.social);
        if (inp) inp.value = '';
        renderSocial();
        showToast('✅ ' + (data.message || 'انضممت للمجموعة'));
    }).catch(function(err) { showToast('❌ ' + err.message); });
}

function leaveGroup(id) {
    if (!confirm('مغادرة هذه المجموعة؟')) return;
    socialApi('/api/social/groups/' + encodeURIComponent(id) + '/leave', 'POST').then(function(data) {
        socialState.social = socialNormLocal(data.social);
        if (String(socialState.chatGroupId) === String(id)) closeGroupChat();
        closeGroupBoard();
        renderSocial();
        showToast('غادرت المجموعة');
    }).catch(function(err) { showToast('❌ ' + err.message); });
}

function showGroupBoard(id) {
    socialApi('/api/social/groups/' + encodeURIComponent(id) + '/leaderboard').then(function(data) {
        var box = document.getElementById('groupBoardBox');
        var title = document.getElementById('groupBoardTitle');
        var list = document.getElementById('groupBoardList');
        if (!box || !title || !list) return;
        title.textContent = 'ترتيب ' + (data.name || 'المجموعة');
        var rows = data.leaderboard || [];
        list.innerHTML = rows.length ? rows.map(function(r, i) {
            var medal = i === 0 ? '🥇' : (i === 1 ? '🥈' : (i === 2 ? '🥉' : ('#' + (i + 1))));
            return '<div class="flex items-center justify-between text-xs font-bold ' + (r.isMe ? 'text-brand-700 dark:text-brand-300' : 'text-slate-700 dark:text-slate-200') + '"><span>' + medal + ' ' + escapeHtml(r.name) + (r.isMe ? ' (أنت)' : '') + '</span><span>' + (r.points || 0) + ' نقطة</span></div>';
        }).join('') : '<p class="text-[11px] text-slate-500">لا أعضاء.</p>';
        box.classList.remove('hidden');
    }).catch(function(err) { showToast('❌ ' + err.message); });
}

function closeGroupBoard() {
    var box = document.getElementById('groupBoardBox');
    if (box) box.classList.add('hidden');
}

/* ---------- محادثة المجموعة: تُحفظ في Postgres وتصل فوراً عبر Ably ---------- */
function openGroupChat(id) {
    var groups = (socialState.social && socialState.social.groups) || [];
    var group = null;
    for (var i = 0; i < groups.length; i++) {
        if (String(groups[i].id) === String(id)) { group = groups[i]; break; }
    }
    if (!group) { showToast('المجموعة غير موجودة'); return; }
    closeGroupBoard();
    socialState.chatGroupId = String(group.id);
    socialState.chatMessages = [];
    var box = document.getElementById('groupChatBox');
    var title = document.getElementById('groupChatTitle');
    if (title) title.textContent = group.name || 'المجموعة';
    var av = document.getElementById('groupChatAvatar');
    if (av) av.textContent = String(group.name || 'م').trim().charAt(0) || 'م';
    var meta = document.getElementById('groupChatMeta');
    if (meta) meta.textContent = ((group.members || []).length) + ' عضو · كود ' + (group.code || '');
    if (box) box.classList.remove('hidden');
    renderGroupChat();
    socialSubscribeGroupChannel(group.id);
    socialApi('/api/social/groups/' + encodeURIComponent(group.id) + '/messages').then(function(data) {
        if (String(socialState.chatGroupId) !== String(group.id)) return;
        socialState.chatMessages = data.messages || [];
        renderGroupChat();
    }).catch(function(err) {
        showToast('❌ ' + (err.message || 'تعذر تحميل الرسائل'));
    });
    setTimeout(function() {
        var inp = document.getElementById('groupChatInput');
        if (inp) inp.focus();
    }, 50);
}

function openGroupChatBoard() {
    if (!socialState.chatGroupId) return;
    showGroupBoard(socialState.chatGroupId);
}

function closeGroupChat() {
    closeGroupBoard();
    if (socialState.chatChannel) {
        try { socialState.chatChannel.unsubscribe(); } catch (e) { /* تجاهل */ }
    }
    socialState.chatChannel = null;
    socialState.chatGroupId = null;
    socialState.chatMessages = [];
    var box = document.getElementById('groupChatBox');
    if (box) box.classList.add('hidden');
}

function socialSubscribeGroupChannel(gid) {
    if (socialState.chatChannel) {
        try { socialState.chatChannel.unsubscribe(); } catch (e) { /* تجاهل */ }
    }
    socialState.chatChannel = null;
    if (!socialState.ably || !gid) return;
    try {
        socialState.chatChannel = socialState.ably.channels.get('group:' + String(gid));
        socialState.chatChannel.subscribe(function(message) {
            if (message && message.data) socialHandleWsMessage(message.data);
        });
    } catch (e) { /* تجاهل */ }
}

function socialGroupChatAppend(msg) {
    if (!msg || String(msg.groupId) !== String(socialState.chatGroupId)) return;
    var list = socialState.chatMessages || [];
    for (var i = 0; i < list.length; i++) {
        if (String(list[i].id) === String(msg.id)) return;
    }
    list.push(msg);
    if (list.length > 120) list = list.slice(list.length - 120);
    socialState.chatMessages = list;
    renderGroupChat();
}

function renderGroupChat() {
    var listEl = document.getElementById('groupChatList');
    if (!listEl) return;
    var myId = (typeof CURRENT_USER !== 'undefined' && CURRENT_USER) ? String(CURRENT_USER.id) : '';
    var msgs = socialState.chatMessages || [];
    if (!msgs.length) {
        listEl.innerHTML = '<p class="text-[11px] text-slate-500 dark:text-slate-400">لا رسائل بعد. اكتب أول رسالة.</p>';
        return;
    }
    listEl.innerHTML = msgs.map(function(m) {
        var mine = String(m.userId) === myId;
        return '<div class="flex ' + (mine ? 'justify-end' : 'justify-start') + '">' +
            '<div class="max-w-[80%] px-3 py-1.5 rounded-2xl text-[11px] ' + (mine ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-600') + '">' +
            '<div class="font-bold opacity-80 mb-0.5 text-[10px]">' + escapeHtml(m.userName || '') + '</div>' +
            '<div class="whitespace-pre-wrap break-words">' + escapeHtml(m.body || '') + '</div>' +
            '</div></div>';
    }).join('');
    listEl.scrollTop = listEl.scrollHeight;
}

function sendGroupMessage() {
    var inp = document.getElementById('groupChatInput');
    var body = inp ? inp.value.trim() : '';
    if (!body) { showToast('اكتب الرسالة أولاً'); return; }
    var gid = socialState.chatGroupId;
    if (!gid) return;
    if (inp) inp.value = '';
    socialApi('/api/social/groups/' + encodeURIComponent(gid) + '/messages', 'POST', { body: body }).then(function(data) {
        if (data && data.message) socialGroupChatAppend(data.message);
    }).catch(function(err) {
        if (inp && !inp.value) inp.value = body;
        showToast('❌ ' + (err.message || 'تعذر إرسال الرسالة'));
    });
}

/* ---------- المسابقات المباشرة (WebSocket) ---------- */
function socialSetWsStatus(st) {
    socialState.wsStatus = st;
    var el = document.getElementById('socialWsStatus');
    if (!el) return;
    if (st === 'connected') el.innerHTML = '<span class="inline-block w-2 h-2 rounded-full bg-emerald-500 me-1"></span>متصل — المسابقات جاهزة' + (socialState.realtime === 'ably' ? ' (WebSocket خارجي)' : '');
    else if (st === 'connecting') el.innerHTML = 'جارٍ الاتصال...';
    else el.innerHTML = '<span class="inline-block w-2 h-2 rounded-full bg-slate-400 me-1"></span>غير متصل';
}

function socialConnectWS() {
    if (typeof CURRENT_USER === 'undefined' || !CURRENT_USER) return;
    if (socialState.realtime === 'ably') { socialConnectAbly(); return; }
    if (socialState.ws && (socialState.ws.readyState === 0 || socialState.ws.readyState === 1)) return;
    var proto = (location.protocol === 'https:') ? 'wss://' : 'ws://';
    var ws;
    try { ws = new WebSocket(proto + location.host + '/ws'); }
    catch (e) { socialSetWsStatus('disconnected'); return; }
    socialState.ws = ws;
    socialSetWsStatus('connecting');
    ws.onopen = function() {
        socialSetWsStatus('connected');
        var q = socialState.pending || [];
        socialState.pending = [];
        for (var i = 0; i < q.length; i++) { try { ws.send(JSON.stringify(q[i])); } catch (e) {} }
        try { ws.send(JSON.stringify({ type: 'quiz:rooms' })); } catch (e) {}
    };
    ws.onmessage = function(ev) {
        var msg = null;
        try { msg = JSON.parse(ev.data); } catch (e) { return; }
        socialHandleWsMessage(msg);
    };
    ws.onclose = function() {
        if (socialState.ws === ws) socialState.ws = null;
        socialSetWsStatus('disconnected');
        setTimeout(function() {
            if (typeof CURRENT_USER !== 'undefined' && CURRENT_USER && (!socialState.ws || socialState.ws.readyState === 3)) socialConnectWS();
        }, 5000);
    };
    ws.onerror = function() { socialSetWsStatus('disconnected'); };
}

/* ---------- Ably: WebSocket خارجي (wss://realtime.ably.io) ---------- */
function socialSubscribeRoomsChannel() {
    if (!socialState.ably || socialState.roomsChannel) return;
    try {
        socialState.roomsChannel = socialState.ably.channels.get('quiz:rooms');
        socialState.roomsChannel.subscribe(function(message) {
            if (message && message.data) socialHandleWsMessage(message.data);
        });
    } catch (e) { /* تجاهل */ }
}

function socialUnsubscribeRoomChannel() {
    if (socialState.roomChannel) {
        try { socialState.roomChannel.unsubscribe(); } catch (e) {}
    }
    socialState.roomChannel = null;
    socialState.roomChannelCode = null;
}

function socialSubscribeRoomChannel(code) {
    if (!socialState.ably) return;
    var c = String(code || (socialState.room && socialState.room.code) || '').trim().toUpperCase();
    if (!c) return;
    if (socialState.roomChannelCode === c && socialState.roomChannel) return;
    socialUnsubscribeRoomChannel();
    try {
        socialState.roomChannelCode = c;
        socialState.roomChannel = socialState.ably.channels.get('quiz:' + c);
        socialState.roomChannel.subscribe(function(message) {
            if (message && message.data) socialHandleWsMessage(message.data);
        });
    } catch (e) { /* تجاهل */ }
}

function socialConnectAbly() {
    if (typeof CURRENT_USER === 'undefined' || !CURRENT_USER) return;
    if (typeof Ably === 'undefined') { socialSetWsStatus('disconnected'); return; }
    if (socialState.ably) return;
    if (socialState.ws) { try { socialState.ws.close(); } catch (e) {} socialState.ws = null; }
    socialSetWsStatus('connecting');
    var rt;
    try {
        rt = new Ably.Realtime({
            clientId: 'u' + CURRENT_USER.id,
            authCallback: function(tokenParams, callback) {
                fetch('/api/social/quiz/token', { credentials: 'same-origin' })
                    .then(function(r) { if (!r.ok) throw new Error('token_failed'); return r.json(); })
                    .then(function(tr) { callback(null, tr); })
                    .catch(function(e) { callback(e); });
            }
        });
    } catch (e) { socialSetWsStatus('disconnected'); return; }
    socialState.ably = rt;
    rt.connection.on('connected', function() {
        socialSetWsStatus('connected');
        socialSubscribeRoomsChannel();
        socialSubscribeRoomChannel();
        if (socialState.chatGroupId) socialSubscribeGroupChannel(socialState.chatGroupId);
        socialWsSend({ type: 'quiz:rooms' });
    });
    rt.connection.on('disconnected', function() { socialSetWsStatus('connecting'); });
    rt.connection.on('suspended', function() { socialSetWsStatus('connecting'); });
    rt.connection.on('failed', function() {
        socialSetWsStatus('disconnected');
        try { rt.close(); } catch (e) {}
        socialState.ably = null;
        socialState.roomsChannel = null;
        socialUnsubscribeRoomChannel();
        setTimeout(function() {
            if (typeof CURRENT_USER !== 'undefined' && CURRENT_USER) socialConnectWS();
        }, 5000);
    });
    rt.connection.connect();
}

/* إرسال عبر REST إلى الخادم، والنتائج تصل لكل اللاعبين عبر Ably */
function socialAblySend(obj) {
    if (!obj || !obj.type) return false;
    var type = obj.type;
    var oldCode = (socialState.room && socialState.room.code) ? socialState.room.code : null;
    if (type === 'quiz:rooms') {
        socialApi('/api/social/quiz/rooms').then(function(d) {
            socialHandleWsMessage({ type: 'quiz:rooms', rooms: d.rooms || [] });
        }).catch(function() {});
        return true;
    }
    if (type === 'quiz:create') {
        socialApi('/api/social/quiz/create', 'POST', { leaveCode: obj.leaveCode || oldCode }).then(function(d) {
            socialUnsubscribeRoomChannel();
            socialHandleWsMessage({ type: 'quiz:room', room: d.room, you: d.you, host: true });
            socialSubscribeRoomChannel(d.room && d.room.code);
        }).catch(function(e) {
            showToast('⚠ ' + (e.message || 'تعذر إنشاء الغرفة'));
        });
        return true;
    }
    if (type === 'quiz:join') {
        var code = String(obj.code || '').trim().toUpperCase();
        socialApi('/api/social/quiz/join', 'POST', { code: code, leaveCode: obj.leaveCode || oldCode }).then(function(d) {
            socialHandleWsMessage({ type: 'quiz:room', room: d.room, you: d.you });
            socialSubscribeRoomChannel(d.room && d.room.code);
            if (d.question) {
                socialState.answered = false;
                renderQuizQuestion(d.question);
            }
        }).catch(function(e) {
            socialHandleWsMessage({ type: 'quiz:error', error: (e.data && e.data.error) || 'join_failed', message: e.message });
        });
        return true;
    }
    if (type === 'quiz:start') {
        var c1 = socialState.room && socialState.room.code;
        if (!c1) return false;
        socialApi('/api/social/quiz/rooms/' + encodeURIComponent(c1) + '/start', 'POST', {}).catch(function(e) {
            socialHandleWsMessage({ type: 'quiz:error', error: (e.data && e.data.error) || 'start_failed', message: e.message });
        });
        return true;
    }
    if (type === 'quiz:answer') {
        var c2 = socialState.room && socialState.room.code;
        if (!c2) return false;
        socialApi('/api/social/quiz/rooms/' + encodeURIComponent(c2) + '/answer', 'POST', { answer: obj.answer }).then(function(d) {
            socialHandleWsMessage({ type: 'quiz:answer:ack', ok: d.ok, error: d.error, correct: d.correct });
        }).catch(function(e) {
            socialState.answered = false;
            showToast('⚠ ' + (e.message || 'تعذر إرسال الإجابة'));
        });
        return true;
    }
    if (type === 'quiz:leave') {
        var c3 = obj.code || oldCode;
        if (c3) socialApi('/api/social/quiz/rooms/' + encodeURIComponent(c3) + '/leave', 'POST', {}).catch(function() {});
        return true;
    }
    return false;
}

function socialWsSend(obj) {
    if (socialState.realtime === 'ably' || socialState.ably) return socialAblySend(obj);
    var ws = socialState.ws;
    if (!ws || ws.readyState !== 1) {
        socialState.pending = socialState.pending || [];
        socialState.pending.push(obj);
        socialConnectWS();
        return false;
    }
    try { ws.send(JSON.stringify(obj)); return true; }
    catch (e) { return false; }
}

function socialHandleWsMessage(msg) {
    if (!msg || !msg.type) return;
    if (msg.type === 'quiz:hello') {
        socialState.rooms = msg.rooms || socialState.rooms;
        renderQuizRooms();
        return;
    }
    if (msg.type === 'quiz:rooms') {
        socialState.rooms = msg.rooms || [];
        renderQuizRooms();
        return;
    }
    if (msg.type === 'quiz:error') {
        if (msg.error === 'unauthorized') { showToast('⚠ سجّل الدخول من جديد لاستخدام المسابقات'); return; }
        showToast('⚠ ' + (msg.message || 'خطأ في المسابقة'));
        if (msg.error === 'room_not_found' || msg.error === 'room_finished' || msg.error === 'not_in_room') {
            socialState.room = null;
            socialUnsubscribeRoomChannel();
            stopQuizTimer();
            renderQuizRoom();
        }
        return;
    }
    if (msg.type === 'quiz:room') {
        socialState.room = msg.room;
        if (msg.room && msg.room.status === 'waiting') socialState.answered = false;
        if (msg.room && msg.room.code) socialSubscribeRoomChannel(msg.room.code);
        renderQuizRoom();
        return;
    }
    if (msg.type === 'quiz:question') {
        socialState.answered = false;
        renderQuizQuestion(msg);
        return;
    }
    if (msg.type === 'quiz:progress') {
        if (socialState.room && msg.ranking) {
            socialState.room.players = msg.ranking.map(function(p) { return { id: p.id, name: p.name, score: p.score }; });
            renderQuizPlayersItems(socialState.room.players);
        }
        return;
    }
    if (msg.type === 'quiz:answer:ack') {
        if (msg.ok) {
            showToast(msg.correct ? '✅ إجابة صحيحة (+10)' : '❌ إجابة خاطئة');
        } else if (msg.error === 'already_answered') {
            showToast('أجبت على هذا السؤال بالفعل');
        } else {
            socialState.answered = false;
            showToast('⚠ لم تُقبل الإجابة، حاول مرة أخرى');
        }
        return;
    }
    if (msg.type === 'quiz:reveal') { renderQuizReveal(msg); return; }
    if (msg.type === 'quiz:finished') { renderQuizFinished(msg); return; }
    if (msg.type === 'group:message') {
        if (msg.message && String(msg.groupId) === String(socialState.chatGroupId)) socialGroupChatAppend(msg.message);
        return;
    }
}

function renderQuizPlayersItems(items) {
    var box = document.getElementById('quizPlayersList');
    if (!box) return;
    box.innerHTML = (items || []).map(function(p) {
        return '<span class="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200">' + escapeHtml(p.name) + (p.score != null ? ' · ' + p.score : '') + '</span>';
    }).join('');
}

function renderQuizRooms() {
    var box = document.getElementById('quizRoomsList');
    if (!box) return;
    var rooms = (socialState.rooms || []).filter(function(r) { return r && r.status !== 'finished'; });
    if (!rooms.length) {
        box.innerHTML = '<p class="text-[11px] text-slate-500 dark:text-slate-400">لا توجد غرف مفتوحة. اضغط «غرفة جديدة» وشارك كودها.</p>';
        return;
    }
    box.innerHTML = rooms.map(function(r) {
        return '<div class="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-700/40 rounded-xl px-3 py-2">' +
            '<span class="text-[11px] font-bold text-slate-700 dark:text-slate-200 min-w-0 truncate">كود <b class="tracking-wider">' + escapeHtml(r.code) + '</b> · ' + escapeHtml(r.hostName || '') + ' · ' + ((r.players || []).length) + ' لاعب · ' + (r.status === 'waiting' ? 'بانتظار' : 'جارية') + '</span>' +
            '<button type="button" onclick="quizJoinByCode(\'' + escapeHtml(r.code) + '\')" class="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-bold flex-shrink-0">دخول</button>' +
            '</div>';
    }).join('');
}

function renderQuizRoom() {
    var arena = document.getElementById('quizArena');
    if (!arena) return;
    var room = socialState.room;
    if (!room) { arena.classList.add('hidden'); return; }
    arena.classList.remove('hidden');
    var myId = (typeof CURRENT_USER !== 'undefined' && CURRENT_USER) ? CURRENT_USER.id : null;
    var isHost = myId != null && String(room.hostId) === String(myId);
    var codeEl = document.getElementById('quizRoomCode');
    if (codeEl) codeEl.textContent = room.code || '';
    var stEl = document.getElementById('quizRoomStatus');
    if (stEl) stEl.textContent = room.status === 'waiting' ? 'بانتظار البدء' : (room.status === 'playing' ? 'جارية' : 'انتهت');
    renderQuizPlayersItems(room.players || []);
    var lobby = document.getElementById('quizLobbyBox');
    var game = document.getElementById('quizGameBox');
    var fin = document.getElementById('quizFinishedBox');
    if (!lobby || !game || !fin) return;
    if (room.status === 'waiting') {
        lobby.classList.remove('hidden');
        game.classList.add('hidden');
        fin.classList.add('hidden');
        var sb = document.getElementById('quizStartBtn');
        if (sb) sb.classList.toggle('hidden', !isHost);
        var hint = document.getElementById('quizLobbyHint');
        if (hint) hint.textContent = isHost ? 'شارك كود الغرفة مع صديق ثم اضغط «بدء المسابقة».' : 'بانتظار أن يبدأ المضيف المسابقة...';
        stopQuizTimer();
    } else if (room.status === 'playing') {
        lobby.classList.add('hidden');
        fin.classList.add('hidden');
    } else {
        lobby.classList.add('hidden');
        game.classList.add('hidden');
        fin.classList.remove('hidden');
        var rb = document.getElementById('quizRestartBtn');
        if (rb) rb.classList.toggle('hidden', !isHost);
    }
}

function stopQuizTimer() {
    if (socialState.timer) { clearInterval(socialState.timer); socialState.timer = null; }
}

function startQuizTimer(sec) {
    stopQuizTimer();
    var el = document.getElementById('quizTimer');
    var left = sec;
    if (el) el.textContent = left + 'ث';
    socialState.timer = setInterval(function() {
        left--;
        if (el) el.textContent = Math.max(0, left) + 'ث';
        if (left <= 0) stopQuizTimer();
    }, 1000);
}

function renderQuizQuestion(msg) {
    var lobby = document.getElementById('quizLobbyBox');
    var game = document.getElementById('quizGameBox');
    var fin = document.getElementById('quizFinishedBox');
    if (lobby) lobby.classList.add('hidden');
    if (fin) fin.classList.add('hidden');
    if (game) game.classList.remove('hidden');
    var qi = document.getElementById('quizQIndex');
    if (qi) qi.textContent = 'السؤال ' + ((msg.index || 0) + 1) + ' / ' + (msg.total || 0);
    var q = document.getElementById('quizQuestion');
    if (q) q.textContent = msg.question || '';
    var box = document.getElementById('quizOptions');
    if (box) {
        box.innerHTML = (msg.options || []).map(function(op, i) {
            return '<button type="button" id="quizOpt' + i + '" onclick="quizAnswer(' + i + ')" class="quiz-opt w-full text-start px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">' + escapeHtml(op) + '</button>';
        }).join('');
    }
    var rev = document.getElementById('quizReveal');
    if (rev) { rev.classList.add('hidden'); rev.textContent = ''; }
    if (msg.scores) {
        renderQuizPlayersItems(msg.scores.map(function(p) { return { id: p.id, name: p.name, score: p.score }; }));
        if (socialState.room) socialState.room.players = msg.scores;
    }
    startQuizTimer(Math.max(1, Math.ceil((msg.durationMs || 15000) / 1000)));
}

function quizAnswer(idx) {
    if (socialState.answered) { showToast('أجبت على هذا السؤال بالفعل'); return; }
    socialState.answered = true;
    socialWsSend({ type: 'quiz:answer', answer: idx });
    var opts = document.querySelectorAll('#quizOptions .quiz-opt');
    for (var i = 0; i < opts.length; i++) {
        opts[i].classList.add('opacity-60');
        if (i === idx) opts[i].classList.add('ring-2', 'ring-brand-500');
    }
}

function renderQuizReveal(msg) {
    stopQuizTimer();
    var opts = document.querySelectorAll('#quizOptions .quiz-opt');
    var myId = (typeof CURRENT_USER !== 'undefined' && CURRENT_USER) ? String(CURRENT_USER.id) : '';
    var myAns = msg.answers ? msg.answers[myId] : undefined;
    for (var i = 0; i < opts.length; i++) {
        opts[i].classList.remove('opacity-60');
        if (i === msg.correct) {
            opts[i].classList.add('bg-emerald-500', 'text-white', 'border-emerald-500');
        } else if (myAns != null && String(myAns) === String(i)) {
            opts[i].classList.add('bg-red-500', 'text-white', 'border-red-500');
        }
    }
    var rev = document.getElementById('quizReveal');
    if (rev) {
        rev.classList.remove('hidden');
        rev.innerHTML = 'الإجابة الصحيحة: <b>' + escapeHtml(opts[msg.correct] ? opts[msg.correct].textContent : '') + '</b> — السؤال التالي بعد لحظات...';
    }
    if (msg.ranking) {
        renderQuizPlayersItems(msg.ranking.map(function(p) { return { id: p.id, name: p.name, score: p.score }; }));
        if (socialState.room) socialState.room.players = msg.ranking;
    }
}

function renderQuizFinished(msg) {
    stopQuizTimer();
    if (socialState.room) socialState.room.status = 'finished';
    var game = document.getElementById('quizGameBox');
    var lobby = document.getElementById('quizLobbyBox');
    var fin = document.getElementById('quizFinishedBox');
    if (game) game.classList.add('hidden');
    if (lobby) lobby.classList.add('hidden');
    if (fin) fin.classList.remove('hidden');
    var myId = (typeof CURRENT_USER !== 'undefined' && CURRENT_USER) ? CURRENT_USER.id : null;
    var isHost = myId != null && socialState.room && String(socialState.room.hostId) === String(myId);
    var rb = document.getElementById('quizRestartBtn');
    if (rb) rb.classList.toggle('hidden', !isHost);
    var title = document.getElementById('quizFinishedTitle');
    if (title) {
        if (msg.winnerId != null && myId != null && String(msg.winnerId) === String(myId)) title.textContent = '🏆 فزت بالمسابقة!';
        else if (msg.winnerId == null) title.textContent = '🤝 انتهت المسابقة — تعادل أو بدون فائز';
        else title.textContent = 'انتهت المسابقة';
    }
    var rank = document.getElementById('quizRanking');
    if (rank) {
        rank.innerHTML = (msg.ranking || []).map(function(p) {
            var medal = p.rank === 1 ? '🥇' : (p.rank === 2 ? '🥈' : (p.rank === 3 ? '🥉' : ('#' + p.rank)));
            return '<div class="flex items-center justify-between bg-white dark:bg-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100"><span>' + medal + ' ' + escapeHtml(p.name) + '</span><span class="text-purple-700 dark:text-purple-300">' + p.score + ' نقطة</span></div>';
        }).join('');
    }
    var stEl = document.getElementById('quizRoomStatus');
    if (stEl) stEl.textContent = 'انتهت';
    renderQuizPlayersItems(msg.ranking || []);
    loadSocial();
}

function quizCreateRoom() {
    if (typeof CURRENT_USER === 'undefined' || !CURRENT_USER) { showToast('سجّل الدخول أولاً'); return; }
    var prevCode = socialState.room && socialState.room.code ? socialState.room.code : null;
    socialState.room = null;
    socialState.answered = false;
    renderQuizRoom();
    socialWsSend({ type: 'quiz:create', leaveCode: prevCode });
}

function quizJoinByCode(code) {
    code = String(code || '').trim().toUpperCase();
    if (!code) { showToast('اكتب كود الغرفة'); return; }
    socialWsSend({ type: 'quiz:join', code: code });
}

function quizJoinRoom() {
    var inp = document.getElementById('quizCodeInput');
    var code = inp ? inp.value.trim().toUpperCase() : '';
    if (!code) { showToast('اكتب كود الغرفة'); return; }
    quizJoinByCode(code);
    if (inp) inp.value = '';
}

function quizStartGame() {
    socialWsSend({ type: 'quiz:start' });
}

function leaveQuizRoom() {
    socialWsSend({ type: 'quiz:leave' });
    socialUnsubscribeRoomChannel();
    socialState.room = null;
    socialState.answered = false;
    stopQuizTimer();
    renderQuizRoom();
}

function refreshQuizRooms() {
    socialWsSend({ type: 'quiz:rooms' });
}

/* ربط المجتمع بالتنقل والدخول */
var _origSwitchTabSocial = switchTab;
switchTab = function(tab) {
    _origSwitchTabSocial(tab);
    if (tab === 'social') loadSocial();
};

var _origEnterUserAppSocial = enterUserApp;
enterUserApp = function() {
    _origEnterUserAppSocial();
    socialState.social = null;
    socialState.room = null;
    socialState.rooms = [];
    socialState.answered = false;
    setTimeout(function() { loadSocial(); }, 300);
};

/* ============================================================
   الجزء 41: المرحلة 12 — وسوم، مفضلة، ألوان مواد، Ctrl+K، حذف جماعي، CSV
   ============================================================ */
var P12_COLORS = [
    { name: 'افتراضي', value: '' },
    { name: 'أحمر', value: '#ef4444' },
    { name: 'برتقالي', value: '#f97316' },
    { name: 'أصفر', value: '#eab308' },
    { name: 'أخضر', value: '#10b981' },
    { name: 'سماوي', value: '#06b6d4' },
    { name: 'أزرق', value: '#3b82f6' },
    { name: 'بنفسجي', value: '#8b5cf6' },
    { name: 'وردي', value: '#ec4899' },
    { name: 'رمادي', value: '#64748b' }
];

function p12OrderedSubjects() {
    return (appState.subjects || []).slice().sort(function(a, b) {
        return (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0);
    });
}

function p12ToggleFavorite(sid) {
    var s = findSubjectById(sid);
    if (!s) return;
    s.favorite = !s.favorite;
    renderSubjects();
    saveState();
    showToast(s.favorite ? '⭐ أُضيفت إلى المفضلة' : 'أُزيلت من المفضلة');
}

function p12ShowEdit(title, html) {
    var box = document.getElementById('p12EditBox');
    var tEl = document.getElementById('p12EditTitle');
    var bEl = document.getElementById('p12EditBody');
    if (!box || !tEl || !bEl) return;
    tEl.textContent = title;
    bEl.innerHTML = html;
    box.classList.remove('hidden');
}
function p12CloseEdit() {
    var box = document.getElementById('p12EditBox');
    if (box) box.classList.add('hidden');
}
function p12OpenColorModal(sid) {
    var s = findSubjectById(sid);
    if (!s) return;
    var html = '<div class="grid grid-cols-5 gap-2">';
    P12_COLORS.forEach(function(c) {
        var active = (s.color || '') === c.value;
        var bg = c.value || 'transparent';
        html += '<button type="button" onclick="p12SetColor(\'' + sid + '\', \'' + c.value + '\')" title="' + c.name + '" class="h-9 rounded-xl border-2 ' +
            (active ? 'border-slate-900 dark:border-white' : 'border-slate-200 dark:border-slate-600') +
            ' flex items-center justify-center text-[10px] font-bold text-slate-500 dark:text-slate-300" style="background:' + bg + '">' +
            (c.value ? '' : '✕') + '</button>';
    });
    html += '</div><p class="text-[10px] text-slate-500 dark:text-slate-400 mt-2">اختر لوناً للمادة. اللون يظهر كشريط أعلى البطاقة.</p>';
    p12ShowEdit('لون المادة: ' + displayName(s), html);
}
function p12SetColor(sid, color) {
    var s = findSubjectById(sid);
    if (!s) return;
    if (color) s.color = color; else delete s.color;
    p12CloseEdit();
    renderSubjects();
    saveState();
    showToast('تغيّر لون المادة');
}
function p12OpenTagModal(sid) {
    var s = findSubjectById(sid);
    if (!s) return;
    var current = (s.tags || []).join('، ');
    var html = '<input type="text" id="p12TagInput" value="' + escapeHtml(current) + '" placeholder="وسم1، وسم2..." class="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white text-xs">' +
        '<p class="text-[10px] text-slate-500 dark:text-slate-400 mt-1.5">افصل بين الوسوم بفاصلة. تظهر كشارات وتُستعمل في البحث.</p>' +
        '<div class="flex justify-end gap-2 mt-3"><button type="button" onclick="p12CloseEdit()" class="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold">إلغاء</button><button type="button" onclick="p12SaveTags(\'' + sid + '\')" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">حفظ</button></div>';
    p12ShowEdit('وسوم: ' + displayName(s), html);
    setTimeout(function() { var i = document.getElementById('p12TagInput'); if (i) i.focus(); }, 40);
}
function p12SaveTags(sid) {
    var s = findSubjectById(sid);
    var inp = document.getElementById('p12TagInput');
    if (!s || !inp) return;
    var parts = inp.value.split(/[،,]/).map(function(x) { return x.trim().replace(/^#/, ''); }).filter(Boolean);
    var uniq = [];
    parts.forEach(function(x) { if (uniq.indexOf(x) === -1) uniq.push(x); });
    s.tags = uniq.slice(0, 12);
    p12CloseEdit();
    renderSubjects();
    saveState();
    showToast(s.tags.length ? 'حُفظت الوسوم' : 'حُذفت الوسوم');
}

/* ---------- الحذف الجماعي ---------- */
var p12Bulk = { active: false, selected: {} };
function p12BulkKey(sid, sk, idx) {
    return String(sid) + '|' + String(sk || '') + '|' + String(idx);
}
function p12BulkCheckboxHtml(subjId, sk, idx) {
    if (!p12Bulk.active) return '';
    var key = p12BulkKey(subjId, sk, idx);
    var on = !!p12Bulk.selected[key];
    return '<button type="button" onclick="p12ToggleSelect(\'' + subjId + '\', \'' + String(sk || '') + '\', ' + idx + ')" title="تحديد" class="w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 ' +
        (on ? 'bg-red-600 border-red-600 text-white' : 'bg-white dark:bg-slate-700 border-slate-300 dark:border-slate-500 text-transparent') +
        '"><i class="fa-solid fa-check text-[9px]"></i></button>';
}
function p12ToggleBulk() {
    p12Bulk.active = !p12Bulk.active;
    p12Bulk.selected = {};
    renderSubjects();
    p12UpdateBulkBar();
}
function p12ToggleSelect(sid, sk, idx) {
    var key = p12BulkKey(sid, sk, idx);
    if (p12Bulk.selected[key]) delete p12Bulk.selected[key];
    else p12Bulk.selected[key] = true;
    renderSubjects();
    p12UpdateBulkBar();
}
function p12UpdateBulkBar() {
    var bar = document.getElementById('p12BulkBar');
    var cnt = document.getElementById('p12BulkCount');
    var btn = document.getElementById('p12BulkBtn');
    if (btn) {
        if (p12Bulk.active) {
            btn.classList.add('bg-red-600', 'text-white');
            btn.innerHTML = '<i class="fa-solid fa-square-check me-1"></i>إلغاء التحديد';
        } else {
            btn.classList.remove('bg-red-600', 'text-white');
            btn.innerHTML = '<i class="fa-solid fa-square-check me-1"></i>تحديد متعدد';
        }
    }
    if (!bar) return;
    if (!p12Bulk.active) {
        bar.classList.add('hidden');
        bar.classList.remove('flex');
        return;
    }
    var n = Object.keys(p12Bulk.selected).length;
    if (cnt) cnt.textContent = n + ' محدد';
    bar.classList.remove('hidden');
    bar.classList.add('flex');
}
function p12DeleteSelected() {
    var keys = Object.keys(p12Bulk.selected);
    if (!keys.length) { showToast('حدّد أوراقاً أولاً'); return; }
    if (!confirm('حذف ' + keys.length + ' ورقة محددة؟')) return;
    var byContainer = {};
    keys.forEach(function(k) {
        var p = k.split('|');
        var sid = p[0], sk = p[1] || '';
        var idx = parseInt(p[2], 10);
        if (isNaN(idx)) return;
        var ck = sid + '|' + sk;
        if (!byContainer[ck]) byContainer[ck] = [];
        byContainer[ck].push(idx);
    });
    Object.keys(byContainer).forEach(function(ck) {
        var p = ck.split('|');
        var arr = getItemsContainer(p[0], p[1] || null);
        if (!arr) return;
        byContainer[ck].sort(function(a, b) { return b - a; }).forEach(function(i) {
            if (i >= 0 && i < arr.length) arr.splice(i, 1);
        });
    });
    p12Bulk.selected = {};
    p12Bulk.active = false;
    renderApp();
    p12UpdateBulkBar();
    saveState();
    showToast('حُذفت الأوراق المحددة');
}

/* ---------- تصدير CSV ---------- */
function p12CsvCell(v) {
    var s = v == null ? '' : String(v);
    if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
}
function p12ExportCSV() {
    var rows = [['المادة', 'القسم', 'الكود', 'ملاحظة', 'الحالة', 'الأستاذ', 'حل', 'رابط']];
    (appState.subjects || []).forEach(function(subj) {
        var nm = displayName(subj);
        if (subj.sections) {
            subj.sections.forEach(function(sec) {
                (sec.items || []).forEach(function(it) {
                    rows.push([nm, sec.key === '1' ? 'القسم 1' : 'القسم 2', it.code || '', it.note || '', it.checked ? 'منجز' : 'غير منجز', it.teacher || '', it.corrige ? 'نعم' : 'لا', it.link || '']);
                });
            });
        } else if (subj.items) {
            subj.items.forEach(function(it) {
                rows.push([nm, '', it.code || '', it.note || '', it.checked ? 'منجز' : 'غير منجز', it.teacher || '', it.corrige ? 'نعم' : 'لا', it.link || '']);
            });
        }
    });
    if (rows.length === 1) { showToast('لا توجد بيانات للتصدير'); return; }
    var content = '\uFEFF' + rows.map(function(r) { return r.map(p12CsvCell).join(','); }).join('\r\n');
    var blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'study_items_' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function() { URL.revokeObjectURL(url); }, 2000);
    showToast('✓ تم تصدير ' + (rows.length - 1) + ' سطر');
}

/* ---------- البحث السريع Ctrl+K ---------- */
var p12PaletteItems = [];
var p12PaletteIndex = 0;
function p12OpenPalette() {
    var ov = document.getElementById('p12Palette');
    if (!ov) return;
    ov.classList.remove('hidden');
    var inp = document.getElementById('p12PaletteInput');
    if (inp) { inp.value = ''; inp.focus(); }
    p12PaletteIndex = 0;
    p12RenderPalette();
}
function p12ClosePalette() {
    var ov = document.getElementById('p12Palette');
    if (ov) ov.classList.add('hidden');
}
function p12GotoSubject(sid, q) {
    switchTab('checklist');
    var si = document.getElementById('searchInput');
    if (si) si.value = q || '';
    if (typeof renderSubjects === 'function') renderSubjects();
    p12ClosePalette();
    setTimeout(function() {
        var cards = document.querySelectorAll('#subjectsContainer .wael-subject-card');
        for (var i = 0; i < cards.length; i++) {
            var btns = cards[i].querySelectorAll('[onclick*="' + sid + '"]');
            if (btns.length) {
                cards[i].scrollIntoView({ behavior: 'smooth', block: 'start' });
                break;
            }
        }
    }, 80);
}
function p12BuildPaletteResults(q) {
    var out = [];
    var query = (q || '').trim().toLowerCase();
    function match(txt) {
        return !query || String(txt || '').toLowerCase().indexOf(query) !== -1;
    }
    (appState.subjects || []).forEach(function(subj) {
        var nm = displayName(subj);
        var tags = (subj.tags || []).join(' ');
        if (match(nm) || (query && match(tags))) {
            out.push({ icon: 'fa-book', label: nm, sub: 'مادة' + ((subj.tags || []).length ? ' · #' + (subj.tags || []).join(' #') : ''), action: function() { p12GotoSubject(subj.id, ''); } });
        }
        var lists = [];
        if (subj.sections) {
            subj.sections.forEach(function(sec) {
                (sec.items || []).forEach(function(it, i) { lists.push({ it: it, sk: sec.key, i: i }); });
            });
        } else if (subj.items) {
            subj.items.forEach(function(it, i) { lists.push({ it: it, sk: '', i: i }); });
        }
        if (!query) return;
        lists.forEach(function(row) {
            if (match(row.it.code) || match(row.it.note) || match(row.it.teacher)) {
                out.push({ icon: 'fa-file-lines', label: (row.it.code || 'ورقة') + (row.it.note ? ' — ' + row.it.note : ''), sub: nm, action: function() { p12GotoSubject(subj.id, row.it.code || ''); } });
            }
        });
    });
    (appState.notes || []).forEach(function(n) {
        if (match(n.title) || match(n.content)) {
            out.push({ icon: 'fa-note-sticky', label: n.title || 'بدون عنوان', sub: 'ملاحظة: ' + subjectNameById(n.subjectId), action: function() {
                switchTab('notes');
                var s = document.getElementById('notesSearch');
                if (s) s.value = n.title || '';
                if (typeof renderNotes === 'function') renderNotes();
                p12ClosePalette();
            } });
        }
    });
    if (query) {
        (appState.homework || []).forEach(function(hw) {
            var title = hw.title || hw.name || hw.subject || hw.subjectName || 'فرض';
            if (match(title) || match(hw.note)) {
                out.push({ icon: 'fa-clipboard-list', label: title, sub: 'فرض', action: function() { switchTab('homework'); p12ClosePalette(); } });
            }
        });
    }
    return out.slice(0, 25);
}
function p12RenderPalette() {
    var inp = document.getElementById('p12PaletteInput');
    var list = document.getElementById('p12PaletteList');
    if (!list) return;
    p12PaletteItems = p12BuildPaletteResults(inp ? inp.value : '');
    if (p12PaletteIndex >= p12PaletteItems.length) p12PaletteIndex = 0;
    if (!p12PaletteItems.length) {
        list.innerHTML = '<p class="text-xs text-slate-500 p-3 text-center">لا نتائج</p>';
        return;
    }
    list.innerHTML = p12PaletteItems.map(function(r, i) {
        return '<button type="button" onclick="p12RunPalette(' + i + ')" class="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-start ' +
            (i === p12PaletteIndex ? 'bg-brand-50 dark:bg-brand-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-700/50') + '">' +
            '<i class="fa-solid ' + r.icon + ' text-brand-500 text-xs w-4"></i>' +
            '<span class="min-w-0 flex-1"><span class="block text-xs font-bold text-slate-800 dark:text-slate-100 truncate">' + escapeHtml(r.label) + '</span>' +
            '<span class="block text-[10px] text-slate-500 dark:text-slate-400 truncate">' + escapeHtml(r.sub || '') + '</span></span></button>';
    }).join('');
}
function p12RunPalette(i) {
    var r = p12PaletteItems[i];
    if (r && typeof r.action === 'function') r.action();
}
function p12PaletteKey(e) {
    if (e.key === 'ArrowDown') {
        e.preventDefault();
        p12PaletteIndex = Math.min(p12PaletteIndex + 1, Math.max(p12PaletteItems.length - 1, 0));
        p12RenderPalette();
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        p12PaletteIndex = Math.max(p12PaletteIndex - 1, 0);
        p12RenderPalette();
    } else if (e.key === 'Enter') {
        e.preventDefault();
        p12RunPalette(p12PaletteIndex);
    } else if (e.key === 'Escape') {
        e.preventDefault();
        p12ClosePalette();
    }
}
document.addEventListener('keydown', function(e) {
    if ((e.ctrlKey || e.metaKey) && String(e.key || '').toLowerCase() === 'k') {
        e.preventDefault();
        var ov = document.getElementById('p12Palette');
        if (ov && !ov.classList.contains('hidden')) p12ClosePalette();
        else p12OpenPalette();
    }
});

var _origRenderSubjectsP12 = renderSubjects;
renderSubjects = function() {
    _origRenderSubjectsP12();
    p12UpdateBulkBar();
};
/* =====================================================};
   الجزء 42: تحسينات شاملة
   (بطاقات مطوية، طباعة الجدول/الفروض، المتجر، الجائزة الأسبوعية،
    إحصائيات المجتمع، أوامر الذكاء الاصطناعي، الشارات الدائمة،
    الثلاثيات والمراقبة/التأليفي، صور المجموعة، تكبير/حذف المرفق،
    المعاملات التلقائية، الحاسبة كامل الشاشة)
   ============================================================ */

/* ---------- 1) الرئيسية: بطاقات المواد مطوية ---------- */
var p42ExpandedSubjects = {};
var _p42RenderSubjects = renderSubjects;
renderSubjects = function() {
    _p42RenderSubjects();
    var c = document.getElementById('subjectsContainer');
    if (!c) return;
    var si = document.getElementById('searchInput');
    var fi = document.getElementById('filterSelect');
    var searching = !!(si && si.value.trim()) || !!(fi && fi.value !== 'all');
    Array.prototype.forEach.call(c.querySelectorAll('.wael-subject-card'), function(card) {
        var h3 = card.querySelector('h3');
        var key = h3 ? h3.textContent.trim() : '';
        if (searching || p42ExpandedSubjects[key]) card.classList.remove('p42-collapsed');
        else card.classList.add('p42-collapsed');
        var head = card.querySelector('.wael-subject-head');
        if (head && !head.dataset.p42) {
            head.dataset.p42 = '1';
            head.addEventListener('click', function(ev) {
                if (ev.target && ev.target.closest && ev.target.closest('button')) return;
                p42ExpandedSubjects[key] = !p42ExpandedSubjects[key];
                card.classList.toggle('p42-collapsed', !p42ExpandedSubjects[key]);
            });
        }
    });
};

/* ---------- 2) الجدول: الحصص غير المبرمجة + الطباعة الرسمية ---------- */
function p42HourLabel(h) {
    var n = parseInt(String(h).slice(0, 2), 10);
    if (isNaN(n)) return h;
    return String(h).slice(0, 2) + '-' + String(n + 1).padStart(2, '0');
}
function p42UnplacedSlots() {
    var week = currentWeekLetter();
    var out = [];
    var seen = {};
    Object.keys(appState.timetable || {}).forEach(function(day) {
        var arr = appState.timetable[day] || [];
        arr.forEach(function(slot) {
            if (!slot) return;
            if (!(slot.week === 'AB' || slot.week === week)) return;
            var knownDay = DAY_KEYS.indexOf(day) !== -1;
            var knownStart = TIME_COLUMNS.indexOf(slot.start) !== -1;
            if (knownDay && knownStart) return;
            var subj = findSubjectById(slot.subjectId);
            var nm = subj ? displayName(subj) : (slot.subjectId || '—');
            var label = dayLabel(day) || day;
            var line = label + ' — ' + nm + ' (' + (slot.start || '') + ' → ' + (slot.end || '') + ')' + (slot.room ? ' · ' + displayRoom(slot.room) : '');
            if (seen[line]) return;
            seen[line] = true;
            out.push(line);
        });
    });
    return out;
}
function p42RenderUnplaced() {
    var grid = document.getElementById('timetableGrid');
    if (!grid) return;
    var host = document.getElementById('p42UnplacedBox');
    if (!host) {
        host = document.createElement('div');
        host.id = 'p42UnplacedBox';
        host.className = 'mt-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40 text-xs';
        if (grid.parentNode) grid.parentNode.appendChild(host);
    }
    var list = p42UnplacedSlots();
    if (!list.length) { host.style.display = 'none'; host.innerHTML = ''; return; }
    host.style.display = '';
    host.innerHTML = '<p class="font-black text-slate-700 dark:text-slate-200 mb-1.5"><i class="fa-solid fa-circle-info text-brand-500 me-1"></i>حصص غير مكتوبة في الجدول</p>' +
        '<ul class="space-y-1 text-slate-600 dark:text-slate-300">' + list.map(function(x) { return '<li>• ' + escapeHtml(x) + '</li>'; }).join('') + '</ul>';
}
var _p42RenderTimetable = renderTimetable;
renderTimetable = function() {
    _p42RenderTimetable();
    p42RenderUnplaced();
};

printTimetable = function() {
    var week = currentWeekLetter();
    var grade = (CURRENT_USER && CURRENT_USER.grade) ? CURRENT_USER.grade : '';
    var user = (CURRENT_USER && CURRENT_USER.name) ? CURRENT_USER.name : '';
    var year = (CURRENT_USER && CURRENT_USER.schoolYear) ? CURRENT_USER.schoolYear : '';
    var html = '<div class="p42-doc p42-official p42-landscape" dir="rtl">';
    html += '<div class="p42-off-head">';
    html += '<div class="p42-off-right"><div>الجمهورية التونسية</div><div>وزارة التربية</div><div>المندوبية الجهوية للتربية</div></div>';
    html += '<div class="p42-off-center"><h1>جدول الأوقات</h1></div>';
    html += '<div class="p42-off-left"><div>السنة الدراسية: ' + escapeHtml(year || '2025/2026') + '</div></div>';
    html += '</div>';
    html += '<div class="p42-off-meta"><span>المؤسسة: ' + escapeHtml(user) + '</span><span>القسم: ' + escapeHtml(grade || '—') + '</span><span>الأسبوع: ' + escapeHtml(week) + '</span></div>';
    html += '<table class="p42-off-table"><thead><tr><th class="p42-day"></th>';
    TIME_COLUMNS.forEach(function(h) { html += '<th>' + escapeHtml(p42HourLabel(h)) + '</th>'; });
    html += '</tr></thead><tbody>';
    DAY_KEYS.forEach(function(day) {
        html += '<tr><td class="p42-day">' + escapeHtml(dayLabel(day)) + '</td>';
        var slots = (appState.timetable[day] || []).filter(function(s) { return s && (s.week === 'AB' || s.week === week); });
        var covered = [];
        for (var z = 0; z < TIME_COLUMNS.length; z++) covered[z] = false;
        for (var i = 0; i < TIME_COLUMNS.length; i++) {
            if (covered[i]) continue;
            var hour = TIME_COLUMNS[i];
            var slot = null;
            for (var k = 0; k < slots.length; k++) if (slots[k].start === hour) { slot = slots[k]; break; }
            if (slot) {
                var endIdx = TIME_COLUMNS.indexOf(slot.end);
                var span = (endIdx > i) ? (endIdx - i) : 1;
                var subj = findSubjectById(slot.subjectId);
                var nm = subj ? displayName(subj) : '—';
                html += '<td colspan="' + span + '"><strong>' + escapeHtml(nm) + '</strong><span class="p42-room">' + escapeHtml(displayRoom(slot.room) || '') + '</span></td>';
                for (var kk = i; kk < i + span; kk++) covered[kk] = true;
            } else {
                html += '<td></td>';
            }
        }
        html += '</tr>';
    });
    html += '</tbody></table>';
    var unplaced = p42UnplacedSlots();
    if (unplaced.length) {
        html += '<div class="p42-unplaced"><h3>حصص غير مكتوبة في الجدول</h3><ul style="margin:0;padding-right:16px;">' +
            unplaced.map(function(x) { return '<li>' + escapeHtml(x) + '</li>'; }).join('') + '</ul></div>';
    }
    html += '<div class="p42-off-sign">إمضاء المديـــر</div></div>';
    runPrint(html);
};

/* ---------- 3) الفروض: طباعة على شكل جدول الأسابيع (أ/ب) ---------- */
var P42_AR_MONTHS = ['جانفي', 'فيفري', 'مارس', 'أفريل', 'ماي', 'جوان', 'جويلية', 'أوت', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
var P42_WEEK_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
function p42ParseDate(s) {
    if (!s) return null;
    var p = String(s).slice(0, 10).split('-');
    if (p.length < 3) return null;
    var d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    return isNaN(d.getTime()) ? null : d;
}
function p42ArDate(d) {
    if (!d) return '';
    return d.getDate() + ' ' + P42_AR_MONTHS[d.getMonth()];
}
function p42MonMonday(d) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var wd = (x.getDay() + 6) % 7;
    x.setDate(x.getDate() - wd);
    return x;
}
function p42DateStr(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
printExams = function() {
    var fards = (EXAM_SCHEDULE || []).filter(function(f) { return f && f.exam_date; }).slice().sort(function(a, b) {
        return String(a.exam_date).localeCompare(String(b.exam_date));
    });
    var minD = null, maxD = null;
    fards.forEach(function(f) {
        var d = p42ParseDate(f.exam_date);
        if (!d) return;
        if (!minD || d < minD) minD = d;
        if (!maxD || d > maxD) maxD = d;
    });
    if (!minD) minD = new Date();
    if (!maxD) { maxD = new Date(minD.getTime()); maxD.setDate(maxD.getDate() + 35); }
    var startMon = p42MonMonday(minD);
    var endMon = p42MonMonday(maxD);
    var weeks = [];
    var cur = new Date(startMon.getTime());
    while (cur <= endMon && weeks.length < 52) { weeks.push(new Date(cur.getTime())); cur.setDate(cur.getDate() + 7); }
    while (weeks.length < 6) { weeks.push(new Date(cur.getTime())); cur.setDate(cur.getDate() + 7); }
    var html = '<div class="p42-doc p42-fards-doc" dir="rtl">';
    weeks.forEach(function(mon, wi) {
        var letter = (wi % 2 === 0) ? 'أ' : 'ب';
        html += '<table><tbody>';
        html += '<tr><th class="p42-wk-letter" rowspan="2">الفرض</th>';
        P42_WEEK_DAYS.forEach(function(dk) { html += '<th>' + escapeHtml(dayLabel(dk)) + '</th>'; });
        html += '</tr><tr>';
        var dayDates = [];
        P42_WEEK_DAYS.forEach(function(dk, di) {
            var d = new Date(mon.getTime()); d.setDate(d.getDate() + di);
            dayDates.push(p42DateStr(d));
            html += '<td class="p42-wk-date">' + escapeHtml(p42ArDate(d)) + '</td>';
        });
        html += '</tr><tr><td class="p42-wk-letter">' + letter + '</td>';
        P42_WEEK_DAYS.forEach(function(dk, di) {
            var ds = dayDates[di];
            var dayFards = fards.filter(function(f) { return String(f.exam_date).slice(0, 10) === ds; });
            html += '<td class="p42-wk-fard">' + dayFards.map(function(f) {
                var nm = getFardSubjectName ? getFardSubjectName(f) : (f.subject_name || f.subject || '');
                var tp = f.exam_type ? (' — ' + f.exam_type) : '';
                var tm = (f.time_start || '') ? (' ' + f.time_start + (f.time_end ? '-' + f.time_end : '')) : '';
                return escapeHtml(nm + tp + tm);
            }).join('<br>') + '</td>';
        });
        html += '</tr></tbody></table>';
    });
    html += '</div>';
    runPrint(html);
};

/* ---------- 4) المتجر وحده + الجائزة الأسبوعية ---------- */
function p42InitStore() {
    var shop = document.getElementById('rewardShopList');
    var mount = document.getElementById('p42StoreShop');
    if (shop && mount && shop.parentNode !== mount) {
        var h4 = shop.previousElementSibling;
        if (h4 && h4.tagName === 'H4') h4.style.display = 'none';
        mount.appendChild(shop);
    }
    var hist = document.getElementById('rewardHistory');
    var hm = document.getElementById('p42StoreHistory');
    if (hist && hm && hist.parentNode !== hm) hm.appendChild(hist);
}
p42InitStore();
function p42RenderWeekly() {
    var el = document.getElementById('p42WeeklyBox');
    if (!el) return;
    var can = rewardsState.canOpenWeekly !== false;
    var cards = [
        { icon: 'fa-gift', title: 'علبة الأسبوع', desc: 'هدية عشوائية مرة واحدة كل أسبوع', grad: 'from-pink-500 to-rose-500' },
        { icon: 'fa-bolt', title: 'تعزيز الأسبوع', desc: 'مضاعف نقاط أو نقاط إضافية', grad: 'from-amber-500 to-orange-500' },
        { icon: 'fa-star', title: 'جوائز المتجر', desc: 'اشترِ بالمضاعفات من متجر النقاط', grad: 'from-indigo-500 to-purple-600' }
    ];
    el.innerHTML = cards.map(function(c) {
        return '<button type="button" onclick="p42OpenWeeklyBox()" class="p42-week-card' + (can ? '' : ' locked') + '">' +
            '<div class="p42-week-head bg-gradient-to-r ' + c.grad + '"><i class="fa-solid ' + c.icon + ' text-xl"></i>' +
            '<div><div class="font-black text-sm">' + c.title + '</div><div class="text-[10px] opacity-90">' + c.desc + '</div></div></div>' +
            '<div class="p42-week-body"><span class="text-[11px] font-bold ' + (can ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400') + '">' +
            (can ? 'اضغط لفتح الجائزة' : 'فتحت جائزة هذا الأسبوع — عد الأسبوع القادم') + '</span></div></button>';
    }).join('');
}
function p42OpenWeeklyBox() {
    if (rewardsState.canOpenWeekly === false) { showToast('🎁 فتحت جائزة هذا الأسبوع — عد الأسبوع القادم'); return; }
    fetch('/api/rewards/weekly', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include' })
        .then(function(r) { return r.json(); })
        .then(function(data) {
            if (!data.ok) { showToast('❌ ' + (data.message || 'تعذر فتح الجائزة')); loadRewards(); return; }
            showToast('🎁 ' + (data.reward && data.reward.label ? data.reward.label : 'جائزة الأسبوع!'));
            rewardsState.canOpenWeekly = false;
            if (data.points != null) rewardsState.points = data.points;
            if (data.level) rewardsState.level = data.level;
            if (data.rewards) rewardsState.rewards = data.rewards;
            renderRewards();
            loadRewards();
        })
        .catch(function() { showToast('❌ خطأ في الاتصال'); });
}
var _p42RenderRewards = renderRewards;
renderRewards = function() {
    _p42RenderRewards();
    var pts = document.getElementById('p42StorePoints');
    if (pts) pts.textContent = (rewardsState.points || 0) + ' نقطة';
    p42RenderWeekly();
};
var _p42LoadRewards = loadRewards;
loadRewards = function() {
    _p42LoadRewards();
    setTimeout(p42InitStore, 50);
};

/* ---------- 5) المجتمع: إحصائيات كل الحسابات ---------- */
var P42_GLOBAL = null;
function p42RenderGlobalStats() {
    var el = document.getElementById('socialGlobalStats');
    if (!el) return;
    var g = P42_GLOBAL;
    if (!g) { el.innerHTML = ''; return; }
    var items = [
        { label: 'ملفات الحسابات', val: g.users || 0, icon: 'fa-users', color: 'brand' },
        { label: 'الحسابات', val: g.accounts || 0, icon: 'fa-user-group', color: 'emerald' },
        { label: 'مجموع النقاط', val: g.points || 0, icon: 'fa-star', color: 'amber' },
        { label: 'أفضل سلسلة', val: g.bestStreak || 0, icon: 'fa-fire', color: 'rose' }
    ];
    el.innerHTML = items.map(function(it) {
        return '<div class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-700/40 p-2 text-center">' +
            '<i class="fa-solid ' + it.icon + ' text-' + it.color + '-500 text-xs"></i>' +
            '<p class="text-lg font-black text-slate-900 dark:text-white">' + escapeHtml(String(it.val)) + '</p>' +
            '<p class="text-[10px] font-bold text-slate-500 dark:text-slate-400">' + it.label + '</p></div>';
    }).join('');
}
var _p42LoadSocial = loadSocial;
loadSocial = function() {
    _p42LoadSocial();
    fetch('/api/social/global-stats', { credentials: 'include', cache: 'no-store' })
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(d) { if (d && d.ok) { P42_GLOBAL = d; p42RenderGlobalStats(); } })
        .catch(function() {});
};
var _p42RenderSocial = renderSocial;
renderSocial = function() { _p42RenderSocial(); p42RenderGlobalStats(); };

/* ---------- 6) الذكاء الاصطناعي: تنفيذ أمر «أخذت العدد X في مادة Y» ---------- */
function p42NormAr(s) {
    return String(s || '').replace(/[\u064B-\u065F\u0670]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();
}
function p42FindSubjectByName(raw) {
    var q = p42NormAr(raw).replace(/^(ماده|في ماده)\s+/, '').replace(/[.،!?]+$/g, '').trim();
    if (!q) return null;
    var best = null, bestLen = 0;
    (appState.subjects || []).forEach(function(s) {
        var names = [displayName(s), s.title_ar, s.title_fr, s.title_en, s.name].filter(Boolean);
        names.forEach(function(n) {
            var nn = p42NormAr(n);
            if (!nn) return;
            if (nn === q || q.indexOf(nn) !== -1 || nn.indexOf(q) !== -1) {
                if (nn.length > bestLen) { best = s; bestLen = nn.length; }
            }
        });
    });
    return best;
}
function p42AiPushReply(text) {
    if (!aiState || !aiState.messages) return;
    aiState.messages.push({ role: 'model', content: text, timestamp: Date.now() });
    if (typeof renderAIMessages === 'function') renderAIMessages();
}
function p42HandleAICommand(e) {
    var input = document.getElementById('aiInput');
    if (!input) return false;
    var txt = input.value.trim();
    if (!txt) return false;
    var m = txt.match(/(?:أخذت|اخذت|جبت|حصلت\s+على|تحصلت\s+على|نلت)\s+(?:العدد\s+|العلامة\s+|نقطه\s+|نقطة\s+)?([0-9]+(?:[.,][0-9]+)?)(?:\s*(?:\/|من)\s*([0-9]+))?\s*(?:في|ب)\s*(?:مادة\s+)?(.+)/);
    if (!m) return false;
    if (e && e.preventDefault) e.preventDefault();
    var score = parseFloat(String(m[1]).replace(',', '.'));
    var maxScore = m[2] ? parseFloat(m[2]) : 20;
    var subjRaw = String(m[3] || '').replace(/\s+(الثلاثي|ثلاثي|مراقبة|تأليفي|تاليفي).*$/i, '').trim();
    var normTxt = p42NormAr(txt);
    var examType = 'control1';
    if (normTxt.indexOf('تاليفي') !== -1 || normTxt.indexOf('تأليفي') !== -1) examType = 'synthesis';
    else if (normTxt.indexOf('مراقبه 2') !== -1 || normTxt.indexOf('مراقبة 2') !== -1) examType = 'control2';
    var subj = p42FindSubjectByName(subjRaw);
    if (!subj) {
        p42AiPushReply('لم أجد مادة باسم «' + subjRaw + '». المواد الموجودة: ' + (appState.subjects || []).map(function(s) { return displayName(s); }).join('، '));
        input.value = '';
        return true;
    }
    if (isNaN(score)) return false;
    var subjectName = displayName(subj);
    var typeLabel = examType === 'synthesis' ? 'تأليفي' : (examType === 'control2' ? 'مراقبة 2' : 'مراقبة 1');
    var coef = (typeof CURRENT_COEFFICIENTS !== 'undefined' && CURRENT_COEFFICIENTS[subj.id]) || (P42_DEFAULT_COEF && P42_DEFAULT_COEF[subjectName]) || 1;
    var today = (typeof toDateString === 'function') ? toDateString(new Date()) : new Date().toISOString().slice(0, 10);
    p42AiPushReply('⏳ جاري تسجيل النتيجة...');
    input.value = '';
    fetch('/api/results', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ subjectId: subj.id, subjectName: subjectName, examType: examType, examDate: today, score: score, maxScore: maxScore, coefficient: coef, note: '' })
    }).then(function(r) { return r.json(); }).then(function(data) {
        if (aiState && aiState.messages && aiState.messages.length) aiState.messages.pop();
        if (!data || !data.ok) {
            p42AiPushReply('❌ تعذر تسجيل النتيجة: ' + ((data && data.message) || 'خطأ'));
            return;
        }
        if (typeof loadResults === 'function') loadResults();
        p42AiPushReply('✓ سجّلت النتيجة: ' + score + '/' + maxScore + ' في مادة ' + subjectName + ' (' + typeLabel + ') وربطتها بالمادة والنتائج.');
        if (typeof showToast === 'function') showToast('✓ تمت إضافة النتيجة');
    }).catch(function() {
        if (aiState && aiState.messages && aiState.messages.length) aiState.messages.pop();
        p42AiPushReply('❌ خطأ في الاتصال بالسيرفر');
    });
    return true;
}
var _p42SubmitAIQuestion = submitAIQuestion;
submitAIQuestion = function(e) {
    if (p42HandleAICommand(e)) return;
    return _p42SubmitAIQuestion(e);
};
/* ---------- 7) الواجب: العنوان اختياري ---------- */
saveHomework = function(e) {
    e.preventDefault();
    var subjectId = document.getElementById('hwSubjectSelect').value;
    var title = document.getElementById('hwTitleInput').value.trim();
    var details = document.getElementById('hwDetailsInput').value.trim();
    var due = document.getElementById('hwDueInput').value;
    var priority = document.getElementById('hwPriorityInput').value;
    if (!subjectId) return;
    if (!title) title = 'واجب';
    if (editingHomeworkId) {
        var h = appState.homework.find(function(x){return x.id === editingHomeworkId;});
        if (h) { h.subjectId = subjectId; h.title = title; h.details = details; h.due = due; h.priority = priority; h.file = pendingHomeworkFile || null; }
    } else {
        appState.homework.push({id:'hw_'+Date.now(), subjectId:subjectId, title:title, details:details, due:due, priority:priority, completed:false, file: pendingHomeworkFile || null});
    }
    closeHomeworkModal();
    renderHomework();
    if (typeof renderSmartAssistant === 'function') renderSmartAssistant();
    saveState();
};

/* ---------- 8) الشارات: تقدم دائم لا ينقص عند حذف الورقة ---------- */
function p42BadgeStoreKey() {
    var uid = (typeof CURRENT_USER !== 'undefined' && CURRENT_USER) ? CURRENT_USER.id : 'guest';
    return 'sp_p42_badges_' + uid;
}
function p42BadgeRead() {
    try { return JSON.parse(localStorage.getItem(p42BadgeStoreKey()) || '{}') || {}; } catch (e) { return {}; }
}
function p42BadgeGet(metric) {
    var st = p42BadgeRead();
    var local = st[metric] || 0;
    var fromState = (appState && appState.badgeCounters && appState.badgeCounters[metric]) || 0;
    return Math.max(local, fromState);
}
function p42BadgeSet(metric, val) {
    var st = p42BadgeRead();
    if (val > (st[metric] || 0)) {
        st[metric] = val;
        try { localStorage.setItem(p42BadgeStoreKey(), JSON.stringify(st)); } catch (e) {}
    }
    if (!appState.badgeCounters) appState.badgeCounters = {};
    if (val > (appState.badgeCounters[metric] || 0)) {
        appState.badgeCounters[metric] = val;
        saveState();
    }
}
function p42BadgeInc(metric, delta) {
    p42BadgeSet(metric, p42BadgeGet(metric) + (delta || 1));
}
var _p42GetBadgeVal = getBadgeCurrentValue;
getBadgeCurrentValue = function(metric) {
    var live = _p42GetBadgeVal(metric) || 0;
    if (['papers', 'homework', 'series', 'results'].indexOf(metric) !== -1) {
        var stored = p42BadgeGet(metric);
        if (live > stored) p42BadgeSet(metric, live);
        return Math.max(live, p42BadgeGet(metric));
    }
    return live;
};
var _p42ToggleItem = toggleItem;
toggleItem = function(sid, sk, i) {
    var arr = getItemsContainer(sid, sk);
    var was = (arr && arr[i]) ? !!arr[i].checked : false;
    _p42ToggleItem(sid, sk, i);
    if (!was && arr && arr[i] && arr[i].checked) p42BadgeInc('papers', 1);
};
var _p42ToggleHw = toggleHw;
toggleHw = function(id) {
    var h0 = (appState.homework || []).find(function(x) { return x.id === id; });
    var was = h0 ? !!h0.completed : false;
    _p42ToggleHw(id);
    var h1 = (appState.homework || []).find(function(x) { return x.id === id; });
    if (!was && h1 && h1.completed) p42BadgeInc('homework', 1);
};

/* ---------- 9) الحساب/النتائج: الثلاثيات + مراقبة/تأليفي ---------- */
var P42_TYPE_FILTER = 'all';
function p42EnsureResultsBar() {
    var sec = document.getElementById('tab-results');
    if (!sec || document.getElementById('p42TermBar')) return;
    var oldFilters = sec.querySelector('.mb-4.flex.flex-wrap.gap-2');
    var bar = document.createElement('div');
    bar.id = 'p42TermBar';
    bar.className = 'p42-term-bar';
    bar.innerHTML =
        '<button type="button" class="p42-term-btn" data-term="all" onclick="p42SetTerm(\'all\')">الكل</button>' +
        '<button type="button" class="p42-term-btn" data-term="1" onclick="p42SetTerm(1)">الثلاثي 1</button>' +
        '<button type="button" class="p42-term-btn" data-term="2" onclick="p42SetTerm(2)">الثلاثي 2</button>' +
        '<button type="button" class="p42-term-btn" data-term="3" onclick="p42SetTerm(3)">الثلاثي 3</button>' +
        '<button type="button" class="p42-term-btn p42-type" data-type="all" onclick="p42SetType(\'all\')">كل الأنواع</button>' +
        '<button type="button" class="p42-term-btn p42-type" data-type="control" onclick="p42SetType(\'control\')">مراقبة</button>' +
        '<button type="button" class="p42-term-btn p42-type" data-type="synthesis" onclick="p42SetType(\'synthesis\')">تأليفي</button>';
    var avg = document.getElementById('resAverage');
    var anchor = avg ? avg.closest('.grid') : null;
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(bar, anchor);
    else sec.insertBefore(bar, sec.firstChild);
    if (oldFilters) oldFilters.style.display = 'none';
}
function p42UpdateTermBar() {
    var bar = document.getElementById('p42TermBar');
    if (!bar) return;
    Array.prototype.forEach.call(bar.querySelectorAll('.p42-term-btn[data-term]'), function(b) {
        var v = b.getAttribute('data-term');
        b.classList.toggle('active', String(CURRENT_RESULTS_TERM) === String(v));
    });
    Array.prototype.forEach.call(bar.querySelectorAll('.p42-term-btn[data-type]'), function(b) {
        b.classList.toggle('active', b.getAttribute('data-type') === P42_TYPE_FILTER);
    });
}
function p42SetTerm(v) { setResultsTermFilter(v); }
function p42SetType(v) { P42_TYPE_FILTER = v; p42UpdateTermBar(); renderResults(); }
var _p42GetFilteredResults = getFilteredResults;
getFilteredResults = function() {
    var arr = _p42GetFilteredResults() || [];
    if (P42_TYPE_FILTER === 'control') return arr.filter(function(r) { return String(r.exam_type || '').indexOf('control') === 0; });
    if (P42_TYPE_FILTER === 'synthesis') return arr.filter(function(r) { return String(r.exam_type || '') === 'synthesis'; });
    return arr;
};
var _p42RenderResults = renderResults;
renderResults = function() {
    p42EnsureResultsBar();
    _p42RenderResults();
    p42UpdateTermBar();
};
var _p42SetResultsTermFilter = setResultsTermFilter;
setResultsTermFilter = function(v) { _p42SetResultsTermFilter(v); p42UpdateTermBar(); };

/* ---------- 10) المعاملات الأوتوماتيكية من المدير ---------- */
var P42_DEFAULT_COEF = {};
function p42ApplyDefaultCoefs() {
    if (typeof CURRENT_COEFFICIENTS === 'undefined') return;
    (appState.subjects || []).forEach(function(s) {
        if (CURRENT_COEFFICIENTS[s.id] != null) return;
        var nm = displayName(s);
        if (P42_DEFAULT_COEF[nm] != null) CURRENT_COEFFICIENTS[s.id] = parseFloat(P42_DEFAULT_COEF[nm]);
    });
}
var _p42LoadResults = loadResults;
loadResults = function() {
    _p42LoadResults();
    fetch('/api/coefficients/defaults', { credentials: 'include', cache: 'no-store' })
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(d) {
            if (!d || !d.ok) return;
            P42_DEFAULT_COEF = d.coefficients || {};
            p42ApplyDefaultCoefs();
            if (currentTab === 'results') renderResults();
        })
        .catch(function() {});
};
var _p42SwitchAdminTab = switchAdminTab;
switchAdminTab = function(tab) {
    if (tab === 'coefficients') {
        try { _currentAdminTab = tab; } catch (e) {}
        document.querySelectorAll('.admin-tab-btn').forEach(function(b) {
            var isActive = b.dataset.adminTab === tab;
            b.classList.toggle('text-indigo-600', isActive);
            b.classList.toggle('dark:text-indigo-400', isActive);
            b.classList.toggle('border-indigo-600', isActive);
            b.classList.toggle('text-slate-500', !isActive);
            b.classList.toggle('dark:text-slate-400', !isActive);
            b.classList.toggle('border-transparent', !isActive);
        });
        p42RenderAdminCoefTab(document.getElementById('adminContent'));
        return;
    }
    return _p42SwitchAdminTab(tab);
};
function p42RenderAdminCoefTab(box) {
    if (!box) return;
    box.innerHTML = '<p class="text-center py-6 text-slate-400 text-sm">جارٍ التحميل...</p>';
    fetch('/api/admin/coefficients/defaults', { credentials: 'include', cache: 'no-store' })
        .then(function(r) { return r.ok ? r.json() : { ok: false }; })
        .then(function(d) {
            var coefs = (d && d.coefficients) || {};
            var txt = Object.keys(coefs).map(function(k) { return k + '=' + coefs[k]; }).join('\n');
            box.innerHTML = '<p class="text-[11px] text-slate-500 dark:text-slate-400 mb-2">المعاملات الأوتوماتيكية: اكتب كل مادة في سطر بصيغة <code>المادة=المعامل</code>. تُطبَّق تلقائياً على نتائج الحسابات.</p>' +
                '<textarea id="p42CoefText" rows="12" class="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white text-xs font-mono">' + escapeHtml(txt || 'رياضيات=4\nعربية=3\nفرنسية=2\nإنجليزية=2') + '</textarea>' +
                '<button type="button" onclick="p42SaveAdminCoefs()" class="mt-3 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"><i class="fa-solid fa-save me-1"></i>حفظ المعاملات</button>';
        })
        .catch(function() { box.innerHTML = '<p class="text-center py-6 text-red-500 text-sm">تعذر التحميل</p>'; });
}
function p42SaveAdminCoefs() {
    var ta = document.getElementById('p42CoefText');
    if (!ta) return;
    var obj = {};
    ta.value.split(/\n+/).forEach(function(line) {
        line = line.trim();
        if (!line) return;
        var i = line.lastIndexOf('=');
        if (i <= 0) return;
        var name = line.slice(0, i).trim();
        var val = parseFloat(line.slice(i + 1).replace(',', '.'));
        if (name && !isNaN(val) && val > 0) obj[name] = val;
    });
    fetch('/api/admin/coefficients/defaults', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ coefficients: obj }) })
        .then(function(r) { return r.json(); })
        .then(function(d) { showToast(d && d.ok ? '✓ تم حفظ المعاملات' : '❌ فشل الحفظ'); })
        .catch(function() { showToast('❌ خطأ في الاتصال'); });
}

/* ---------- 11) صور المجموعة (Cloudinary) ---------- */
function p42PickGroupImage() {
    var inp = document.getElementById('p42GroupImgInput');
    if (inp) { inp.value = ''; inp.click(); }
}
function p42GroupImageChosen(e) {
    var files = Array.prototype.slice.call((e.target && e.target.files) || []);
    e.target.value = '';
    var gid = socialState.chatGroupId;
    if (!files.length || !gid) return;
    showToast('⏳ جاري رفع الصور...');
    (function uploadNext(idx) {
        if (idx >= files.length) { showToast('✓ تم إرسال الصور'); return; }
        uploadFileToServer(files[idx]).then(function(meta) {
            return socialApi('/api/social/groups/' + encodeURIComponent(gid) + '/messages', 'POST', { body: '[[img]]' + meta.url });
        }).then(function(data) {
            if (data && data.message) socialGroupChatAppend(data.message);
            uploadNext(idx + 1);
        }).catch(function(err) {
            showToast('❌ ' + (err && err.message ? uploadErrorMessage(err.message) : 'فشل الرفع'));
            uploadNext(idx + 1);
        });
    })(0);
}
/* الجزء 45: صفحة المجموعة الداخلية — رسائل مثل ماسنجر/إنستغرام */
function gcTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var h = d.getHours(), m = d.getMinutes();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}
function gcDayLabel(d) {
    var now = new Date();
    var a = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var b = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var diff = Math.round((a - b) / 86400000);
    if (diff === 0) return 'اليوم';
    if (diff === 1) return 'أمس';
    try { return d.toLocaleDateString('ar', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; }
}
function gcHash(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return h;
}
renderGroupChat = function() {
    var listEl = document.getElementById('groupChatList');
    if (!listEl) return;
    var myId = (typeof CURRENT_USER !== 'undefined' && CURRENT_USER) ? String(CURRENT_USER.id) : '';
    var msgs = socialState.chatMessages || [];
    if (!msgs.length) {
        listEl.innerHTML = '<div class="gc-empty">💬 لا رسائل بعد.<br>اكتب أول رسالة في المجموعة.</div>';
        return;
    }
    var colors = ['#0ea5e9', '#8b5cf6', '#f59e0b', '#ec4899', '#14b8a6', '#6366f1', '#ef4444', '#10b981'];
    var html = '';
    var lastDay = '', prevUser = null;
    msgs.forEach(function(m) {
        var mine = String(m.userId) === myId;
        var d = m.createdAt ? new Date(m.createdAt) : null;
        var dayKey = (d && !isNaN(d.getTime())) ? (d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate()) : '';
        if (dayKey && dayKey !== lastDay) {
            lastDay = dayKey; prevUser = null;
            html += '<div class="gc-day">' + escapeHtml(gcDayLabel(d)) + '</div>';
        }
        var body = String(m.body || '');
        var imgs = '';
        var text = body.replace(/\[\[img\]\](\S+)/g, function(_, url) {
            if (/^https:\/\//i.test(url)) imgs += '<img src="' + escapeHtml(url) + '" alt="صورة" onclick="openAttachmentViewer({url:this.src,name:\'صورة\'},null)">';
            return '';
        }).trim();
        var ukey = String(m.userId || m.userName || '');
        var first = ukey !== prevUser;
        prevUser = ukey;
        var uname = String(m.userName || 'حساب');
        var color = colors[Math.abs(gcHash(ukey)) % colors.length];
        var av = '';
        if (!mine) av = first ? '<div class="gc-av" style="background:' + color + '">' + escapeHtml(uname.charAt(0)) + '</div>' : '<div class="gc-av" style="visibility:hidden"></div>';
        html += '<div class="gc-row' + (mine ? ' mine' : '') + '">' + av +
            '<div class="gc-bubbles">' +
            ((!mine && first) ? '<div class="gc-name">' + escapeHtml(uname) + '</div>' : '') +
            (text ? '<div class="gc-bub">' + escapeHtml(text) + '</div>' : '') +
            (imgs ? '<div class="gc-bub" style="padding:4px">' + imgs + '</div>' : '') +
            '<div class="gc-time">' + escapeHtml(gcTime(m.createdAt)) + '</div>' +
            '</div></div>';
    });
    listEl.innerHTML = html;
    listEl.scrollTop = listEl.scrollHeight;
};

/* ---------- 12) المرفقات: تكبير + حذف + عدة صور ---------- */
var p42ViewerZoom = 1;
var _p42OpenAttachmentViewer = openAttachmentViewer;
openAttachmentViewer = function(file, ctx) {
    p42ViewerZoom = 1;
    _p42OpenAttachmentViewer(file, ctx);
    var delBtn = document.getElementById('attachmentViewerDelete');
    if (delBtn) delBtn.classList.toggle('hidden', !(attachmentContext && attachmentContext.kind));
    var body = document.getElementById('attachmentViewerBody');
    if (body && file && Array.isArray(file.extraFiles) && file.extraFiles.length) {
        var row = document.createElement('div');
        row.className = 'flex flex-wrap gap-2 justify-center mt-2 w-full';
        row.innerHTML = file.extraFiles.map(function(f) {
            return '<button type="button" class="px-2 py-1 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-[10px] font-bold"><i class="fa-solid fa-image me-1"></i>' + escapeHtml(f.name || 'صورة') + '</button>';
        }).join('');
        Array.prototype.forEach.call(row.querySelectorAll('button'), function(b, i) {
            b.onclick = function() {
                var extra = file.extraFiles[i];
                delete extra.extraFiles;
                openAttachmentViewer(extra, attachmentContext);
            };
        });
        body.style.flexDirection = 'column';
        body.appendChild(row);
    }
};
function p42Zoom(delta) {
    p42ViewerZoom = Math.max(0.5, Math.min(4, p42ViewerZoom + delta * 0.25));
    var body = document.getElementById('attachmentViewerBody');
    if (!body) return;
    var el = body.querySelector('img') || body.querySelector('iframe');
    if (el) el.style.transform = 'scale(' + p42ViewerZoom + ')';
}
function p42DeleteAttachment() {
    var ctx = attachmentContext;
    if (!ctx || !ctx.kind) return;
    if (!confirm('حذف هذا المرفق؟')) return;
    var file = null;
    if (ctx.kind === 'item') {
        var arr = getItemsContainer(ctx.subjId, ctx.secKey || null);
        if (arr && arr[ctx.idx]) { file = arr[ctx.idx].file; delete arr[ctx.idx].file; delete arr[ctx.idx].extraFiles; renderSubjects(); }
    } else if (ctx.kind === 'hw') {
        var h = (appState.homework || []).find(function(x) { return String(x.id) === String(ctx.id); });
        if (h) { file = h.file; h.file = null; renderHomework(); }
    } else if (ctx.kind === 'note') {
        var n = (appState.notes || []).find(function(x) { return String(x.id) === String(ctx.id); });
        if (n) { file = n.file; n.file = null; if (typeof renderNotes === 'function') renderNotes(); }
    } else if (ctx.kind === 'series') {
        var s = (appState.series || []).find(function(x) { return String(x.id) === String(ctx.id); });
        if (s) { file = s.file; s.file = null; if (typeof renderSeries === 'function') renderSeries(); }
    } else if (ctx.kind === 'exercise') {
        closeAttachmentViewer();
        removeExerciseFile();
        return;
    }
    closeAttachmentViewer();
    saveState();
    if (file) deleteCloudFileBestEffort(file);
    showToast('✓ تم حذف المرفق');
}
openHwFile = function(id) {
    var h = (appState.homework || []).find(function(x) { return x.id === id; });
    if (h && h.file) openAttachmentViewer(h.file, { kind: 'hw', id: id });
};
openNoteFile = function(id) {
    var n = (appState.notes || []).find(function(x) { return x.id === id; });
    if (n && n.file) openAttachmentViewer(n.file, { kind: 'note', id: id });
};
openSeriesFile = function(id) {
    var s = (appState.series || []).find(function(x) { return x.id === id; });
    if (s && s.file) openAttachmentViewer(s.file, { kind: 'series', id: id });
};
function p42AttachExtra(target, meta) {
    if (!target) return;
    if (target.kind === 'item') {
        var arr = getItemsContainer(target.subjId, target.secKey || null);
        if (arr && arr[target.idx]) {
            if (!arr[target.idx].file) { arr[target.idx].file = meta; renderSubjects(); saveState(); return; }
            arr[target.idx].file.extraFiles = (arr[target.idx].file.extraFiles || []).concat([meta]);
            saveState();
        }
    } else if (target.kind === 'exercise') {
        var item = getCurrentExerciseItem();
        if (item && item.exercises && item.exercises.file) {
            item.exercises.file.extraFiles = (item.exercises.file.extraFiles || []).concat([meta]);
            saveExercisesImmediate();
        }
    } else if (target.kind === 'hw' && pendingHomeworkFile) {
        pendingHomeworkFile.extraFiles = (pendingHomeworkFile.extraFiles || []).concat([meta]);
    } else if (target.kind === 'note' && pendingNoteFile) {
        pendingNoteFile.extraFiles = (pendingNoteFile.extraFiles || []).concat([meta]);
    } else if (target.kind === 'series' && pendingSeriesFile) {
        pendingSeriesFile.extraFiles = (pendingSeriesFile.extraFiles || []).concat([meta]);
    }
}
onGlobalUploadChange = function(e) {
    var files = Array.prototype.slice.call((e.target && e.target.files) || []);
    var target = uploadTarget;
    e.target.value = '';
    if (!files.length || !target) return;
    if (typeof showToast === 'function') showToast('⏳ جاري رفع ' + files.length + ' ملف...');
    (function next(i) {
        if (i >= files.length) { if (typeof showToast === 'function') showToast('✓ تم رفع الملفات'); return; }
        uploadFileToServer(files[i]).then(function(meta) {
            if (i === 0) applyUploadedFile(target, meta);
            else p42AttachExtra(target, meta);
            next(i + 1);
        }).catch(function(err) {
            if (typeof showToast === 'function') showToast('❌ ' + uploadErrorMessage(err && err.message));
            next(i + 1);
        });
    })(0);
};

/* ---------- 13) الحاسبة: كامل الشاشة ---------- */
function p42CalcFullscreen() {
    var w = document.getElementById('p42CalcWrap');
    var f = document.getElementById('p42CalcFrame');
    if (!w) return;
    var req = w.requestFullscreen || w.webkitRequestFullscreen;
    if (!req) { if (f) f.style.height = '95vh'; return; }
    try {
        req.call(w);
        if (f) f.style.height = 'calc(100vh - 10px)';
        document.addEventListener('fullscreenchange', function onFs() {
            if (!document.fullscreenElement && f) f.style.height = '600px';
            document.removeEventListener('fullscreenchange', onFs);
        });
    } catch (err) {
        if (f) f.style.height = '92vh';
    }
}

/* ---------- 14) التبديل: المتجر يحمّل المكافآت ---------- */
var _p42SwitchTabFinal = switchTab;
switchTab = function(tab) {
    _p42SwitchTabFinal(tab);
    if (tab === 'store') { p42InitStore(); renderRewards(); loadRewards(); }
    if (tab === 'calculator') { var f = document.getElementById('p42CalcFrame'); if (f) f.style.height = '600px'; }
    if (tab === 'results') { p42EnsureResultsBar(); p42UpdateTermBar(); }
};

/* __reports_sidebar_hook__ */
var _origSwitchTabReportsSidebar = switchTab;
switchTab = function(tab) {
    _origSwitchTabReportsSidebar(tab);
    if (tab === "reports") { try { if (typeof p15RenderDashboard === "function") p15RenderDashboard(); } catch(e){} }
};
