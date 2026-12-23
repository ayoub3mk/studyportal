/* Minimal app stubs for the phase-13 browser harness (test only). */
var p13stubSaves = 0;
var p13stubToasts = [];
var editingNoteId = null;
var pendingNoteFile = null;

function showToast(msg) { p13stubToasts.push(String(msg)); }
function saveState() { p13stubSaves++; return Promise.resolve(true); }
function subjectNameById(id) { var s = findSubjectById(id); return s ? displayName(s) : 'عام'; }
function p12OrderedSubjects() { return appState.subjects || []; }

function renderItemRow(subjId, secKey, item, idx, search, filter) {
    var sk = secKey || '';
    var h = '<div class="subject-item-row rounded-lg hover:bg-slate-50 group/item mb-1 border border-transparent hover:border-slate-200 transition-colors" data-subject-id="' + subjId + '" data-section-key="' + sk + '" data-item-index="' + idx + '">';
    h += '<div class="flex items-center gap-1.5 py-1 px-2">';
    h += '<button class="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs flex-shrink-0 ' + (item.checked ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-400 border border-slate-300') + '">' + (item.checked ? '<i class="fa-solid fa-check"></i>' : '') + '</button>';
    h += '<input type="text" value="' + escapeHtml(item.code || '') + '" class="w-16 sm:w-24 text-center text-xs font-extrabold text-slate-800 bg-slate-100 border border-slate-200 rounded-lg py-1 px-1 font-mono">';
    h += '<input type="text" value="' + escapeHtml(item.note || '') + '" placeholder="ملاحظة" class="flex-1 min-w-0 text-[11px] text-slate-600 bg-transparent border-b border-slate-200 py-1 px-1">';
    h += '<button class="text-slate-300 text-xs px-1"><i class="fa-solid fa-trash-can"></i></button>';
    h += '</div>';
    h += '<div class="flex flex-wrap items-center gap-1.5 pb-1.5 px-2">';
    h += '<button class="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold bg-slate-100 border border-slate-200"><i class="fa-solid fa-circle-dot"></i><span>حل</span></button>';
    h += '<button class="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold bg-amber-50 border border-amber-200"><i class="fa-solid fa-pen-ruler"></i><span>التمارين</span></button>';
    h += '</div>';
    h += '</div>';
    return h;
}

function renderSubjects() {
    var c = document.getElementById('subjectsContainer');
    if (!c) return;
    c.innerHTML = '';
    p12OrderedSubjects().forEach(function(subj) {
        var itemsHtml = '';
        if (subj.sections) {
            subj.sections.forEach(function(sec) {
                itemsHtml += '<div class="wael-sec-head flex items-center justify-between gap-2 px-2 py-1.5 my-1"><div class="flex items-center gap-2"><span class="inline-flex items-center justify-center w-5 h-5 text-[10px] font-black bg-slate-200 rounded">' + sec.key + '</span><span class="text-[11px] font-bold">' + (sec.key === '1' ? 'الفروض' : 'التمارين') + '</span></div></div>';
                (sec.items || []).forEach(function(item, idx) {
                    itemsHtml += renderItemRow(subj.id, sec.key, item, idx, '', 'all');
                });
            });
        } else if (subj.items) {
            itemsHtml += '<div class="wael-sec-head flex items-center justify-between gap-2 px-2 py-1.5 my-1"><span class="text-[11px] font-bold">الأوراق</span></div>';
            subj.items.forEach(function(item, idx) {
                itemsHtml += renderItemRow(subj.id, null, item, idx, '', 'all');
            });
        }
        var card = document.createElement('div');
        card.setAttribute('data-p13-subject', subj.id);
        card.className = 'wael-subject-card bg-white dark:bg-slate-800 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700 overflow-hidden';
        var ch = '<div class="wael-subject-head p-3 bg-slate-800 text-white"><div class="flex items-center justify-between gap-2"><h3 class="font-bold text-sm text-white truncate">' + escapeHtml(displayName(subj)) + '</h3><span class="text-[10px] font-bold bg-white/20 rounded px-2 py-0.5">0/0</span></div></div>';
        ch += '<div class="p-2 space-y-1 custom-scrollbar max-h-[400px] overflow-y-auto">' + itemsHtml + '</div>';
        card.innerHTML = ch;
        c.appendChild(card);
    });
}

function renderNotes() {
    var list = document.getElementById('notesList');
    if (!list) return;
    var items = (appState.notes || []).slice();
    var html = '';
    items.forEach(function(n) {
        html += '<div class="rounded-2xl border p-3 shadow-sm bg-amber-50 border-amber-200" data-p13-note="' + escapeHtml(n.id) + '">';
        html += '<div class="flex items-start justify-between gap-2 mb-1"><p class="text-sm font-black text-slate-900">' + escapeHtml(n.title || 'بدون عنوان') + '</p>';
        html += '<div class="flex items-center gap-1 flex-shrink-0"><button onclick="openNoteModal(\'' + n.id + '\')" class="w-7 h-7 rounded-lg text-slate-500"><i class="fa-solid fa-pen text-xs"></i></button></div></div>';
        html += '<p class="text-[10px] font-bold text-slate-500 mb-1.5">' + escapeHtml(subjectNameById(n.subjectId)) + '</p>';
        html += '<p class="text-xs text-slate-700 whitespace-pre-wrap break-words">' + escapeHtml(n.content) + '</p>';
        html += '</div>';
    });
    list.innerHTML = html;
}

function openNoteModal(id) {
    editingNoteId = id || null;
    var n = id ? (appState.notes || []).find(function(x) { return x.id === id; }) : null;
    document.getElementById('noteModalTitle').textContent = n ? 'تعديل الملاحظة' : 'ملاحظة جديدة';
    document.getElementById('noteSubject').value = n ? (n.subjectId || '') : '';
    document.getElementById('noteTitle').value = n ? n.title : '';
    document.getElementById('noteContent').value = n ? n.content : '';
    document.getElementById('noteColor').value = n ? (n.color || 'amber') : 'amber';
    document.getElementById('notePin').checked = n ? !!n.pinned : false;
    pendingNoteFile = null;
    document.getElementById('noteModal').classList.remove('hidden');
}

function closeNoteModal() {
    document.getElementById('noteModal').classList.add('hidden');
    pendingNoteFile = null;
}

function saveNote() {
    var title = document.getElementById('noteTitle').value.trim();
    var content = document.getElementById('noteContent').value.trim();
    if (!title && !content) { alert('اكتب عنوانا أو نصا'); return; }
    var data = {
        subjectId: document.getElementById('noteSubject').value,
        title: title,
        content: content,
        color: document.getElementById('noteColor').value,
        pinned: document.getElementById('notePin').checked,
        file: pendingNoteFile || null,
        updatedAt: Date.now()
    };
    if (!appState.notes) appState.notes = [];
    if (editingNoteId) {
        var n = appState.notes.find(function(x) { return x.id === editingNoteId; });
        if (n) Object.keys(data).forEach(function(k) { n[k] = data[k]; });
    } else {
        data.id = 'note_' + Date.now();
        appState.notes.push(data);
    }
    closeNoteModal();
    renderNotes();
    saveState();
}

function switchTab(tab) {
    if (tab === 'notes') renderNotes();
}

function afterLoad() {
    appState.subjects = getDefaultSubjects();
    appState.timetable = getDefaultTimetable();
    appState.notes = [
        { id: 'note_1001', subjectId: 'subj_math', title: 'درس الاشتقاق', content: 'المشتقة: [[note_1002]]\nملاحظة ثانية', color: 'amber', pinned: true, updatedAt: 1700000000000 },
        { id: 'note_1002', subjectId: 'subj_phy', title: 'قوانين نيوتن', content: 'القوة = الكتلة × التسارع', color: 'sky', pinned: false, updatedAt: 1700000100000 }
    ];
    renderSubjects();
    renderNotes();
}
