/* ============================================================
   p13.js — المرحلة 13: التنظيم (مجلدات داخل كل مادة)
   subj.folders = [{ id, name, parent }] + item.folderId
   ============================================================ */
var p13FolderFilter = {};

function p13Esc(v) {
    if (typeof escapeHtml === 'function') return escapeHtml(v == null ? '' : String(v));
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function p13StyleOnce() {
    if (document.getElementById('p13Style')) return;
    var st = document.createElement('style');
    st.id = 'p13Style';
    st.textContent = [
        '.p13-folders{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:4px 2px 8px}',
        '.p13-folder-wrap{display:inline-flex;align-items:center;gap:2px}',
        '.p13-folder-chip{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;border:1px solid #cbd5e1;background:#f8fafc;color:#334155;font-size:11px;font-weight:700;cursor:pointer}',
        '.p13-folder-chip.is-active{background:#16264d;border-color:#16264d;color:#fff}',
        '.p13-folder-edit,.p13-folder-add{display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:999px;border:1px dashed #94a3b8;background:transparent;color:#475569;font-size:10px;font-weight:700;cursor:pointer}',
        '.p13-row-folder{display:inline-flex;align-items:center;gap:3px;padding:2px 6px;margin-inline-start:4px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;color:#475569;font-size:9.5px;font-weight:700;cursor:pointer;flex-shrink:0}',
        '.dark .p13-folder-chip{background:#1e293b;border-color:#475569;color:#cbd5e1}',
        '.dark .p13-folder-chip.is-active{background:#3b82f6;border-color:#3b82f6;color:#fff}',
        '.dark .p13-folder-edit,.dark .p13-folder-add,.dark .p13-row-folder{background:#1e293b;border-color:#475569;color:#cbd5e1}',
        '.p13-modal-wrap{position:fixed;inset:0;z-index:150;background:rgba(15,23,42,.7);display:flex;align-items:center;justify-content:center;padding:16px}',
        '.p13-modal-wrap.hidden{display:none}',
        '.p13-modal-card{background:#fff;color:#16264d;border-radius:16px;width:100%;max-width:420px;max-height:85vh;overflow:auto;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.35)}',
        '.dark .p13-modal-card{background:#1e293b;color:#e2e8f0}',
        '.p13-modal-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;font-weight:800}',
        '.p13-modal-x{width:30px;height:30px;border-radius:8px;border:0;background:transparent;color:#64748b;cursor:pointer}',
        '.p13-field{width:100%;box-sizing:border-box;padding:9px 10px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#16264d;font-size:13px}',
        '.dark .p13-field{background:#0f172a;border-color:#475569;color:#e2e8f0}',
        '.p13-btn{padding:7px 12px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#334155;font-size:12px;font-weight:700;cursor:pointer}',
        '.dark .p13-btn{background:#0f172a;border-color:#475569;color:#e2e8f0}',
        '.p13-btn.primary{background:#16264d;border-color:#16264d;color:#fff}',
        '.p13-btn.danger{background:#dc2626;border-color:#dc2626;color:#fff}',
        '.p13-folder-pick{display:flex;align-items:center;gap:8px;width:100%;text-align:start;padding:9px 11px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#16264d;font-size:13px;font-weight:700;cursor:pointer}',
        '.p13-folder-pick.is-active{border-color:#0f6b7d;background:#eef6f8}',
        '.dark .p13-folder-pick{background:#0f172a;border-color:#475569;color:#e2e8f0}',
        '.dark .p13-folder-pick.is-active{border-color:#38bdf8;background:#0b2a3a}'
    ].join('\n');
    document.head.appendChild(st);
}

function p13EnsureModal() {
    var m = document.getElementById('p13Modal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'p13Modal';
    m.className = 'p13-modal-wrap hidden';
    m.innerHTML = '<div class="p13-modal-card"><div class="p13-modal-head"><h3 id="p13ModalTitle">—</h3><button type="button" class="p13-modal-x" onclick="p13CloseModal()"><i class="fa-solid fa-xmark"></i></button></div><div id="p13ModalBody"></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', function(e) { if (e.target === m) p13CloseModal(); });
    return m;
}

function p13ShowModal(title, html) {
    p13StyleOnce();
    var m = p13EnsureModal();
    document.getElementById('p13ModalTitle').textContent = title;
    document.getElementById('p13ModalBody').innerHTML = html;
    m.classList.remove('hidden');
}

function p13CloseModal() {
    var m = document.getElementById('p13Modal');
    if (m) m.classList.add('hidden');
}

function p13GetSubject(sid) {
    return (typeof findSubjectById === 'function') ? findSubjectById(sid) : null;
}

function p13EnsureFolders(subj) {
    if (!subj) return [];
    if (!Array.isArray(subj.folders)) subj.folders = [];
    return subj.folders;
}

function p13GetFolder(subj, fid) {
    if (!subj || !fid || !Array.isArray(subj.folders)) return null;
    for (var i = 0; i < subj.folders.length; i++) if (subj.folders[i].id === fid) return subj.folders[i];
    return null;
}

function p13Descendants(subj, fid) {
    var ids = [fid];
    if (!subj || !Array.isArray(subj.folders)) return ids;
    var changed = true;
    while (changed) {
        changed = false;
        subj.folders.forEach(function(f) {
            if (f.parent && ids.indexOf(f.parent) !== -1 && ids.indexOf(f.id) === -1) {
                ids.push(f.id);
                changed = true;
            }
        });
    }
    return ids;
}

function p13FolderPath(subj, f) {
    if (!f) return '';
    var parts = [f.name || 'مجلد'];
    var cur = f, depth = 0;
    while (cur && cur.parent && depth < 6) {
        var parent = p13GetFolder(subj, cur.parent);
        if (!parent) break;
        parts.unshift(parent.name || 'مجلد');
        cur = parent;
        depth++;
    }
    return parts.join(' / ');
}

function p13ItemAllowed(subjId, item) {
    var fid = p13FolderFilter[subjId] || '';
    if (!fid) return true;
    var subj = p13GetSubject(subjId);
    var ids = subj ? p13Descendants(subj, fid) : [fid];
    var itemFid = (item && item.folderId) || '';
    return ids.indexOf(itemFid) !== -1;
}

function p13SetFolderFilter(sid, fid) {
    p13FolderFilter[sid] = fid || '';
    if (typeof renderSubjects === 'function') renderSubjects();
}

function p13RenderFolderBar(subj) {
    var folders = p13EnsureFolders(subj);
    var active = p13FolderFilter[subj.id] || '';
    var h = '<div class="p13-folders" data-p13-folders="1">';
    h += '<button type="button" class="p13-folder-chip' + (!active ? ' is-active' : '') + '" onclick="p13SetFolderFilter(\'' + subj.id + '\',\'\')"><i class="fa-solid fa-layer-group"></i><span>الكل</span></button>';
    folders.forEach(function(f) {
        var label = p13FolderPath(subj, f);
        h += '<span class="p13-folder-wrap">';
        h += '<button type="button" class="p13-folder-chip' + (active === f.id ? ' is-active' : '') + '" onclick="p13SetFolderFilter(\'' + subj.id + '\',\'' + f.id + '\')"><i class="fa-regular fa-folder"></i><span>' + p13Esc(label) + '</span></button>';
        h += '<button type="button" class="p13-folder-edit" title="تعديل المجلد" onclick="p13OpenFolderEdit(\'' + subj.id + '\',\'' + f.id + '\')"><i class="fa-solid fa-pen"></i></button>';
        h += '</span>';
    });
    h += '<button type="button" class="p13-folder-add" onclick="p13OpenFolderEdit(\'' + subj.id + '\',\'\')"><i class="fa-solid fa-folder-plus"></i><span>مجلد</span></button>';
    h += '</div>';
    return h;
}

function p13GenerateFolderId() {
    return 'fld_' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
}

function p13OpenFolderEdit(sid, fid) {
    var subj = p13GetSubject(sid);
    if (!subj) return;
    var folders = p13EnsureFolders(subj);
    var f = fid ? p13GetFolder(subj, fid) : null;
    var blocked = f ? p13Descendants(subj, f.id) : [];
    var parentOpts = '<option value="">بدون مجلد أب (المستوى الأول)</option>';
    folders.forEach(function(x) {
        if (blocked.indexOf(x.id) !== -1) return;
        var sel = (f && f.parent === x.id) ? ' selected' : '';
        parentOpts += '<option value="' + p13Esc(x.id) + '"' + sel + '>' + p13Esc(p13FolderPath(subj, x)) + '</option>';
    });
    var html = '<div style="display:flex;flex-direction:column;gap:10px;text-align:start">' +
        '<input id="p13FolderName" class="p13-field" type="text" placeholder="اسم المجلد" value="' + p13Esc(f ? f.name : '') + '">' +
        '<label style="font-size:11px;font-weight:700;opacity:.75">المجلد الأب (اختياري)</label>' +
        '<select id="p13FolderParent" class="p13-field">' + parentOpts + '</select>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:4px">' +
        (f ? '<button type="button" class="p13-btn danger" onclick="p13DeleteFolder(\'' + sid + '\',\'' + f.id + '\')">حذف</button>' : '') +
        '<button type="button" class="p13-btn" onclick="p13CloseModal()">إلغاء</button>' +
        '<button type="button" class="p13-btn primary" onclick="p13SaveFolder(\'' + sid + '\',\'' + fid + '\')">حفظ</button>' +
        '</div></div>';
    p13ShowModal(f ? 'تعديل المجلد' : 'مجلد جديد', html);
}

function p13SaveFolder(sid, fid) {
    var subj = p13GetSubject(sid);
    if (!subj) return;
    var folders = p13EnsureFolders(subj);
    var nameEl = document.getElementById('p13FolderName');
    var parentEl = document.getElementById('p13FolderParent');
    var name = ((nameEl && nameEl.value) || '').trim();
    if (!name) {
        if (typeof showToast === 'function') showToast('اكتب اسم المجلد');
        return;
    }
    var parent = (parentEl && parentEl.value) || null;
    if (fid) {
        var f = p13GetFolder(subj, fid);
        if (!f) return;
        f.name = name;
        f.parent = (parent && parent !== fid) ? parent : null;
    } else {
        folders.push({ id: p13GenerateFolderId(), name: name, parent: parent });
    }
    p13CloseModal();
    if (typeof renderSubjects === 'function') renderSubjects();
    if (typeof saveState === 'function') saveState();
    if (typeof showToast === 'function') showToast('✓ تم حفظ المجلد');
}

function p13DeleteFolder(sid, fid) {
    var subj = p13GetSubject(sid);
    if (!subj) return;
    var f = p13GetFolder(subj, fid);
    if (!f) return;
    if (typeof confirm === 'function' && !confirm('حذف المجلد؟ ستبقى الأوراق.')) return;
    subj.folders.forEach(function(x) { if (x.parent === fid) x.parent = f.parent || null; });
    var allItems = [];
    if (subj.sections) subj.sections.forEach(function(sec) { (sec.items || []).forEach(function(it) { allItems.push(it); }); });
    else if (subj.items) subj.items.forEach(function(it) { allItems.push(it); });
    allItems.forEach(function(it) { if (it.folderId === fid) it.folderId = f.parent || null; });
    subj.folders = subj.folders.filter(function(x) { return x.id !== fid; });
    if (p13FolderFilter[sid] === fid) p13FolderFilter[sid] = '';
    p13CloseModal();
    if (typeof renderSubjects === 'function') renderSubjects();
    if (typeof saveState === 'function') saveState();
    if (typeof showToast === 'function') showToast('حُذف المجلد');
}

function p13OpenItemFolderPick(sid, sk, idx) {
    var subj = p13GetSubject(sid);
    if (!subj) return;
    var folders = p13EnsureFolders(subj);
    var arr = (typeof getItemsContainer === 'function') ? getItemsContainer(sid, sk) : null;
    var item = arr ? arr[idx] : null;
    if (!item) return;
    var cur = item.folderId || '';
    var html = '<div style="display:flex;flex-direction:column;gap:6px;text-align:start">';
    html += '<button type="button" class="p13-folder-pick' + (!cur ? ' is-active' : '') + '" onclick="p13AssignItemFolder(\'' + sid + '\',\'' + sk + '\',' + idx + ',\'\')"><i class="fa-solid fa-ban"></i><span>بدون مجلد</span></button>';
    folders.forEach(function(f) {
        html += '<button type="button" class="p13-folder-pick' + (cur === f.id ? ' is-active' : '') + '" onclick="p13AssignItemFolder(\'' + sid + '\',\'' + sk + '\',' + idx + ',\'' + f.id + '\')"><i class="fa-regular fa-folder"></i><span>' + p13Esc(p13FolderPath(subj, f)) + '</span></button>';
    });
    if (!folders.length) html += '<p style="font-size:12px;opacity:.7;margin:4px 0">لا توجد مجلدات بعد. أنشئ مجلداً من شريط المجلدات في بطاقة المادة.</p>';
    html += '</div>';
    p13ShowModal('نقل إلى مجلد', html);
}

function p13AssignItemFolder(sid, sk, idx, fid) {
    var arr = (typeof getItemsContainer === 'function') ? getItemsContainer(sid, sk) : null;
    if (!arr || !arr[idx]) return;
    arr[idx].folderId = fid || null;
    p13CloseModal();
    if (typeof renderSubjects === 'function') renderSubjects();
    if (typeof saveState === 'function') saveState();
    if (typeof showToast === 'function') showToast('✓ تم نقل الورقة');
}

function p13DecorateSubjects() {
    var c = document.getElementById('subjectsContainer');
    if (!c) return;
    c.querySelectorAll('[data-p13-subject]').forEach(function(card) {
        var sid = card.getAttribute('data-p13-subject');
        var subj = p13GetSubject(sid);
        if (!subj) return;
        var box = card.querySelector('.p-2.space-y-1.custom-scrollbar') || card.querySelector('.p-2.space-y-1');
        if (!box) return;
        if (!box.querySelector('.p13-folders')) {
            box.insertAdjacentHTML('afterbegin', p13RenderFolderBar(subj));
        }
        card.querySelectorAll('.subject-item-row').forEach(function(row) {
            if (row.querySelector('.p13-row-folder')) return;
            var idx = parseInt(row.getAttribute('data-item-index'), 10);
            var sk = row.getAttribute('data-section-key') || '';
            if (isNaN(idx)) return;
            var arr = (typeof getItemsContainer === 'function') ? getItemsContainer(sid, sk) : null;
            var item = arr ? arr[idx] : null;
            if (!item) return;
            var f = item.folderId ? p13GetFolder(subj, item.folderId) : null;
            var label = f ? f.name : 'مجلد';
            var btn = '<button type="button" class="p13-row-folder" title="نقل إلى مجلد" onclick="p13OpenItemFolderPick(\'' + sid + '\',\'' + sk + '\',' + idx + ')"><i class="fa-solid fa-folder"></i><span>' + p13Esc(label) + '</span></button>';
            var second = row.children && row.children[1];
            var line = (second && second.classList && second.classList.contains('flex')) ? second : row.firstElementChild;
            if (line && line.classList && line.classList.contains('flex')) line.insertAdjacentHTML('beforeend', btn);
            else row.insertAdjacentHTML('afterbegin', btn);
        });
    });
}

/* ——— تغليف دوال app.js ——— */
var _p13OrigRenderItemRow = renderItemRow;
renderItemRow = function(subjId, secKey, item, idx, search, filter) {
    if (!p13ItemAllowed(subjId, item)) return '';
    return _p13OrigRenderItemRow.apply(this, arguments);
};
var _p13OrigRenderMemRow = renderMemorizationItemRow;
renderMemorizationItemRow = function(subjId, item, idx, search, filter) {
    if (!p13ItemAllowed(subjId, item)) return '';
    return _p13OrigRenderMemRow.apply(this, arguments);
};
var _p13OrigRenderSubjects = renderSubjects;
renderSubjects = function() {
    var r = _p13OrigRenderSubjects.apply(this, arguments);
    try { p13DecorateSubjects(); } catch (e) { console.warn('p13DecorateSubjects error', e); }
    return r;
};

p13StyleOnce();
