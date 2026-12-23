/* ============================================================
   quiz-engine.js — محرّك غرف المسابقات (المرحلة 11)
   دوال نقية (بدون قاعدة بيانات/شبكة) لتسهيل الاختبار.
   ============================================================ */

/* بنك أسئلة: { q: السؤال، options: 4 خيارات، a: رقم الخيار الصحيح (0-3) } */
var QUIZ_BANK = [
    { q: 'ما هو مشتق الدالة f(x) = x²؟', options: ['x', '2x', 'x³/3', '2'], a: 1 },
    { q: 'مجموع زوايا المثلث يساوي:', options: ['90°', '180°', '270°', '360°'], a: 1 },
    { q: 'ما هو حل المعادلة 2x + 6 = 0؟', options: ['x = 3', 'x = -3', 'x = 2', 'x = -2'], a: 1 },
    { q: 'مساحة دائرة نصف قطرها r تساوي:', options: ['2πr', 'πr²', 'πr', '4πr²'], a: 1 },
    { q: 'قيمة sin(30°) هي:', options: ['1/2', '√3/2', '1', '0'], a: 0 },
    { q: 'العدد الأولي (prime) من بين هذه الأعداد هو:', options: ['21', '27', '29', '33'], a: 2 },
    { q: 'وحدة قياس القوة في النظام الدولي هي:', options: ['الجول', 'النيوتن', 'الواط', 'الأمبير'], a: 1 },
    { q: 'السرعة هي:', options: ['المسافة × الزمن', 'المسافة ÷ الزمن', 'الزمن ÷ المسافة', 'القوة ÷ المسافة'], a: 1 },
    { q: 'ما هي وحدة قياس الطاقة؟', options: ['النيوتن', 'الجول', 'الباسكال', 'الهرتز'], a: 1 },
    { q: 'تنتقل الكهرباء في المعادن بشكل أساسي عبر:', options: ['البروتونات', 'الإلكترونات', 'النيوترونات', 'الفوتونات'], a: 1 },
    { q: 'قانون أوم ينص على أن U =', options: ['R / I', 'I × R', 'I / R', 'R × t'], a: 1 },
    { q: 'العضو المسؤول عن ضخ الدم في الجسم هو:', options: ['الكبد', 'الرئة', 'القلب', 'الكلية'], a: 2 },
    { q: 'التركيب الضوئي يحدث في:', options: ['الميتوكوندري', 'البلاستيدات الخضراء', 'النواة', 'الرايبوزوم'], a: 1 },
    { q: 'وحدة بناء الكائنات الحية هي:', options: ['العضو', 'النسيج', 'الخلية', 'الجهاز'], a: 2 },
    { q: 'أي غاز تمتصه النباتات لصنع غذائها؟', options: ['الأكسجين', 'الآزوت', 'ثاني أكسيد الكربون', 'الهيدروجين'], a: 2 },
    { q: 'أي مما يلي جمع تكسير؟', options: ['معلمون', 'معلمات', 'معلمين', 'معالم'], a: 3 },
    { q: 'الفعل «كتب» فعل:', options: ['أمر', 'ماضٍ', 'مضارع', 'نهي'], a: 1 },
    { q: 'استقلّت تونس سنة:', options: ['1954', '1956', '1962', '1970'], a: 1 },
    { q: 'أعلى قمة جبلية في تونس هي:', options: ['جبل الشعانبي', 'جبل السرس', 'جبل زغوان', 'جبل التاج'], a: 0 },
    { q: 'أكبر قارة في العالم مساحةً هي:', options: ['إفريقيا', 'أوروبا', 'آسيا', 'أمريكا الشمالية'], a: 2 },
    { q: 'عاصمة تونس هي:', options: ['سوسة', 'صفاقس', 'تونس', 'بنزرت'], a: 2 },
    { q: 'ما هو أطول نهر في العالم؟', options: ['الأمازون', 'النيل', 'الفرات', 'المسيسيبي'], a: 1 },
    { q: 'Choose the correct sentence:', options: ['He go to school.', 'He goes to school.', 'He going to school.', 'He gone to school.'], a: 1 },
    { q: 'The past simple of «write» is:', options: ['writed', 'written', 'wrote', 'writes'], a: 2 },
    { q: 'أي جهاز يقيس شدة التيار الكهربائي؟', options: ['الفولطمتر', 'الأمبيرمتر', 'الأوممتر', 'الواطمتر'], a: 1 },
    { q: 'الاحتكاك قوة تعمل:', options: ['في اتجاه الحركة دائماً', 'عكس اتجاه الحركة', 'عمودياً دائماً', 'لا تؤثر على الحركة'], a: 1 }
];

function shuffle(list, rng) {
    var arr = list.slice();
    var rand = rng || Math.random;
    for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(rand() * (i + 1));
        var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
}

/* نسخة نظيفة من بنك الأسئلة (بدون الحقول المساعدة) */
function getAllQuestions() {
    return QUIZ_BANK.map(function(item) {
        return { q: item.q, options: item.options.slice(), a: item.a };
    });
}

