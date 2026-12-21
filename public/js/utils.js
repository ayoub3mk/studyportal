/* ============================================================
   الجزء 4: دوال مساعدة
   ============================================================ */
function t(key) {
    var dict = UI[appState.lang] || UI.ar;
    return dict[key] || UI.ar[key] || key;
}
function escapeHtml(s) {
    if (typeof s !== "string") return s == null ? "" : String(s);
    return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;");
}
function timeToMins(tm) {
    var p = tm.split(":");
    return parseInt(p[0], 10) * 60 + parseInt(p[1], 10);
}
function localeTag() {
    if (appState.lang === "ar") return "ar-TN";
    if (appState.lang === "fr") return "fr-FR";
    return "en-GB";
}
function mapDayToKey(jsDay) {
    var m = {0:"sunday",1:"monday",2:"tuesday",3:"wednesday",4:"thursday",5:"friday",6:"saturday"};
    return m[jsDay] || "monday";
}
function dayLabel(k) {
    var d = DAY_LABELS[appState.lang] || DAY_LABELS.ar;
    return d[k] || k;
}
function lookupDict(text, target) {
    if (!text) return null;
    var c = String(text).trim().toLowerCase();
    var idx = target === "ar" ? 0 : target === "fr" ? 1 : 2;
    for (var i = 0; i < DICTIONARY.length; i++) {
        var row = DICTIONARY[i];
        for (var j = 0; j < row.length; j++) {
            if (row[j].toLowerCase() === c) return row[idx];
        }
    }
    return null;
}
function subjectName(subj, lang) {
    if (!subj || !subj.name) return "—";
    var l = lang || appState.lang;
    return subj.name[l] || subj.name.ar || subj.name.en || "—";
}
function displayName(subj) {
    var base = subjectName(subj);
    if (!base || base === "—") return "—";
    var tr = lookupDict(base, appState.lang);
    return tr || base;
}
function displayRoom(room) {
    if (!room) return "";
    var tr = lookupDict(room, appState.lang);
    return tr || room;
}
function findSubjectById(id) {
    for (var i = 0; i < appState.subjects.length; i++) {
        if (appState.subjects[i].id === id) return appState.subjects[i];
    }
    return null;
}
function currentWeekLetter() {
    if (appState.manualWeek === "A" || appState.manualWeek === "B") return appState.manualWeek;
    if (!appState.weekAStart) return "A";
    var start = new Date(appState.weekAStart); start.setHours(0,0,0,0);
    var now = new Date(); now.setHours(0,0,0,0);
    var days = Math.floor((now - start) / 86400000);
    return (Math.floor(days / 7) % 2 === 0) ? "A" : "B";
}

