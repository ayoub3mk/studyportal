(function(){
'use strict';
var KEY='p18Mobile';
function loadCfg(){try{return JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){return{};}}
function saveCfg(v){try{localStorage.setItem(KEY,JSON.stringify(v));}catch(e){}}
function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function cfg(){var c=loadCfg(); if(typeof c.smart!=='boolean')c.smart=true; if(typeof c.push!=='boolean')c.push=false; return c;}
function showToastSafe(msg){try{if(typeof showToast==='function')showToast(msg);else console.log(msg);}catch(e){}}
function urlBase64ToUint8Array(base64String){var padding='='.repeat((4-base64String.length%4)%4);var base64=(base64String+padding).replace(/-/g,'+').replace(/_/g,'/');var rawData=window.atob(base64);var outputArray=new Uint8Array(rawData.length);for(var i=0;i<rawData.length;++i)outputArray[i]=rawData.charCodeAt(i);return outputArray;}

function handleDeepLink(){
 try{
  var p=new URLSearchParams(location.search);
  var tab=p.get('tab');
  if(tab && typeof window.switchTab==='function'){setTimeout(function(){window.switchTab(tab);},900);}
  var act=p.get('action');
  if(act==='pomodoro'){setTimeout(function(){if(typeof window.openFocusModal==='function')window.openFocusModal();},1000);}
  if(act==='exam'){setTimeout(function(){if(typeof window.startExamMode==='function')window.startExamMode();},1000);}
 }catch(e){}
}

var deferredPrompt=null;
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();deferredPrompt=e;showInstallBanner();});
function isMobileDevice(){ try{ return window.matchMedia('(max-width: 768px)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent||''); }catch(e){ return false; } }
function showInstallBanner(){
 if(!isMobileDevice())return;
 if(document.getElementById('p18Install'))return;
 var b=document.createElement('div');
 b.id='p18Install';
 b.style.cssText='position:fixed;inset-inline-start:16px;bottom:16px;z-index:9992;background:#16a34a;color:#fff;padding:10px 14px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.25);display:flex;gap:8px;align-items:center;font-size:13px;font-weight:700;';
 b.innerHTML='<span>تثبيت التطبيق على الشاشة الرئيسية</span><button id="p18InstallBtn" style="background:#fff;color:#16a34a;border:none;border-radius:8px;padding:4px 10px;font-weight:800;cursor:pointer;">تثبيت</button><button id="p18InstallClose" style="background:transparent;color:#fff;border:none;font-size:16px;cursor:pointer;">✕</button>';
 document.body.appendChild(b);
 document.getElementById('p18InstallBtn').onclick=function(){if(deferredPrompt){deferredPrompt.prompt();deferredPrompt.userChoice.then(function(){deferredPrompt=null;b.remove();});}};
 document.getElementById('p18InstallClose').onclick=function(){b.remove();};
}
window.addEventListener('appinstalled',function(){var b=document.getElementById('p18Install');if(b)b.remove();});

function injectFab(){
 if(!isMobileDevice())return;
 if(document.getElementById('p18Fab'))return;
 var btn=document.createElement('button');
 btn.id='p18Fab';btn.type='button';btn.textContent='📱';btn.title='الجوال';
 btn.style.cssText='position:fixed;inset-inline-end:20px;bottom:80px;z-index:9990;width:44px;height:44px;border:none;border-radius:50%;background:#0ea5e9;color:#fff;font-size:20px;box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer;';
 btn.onclick=openModal;
 document.body.appendChild(btn);
}
function openModal(){
 if(document.getElementById('p18Overlay')){document.getElementById('p18Overlay').style.display='flex';refresh();return;}
 var ov=document.createElement('div');
 ov.id='p18Overlay';
 ov.style.cssText='position:fixed;inset:0;z-index:9995;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px;';
 ov.innerHTML='<div style="background:#fff;border-radius:16px;max-width:520px;width:100%;max-height:90vh;overflow:auto;padding:16px;">'+
  '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">'+
   '<h3 style="margin:0;font-size:18px;font-weight:800;">📱 الجوال</h3>'+
   '<button type="button" id="p18Close" style="border:none;background:#e2e8f0;border-radius:8px;padding:6px 10px;cursor:pointer;">✕</button>'+
  '</div>'+
  '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">'+
   '<button class="p18tab" data-tab="push">Web Push</button>'+
   '<button class="p18tab" data-tab="smart">إشعارات ذكية</button>'+
   '<button class="p18tab" data-tab="widget">Widget</button>'+
   '<button class="p18tab" data-tab="quick">اختصارات</button>'+
  '</div>'+
  '<div id="p18push" class="p18panel"></div>'+
  '<div id="p18smart" class="p18panel" style="display:none"></div>'+
  '<div id="p18widget" class="p18panel" style="display:none"></div>'+
  '<div id="p18quick" class="p18panel" style="display:none"></div>'+
 '</div>';
 document.body.appendChild(ov);
 document.getElementById('p18Close').onclick=function(){ov.style.display='none';};
 ov.addEventListener('click',function(e){if(e.target===ov)ov.style.display='none';});
 document.querySelectorAll('.p18tab').forEach(function(b){b.style.cssText='padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;cursor:pointer;font-size:13px;';b.onclick=function(){switchTab(b.getAttribute('data-tab'));};});
 refresh();
 switchTab('push');
}
function switchTab(t){['push','smart','widget','quick'].forEach(function(x){var el=document.getElementById('p18'+x);if(el)el.style.display=(x===t?'block':'none');});}
function refresh(){renderPush();renderSmart();renderWidget();renderQuick();}

/* مفتاح VAPID العام — يُضبط عبر window.VAPID_PUBLIC_KEY или متغير بيئة. إن لم يُضبط، Web Push يُعطّل بسلاسة. */
var _vapidKey='';
function vapidKey(){return _vapidKey;}
function fetchVapidKey(){
 try{
  fetch('/api/push/vapid-public-key',{credentials:'include'}).then(function(r){return r.json();}).then(function(d){
   if(d && d.publicKey){ _vapidKey=String(d.publicKey).trim(); }
   else { _vapidKey=''; }
   if(typeof renderPush==='function') renderPush();
  }).catch(function(){ _vapidKey=''; });
 }catch(e){}
}
fetchVapidKey();
function validVapid(k){return !!k && k.length>=40 && k.indexOf('...')===-1;}
function pushSupported(){return 'serviceWorker' in navigator && 'PushManager' in window;}
function pushAvailable(){return pushSupported() && validVapid(vapidKey());}
function renderPush(){
 var el=document.getElementById('p18push');if(!el)return;
 var c=cfg();
 var supported=pushSupported();
 var available=pushAvailable();
 var html='<p style="font-size:13px;color:#475569;margin:0 0 10px;">Web Push يسمح بوصول إشعارات حتى عندما يكون التطبيق مغلقاً.</p>';
 html+='<div style="font-size:13px;margin-bottom:8px;">دعم المتصفح: <b>'+(supported?'متوفر':'غير متوفر')+'</b></div>';
 html+='<div style="font-size:13px;margin-bottom:8px;">مفتاح VAPID: <b>'+(available?' مضبوط':'غير مضبوط')+'</b></div>';
 html+='<div style="font-size:13px;margin-bottom:12px;">الحالة: <b>'+(c.push?'مشترك':'غير مشترك')+'</b></div>';
 if(supported){
  if(available){
   html+='<button id="p18PushToggle" style="padding:8px 14px;border:none;border-radius:8px;background:#0ea5e9;color:#fff;font-weight:700;cursor:pointer;">'+(c.push?'إلغاء الاشتراك':'اشتراك')+'</button>';
  }else{
   html+='<p style="font-size:12px;color:#b45309;background:#fef3c7;padding:8px;border-radius:8px;">Web Push غير متاح: لم يُضبط مفتاح VAPID على الخادم. الإشعارات داخل التطبيق (in-app) ما زالت تعمل.</p>';
  }
  html+=' <button id="p18PushTest" style="padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;cursor:pointer;font-weight:700;">اختبار</button>';
 }
 html+='<p style="font-size:11px;color:#94a3b8;margin-top:10px;">لتفعيل Web Push: ضبط VAPID_PUBLIC_KEY على الخادم وإعادة النشر.</p>';
 el.innerHTML=html;
 var tog=document.getElementById('p18PushToggle'); if(tog) tog.onclick=togglePush;
 var test=document.getElementById('p18PushTest'); if(test) test.onclick=testPush;
}
function togglePush(){
 var c=cfg();
 if(c.push){var oldSub=null;try{oldSub=JSON.parse(localStorage.getItem('p18PushSub')||'null');}catch(e){}c.push=false;saveCfg(c);try{localStorage.removeItem('p18PushSub');}catch(e){}fetch('/api/push/unsubscribe',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:oldSub&&oldSub.endpoint?oldSub.endpoint:null})}).catch(function(){});renderPush();showToastSafe('تم إلغاء الاشتراك');return;}
 if(!pushAvailable()){showToastSafe('Web Push غير متاح (VAPID غير مضبوط)');return;}
 if(!('Notification' in window)){showToastSafe('المتصفح لا يدعم الإشعارات');return;}
 function doSubscribe(){
  navigator.serviceWorker.ready.then(function(reg){
   return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(vapidKey())});
  }).then(function(sub){
   c.push=true;saveCfg(c);
   try{localStorage.setItem('p18PushSub',JSON.stringify(sub));}catch(e){}
   fetch('/api/push/subscribe',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({subscription:sub})}).then(function(r){return r.json().catch(function(){return {};});}).then(function(d){if(!(d&&d.ok)){showToastSafe('فشل حفظ الاشتراك على الخادم');}}).catch(function(){});
   renderPush();showToastSafe('تم الاشتراك');
  }).catch(function(err){c.push=false;saveCfg(c);renderPush();var msg=(err&&err.message)?err.message:String(err);console.error('Push subscribe error:',err);showToastSafe('فشل الاشتراك: '+msg);});
 }
 if(Notification.permission==='granted'){doSubscribe();}
 else if(Notification.permission==='denied'){showToastSafe('تم رفض الإشعارات في المتصفح');}
 else {
  Notification.requestPermission().then(function(p){
   if(p==='granted')doSubscribe();else showToastSafe('لم يتم منح إذن الإشعارات');
  }).catch(function(){showToastSafe('فشل طلب إذن الإشعارات');});
 }
}
function testPush(){
 try{
  fetch('/api/push/test',{method:'POST',credentials:'include'}).then(function(r){return r.json();}).then(function(d){
   if(d && d.ok){ showToastSafe('تم إرسال Push (sent: '+(d.sent||0)+')'); }
   else { if(typeof showNotification==='function') showNotification('اختبار Push','إشعار تجريبي','p18-test'); }
  }).catch(function(){ if(typeof showNotification==='function') showNotification('اختبار Push','إشعار تجريبي','p18-test'); });
 }catch(e){ if(typeof showNotification==='function') showNotification('اختبار Push','إشعار تجريبي','p18-test'); }
}

