/* ============================================================
   p13b.js — المرحلة 13: التنظيم
   قوالب ملاحظات + روابط داخلية [[note_id]] + تصدير PDF
   ============================================================ */
var p13NoteTplList = [
    { label: 'تعريف', title: 'تعريف: ', content: 'المفهوم: \n\nالتعريف: \n\nمثال: \n\nملاحظة: ' },
    { label: 'معادلة', title: 'معادلة: ', content: 'القانون: \n\nالرموز: \n- \n\nمثال تطبيقي: ' },
    { label: 'خصائص', title: 'خصائص: ', content: 'الخصائص:\n1. \n2. \n\nاستثناءات: ' },
    { label: 'ملخص درس', title: 'ملخص: ', content: 'أهم الأفكار:\n1. \n2. \n\nمصطلحات:\n- \n\nأسئلة سريعة:\n- ' },
    { label: 'خطة مراجعة', title: 'خطة مراجعة: ', content: 'الهدف: \nالمدة: \nالخطوات:\n1. \n2. \n3. ' },
    { label: 'سؤال / تمرين', title: 'سؤال: ', content: 'السؤال: \n\nالحل: ' }
];

function p13bStyle() {
    if (document.getElementById('p13bStyle')) return;
    var st = document.createElement('style');
    st.id = 'p13bStyle';
    st.textContent = [
        '.p13-note-extras{display:flex;flex-direction:column;gap:6px;padding:8px;border:1px dashed #cbd5e1;border-radius:10px;background:#f8fafc}',
        '.dark .p13-note-extras{background:#0f172a;border-color:#475569}',
        '.p13-note-extras select{width:100%;padding:7px 8px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f6b7d;font-size:12px;font-weight:700}',
        '.dark .p13-note-extras select{background:#1e293b;border-color:#475569;color:#e2e8f0}',
        '.p13-note-link{display:inline-flex;align-items:center;gap:3px;padding:0 3px;border:0;background:transparent;color:#0f6b7d;font-weight:800;font-size:inherit;text-decoration:underline;cursor:pointer}',
        '.dark .p13-note-link{color:#5eead4}',
        '.p13-note-link.is-missing{color:#dc2626}',
        '.p13-pdf-doc{width:794px;box-sizing:border-box;padding:28px 32px;background:#fff;color:#16264d;font-family:Segoe UI,Tahoma,sans-serif;font-size:13px;line-height:1.6;direction:rtl;text-align:right}',
        '.p13-pdf-doc h1{font-size:20px;margin:0 0 4px}',
        '.p13-pdf-doc h2{font-size:15px;margin:18px 0 8px;padding-bottom:4px;border-bottom:2px solid #0f6b7d}',
        '.p13-pdf-doc h3{font-size:13px;margin:10px 0 4px;color:#0f6b7d}',
        '.p13-pdf-note{border:1px solid #dbe3ee;border-radius:8px;padding:8px 10px;margin-bottom:8px;break-inside:avoid}',
        '.p13-pdf-note-head{display:flex;justify-content:space-between;gap:8px;margin-bottom:3px;font-weight:700}',
        '.p13-pdf-note-head span{font-size:10px;color:#64748b}',
        '.p13-pdf-note-body{font-size:12px;white-space:pre-wrap}',
        '.p13-pdf-table{width:100%;border-collapse:collapse;margin-bottom:6px;font-size:11px}',
        '.p13-pdf-table th,.p13-pdf-table td{border:1px solid #cbd5e1;padding:4px 6px;text-align:right}',
        '.p13-pdf-table th{background:#eef2f7;font-weight:700}',
        '.p13-pdf-empty{color:#94a3b8;font-size:11px;margin:0 0 6px}'
    ].join('\n');
    document.head.appendChild(st);
}

function p13TplOptions() {
    var opts = '<option value="">— قالب جاهز —</option>';
    p13NoteTplList.forEach(function(t, i) {
        opts += '<option value="' + i + '">' + p13Esc(t.label) + '</option>';
    });
    return opts;
}

function p13NoteLinkOptions() {
    var opts = '<option value="">— إدراج رابط ملاحظة —</option>';
    (appState.notes || []).forEach(function(n) {
        if (typeof editingNoteId !== 'undefined' && editingNoteId && n.id === editingNoteId) return;
        opts += '<option value="' + p13Esc(n.id) + '">' + p13Esc(n.title || n.id) + '</option>';
    });
    return opts;
}