function pickQuestions(count, rng) {
    var pool = getAllQuestions().filter(function(item) { return !item.remove; });
    return shuffle(pool, rng).slice(0, Math.max(1, Math.min(count, pool.length)));
}

/* ---------- إدارة غرفة ---------- */

function createRoom(code, host) {
    return {
        code: String(code || '').toUpperCase(),
        hostId: host.id,
        hostName: host.name,
        status: 'waiting',          /* waiting | playing | finished */
        players: [{ id: host.id, name: host.name, score: 0 }],
        questions: [],
        qIndex: -1,
        answers: {},
        createdAt: Date.now(),
        startedAt: null,
        finishedAt: null,
        winnerId: null,
        timer: null,
        nextTimer: null
    };
}

function findPlayer(room, userId) {
    for (var i = 0; i < room.players.length; i++) {
        if (String(room.players[i].id) === String(userId)) return room.players[i];
    }
    return null;
}

function addPlayer(room, player) {
    if (!room || !player || player.id == null) return false;
    if (room.status === 'finished') return false;
    if (findPlayer(room, player.id)) return true;
    room.players.push({ id: player.id, name: player.name, score: 0 });
    return true;
}

function removePlayer(room, userId) {
    if (!room) return false;
    var before = room.players.length;
    room.players = room.players.filter(function(p) { return String(p.id) !== String(userId); });
    delete room.answers[userId];
    if (room.hostId != null && String(room.hostId) === String(userId) && room.players.length > 0) {
        room.hostId = room.players[0].id;
        room.hostName = room.players[0].name;
    }
    return room.players.length !== before;
}

function startGame(room, questionCount, rng) {
    if (!room || room.status === 'playing' || room.players.length < 1) return false;
    room.questions = pickQuestions(questionCount || 5, rng);
    room.qIndex = -1;
    room.answers = {};
    room.status = 'playing';
    room.startedAt = Date.now();
    room.finishedAt = null;
    room.winnerId = null;
    room.players.forEach(function(p) { p.score = 0; });
    return true;
}

function currentQuestion(room) {
    if (!room || room.qIndex < 0 || room.qIndex >= room.questions.length) return null;
    return room.questions[room.qIndex];
}

/* الانتقال للسؤال التالي. ترجع السؤال الجديد أو null إذا انتهت الأسئلة */
function nextQuestion(room) {
    if (!room || room.status !== 'playing') return null;
    room.qIndex++;
    room.answers = {};
    if (room.qIndex >= room.questions.length) return null;
    return room.questions[room.qIndex];
}

function submitAnswer(room, userId, answer) {
    if (!room || room.status !== 'playing') return { ok: false, error: 'not_playing' };
    var q = currentQuestion(room);
    if (!q) return { ok: false, error: 'no_question' };
    var p = findPlayer(room, userId);
    if (!p) return { ok: false, error: 'not_in_room' };
    if (room.answers[userId]) return { ok: false, error: 'already_answered' };
    var idx = Number(answer);
    if (!isFinite(idx) || Math.floor(idx) !== idx || idx < 0 || idx >= q.options.length) {
        return { ok: false, error: 'bad_answer' };
    }
    var correct = idx === q.a;
    room.answers[userId] = { answer: idx, correct: correct };
    if (correct) p.score += 10;
    return { ok: true, correct: correct, answered: Object.keys(room.answers).length, allAnswered: allAnswered(room) };
}

function allAnswered(room) {
    if (!room || room.players.length === 0) return false;
    return room.players.every(function(p) { return !!room.answers[p.id]; });
}

function ranking(room) {
    if (!room) return [];
    return room.players.slice().sort(function(a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return String(a.name).localeCompare(String(b.name));
    }).map(function(p, i) {
        return { id: p.id, name: p.name, score: p.score, rank: i + 1 };
    });
}

function finishGame(room) {
    if (!room) return { ok: false };
    room.status = 'finished';
    room.finishedAt = Date.now();
    var r = ranking(room);
    if (r.length >= 2 && r[0].score > r[1].score && r[0].score > 0) room.winnerId = r[0].id;
    else room.winnerId = null;
    return { ok: true, ranking: r, winnerId: room.winnerId };
}

/* الحالة العلنية للغرفة (بدون الأسئلة الصحيحة) */
function publicRoom(room) {
    if (!room) return null;
    return {
        code: room.code,
        hostId: room.hostId,
        hostName: room.hostName,
        status: room.status,
        players: room.players.map(function(p) {
            return { id: p.id, name: p.name, score: p.score };
        }),
        qIndex: room.qIndex,
        total: room.questions.length,
        createdAt: room.createdAt
    };
}

module.exports = {
    QUIZ_BANK: QUIZ_BANK,
    getAllQuestions: getAllQuestions,
    pickQuestions: pickQuestions,
    createRoom: createRoom,
    addPlayer: addPlayer,
    removePlayer: removePlayer,
    findPlayer: findPlayer,
    startGame: startGame,
    currentQuestion: currentQuestion,
    nextQuestion: nextQuestion,
    submitAnswer: submitAnswer,
    allAnswered: allAnswered,
    ranking: ranking,
    finishGame: finishGame,
    publicRoom: publicRoom
};
