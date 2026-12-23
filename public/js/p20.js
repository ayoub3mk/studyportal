(function(){
'use strict';
var KEY='p20Unique';
function loadCfg(){try{return JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){return{};}}
function saveCfg(v){try{localStorage.setItem(KEY,JSON.stringify(v));}catch(e){}}
function esc(s){return String(s||'').replace(/[&<>\"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c];});}
function showToastSafe(msg){try{if(typeof showToast==='function')showToast(msg);else console.log(msg);}catch(e){}}

/* ---- dynamic script loader ---- */
function loadScript(src){return new Promise(function(resolve,reject){if(document.querySelector('script[src="'+src+'"]')){resolve();return;}var s=document.createElement('script');s.src=src;s.onload=function(){resolve();};s.onerror=function(){reject(new Error('load failed: '+src));};document.head.appendChild(s);});}

/* ---- floating button + modal ---- */
function injectFab(){
 if(document.getElementById('p20Fab'))return;
 var btn=document.createElement('button');
 btn.id='p20Fab'; btn.type='button'; btn.textContent='🏆'; btn.title='المرحلة الفريدة';
 btn.style.cssText='position:fixed;inset-inline-end:20px;bottom:130px;z-index:9990;width:44px;height:44px;border:none;border-radius:50%;background:#f59e0b;color:#fff;font-size:20px;box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer;';
 btn.onclick=openModal;
 document.body.appendChild(btn);
}
function openModal(){
 if(document.getElementById('p20Overlay')){document.getElementById('p20Overlay').style.display='flex';refresh();return;}
 var ov=document.createElement('div');
 ov.id='p20Overlay';
 ov.style.cssText='position:fixed;inset:0;z-index:9995;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px;';
 ov.innerHTML='<div style="background:#fff;border-radius:16px;max-width:640px;width:100%;max-height:90vh;overflow:auto;padding:16px;">'+
  '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">'+
   '<h3 style="margin:0;font-size:18px;font-weight:800;">🏆 المرحلة الفريدة</h3>'+
   '<button type="button" id="p20Close" style="border:none;background:#e2e8f0;border-radius:8px;padding:6px 10px;cursor:pointer;">✕</button>'+
  '</div>'+
  '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">'+
   '<button class="p20tab" data-tab="heat">Heatmap سنوي</button>'+
   '<button class="p20tab" data-tab="shot">Screenshot إنجاز</button>'+
   '<button class="p20tab" data-tab="cert">شهادة PDF</button>'+
   '<button class="p20tab" data-tab="grp">Pomodoro جماعي</button>'+
  '</div>'+
  '<div id="p20heat" class="p20panel"></div>'+
  '<div id="p20shot" class="p20panel" style="display:none"></div>'+
  '<div id="p20cert" class="p20panel" style="display:none"></div>'+
  '<div id="p20grp" class="p20panel" style="display:none"></div>'+
 '</div>';
 document.body.appendChild(ov);
 document.getElementById('p20Close').onclick=function(){ov.style.display='none';};
 ov.addEventListener('click',function(e){if(e.target===ov)ov.style.display='none';});
 document.querySelectorAll('.p20tab').forEach(function(b){b.style.cssText='padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;cursor:pointer;font-size:13px;';b.onclick=function(){switchTab(b.getAttribute('data-tab'));};});
 refresh();
 switchTab('heat');
}
function switchTab(t){['heat','shot','cert','grp'].forEach(function(x){var el=document.getElementById('p20'+x);if(el)el.style.display=(x===t?'block':'none');});}
function refresh(){renderHeat();renderShot();renderCert();renderGroup();}

/* ---- Yearly heatmap ---- */
var _heatDays=null;
function fetchHeatDays(){
 if(_heatDays) return Promise.resolve(_heatDays);
 return fetch('/api/stats/heatmap',{credentials:'include'}).then(function(r){return r.json();}).then(function(d){_heatDays=(d&&d.days)||[];return _heatDays;}).catch(function(){_heatDays=[];return _heatDays;});
}
function renderHeat(){
 var el=document.getElementById('p20heat'); if(!el) return;
 el.innerHTML='<p style="font-size:13px;color:#475569;margin:0 0 10px;">خريطة نشاط سنوية (أيام تحقيق الهدف).</p><div id="p20HeatGrid" style="display:flex;gap:3px;flex-wrap:wrap;"></div><div id="p20HeatLegend" style="font-size:11px;color:#94a3b8;margin-top:8px;"></div>';
 fetchHeatDays().then(function(days){
  var set={}; days.forEach(function(d){set[d]=true;});
  var grid=document.getElementById('p20HeatGrid'); if(!grid) return;
  grid.innerHTML='';
  var today=new Date(); today.setHours(0,0,0,0);
  /* 365 days ending today */
  var cells=[];
  for(var i=364;i>=0;i--){
   var d=new Date(today); d.setDate(d.getDate()-i);
   var s=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
   cells.push({date:s, met:!!set[s]});
  }
  /* render as 53 columns x 7 rows approx: simple flex wrap of 13px squares */
  cells.forEach(function(c){
   var sq=document.createElement('div');
   sq.title=c.date+(c.met?' ✓':'');
   sq.style.cssText='width:12px;height:12px;border-radius:2px;background:'+(c.met?'#16a34a':'#e2e8f0')+';';
   grid.appendChild(sq);
  });
  var total=days.length;
  var leg=document.getElementById('p20HeatLegend'); if(leg) leg.textContent='أيام محققة: '+total+' / 365';
 });
}

/* ---- Screenshot achievement ---- */
function renderShot(){
 var el=document.getElementById('p20shot'); if(!el) return;
 el.innerHTML='<p style="font-size:13px;color:#475569;margin:0 0 10px;">التقط لقطة شاشة لإنجازك (التقدم/الإحصائيات) وشاركها.</p>'+
  '<div style="display:flex;gap:8px;flex-wrap:wrap;">'+
   '<button id="p20ShotBtn" style="padding:8px 14px;border:none;border-radius:8px;background:#0ea5e9;color:#fff;font-weight:700;cursor:pointer;">📸 التقاط</button>'+
   '<button id="p20ShotBody" style="padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-weight:700;cursor:pointer;">التقاط الصفحة كاملة</button>'+
  '</div>'+
  '<p id="p20ShotStatus" style="font-size:11px;color:#94a3b8;margin-top:8px;"></p>';
 document.getElementById('p20ShotBtn').onclick=function(){captureElement(document.getElementById('tab-progress')||document.body,'progress');};
 document.getElementById('p20ShotBody').onclick=function(){captureElement(document.body,'full');};
}
function captureElement(target, label){
 var st=document.getElementById('p20ShotStatus'); if(st) st.textContent='جاري التحضير...';
 loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js').then(function(){
  return window.html2canvas(target,{scale:2,useCORS:true,backgroundColor:'#ffffff'});
 }).then(function(canvas){
  var url=canvas.toDataURL('image/png');
  var a=document.createElement('a'); a.href=url; a.download='achievement-'+label+'-'+Date.now()+'.png'; a.click();
  if(st) st.textContent='تم الحفظ.';
  showToastSafe('تم حفظ اللقطة');
 }).catch(function(err){ if(st) st.textContent='فشل: '+(err&&err.message?err.message:err); console.error(err); });
}

/* ---- Certificate PDF ---- */
var _meCache=null;
function getMe(){ if(_meCache) return Promise.resolve(_meCache); return fetch('/api/me',{credentials:'include'}).then(function(r){return r.json();}).then(function(d){_meCache=d;return d;}).catch(function(){return null;});}
function getStats(){ return fetch('/api/stats',{credentials:'include'}).then(function(r){return r.json();}).catch(function(){return null;});}
function renderCert(){
 var el=document.getElementById('p20cert'); if(!el) return;
 el.innerHTML='<p style="font-size:13px;color:#475569;margin:0 0 10px;">أنشئ شهادة PDF لإنجازك (اسم، نقاط، streak، شارات).</p>'+
  '<button id="p20CertBtn" style="padding:8px 14px;border:none;border-radius:8px;background:#7c3aed;color:#fff;font-weight:700;cursor:pointer;">📄 إنشاء شهادة PDF</button>'+
  '<p id="p20CertStatus" style="font-size:11px;color:#94a3b8;margin-top:8px;"></p>';
 document.getElementById('p20CertBtn').onclick=makeCert;
}
function makeCert(){
 var st=document.getElementById('p20CertStatus'); if(st) st.textContent='جاري التحضير...';
 loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js').then(function(){
  return Promise.all([getMe(), getStats()]);
 }).then(function(res){
  var me=res[0], stats=res[1];
  var name=(me&&me.user&&me.user.name)?me.user.name:'Student';
  var points=(stats&&stats.points)!=null?stats.points:0;
  var streak=(stats&&stats.currentStreak)!=null?stats.currentStreak:0;
  var badges=0; try{ badges=(window.appState&&window.appState.badges)?window.appState.badges.length:0; }catch(e){}
  var jsPDF=window.jspdf.jsPDF;
  var doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
  var w=doc.internal.pageSize.getWidth();
  doc.setFillColor(245,158,11); doc.rect(0,0,w,20,'F');
  doc.setTextColor(255,255,255); doc.setFontSize(18); doc.text('شهادة إنجاز — Study Portal', w/2, 13, {align:'center'});
  doc.setTextColor(30,36,51); doc.setFontSize(26); doc.text('شهادة إنجاز', w/2, 50, {align:'center'});
  doc.setFontSize(16); doc.text('يُمنح هذا إلى', w/2, 65, {align:'center'});
  doc.setFontSize(22); doc.setTextColor(79,70,229); doc.text(name, w/2, 80, {align:'center'});
  doc.setTextColor(30,36,51); doc.setFontSize(13);
  doc.text('لإكمال مراحل المراجعة والتحضير بنجاح.', w/2, 95, {align:'center'});
  doc.text('النقاط: '+points+'   |   Streak: '+streak+' يوم   |   شارات: '+badges, w/2, 110, {align:'center'});
  doc.setFontSize(11); doc.setTextColor(90,100,120);
  doc.text('التاريخ: '+new Date().toLocaleDateString(), w/2, 135, {align:'center'});
  doc.text('Study Portal — بوابة المساعد الدراسي', w/2, 150, {align:'center'});
  doc.save('certificate-'+Date.now()+'.pdf');
  if(st) st.textContent='تم إنشاء الشهادة.';
  showToastSafe('تم إنشاء الشهادة');
 }).catch(function(err){ if(st) st.textContent='فشل: '+(err&&err.message?err.message:err); console.error(err); });
}

/* ---- Group Pomodoro ---- */
var _grpTimer=null;
var _grpCode=null;
function renderGroup(){
 var el=document.getElementById('p20grp'); if(!el) return;
 el.innerHTML='<p style="font-size:13px;color:#475569;margin:0 0 10px;">Pomodoro جماعي: أنشئ غرفة أو انضم برمز.</p>'+
  '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">'+
   '<button id="p20GrpCreate" style="padding:8px 14px;border:none;border-radius:8px;background:#16a34a;color:#fff;font-weight:700;cursor:pointer;">➕ إنشاء غرفة</button>'+
   '<input id="p20GrpCodeIn" placeholder="رمز الغرفة" style="padding:8px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;">'+
   '<button id="p20GrpJoin" style="padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-weight:700;cursor:pointer;">انضمام</button>'+
  '</div>'+
  '<div id="p20GrpRoom" style="font-size:13px;"></div>';
 document.getElementById('p20GrpCreate').onclick=createGroup;
 document.getElementById('p20GrpJoin').onclick=joinGroup;
}
function createGroup(){
 var dur=25;
 fetch('/api/focus/group/create',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({duration:dur})}).then(function(r){return r.json();}).then(function(d){
  if(d&&d.ok){ _grpCode=d.room.code; showRoom(d.room); showToastSafe('رمز الغرفة: '+d.room.code); }
  else showToastSafe('فشل إنشاء الغرفة');
 }).catch(function(){showToastSafe('فشل إنشاء الغرفة');});
}
function joinGroup(){
 var code=document.getElementById('p20GrpCodeIn').value.trim();
 if(!code){showToastSafe('أدخل رمز الغرفة');return;}
 fetch('/api/focus/group/join',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:code})}).then(function(r){return r.json();}).then(function(d){
  if(d&&d.ok){ _grpCode=d.room.code; showRoom(d.room); }
  else showToastSafe('فشل الانضمام');
 }).catch(function(){showToastSafe('فشل الانضمام');});
}
function showRoom(room){
 var el=document.getElementById('p20GrpRoom'); if(!el) return;
 _grpCode=room.code;
 var link=location.origin+location.pathname+'?grp='+room.code;
 el.innerHTML='<div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px;">'+
  '<div>رمز الغرفة: <b>'+esc(room.code)+'</b></div>'+
  '<div>المشاركون: '+(room.participants?room.participants.length:0)+'</div>'+
  '<div>المدة: '+room.duration+' دقيقة</div>'+
  '<div id="p20GrpTimer" style="font-size:28px;font-weight:800;margin:8px 0;">'+formatTime(room)+'</div>'+
  '<div style="display:flex;gap:8px;flex-wrap:wrap;">'+
   '<button id="p20GrpStart" style="padding:8px 14px;border:none;border-radius:8px;background:#0ea5e9;color:#fff;font-weight:700;cursor:pointer;">▶ بدء</button>'+
   '<button id="p20GrpStop" style="padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-weight:700;cursor:pointer;">⏹ إيقاف</button>'+
   '<button id="p20GrpCopy" style="padding:8px 14px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-weight:700;cursor:pointer;">نسخ الرابط</button>'+
  '</div></div>';
 document.getElementById('p20GrpStart').onclick=function(){startGroup(room.duration);};
 document.getElementById('p20GrpStop').onclick=stopGroup;
 document.getElementById('p20GrpCopy').onclick=function(){ try{navigator.clipboard.writeText(link);}catch(e){} showToastSafe('تم نسخ الرابط'); };
 startPolling();
}
function formatTime(room){
 if(!room || !room.endAt || room.phase!=='running') return (room&&room.duration?room.duration:25)+':00';
 var rem=Math.max(0,Math.round((room.endAt-Date.now())/1000));
 var m=Math.floor(rem/60), s=rem%60;
 return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0');
}
function startGroup(dur){
 if(!_grpCode) return;
 fetch('/api/focus/group/'+_grpCode+'/start',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({duration:dur})}).then(function(r){return r.json();}).then(function(d){if(d&&d.ok) pollOnce();}).catch(function(){});
}
function stopGroup(){
 if(!_grpCode) return;
 fetch('/api/focus/group/'+_grpCode+'/stop',{method:'POST',credentials:'include'}).then(function(r){return r.json();}).then(function(d){if(d&&d.ok) pollOnce();}).catch(function(){});
}
function pollOnce(){
 if(!_grpCode) return;
 fetch('/api/focus/group/'+_grpCode,{credentials:'include'}).then(function(r){return r.json();}).then(function(d){
  if(d&&d.ok&&d.room){
   var el=document.getElementById('p20GrpRoom'); 
   var timer=document.getElementById('p20GrpTimer');
   if(timer) timer.textContent=formatTime(d.room);
   var part=el?el.querySelector('div'):null;
  }
 }).catch(function(){});
}
function startPolling(){
 if(_grpTimer) clearInterval(_grpTimer);
 _grpTimer=setInterval(pollOnce,2000);
}

/* ---- deep link group ---- */
function checkDeepLink(){
 try{
  var p=new URLSearchParams(location.search);
  var g=p.get('grp');
  if(g){ setTimeout(function(){ _grpCode=g.toUpperCase(); fetch('/api/focus/group/join',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:g})}).then(function(r){return r.json();}).then(function(d){if(d&&d.ok){openModal();switchTab('grp');showRoom(d.room);}}).catch(function(){}); },800); }
 }catch(e){}
}

function init(){injectFab();checkDeepLink();}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){setTimeout(init,700);}); else setTimeout(init,700);

})();