function p13InjectNoteModalExtras() {
    p13bStyle();
    var modal = document.getElementById('noteModal');
    if (!modal) return;
    var body = modal.querySelector('.space-y-3');
    if (!body) return;
    var wrap = document.getElementById('p13NoteExtras');
    if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = 'p13NoteExtras';
        wrap.className = 'p13-note-extras';
        wrap.innerHTML = '<select id="p13NoteTpl" onchange="p13ApplyNoteTemplate(this.value)">' + p13TplOptions() + '</select>' +
            '<select id="p13InsertNoteLink" onchange="p13InsertNoteLink(this.value)">' + p13NoteLinkOptions() + '</select>';
        body.insertBefore(wrap, body.firstChild);
    } else {
        var tpl = document.getElementById('p13NoteTpl');
        var lnk = document.getElementById('p13InsertNoteLink');
        if (tpl) { tpl.innerHTML = p13TplOptions(); tpl.value = ''; }
        if (lnk) { lnk.innerHTML = p13NoteLinkOptions(); lnk.value = ''; }
    }
}

function p13ApplyNoteTemplate(idx) {
    var sel = document.getElementById('p13NoteTpl');
    if (idx === '' || idx == null) return;
    var t = p13NoteTplList[parseInt(idx, 10)];
    if (!t) { if (sel) sel.value = ''; return; }
    var titleEl = document.getElementById('noteTitle');
    var contentEl = document.getElementById('noteContent');
    if (titleEl && !titleEl.value.trim()) titleEl.value = t.title;
    if (contentEl) {
        if (contentEl.value.trim() && !confirm('سيتم استبدال نص الملاحظة الحالية بالقالب. متابعة؟')) {
            if (sel) sel.value = '';
            return;
        }
        contentEl.value = t.content;
        contentEl.focus();
    }
    if (sel) sel.value = '';
}

function p13InsertNoteLink(noteId) {
    var sel = document.getElementById('p13InsertNoteLink');
    if (!noteId) return;
    var contentEl = document.getElementById('noteContent');
    if (contentEl) {
        var v = contentEl.value || '';
        var token = '[[' + noteId + ']]';
        contentEl.value = v + ((v && !/\s$/.test(v)) ? ' ' : '') + token;
        contentEl.focus();
    }
    if (sel) sel.value = '';
}

function p13FindNoteByRef(ref) {
    ref = String(ref == null ? '' : ref).trim();
    var notes = appState.notes || [];
    for (var i = 0; i < notes.length; i++) if (notes[i].id === ref) return notes[i];
    for (var j = 0; j < notes.length; j++) if (String(notes[j].title || '').trim() === ref) return notes[j];
    return null;
}

function p13NoteContentHtml(content) {
    var raw = String(content == null ? '' : content);
    var re = /\[\[([^\[\]]+)\]\]/g;
    var out = '', last = 0, m;
    while ((m = re.exec(raw))) {
        out += p13Esc(raw.slice(last, m.index));
        var ref = m[1].trim();
        var n = p13FindNoteByRef(ref);
        if (n) {
            out += '<button type="button" class="p13-note-link" onclick="p13OpenLinkedNote(\'' + n.id + '\')" title="فتح الملاحظة"><i class="fa-solid fa-link"></i>' + p13Esc(n.title || n.id) + '</button>';
        } else {
            out += '<span class="p13-note-link is-missing" title="ملاحظة غير موجودة"><i class="fa-solid fa-link-slash"></i>' + p13Esc(ref) + '</span>';
        }
        last = m.index + m[0].length;
    }
    out += p13Esc(raw.slice(last));
    return out;
}

function p13OpenLinkedNote(ref) {
    var n = p13FindNoteByRef(ref);
    if (!n) {
        if (typeof showToast === 'function') showToast('الملاحظة المرتبطة غير موجودة');
        return;
    }
    if (typeof openNoteModal === 'function') openNoteModal(n.id);
}

