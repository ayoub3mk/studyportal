(function(){
'use strict';
var KEY='p19Polish';
function loadCfg(){try{return JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){return{};}}
function saveCfg(v){try{localStorage.setItem(KEY,JSON.stringify(v));}catch(e){}}
function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function showToastSafe(msg){try{if(typeof showToast==='function')showToast(msg);else console.log(msg);}catch(e){}}

/* ---- Tooltip system ---- */
function injectTooltipStyle(){
 if(document.getElementById('p19TipStyle'))return;
 var st=document.createElement('style');
 st.id='p19TipStyle';
 st.textContent='#p19Tip{position:fixed;z-index:99999;pointer-events:none;background:#0f172a;color:#fff;font-size:12px;padding:6px 10px;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,.25);max-width:260px;white-space:normal;opacity:0;transition:opacity .15s;}#p19Tip.show{opacity:1;}';
 document.head.appendChild(st);
 var tip=document.createElement('div');
 tip.id='p19Tip';
 document.body.appendChild(tip);
}
function showTip(text,x,y){
 var tip=document.getElementById('p19Tip'); if(!tip)return;
 tip.textContent=text;
 tip.style.left=(x+12)+'px';
 tip.style.top=(y+12)+'px';
 tip.classList.add('show');
}
function hideTip(){var tip=document.getElementById('p19Tip'); if(tip) tip.classList.remove('show');}

function attachTooltips(){
 document.querySelectorAll('[data-tip]').forEach(function(el){
  if(el._p19tip) return; el._p19tip=true;
  el.addEventListener('mouseenter',function(e){showTip(el.getAttribute('data-tip'),e.clientX,e.clientY);});
  el.addEventListener('mousemove',function(e){var tip=document.getElementById('p19Tip');if(tip&&tip.classList.contains('show')){tip.style.left=(e.clientX+12)+'px';tip.style.top=(e.clientY+12)+'px';}});
  el.addEventListener('mouseleave',hideTip);
  el.addEventListener('focus',function(e){var r=el.getBoundingClientRect();showTip(el.getAttribute('data-tip'),r.right,r.bottom);});
  el.addEventListener('blur',hideTip);
 });
}

/* convert title attributes to data-tip for richer styling */
function migrateTitles(){
 document.querySelectorAll('[title]:not([data-tip])').forEach(function(el){
  var t=el.getAttribute('title');
  if(t && t.trim()){ el.setAttribute('data-tip',t); el.removeAttribute('title'); }
 });
}

/* ---- Keyboard shortcuts ---- */
var shortcuts=[
 {keys:'Ctrl+K', desc:'بحث سريع (لوحة الأوامر)', action:function(){ if(typeof window.p12OpenPalette==='function') window.p12OpenPalette(); else { var s=document.getElementById('searchInput'); if(s){s.focus();s.select();} } }},
 {keys:'Ctrl+/', desc:'عرض الاختصارات', action:function(){ openHelp(); }},
 {keys:'Esc', desc:'إغلاق النافذة/القائمة', action:function(){ closeOverlays(); }},
 {keys:'Ctrl+P', desc:'طباعة', action:function(){ if(typeof window.print==='function') window.print(); }},
 {keys:'Ctrl+Shift+D', desc:'تبديل الوضع الليلي', action:function(){ if(typeof window.toggleDarkMode==='function') window.toggleDarkMode(); else { var b=document.querySelector('[onclick*="toggleDark"]'); if(b) b.click(); } }},
 {keys:'Ctrl+S', desc:'حفظ (تلقائي)', action:function(){ if(typeof window.saveState==='function') window.saveState(); showToastSafe('تم الحفظ'); }},
];

function closeOverlays(){
 var ids=['p19Help','p18Overlay','p17Overlay','attachmentViewerModal','notificationsModal','exercisesModal'];
 ids.forEach(function(id){ var el=document.getElementById(id); if(el) el.style.display='none'; });
 document.querySelectorAll('.modal-overlay,.overlay').forEach(function(el){ el.classList.add('hidden'); });
}

function handleKey(e){
 var key=e.key; var ctrl=e.ctrlKey||e.metaKey; var shift=e.shiftKey;
 var match=null;
 shortcuts.forEach(function(s){
  var parts=s.keys.split('+');
  var needCtrl=parts.indexOf('Ctrl')>=0;
  var needShift=parts.indexOf('Shift')>=0;
  var needKey=parts[parts.length-1];
  if(needCtrl===ctrl && needShift===shift && key.toLowerCase()===needKey.toLowerCase()){ match=s; }
 });
 if(match){ e.preventDefault(); try{ match.action(); }catch(err){console.error(err);} return; }
 if(key==='Escape'){ closeOverlays(); }
}

/* ---- Help modal ---- */
function openHelp(){
 if(document.getElementById('p19Help')){ document.getElementById('p19Help').style.display='flex'; return; }
 var ov=document.createElement('div');
 ov.id='p19Help';
 ov.style.cssText='position:fixed;inset:0;z-index:9996;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px;';
 var rows=shortcuts.map(function(s){ return '<tr><td style="padding:6px 10px;font-weight:700;white-space:nowrap;">'+esc(s.keys)+'</td><td style="padding:6px 10px;color:#475569;">'+esc(s.desc)+'</td></tr>'; }).join('');
 ov.innerHTML='<div style="background:#fff;border-radius:16px;max-width:480px;width:100%;max-height:90vh;overflow:auto;padding:16px;">'+
  '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">'+
   '<h3 style="margin:0;font-size:18px;font-weight:800;">⌨️ اختصارات لوحة المفاتيح</h3>'+
   '<button type="button" id="p19HelpClose" style="border:none;background:#e2e8f0;border-radius:8px;padding:6px 10px;cursor:pointer;">✕</button>'+
  '</div>'+
  '<table style="width:100%;border-collapse:collapse;font-size:13px;">'+rows+'</table>'+
  '<p style="font-size:11px;color:#94a3b8;margin-top:12px;">i18n: ar/fr/en مدعومة. وضع الطباعة: Ctrl+P أو أزرار الطباعة في التبويبات.</p>'+
 '</div>';
 document.body.appendChild(ov);
 document.getElementById('p19HelpClose').onclick=function(){ov.style.display='none';};
 ov.addEventListener('click',function(e){if(e.target===ov)ov.style.display='none';});
}

/* ---- Floating help button ---- */
function injectFab(){
 if(document.getElementById('p19Fab'))return;
 var btn=document.createElement('button');
 btn.id='p19Fab'; btn.type='button'; btn.textContent='?'; btn.title='اختصارات';
 btn.style.cssText='position:fixed;inset-inline-start:20px;bottom:20px;z-index:9990;width:40px;height:40px;border:none;border-radius:50%;background:#64748b;color:#fff;font-size:18px;font-weight:800;box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer;';
 btn.onclick=openHelp;
 document.body.appendChild(btn);
}

/* ---- init ---- */
function init(){
 injectTooltipStyle();
 migrateTitles();
 attachTooltips();
 injectFab();
 document.addEventListener('keydown',handleKey);
 /* re-scan tooltips periodically for dynamically added elements */
 setInterval(function(){ migrateTitles(); attachTooltips(); }, 2000);
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){setTimeout(init,700);}); else setTimeout(init,700);

})();
