/* ============================================================
   p15.js — المرحلة 15: التقارير
   تقرير أسبوعي + SMTP + Google Calendar + Dashboard
   الإعدادات: appState.p15 → extras.p15 (تُحفظ عبر saveState)
   ============================================================ */
var P15_WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
var P15_DEFAULT_PREFS = { email: '', weeklyEmail: false, sendDay: 5, lastSentAt: null, lastSentWeek: null };
var p15State = { loading: false, report: null, smtp: false, error: null, examLoaded: false };

function p15Esc(v) {
    if (typeof escapeHtml === 'function') return escapeHtml(v == null ? '' : String(v));
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function p15GetPrefs() {
    if (!appState.p15 || typeof appState.p15 !== 'object') appState.p15 = {};
    var p = appState.p15;
    Object.keys(P15_DEFAULT_PREFS).forEach(function(k) {
        if (typeof p[k] === 'undefined' || p[k] === null) p[k] = P15_DEFAULT_PREFS[k];
    });
    p.email = String(p.email || '').trim();
    p.weeklyEmail = !!p.weeklyEmail;
    p.sendDay = parseInt(p.sendDay, 10);
    if (isNaN(p.sendDay) || p.sendDay < 0 || p.sendDay > 6) p.sendDay = 5;
    return p;
}

function p15SavePrefs() {
    p15GetPrefs();
    if (typeof saveState === 'function') saveState();
}

function p15DayKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function p15ShortDate(v) {
    var s = String(v || '').slice(0, 10);
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return s || '—';
    return m[3] + '/' + m[2];
}

function p15NextDay(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '').slice(0, 10));
    if (!m) return '';
    var d = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    d.setDate(d.getDate() + 1);
    return p15DayKey(d);
}

function p15FmtDateTime(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return String(v);
    var hh = String(d.getHours()).padStart(2, '0');
    var mm = String(d.getMinutes()).padStart(2, '0');
    return p15DayKey(d) + ' ' + hh + ':' + mm;
}

function p15SubjectName(s) {
    if (!s) return '—';
    var n = s.name;
    if (typeof n === 'string') return n;
    if (n && typeof n === 'object') return n.ar || n.fr || n.en || '—';
    return '—';
}

function p15SubjectById(id) {
    var arr = (typeof appState !== 'undefined' && appState && appState.subjects) ? appState.subjects : [];
    for (var i = 0; i < arr.length; i++) if (arr[i] && arr[i].id === id) return arr[i];
    return null;
}