function p13DecorateNotes() {
    var notesTab = document.getElementById('tab-notes');
    if (notesTab && !document.getElementById('p13NotesExportBtn')) {
        var headBtn = notesTab.querySelector('button[onclick="openNoteModal()"]');
        if (headBtn) {
            var b = document.createElement('button');
            b.type = 'button';
            b.id = 'p13NotesExportBtn';
            b.className = 'flex items-center gap-2 px-3 py-2.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-sm font-bold';
            b.innerHTML = '<i class="fa-solid fa-file-pdf"></i><span>PDF</span>';
            b.onclick = p13ExportNotesPDF;
            headBtn.parentNode.insertBefore(b, headBtn);
        }
    }
    var list = document.getElementById('notesList');
    if (!list) return;
    list.querySelectorAll('[data-p13-note]').forEach(function(card) {
        var id = card.getAttribute('data-p13-note');
        var n = (appState.notes || []).filter(function(x) { return x.id === id; })[0];
        if (!n) return;
        var p = card.querySelector('p.whitespace-pre-wrap');
        if (p) p.innerHTML = p13NoteContentHtml(n.content);
    });
}

var _p13OrigOpenNoteModal = openNoteModal;
openNoteModal = function(id) {
    var r = _p13OrigOpenNoteModal.apply(this, arguments);
    try { p13InjectNoteModalExtras(); } catch (e) { console.warn('p13 note extras error', e); }
    return r;
};
var _p13OrigRenderNotes = renderNotes;
renderNotes = function() {
    var r = _p13OrigRenderNotes.apply(this, arguments);
    try { p13DecorateNotes(); } catch (e) { console.warn('p13DecorateNotes error', e); }
    return r;
};

function p13FmtDate(d) {
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1);
    var dd = String(d.getDate());
    if (m.length < 2) m = '0' + m;
    if (dd.length < 2) dd = '0' + dd;
    return y + '-' + m + '-' + dd;
}

