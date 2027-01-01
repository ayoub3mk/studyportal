/* ============================================================
   p43.js — الجزء 43
   1) دمج الحساب والمستخدم: الدخول من الشاشة الخارجية يفتح الرئيسية
   2) السلاسل المكتملة داخل أيقونة أعلى تبويب السلاسل
   3) الثلاثيات: بطاقات مراقبة/تأليفي لكل واحدة نسخة خاصة
   4) المتجر: ضمان تحميل وعرض العناصر
   5) الذكاء الاصطناعي يتحكم في التطبيق (تنفيذ الأوامر)
   ============================================================ */
(function () {
'use strict';

/* ============================================================
   1) دمج الحساب والمستخدم
   ============================================================ */
var p43AutoBusy = false;

function p43AuthHeaders() {
    var h = { 'Content-Type': 'application/json' };
    if (typeof AUTH_TOKEN !== 'undefined' && AUTH_TOKEN) h['Authorization'] = 'Bearer ' + AUTH_TOKEN;
    return h;
}

function p43FetchUsers() {
    return fetch('/api/users', { credentials: 'include', headers: p43AuthHeaders() })
        .then(function (r) { return r.json(); })
        .then(function (data) {
            CURRENT_USERS = data.users || [];
            try { if (CURRENT_ACCOUNT) localStorage.setItem('sp_users_' + CURRENT_ACCOUNT.id, JSON.stringify(CURRENT_USERS)); } catch (e) { }
            return CURRENT_USERS;
        });
}

function p43ShowUsersFallback() {
    document.getElementById('app').classList.add('hidden');
    document.getElementById('usersScreen').classList.remove('hidden');
    var b = document.getElementById('adminBtn');
    if (b) b.classList.toggle('hidden', !(CURRENT_ACCOUNT && CURRENT_ACCOUNT.role === 'admin'));
    if (typeof renderUsersList === 'function') renderUsersList();
}

function p43AutoLoginUser(userId) {
    return fetch('/api/users/' + userId + '/login', {
        method: 'POST',
        credentials: 'include',
        headers: p43AuthHeaders(),
        body: JSON.stringify({ auto: true })
    }).then(function (r) {
        return r.json().then(function (j) { return { ok: r.ok, data: j }; });
    }).then(function (res) {
        if (!res.ok || !res.data || !res.data.user) return false;
        CURRENT_USER = res.data.user;
        enterUserApp();
        return true;
    }).catch(function () { return false; });
}

function p43AutoEnter() {
    if (p43AutoBusy) return;
    p43AutoBusy = true;
    p43FetchUsers()
        .then(function (users) {
            if (users && users.length) return users;
            /* لا يوجد مستخدم بعد: أنشئ ملفاً باسم الحساب تلقائياً */
            var name = (CURRENT_ACCOUNT && CURRENT_ACCOUNT.username) ? String(CURRENT_ACCOUNT.username) : 'مستخدم';
            return fetch('/api/users', {
                method: 'POST', credentials: 'include', headers: p43AuthHeaders(),
                body: JSON.stringify({ name: name, password: '' })
            }).then(function () { return p43FetchUsers(); });
        })
        .then(function (users) {
            p43AutoBusy = false;
            if (!users || !users.length) { p43ShowUsersFallback(); return; }
            var last = null;
            try { last = JSON.parse(localStorage.getItem('sp_last_user') || 'null'); } catch (e) { }
            var pick = users.filter(function (u) { return last && String(u.id) === String(last.userId); })[0] || users[0];
            return p43AutoLoginUser(pick.id).then(function (ok) {
                if (!ok) p43ShowUsersFallback();
            });
        })
        .catch(function () { p43AutoBusy = false; p43ShowUsersFallback(); });
}

/* استبدل enterAccountPanel: الدخول أو إنشاء الحساب يفتح الرئيسية مباشرة */
enterAccountPanel = function () {
    document.getElementById('accountScreen').classList.add('hidden');
    document.getElementById('usersScreen').classList.add('hidden');
    document.getElementById('app').classList.add('hidden');
    var nm = document.getElementById('accountNameDisplay');
    if (nm) nm.textContent = (CURRENT_ACCOUNT && CURRENT_ACCOUNT.username) || '';
    var b = document.getElementById('adminBtn');
    if (b) b.classList.toggle('hidden', !(CURRENT_ACCOUNT && CURRENT_ACCOUNT.role === 'admin'));
    p43AutoEnter();
};

/* ============================================================
   2) السلاسل المكتملة داخل أيقونة أعلى التبويب
   ============================================================ */
var P43_DONE_SERIES = [];
var P43_DONE_OPEN = false;

window.p43RenderSeriesDone = function (list) {
    P43_DONE_SERIES = list || [];
    var cnt = document.getElementById('p43SeriesDoneCount');
    if (cnt) {
        cnt.textContent = P43_DONE_SERIES.length;
        cnt.style.display = P43_DONE_SERIES.length ? '' : 'none';
    }
    var box = document.getElementById('p43SeriesDoneBox');
    if (!box) return;
    if (!P43_DONE_SERIES.length) {
        P43_DONE_OPEN = false;
        box.classList.add('hidden');
        box.innerHTML = '';
        return;
    }
    box.classList.toggle('hidden', !P43_DONE_OPEN);
    box.innerHTML =
        '<div class="flex items-center justify-between mb-2">' +
        '<p class="font-black text-sm text-emerald-700 dark:text-emerald-300"><i class="fa-solid fa-circle-check me-1"></i>السلاسل المكتملة (' + P43_DONE_SERIES.length + ')</p>' +
        '<button type="button" onclick="p43ToggleSeriesDone()" class="text-[11px] font-bold px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300">إخفاء</button>' +
        '</div>' +
        '<div class="space-y-2">' +
        P43_DONE_SERIES.map(function (s) {
            var subj = (typeof subjectNameById === 'function') ? subjectNameById(s.subjectId) : '';
            var total = (s.items || []).length;
            return '<div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-900">' +
                '<div class="min-w-0 flex-1">' +
                '<p class="text-sm font-bold text-slate-900 dark:text-white truncate">' + escapeHtml(s.title || 'سلسلة') + '</p>' +
                '<p class="text-[10px] font-bold text-slate-500 dark:text-slate-400">' + escapeHtml(subj) + ' · ' + total + ' تمرين ✓' + (s.ref ? ' · ' + escapeHtml(s.ref) : '') + '</p>' +
                '</div>' +
                '<div class="flex items-center gap-1 flex-shrink-0">' +
                (s.file ? '<button type="button" onclick="openSeriesFile(\'' + s.id + '\')" title="المرفق" class="w-7 h-7 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950"><i class="fa-solid fa-paperclip text-xs"></i></button>' : '') +
                '<button type="button" onclick="resetSeriesItems(\'' + s.id + '\')" title="إرجاع للتقدم" class="px-2 h-7 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold">إرجاع</button>' +
                '<button type="button" onclick="openSeriesModal(\'' + s.id + '\')" title="تعديل" class="w-7 h-7 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"><i class="fa-solid fa-pen text-xs"></i></button>' +
                '<button type="button" onclick="deleteSeries(\'' + s.id + '\')" title="حذف" class="w-7 h-7 rounded-lg text-slate-400 hover:bg-red-100 hover:text-red-600"><i class="fa-solid fa-trash-can text-xs"></i></button>' +
                '</div></div>';
        }).join('') +
        '</div>';
};

window.p43ToggleSeriesDone = function () {
    if (!P43_DONE_SERIES.length) {
        if (typeof showToast === 'function') showToast('لا توجد سلاسل مكتملة بعد');
        return;
    }
    P43_DONE_OPEN = !P43_DONE_OPEN;
    p43RenderSeriesDone(P43_DONE_SERIES);
};

/* ============================================================
   3) الثلاثيات: بطاقات مراقبة / تأليفي (لكل واحدة نسخة خاصة)
   ============================================================ */
function p43ResultTypeData(termFilter, type) {
    var arr = (typeof CURRENT_RESULTS !== 'undefined' && CURRENT_RESULTS) ? CURRENT_RESULTS.slice() : [];
    if (termFilter !== 'all') {
        var tn = parseInt(termFilter, 10);
        arr = arr.filter(function (r) { return getTermForDate(r.exam_date) === tn; });
    }
    if (type === 'control') arr = arr.filter(function (r) { return String(r.exam_type || '').indexOf('control') === 0; });
    if (type === 'synthesis') arr = arr.filter(function (r) { return String(r.exam_type || '') === 'synthesis'; });
    var avg = (typeof calculateWeightedAverage === 'function') ? calculateWeightedAverage(arr) : null;
    return { count: arr.length, avg: avg };
}

function p43EnsureTypeCards() {
    var bar = document.getElementById('p42TermBar');
    if (!bar) return null;
    var host = document.getElementById('p43TypeCards');
    if (!host) {
        host = document.createElement('div');
        host.id = 'p43TypeCards';
        host.className = 'p43-type-cards';
        if (bar.parentNode) bar.parentNode.insertBefore(host, bar.nextSibling);
    }
    return host;
}

function p43RenderTypeCards() {
    var host = p43EnsureTypeCards();
    if (!host) return;
    var term = (typeof CURRENT_RESULTS_TERM !== 'undefined') ? CURRENT_RESULTS_TERM : 'all';
    var cur = (typeof P42_TYPE_FILTER !== 'undefined') ? P42_TYPE_FILTER : 'all';
    var defs = [
        { key: 'all', label: 'كل النتائج', icon: 'fa-list-check', sub: 'مراقبة + تأليفي' },
        { key: 'control', label: 'مراقبة', icon: 'fa-clipboard-question', sub: 'مراقبة 1 و 2' },
        { key: 'synthesis', label: 'تأليفي', icon: 'fa-file-pen', sub: 'الاختبار التأليفي' }
    ];
    host.innerHTML = defs.map(function (d) {
        var st = p43ResultTypeData(term, d.key);
        var active = cur === d.key;
        return '<button type="button" onclick="p42SetType(\'' + d.key + '\')" class="p43-type-card' + (active ? ' active' : '') + '">' +
            '<div class="flex items-center gap-1.5 text-[11px] font-black"><i class="fa-solid ' + d.icon + '"></i>' + d.label + '</div>' +
            '<div class="p43-type-avg">' + (st.avg === null ? '—' : st.avg.toFixed(2)) + '</div>' +
            '<div class="text-[10px] font-bold opacity-80">' + st.count + ' نتيجة</div></button>';
    }).join('');
}

var _p43RenderResults = renderResults;
renderResults = function () {
    _p43RenderResults();
    try { p43RenderTypeCards(); } catch (e) { }
};
var _p43P42SetType = p42SetType;
p42SetType = function (v) {
    _p43P42SetType(v);
    try { p43RenderTypeCards(); } catch (e) { }
};
var _p43SetTermFilter = setResultsTermFilter;
setResultsTermFilter = function (v) {
    _p43SetTermFilter(v);
    try { p43RenderTypeCards(); } catch (e) { }
};

/* ============================================================
   4) المتجر: ضمان العرض عند فتح التبويب
   ============================================================ */
var _p43SwitchTab = switchTab;
switchTab = function (tab) {
    _p43SwitchTab(tab);
    if (tab === 'store') {
        try {
            if (typeof p42InitStore === 'function') p42InitStore();
            if (typeof renderRewards === 'function') renderRewards();
            var hasShop = typeof rewardsState !== 'undefined' && rewardsState && rewardsState.shop && rewardsState.shop.length;
            if (!hasShop && typeof loadRewards === 'function') loadRewards();
        } catch (e) { }
    }
    if (tab === 'results') { try { p43RenderTypeCards(); } catch (e) { } }
};

/* ============================================================
   5) الذكاء الاصطناعي يتحكم في التطبيق
   ============================================================ */
function p43Norm(s) {
    return String(s || '')
        .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/[’'`]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function p43ToDateStr(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function p43AddDays(n) {
    var d = new Date();
    d.setDate(d.getDate() + n);
    return p43ToDateStr(d);
}
function p43ParseDue(raw) {
    var n = p43Norm(raw);
    if (n.indexOf('بعد غد') !== -1) return p43AddDays(2);
    if (n.indexOf('غدا') !== -1 || n.indexOf('غدًا') !== -1 || n.indexOf('tomorrow') !== -1) return p43AddDays(1);
    if (n.indexOf('اليوم') !== -1 || n.indexOf('today') !== -1) return p43ToDateStr(new Date());
    var m = n.match(/بعد\s+(\d+)\s*(?:يوم|ايام|أيام)/);
    if (m) return p43AddDays(parseInt(m[1], 10));
    if (n.indexOf('بعد يومين') !== -1) return p43AddDays(2);
    m = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[0];
    m = raw.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
    if (m) {
        var y = m[3] ? (m[3].length === 2 ? '20' + m[3] : m[3]) : new Date().getFullYear();
        return y + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[1]).padStart(2, '0');
    }
    var dayMap = { 'الاثنين': 1, 'الثلاثاء': 2, 'الاربعاء': 3, 'الخميس': 4, 'الجمعه': 5, 'السبت': 6, 'الاحد': 0, 'monday': 1, 'tuesday': 2, 'wednesday': 3, 'thursday': 4, 'friday': 5, 'saturday': 6, 'sunday': 0 };
    var keys = Object.keys(dayMap);
    for (var i = 0; i < keys.length; i++) {
        if (n.indexOf(keys[i]) !== -1) {
            var now = new Date();
            var diff = (dayMap[keys[i]] - now.getDay() + 7) % 7;
            if (diff === 0) diff = 7;
            return p43AddDays(diff);
        }
    }
    return p43AddDays(3);
}
function p43StripDueWords(s) {
    return String(s || '')
        .replace(/(?:الموعد|موعد)?\s*(?:بعد\s+غد|غدًا|غدا|غداً|اليوم|بعد\s+\d+\s*(?:يوم|أيام|ايام)|بعد\s+يومين)/g, ' ')
        .replace(/يوم\s+(?:السبت|الأحد|الاحد|الاثنين|الإثنين|الثلاثاء|الأربعاء|الاربعاء|الخميس|الجمعة|الجمعه)/g, ' ')
        .replace(/\b(?:tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi, ' ')
        .trim();
}

function p43SubjectNames(s) {
    var out = [];
    if (!s) return out;
    if (s.name && typeof s.name === 'object') {
        if (s.name.ar) out.push(s.name.ar);
        if (s.name.fr) out.push(s.name.fr);
        if (s.name.en) out.push(s.name.en);
    } else if (s.name) out.push(String(s.name));
    if (s.title_ar) out.push(String(s.title_ar));
    if (s.title_fr) out.push(String(s.title_fr));
    if (s.title_en) out.push(String(s.title_en));
    return out.filter(Boolean);
}

function p43MatchSubjectIn(raw) {
    var n = p43Norm(raw);
    var best = null, bestLen = 0;
    (appState.subjects || []).forEach(function (s) {
        p43SubjectNames(s).forEach(function (nm) {
            var nn = p43Norm(nm);
            if (nn && n.indexOf(nn) !== -1 && nn.length > bestLen) { best = s; bestLen = nn.length; }
        });
    });
    return best;
}

function p43FindOrCreateSubject(raw, createNew) {
    var best = p43MatchSubjectIn(raw);
    if (best) return best;
    var m = String(raw).match(/(?:في|ب)\s*مادة\s+([^،,.:؛\n]+?)(?=\s+(?:بعنوان|عنوان|الموعد|موعد|عدد|يوم|غدا|غدًا|اليوم|بعد|تفاصيل|في|عن|:)|[،,.:؛\n]|$)/);
    if (!m) {
        m = String(raw).match(/(?:في|ب)\s+([^،,.:؛\n]+?)(?=\s+(?:بعنوان|عنوان|الموعد|موعد|عدد|يوم|غدا|غدًا|اليوم|بعد|تفاصيل|:)|[،,.:؛\n]|$)/);
    }
    if (!m) return null;
    var nm = m[1].trim();
    if (!nm || nm.length > 40) return null;
    if (!createNew) return { _tempName: nm };
    var s = { id: 'subj_' + Date.now(), name: { ar: nm, fr: nm, en: nm }, items: [] };
    appState.subjects.push(s);
    return s;
}

function p43RemoveSubjectWords(title, subj) {
    var t = String(title || '');
    p43SubjectNames(subj).forEach(function (nm) {
        if (!nm) return;
        var re = new RegExp(String(nm).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        t = t.replace(re, ' ');
    });
    return t;
}

function p43CleanTitle(s) {
    var t = String(s || '')
        .replace(/^[\s،,.:؛\-]+|[\s،,.:؛\-]+$/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    t = t.replace(/(^|\s)ال(?=\s|$)/g, ' ').replace(/\s{2,}/g, ' ').trim();
    return t;
}

var P43_TAB_MAP = [
    ['قائمه المراجعه', 'checklist'], ['الرئيسيه', 'checklist'], ['قائمه', 'checklist'], ['المراجعه', 'checklist'], ['checklist', 'checklist'], ['home', 'checklist'],
    ['جدول الاوقات', 'timetable'], ['الجدول', 'timetable'], ['الجدول الزمني', 'timetable'], ['timetable', 'timetable'],
    ['الواجبات', 'homework'], ['واجبات', 'homework'], ['homework', 'homework'],
    ['الاحصائيات', 'stats'], ['احصائيات', 'stats'], ['stats', 'stats'],
    ['النتائج', 'results'], ['نتائج', 'results'], ['results', 'results'],
    ['التقدم', 'progress'], ['تقدم', 'progress'], ['progress', 'progress'],
    ['المتجر', 'store'], ['متجر', 'store'], ['store', 'store'], ['shop', 'store'],
    ['التقارير', 'reports'], ['تقارير', 'reports'], ['reports', 'reports'],
    ['الدروس الخصوصيه', 'tutoring'], ['دروس خصوصيه', 'tutoring'], ['tutoring', 'tutoring'],
    ['التحضير', 'preparation'], ['تحضير', 'preparation'], ['preparation', 'preparation'],
    ['الفروض', 'fards'], ['فروض', 'fards'], ['fards', 'fards'],
    ['السلاسل', 'series'], ['سلاسل', 'series'], ['series', 'series'],
    ['الملاحظات', 'notes'], ['ملاحظات', 'notes'], ['notes', 'notes'],
    ['الحاسبه', 'calculator'], ['calculator', 'calculator'],
    ['المجتمع', 'social'], ['الاجتماعيه', 'social'], ['social', 'social']
];
function p43ResolveTab(name) {
    var n = p43Norm(name);
    if (!n) return null;
    var found = null, bestLen = 0;
    P43_TAB_MAP.forEach(function (pair) {
        if (n.indexOf(pair[0]) !== -1 && pair[0].length > bestLen) { found = pair[1]; bestLen = pair[0].length; }
    });
    return found;
}

function p43ParseLocal(raw) {
    var txt = String(raw || '').trim();
    var n = p43Norm(txt);
    if (!n) return null;

    /* فتح تبويب */
    var tm = txt.match(/^(?:افتح|اذهب\s*(?:إلى|الى|الي|ل)|روح\s*(?:إلى|الى|الي|ل)|انتقل\s*(?:إلى|الى|الي|ل)|open|go\s+to)\s+(?:تبويب\s+)?(.+)$/i);
    if (tm) {
        var tab = p43ResolveTab(tm[1]);
        if (tab) return { action: 'open_tab', params: { tab: tab } };
    }

    /* اللغة */
    if (n.indexOf('لغه') !== -1 || n.indexOf('language') !== -1 || n.indexOf('بالفرنسيه') !== -1 || n.indexOf('بالانجليزيه') !== -1 || n.indexOf('بالعربيه') !== -1) {
        var lang = null;
        if (n.indexOf('فرنس') !== -1 || n.indexOf('french') !== -1) lang = 'fr';
        else if (n.indexOf('انجليز') !== -1 || n.indexOf('english') !== -1) lang = 'en';
        else if (n.indexOf('عرب') !== -1 || n.indexOf('arabic') !== -1) lang = 'ar';
        if (lang) return { action: 'set_language', params: { lang: lang } };
    }

    /* الوضع الليلي / النهاري */
    if (n.indexOf('الوضع الليلي') !== -1 || n.indexOf('الوضع المظلم') !== -1 || n.indexOf('dark mode') !== -1 || n.indexOf('الوضع الداكن') !== -1) {
        return { action: 'toggle_dark', params: { value: true } };
    }
    if (n.indexOf('الوضع النهاري') !== -1 || n.indexOf('الوضع الفاتح') !== -1 || n.indexOf('light mode') !== -1) {
        return { action: 'toggle_dark', params: { value: false } };
    }

    /* حذف */
    var del = txt.match(/^(?:احذف|امسح|ازل|delete|remove)\s+(?:ال)?(ملاحظة|ملاحظه|سلسلة|سلسله|واجب|note|series|homework)\s+(.+)$/i);
    if (del) {
        var kind = p43Norm(del[1]);
        var title = p43CleanTitle(p43StripDueWords(del[2]));
        if (kind.indexOf('ملاحظ') !== -1 || kind === 'note') return { action: 'delete_note', params: { title: title } };
        if (kind.indexOf('سلسل') !== -1 || kind === 'series') return { action: 'delete_series', params: { title: title } };
        return { action: 'delete_homework', params: { title: title } };
    }

    /* إكمال واجب */
    var comp = txt.match(/^(?:اكمل|أكمل|انهي|أنهي|انجز|أنجز|علم|ضع\s+علامة|complete|finish)\s+(?:ال)?(واجب|واجبا|homework)?\s*(.+)$/i);
    if (comp && (comp[1] || n.indexOf('واجب') !== -1 || n.indexOf('homework') !== -1)) {
        var ct = p43CleanTitle(p43StripDueWords(comp[2]));
        if (ct) return { action: 'complete_homework', params: { title: ct } };
    }

    /* تعليم عنصر / درس كمكتمل */
    var tog = txt.match(/^(?:علم|علّم|ضع\s+علامة(?:\s+على)?|أنجز|انجز|check)\s+(?:عنصر|درس|تمرين|مهمة|item|lesson)?\s*(.+)$/i);
    if (tog) {
        var tRest = tog[1].trim();
        var tTail = tRest.match(/\s+(?:في|ب)\s+(?:مادة\s+)?(.+)$/);
        var tSubj = p43FindOrCreateSubject(tRest, false);
        var tText = tRest;
        if (tTail && p43MatchSubjectIn(tTail[1])) tText = tRest.slice(0, tTail.index);
        if (tSubj && !tSubj._tempName && tSubj.id) tText = p43RemoveSubjectWords(tText, tSubj);
        tText = p43CleanTitle(tText);
        if (tText && tSubj && !tSubj._tempName && tSubj.id) {
            return { action: 'toggle_item', params: { subjectId: tSubj.id, subject: displayName(tSubj), text: tText } };
        }
    }

    /* إضافة واجب */
    if (/^(?:أ?ضف|اضف|اضافه|سجل|add|new)\s+(?:لي\s+)?(?:واجب|واجبا|الواجب|homework|a\s+homework)/i.test(txt)) {
        var hRest = txt.replace(/^(?:أ?ضف|اضف|اضافه|سجل|add|new)\s+(?:لي\s+)?(?:واجبا?|الواجب|homework|a\s+homework)\s*/i, '');
        var hSubj = p43FindOrCreateSubject(hRest, false);
        var hDue = p43ParseDue(hRest);
        var hTitle = '';
        var hTitleM = hRest.match(/(?:بعنوان|عنوان|موضوع)\s*:?\s*(.+)$/i);
        if (hTitleM) hTitle = hTitleM[1];
        else if (hRest.indexOf(':') !== -1) hTitle = hRest.slice(hRest.indexOf(':') + 1);
        else hTitle = hRest;
        hTitle = p43StripDueWords(hTitle);
        if (hSubj) hTitle = p43RemoveSubjectWords(hTitle, hSubj);
        hTitle = hTitle.replace(/(?:في|ب)\s*مادة\s+[^ ]*\s*/g, ' ').replace(/(?:في|ب)\s+/g, ' ');
        hTitle = p43CleanTitle(hTitle.replace(/تفاصيل.*$/i, ''));
        if (!hTitle) hTitle = 'واجب';
        var hDetails = '';
        var hDetM = hRest.match(/(?:تفاصيل|التفاصيل|شرح)\s*:?\s*(.+)$/i);
        if (hDetM) hDetails = hDetM[1].trim();
        return { action: 'add_homework', params: { subjectId: hSubj && hSubj.id ? hSubj.id : null, subjectName: hSubj && hSubj._tempName ? hSubj._tempName : '', title: hTitle, due: hDue, details: hDetails, priority: /عاجل|مهم|urgent/i.test(txt) ? 'urgent' : 'normal' } };
    }

    /* إضافة ملاحظة */
    var noteM = txt.match(/^(?:أ?ضف|اضف|سجل|اكتب|add|new)\s+(?:لي\s+)?(?:ملاحظة|ملاحظه|note)\s*(.*)$/i);
    if (noteM) {
        var nRest = noteM[1].trim();
        var nSubj = p43FindOrCreateSubject(nRest, false);
        var nTitle = '', nContent = '';
        var byTitle = nRest.match(/(?:بعنوان|عنوان)\s*:?\s*(.+)$/i);
        var body = byTitle ? byTitle[1] : nRest;
        var colon = body.indexOf(':');
        var sep = body.match(/\s[-—]\s/);
        if (colon !== -1) {
            nTitle = body.slice(0, colon);
            nContent = body.slice(colon + 1).trim();
        } else if (sep) {
            nTitle = body.slice(0, sep.index);
            nContent = body.slice(sep.index + sep[0].length).trim();
        } else {
            nTitle = body;
        }
        if (nSubj) nTitle = p43RemoveSubjectWords(nTitle, nSubj);
        nTitle = p43CleanTitle(nTitle.replace(/(?:في|ب)\s*مادة\s+[^ ]*\s*/g, ' ').replace(/^(?:في|ب)\s+/,''));
        if (!nTitle) nTitle = 'ملاحظة';
        return { action: 'add_note', params: { subjectId: nSubj && nSubj.id ? nSubj.id : null, subjectName: nSubj && nSubj._tempName ? nSubj._tempName : '', title: nTitle, content: nContent } };
    }

    /* إضافة سلسلة */
    var serM = txt.match(/^(?:أ?ضف|اضف|سجل|add|new)\s+(?:لي\s+)?(?:سلسلة|سلسله|سلسلت|series)\s*(.*)$/i);
    if (serM) {
        var sRest = serM[1].trim();
        var sSubj = p43FindOrCreateSubject(sRest, false);
        var sTitle = '';
        var sTitleM = sRest.match(/(?:بعنوان|عنوان)\s*:?\s*(.+)$/i);
        if (sTitleM) sTitle = sTitleM[1];
        var sCount = 5;
        var sCountM = sRest.match(/(\d+)\s*(?:تمرين|تمارين|سؤال|أسئلة|اسئله)?/);
        if (sCountM) sCount = Math.max(1, Math.min(60, parseInt(sCountM[1], 10)));
        else if (/عشرين|20/.test(p43Norm(sRest))) sCount = 20;
        sTitle = p43CleanTitle(String(sTitle || '').replace(/(?:في|ب)\s*مادة\s+[^ ]*\s*/g, ' ').replace(/(?:عدد|بعدد|بـ|ب)\s*\d+.*$/i, '').replace(/(?:في|ب)\s+/g, ' '));
        if (sSubj) sTitle = p43CleanTitle(p43RemoveSubjectWords(sTitle, sSubj));
        if (!sTitle) sTitle = 'سلسلة ' + ((sSubj && sSubj._tempName) || (sSubj ? displayName(sSubj) : ''));
        return { action: 'add_series', params: { subjectId: sSubj && sSubj.id ? sSubj.id : null, subjectName: sSubj && sSubj._tempName ? sSubj._tempName : '', title: sTitle, count: sCount } };
    }

    /* إضافة عنصر/درس/تمرين */
    var itemM = txt.match(/^(?:أ?ضف|اضف|سجل|add)\s+(?:لي\s+)?(?:عنصر|درس|تمرين|مهمة|item|lesson)\s+(.+)$/i);
    if (itemM) {
        var iRest = itemM[1].trim();
        var iSubj = p43FindOrCreateSubject(iRest, true);
        var iText = iRest;
        var iTail = iRest.match(/\s+(?:في|ب)\s+(?:مادة\s+)?(.+)$/);
        if (iTail && p43MatchSubjectIn(iTail[1])) iText = iRest.slice(0, iTail.index);
        iText = p43StripDueWords(iText).replace(/(?:في|ب)\s*مادة\s+[^ ]*(?:\s+.*)?$/i, ' ');
        if (iSubj) iText = p43RemoveSubjectWords(iText, iSubj);
        iText = p43CleanTitle(iText.replace(/^(?:في|ب)\s+/i, ''));
        if (iSubj && iSubj._tempName) {
            iSubj = null; /* مادة جديدة غير معروفة: لا نضيف عنصراً بلا مادة */
        }
        if (iText && iSubj) return { action: 'add_item', params: { subjectId: iSubj.id, text: iText } };
    }

    /* إضافة مادة */
    var subM = txt.match(/^(?:أ?ضف|اضف|انشئ|سجل|add|new)\s+(?:لي\s+)?(?:مادة|ماده|subject)\s*(.+)$/i);
    if (subM) {
        var subName = p43CleanTitle(subM[1].replace(/(?:جديدة|جديده|new)/gi, ''));
        if (subName) return { action: 'add_subject', params: { name: subName } };
    }

    /* إضافة فرض */
    var fardM = txt.match(/^(?:أ?ضف|اضف|سجل|add)\s+(?:لي\s+)?(?:فرض|فرضا|فرضاً|fard)\s*(.*)$/i);
    if (fardM) {
        var fRest = fardM[1].trim();
        var fSubj = p43FindOrCreateSubject(fRest, true);
        var fDate = p43ParseDue(fRest);
        var fType = 'control1';
        var fn = p43Norm(fRest);
        if (fn.indexOf('تاليفي') !== -1 || fn.indexOf('تأليفي') !== -1 || fn.indexOf('synthesis') !== -1) fType = 'synthesis';
        else if (fn.indexOf('مراقبه 2') !== -1 || fn.indexOf('مراقبة 2') !== -1 || fn.indexOf('control2') !== -1) fType = 'control2';
        var fTimeM = fRest.match(/(\d{1,2}):(\d{2})/);
        var fTime = fTimeM ? (String(fTimeM[1]).padStart(2, '0') + ':' + fTimeM[2]) : '';
        if (fSubj && fSubj.id) return { action: 'add_fard', params: { subjectId: fSubj.id, examType: fType, date: fDate, timeStart: fTime, timeEnd: '' } };
    }

    /* تسجيل نتيجة (إنجليزي أو صيغة منظمة) */
    var resM = txt.match(/(?:اخذت|أخذت|جبت|حصلت\s+على|تحصلت\s+على|نلت|got|scored)\s+(?:العدد\s+|العلامة\s+|نقطة\s+)?([0-9]+(?:[.,][0-9]+)?)(?:\s*(?:\/|من|out\s+of)\s*([0-9]+))?\s*(?:في|ب|in)\s*(?:مادة\s+|subject\s+|math|the\s+subject\s+)?(.+)/i);
    if (resM) {
        var rScore = parseFloat(String(resM[1]).replace(',', '.'));
        var rMax = resM[2] ? parseFloat(resM[2]) : 20;
        var rRaw = String(resM[3] || '').replace(/\s+(الثلاثي|ثلاثي|مراقبة|تأليفي|تاليفي|يوم\s+\S+|غدا|غدًا|اليوم).*$/i, '').trim();
        var rSubj = p43FindOrCreateSubject(rRaw, false);
        var rn = p43Norm(txt);
        var rType = 'control1';
        if (rn.indexOf('تاليفي') !== -1 || rn.indexOf('تأليفي') !== -1) rType = 'synthesis';
        else if (rn.indexOf('مراقبه 2') !== -1 || rn.indexOf('control2') !== -1) rType = 'control2';
        if (rSubj && !rSubj._tempName && !isNaN(rScore)) {
            var rHasDate = /(?:اليوم|غدا|غدًا|بعد\s+(?:غد|\d+|يومين)|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}|يوم\s+(?:السبت|الأحد|الاحد|الاثنين|الإثنين|الثلاثاء|الأربعاء|الاربعاء|الخميس|الجمعة|الجمعه))/.test(txt);
            return { action: 'add_result', params: { subjectId: rSubj.id, score: rScore, max: rMax, examType: rType, date: rHasDate ? p43ParseDue(txt) : '' } };
        }
    }

    return null;
}

function p43FindItemText(subject, text) {
    var arr = [];
    if (!subject) return arr;
    if (subject.sections) subject.sections.forEach(function (sec) { arr = arr.concat(sec.items || []); });
    else if (subject.items) arr = subject.items;
    return arr;
}

function p43PushUser(txt) {
    try {
        if (window.aiState && aiState.messages) {
            aiState.messages.push({ role: 'user', content: txt, timestamp: Date.now() });
            if (typeof renderAIMessages === 'function') renderAIMessages();
        }
    } catch (e) { }
}
function p43PushBot(txt) {
    try {
        if (window.aiState && aiState.messages) {
            aiState.messages.push({ role: 'model', content: txt, timestamp: Date.now() });
            if (typeof renderAIMessages === 'function') renderAIMessages();
        }
    } catch (e) { }
    if (typeof showToast === 'function') showToast(txt.length > 100 ? txt.slice(0, 100) + '…' : txt);
}

function p43EnsureSubject(subjectId, subjectName) {
    if (subjectId) {
        var s = (typeof findSubjectById === 'function') ? findSubjectById(subjectId) : null;
        if (s) return s;
    }
    if (subjectName) {
        var found = p43MatchSubjectIn(subjectName);
        if (found) return found;
        var ns = { id: 'subj_' + Date.now(), name: { ar: subjectName, fr: subjectName, en: subjectName }, items: [] };
        appState.subjects.push(ns);
        return ns;
    }
    return null;
}

function p43ExecuteCommand(action, params, rawText) {
    params = params || {};
    try {
        /* فتح تبويب */
        if (action === 'open_tab') {
            var tab = p43ResolveTab(params.tab || '') || params.tab;
            if (tab && typeof switchTab === 'function') {
                switchTab(tab);
                p43PushBot('✓ فتحت التبويب: ' + tab);
                return true;
            }
            p43PushBot('❌ لم أعرف التبويب المطلوب');
            return true;
        }
        /* الوضع الليلي */
        if (action === 'toggle_dark') {
            appState.darkMode = (params.value === undefined) ? !appState.darkMode : !!params.value;
            if (typeof applyTheme === 'function') applyTheme();
            if (typeof saveState === 'function') saveState();
            p43PushBot(appState.darkMode ? '✓ فعّلت الوضع الليلي' : '✓ فعّلت الوضع النهاري');
            return true;
        }
        /* اللغة */
        if (action === 'set_language') {
            var lang = String(params.lang || '').toLowerCase();
            if (['ar', 'fr', 'en'].indexOf(lang) === -1) lang = lang.indexOf('fr') === 0 ? 'fr' : (lang.indexOf('en') === 0 ? 'en' : 'ar');
            if (typeof changeLanguage === 'function') changeLanguage(lang);
            p43PushBot('✓ غيّرت اللغة إلى ' + (lang === 'ar' ? 'العربية' : (lang === 'fr' ? 'الفرنسية' : 'الإنجليزية')));
            return true;
        }
        /* إضافة مادة */
        if (action === 'add_subject') {
            var nm = p43CleanTitle(params.name || '');
            if (!nm) { p43PushBot('❌ اكتب اسم المادة'); return true; }
            var dup = (appState.subjects || []).filter(function (s) { return p43Norm(displayName(s)) === p43Norm(nm); })[0];
            if (dup) { p43PushBot('المادة «' + nm + '» موجودة من قبل'); return true; }
            var subj = { id: 'subj_' + Date.now(), name: { ar: nm, fr: nm, en: nm }, items: [] };
            appState.subjects.push(subj);
            if (typeof renderSubjects === 'function') renderSubjects();
            if (typeof updateProgress === 'function') updateProgress();
            if (typeof saveState === 'function') saveState();
            p43PushBot('✓ أضفت المادة: ' + nm);
            return true;
        }
        /* إضافة عنصر */
        if (action === 'add_item') {
            var isubj = p43EnsureSubject(params.subjectId, params.subject || params.subjectName);
            if (!isubj) { p43PushBot('❌ لم أجد المادة المطلوبة'); return true; }
            var text = p43CleanTitle(params.text || '');
            if (!text) { p43PushBot('❌ اكتب اسم الدرس أو العنصر'); return true; }
            var arr = null;
            if (isubj.sections && isubj.sections.length) { if (!isubj.sections[0].items) isubj.sections[0].items = []; arr = isubj.sections[0].items; }
            else { if (!isubj.items) isubj.items = []; arr = isubj.items; }
            arr.push({ code: text, checked: false, note: '', link: '', corrige: false, teacher: '', exercises: null });
            if (typeof renderSubjects === 'function') renderSubjects();
            if (typeof updateProgress === 'function') updateProgress();
            if (typeof saveState === 'function') saveState();
            p43PushBot('✓ أضفت «' + text + '» في مادة ' + displayName(isubj));
            return true;
        }
        /* تعليم عنصر */
        if (action === 'toggle_item') {
            var tsubj = p43EnsureSubject(params.subjectId, params.subject || '');
            if (!tsubj) { p43PushBot('❌ لم أجد المادة المطلوبة'); return true; }
            var q = p43Norm(params.text || '');
            var list = p43FindItemText(tsubj);
            var it = list.filter(function (x) { return q && (p43Norm(x.code || '').indexOf(q) !== -1 || q.indexOf(p43Norm(x.code || '')) !== -1); })[0];
            if (!it) { p43PushBot('❌ لم أجد عنصراً باسم «' + (params.text || '') + '» في ' + displayName(tsubj)); return true; }
            it.checked = !it.checked;
            if (typeof renderSubjects === 'function') renderSubjects();
            if (typeof updateProgress === 'function') updateProgress();
            if (typeof saveState === 'function') saveState();
            p43PushBot(it.checked ? ('✓ علّمت «' + it.code + '» كمكتمل') : ('↩️ ألغيت إكمال «' + it.code + '»'));
            return true;
        }
        /* إضافة واجب */
        if (action === 'add_homework') {
            var hsubj = p43EnsureSubject(params.subjectId, params.subject || params.subjectName);
            if (!hsubj) hsubj = (appState.subjects || [])[0] || null;
            var htitle = p43CleanTitle(params.title || '');
            if (!htitle) htitle = 'واجب';
            var hw = {
                id: 'hw_' + Date.now(),
                subjectId: hsubj ? hsubj.id : '',
                title: htitle,
                details: params.details || '',
                due: params.due || p43AddDays(3),
                priority: params.priority || 'normal',
                completed: false,
                file: null
            };
            appState.homework = appState.homework || [];
            appState.homework.push(hw);
            if (typeof renderHomework === 'function') renderHomework();
            if (typeof updateHwBadge === 'function') updateHwBadge();
            if (typeof renderSmartAssistant === 'function') renderSmartAssistant();
            if (typeof saveState === 'function') saveState();
            p43PushBot('✓ أضفت واجب «' + htitle + '»' + (hsubj ? ' في ' + displayName(hsubj) : '') + ' (الموعد: ' + hw.due + ')');
            return true;
        }
        /* إكمال واجب */
        if (action === 'complete_homework') {
            var cq = p43Norm(params.title || '');
            var hs = (appState.homework || []).filter(function (h) { return cq && (p43Norm(h.title || '').indexOf(cq) !== -1 || cq.indexOf(p43Norm(h.title || '')) !== -1); });
            if (!hs.length) { p43PushBot('❌ لم أجد واجباً بعنوان «' + (params.title || '') + '»'); return true; }
            hs.forEach(function (h) { h.completed = true; });
            if (typeof renderHomework === 'function') renderHomework();
            if (typeof updateHwBadge === 'function') updateHwBadge();
            if (typeof saveState === 'function') saveState();
            p43PushBot('✓ علّمت الواجب «' + hs[0].title + '» كمكتمل');
            return true;
        }
        /* حذف واجب */
        if (action === 'delete_homework') {
            var dq = p43Norm(params.title || '');
            var before = (appState.homework || []).length;
            appState.homework = (appState.homework || []).filter(function (h) { return !(dq && (p43Norm(h.title || '').indexOf(dq) !== -1 || dq.indexOf(p43Norm(h.title || '')) !== -1)); });
            if (appState.homework.length === before) { p43PushBot('❌ لم أجد واجباً بعنوان «' + (params.title || '') + '»'); return true; }
            if (typeof renderHomework === 'function') renderHomework();
            if (typeof updateHwBadge === 'function') updateHwBadge();
            if (typeof saveState === 'function') saveState();
            p43PushBot('✓ حذفت الواجب «' + params.title + '»');
            return true;
        }
        /* إضافة ملاحظة */
        if (action === 'add_note') {
            var nsubj = p43EnsureSubject(params.subjectId, params.subject || params.subjectName);
            var ntitle = p43CleanTitle(params.title || '');
            if (!ntitle) ntitle = 'ملاحظة';
            if (!appState.notes) appState.notes = [];
            appState.notes.push({
                id: 'note_' + Date.now(),
                subjectId: nsubj ? nsubj.id : '',
                title: ntitle,
                content: params.content || '',
                color: 'amber',
                pinned: false,
                updatedAt: Date.now()
            });
            if (typeof renderNotes === 'function') renderNotes();
            if (typeof saveState === 'function') saveState();
            p43PushBot('✓ أضفت ملاحظة «' + ntitle + '»' + (nsubj ? ' في ' + displayName(nsubj) : ''));
            return true;
        }
        /* حذف ملاحظة */
        if (action === 'delete_note') {
            var ndq = p43Norm(params.title || '');
            var nbefore = (appState.notes || []).length;
            appState.notes = (appState.notes || []).filter(function (x) { return !(ndq && (p43Norm(x.title || '').indexOf(ndq) !== -1 || ndq.indexOf(p43Norm(x.title || '')) !== -1)); });
            if (appState.notes.length === nbefore) { p43PushBot('❌ لم أجد ملاحظة بعنوان «' + (params.title || '') + '»'); return true; }
            if (typeof renderNotes === 'function') renderNotes();
            if (typeof saveState === 'function') saveState();
            p43PushBot('✓ حذفت الملاحظة «' + params.title + '»');
            return true;
        }
        /* إضافة سلسلة */
        if (action === 'add_series') {
            var ssubj = p43EnsureSubject(params.subjectId, params.subject || params.subjectName);
            var stitle = p43CleanTitle(params.title || '');
            if (!stitle) stitle = 'سلسلة' + (ssubj ? ' ' + displayName(ssubj) : '');
            var count = parseInt(params.count, 10);
            if (isNaN(count) || count < 1) count = 5;
            count = Math.min(count, 60);
            var sItems = [];
            for (var i = 1; i <= count; i++) sItems.push({ n: i, checked: false });
            if (!appState.series) appState.series = [];
            appState.series.push({ id: 'ser_' + Date.now(), subjectId: ssubj ? ssubj.id : '', title: stitle, ref: '', items: sItems, done: 0 });
            if (typeof renderSeries === 'function') renderSeries();
            if (typeof saveState === 'function') saveState();
            p43PushBot('✓ أضفت سلسلة «' + stitle + '» بـ ' + count + ' تمرين' + (ssubj ? ' في ' + displayName(ssubj) : ''));
            return true;
        }
        /* حذف سلسلة */
        if (action === 'delete_series') {
            var sdq = p43Norm(params.title || '');
            var sbefore = (appState.series || []).length;
            appState.series = (appState.series || []).filter(function (x) { return !(sdq && (p43Norm(x.title || '').indexOf(sdq) !== -1 || sdq.indexOf(p43Norm(x.title || '')) !== -1)); });
            if (appState.series.length === sbefore) { p43PushBot('❌ لم أجد سلسلة بعنوان «' + (params.title || '') + '»'); return true; }
            if (typeof renderSeries === 'function') renderSeries();
            if (typeof saveState === 'function') saveState();
            p43PushBot('✓ حذفت السلسلة «' + params.title + '»');
            return true;
        }
        /* إضافة فرض */
        if (action === 'add_fard') {
            var fsubj = p43EnsureSubject(params.subjectId, params.subject || params.subjectName);
            if (!fsubj) { p43PushBot('❌ لم أجد المادة المطلوبة'); return true; }
            var fdate = params.date || p43AddDays(3);
            var ftype = params.examType || 'control1';
            if (['control1', 'control2', 'synthesis', 'devoir', 'exam'].indexOf(ftype) === -1) ftype = 'control1';
            fetch('/api/exam-schedule', {
                method: 'POST', credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    subjectId: fsubj.id, subjectName: displayName(fsubj), examType: ftype,
                    examDate: fdate, timeStart: params.timeStart || '', timeEnd: params.timeEnd || '', room: '', note: ''
                })
            }).then(function (r) { return r.json(); }).then(function (d) {
                if (d && d.ok) {
                    if (typeof loadExamSchedule === 'function') loadExamSchedule();
                    p43PushBot('✓ أضفت فرضاً في ' + displayName(fsubj) + ' بتاريخ ' + fdate);
                } else {
                    p43PushBot('❌ تعذر حفظ الفرض: ' + ((d && d.message) || 'خطأ'));
                }
            }).catch(function () { p43PushBot('❌ خطأ في الاتصال لحفظ الفرض'); });
            return true;
        }
        /* تسجيل نتيجة */
        if (action === 'add_result') {
            var rsubj = p43EnsureSubject(params.subjectId, params.subject || params.subjectName);
            if (!rsubj) { p43PushBot('❌ لم أجد المادة المطلوبة'); return true; }
            var score = parseFloat(String(params.score).replace(',', '.'));
            if (isNaN(score)) { p43PushBot('❌ النتيجة غير صحيحة'); return true; }
            var maxScore = parseFloat(params.max) || 20;
            var etype = params.examType || 'control1';
            if (['control1', 'control2', 'synthesis'].indexOf(etype) === -1) etype = String(etype).indexOf('synth') !== -1 ? 'synthesis' : (String(etype).indexOf('2') !== -1 ? 'control2' : 'control1');
            var coef = (typeof CURRENT_COEFFICIENTS !== 'undefined' && CURRENT_COEFFICIENTS[rsubj.id]) || 1;
            var edate = params.date || p43ToDateStr(new Date());
            fetch('/api/results', {
                method: 'POST', credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ subjectId: rsubj.id, subjectName: displayName(rsubj), examType: etype, examDate: edate, score: score, maxScore: maxScore, coefficient: coef, note: '' })
            }).then(function (r) { return r.json(); }).then(function (d) {
                if (d && d.ok) {
                    if (typeof loadResults === 'function') loadResults();
                    p43PushBot('✓ سجّلت النتيجة ' + score + '/' + maxScore + ' في ' + displayName(rsubj));
                } else {
                    p43PushBot('❌ تعذر تسجيل النتيجة: ' + ((d && d.message) || 'خطأ'));
                }
            }).catch(function () { p43PushBot('❌ خطأ في الاتصال لتسجيل النتيجة'); });
            return true;
        }
        p43PushBot('❌ لم أفهم هذا الأمر');
        return true;
    } catch (err) {
        p43PushBot('❌ حدث خطأ أثناء التنفيذ');
        return true;
    }
}

