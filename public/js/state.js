/* ============================================================
   الجزء 3: الحالة العامة
   ============================================================ */
var appState = {
    lang: "ar",
    darkMode: false,
    theme: "orange",
    weekAStart: "2026-09-29",
    manualWeek: null,
    holidays: [],           /* العطل المدرسية: [{start,end,name}] */
    user: null,
    subjects: [],
    timetable: {},
    homework: [],
    preparation: {},        /* أدوات كل مادة (ثابتة) */
     prepChecked: {          /* حالة الـ checkbox اليومية */
        date: null,
        checked: {}
    },
    tutorial: null,         /* حالة الإرشادات */
    notifications: null,    /* إعدادات الإشعارات */
    exams: [],              /* الامتحانات المخصصة */
    tutoringAttendance: {}  /* حضور الدروس الخصوصية: sessionId|date => present/absent */
};

var AUTH_TOKEN = null;
var CURRENT_ACCOUNT = null;
var CURRENT_USER = null;
var CURRENT_USERS = [];
var API_BASE = '';
var selectedUserId = null;
var editingSubjectId = null;
var addingItemSubjectId = null;
var addingItemSectionKey = null;
var linkItemSubjectId = null;
var linkItemSectionKey = null;
var linkItemIndex = null;
var editingSlot = { day: null, index: null };
var editingHomeworkId = null;
var currentTab = "checklist";
var hwFilter = "all";

var pomodoroInterval = null;
var pomodoroSeconds = 25 * 60;
var pomodoroRunning = false;
var pomodoroMode = "focus";
var countdownTicker = null;
var assistantClockTicker = null;

var DAY_KEYS = ["monday","tuesday","wednesday","thursday","friday","saturday"];
var TIME_COLUMNS = ["08:00","09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00"];
var DEFAULT_AVATAR = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23ea580c'/><circle cx='50' cy='38' r='20' fill='%23ffffff'/><path d='M20 85 C20 65, 35 55, 50 55 C65 55, 80 65, 80 85 Z' fill='%23ffffff'/></svg>";
var DAY_LABELS = {
    ar: {monday:"الإثنين",tuesday:"الثلاثاء",wednesday:"الأربعاء",thursday:"الخميس",friday:"الجمعة",saturday:"السبت"},
    fr: {monday:"Lundi",tuesday:"Mardi",wednesday:"Mercredi",thursday:"Jeudi",friday:"Vendredi",saturday:"Samedi"},
    en: {monday:"Monday",tuesday:"Tuesday",wednesday:"Wednesday",thursday:"Thursday",friday:"Friday",saturday:"Saturday"}
};