function p13CurrentNotesForExport() {
    var qEl = document.getElementById('notesSearch');
    var fEl = document.getElementById('notesFilter');
    var q = ((qEl && qEl.value) || '').trim().toLowerCase();
    var filter = fEl ? fEl.value : '';
    var items = (appState.notes || []).filter(function(n) {
        if (filter && n.subjectId !== filter) return false;
        if (q && (((n.title || '') + ' ' + (n.content || '')).toLowerCase().indexOf(q) === -1)) return false;
        return true;
    });
    items.sort(function(a, b) {
        if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    return items;
}

function p13BuildExportDocHtml(notes) {
    var today = p13FmtDate(new Date());
    var h = '<div class="p13-pdf-doc">';
    h += '<h1>الملاحظات والجداول</h1>';
    h += '<div style="font-size:11px;color:#64748b;margin-bottom:6px">Study Portal — ' + today + '</div>';
    h += '<h2>الملاحظات (' + notes.length + ')</h2>';
    if (!notes.length) h += '<p class="p13-pdf-empty">لا توجد ملاحظات مطابقة.</p>';
    notes.forEach(function(n) {
        var bodyTxt = p13Esc(n.content || '').replace(/\n/g, '<br>');
        var subjName = (typeof subjectNameById === 'function') ? subjectNameById(n.subjectId) : '';
        var dateStr = n.updatedAt ? p13FmtDate(new Date(n.updatedAt)) : '';
        h += '<div class="p13-pdf-note"><div class="p13-pdf-note-head"><span style="font-size:12px">' + p13Esc(n.title || 'بدون عنوان') + '</span><span>' + p13Esc(subjName) + (dateStr ? ' • ' + dateStr : '') + '</span></div>';
        if (bodyTxt) h += '<div class="p13-pdf-note-body">' + bodyTxt + '</div>';
        h += '</div>';
    });
    h += '<h2>الجدول الأسبوعي</h2>';
    var tt = (appState && appState.timetable) || {};
    var days = (typeof DAY_KEYS !== 'undefined' && DAY_KEYS.length) ? DAY_KEYS : ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    var labels = (typeof DAY_LABELS !== 'undefined' && DAY_LABELS && DAY_LABELS.ar) ? DAY_LABELS.ar : {};
    days.forEach(function(day) {
        var rows = (tt[day] || []).slice().sort(function(a, b) { return String(a.start || '').localeCompare(String(b.start || '')); });
        h += '<h3>' + p13Esc(labels[day] || day) + '</h3>';
        if (!rows.length) {
            h += '<p class="p13-pdf-empty">لا حصص</p>';
            return;
        }
        h += '<table class="p13-pdf-table"><thead><tr><th>الوقت</th><th>المادة</th><th>الأسبوع</th><th>القاعة</th></tr></thead><tbody>';
        rows.forEach(function(it) {
            var subj = (it.subjectId && typeof findSubjectById === 'function') ? findSubjectById(it.subjectId) : null;
            var nm = subj ? (typeof displayName === 'function' ? displayName(subj) : (subj.name || '')) : (it.label || it.title || '—');
            h += '<tr><td>' + p13Esc((it.start || '') + ' - ' + (it.end || '')) + '</td><td>' + p13Esc(nm) + '</td><td>' + p13Esc(it.week || 'AB') + '</td><td>' + p13Esc(it.room || '') + '</td></tr>';
        });
        h += '</tbody></table>';
    });
    h += '</div>';
    return h;
}

function p13LoadScriptOnce(src, key) {
    if (window[key]) return Promise.resolve();
    return new Promise(function(resolve, reject) {
        var existing = document.querySelector('script[data-p13-lib="' + key + '"]');
        if (existing) {
            existing.addEventListener('load', function() { resolve(); });
            existing.addEventListener('error', function() { reject(new Error('load_failed')); });
            return;
        }
        var s = document.createElement('script');
        s.src = src;
        s.async = true;
        s.setAttribute('data-p13-lib', key);
        s.onload = function() { resolve(); };
        s.onerror = function() { reject(new Error('load_failed')); };
        document.head.appendChild(s);
    });
}

function p13EnsurePdfLibs() {
    var libs = [];
    libs.push(window.html2canvas ? Promise.resolve() : p13LoadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js', 'html2canvas'));
    libs.push((window.jspdf && window.jspdf.jsPDF) ? Promise.resolve() : p13LoadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'jspdf'));
    return Promise.all(libs);
}

function p13ExportNotesPDF() {
    var notes = p13CurrentNotesForExport();
    if (typeof showToast === 'function') showToast('⏳ جاري إنشاء PDF...');
    var holder = document.createElement('div');
    holder.id = 'p13PdfHolder';
    holder.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;background:#fff;z-index:-1;';
    holder.innerHTML = p13BuildExportDocHtml(notes);
    document.body.appendChild(holder);
    var doc = holder.firstElementChild;
    var cleanup = function() {
        var h = document.getElementById('p13PdfHolder');
        if (h && h.parentNode) h.parentNode.removeChild(h);
    };
    p13EnsurePdfLibs().then(function() {
        return window.html2canvas(doc, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
    }).then(function(canvas) {
        var jsPDF = window.jspdf.jsPDF;
        var pdf = new jsPDF('p', 'mm', 'a4');
        var pageW = 190, pageH = 277;
        var pxPerMm = canvas.width / pageW;
        var slicePx = Math.floor(pageH * pxPerMm);
        var pageCount = Math.max(1, Math.ceil(canvas.height / slicePx));
        var temp = document.createElement('canvas');
        var ctx = temp.getContext('2d');
        for (var p = 0; p < pageCount; p++) {
            var srcY = p * slicePx;
            var hPx = Math.min(slicePx, canvas.height - srcY);
            temp.width = canvas.width;
            temp.height = hPx;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, temp.width, temp.height);
            ctx.drawImage(canvas, 0, srcY, canvas.width, hPx, 0, 0, canvas.width, hPx);
            if (p > 0) pdf.addPage();
            pdf.addImage(temp.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 10, pageW, hPx / pxPerMm);
        }
        pdf.save('study-notes-' + p13FmtDate(new Date()) + '.pdf');
        if (typeof showToast === 'function') showToast('✓ تم تصدير PDF');
    }).catch(function(err) {
        console.error('p13 export pdf error', err);
        if (typeof showToast === 'function') showToast('❌ تعذّر إنشاء PDF. تحقق من اتصالك بالإنترنت.');
    }).then(cleanup);
}

if (typeof switchTab === 'function') {
    var _p13OrigSwitchTab = switchTab;
    switchTab = function() {
        var r = _p13OrigSwitchTab.apply(this, arguments);
        try { p13DecorateNotes(); } catch (e) { console.warn('p13 switchTab decorate error', e); }
        return r;
    };
}

p13bStyle();