function renderSmart(){
 var el=document.getElementById('p18smart');if(!el)return;
 var c=cfg();
 var html='<label style="display:flex;align-items:center;gap:8px;margin-bottom:8px;font-size:13px;"><input type="checkbox" id="p18SmartToggle" '+(c.smart?'checked':'')+'> إشعارات ذكية (تذكير Streak، امتحان غداً، واجبات متأخرة)</label>';
 html+='<div style="font-size:12px;color:#475569;margin-bottom:8px;">تُفحص كل 30 دقيقة.</div>';
 html+='<button id="p18SmartRun" style="padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;cursor:pointer;font-weight:700;">فحص الآن</button>';
 el.innerHTML=html;
 document.getElementById('p18SmartToggle').onchange=function(e){c.smart=e.target.checked;saveCfg(c);};
 document.getElementById('p18SmartRun').onclick=runSmartChecks;
}
function runSmartChecks(){
 if(!cfg().smart)return;
 if(typeof showNotification!=='function')return;
 try{
  var sp=(window.CURRENT_STATS&&window.CURRENT_STATS.todayProgress)||null;
  if(sp && !sp.goal_met){showNotification('🔥 Streak في خطر','لم تحقق هدفك اليومي بعد. أكمل مهمة واحدة!','p18-streak');}
 }catch(e){}
 try{
  if(window.appState && Array.isArray(window.appState.subjects)){
   window.appState.subjects.forEach(function(s){
    if(!s.examDate)return;
    var d=new Date(s.examDate);d.setHours(0,0,0,0);
    var t=new Date();t.setHours(0,0,0,0);
    var diff=Math.round((d-t)/86400000);
    if(diff===1){var name=(typeof displayName==='function')?displayName(s):s.id;showNotification('⚠️ امتحان غداً','امتحان '+name+' غداً. راجع اليوم!','p18-exam-'+s.id);}
   });
  }
 }catch(e){}
 try{
  if(window.appState && Array.isArray(window.appState.homework)){
   var over=window.appState.homework.filter(function(h){return !h.completed && h.due && new Date(h.due)<new Date();});
   if(over.length){showNotification('📝 واجبات متأخرة','لديك '+over.length+' واجب متأخر.','p18-hw');}
  }
 }catch(e){}
 showToastSafe('تم الفحص');
}
setInterval(function(){if(cfg().smart)runSmartChecks();},1800000);
function renderWidget(){
 var el=document.getElementById('p18widget');if(!el)return;
 var total=0,done=0;
 try{
  (window.appState&&window.appState.subjects||[]).forEach(function(s){
   if(s.sections)s.sections.forEach(function(sec){sec.items.forEach(function(it){total++;if(it.checked)done++;});});
   else if(s.items)s.items.forEach(function(it){total++;if(it.checked)done++;});
  });
 }catch(e){}
 var hwPending=0;
 try{hwPending=(window.appState&&window.appState.homework||[]).filter(function(h){return !h.completed;}).length;}catch(e){}
 var pct=total?Math.round(done/total*100):0;
 var html='<div style="background:linear-gradient(135deg,#0ea5e9,#6366f1);color:#fff;border-radius:14px;padding:14px;">'+
  '<div style="font-size:12px;opacity:.9;">ملخص اليوم</div>'+
  '<div style="font-size:26px;font-weight:800;margin:4px 0;">'+pct+'%</div>'+
  '<div style="font-size:12px;opacity:.9;">'+done+' / '+total+' ورقة • '+hwPending+' واجب معلق</div>'+
  '<div style="height:6px;background:rgba(255,255,255,.3);border-radius:99px;margin-top:8px;overflow:hidden;"><div style="height:100%;width:'+pct+'%;background:#fff;border-radius:99px;"></div></div>'+
 '</div>';
 html+='<p style="font-size:11px;color:#94a3b8;margin-top:8px;">Widget (معاينة). على Android/Chrome يمكن تثبيت التطبيق للوصول السريع.</p>';
 el.innerHTML=html;
}

