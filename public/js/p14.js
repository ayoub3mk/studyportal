/* ============================================================
   p14.js — المرحلة 14: البصري
   خلفيات ديناميكية + أصوات + Lo-Fi + وضع ليلي تلقائي
   الإعدادات: appState.p14 → extras.p14 (تُحفظ عبر saveState)
   ============================================================ */
var P14_BGS = [
    { id: 'none',   label: 'بدون' },
    { id: 'aurora', label: 'أورورا' },
    { id: 'sunset', label: 'غروب' },
    { id: 'ocean',  label: 'محيط' },
    { id: 'forest', label: 'غابة' },
    { id: 'stars',  label: 'نجوم' }
];
var P14_DEFAULT_PREFS = { bg: 'none', sound: true, lofi: false, autoDark: false };
var p14AudioCtx = null;
var p14Lofi = null;
var p14LofiPendingStart = false;
var p14AutoTimer = null;

function p14GetPrefs() {
    if (!appState.p14 || typeof appState.p14 !== 'object') appState.p14 = {};
    var p = appState.p14;
    Object.keys(P14_DEFAULT_PREFS).forEach(function(k) {
        if (typeof p[k] === 'undefined' || p[k] === null) p[k] = P14_DEFAULT_PREFS[k];
    });
    var okBg = false;
    for (var i = 0; i < P14_BGS.length; i++) if (P14_BGS[i].id === p.bg) { okBg = true; break; }
    if (!okBg) p.bg = 'none';
    p.sound = !!p.sound;
    p.lofi = !!p.lofi;
    p.autoDark = !!p.autoDark;
    return p;
}

function p14SavePrefs() {
    p14GetPrefs();
    if (typeof saveState === 'function') saveState();
    p14UpdateLofiBtn();
}