/* ——— الأنماط ——— */
function p15StyleOnce() {
    if (document.getElementById('p15Style')) return;
    var st = document.createElement('style');
    st.id = 'p15Style';
    st.textContent = [
        '#tab-reports .p15-hero{background:linear-gradient(90deg,#0f766e,#0e7490);color:#fff;border-radius:16px;padding:16px;margin-bottom:16px;display:flex;align-items:center;gap:12px;box-shadow:0 8px 24px rgba(15,118,110,.22)}',
        '#tab-reports .p15-hero-icon{width:46px;height:46px;border-radius:14px;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0}',
        '#tab-reports .p15-hero-txt{flex:1;min-width:0}',
        '#tab-reports .p15-hero h3{margin:0;font-size:17px;font-weight:900}',
        '#tab-reports .p15-hero p{margin:2px 0 0;font-size:11px;opacity:.88}',
        '#tab-reports .p15-card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:14px;margin-bottom:14px;box-shadow:0 2px 10px rgba(15,23,42,.05)}',
        '.dark #tab-reports .p15-card{background:#1e293b;border-color:#334155}',
        '#tab-reports .p15-card-title{margin:0 0 10px;font-size:13px;font-weight:800;color:#0f172a}',
        '.dark #tab-reports .p15-card-title{color:#f1f5f9}',
        '#tab-reports .p15-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:10px;margin-bottom:14px}',
        '#tab-reports .p15-kpi{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:12px 8px;text-align:center}',
        '.dark #tab-reports .p15-kpi{background:#1e293b;border-color:#334155}',
        '#tab-reports .p15-kpi-icon{width:32px;height:32px;margin:0 auto 6px;border-radius:10px;background:#ccfbf1;color:#0f766e;display:flex;align-items:center;justify-content:center;font-size:13px}',
        '.dark #tab-reports .p15-kpi-icon{background:#134e4a;color:#5eead4}',
        '#tab-reports .p15-kpi-val{font-size:18px;font-weight:900;color:#0f172a;line-height:1.2}',
        '.dark #tab-reports .p15-kpi-val{color:#f1f5f9}',
        '#tab-reports .p15-kpi-lbl{font-size:10.5px;font-weight:700;color:#64748b;margin-top:2px}',
        '.dark #tab-reports .p15-kpi-lbl{color:#94a3b8}',
        '#tab-reports .p15-kpi-sub{font-size:9.5px;color:#94a3b8;margin-top:2px}',
        '#tab-reports .p15-bars{display:flex;align-items:flex-end;gap:6px;height:110px;padding-top:6px}',
        '#tab-reports .p15-bar-col{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}',
        '#tab-reports .p15-bar-wrap{height:74px;width:100%;display:flex;align-items:flex-end;justify-content:center}',
        '#tab-reports .p15-bar{width:70%;max-width:26px;min-height:3px;border-radius:6px 6px 0 0;background:#cbd5e1;transition:height .3s}',
        '#tab-reports .p15-bar.is-met{background:linear-gradient(180deg,#34d399,#0f766e)}',
        '.dark #tab-reports .p15-bar{background:#475569}',
        '.dark #tab-reports .p15-bar.is-met{background:linear-gradient(180deg,#34d399,#0d9488)}',
        '#tab-reports .p15-bar-lbl{font-size:10px;font-weight:700;color:#64748b}',
        '#tab-reports .p15-bar-sub{font-size:9px;color:#94a3b8;white-space:nowrap}',
        '#tab-reports .p15-hint{font-size:10.5px;color:#64748b;margin:6px 0 0}',
        '.dark #tab-reports .p15-hint{color:#94a3b8}',
        '#tab-reports .p15-subj{margin-bottom:8px}',
        '#tab-reports .p15-subj-head{display:flex;justify-content:space-between;gap:8px;font-size:11.5px;font-weight:700;color:#334155;margin-bottom:3px}',
        '.dark #tab-reports .p15-subj-head{color:#cbd5e1}',
        '#tab-reports .p15-prog{height:7px;background:#e2e8f0;border-radius:99px;overflow:hidden}',
        '.dark #tab-reports .p15-prog{background:#334155}',
        '#tab-reports .p15-prog-fill{height:100%;background:linear-gradient(90deg,#0f766e,#14b8a6);border-radius:99px}',
        '#tab-reports .p15-row{display:flex;align-items:center;gap:8px;padding:7px 2px;border-bottom:1px solid #f1f5f9;font-size:11.5px}',
        '.dark #tab-reports .p15-row{border-color:#334155}',
        '#tab-reports .p15-row:last-child{border-bottom:0}',
        '#tab-reports .p15-tag{font-size:9.5px;font-weight:800;padding:2px 7px;border-radius:99px;flex-shrink:0}',
        '#tab-reports .p15-tag.is-fard{background:#e0f2fe;color:#0369a1}',
        '#tab-reports .p15-tag.is-exam{background:#fef3c7;color:#b45309}',
        '#tab-reports .p15-tag.is-hw{background:#ede9fe;color:#6d28d9}',
        '.dark #tab-reports .p15-tag.is-fard{background:#0c4a6e;color:#7dd3fc}',
        '.dark #tab-reports .p15-tag.is-exam{background:#78350f;color:#fcd34d}',
        '.dark #tab-reports .p15-tag.is-hw{background:#4c1d95;color:#c4b5fd}',
        '#tab-reports .p15-row-main{flex:1;min-width:0;color:#1e293b;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.dark #tab-reports .p15-row-main{color:#e2e8f0}',
        '#tab-reports .p15-row-meta{color:#64748b;font-size:10.5px;flex-shrink:0}',
        '#tab-reports .p15-empty{font-size:11.5px;color:#94a3b8;margin:4px 0}',
        '#tab-reports .p15-form-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:8px}',
        '#tab-reports .p15-input{flex:1;min-width:150px;padding:8px 10px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px}',
        '.dark #tab-reports .p15-input{background:#0f172a;border-color:#475569;color:#e2e8f0}',
        '#tab-reports .p15-check{display:flex;align-items:center;gap:8px;font-size:11.5px;font-weight:700;color:#334155;margin-bottom:8px;cursor:pointer}',
        '.dark #tab-reports .p15-check{color:#cbd5e1}',
        '#tab-reports .p15-label{font-size:11px;font-weight:700;color:#64748b}',
        '#tab-reports .p15-btn{padding:8px 12px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#334155;font-size:11.5px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:4px}',
        '#tab-reports .p15-btn.primary{background:#0f766e;border-color:#0f766e;color:#fff}',
        '#tab-reports .p15-btn.hero-btn{background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.4);color:#fff}',
        '#tab-reports .p15-btn:disabled{opacity:.6;cursor:default}',
        '.dark #tab-reports .p15-btn{background:#0f172a;border-color:#475569;color:#e2e8f0}',
        '.dark #tab-reports .p15-btn.primary{background:#0d9488;border-color:#0d9488;color:#fff}',
        '#tab-reports .p15-note{font-size:11px;padding:8px 10px;border-radius:10px;margin-top:6px}',
        '#tab-reports .p15-note.ok{background:#ecfdf5;color:#047857}',
        '#tab-reports .p15-note.warn{background:#fffbeb;color:#b45309}',
        '#tab-reports .p15-note.info{background:#eff6ff;color:#1d4ed8}',
        '.dark #tab-reports .p15-note.ok{background:#064e3b;color:#6ee7b7}',
        '.dark #tab-reports .p15-note.warn{background:#78350f;color:#fcd34d}',
        '.dark #tab-reports .p15-note.info{background:#1e3a8a;color:#93c5fd}',
        '#tab-reports .p15-gcal{width:26px;height:26px;border-radius:8px;border:1px solid #cbd5e1;display:inline-flex;align-items:center;justify-content:center;color:#0f766e;text-decoration:none;flex-shrink:0;font-size:10px}',
        '.dark #tab-reports .p15-gcal{border-color:#475569;color:#5eead4}',
        '#tab-reports .p15-loading{padding:26px;text-align:center;color:#64748b;font-size:12px}'
    ].join('\n');
    document.head.appendChild(st);
}