var P43_ACTIONS = ['open_tab', 'toggle_dark', 'set_language', 'add_subject', 'add_item', 'toggle_item', 'add_homework', 'complete_homework', 'delete_homework', 'add_note', 'delete_note', 'add_series', 'delete_series', 'add_fard', 'add_result'];

var p43AiBusy = false;
var _p43SubmitAIQuestion = submitAIQuestion;
submitAIQuestion = function (e) {
    var input = document.getElementById('aiInput');
    var txt = input ? input.value.trim() : '';
    if (!txt) return _p43SubmitAIQuestion(e);

    /* 1) أوامر محلية سريعة */
    var local = p43ParseLocal(txt);
    if (local) {
        if (e && e.preventDefault) e.preventDefault();
        input.value = '';
        p43PushUser(txt);
        p43ExecuteCommand(local.action, local.params || {}, txt);
        return;
    }

    /* 2) اسأل الخادم إن كان الأمر يحتاج ذكاءً */
    if (p43AiBusy) return;
    if (e && e.preventDefault) e.preventDefault();
    p43AiBusy = true;
    fetch('/api/ai/action', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ message: txt })
    }).then(function (r) { return r.ok ? r.json() : { ok: false }; }).then(function (d) {
        p43AiBusy = false;
        if (d && d.ok && d.action && P43_ACTIONS.indexOf(d.action) !== -1) {
            if (input) input.value = '';
            p43PushUser(txt);
            p43ExecuteCommand(d.action, d.params || {}, txt);
        } else {
            /* ليس أمراً: محادثة عادية */
            _p43SubmitAIQuestion(e);
        }
    }).catch(function () {
        p43AiBusy = false;
        _p43SubmitAIQuestion(e);
    });
};

})();