function p14StyleOnce() {
    if (document.getElementById('p14Style')) return;
    var st = document.createElement('style');
    st.id = 'p14Style';
    st.textContent = [
        '@keyframes p14Gradient{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}',
        '@keyframes p14Stars{0%{background-position:0 0,0 0,0 0,0 0}100%{background-position:160px 160px,-210px 210px,260px -260px,0 0}}',
        '@keyframes p14Eq{0%,100%{height:3px}50%{height:12px}}',
        'body.p14-bg-aurora{background:linear-gradient(125deg,#e0f2fe,#ede9fe,#d1fae5,#fef3c7,#e0f2fe) !important;background-size:400% 400% !important;animation:p14Gradient 22s ease infinite !important}',
        'body.p14-bg-sunset{background:linear-gradient(125deg,#ffe4e6,#fff1d6,#ede9fe,#fecdd3,#ffe4e6) !important;background-size:400% 400% !important;animation:p14Gradient 26s ease infinite !important}',
        'body.p14-bg-ocean{background:linear-gradient(125deg,#cffafe,#dbeafe,#ccfbf1,#e0f2fe,#cffafe) !important;background-size:400% 400% !important;animation:p14Gradient 24s ease infinite !important}',
        'body.p14-bg-forest{background:linear-gradient(125deg,#dcfce7,#d1fae5,#ecfccb,#e0f2fe,#dcfce7) !important;background-size:400% 400% !important;animation:p14Gradient 28s ease infinite !important}',
        'body.p14-bg-stars{background:radial-gradient(circle at 20% 20%, rgba(255,255,255,.85) 1px, transparent 2px),radial-gradient(circle at 70% 30%, rgba(255,255,255,.7) 1px, transparent 2px),radial-gradient(circle at 45% 75%, rgba(255,255,255,.7) 1px, transparent 2px),linear-gradient(160deg,#0b1226,#1e1b4b,#0f172a) !important;background-size:160px 160px,210px 210px,260px 260px,100% 100% !important;animation:p14Stars 60s linear infinite !important}',
        '.dark body.p14-bg-aurora{background:linear-gradient(125deg,#0b1226,#1e293b,#172554,#042f2e,#0b1226) !important;background-size:400% 400% !important;animation:p14Gradient 22s ease infinite !important}',
        '.dark body.p14-bg-sunset{background:linear-gradient(125deg,#1f1424,#2b1a2e,#3b1d2e,#1e1b4b,#1f1424) !important;background-size:400% 400% !important;animation:p14Gradient 26s ease infinite !important}',
        '.dark body.p14-bg-ocean{background:linear-gradient(125deg,#082f49,#0c1a3a,#042f2e,#0f172a,#082f49) !important;background-size:400% 400% !important;animation:p14Gradient 24s ease infinite !important}',
        '.dark body.p14-bg-forest{background:linear-gradient(125deg,#052e16,#0b2a2a,#14261a,#0f172a,#052e16) !important;background-size:400% 400% !important;animation:p14Gradient 28s ease infinite !important}',
        '.dark body.p14-bg-stars{background:radial-gradient(circle at 20% 20%, rgba(255,255,255,.8) 1px, transparent 2px),radial-gradient(circle at 70% 30%, rgba(255,255,255,.65) 1px, transparent 2px),radial-gradient(circle at 45% 75%, rgba(255,255,255,.65) 1px, transparent 2px),linear-gradient(160deg,#060a17,#1e1b4b,#0f172a) !important;background-size:160px 160px,210px 210px,260px 260px,100% 100% !important;animation:p14Stars 60s linear infinite !important}',
        '@media (prefers-reduced-motion: reduce){body[class*="p14-bg-"]{animation:none !important}}',
        '#p14LofiBtn{position:fixed;bottom:18px;inset-inline-start:16px;z-index:46;display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:999px;border:1px solid #cbd5e1;background:#ffffff;color:#16264d;font-size:12px;font-weight:800;box-shadow:0 6px 18px rgba(22,38,77,.16);cursor:pointer}',
        '#p14LofiBtn.is-on{background:#16264d;border-color:#16264d;color:#fff}',
        '#p14LofiBtn .p14-eq{display:inline-flex;gap:2px;align-items:flex-end;height:12px}',
        '#p14LofiBtn .p14-eq i{display:block;width:2px;height:4px;background:currentColor;border-radius:2px}',
        '#p14LofiBtn.is-on .p14-eq i{animation:p14Eq .9s ease-in-out infinite}',
        '#p14LofiBtn.is-on .p14-eq i:nth-child(2){animation-delay:.15s}',
        '#p14LofiBtn.is-on .p14-eq i:nth-child(3){animation-delay:.3s}',
        '.dark #p14LofiBtn{background:#1e293b;border-color:#475569;color:#e2e8f0}',
        '.dark #p14LofiBtn.is-on{background:#3b82f6;border-color:#3b82f6;color:#fff}',
        '#p14SettingsCard .p14-bg-btn{padding:4px 10px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;color:#16264d;font-size:11px;font-weight:700;cursor:pointer}',
        '#p14SettingsCard .p14-bg-btn.is-active{background:#16264d;border-color:#16264d;color:#fff}',
        '.dark #p14SettingsCard .p14-bg-btn{background:#0f172a;border-color:#475569;color:#e2e8f0}',
        '.dark #p14SettingsCard .p14-bg-btn.is-active{background:#3b82f6;border-color:#3b82f6;color:#fff}'
    ].join('\n');
    document.head.appendChild(st);
}

function p14ApplyBg() {
    p14StyleOnce();
    var p = p14GetPrefs();
    var cl = document.body.classList;
    P14_BGS.forEach(function(b) { if (b.id !== 'none') cl.remove('p14-bg-' + b.id); });
    if (p.bg !== 'none') cl.add('p14-bg-' + p.bg);
    document.querySelectorAll('[data-p14-bg-btn]').forEach(function(btn) {
        btn.classList.toggle('is-active', btn.getAttribute('data-p14-bg-btn') === p.bg);
    });
}

function p14SetBg(id) {
    var p = p14GetPrefs();
    var ok = false;
    P14_BGS.forEach(function(b) { if (b.id === id) ok = true; });
    p.bg = ok ? id : 'none';
    p14ApplyBg();
    p14SavePrefs();
    if (typeof showToast === 'function') showToast('✓ تم تغيير الخلفية');
}

function p14SetPref(key, val) {
    var p = p14GetPrefs();
    if (key === 'sound') p.sound = !!val;
    else if (key === 'lofi') {
        p.lofi = !!val;
        if (p.lofi) { if (!p14LofiStart()) p.lofi = false; }
        else p14LofiStop();
    } else if (key === 'autoDark') {
        p.autoDark = !!val;
        p14ApplyAutoDark(true);
    }
    p14ApplyBg();
    p14SavePrefs();
    p14RenderSettings();
}