function p15EnsureTab() {
    if (document.getElementById('tab-reports')) return;
    p15StyleOnce();
    var sec = document.createElement('section');
    sec.id = 'tab-reports';
    sec.className = 'hidden';
    sec.innerHTML = '<div class="p15-hero"><div class="p15-hero-icon"><i class="fa-solid fa-chart-pie"></i></div>' +
        '<div class="p15-hero-txt"><h3>التقارير</h3><p>تقريرك الأسبوعي ولوحة الإنجاز وGoogle Calendar</p></div>' +
        '<button type="button" class="p15-btn hero-btn" onclick="p15ReloadReport()"><i class="fa-solid fa-rotate me-1"></i> تحديث</button></div>' +
        '<div id="p15Body"></div>';
    var anchor = document.getElementById('tab-social');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(sec, anchor.nextSibling);
    else {
        var pa = document.getElementById('printArea');
        if (pa && pa.parentNode) pa.parentNode.insertBefore(sec, pa);
        else document.body.appendChild(sec);
    }
}

/* ——— جلب التقرير ——— */
function p15ReloadReport() {
    p15State.report = null;
    p15State.error = null;
    p15State.loading = false;
    p15Render();
}

function p15LoadReport() {
    if (p15State.loading) return;
    p15State.loading = true;
    p15State.error = null;
    p15Render();
    fetch('/api/reports/weekly', { credentials: 'include' })
        .then(function(r) { return r.json().then(function(d) { return { ok: r.ok && d && d.ok, d: d }; }); })
        .then(function(res) {
            p15State.loading = false;
            if (!res.ok) {
                p15State.error = (res.d && res.d.message) || 'تعذّر جلب التقرير';
                p15State.report = null;
                p15Render();
                return;
            }
            p15State.report = res.d.report || null;
            p15State.smtp = !!res.d.smtpConfigured;
            if (res.d.prefs && typeof res.d.prefs === 'object') {
                var merged = p15GetPrefs();
                Object.keys(res.d.prefs).forEach(function(k) { if (typeof res.d.prefs[k] !== 'undefined') merged[k] = res.d.prefs[k]; });
                appState.p15 = merged;
            }
            p15Render();
        })
        .catch(function() {
            p15State.loading = false;
            p15State.error = 'تعذّر الاتصال بالسيرفر';
            p15Render();
        });
}

/* ——— بناء أجزاء الواجهة ——— */
function p15Kpi(label, value, icon, sub) {
    return '<div class="p15-kpi"><div class="p15-kpi-icon"><i class="fa-solid ' + icon + '"></i></div>' +
        '<div class="p15-kpi-val">' + p15Esc(value) + '</div>' +
        '<div class="p15-kpi-lbl">' + p15Esc(label) + '</div>' +
        (sub ? '<div class="p15-kpi-sub">' + p15Esc(sub) + '</div>' : '') + '</div>';
}