function renderQuick(){
 var el=document.getElementById('p18quick');if(!el)return;
 var items=[
  {label:'قائمة المراجعة',tab:'checklist',icon:'fa-list-check'},
  {label:'الواجبات',tab:'homework',icon:'fa-pen'},
  {label:'Pomodoro',action:'pomodoro',icon:'fa-clock'},
  {label:'وضع الامتحان',action:'exam',icon:'fa-graduation-cap'},
  {label:'الملاحظات',tab:'notes',icon:'fa-sticky-note'},
  {label:'الإحصائيات',tab:'stats',icon:'fa-chart-bar'}
 ];
 var html='<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">';
 items.forEach(function(it,i){html+='<button class="p18quickbtn" data-i="'+i+'" style="padding:10px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;cursor:pointer;font-size:13px;font-weight:700;text-align:start;"><i class="fa-solid '+it.icon+' me-2"></i>'+esc(it.label)+'</button>';});
 html+='</div>';
 el.innerHTML=html;
 el.querySelectorAll('.p18quickbtn').forEach(function(b){
  b.onclick=function(){
   var it=items[+b.getAttribute('data-i')];
   if(it.tab && typeof window.switchTab==='function')window.switchTab(it.tab);
   if(it.action==='pomodoro' && typeof window.openFocusModal==='function')window.openFocusModal();
   if(it.action==='exam' && typeof window.startExamMode==='function')window.startExamMode();
   var ov=document.getElementById('p18Overlay');if(ov)ov.style.display='none';
  };
 });
}

function init(){handleDeepLink();injectFab();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(init,600);});else setTimeout(init,600);

if('serviceWorker' in navigator){
 navigator.serviceWorker.addEventListener('message',function(e){
  if(e.data && e.data.type==='P18_SHOW_NOTIFICATION'){
   try{if(typeof showNotification==='function')showNotification(e.data.title||'إشعار',e.data.body||'','p18-sw');}catch(err){}
  }
 });
}


})();
