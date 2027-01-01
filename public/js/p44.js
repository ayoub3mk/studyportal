/* ============================================================
   p44.js — الجزء 44 + 45
   الجلسات: «مراقبة / تأليفي» × «الثلاثي 1/2/3»
   - الثابت بين الجلسات (من المستخدم الأصلي): المساعد الذكي،
     جدول الأوقات، الإحصائيات، الدروس الخصوصية، التقدم، المجتمع،
     التحضير، المتجر، التقارير.
   - المتغير لكل جلسة: الرئيسية/المواد، الواجبات، النتائج، الفروض،
     الاستخراج، السلاسل، الملاحظات.
   - الاختيار في الشريط العلوي. الافتراضي: تأليفي · الثلاثي 1.
   ============================================================ */
(function () {
'use strict';

var SESSION_KEY = 'sp_profile_session_v2';
var DEFAULT_SCOPE = 'synthesis';
var DEFAULT_TERM = 1;
var p44Busy = false;
var p44Pending = null; /* جلسة قيد التبديل: تُستخدم في رؤوس الطلبات بدل المحفوظة */

function p44ParseSession(v) {
    var parts = String(v || '').split(':');
    var scope = parts[0] === 'synthesis' ? 'synthesis' : (parts[0] === 'control' ? 'control' : DEFAULT_SCOPE);
    var term = parseInt(parts[1], 10);
    if (!term || term < 1 || term > 3) term = DEFAULT_TERM;
    return { scope: scope, term: term };
}

function p44GetSession() {
    try { return p44ParseSession(localStorage.getItem(SESSION_KEY)); }
    catch (e) { return { scope: DEFAULT_SCOPE, term: DEFAULT_TERM }; }
}
function p44SaveSession(scope, term) {
    try { localStorage.setItem(SESSION_KEY, scope + ':' + term); } catch (e) { }
}
function p44GetScope() { return p44GetSession().scope; }
function p44GetTerm() { return p44GetSession().term; }
window.p44GetScope = p44GetScope;
window.p44GetTerm = p44GetTerm;
window.p44GetSession = p44GetSession;

function p44SessionLabel(scope, term) {
    scope = scope || p44GetScope();
    term = term || p44GetTerm();
    return (scope === 'synthesis' ? 'تأليفي' : 'مراقبة') + ' · الثلاثي ' + term;
}

/* حقن رؤوس الجلسة في كل طلبات API */
var _p44Fetch = window.fetch;
window.fetch = function (input, init) {
    try {
        var url = typeof input === 'string' ? input : ((input && input.url) || '');
        if (url.indexOf('/api/') === 0 || url.indexOf(location.origin + '/api/') === 0) {
            init = init ? Object.assign({}, init) : {};
            var h = new Headers(init.headers || (input && input.headers) || undefined);
            var s = p44Pending || p44GetSession();
            if (!h.has('X-SP-Scope')) h.set('X-SP-Scope', s.scope);
            if (!h.has('X-SP-Term')) h.set('X-SP-Term', String(s.term));
            init.headers = h;
        }
    } catch (e) { }
    return _p44Fetch.call(this, input, init);
};

function p44UpdateBar() {
    var s = p44GetSession();
    var seg = document.getElementById('p44ScopeSeg');
    if (seg) {
        Array.prototype.forEach.call(seg.querySelectorAll('.p44-seg-btn'), function (b) {
            b.classList.toggle('active', b.getAttribute('data-scope') === s.scope);
        });
    }
    var ts = document.getElementById('p44TermSel');
    if (ts) ts.value = String(s.term);
}
window.p44UpdateBar = p44UpdateBar;

function p44ApplyLabels() {
    try {
        if (typeof CURRENT_USER === 'undefined' || !CURRENT_USER) return;
        var nm = CURRENT_USER.displayName || CURRENT_USER.name || '';
        var h = document.getElementById('userNameHeader');
        if (h) h.textContent = nm;
        var v = document.getElementById('viewUserName');
        if (v) v.textContent = nm;
        var badge = document.getElementById('viewUserExamType');
        if (badge) badge.textContent = p44SessionLabel();
    } catch (e) { }
}

var _p44RenderApp = renderApp;
renderApp = function () {
    _p44RenderApp();
    p44ApplyLabels();
    p44UpdateBar();
};

/* منع حفظ بيانات الجلسة القديمة أثناء التبديل (كان يكتبها في الجلسة الجديدة) */
var _p44OrigSaveState = (typeof window.saveState === 'function') ? window.saveState : null;
window.saveState = function () {
    if (p44Busy) return Promise.resolve(false);
    if (typeof _p44OrigSaveState !== 'function') return Promise.resolve(false);
    return _p44OrigSaveState.apply(this, arguments);
};

/* تبديل الجلسة: مراقبة/تأليفي × الثلاثي */
function p44SwitchSession(scope, term) {
    scope = scope === 'synthesis' ? 'synthesis' : 'control';
    term = parseInt(term, 10);
    if (!term || term < 1 || term > 3) term = 1;
    var cur = p44GetSession();
    if (p44Busy || (scope === cur.scope && term === cur.term)) return;
    if (typeof CURRENT_USER === 'undefined' || !CURRENT_USER) return;
    p44Busy = true;
    var finish = function (msg) {
        p44Busy = false;
        p44Pending = null;
        p44UpdateBar();
        if (msg && typeof showToast === 'function') showToast(msg);
    };
    Promise.resolve()
        .then(function () {
            /* حفظ الجلسة القديمة قبل أي تغيير */
            if (typeof _p44OrigSaveState === 'function') return _p44OrigSaveState();
            return null;
        })
        .catch(function () { })
        .then(function () {
            /* لا نغيّر الجلسة المحفوظة قبل جهوزة بيانات الجلسة الجديدة،
               حتى لا يُحفظ شيء من بيانات القديمة في الجديدة */
            p44Pending = { scope: scope, term: term };
            return fetch('/api/me', { credentials: 'include', cache: 'no-store' })
                .then(function (r) { return r.ok ? r.json() : null; });
        })
        .then(function (data) {
            if (!data || !data.user) {
                finish('❌ تعذر تبديل الجلسة');
                return;
            }
            if (typeof P42_TYPE_FILTER !== 'undefined') P42_TYPE_FILTER = 'all';
            if (typeof CURRENT_RESULTS_TERM !== 'undefined') CURRENT_RESULTS_TERM = 'all';
            applyUserData(data.user);
            p44SaveSession(scope, term);
            p44Pending = null;
            p44Busy = false;
            p44ApplyLabels();
            p44UpdateBar();
            /* بيانات الجلسة المتغيرة: النتائج والفروض */
            try { if (typeof loadResults === 'function') loadResults(); } catch (e) { }
            try { if (typeof loadExamSchedule === 'function') loadExamSchedule(); } catch (e) { }
            if (typeof currentTab !== 'undefined' && currentTab === 'fards' && typeof renderExamSchedule === 'function') renderExamSchedule();
            finish('✓ ' + p44SessionLabel(scope, term));
        })
        .catch(function () {
            finish('❌ خطأ في الاتصال');
        });
}
window.p44SwitchSession = p44SwitchSession;
window.p44SetScope = function (scope) { p44SwitchSession(scope, p44GetTerm()); };
window.p44SetTerm = function (v) { p44SwitchSession(p44GetScope(), v); };

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { p44UpdateBar(); p44ApplyLabels(); });
} else {
    p44UpdateBar();
    p44ApplyLabels();
}

})();
