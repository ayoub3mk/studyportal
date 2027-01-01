(function(){
'use strict';
var SRC_KEY='p17Sources';
var MM_KEY='p17MindMap';
function loadSources(){try{return JSON.parse(localStorage.getItem(SRC_KEY)||'[]');}catch(e){return[];}}
function saveSources(v){try{localStorage.setItem(SRC_KEY,JSON.stringify(v));}catch(e){}}
function loadMM(){try{return localStorage.getItem(MM_KEY)||'';}catch(e){return'';}}
function saveMM(v){try{localStorage.setItem(MM_KEY,v);}catch(e){}}
function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function ytId(v){v=String(v||'').trim();var m=v.match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{11})/);return m?m[1]:(/^[A-Za-z0-9_-]{11}$/.test(v)?v:'');}
function injectFab(){ /* أُزيل الزر العائم: المحتوى الذكي صار مع المرفقات */ }
function openModal(){
 if(document.getElementById('p17Overlay')){document.getElementById('p17Overlay').style.display='flex';return;}
 var ov=document.createElement('div');
 ov.id='p17Overlay';
 ov.style.cssText='position:fixed;inset:0;z-index:9995;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:16px;';
 ov.innerHTML='<div style="background:#fff;border-radius:16px;max-width:720px;width:100%;max-height:90vh;overflow:auto;padding:16px;">'+
  '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">'+
   '<h3 style="margin:0;font-size:18px;font-weight:800;">المحتوى الذكي</h3>'+
   '<button type="button" id="p17Close" style="border:none;background:#e2e8f0;border-radius:8px;padding:6px 10px;cursor:pointer;">✕</button>'+
  '</div>'+
  '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">'+
   '<button class="p17tab" data-tab="src">مصادر</button>'+
   '<button class="p17tab" data-tab="yt">YouTube</button>'+
   '<button class="p17tab" data-tab="dict">قاموس</button>'+
   '<button class="p17tab" data-tab="mm">Mind Map</button>'+
   '<button class="p17tab" data-tab="qr">QR</button>'+
  '</div>'+
  '<div id="p17src" class="p17panel"></div>'+
  '<div id="p17yt" class="p17panel" style="display:none"></div>'+
  '<div id="p17dict" class="p17panel" style="display:none"></div>'+
  '<div id="p17mm" class="p17panel" style="display:none"></div>'+
  '<div id="p17qr" class="p17panel" style="display:none"></div>'+
 '</div>';
 document.body.appendChild(ov);
 document.getElementById('p17Close').onclick=function(){ov.style.display='none';};
 ov.addEventListener('click',function(e){if(e.target===ov)ov.style.display='none';});
 document.querySelectorAll('.p17tab').forEach(function(b){b.style.cssText='padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;cursor:pointer;font-size:13px;';b.onclick=function(){switchTab(b.getAttribute('data-tab'));};});
 renderSources(); renderYt(); renderDict(); renderMM(); renderQr();
 switchTab('src');
}
function switchTab(t){
 ['src','yt','dict','mm','qr'].forEach(function(x){var el=document.getElementById('p17'+x);if(el)el.style.display=(x===t?'block':'none');});
}
function renderSources(){
 var el=document.getElementById('p17src'); if(!el)return;
 var items=loadSources();
 var html='<form id="p17srcForm" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">'+
   '<input id="p17srcTitle" placeholder="عنوان المصدر" style="flex:1;min-width:140px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;">'+
   '<input id="p17srcUrl" placeholder="https://..." style="flex:2;min-width:200px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;">'+
   '<select id="p17srcType" style="padding:8px;border:1px solid #cbd5e1;border-radius:8px;"><option value="link">رابط</option><option value="pdf">PDF</option><option value="video">فيديو</option></select>'+
   '<button type="submit" style="padding:8px 12px;border:none;border-radius:8px;background:#7c3aed;color:#fff;font-weight:700;">إضافة</button>'+
  '</form>';
 html+='<div id="p17srcList">';
 if(!items.length) html+='<p style="color:#64748b;font-size:13px;">لا توجد مصادر بعد.</p>';
 items.forEach(function(it,i){
   html+='<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:6px;">'+
     '<div><b>'+esc(it.title||it.url)+'</b><div style="font-size:12px;color:#64748b;">'+esc(it.type)+' — '+esc(it.url)+'</div></div>'+
     '<div style="display:flex;gap:6px;">'+
      '<a href="'+esc(it.url)+'" target="_blank" rel="noopener" style="padding:6px 10px;border-radius:6px;background:#2563eb;color:#fff;text-decoration:none;font-size:12px;">فتح</a>'+
      '<button data-del="'+i+'" style="padding:6px 10px;border:none;border-radius:6px;background:#dc2626;color:#fff;cursor:pointer;font-size:12px;">حذف</button>'+
     '</div>'+
   '</div>';
 });
 html+='</div>';
 el.innerHTML=html;
 document.getElementById('p17srcForm').onsubmit=function(e){
   e.preventDefault();
   var t=document.getElementById('p17srcTitle').value.trim();
   var u=document.getElementById('p17srcUrl').value.trim();
   var ty=document.getElementById('p17srcType').value;
   if(!u){alert('أدخل رابطًا');return;}
   if(!t)t=u;
   var arr=loadSources(); arr.unshift({title:t,url:u,type:ty}); saveSources(arr); renderSources();
 };
 el.querySelectorAll('button[data-del]').forEach(function(b){b.onclick=function(){var i=parseInt(b.getAttribute('data-del'),10);var arr=loadSources();arr.splice(i,1);saveSources(arr);renderSources();};});
}
function renderYt(){
 var el=document.getElementById('p17yt'); if(!el)return;
 el.innerHTML='<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">'+
   '<input id="p17ytInput" placeholder="رابط YouTube أو ID" style="flex:1;min-width:220px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;">'+
   '<button id="p17ytBtn" style="padding:8px 12px;border:none;border-radius:8px;background:#dc2626;color:#fff;font-weight:700;">عرض</button>'+
  '</div><div id="p17ytBox"></div>';
 document.getElementById('p17ytBtn').onclick=function(){
   var id=ytId(document.getElementById('p17ytInput').value);
   var box=document.getElementById('p17ytBox');
   if(!id){box.innerHTML='<p style="color:#dc2626;">رابط غير صالح</p>';return;}
   box.innerHTML='<iframe width="100%" height="360" src="https://www.youtube.com/embed/'+esc(id)+'" title="YouTube" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen style="border-radius:12px;"></iframe>';
 };
}
function renderDict(){
 var el=document.getElementById('p17dict'); if(!el)return;
 el.innerHTML='<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">'+
   '<input id="p17dictInput" placeholder="كلمة (إنجليزية)" style="flex:1;min-width:220px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;">'+
   '<button id="p17dictBtn" style="padding:8px 12px;border:none;border-radius:8px;background:#0f766e;color:#fff;font-weight:700;">بحث</button>'+
  '</div><div id="p17dictBox"></div>';
 document.getElementById('p17dictBtn').onclick=function(){
   var w=document.getElementById('p17dictInput').value.trim();
   var box=document.getElementById('p17dictBox');
   if(!w){box.innerHTML='<p style="color:#dc2626;">أدخل كلمة</p>';return;}
   box.innerHTML='<p style="color:#64748b;">جارٍ البحث...</p>';
   fetch('https://api.dictionaryapi.dev/api/v2/entries/en/'+encodeURIComponent(w))
    .then(function(r){if(!r.ok)throw new Error('notfound');return r.json();})
    .then(function(data){
      var html='';
      (data||[]).forEach(function(e){
        (e.meanings||[]).forEach(function(m){
          html+='<div style="margin-bottom:8px;"><b>'+esc(m.partOfSpeech||'')+'</b><ul>';
          (m.definitions||[]).forEach(function(d){html+='<li>'+esc(d.definition||'')+(d.example?' <em>('+esc(d.example)+')</em>':'')+'</li>';});
          html+='</ul></div>';
        });
      });
      if(!html) html='<p>لا تعريفات.</p>';
      html+='<p style="font-size:12px;color:#64748b;">ترجمة: <a href="https://translate.google.com/?sl=auto&tl=ar&text='+encodeURIComponent(w)+'" target="_blank" rel="noopener">ترجمة</a></p>';
      box.innerHTML=html;
    }).catch(function(){
      box.innerHTML='<p style="color:#dc2626;">لا توجد نتائج. <a href="https://translate.google.com/?sl=auto&tl=ar&text='+encodeURIComponent(w)+'" target="_blank" rel="noopener">ترجمة</a></p>';
    });
 };
}
function renderMM(){
 var el=document.getElementById('p17mm'); if(!el)return;
 var saved=loadMM();
 el.innerHTML='<p style="font-size:13px;color:#64748b;margin-bottom:8px;">اكتب كل فكرة في سطر. استخدم مسافتين (أو أكثر) للإشارة إلى فرع فرعي.</p>'+
  '<textarea id="p17mmInput" style="width:100%;min-height:120px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;font-family:inherit;">'+esc(saved)+'</textarea>'+
  '<div style="margin:8px 0;"><button id="p17mmBtn" style="padding:8px 12px;border:none;border-radius:8px;background:#9333ea;color:#fff;font-weight:700;">رسم</button></div>'+
  '<div id="p17mmBox" style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;min-height:80px;"></div>';
 document.getElementById('p17mmBtn').onclick=function(){
   var txt=document.getElementById('p17mmInput').value;
   saveMM(txt);
   var lines=txt.split(/\n/).filter(function(l){return l.trim()!=='';});
   var box=document.getElementById('p17mmBox');
   if(!lines.length){box.innerHTML='<p style="color:#64748b;">لا توجد بيانات.</p>';return;}
   var html='<div style="font-weight:800;margin-bottom:8px;">'+esc(lines[0].trim())+'</div>';
   var stack=[];
   for(var i=1;i<lines.length;i++){
     var indent=lines[i].match(/^ */)[0].length;
     var text=lines[i].trim();
     var level=Math.floor(indent/2);
     while(stack.length && stack[stack.length-1]>=level){stack.pop();}
     var margin=(level+1)*18;
     html+='<div style="margin-inline-start:'+margin+'px;padding:4px 8px;border-inline-start:2px solid #c4b5fd;margin-bottom:2px;">'+esc(text)+'</div>';
     stack.push(level);
   }
   box.innerHTML=html;
 };
 if(saved) document.getElementById('p17mmBtn').click();
}
function renderQr(){
 var el=document.getElementById('p17qr'); if(!el)return;
 el.innerHTML='<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">'+
   '<input id="p17qrInput" placeholder="نص أو رابط" style="flex:1;min-width:220px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;">'+
   '<button id="p17qrBtn" style="padding:8px 12px;border:none;border-radius:8px;background:#1f2937;color:#fff;font-weight:700;">توليد</button>'+
  '</div><div id="p17qrBox" style="text-align:center;"></div>';
 document.getElementById('p17qrBtn').onclick=function(){
   var t=document.getElementById('p17qrInput').value.trim();
   var box=document.getElementById('p17qrBox');
   if(!t){box.innerHTML='<p style="color:#dc2626;">أدخل نصًا</p>';return;}
   var url='https://api.qrserver.com/v1/create-qr-code/?size=220x220&data='+encodeURIComponent(t);
   box.innerHTML='<img src="'+url+'" alt="QR" style="border-radius:8px;border:1px solid #e2e8f0;" /><div style="margin-top:8px;"><a href="'+url+'" target="_blank" rel="noopener" download>تحميل</a></div>';
 };
}
window.p17Open=openModal;
function addAttachmentSource(file){
 if(!file||!file.url)return;
 var url=String(file.url);
 var arr=loadSources();
 for(var i=0;i<arr.length;i++){ if(arr[i].url===url)return; }
 var title=file.name||'مرفق';
 var type=/\.pdf(\?|$)/i.test(url.split('?')[0])?'pdf':(file.resourceType==='image'?'link':'video');
 if(type==='video'&&!/youtu|video/i.test(url+title))type='link';
 arr.unshift({title:title,url:url,type:type});
 saveSources(arr);
}
window.p17OpenAttachment=function(file){
 openModal();
 addAttachmentSource(file);
 renderSources();
 switchTab('src');
 if(typeof showToastSafe==='function')showToastSafe('أُضيف المرفق إلى المصادر');
};
function init(){injectFab();}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){setTimeout(init,0);}); else setTimeout(init,0);
})();