function p15KpisHtml(r) {
    var k = r.kpis || {};
    var h = '<div class="p15-kpis">';
    h += p15Kpi('النقاط', k.points || 0, 'fa-star', 'السلسلة: ' + (k.streak || 0) + ' يوم');
    h += p15Kpi('أيام الهدف', (k.daysMet || 0) + '/7', 'fa-bullseye', 'نشاط: ' + (k.daysActive || 0) + ' يوم');
    h += p15Kpi('دقائق التركيز', k.focusMinutes || 0, 'fa-hourglass-half', (k.focusSessions || 0) + ' جلسة');
    h += p15Kpi('المراجعة', (k.reviewDone || 0) + '/' + (k.reviewTotal || 0), 'fa-list-check', (k.reviewPct || 0) + '%');
    h += p15Kpi('الواجبات', (k.hwDoneWeek || 0), 'fa-book-bookmark', 'متبقٍ: ' + (k.hwPending || 0));
    h += p15Kpi('الفروض', (k.fardsWeek || 0), 'fa-file-pen', 'قادمة: ' + (k.next7Count || 0));
    if (k.resultsWeek) h += p15Kpi('نتائج الأسبوع', k.resultsWeek, 'fa-graduation-cap', k.resultsAvgWeek != null ? ('معدل ' + k.resultsAvgWeek + '%') : '');
    if (k.badgesWeek) h += p15Kpi('شارات جديدة', k.badgesWeek, 'fa-medal');
    h += '</div>';
    return h;
}

function p15WeekBarsHtml(r) {
    var days = r.days || [];
    var maxMin = 1;
    days.forEach(function(d) { if ((d.focusMin || 0) > maxMin) maxMin = d.focusMin; });
    var h = '<div class="p15-card"><p class="p15-card-title"><i class="fa-solid fa-chart-column me-1"></i> نشاط الأسبوع</p><div class="p15-bars">';
    days.forEach(function(d) {
        var fm = d.focusMin || 0;
        var pct = fm > 0 ? Math.max(8, Math.round(fm / maxMin * 100)) : 0;
        var parts = String(d.day || '').split('-');
        var label = parts.length === 3 ? String(parseInt(parts[2], 10)) : '';
        h += '<div class="p15-bar-col" title="' + p15Esc(d.day) + '">' +
            '<div class="p15-bar-wrap"><div class="p15-bar' + (d.met ? ' is-met' : '') + '" style="height:' + (d.met ? Math.max(pct, 16) : pct) + '%"></div></div>' +
            '<div class="p15-bar-lbl">' + p15Esc(label) + '</div>' +
            '<div class="p15-bar-sub">' + (fm ? fm + 'د' : (d.met ? '✓' : '—')) + '</div></div>';
    });
    h += '</div><p class="p15-hint">الأعمدة = دقائق التركيز · الأخضر = تحقّق هدف اليوم</p></div>';
    return h;
}

function p15SubjectsHtml(r) {
    var subs = r.subjects || [];
    if (!subs.length) return '';
    var h = '<div class="p15-card"><p class="p15-card-title"><i class="fa-solid fa-list-check me-1"></i> تقدّم المواد</p>';
    subs.forEach(function(s) {
        var pct = Math.max(0, Math.min(100, s.pct || 0));
        h += '<div class="p15-subj"><div class="p15-subj-head"><span>' + p15Esc(s.name) + '</span><span>' + (s.done || 0) + '/' + (s.total || 0) + ' · ' + pct + '%</span></div>' +
            '<div class="p15-prog"><div class="p15-prog-fill" style="width:' + pct + '%"></div></div></div>';
    });
    h += '</div>';
    return h;
}

function p15UpcomingHtml(r) {
    var up = r.upcoming || [];
    var h = '<div class="p15-card"><p class="p15-card-title"><i class="fa-solid fa-calendar-days me-1"></i> القادم في 7 أيام</p>';
    if (!up.length) h += '<p class="p15-empty">لا مواعيد قادمة قريباً.</p>';
    up.forEach(function(u) {
        var tag = u.kind === 'fard' ? 'is-fard' : (u.kind === 'hw' ? 'is-hw' : 'is-exam');
        var lbl = u.kind === 'fard' ? 'فرض' : (u.kind === 'hw' ? 'واجب' : 'امتحان');
        h += '<div class="p15-row"><span class="p15-tag ' + tag + '">' + lbl + '</span>' +
            '<span class="p15-row-main">' + p15Esc(u.title) + '</span>' +
            '<span class="p15-row-meta">' + p15Esc(p15ShortDate(u.date)) + (u.time ? ' ' + p15Esc(u.time) : '') + '</span></div>';
    });
    h += '</div>';
    return h;
}