/* ——— الأصوات ——— */
function p14Tone(freqs, dur, vol, type) {
    try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!p14AudioCtx) p14AudioCtx = new AC();
        var ctx = p14AudioCtx;
        if (ctx.state === 'suspended') ctx.resume();
        freqs.forEach(function(f, i) {
            var osc = ctx.createOscillator();
            var g = ctx.createGain();
            osc.type = type || 'sine';
            osc.frequency.value = f;
            var t0 = ctx.currentTime + i * 0.07;
            var d = dur || 0.16;
            g.gain.setValueAtTime(vol || 0.06, t0);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start(t0);
            osc.stop(t0 + d + 0.02);
        });
    } catch (e) {}
}

function p14UiClick() {
    if (!p14GetPrefs().sound) return;
    p14Tone([660], 0.05, 0.025, 'sine');
}

/* ——— Lo-Fi (توليد داخلي بدون ملفات خارجية) ——— */
function p14EnsureLofiBtn() {
    var b = document.getElementById('p14LofiBtn');
    if (!b) {
        b = document.createElement('button');
        b.id = 'p14LofiBtn';
        b.type = 'button';
        b.title = 'موسيقى Lo-Fi للتركيز';
        b.setAttribute('aria-label', 'موسيقى Lo-Fi');
        b.innerHTML = '<span class="p14-eq"><i></i><i></i><i></i></span><span id="p14LofiLabel">Lo-Fi</span>';
        b.onclick = p14ToggleLofi;
        document.body.appendChild(b);
    }
    var loggedIn = (typeof CURRENT_USER !== 'undefined' && !!CURRENT_USER);
    b.style.display = loggedIn ? 'inline-flex' : 'none';
    return b;
}

function p14UpdateLofiBtn() {
    var b = document.getElementById('p14LofiBtn');
    if (!b) return;
    b.classList.toggle('is-on', !!p14Lofi);
    var lbl = document.getElementById('p14LofiLabel');
    if (lbl) lbl.textContent = p14Lofi ? 'إيقاف Lo-Fi' : 'Lo-Fi';
    var p = p14GetPrefs();
    var cb = document.getElementById('p14LofiToggle');
    if (cb) cb.checked = !!p.lofi;
}

function p14LofiStart() {
    if (p14Lofi) return true;
    try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) {
            if (typeof showToast === 'function') showToast('المتصفح لا يدعم الصوت');
            return false;
        }
        var ctx = new AC();
        var master = ctx.createGain();
        master.gain.value = 0.0001;
        master.connect(ctx.destination);
        master.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 1.2);

        var filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 850;
        filter.Q.value = 0.6;
        filter.connect(master);

        var chords = [
            [110.00, 164.81, 196.00, 261.63],
            [87.31, 130.81, 174.61, 220.00],
            [130.81, 196.00, 220.00, 329.63],
            [98.00, 146.83, 196.00, 246.94]
        ];
        var chordIdx = 0;
        var padOscs = [];
        for (var i = 0; i < 4; i++) {
            var o = ctx.createOscillator();
            var g = ctx.createGain();
            o.type = (i === 0) ? 'triangle' : 'sine';
            o.frequency.value = chords[0][i];
            g.gain.value = (i === 0) ? 0.22 : 0.11;
            o.connect(g);
            g.connect(filter);
            o.start();
            padOscs.push(o);
        }

        var buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        var data = buf.getChannelData(0);
        for (var n = 0; n < data.length; n++) data[n] = (Math.random() * 2 - 1) * 0.6;
        var noise = ctx.createBufferSource();
        noise.buffer = buf;
        noise.loop = true;
        var nf = ctx.createBiquadFilter();
        nf.type = 'bandpass';
        nf.frequency.value = 2200;
        nf.Q.value = 0.7;
        var ng = ctx.createGain();
        ng.gain.value = 0.05;
        noise.connect(nf);
        nf.connect(ng);
        ng.connect(master);
        noise.start();

        var chordTimer = setInterval(function() {
            chordIdx = (chordIdx + 1) % chords.length;
            padOscs.forEach(function(osc, k) {
                try { osc.frequency.setTargetAtTime(chords[chordIdx][k], ctx.currentTime, 0.8); } catch (e) {}
            });
        }, 3600);

        var beatTimer = setInterval(function() {
            try {
                var bo = ctx.createOscillator();
                var bg = ctx.createGain();
                bo.type = 'sine';
                bo.frequency.value = 58;
                var t = ctx.currentTime;
                bg.gain.setValueAtTime(0.0001, t);
                bg.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
                bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
                bo.connect(bg);
                bg.connect(master);
                bo.start(t);
                bo.stop(t + 0.32);
            } catch (e) {}
        }, 2400);

        p14Lofi = { ctx: ctx, master: master, timers: [chordTimer, beatTimer], nodes: [noise].concat(padOscs) };
        p14LofiPendingStart = false;
        if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
        p14UpdateLofiBtn();
        return true;
    } catch (e) {
        console.warn('p14 lofi error', e);
        p14Lofi = null;
        return false;
    }
}

