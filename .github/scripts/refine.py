import re

p='public/index.html'
s=open(p,encoding='utf-8').read()
anchor="<button class=\"wael-nav-btn\" data-tab=\"calculator\" onclick=\"switchTab('calculator')\"><i class=\"fa-solid fa-calculator\"></i><span>الآلة الحاسبة</span></button>"
addition=anchor+"\n            <button class=\"wael-nav-btn\" data-tab=\"reports\" onclick=\"switchTab('reports')\"><i class=\"fa-solid fa-chart-line\"></i><span>التقارير</span></button>"
if s.count('wael-nav-btn" data-tab="reports"')==0:
    assert anchor in s, 'index anchor missing'
    s=s.replace(anchor,addition,1)
open(p,'w',encoding='utf-8').write(s)

p='public/service-worker.js'
s=open(p,encoding='utf-8').read()
s=s.replace("study-portal-v67","study-portal-v68")
open(p,'w',encoding='utf-8').write(s)

p='public/js/app.js'
s=open(p,encoding='utf-8').read()
marker='/* __reports_sidebar_hook__ */'
if marker not in s:
    hook='\n'+marker+'\nvar _origSwitchTabReportsSidebar = switchTab;\nswitchTab = function(tab) {\n    _origSwitchTabReportsSidebar(tab);\n    if (tab === "reports") { try { if (typeof p15RenderDashboard === "function") p15RenderDashboard(); } catch(e){} }\n};\n'
    s=s+hook
open(p,'w',encoding='utf-8').write(s)

p='public/js/p15.js'
s=open(p,encoding='utf-8').read()
block='''    if (window.openSettingsModal && !window.__p15WrappedSettings) {
      const orig = window.openSettingsModal;
      window.openSettingsModal = function () {
        const r = orig.apply(this, arguments);
        try { p15InjectSettings(); } catch (e) { }
        return r;
      };
      window.__p15WrappedSettings = true;
    }
'''
if block in s:
    s=s.replace(block,'',1)
newfunc='''  function p15RenderDashboard() {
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
'''
s=re.sub(r'  function p15RenderDashboard\(\) \{.*?\n  \}\n', newfunc, s, count=1, flags=re.S)
open(p,'w',encoding='utf-8').write(s)
print('done')