function p15ResultsHtml(r) {
    var res = r.resultsWeek || [];
    if (!res.length) return '';
    var h = '<div class="p15-card"><p class="p15-card-title"><i class="fa-solid fa-graduation-cap me-1"></i> نتائج هذا الأسبوع</p>';
    res.forEach(function(x) {
        var pct = x.pct != null ? x.pct : 0;
        h += '<div class="p15-row"><span class="p15-row-main">' + p15Esc(x.subject || '—') + '</span>' +
            '<span class="p15-row-meta">' + p15Esc(x.score) + '/' + p15Esc(x.max) + ' · ' + p15Esc(pct) + '%</span>' +
            '<span class="p15-row-meta">' + p15Esc(p15ShortDate(x.date)) + '</span></div>';
    });
    h += '</div>';
    return h;
}

function p15MailStatusInner() {
    var p = p15GetPrefs();
    var h = '';
    if (!p15State.smtp) {
        h += '<div class="p15-note warn"><i class="fa-solid fa-triangle-exclamation me-1"></i> السيرفر لا يملك إعداد SMTP بعد. أضف في Render: SMTP_HOST، SMTP_PORT، SMTP_USER، SMTP_PASS، SMTP_FROM.</div>';
    } else {
        h += '<div class="p15-note ok"><i class="fa-solid fa-circle-check me-1"></i> SMTP جاهز على السيرفر.</div>';
    }
    if (p.lastSentAt) h += '<div class="p15-note info"><i class="fa-solid fa-clock me-1"></i> آخر إرسال: ' + p15Esc(p15FmtDateTime(p.lastSentAt)) + '</div>';
    return h;
}

function p15EmailCardHtml() {
    var p = p15GetPrefs();
    var opts = '';
    P15_WEEKDAYS.forEach(function(name, i) {
        opts += '<option value="' + i + '"' + ((p.sendDay === i) ? ' selected' : '') + '>' + name + '</option>';
    });
    var h = '<div class="p15-card"><p class="p15-card-title"><i class="fa-solid fa-envelope me-1"></i> إرسال التقرير بالبريد</p>';
    h += '<div class="p15-form-row"><input id="p15Email" type="email" class="p15-input" placeholder="بريدك الإلكتروني" value="' + p15Esc(p.email || '') + '">' +
        '<button type="button" class="p15-btn" onclick="p15SaveEmailPrefs()"><i class="fa-solid fa-floppy-disk me-1"></i> حفظ البريد</button></div>';
    h += '<label class="p15-check"><input id="p15WeeklyToggle" type="checkbox" class="w-4 h-4 accent-teal-600"' + (p.weeklyEmail ? ' checked' : '') + ' onchange="p15SaveEmailPrefs(true)"><span>إرسال تقرير أسبوعي تلقائياً</span></label>';
    h += '<div class="p15-form-row"><label class="p15-label">يوم الإرسال</label><select id="p15SendDay" class="p15-input" onchange="p15SaveEmailPrefs(true)">' + opts + '</select>' +
        '<button type="button" id="p15SendBtn" class="p15-btn primary" onclick="p15SendNow()"><i class="fa-solid fa-paper-plane me-1"></i> أرسل التقرير الآن</button></div>';
    h += '<div id="p15MailStatus">' + p15MailStatusInner() + '</div>';
    h += '</div>';
    return h;
}

function p15BuildHtml(r) {
    var range = r.range || {};
    var h = '<p class="p15-hint" style="margin:0 0 10px">التقرير الأسبوعي: من ' + p15Esc(p15ShortDate(range.from)) + ' إلى ' + p15Esc(p15ShortDate(range.to)) + (r.user && r.user.name ? ' · ' + p15Esc(r.user.name) : '') + '</p>';
    h += p15KpisHtml(r);
    h += p15WeekBarsHtml(r);
    h += p15SubjectsHtml(r);
    h += p15UpcomingHtml(r);
    h += p15ResultsHtml(r);
    h += p15EmailCardHtml();
    h += '<div id="p15CalendarCard"></div>';
    return h;
}

