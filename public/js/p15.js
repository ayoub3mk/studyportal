/* ============================================================
   p15.js — المرحلة 15: التقارير
   تقرير أسبوعي + SMTP + Google Calendar + Dashboard
   ============================================================ */
(function () {
  'use strict';

  const DEFAULTS = { email: '', weeklyEnabled: true, weeklyDay: 5 };

  function p15GetPrefs() {
    try {
      if (window.appState && window.appState.p15) return window.appState.p15;
      const raw = localStorage.getItem('p15Prefs');
      if (raw) return JSON.parse(raw);
    } catch (e) { }
    return Object.assign({}, DEFAULTS);
  }

  function p15SavePrefs(p) {
    try { localStorage.setItem('p15Prefs', JSON.stringify(p)); } catch (e) { }
    if (window.appState) window.appState.p15 = p;
    if (typeof window.saveState === 'function') {
      try { window.saveState(); } catch (e) { }
    }
  }

  function p15CollectStats() {
    const s = window.appState || {};
    let total = 0, done = 0;
    (s.subjects || []).forEach(function (sub) {
      (sub.sections || []).forEach(function (sec) {
        (sec.items || []).forEach(function (it) { total++; if (it && it.checked) done++; });
      });
    });
    const hw = s.homework || [];
    const pendingHw = hw.filter(function (h) { return !h || !h.completed; }).length;
    const now = new Date();
    const exams = (s.exams || []).filter(function (e) {
      return e && e.examDate && new Date(e.examDate) >= now;
    });
    return {
      total: total,
      done: done,
      percent: total ? Math.round(done / total * 100) : 0,
      pendingHw: pendingHw,
      exams: exams.length,
      streak: (s.stats && s.stats.currentStreak) ? s.stats.currentStreak : 0
    };
  }

  function p15WeeklyText() {
    const r = p15CollectStats();
    const s = window.appState || {};
    const subjects = (s.subjects || []).map(function (x) {
      if (!x) return '';
      const n = x.name;
      if (n && typeof n === 'object') return n.ar || n.fr || n.en || '';
      return n || x.id || '';
    }).filter(Boolean).join('، ');
    return 'تقرير أسبوعي — Study Portal\n' +
      '========================\n' +
      'المهام: ' + r.done + ' / ' + r.total + ' (' + r.percent + '%)\n' +
      'الواجبات المعلقة: ' + r.pendingHw + '\n' +
      'الامتحانات القادمة: ' + r.exams + '\n' +
      'التتابع (Streak): ' + r.streak + '\n' +
      'المواضيع: ' + (subjects || '—') + '\n';
  }

  function p15RenderDashboard() {
    const host = document.getElementById('p15Dashboard');
    if (!host) return;
    const r = p15CollectStats();
    const prefs = p15GetPrefs();
    host.innerHTML =
      '<div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">' +
      '<div class="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-center"><p class="text-[10px] text-slate-500">المهام</p><p class="text-xl font-black text-emerald-600">' + r.done + '/' + r.total + '</p></div>' +
      '<div class="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-center"><p class="text-[10px] text-slate-500">النسبة</p><p class="text-xl font-black text-brand-600">' + r.percent + '%</p></div>' +
      '<div class="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-center"><p class="text-[10px] text-slate-500">واجبات معلقة</p><p class="text-xl font-black text-amber-600">' + r.pendingHw + '</p></div>' +
      '<div class="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-center"><p class="text-[10px] text-slate-500">امتحانات قادمة</p><p class="text-xl font-black text-rose-600">' + r.exams + '</p></div>' +
      '</div>' +
      '<div class="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-4 mb-3">' +
      '<h4 class="font-bold text-sm text-slate-900 dark:text-white mb-2">إعدادات التقارير</h4>' +
      '<label class="block text-xs text-slate-600 dark:text-slate-300 mb-1">البريد الإلكتروني</label>' +
      '<input id="p15Email" type="email" value="' + (prefs.email || '') + '" class="w-full mb-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm">' +
      '<label class="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 mb-3"><input id="p15Weekly" type="checkbox" ' + (prefs.weeklyEnabled ? 'checked' : '') + '> تقرير أسبوعي</label>' +
      '<button onclick="p15SaveSettings()" class="px-3 py-2 rounded-lg bg-brand-600 text-white text-xs font-bold">حفظ إعدادات التقارير</button>' +
      '</div>' +
      '<div class="flex flex-wrap gap-2 mb-3">' +
      '<button onclick="p15ShowReport()" class="px-3 py-2 rounded-lg bg-brand-600 text-white text-xs font-bold">توليد تقرير</button>' +
      '<button onclick="p15SendWeekly()" class="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold">إرسال بالبريد</button>' +
      '<button onclick="p15ExportCalendar()" class="px-3 py-2 rounded-lg bg-slate-700 text-white text-xs font-bold">تصدير ICS</button>' +
      '<button onclick="p15GoogleLink()" class="px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold">Google Calendar</button>' +
      '</div>' +
      '<p class="text-[11px] text-slate-500">البريد: ' + (prefs.email || '—') + '</p>';
  }

  function p15ShowReport() {
    const text = p15WeeklyText();
    let modal = document.getElementById('p15ReportModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'p15ReportModal';
      modal.className = 'fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-4';
      modal.innerHTML =
        '<div class="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-lg p-4">' +
        '<div class="flex items-center justify-between mb-3"><h3 class="font-black text-slate-900 dark:text-white">تقرير أسبوعي</h3>' +
        '<button onclick="document.getElementById(\'p15ReportModal\').remove()" class="text-slate-400 hover:text-slate-600">✕</button></div>' +
        '<textarea id="p15ReportText" class="w-full h-48 border border-slate-300 dark:border-slate-600 rounded-lg p-2 text-xs bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200" readonly></textarea>' +
        '<div class="flex gap-2 mt-3"><button onclick="p15SendWeekly()" class="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold">إرسال</button>' +
        '<button onclick="navigator.clipboard.writeText(document.getElementById(\'p15ReportText\').value)" class="px-3 py-2 rounded-lg bg-slate-600 text-white text-xs font-bold">نسخ</button></div>' +
        '</div>';
      document.body.appendChild(modal);
    }
    const ta = document.getElementById('p15ReportText');
    if (ta) ta.value = text;
  }

  async function p15SendWeekly() {
    const prefs = p15GetPrefs();
    let email = prefs.email || '';
    if (!email) {
      email = (window.prompt ? window.prompt('أدخل البريد الإلكتروني:') : '') || '';
      if (!email) return;
      prefs.email = email.trim();
      p15SavePrefs(prefs);
    }
    const report = p15WeeklyText();
    try {
      const res = await fetch('/api/reports/weekly', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, report: report })
      });
      const d = await res.json().catch(function () { return {}; });
      if (typeof window.showToast === 'function') {
        window.showToast(d && d.ok ? 'تم إرسال التقرير' : ((d && (d.message || d.error)) || 'تعذر الإرسال'));
      }
    } catch (e) {
      if (typeof window.showToast === 'function') window.showToast('خطأ في الاتصال');
    }
  }

  function p15ExportCalendar() {
    const now = new Date();
    const exams = (window.appState && window.appState.exams ? window.appState.exams : []).filter(function (e) {
      return e && e.examDate && new Date(e.examDate) >= now;
    });
    if (!exams.length) {
      if (typeof window.showToast === 'function') window.showToast('لا توجد امتحانات قادمة');
      return;
    }
    let ics = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//StudyPortal//AR\r\n';
    exams.forEach(function (e, i) {
      const date = String(e.examDate || '').replace(/-/g, '');
      if (!date) return;
      ics += 'BEGIN:VEVENT\r\nUID:exam-' + i + '@studyportal\r\nDTSTART;VALUE=DATE:' + date + '\r\nSUMMARY:' + (e.subjectName || 'امتحان') + '\r\nEND:VEVENT\r\n';
    });
    ics += 'END:VCALENDAR';
    const blob = new Blob([ics], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'studyportal-exams.ics';
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  function p15GoogleLink() {
    const now = new Date();
    const exams = (window.appState && window.appState.exams ? window.appState.exams : [])
      .filter(function (e) { return e && e.examDate && new Date(e.examDate) >= now; })
      .sort(function (a, b) { return new Date(a.examDate) - new Date(b.examDate); });
    const e = exams[0];
    if (!e) {
      if (typeof window.showToast === 'function') window.showToast('لا توجد امتحانات قادمة');
      return;
    }
    const title = encodeURIComponent(e.subjectName || 'امتحان');
    const date = String(e.examDate || '').replace(/-/g, '');
    const url = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + title + '&dates=' + date + '/' + date;
    window.open(url, '_blank');
  }

  function p15InjectSettings() {
    if (document.getElementById('p15SettingsCard')) return;
    const modal = document.getElementById('settingsModal');
    if (!modal) return;
    const prefs = p15GetPrefs();
    const card = document.createElement('div');
    card.id = 'p15SettingsCard';
    card.className = 'mt-4 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800';
    card.innerHTML =
      '<h4 class="font-bold text-sm text-slate-900 dark:text-white mb-2">التقارير</h4>' +
      '<label class="block text-xs text-slate-600 dark:text-slate-300 mb-1">البريد الإلكتروني</label>' +
      '<input id="p15Email" type="email" value="' + (prefs.email || '') + '" class="w-full mb-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm">' +
      '<label class="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 mb-3"><input id="p15Weekly" type="checkbox" ' + (prefs.weeklyEnabled ? 'checked' : '') + '> تقرير أسبوعي</label>' +
      '<button onclick="p15SaveSettings()" class="px-3 py-2 rounded-lg bg-brand-600 text-white text-xs font-bold">حفظ إعدادات التقارير</button>';
    modal.appendChild(card);
  }

  function p15SaveSettings() {
    const prefs = p15GetPrefs();
    const emailEl = document.getElementById('p15Email');
    const weeklyEl = document.getElementById('p15Weekly');
    if (emailEl) prefs.email = String(emailEl.value || '').trim();
    if (weeklyEl) prefs.weeklyEnabled = !!weeklyEl.checked;
    p15SavePrefs(prefs);
    if (typeof window.showToast === 'function') window.showToast('تم حفظ إعدادات التقارير');
    p15RenderDashboard();
  }

  function p15Wrap() {
    if (window.applyUserData && !window.__p15WrappedApply) {
      const orig = window.applyUserData;
      window.applyUserData = function (u) {
        const r = orig.apply(this, arguments);
        try { p15RenderDashboard(); } catch (e) { }
        return r;
      };
      window.__p15WrappedApply = true;
    }
    if (window.renderApp && !window.__p15WrappedRender) {
      const orig = window.renderApp;
      window.renderApp = function () {
        const r = orig.apply(this, arguments);
        try { p15RenderDashboard(); } catch (e) { }
        return r;
      };
      window.__p15WrappedRender = true;
    }
  }

  // exports
  window.p15GetPrefs = p15GetPrefs;
  window.p15SavePrefs = p15SavePrefs;
  window.p15CollectStats = p15CollectStats;
  window.p15RenderDashboard = p15RenderDashboard;
  window.p15ShowReport = p15ShowReport;
  window.p15SendWeekly = p15SendWeekly;
  window.p15ExportCalendar = p15ExportCalendar;
  window.p15GoogleLink = p15GoogleLink;
  window.p15InjectSettings = p15InjectSettings;
  window.p15SaveSettings = p15SaveSettings;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(p15Wrap, 0); });
  } else {
    setTimeout(p15Wrap, 0);
  }
})();
