/* ============================================================
   p44.js — الجزء 44
   فصل «مراقبة / تأليفي» كملفين مستقلين لكل مستخدم
   - الاختيار في الشريط العلوي (وليس فقط في النتائج)
   - لكل نوع ملف كأنه مستخدم مستقل: الإحصائيات، النقاط،
     السلسلة، الشارات، النتائج، المواد، الملاحظات، السلاسل...
   - اختيار الثلاثي أيضاً في الشريط العلوي
   ============================================================ */
(function () {
'use strict';

var SCOPE_KEY = 'sp_profile_scope';
var p44Busy = false;

function p44GetScope() {
    try { return localStorage.getItem(SCOPE_KEY) === 'synthesis' ? 'synthesis' : 'control'; }
    catch (e) { return 'control'; }
}
window.p44GetScope = p44GetScope;

/* حقن رأس النوع في كل طلبات API حتى يعرف السيرفر أي ملف يفتح */
var _p44Fetch = window.fetch;
window.fetch = function (input, init) {
    try {
        var url = typeof input === 'string' ? input : ((input && input.url) || '');
        if (url.indexOf('/api/') === 0 || url.indexOf(location.origin + '/api/') === 0) {
            init = init ? Object.assign({}, init) : {};
            var h = new Headers(init.headers || (input && input.headers) || undefined);
            h.set('X-SP-Scope', p44GetScope());
            init.headers = h;
        }
    } catch (e) { }
    return _p44Fetch.call(this, input, init);
};

function p44UpdateBar() {
    var scope = p44GetScope();
    var seg = document.getElementById('p44ScopeSeg');
    if (seg) {
        Array.prototype.forEach.call(seg.querySelectorAll('.p44-seg-btn'), function (b) {
            b.classList.toggle('active', b.getAttribute('data-scope') === scope);
        });
    }
    var ts = document.getElementById('p44TermSel');
    if (ts) {
        var cur = (typeof CURRENT_RESULTS_TERM !== 'undefined') ? String(CURRENT_RESULTS_TERM) : 'all';
        ts.value = cur;
    }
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
        if (badge) badge.textContent = p44GetScope() === 'synthesis' ? 'تأليفي' : 'مراقبة';
    } catch (e) { }
}

var _p44RenderApp = renderApp;
renderApp = function () {
    _p44RenderApp();
    p44ApplyLabels();
    p44UpdateBar();
};

var _p44SetTermFilter = setResultsTermFilter;
setResultsTermFilter = function (v) {
    _p44SetTermFilter(v);
    p44UpdateBar();
};

/* تبديل الملف: مراقبة ↔ تأليفي */
window.p44SetScope = function (scope) {
    scope = scope === 'synthesis' ? 'synthesis' : 'control';
    if (p44Busy || scope === p44GetScope()) return;
    if (typeof CURRENT_USER === 'undefined' || !CURRENT_USER) return;
    p44Busy = true;
    var prev = p44GetScope();
    var finish = function (msg) {
        p44Busy = false;
        p44UpdateBar();
        if (msg && typeof showToast === 'function') showToast(msg);
    };
    Promise.resolve()
        .then(function () { return (typeof saveState === 'function') ? saveState() : null; })
        .catch(function () { })
        .then(function () {
            try { localStorage.setItem(SCOPE_KEY, scope); } catch (e) { }
            p44UpdateBar();
            return fetch('/api/me', { credentials: 'include', cache: 'no-store' })
                .then(function (r) { return r.ok ? r.json() : null; });
        })
        .then(function (data) {
            if (!data || !data.user) {
                try { localStorage.setItem(SCOPE_KEY, prev); } catch (e) { }
                finish('❌ تعذر تبديل الملف');
                return;
            }
            if (typeof P42_TYPE_FILTER !== 'undefined') P42_TYPE_FILTER = 'all';
            applyUserData(data.user);
            p44ApplyLabels();
            p44UpdateBar();
            /* إعادة تحميل بيانات السيرفر الخاصة بالملف الجديد */
            try { if (typeof loadStats === 'function') loadStats(); } catch (e) { }
            try { if (typeof loadResults === 'function') loadResults(); } catch (e) { }
            try { if (typeof loadRewards === 'function') loadRewards(); } catch (e) { }
            try { if (typeof loadExamSchedule === 'function') loadExamSchedule(); } catch (e) { }
            try { if (typeof loadTutoring === 'function') loadTutoring(); } catch (e) { }
            try { if (typeof p42EnsureResultsBar === 'function') p42EnsureResultsBar(); } catch (e) { }
            try { if (typeof loadSocial === 'function') setTimeout(loadSocial, 250); } catch (e) { }
            finish(scope === 'synthesis' ? '✓ أنت الآن في ملف «تأليفي» المستقل' : '✓ أنت الآن في ملف «مراقبة» المستقل');
        })
        .catch(function () {
            try { localStorage.setItem(SCOPE_KEY, prev); } catch (e) { }
            finish('❌ خطأ في الاتصال');
        });
};

/* اختيار الثلاثي من الشريط العلوي (نفس فلتر الثلاثي في النتائج) */
window.p44SetTerm = function (v) {
    if (typeof setResultsTermFilter === 'function') setResultsTermFilter(v);
    p44UpdateBar();
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { p44UpdateBar(); p44ApplyLabels(); });
} else {
    p44UpdateBar();
    p44ApplyLabels();
}

})();