function p15Render() {
    p15EnsureTab();
    var body = document.getElementById('p15Body');
    if (!body) return;
    if (p15State.loading && !p15State.report) {
        body.innerHTML = '<div class="p15-card"><div class="p15-loading"><i class="fa-solid fa-spinner fa-spin me-1"></i> جاري تجهيز التقرير...</div></div>';
        return;
    }
    if (!p15State.report) {
        if (p15State.error) {
            body.innerHTML = '<div class="p15-card"><div class="p15-loading"><i class="fa-solid fa-triangle-exclamation me-1"></i> ' + p15Esc(p15State.error) + '<div style="margin-top:10px"><button type="button" class="p15-btn primary" onclick="p15ReloadReport()">إعادة المحاولة</button></div></div></div>';
            return;
        }
        p15LoadReport();
        return;
    }
    body.innerHTML = p15BuildHtml(p15State.report);
    p15RefreshCalendar();
}

/* ——— البريد ——— */
function p15SaveEmailPrefs(silent) {
    var p = p15GetPrefs();
    var emailEl = document.getElementById('p15Email');
    var email = emailEl ? String(emailEl.value || '').trim() : (p.email || '');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        if (!silent && typeof showToast === 'function') showToast('اكتب بريداً صحيحاً');
        return;
    }
    p.email = email;
    var wk = document.getElementById('p15WeeklyToggle');
    if (wk) p.weeklyEmail = !!wk.checked;
    var sd = document.getElementById('p15SendDay');
    if (sd) p.sendDay = parseInt(sd.value, 10);
    p15GetPrefs();
    p15SavePrefs();
    if (!silent) {
        var st = document.getElementById('p15MailStatus');
        if (st) st.innerHTML = p15MailStatusInner();
        if (typeof showToast === 'function') showToast('✓ حُفظت إعدادات البريد');
    }
}

function p15SendNow() {
    var prefs = p15GetPrefs();
    var emailEl = document.getElementById('p15Email');
    var email = ((emailEl && emailEl.value) || prefs.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        if (typeof showToast === 'function') showToast('اكتب بريداً صحيحاً أولاً');
        return;
    }
    prefs.email = email;
    var wk = document.getElementById('p15WeeklyToggle');
    if (wk) prefs.weeklyEmail = !!wk.checked;
    var sd = document.getElementById('p15SendDay');
    if (sd) prefs.sendDay = parseInt(sd.value, 10);
    p15GetPrefs();
    p15SavePrefs();
    var btn = document.getElementById('p15SendBtn');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> جاري الإرسال...';
    }
    fetch('/api/reports/send', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: email })
    }).then(function(r) {
        return r.json().then(function(d) { return { ok: r.ok && d && d.ok, d: d }; });
    }).then(function(res) {
        if (!res.ok) {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-solid fa-paper-plane me-1"></i> أرسل التقرير الآن';
            }
            var code = res.d && res.d.error;
            if (typeof showToast === 'function') {
                if (code === 'smtp_not_configured') showToast('SMTP غير مضبوط على السيرفر');
                else showToast((res.d && res.d.message) || 'تعذّر إرسال البريد');
            }
            return;
        }
        if (res.d && res.d.prefs && typeof res.d.prefs === 'object') {
            var merged = p15GetPrefs();
            Object.keys(res.d.prefs).forEach(function(k) { if (typeof res.d.prefs[k] !== 'undefined') merged[k] = res.d.prefs[k]; });
            appState.p15 = merged;
        }
        if (typeof showToast === 'function') showToast('✓ أُرسل التقرير إلى ' + email);
        p15Render();
    }).catch(function() {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-paper-plane me-1"></i> أرسل التقرير الآن';
        }
        if (typeof showToast === 'function') showToast('تعذّر الاتصال بالسيرفر');
    });
}