function p14LofiStop() {
    p14LofiPendingStart = false;
    var L = p14Lofi;
    p14Lofi = null;
    if (L) {
        try {
            L.timers.forEach(clearInterval);
            var now = L.ctx.currentTime;
            L.master.gain.cancelScheduledValues(now);
            L.master.gain.setValueAtTime(Math.max(L.master.gain.value, 0.0001), now);
            L.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
            setTimeout(function() {
                try { L.nodes.forEach(function(nd) { if (nd.stop) nd.stop(); }); } catch (e) {}
                try { L.ctx.close(); } catch (e) {}
            }, 500);
        } catch (e) {}
    }
    p14EnsureLofiBtn();
    p14UpdateLofiBtn();
}

function p14ToggleLofi() {
    var p = p14GetPrefs();
    var next = !p.lofi;
    p.lofi = next;
    if (next) { if (!p14LofiStart()) p.lofi = false; }
    else p14LofiStop();
    p14SavePrefs();
    p14RenderSettings();
    if (typeof showToast === 'function') showToast(next && p14Lofi ? '♪ Lo-Fi قيد التشغيل' : 'تم إيقاف Lo-Fi');
}

/* ——— الوضع الليلي التلقائي ——— */
function p14AutoDarkShould() {
    var h = new Date().getHours();
    return h >= 19 || h < 6;
}

function p14ApplyAutoDark(force) {
    var p = p14GetPrefs();
    if (!p.autoDark) return;
    if (typeof CURRENT_USER !== 'undefined' && !CURRENT_USER) return;
    var want = p14AutoDarkShould();
    if (force || !!appState.darkMode !== want) {
        appState.darkMode = want;
        if (typeof applyTheme === 'function') applyTheme();
    }
}

function p14StartAutoDarkTimer() {
    if (p14AutoTimer) return;
    p14AutoTimer = setInterval(function() { p14ApplyAutoDark(false); }, 60000);
}

/* ——— إعدادات الإعدادات (Settings UI) ——— */
function p14RenderSettings() {
    var card = document.getElementById('p14SettingsCard');
    if (!card) return;
    var p = p14GetPrefs();
    card.querySelectorAll('[data-p14-bg-btn]').forEach(function(btn) {
        btn.classList.toggle('is-active', btn.getAttribute('data-p14-bg-btn') === p.bg);
    });
    var s = document.getElementById('p14SoundToggle');
    if (s) s.checked = !!p.sound;
    var l = document.getElementById('p14LofiToggle');
    if (l) l.checked = !!p.lofi;
    var a = document.getElementById('p14AutoDarkToggle');
    if (a) a.checked = !!p.autoDark;
}

function p14InjectSettings() {
    p14StyleOnce();
    var form = document.querySelector('#settingsModal form');
    if (!form) return;
    if (document.getElementById('p14SettingsCard')) { p14RenderSettings(); return; }
    var p = p14GetPrefs();
    var div = document.createElement('div');
    div.id = 'p14SettingsCard';
    div.className = 'bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/50 rounded-xl p-3 mt-2';
    var h = '<p class="text-xs font-bold text-sky-700 dark:text-sky-300 mb-2"><i class="fa-solid fa-wand-magic-sparkles me-1"></i> البصري</p>';
    h += '<p class="text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">الخلفية الديناميكية</p>';
    h += '<div class="flex flex-wrap gap-1.5 mb-3">';
    P14_BGS.forEach(function(b) {
        h += '<button type="button" data-p14-bg-btn="' + b.id + '" onclick="p14SetBg(\'' + b.id + '\')" class="p14-bg-btn' + (p.bg === b.id ? ' is-active' : '') + '">' + b.label + '</button>';
    });
    h += '</div>';
    h += '<label class="flex items-center justify-between gap-2 py-1.5 cursor-pointer text-[11px] font-bold text-slate-700 dark:text-slate-200"><span><i class="fa-solid fa-volume-high me-1 text-sky-600"></i> أصوات الواجهة</span><input type="checkbox" id="p14SoundToggle" class="w-4 h-4 accent-sky-600"' + (p.sound ? ' checked' : '') + ' onchange="p14SetPref(\'sound\', this.checked)"></label>';
    h += '<label class="flex items-center justify-between gap-2 py-1.5 cursor-pointer text-[11px] font-bold text-slate-700 dark:text-slate-200"><span><i class="fa-solid fa-music me-1 text-sky-600"></i> موسيقى Lo-Fi</span><input type="checkbox" id="p14LofiToggle" class="w-4 h-4 accent-sky-600"' + (p.lofi ? ' checked' : '') + ' onchange="p14SetPref(\'lofi\', this.checked)"></label>';
    h += '<label class="flex items-center justify-between gap-2 py-1.5 cursor-pointer text-[11px] font-bold text-slate-700 dark:text-slate-200"><span><i class="fa-solid fa-moon me-1 text-sky-600"></i> وضع ليلي تلقائي <small class="font-normal opacity-70">(19:00–07:00)</small></span><input type="checkbox" id="p14AutoDarkToggle" class="w-4 h-4 accent-sky-600"' + (p.autoDark ? ' checked' : '') + ' onchange="p14SetPref(\'autoDark\', this.checked)"></label>';
    div.innerHTML = h;
    var last = form.lastElementChild;
    if (last && last !== div) form.insertBefore(div, last);
    else form.appendChild(div);
}