/* ——— Google Calendar ——— */
function p15CollectEvents() {
    var events = [];
    var todayKey = p15DayKey(new Date());
    var fards = (typeof EXAM_SCHEDULE !== 'undefined' && Array.isArray(EXAM_SCHEDULE)) ? EXAM_SCHEDULE : [];
    fards.forEach(function(f) {
        if (!f || !f.exam_date) return;
        var d = String(f.exam_date).slice(0, 10);
        if (d < todayKey) return;
        events.push({
            kind: 'fard',
            title: (f.exam_type ? f.exam_type + ' — ' : '') + (f.subject_name || 'فرض'),
            date: d,
            start: f.time_start ? String(f.time_start).slice(0, 5) : '',
            end: f.time_end ? String(f.time_end).slice(0, 5) : '',
            location: f.room || '',
            note: f.note || ''
        });
    });
    (appState.subjects || []).forEach(function(s) {
        if (!s || !s.examDate) return;
        var d = String(s.examDate).slice(0, 10);
        if (d < todayKey) return;
        events.push({ kind: 'exam', title: 'امتحان — ' + p15SubjectName(s), date: d, start: '', end: '', location: '', note: '', allDay: true });
    });
    (appState.homework || []).forEach(function(h) {
        if (!h || h.completed || !h.due) return;
        var d = String(h.due).slice(0, 10);
        if (d < todayKey) return;
        var subj = h.subjectId ? p15SubjectById(h.subjectId) : null;
        events.push({
            kind: 'hw',
            title: 'واجب — ' + (h.title || 'واجب') + (subj ? ' (' + p15SubjectName(subj) + ')' : ''),
            date: d, start: '', end: '', location: '', note: h.details || '', allDay: true
        });
    });
    events.sort(function(a, b) {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1;
        return String(a.start || '').localeCompare(String(b.start || ''));
    });
    return events;
}

function p15Pad4(t) { return String(t || '').replace(':', '').padStart(4, '0').slice(0, 4); }

function p15GCalLink(ev) {
    var ymd = String(ev.date || '').replace(/-/g, '');
    var parts = ['action=TEMPLATE', 'text=' + encodeURIComponent(ev.title || '')];
    if (ev.start) {
        var st = p15Pad4(ev.start);
        var en = p15Pad4(ev.end || ev.start);
        parts.push('dates=' + ymd + 'T' + st + '00/' + ymd + 'T' + en + '00');
    } else {
        parts.push('dates=' + ymd + '/' + String(p15NextDay(ev.date) || ev.date).replace(/-/g, ''));
    }
    if (ev.note) parts.push('details=' + encodeURIComponent(ev.note));
    if (ev.location) parts.push('location=' + encodeURIComponent(ev.location));
    return 'https://calendar.google.com/calendar/render?' + parts.join('&');
}

function p15IcsEsc(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

function p15BuildICS(events) {
    var now = new Date();
    var stamp = now.getUTCFullYear() + String(now.getUTCMonth() + 1).padStart(2, '0') + String(now.getUTCDate()).padStart(2, '0') +
        'T' + String(now.getUTCHours()).padStart(2, '0') + String(now.getUTCMinutes()).padStart(2, '0') + String(now.getUTCSeconds()).padStart(2, '0') + 'Z';
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Study Portal//Reports//AR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Study Portal'];
    events.forEach(function(ev, i) {
        var ymd = String(ev.date || '').replace(/-/g, '');
        if (!ymd) return;
        lines.push('BEGIN:VEVENT');
        lines.push('UID:sp15-' + ymd + '-' + i + '@study-portal');
        lines.push('DTSTAMP:' + stamp);
        if (ev.start) {
            lines.push('DTSTART:' + ymd + 'T' + p15Pad4(ev.start) + '00');
            if (ev.end) lines.push('DTEND:' + ymd + 'T' + p15Pad4(ev.end) + '00');
            else lines.push('DURATION:PT1H');
        } else {
            lines.push('DTSTART;VALUE=DATE:' + ymd);
            lines.push('DTEND;VALUE=DATE:' + String(p15NextDay(ev.date) || ev.date).replace(/-/g, ''));
        }
        lines.push('SUMMARY:' + p15IcsEsc(ev.title));
        if (ev.location) lines.push('LOCATION:' + p15IcsEsc(ev.location));
        if (ev.note) lines.push('DESCRIPTION:' + p15IcsEsc(ev.note));
        lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
}

function p15ExportICS() {
    var events = p15CollectEvents();
    if (!events.length) {
        if (typeof showToast === 'function') showToast('لا مواعيد قادمة للتصدير');
        return;
    }
    try {
        var ics = p15BuildICS(events);
        var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'study-portal-calendar-' + p15DayKey(new Date()) + '.ics';
        document.body.appendChild(a);
        a.click();
        setTimeout(function() {
            try { document.body.removeChild(a); } catch (e) {}
            try { URL.revokeObjectURL(url); } catch (e) {}
        }, 1500);
        if (typeof showToast === 'function') showToast('✓ نُزّل ملف التقويم (' + events.length + ' موعد)');
    } catch (e) {
        console.warn('p15 ics error', e);
        if (typeof showToast === 'function') showToast('تعذّر إنشاء ملف التقويم');
    }
}

function p15BuildCalendarHtml() {
    var events = p15CollectEvents();
    var h = '<div class="p15-card"><p class="p15-card-title"><i class="fa-brands fa-google me-1"></i> Google Calendar</p>';
    h += '<p class="p15-hint" style="margin:0 0 8px">الفروض والامتحانات والواجبات القادمة. نزّل ملف .ics واستورده في Google Calendar، أو أضف موعداً بزر +.</p>';
    h += '<div class="p15-form-row"><button type="button" class="p15-btn primary" onclick="p15ExportICS()"><i class="fa-solid fa-download me-1"></i> تنزيل التقويم (.ics)</button></div>';
    if (!events.length) h += '<p class="p15-empty">لا مواعيد قادمة.</p>';
    events.slice(0, 12).forEach(function(ev) {
        var tag = ev.kind === 'fard' ? 'is-fard' : (ev.kind === 'hw' ? 'is-hw' : 'is-exam');
        var lbl = ev.kind === 'fard' ? 'فرض' : (ev.kind === 'hw' ? 'واجب' : 'امتحان');
        h += '<div class="p15-row"><span class="p15-tag ' + tag + '">' + lbl + '</span>' +
            '<span class="p15-row-main">' + p15Esc(ev.title) + '</span>' +
            '<span class="p15-row-meta">' + p15Esc(p15ShortDate(ev.date)) + (ev.start ? ' ' + p15Esc(ev.start) : '') + '</span>' +
            '<a class="p15-gcal" href="' + p15Esc(p15GCalLink(ev)) + '" target="_blank" rel="noopener" title="أضف إلى Google Calendar"><i class="fa-solid fa-plus"></i></a></div>';
    });
    h += '</div>';
    return h;
}

function p15RefreshCalendar() {
    var el = document.getElementById('p15CalendarCard');
    if (!el) return;
    if (!p15State.examLoaded && typeof loadExamSchedule === 'function') {
        p15State.examLoaded = true;
        try {
            var pr = loadExamSchedule();
            if (pr && pr.then) pr.then(function() { setTimeout(p15RefreshCalendar, 80); }).catch(function() {});
            else setTimeout(p15RefreshCalendar, 700);
        } catch (e) {}
    }
    el.innerHTML = p15BuildCalendarHtml();
}

/* ——— المزامنة والتبويب ——— */
function p15SyncVisibility(tab) {
    p15EnsureTab();
    var sec = document.getElementById('tab-reports');
    if (!sec) return;
    var cur = (typeof tab === 'string' && tab) ? tab : ((typeof currentTab !== 'undefined') ? currentTab : '');
    var active = (cur === 'reports');
    sec.classList.toggle('hidden', !active);
    if (active && typeof CURRENT_USER !== 'undefined' && CURRENT_USER) p15Render();
}

if (typeof switchTab === 'function') {
    var _p15OrigSwitchTab = switchTab;
    switchTab = function(tab) {
        var r = _p15OrigSwitchTab.apply(this, arguments);
        try { p15SyncVisibility(tab); } catch (e) { console.warn('p15 switchTab error', e); }
        return r;
    };
}

if (typeof applyUserData === 'function') {
    var _p15OrigApplyUserData = applyUserData;
    applyUserData = function(u) {
        appState.p15 = (u && u.extras && u.extras.p15 && typeof u.extras.p15 === 'object') ? u.extras.p15 : {};
        var r = _p15OrigApplyUserData.apply(this, arguments);
        try { p15EnsureTab(); p15SyncVisibility(); } catch (e) { console.warn('p15 apply error', e); }
        return r;
    };
}

if (typeof renderApp === 'function') {
    var _p15OrigRenderApp = renderApp;
    renderApp = function() {
        var r = _p15OrigRenderApp.apply(this, arguments);
        try { p15EnsureTab(); p15SyncVisibility(); } catch (e) { console.warn('p15 render error', e); }
        return r;
    };
}

p15StyleOnce();
p15EnsureTab();
window.addEventListener('DOMContentLoaded', function() {
    try { p15EnsureTab(); p15SyncVisibility(); } catch (e) {}
});