/* ——— المزامنة بعد التحميل ——— */
function p14SyncAll() {
    p14StyleOnce();
    var p = p14GetPrefs();
    p14ApplyBg();
    p14EnsureLofiBtn();
    p14UpdateLofiBtn();
    p14ApplyAutoDark(false);
    if (p.autoDark) p14StartAutoDarkTimer();
    if (p.lofi && !p14Lofi) p14LofiPendingStart = true;
    p14RenderSettings();
}

/* ——— تغليف دوال app.js ——— */
if (typeof applyUserData === 'function') {
    var _p14OrigApplyUserData = applyUserData;
    applyUserData = function(u) {
        appState.p14 = (u && u.extras && u.extras.p14 && typeof u.extras.p14 === 'object') ? u.extras.p14 : {};
        var r = _p14OrigApplyUserData.apply(this, arguments);
        try { p14SyncAll(); } catch (e) { console.warn('p14 sync error', e); }
        return r;
    };
}

if (typeof openSettingsModal === 'function') {
    var _p14OrigOpenSettings = openSettingsModal;
    openSettingsModal = function() {
        var r = _p14OrigOpenSettings.apply(this, arguments);
        try { p14InjectSettings(); } catch (e) { console.warn('p14 settings error', e); }
        return r;
    };
}

if (typeof renderApp === 'function') {
    var _p14OrigRenderApp = renderApp;
    renderApp = function() {
        var r = _p14OrigRenderApp.apply(this, arguments);
        try { p14SyncAll(); } catch (e) { console.warn('p14 render sync error', e); }
        return r;
    };
}

if (typeof playBadgeSound === 'function') {
    var _p14OrigBadgeSound = playBadgeSound;
    playBadgeSound = function() {
        if (!p14GetPrefs().sound) return;
        return _p14OrigBadgeSound.apply(this, arguments);
    };
}

if (typeof showToast === 'function') {
    var _p14OrigShowToast = showToast;
    showToast = function(msg) {
        try {
            if (p14GetPrefs().sound && typeof msg === 'string' && msg.indexOf('✓') === 0) {
                p14Tone([523.25, 659.25], 0.14, 0.06, 'sine');
            }
        } catch (e) {}
        return _p14OrigShowToast.apply(this, arguments);
    };
}

/* نقرة خفيفة على الأزرار */
document.addEventListener('click', function(e) {
    try {
        var t = e.target;
        var btn = (t && t.closest) ? t.closest('button') : null;
        if (!btn || btn.disabled) return;
        if (btn.id === 'p14LofiBtn') return;
        p14UiClick();
    } catch (err) {}
}, true);

/* بدء Lo-Fi المحفوظ بعد أول تفاعل (سياسة المتصفح) */
document.addEventListener('pointerdown', function() {
    if (p14LofiPendingStart && !p14Lofi && p14GetPrefs().lofi && typeof CURRENT_USER !== 'undefined' && CURRENT_USER) {
        p14LofiStart();
    }
});

p14StyleOnce();
try { p14SyncAll(); } catch (e) { console.warn('p14 init error', e); }
window.addEventListener('DOMContentLoaded', function() {
    try { p14SyncAll(); } catch (e) {}
});
