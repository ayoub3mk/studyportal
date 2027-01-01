/* ============================================================
   server.js — سيرفر بوابة المساعد الدراسي
   نظام: حساب واحد فيه عدة مستخدمين
   ============================================================ */

var express = require('express');
var http = require('http');
var crypto = require('crypto');
var WebSocketServer = require('ws').WebSocketServer;
var quizEngine = require('./quiz-engine');
var Ably = require('ably');
var bcrypt = require('bcryptjs');
var jwt = require('jsonwebtoken');
var cookieParser = require('cookie-parser');
var path = require('path');
var db = require('./db');

/* Web Push (VAPID) — اختياري */
var webpush = null;
try { webpush = require('web-push'); } catch (e) { webpush = null; }
var VAPID_PUBLIC_KEY = (process.env.VAPID_PUBLIC_KEY || '').trim();
var VAPID_PRIVATE_KEY = (process.env.VAPID_PRIVATE_KEY || '').trim();
var VAPID_SUBJECT = (process.env.VAPID_SUBJECT || '').trim();
if (webpush && VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
    try {
        webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:admin@example.com', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
        console.log('✓ Web Push (VAPID) مفعّل');
    } catch (e) {
        console.warn('⚠ Web Push: خطأ في VAPID keys:', e.message);
        webpush = null;
    }
} else {
    console.log('ℹ Web Push: غير مفعّل (VAPID keys غير موجودة)');
}

function parseJsonField(value, fallback) {
    if (value == null) return fallback;
    if (typeof value === 'object') return value;   // JSONB يرجع كائنًا جاهزًا
    try { return JSON.parse(value); } catch (e) { return fallback; }
}
var app = express();
var PORT = process.env.PORT || 3000;

var JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
    console.error('❌ FATAL: JWT_SECRET غير موجود في Environment Variables');
    console.error('   اذهب إلى Render → Environment → أضف JWT_SECRET بقيمة عشوائية طويلة');
    process.exit(1);
}
if (JWT_SECRET.length < 32) {
    console.error('❌ FATAL: JWT_SECRET قصير جداً (32 حرف على الأقل)');
    process.exit(1);
}
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

/* ============================================================
   دوال مساعدة
   ============================================================ */

/* رمز الحساب */
function signAccountToken(account) {
    return jwt.sign(
        { accountId: account.id, username: account.username, role: account.role || 'user', type: 'account' },
        JWT_SECRET,
        { expiresIn: '30d' }
    );
}
/* رمز المستخدم */
function signUserToken(user, accountId) {
    return jwt.sign(
        { userId: user.id, accountId: accountId, name: user.name, type: 'user' },
        JWT_SECRET,
        { expiresIn: '30d' }
    );
}

/* التحقق من رمز الحساب */
function accountAuthRequired(req, res, next) {
    var token = req.cookies.account_token ||
        (req.headers.authorization && req.headers.authorization.replace('Bearer ', ''));
    if (!token) {
        return res.status(401).json({ error: 'not_authenticated' });
    }
    try {
        var payload = jwt.verify(token, JWT_SECRET);
        if (payload.type !== 'account') {
            return res.status(401).json({ error: 'wrong_token_type' });
        }
        req.accountId = payload.accountId;
        req.accountUsername = payload.username;
        next();
    } catch (e) {
        return res.status(401).json({ error: 'invalid_token' });
    }
}

/* التحقق من رمز المستخدم */
function userAuthRequired(req, res, next) {
    var token = req.cookies.user_token ||
        (req.headers.authorization && req.headers.authorization.replace('Bearer ', ''));
    if (!token) {
        return res.status(401).json({ error: 'not_authenticated' });
    }
    var payload;
    try {
        payload = jwt.verify(token, JWT_SECRET);
        if (payload.type !== 'user') {
            return res.status(401).json({ error: 'wrong_token_type' });
        }
    } catch (e) {
        return res.status(401).json({ error: 'invalid_token' });
    }
    req.baseUserId = payload.userId;
    req.accountId = payload.accountId;
    req.userName = payload.name;
    /* الجلسة: مراقبة/تأليفي × الثلاثي (1..3). الأصلي = البيانات الثابتة، الفرعي = بيانات الجلسة المتغيرة */
    var hScope = req.headers['x-sp-scope'] || req.cookies.sp_scope || '';
    var hTerm = req.headers['x-sp-term'] || req.cookies.sp_term || '';
    /* طلبات من Service Worker أو غيره بلا رؤوس: نأخذ الجلسة من جسم الطلب */
    if (!hScope && req.body && req.body.spSessionKey) {
        var _sp = String(req.body.spSessionKey).split(':');
        hScope = _sp[0] || '';
        hTerm = _sp[1] || '';
    }
    var scope = String(hScope).toLowerCase();
    if (scope !== 'synthesis') scope = 'control';
    var term = parseInt(hTerm || '1', 10);
    if (!term || term < 1 || term > 3) term = 1;
    req.scope = scope;
    req.term = term;
    req.scopeKey = scope + ':' + term;
    req.userId = payload.userId;
    if (db.getOrCreateScopeProfile) {
        db.getOrCreateScopeProfile(payload.userId, scope, term).then(function (profileId) {
            if (profileId) req.sessionUserId = profileId;
            next();
        }).catch(function (e) {
            console.error('Scope profile error:', e.message);
            next();
        });
        return;
    }
    next();
}

/* معرف جلسة البيانات المتغيرة (نتائج، فروض، مواد، واجبات...) */
function sessionUid(req) {
    return req.sessionUserId || req.userId;
}

function setCookie(res, name, token, days) {
    res.cookie(name, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: days * 24 * 3600 * 1000
    });
}

/* ============================================================
   المصادقة — الحسابات
   ============================================================ */

/* إنشاء حساب جديد */
app.post('/api/account/register', async function(req, res) {
    try {
        var username = (req.body.username || '').trim();
        var password = req.body.password || '';

        if (!username || !password) {
            return res.status(400).json({ error: 'missing_fields', message: 'الاسم وكلمة السر مطلوبان' });
        }
        if (username.length < 3) {
            return res.status(400).json({ error: 'username_too_short', message: 'اسم الحساب قصير (3 أحرف على الأقل)' });
        }
        if (password.length < 4) {
            return res.status(400).json({ error: 'password_too_short', message: 'كلمة السر قصيرة (4 أحرف على الأقل)' });
        }

        var existing = await db.findAccountByUsername(username);
        if (existing) {
            return res.status(409).json({ error: 'username_taken', message: 'اسم الحساب مستعمل' });
        }

        var hashed = bcrypt.hashSync(password, 10);
        var accountId = await db.createAccount(username, hashed);

        var account = { id: accountId, username: username, role: 'user' };
        var token = signAccountToken(account);
        setCookie(res, 'account_token', token, 30);

        res.json({ ok: true, account: account, token: token });
    } catch (err) {
        console.error('Register error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* تسجيل دخول الحساب */
app.post('/api/account/login', async function(req, res) {
    try {
        var username = (req.body.username || '').trim();
        var password = req.body.password || '';

        if (!username || !password) {
            return res.status(400).json({ error: 'missing_fields', message: 'الاسم وكلمة السر مطلوبان' });
        }

        var account = await db.findAccountByUsername(username);
        if (!account) {
            return res.status(401).json({ error: 'invalid_credentials', message: 'اسم الحساب أو كلمة السر غير صحيحة' });
        }

        var ok = bcrypt.compareSync(password, account.password);
        if (!ok) {
            return res.status(401).json({ error: 'invalid_credentials', message: 'اسم الحساب أو كلمة السر غير صحيحة' });
        }
        try {
            var sec = await db.getAccountSecurity(account.id);
            if (sec && sec.totp_enabled) {
                return res.json({ ok: false, requires2fa: true, accountId: account.id });
            }
        } catch (e) { console.error('2fa check', e); }

        var token = signAccountToken(account);
        setCookie(res, 'account_token', token, 30);

        res.json({ ok: true, account: { id: account.id, username: account.username, role: account.role || 'user' }, token: token });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});


/* TOTP helpers */
function base32Encode(buf) {
    var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    var bits = '';
    for (var i = 0; i < buf.length; i++) bits += buf[i].toString(2).padStart(8, '0');
    var out = '';
    for (var i = 0; i < bits.length; i += 5) {
        var chunk = bits.substr(i, 5);
        if (chunk.length < 5) chunk = chunk.padEnd(5, '0');
        out += alphabet[parseInt(chunk, 2)];
    }
    return out;
}
function base32Decode(str) {
    var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    str = String(str || '').replace(/=+$/, '').toUpperCase().replace(/\s/g, '');
    var bits = '';
    for (var i = 0; i < str.length; i++) {
        var v = alphabet.indexOf(str[i]);
        if (v < 0) continue;
        bits += v.toString(2).padStart(5, '0');
    }
    var bytes = [];
    for (var i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.substr(i, 8), 2));
    return Buffer.from(bytes);
}
function totpCode(secret, stepOffset) {
    var key = base32Decode(secret);
    var counter = Math.floor(Date.now() / 1000 / 30) + (stepOffset || 0);
    var buf = Buffer.alloc(8);
    var c = counter;
    for (var i = 7; i >= 0; i--) { buf[i] = c & 0xff; c = Math.floor(c / 256); }
    var hmac = crypto.createHmac('sha1', key).update(buf).digest();
    var offset = hmac[hmac.length - 1] & 0x0f;
    var code = ((hmac[offset] & 0x7f) << 24 | (hmac[offset + 1] & 0xff) << 16 | (hmac[offset + 2] & 0xff) << 8 | (hmac[offset + 3] & 0xff)) % 1000000;
    return ('000000' + code).slice(-6);
}
function verifyTotp(secret, code) {
    code = String(code || '').trim();
    for (var w = -1; w <= 1; w++) {
        if (totpCode(secret, w) === code) return true;
    }
    return false;
}


/* 2FA setup */
app.post('/api/account/2fa/setup', accountAuthRequired, async function(req, res) {
    try {
        var secret = base32Encode(crypto.randomBytes(20));
        await db.setAccountTotp(req.accountId, secret, false);
        var account = await db.findAccountById(req.accountId);
        var otpauth = 'otpauth://totp/StudyPortal:' + encodeURIComponent(account.username) + '?secret=' + secret + '&issuer=StudyPortal&digits=6&period=30';
        res.json({ ok: true, secret: secret, otpauth: otpauth });
    } catch (err) { console.error(err); res.status(500).json({ error: 'server_error' }); }
});

/* 2FA verify & enable */
app.post('/api/account/2fa/verify', accountAuthRequired, async function(req, res) {
    try {
        var code = req.body.code || '';
        var sec = await db.getAccountSecurity(req.accountId);
        if (!sec || !sec.totp_secret) return res.status(400).json({ error: 'no_secret' });
        if (!verifyTotp(sec.totp_secret, code)) return res.status(401).json({ error: 'invalid_code' });
        await db.setAccountTotp(req.accountId, sec.totp_secret, true);
        res.json({ ok: true });
    } catch (err) { console.error(err); res.status(500).json({ error: 'server_error' }); }
});

/* 2FA disable */
app.post('/api/account/2fa/disable', accountAuthRequired, async function(req, res) {
    try {
        var code = req.body.code || '';
        var sec = await db.getAccountSecurity(req.accountId);
        if (sec && sec.totp_enabled) {
            if (!verifyTotp(sec.totp_secret, code)) return res.status(401).json({ error: 'invalid_code' });
        }
        await db.disableAccountTotp(req.accountId);
        res.json({ ok: true });
    } catch (err) { console.error(err); res.status(500).json({ error: 'server_error' }); }
});

/* 2FA status */
app.get('/api/account/2fa/status', accountAuthRequired, async function(req, res) {
    try {
        var sec = await db.getAccountSecurity(req.accountId);
        res.json({ enabled: !!(sec && sec.totp_enabled) });
    } catch (err) { res.status(500).json({ error: 'server_error' }); }
});

/* complete login with 2FA */
app.post('/api/account/login/2fa', async function(req, res) {
    try {
        var username = (req.body.username || '').trim();
        var password = req.body.password || '';
        var code = req.body.code || '';
        var account = await db.findAccountByUsername(username);
        if (!account) return res.status(401).json({ error: 'invalid_credentials' });
        if (!bcrypt.compareSync(password, account.password)) return res.status(401).json({ error: 'invalid_credentials' });
        var sec = await db.getAccountSecurity(account.id);
        if (!sec || !sec.totp_enabled || !verifyTotp(sec.totp_secret, code)) {
            return res.status(401).json({ error: 'invalid_code' });
        }
        var token = signAccountToken(account);
        setCookie(res, 'account_token', token, 30);
        res.json({ ok: true, account: { id: account.id, username: account.username, role: account.role || 'user' }, token: token });
    } catch (err) { console.error(err); res.status(500).json({ error: 'server_error' }); }
});

/* تسجيل خروج الحساب */
app.post('/api/account/logout', function(req, res) {
    res.clearCookie('account_token');
    res.clearCookie('user_token');
    res.json({ ok: true });
});

/* معلومات الحساب الحالي */
app.get('/api/account/me', accountAuthRequired, async function(req, res) {
    try {
        var account = await db.findAccountById(req.accountId);
        if (!account) {
            return res.status(404).json({ error: 'not_found' });
        }
        res.json({ account: { id: account.id, username: account.username, role: account.role || 'user' } });
    } catch (err) {
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   إدارة المستخدمين
   ============================================================ */

/* جلب قائمة المستخدمين في الحساب */
app.get('/api/users', accountAuthRequired, async function(req, res) {
    try {
        var users = await db.getUsersByAccount(req.accountId);
        res.json({ users: users });
    } catch (err) {
        console.error('Get users error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* إضافة مستخدم جديد للحساب */
app.post('/api/users', accountAuthRequired, async function(req, res) {
    try {
        var name = (req.body.name || '').trim();
        var password = (req.body.password || '').trim();

        if (!name) {
            return res.status(400).json({ error: 'missing_name', message: 'اسم المستخدم مطلوب' });
        }
        if (name.length < 2) {
            return res.status(400).json({ error: 'name_too_short', message: 'الاسم قصير جدا' });
        }

        var existing = await db.findUserByName(req.accountId, name);
        if (existing) {
            return res.status(409).json({ error: 'name_taken', message: 'يوجد مستخدم بهذا الاسم' });
        }

        var hashed = password ? bcrypt.hashSync(password, 10) : '';
        var userId = await db.createUser(req.accountId, name, hashed);

        res.json({ ok: true, userId: userId, name: name });
    } catch (err) {
        console.error('Create user error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* تسجيل دخول مستخدم */
app.post('/api/users/:userId/login', accountAuthRequired, async function(req, res) {
    try {
        var userId = parseInt(req.params.userId, 10);
        var password = (req.body.password || '').trim();
        var autoLogin = !!(req.body && req.body.auto === true);

        var user = await db.findUserById(userId);
        if (!user) {
            return res.status(404).json({ error: 'user_not_found' });
        }
        /* تأكد أن المستخدم ينتمي إلى الحساب */
        if (user.account_id !== req.accountId) {
            return res.status(403).json({ error: 'forbidden', message: 'غير مسموح' });
        }
        /* تحقق من أن المستخدم غير معطّل */
        if (user.disabled) {
            return res.status(403).json({ 
                error: 'user_disabled', 
                message: 'هذا الحساب معطّل. تواصل مع المدير.' 
            });
        }
        /* إذا كان للمستخدم كلمة سر، تحقق منها (تخطَّ عند الدخول التلقائي من حساب مسجل) */
        if (!autoLogin && user.password && user.password.length > 0) {
            var ok = bcrypt.compareSync(password, user.password);
            if (!ok) {
                return res.status(401).json({ error: 'invalid_password', message: 'كلمة السر غير صحيحة' });
            }
        }

        var token = signUserToken(user, req.accountId);
        setCookie(res, 'user_token', token, 30);

        res.json({ ok: true, user: { id: user.id, name: user.name } });
    } catch (err) {
        console.error('User login error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* حذف مستخدم */
app.delete('/api/users/:userId', accountAuthRequired, async function(req, res) {
    try {
        var userId = parseInt(req.params.userId, 10);

        var user = await db.findUserById(userId);
        if (!user) {
            return res.status(404).json({ error: 'user_not_found' });
        }
        if (user.account_id !== req.accountId) {
            return res.status(403).json({ error: 'forbidden' });
        }

        await db.deleteUser(userId);
        delete aiChats[userId];
        res.json({ ok: true });
    } catch (err) {
        console.error('Delete user error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   بيانات المستخدم (بعد الدخول)
   ============================================================ */

/* جلب بيانات المستخدم الحالي */
app.get('/api/me', userAuthRequired, async function(req, res) {
    try {
        var baseId = req.baseUserId || req.userId;
        var sessId = sessionUid(req);
        var user = await db.findUserById(baseId);
        if (!user || user.disabled) {
            res.clearCookie('user_token');
            return res.status(401).json({ error: user ? 'user_disabled' : 'not_found' });
        }

        var baseData = (await db.getUserData(baseId)) || {};
        var profData = sessId !== baseId ? ((await db.getUserData(sessId)) || {}) : baseData;

        var subjects = [];
        var homework = [];
        try { subjects = JSON.parse(profData.subjects || '[]'); } catch (e) { subjects = []; }
        try { homework = JSON.parse(profData.homework || '[]'); } catch (e) { homework = []; }
        /* جلسة فارغة: نرجع مواد المستخدم الأصلي (لأن جدول الأوقات ثابت ويحتاج أسماء المواد) لكن بلا أوراق */
        if (sessId !== baseId && (!Array.isArray(subjects) || subjects.length === 0)) {
            var baseSubjectsSrc = [];
            try { baseSubjectsSrc = JSON.parse(baseData.subjects || '[]'); } catch (e) { baseSubjectsSrc = []; }
            subjects = (Array.isArray(baseSubjectsSrc) ? baseSubjectsSrc : []).map(function (s) {
                var copy = JSON.parse(JSON.stringify(s || {}));
                if (Array.isArray(copy.sections)) {
                    copy.sections = copy.sections.map(function (sec) {
                        sec = sec || {};
                        sec.items = [];
                        return sec;
                    });
                }
                copy.items = [];
                return copy;
            });
        }
        /* الثابت بين الجلسات من المستخدم الأصلي */
        var timetable = parseJsonField(baseData.timetable, {});
        var preparation = parseJsonField(baseData.preparation, {});
        var prepChecked = parseJsonField(baseData.prep_checked, { date: null, checked: {} });
        /* المتغير من ملف الجلسة + الإضافات الثابتة من الأصل */
        var extras = parseJsonField(profData.extras, {});
        var baseExtras = parseJsonField(baseData.extras, {});
        ['theme', 'tutoringAttendance', 'holidays', 'notifications', 'tutorial', 'p15'].forEach(function (key) {
            if (baseExtras[key] !== undefined) extras[key] = baseExtras[key];
        });
        res.json({
            user: {
                id: sessId,
                baseId: baseId,
                scope: req.scope || 'control',
                sessionTerm: req.term || 1,
                sessionKey: req.scopeKey || ((req.scope || 'control') + ':' + (req.term || 1)),
                displayName: user.name,
                name: user.name,
                avatar: user.avatar || '',
                grade: user.grade || '',
                term: user.term || '',
                examType: user.exam_type || '',
                schoolYear: user.school_year || '',
                subjects: subjects,
                timetable: timetable,
                homework: homework,
                preparation: preparation,
                prepChecked: prepChecked,
                extras: extras,
                lang: baseData.lang || 'ar',
                darkMode: !!baseData.dark_mode
            }
        });
    } catch (err) {
        console.error('Me error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* حفظ بيانات المستخدم الحالي */
app.put('/api/me', userAuthRequired, async function(req, res) {
    try {
        var body = req.body || {};
        var baseId = req.baseUserId || req.userId;
        var sessId = sessionUid(req);
        var isSame = sessId === baseId;

        if (body.avatar != null || body.grade != null || body.term != null ||
            body.examType != null || body.schoolYear != null) {
            await db.updateUserProfile(baseId, {
                avatar: body.avatar,
                grade: body.grade,
                term: body.term,
                examType: body.examType,
                schoolYear: body.schoolYear
            });
        }

        var baseData = (await db.getUserData(baseId)) || {};
        var profData = isSame ? baseData : ((await db.getUserData(sessId)) || {});

        /* المتغير لكل جلسة: المواد والواجبات والإضافات → ملف الجلسة */
        var subjects = body.subjects != null ? body.subjects : null;
        var homework = body.homework != null ? body.homework : null;
        var extras = body.extras != null ? body.extras : null;
        if (subjects == null) { try { subjects = JSON.parse(profData.subjects || '[]'); } catch (e) { subjects = []; } }
        if (homework == null) { try { homework = JSON.parse(profData.homework || '[]'); } catch (e) { homework = []; } }
        if (extras == null) extras = parseJsonField(profData.extras, {});

        /* الثابت بين الجلسات: الجدول والتحضير واللغة والوضع الليلي → المستخدم الأصلي */
        var timetable = body.timetable != null ? body.timetable : null;
        var preparation = body.preparation != null ? body.preparation : null;
        var prepChecked = body.prepChecked != null ? body.prepChecked : null;
        if (timetable == null) timetable = parseJsonField(baseData.timetable, {});
        if (preparation == null) preparation = parseJsonField(baseData.preparation, {});
        if (prepChecked == null) prepChecked = parseJsonField(baseData.prep_checked, { date: null, checked: {} });
        var lang = body.lang != null ? body.lang : (baseData.lang || 'ar');
        var darkMode = body.darkMode != null ? body.darkMode : !!baseData.dark_mode;

        if (!isSame) {
            await db.saveUserData(sessId, {
                subjects: subjects,
                timetable: parseJsonField(profData.timetable, {}),
                homework: homework,
                preparation: parseJsonField(profData.preparation, {}),
                prepChecked: parseJsonField(profData.prep_checked, { date: null, checked: {} }),
                extras: extras,
                lang: profData.lang || 'ar',
                darkMode: !!profData.dark_mode
            });
        }

        var baseExtras = parseJsonField(baseData.extras, {});
        if (extras && typeof extras === 'object') {
            ['theme', 'tutoringAttendance', 'holidays', 'notifications', 'tutorial', 'p15'].forEach(function (key) {
                if (extras[key] !== undefined) baseExtras[key] = extras[key];
            });
        }
        var baseSubjects = [];
        var baseHomework = [];
        if (isSame) {
            baseSubjects = subjects;
            baseHomework = homework;
        } else {
            try { baseSubjects = JSON.parse(baseData.subjects || '[]'); } catch (e) { baseSubjects = []; }
            try { baseHomework = JSON.parse(baseData.homework || '[]'); } catch (e) { baseHomework = []; }
        }
        await db.saveUserData(baseId, {
            subjects: baseSubjects,
            timetable: timetable,
            homework: baseHomework,
            preparation: preparation,
            prepChecked: prepChecked,
            extras: baseExtras,
            lang: lang,
            darkMode: darkMode
        });

        res.json({ ok: true, savedAt: new Date().toISOString() });
    } catch (err) {
        console.error('Save error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});
/* ============================================================
   نسخ إعدادات من مستخدم
   ============================================================ */
app.post('/api/users/copy', accountAuthRequired, async function(req, res) {
    try {
        var sourceUserId = parseInt(req.body.sourceUserId, 10);
        var targetName = (req.body.targetName || '').trim();
        var targetPassword = (req.body.targetPassword || '').trim();

        if (!sourceUserId || !targetName) {
            return res.status(400).json({ error: 'missing_fields', message: 'املأ كل الحقول' });
        }

        /* تحقق أن المستخدم المصدر ينتمي إلى هذا الحساب */
        var sourceUser = await db.findUserById(sourceUserId);
        if (!sourceUser || sourceUser.account_id !== req.accountId) {
            return res.status(403).json({ error: 'forbidden', message: 'المستخدم المصدر غير موجود' });
        }

        /* تحقق أن الاسم غير موجود */
        var existing = await db.findUserByName(req.accountId, targetName);
        if (existing) {
            return res.status(409).json({ error: 'name_taken', message: 'يوجد مستخدم بهذا الاسم' });
        }

        /* إنشاء المستخدم الجديد */
        var hashed = targetPassword ? bcrypt.hashSync(targetPassword, 10) : '';
        var newUserId = await db.createUser(req.accountId, targetName, hashed);

        /* نسخ الإعدادات */
        await db.copyUserSettings(sourceUserId, newUserId);

        res.json({ ok: true, userId: newUserId, name: targetName });
    } catch (err) {
        console.error('Copy user error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* ============================================================
   دروس خصوصية (التدارك)
   ============================================================ */

/* جلب كل الجلسات */
app.get('/api/tutoring', userAuthRequired, async function(req, res) {
    try {
        var sessions = await db.getTutoringSessions(req.userId);
        res.json({ sessions: sessions });
    } catch (err) {
        console.error('Get tutoring error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* إنشاء جلسة جديدة */
app.post('/api/tutoring', userAuthRequired, async function(req, res) {
    try {
        var body = req.body || {};
        if (!body.subjectId || !body.name || !body.startDate || !body.endDate) {
            return res.status(400).json({ error: 'missing_fields', message: 'املأ كل الحقول المطلوبة' });
        }
        var id = await db.createTutoringSession(req.userId, {
            subjectId: body.subjectId,
            name: body.name,
            scheduleType: body.scheduleType || 'weekly',
            weekDay: body.weekDay || '',
            intervalDays: body.intervalDays || 7,
            startDate: body.startDate,
            endDate: body.endDate,
            timeStart: body.timeStart || '',
            timeEnd: body.timeEnd || '',
            room: body.room || '',
            addToTimetable: body.addToTimetable
        });
        res.json({ ok: true, id: id });
    } catch (err) {
        console.error('Create tutoring error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* تحديث جلسة */
app.put('/api/tutoring/:id', userAuthRequired, async function(req, res) {
    try {
        var sessionId = parseInt(req.params.id, 10);
        var existing = await db.getTutoringSessionById(sessionId, req.userId);
        if (!existing) {
            return res.status(404).json({ error: 'not_found' });
        }
        var body = req.body || {};
        await db.updateTutoringSession(sessionId, req.userId, {
            subjectId: body.subjectId,
            name: body.name,
            scheduleType: body.scheduleType,
            weekDay: body.weekDay,
            intervalDays: body.intervalDays,
            startDate: body.startDate,
            endDate: body.endDate,
            timeStart: body.timeStart,
            timeEnd: body.timeEnd,
            room: body.room,
            addToTimetable: body.addToTimetable
        });
        res.json({ ok: true });
    } catch (err) {
        console.error('Update tutoring error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* حذف جلسة */
app.delete('/api/tutoring/:id', userAuthRequired, async function(req, res) {
    try {
        var sessionId = parseInt(req.params.id, 10);
        await db.deleteTutoringSession(sessionId, req.userId);
        res.json({ ok: true });
    } catch (err) {
        console.error('Delete tutoring error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* جلب تمارين جلسة */
app.get('/api/tutoring/:id/items', userAuthRequired, async function(req, res) {
    try {
        var sessionId = parseInt(req.params.id, 10);
        /* تحقق أن الجلسة للمستخدم */
        var existing = await db.getTutoringSessionById(sessionId, req.userId);
        if (!existing) {
            return res.status(404).json({ error: 'not_found' });
        }
        var items = await db.getTutoringItems(sessionId);
        res.json({ items: items });
    } catch (err) {
        console.error('Get tutoring items error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* إضافة تمرين */
app.post('/api/tutoring/:id/items', userAuthRequired, async function(req, res) {
    try {
        var sessionId = parseInt(req.params.id, 10);
        var existing = await db.getTutoringSessionById(sessionId, req.userId);
        if (!existing) {
            return res.status(404).json({ error: 'not_found' });
        }
        var body = req.body || {};
        if (!body.sessionDate || !body.label) {
            return res.status(400).json({ error: 'missing_fields' });
        }
        var id = await db.createTutoringItem(sessionId, {
            sessionDate: body.sessionDate,
            label: body.label,
            checked: body.checked,
            note: body.note || ''
        });
        res.json({ ok: true, id: id });
    } catch (err) {
        console.error('Create tutoring item error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* تحديث تمرين */
app.put('/api/tutoring/items/:itemId', userAuthRequired, async function(req, res) {
    try {
        var itemId = parseInt(req.params.itemId, 10);
        var body = req.body || {};
        var updated = await db.updateTutoringItem(itemId, req.userId, {
            label: body.label,
            checked: body.checked,
            note: body.note
        });
        if (!updated) {
            return res.status(404).json({ 
                error: 'not_found', 
                message: 'العنصر غير موجود أو لا يخصك' 
            });
        }
        res.json({ ok: true });
    } catch (err) {
        console.error('Update tutoring item error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* حذف تمرين */
app.delete('/api/tutoring/items/:itemId', userAuthRequired, async function(req, res) {
    try {
        var itemId = parseInt(req.params.itemId, 10);
        var deleted = await db.deleteTutoringItem(itemId, req.userId);
        if (!deleted) {
            return res.status(404).json({ 
                error: 'not_found', 
                message: 'العنصر غير موجود أو لا يخصك' 
            });
        }
        res.json({ ok: true });
    } catch (err) {
        console.error('Delete tutoring item error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});
/* ============================================================
   المساعد الذكي — مزوّدات متعددة
   Gemini (GEMINI_API_KEY) ← Groq (GROQ_API_KEY) ← Cloudflare
   ============================================================ */

var OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
var OPENROUTER_MODELS = [
    process.env.OPENROUTER_MODEL || 'z-ai/glm-5.3:free',
    'google/gemma-4-31b-it:free',
    'nvidia/nemotron-3.5-lightning:free',
    'nvidia/nemotron-3-ultra-550b-a55b:free'
].filter(function(m, i, a) { return m && a.indexOf(m) === i; });

var GEMINI_API_KEY = process.env.GEMINI_API_KEY;
var GEMINI_MODELS = [
    process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3.8-flash',
    'gemini-4-hydrogen'
].filter(function(m, i, a) { return m && a.indexOf(m) === i; });

var GROQ_API_KEY = process.env.GROQ_API_KEY;
var GROQ_MODELS = [
    process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
    'openai/gpt-oss-20b',
    'qwen/qwen3.8-27b'
].filter(function(m, i, a) { return m && a.indexOf(m) === i; });

var CF_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
var CF_EMAIL = process.env.CLOUDFLARE_EMAIL;
var CF_API_KEY = process.env.CLOUDFLARE_API_KEY;

var CF_MODELS = [
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    '@cf/meta/llama-3.1-8b-instruct',
    '@cf/meta/llama-3.2-3b-instruct'
];

var AI_PROVIDERS = [];
if (OPENROUTER_API_KEY) AI_PROVIDERS.push('openrouter');
if (GEMINI_API_KEY) AI_PROVIDERS.push('gemini');
if (GROQ_API_KEY) AI_PROVIDERS.push('groq');
if (CF_ACCOUNT_ID && CF_EMAIL && CF_API_KEY) AI_PROVIDERS.push('cloudflare');
var AI_ENABLED = AI_PROVIDERS.length > 0;

if (AI_ENABLED) {
    console.log('✓ AI: المزوّدات المفعّلة: ' + AI_PROVIDERS.join('، '));
} else {
    console.log('⚠️ AI: لا توجد مفاتيح (GEMINI_API_KEY أو GROQ_API_KEY أو Cloudflare)');
}

/* — OpenRouter: OpenAI-compatible chat/completions (موديلات :free) — */
async function askOpenRouter(systemPrompt, history) {
    var messages = [{ role: 'system', content: systemPrompt }].concat(history.map(function(m) {
        return { role: m.role === 'user' ? 'user' : 'assistant', content: m.content };
    }));
    for (var i = 0; i < OPENROUTER_MODELS.length; i++) {
        var model = OPENROUTER_MODELS[i];
        try {
            var r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Authorization': 'Bearer ' + OPENROUTER_API_KEY,
                    'Content-Type': 'application/json',
                    'HTTP-Referer': 'https://studyportal-78tv.onrender.com',
                    'X-Title': 'Study Portal'
                },
                body: JSON.stringify({ model: model, messages: messages, max_tokens: 600, temperature: 0.5 })
            });
            var data = await r.json().catch(function() { return {}; });
            if (r.ok && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) {
                console.log('✓ OpenRouter نجح:', model);
                return { text: String(data.choices[0].message.content).trim(), model: model };
            }
            console.warn('⚠️ فشل OpenRouter', model, ':', (data.error && data.error.message) || ('HTTP ' + r.status));
        } catch (e) {
            console.warn('⚠️ استثناء OpenRouter', model, ':', e.message);
        }
    }
    return null;
}

/* — Gemini (Google AI Studio): generateContent — */
async function askGemini(systemPrompt, history) {
    var contents = history.map(function(m) {
        return {
            role: m.role === 'user' ? 'user' : 'model',
            parts: [{ text: m.content }]
        };
    });
    for (var i = 0; i < GEMINI_MODELS.length; i++) {
        var model = GEMINI_MODELS[i];
        try {
            var r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
                method: 'POST',
                headers: { 'x-goog-api-key': GEMINI_API_KEY, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    systemInstruction: { parts: [{ text: systemPrompt }] },
                    contents: contents,
                    generationConfig: { temperature: 0.5, maxOutputTokens: 600 }
                })
            });
            var data = await r.json().catch(function() { return {}; });
            if (r.ok) {
                var parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
                var text = parts.map(function(p) { return p.text || ''; }).join('').trim();
                if (text) { console.log('✓ Gemini نجح:', model); return { text: text, model: model }; }
            }
            console.warn('⚠️ فشل Gemini', model, ':', (data.error && data.error.message) || ('HTTP ' + r.status));
        } catch (e) {
            console.warn('⚠️ استثناء Gemini', model, ':', e.message);
        }
    }
    return null;
}

/* — Groq: OpenAI-compatible chat/completions — */
async function askGroq(systemPrompt, history) {
    var messages = [{ role: 'system', content: systemPrompt }].concat(history.map(function(m) {
        return { role: m.role === 'user' ? 'user' : 'assistant', content: m.content };
    }));
    for (var i = 0; i < GROQ_MODELS.length; i++) {
        var model = GROQ_MODELS[i];
        try {
            var r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
                method: 'POST',
                headers: { 'Authorization': 'Bearer ' + GROQ_API_KEY, 'Content-Type': 'application/json' },
                body: JSON.stringify({ model: model, messages: messages, max_tokens: 600, temperature: 0.5 })
            });
            var data = await r.json().catch(function() { return {}; });
            if (r.ok && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) {
                console.log('✓ Groq نجح:', model);
                return { text: data.choices[0].message.content.trim(), model: model };
            }
            console.warn('⚠️ فشل Groq', model, ':', (data.error && data.error.message) || ('HTTP ' + r.status));
        } catch (e) {
            console.warn('⚠️ استثناء Groq', model, ':', e.message);
        }
    }
    return null;
}

/* — Cloudflare Workers AI (احتياطي) — */
async function askCloudflare(systemPrompt, history) {
    var messages = [{ role: 'system', content: systemPrompt }].concat(history.map(function(m) {
        return { role: m.role === 'user' ? 'user' : 'assistant', content: m.content };
    }));
    for (var i = 0; i < CF_MODELS.length; i++) {
        var model = CF_MODELS[i];
        try {
            var r = await fetch('https://api.cloudflare.com/client/v4/accounts/' + CF_ACCOUNT_ID + '/ai/run/' + model, {
                method: 'POST',
                headers: { 'X-Auth-Email': CF_EMAIL, 'X-Auth-Key': CF_API_KEY, 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages: messages, max_tokens: 600, temperature: 0.5 })
            });
            var data = await r.json().catch(function() { return {}; });
            if (r.ok && data.result && data.result.response) {
                console.log('✓ Cloudflare نجح:', model);
                return { text: data.result.response, model: model };
            }
            console.warn('⚠️ فشل Cloudflare', model, ':', (data.errors && data.errors[0] && data.errors[0].message) || ('HTTP ' + r.status));
        } catch (e) {
            console.warn('⚠️ استثناء Cloudflare', model, ':', e.message);
        }
    }
    return null;
}

async function askAI(systemPrompt, history) {
    for (var i = 0; i < AI_PROVIDERS.length; i++) {
        var p = AI_PROVIDERS[i];
        var out = null;
        if (p === 'openrouter') out = await askOpenRouter(systemPrompt, history);
        else if (p === 'gemini') out = await askGemini(systemPrompt, history);
        else if (p === 'groq') out = await askGroq(systemPrompt, history);
        else if (p === 'cloudflare') out = await askCloudflare(systemPrompt, history);
        if (out) return { text: out.text, provider: p, model: out.model };
    }
    return null;
}

var aiChats = {};
var AI_CHAT_TTL = 30 * 60 * 1000;

setInterval(function() {
    var now = Date.now();
    var cleaned = 0;
    Object.keys(aiChats).forEach(function(uid) {
        if (aiChats[uid].expiresAt < now) { delete aiChats[uid]; cleaned++; }
    });
    if (cleaned > 0) console.log('🧹 AI: ' + cleaned + ' محادثة');
}, 5 * 60 * 1000);

function getAIChat(userId) {
    if (!aiChats[userId]) {
        aiChats[userId] = { messages: [], expiresAt: Date.now() + AI_CHAT_TTL };
    } else {
        aiChats[userId].expiresAt = Date.now() + AI_CHAT_TTL;
    }
    return aiChats[userId];
}

app.post('/api/ai/chat', userAuthRequired, async function(req, res) {
    try {
        if (!AI_ENABLED) {
            return res.status(503).json({
                ok: false,
                error: 'ai_not_configured',
                message: 'المساعد غير مُفعّل.'
            });
        }

        var message = (req.body.message || '').trim();
        if (!message) {
            return res.status(400).json({ ok: false, error: 'empty_message' });
        }
        if (message.length > 2000) {
            return res.status(400).json({ ok: false, error: 'too_long' });
        }

        var chat = getAIChat(req.userId);
        chat.messages.push({ role: 'user', content: message, timestamp: Date.now() });

        /* بناء سياق الطالب: نقاط، مواد، واجبات، امتحانات، ملاحظات */
        var ctx = '';
        try {
            var ud = (await db.getUserData(req.userId)) || {};
            var subjects = parseJsonField(ud.subjects, []);
            var homework = parseJsonField(ud.homework, []);
            var extras = parseJsonField(ud.extras, {});
            var stats = await db.getUserStats(req.userId);
            var lines = [];
            if (stats) {
                lines.push('النقاط: ' + (stats.points != null ? stats.points : 0));
            }
            if (Array.isArray(subjects) && subjects.length) {
                lines.push('المواد: ' + subjects.map(function(s) {
                    var nm = s.name || {};
                    return nm.ar || nm.fr || nm.en || '';
                }).filter(Boolean).join('، '));
            }
            if (Array.isArray(homework) && homework.length) {
                var hwUp = homework.filter(function(h) { return !h.done; }).slice(0, 12);
                if (hwUp.length) {
                    lines.push('واجبات غير منجزة: ' + hwUp.map(function(h) {
                        return (h.title || '') + (h.due ? ' (تسليم ' + h.due + ')' : '');
                    }).join(' | '));
                }
            }
            if (extras && Array.isArray(extras.exams) && extras.exams.length) {
                lines.push('امتحانات: ' + extras.exams.slice(0, 8).map(function(e) {
                    return (e.subjectName || e.title || '') + (e.date ? ' ' + e.date : '');
                }).join(' | '));
            }
            if (extras && Array.isArray(extras.notes) && extras.notes.length) {
                lines.push('ملاحظات: ' + extras.notes.slice(0, 10).map(function(n) {
                    return (n.title || '') + ': ' + String(n.content || '').slice(0, 80);
                }).join(' | '));
            }
            if (lines.length) ctx = ' معلومات الطالب: ' + lines.join('. ') + '.';
        } catch (e) {
            console.error('AI context error:', e.message);
        }

        var systemPrompt = 
            'أنت مساعد دراسي للطالب ' + (req.userName || '') + 
            ' (السنة الثانية ثانوي علوم). أجب بالعربية مباشرة.' + ctx +
            ' للأسئلة العادية: 3-5 أسطر موجزة. لخطة المراجعة أو القوائم: نقاط مرقمة قصيرة (حتى 10 أسطر).' +
            ' عند تحليل الأداء استخدم النقاط والواجبات والامتحانات، وعند خطة المراجعة رتّب حسب الأقرب موعداً،' +
            ' وعند تلخيص الملاحظات لخّصها في نقاط، وعند توليد الأسئلة ولّد 5 أسئلة من المواد مع إجابات قصيرة.';

        var result = await askAI(systemPrompt, chat.messages.slice(-6));

        if (!result) {
            return res.status(503).json({
                ok: false,
                error: 'ai_unavailable',
                message: 'المساعد مشغول. حاول بعد دقيقة.'
            });
        }

        var aiText = result.text || 'عذرًا، لم أستطع الإجابة.';
        var usedModel = result.provider + ':' + result.model;

        chat.messages.push({ role: 'model', content: aiText, timestamp: Date.now() });

        res.json({
            ok: true,
            reply: aiText,
            model: usedModel,
            provider: result.provider,
            expiresAt: chat.expiresAt
        });
    } catch (err) {
        console.error('❌ AI exception:', err.message);
        res.status(500).json({
            ok: false,
            error: 'ai_error',
            message: 'المساعد مشغول.'
        });
    }
});

/* تحويل أمر المستخدم إلى إجراء داخل التطبيق (JSON) */
app.post('/api/ai/action', userAuthRequired, async function(req, res) {
    try {
        if (!AI_ENABLED) return res.json({ ok: false, error: 'ai_not_configured' });
        var message = String((req.body && req.body.message) || '').trim();
        if (!message) return res.status(400).json({ ok: false, error: 'empty_message' });
        if (message.length > 600) return res.json({ ok: false, error: 'too_long' });
        var systemPrompt =
            'أنت محوّل أوامر لتطبيق Study Portal. حوّل طلب المستخدم إلى JSON فقط بدون شرح أو أسطر برمجية.' +
            ' الشكل: {"action":"اسم", "params":{...}}.' +
            ' الأوامر المتاحة:' +
            ' open_tab {tab: checklist|timetable|homework|stats|results|progress|store|reports|tutoring|preparation|fards|series|notes|calculator|social},' +
            ' add_homework {subject,title,due,details,priority},' +
            ' add_note {subject,title,content},' +
            ' add_series {subject,title,count},' +
            ' add_subject {name},' +
            ' add_item {subject,text},' +
            ' toggle_item {subject,text},' +
            ' delete_note {title}, delete_series {title}, delete_homework {title},' +
            ' complete_homework {title},' +
            ' add_result {subject,score,max,examType: control1|control2|synthesis,date},' +
            ' add_fard {subject,date,examType: control1|control2|synthesis,timeStart,timeEnd},' +
            ' toggle_dark {value: true|false},' +
            ' set_language {lang: ar|fr|en}.' +
            ' التواريخ بصيغة YYYY-MM-DD. إذا لم يكن الطلب أمراً للتطبيق أعد {"action":"none"}.';
        var out = await askAI(systemPrompt, [{ role: 'user', content: message }]);
        if (!out) return res.json({ ok: false, error: 'ai_unavailable' });
        var m = String(out.text || '').match(/\{[\s\S]*\}/);
        if (!m) return res.json({ ok: false, error: 'no_action' });
        var parsed = null;
        try { parsed = JSON.parse(m[0]); } catch (e) { parsed = null; }
        if (!parsed || !parsed.action || parsed.action === 'none') return res.json({ ok: false, error: 'no_action' });
        res.json({ ok: true, action: parsed.action, params: parsed.params || {} });
    } catch (err) {
        console.error('AI action error:', err.message);
        res.json({ ok: false, error: 'ai_error' });
    }
});

app.get('/api/ai/chat', userAuthRequired, async function(req, res) {
    try {
        var chat = aiChats[req.userId] || { messages: [], expiresAt: 0 };
        res.json({
            ok: true,
            messages: chat.messages.map(function(m) {
                return { role: m.role, content: m.content, timestamp: m.timestamp };
            }),
            remainingMs: Math.max(0, chat.expiresAt - Date.now())
        });
    } catch (err) {
        res.status(500).json({ ok: false, error: 'server_error' });
    }
});

app.delete('/api/ai/chat', userAuthRequired, async function(req, res) {
    try {
        delete aiChats[req.userId];
        res.json({ ok: true });
    } catch (err) {
        res.status(500).json({ ok: false, error: 'server_error' });
    }
});

app.get('/api/ai/status', userAuthRequired, async function(req, res) {
    res.json({
        ok: true,
        enabled: AI_ENABLED,
        provider: AI_PROVIDERS[0] || null,
        providers: AI_PROVIDERS,
        hasChat: !!aiChats[req.userId]
    });
});
/* ============================================================
   خدمة الواجهة
   ============================================================ */
/* ============================================================
   تحديث بيانات المستخدم (الاسم / كلمة السر)
   ============================================================ */

/* تحديث الاسم */
app.put('/api/me/name', userAuthRequired, async function(req, res) {
    try {
        var newName = (req.body.name || '').trim();
        if (!newName || newName.length < 2) {
            return res.status(400).json({ error: 'invalid_name', message: 'الاسم قصير جدا' });
        }
        
        /* تحقق أن الاسم غير موجود في نفس الحساب */
        var existing = await db.findUserByName(req.accountId, newName);
        if (existing && existing.id !== req.userId) {
            return res.status(409).json({ error: 'name_taken', message: 'يوجد مستخدم بهذا الاسم' });
        }
        
        await db.updateUserName(req.userId, newName);
        res.json({ ok: true, name: newName });
    } catch (err) {
        console.error('Update name error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* تغيير كلمة السر - يتطلب القديمة */
app.put('/api/me/password', userAuthRequired, async function(req, res) {
    try {
        var oldPassword = (req.body.oldPassword || '').trim();
        var newPassword = (req.body.newPassword || '').trim();
        
        if (!newPassword || newPassword.length < 4) {
            return res.status(400).json({ error: 'short_password', message: 'كلمة السر قصيرة (4 أحرف على الأقل)' });
        }
        
        /* جلب المستخدم مع كلمة السر */
        var user = await db.getUserWithPassword(req.userId);
        if (!user) {
            return res.status(404).json({ error: 'not_found' });
        }
        
        /* إذا كان للمستخدم كلمة سر حالية، تحقق من القديمة */
        if (user.password && user.password.length > 0) {
            if (!oldPassword) {
                return res.status(400).json({ error: 'old_required', message: 'أدخل كلمة السر القديمة' });
            }
            var ok = bcrypt.compareSync(oldPassword, user.password);
            if (!ok) {
                return res.status(401).json({ error: 'wrong_old', message: 'كلمة السر القديمة غير صحيحة' });
            }
        }
        
        /* تحديث */
        var hashed = bcrypt.hashSync(newPassword, 10);
        await db.updateUserPassword(req.userId, hashed);
        
        res.json({ ok: true });
    } catch (err) {
        console.error('Update password error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});
/* ============================================================
   نظام التقدم اليومي والنقاط والـ Streak
   ============================================================ */

/* جلب حالة Streak الحالية */
app.get('/api/stats', userAuthRequired, async function(req, res) {
    try {
        var stats = await db.getUserStats(req.userId);
        var recent = await db.getRecentProgress(req.userId, 30);
        
        var today = new Date();
        today.setHours(0, 0, 0, 0);
        var todayStr = today.getFullYear() + '-' + 
                       String(today.getMonth() + 1).padStart(2, '0') + '-' + 
                       String(today.getDate()).padStart(2, '0');
        
        /* 🆕 احسب الـ Streak من قاعدة البيانات مباشرة */
        var consecutiveCheck = await db.getConsecutiveDays(req.userId, todayStr, 365);
        
        var metDaysCheck = {};
        consecutiveCheck.forEach(function(d) {
            var dayStr = typeof d === 'string' ? d.slice(0, 10) : '';
            if (dayStr) metDaysCheck[dayStr] = true;
        });
        
        var currentStreak = 0;
        var checkDate = new Date(today);
        var triedToday = false;
        
        while (true) {
            var checkStr = checkDate.getFullYear() + '-' + 
                          String(checkDate.getMonth() + 1).padStart(2, '0') + '-' + 
                          String(checkDate.getDate()).padStart(2, '0');
            
            if (metDaysCheck[checkStr]) {
                currentStreak++;
                checkDate.setDate(checkDate.getDate() - 1);
                triedToday = true;
            } else {
                if (!triedToday) {
                    triedToday = true;
                    checkDate.setDate(checkDate.getDate() - 1);
                    continue;
                }
                break;
            }
            
            if (currentStreak > 1000) break;
        }
        
        /* احصل على آخر يوم حقق فيه الهدف */
        var lastCompletedDay = stats.last_completed_day;
        
        /* 🆕 إذا كان Streak المخزّن ≠ الحقيقي، حدّثه */
        if ((stats.current_streak || 0) !== currentStreak) {
            var newLongest = Math.max(stats.longest_streak || 0, currentStreak);
            await db.saveUserStats(req.userId, {
                points: stats.points || 0,
                currentStreak: currentStreak,
                longestStreak: newLongest,
                lastCompletedDay: stats.last_completed_day,
                repairCost: stats.repair_cost || 20,
                repairCount: stats.repair_count || 0,
                lastRepairDay: stats.last_repair_day
            });
            stats.current_streak = currentStreak;
            stats.longest_streak = newLongest;
            console.log('🔄 Streak محدّث →', currentStreak);
        }
        
        /* هل اليوم محقق؟ */
        var todayProgress = await db.getDailyProgress(req.userId, todayStr);
        
                /* احسب الأيام الفائتة — استعلام مباشر من DB */
        var missedDays = [];
        var repairCostTotal = 0;
        var repairCost = stats.repair_cost || 20;
        
        try {
            var missedResult = await db.pool.query(`
                SELECT TO_CHAR(day, 'YYYY-MM-DD') AS day_str
                FROM daily_progress
                WHERE user_id = $1 
                  AND day < CURRENT_DATE
                  AND goal_met = 0
                  AND current_value > 0
                ORDER BY day ASC
            `, [req.userId]);
            missedDays = missedResult.rows.map(function(r) { return r.day_str; });
        } catch (e) {
            console.error('missedDays query error:', e.message);
            missedDays = [];
        }
        
        if (missedDays.length > 0) {
            var cost = repairCost;
            for (var i = 0; i < missedDays.length; i++) {
                repairCostTotal += cost;
                cost += 10;
            }
        }
      
        
        res.json({
            ok: true,
            points: stats.points || 0,
            currentStreak: currentStreak,
            longestStreak: stats.longest_streak || 0,
            lastCompletedDay: lastCompletedDay,
            repairCost: repairCost,
            repairCount: stats.repair_count || 0,
            todayStr: todayStr,
            todayProgress: todayProgress,
            missedDays: missedDays,
            repairCostTotal: repairCostTotal,
            recent: recent
        });
    } catch (err) {
        console.error('Get stats error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* Heatmap سنوي: أيام تحقيق الهدف في آخر 365 يوم */
app.get('/api/stats/heatmap', userAuthRequired, async function(req, res) {
    try {
        var days = await db.getConsecutiveDays(req.userId, new Date().toISOString().slice(0,10), 400);
        var out = [];
        (days || []).forEach(function(d) {
            var s = typeof d === 'string' ? d.slice(0, 10) : (d && d.day_str ? String(d.day_str).slice(0,10) : '');
            if (s) out.push(s);
        });
        res.json({ ok: true, days: out });
    } catch (err) {
        console.error('Heatmap error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* تعيين/تعديل الهدف اليومي */
app.post('/api/stats/goal', userAuthRequired, async function(req, res) {
    try {
        var goalType = req.body.goalType || 'papers';
        var goalValue = parseInt(req.body.goalValue, 10) || 5;
        
        if (goalValue < 1) goalValue = 1;
        if (goalValue > 100) goalValue = 100;
        
        var today = new Date();
        var todayStr = today.getFullYear() + '-' + 
                       String(today.getMonth() + 1).padStart(2, '0') + '-' + 
                       String(today.getDate()).padStart(2, '0');
        
        await db.upsertDailyProgress(req.userId, todayStr, {
            goalType: goalType,
            goalValue: goalValue
        });
        
        res.json({ ok: true, todayStr: todayStr });
    } catch (err) {
        console.error('Set goal error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* إضافة مهمة منجزة (+15 نقطة + زيادة العداد) */
app.post('/api/stats/complete-task', userAuthRequired, async function(req, res) {
    try {
        var delta = parseInt(req.body.delta, 10) || 1;

        /* مضاعف المكافآت النشط (إن وجد) */
        var boostMult = 1;
        if (delta > 0) {
            try {
                var rwCtx = await getRewards(req.userId);
                var rwNow = Date.now();
                var rwActive = (rwCtx.rewards.boosts || []).filter(function(b) { return b && b.expiresAt > rwNow; });
                rwActive.forEach(function(b) { if ((b.mult || 1) > boostMult) boostMult = b.mult; });
                if (rwActive.length !== (rwCtx.rewards.boosts || []).length) {
                    rwCtx.rewards.boosts = rwActive;
                    await saveRewards(req.userId, rwCtx.ud, rwCtx.extras, rwCtx.rewards);
                }
            } catch (e) {
                console.error('Reward boost error:', e.message);
                boostMult = 1;
            }
        }
        var pointsToAdd = delta * 15 * boostMult;
        
        var today = new Date();
        var todayStr = today.getFullYear() + '-' + 
                       String(today.getMonth() + 1).padStart(2, '0') + '-' + 
                       String(today.getDate()).padStart(2, '0');
        
        /* احصل على تقدم اليوم */
        var todayProgress = await db.getDailyProgress(req.userId, todayStr);
        
        if (!todayProgress) {
            /* إنشاء صف لليوم */
            await db.upsertDailyProgress(req.userId, todayStr, {
                goalType: 'papers',
                goalValue: 5,
                currentValue: delta
            });
            todayProgress = await db.getDailyProgress(req.userId, todayStr);
        } else {
            /* زيادة العداد */
            await db.incrementDailyProgress(req.userId, todayStr, delta);
            todayProgress = await db.getDailyProgress(req.userId, todayStr);
        }
        
        /* إضافة النقاط */
        await db.updateUserPoints(req.userId, pointsToAdd);
        
        /* هل تحقق الهدف؟ */
        var goalMetNow = todayProgress.current_value >= todayProgress.goal_value;
        var wasGoalMet = todayProgress.goal_met === 1;
        var bonusPoints = 0;
        var streakBonus = 0;
        
        if (goalMetNow && !wasGoalMet) {
            /* تحقق الهدف لأول مرة اليوم */
            bonusPoints = 20;
            await db.updateUserPoints(req.userId, bonusPoints);
            
            /* تحديث حالة الهدف */
            await db.upsertDailyProgress(req.userId, todayStr, {
                goalMet: true,
                completedAt: new Date().toISOString()
            });
            
            /* ═══════════════════════════════════════════════════
               تحديث Streak بشكل صحيح — احتساب كامل
               ═══════════════════════════════════════════════════ */
            
            var stats = await db.getUserStats(req.userId);
            
            /* اجلب كل الأيام المحققة (بما فيها اليوم) */
            var todayDate = new Date();
            todayDate.setHours(0, 0, 0, 0);
            var todayStr2 = todayDate.getFullYear() + '-' + 
                            String(todayDate.getMonth() + 1).padStart(2, '0') + '-' + 
                            String(todayDate.getDate()).padStart(2, '0');
            
            var allMetDays = await db.getConsecutiveDays(req.userId, todayStr2, 365);
            
            /* حوّل إلى كائن للبحث السريع */
            var metDaysMap = {};
            allMetDays.forEach(function(d) {
                var dayStr = typeof d === 'string' ? d.slice(0, 10) : '';
                if (dayStr) metDaysMap[dayStr] = true;
            });
            
            /* احسب الـ Streak الحقيقي */
            var newStreak = 0;
            var checkDate = new Date(todayDate);
            
            while (true) {
                var checkStr = checkDate.getFullYear() + '-' + 
                              String(checkDate.getMonth() + 1).padStart(2, '0') + '-' + 
                              String(checkDate.getDate()).padStart(2, '0');
                
                if (metDaysMap[checkStr]) {
                    newStreak++;
                    checkDate.setDate(checkDate.getDate() - 1);
                } else {
                    /* إذا لم يكن اليوم محققًا، ابدأ من أمس */
                    if (newStreak === 0 && checkStr === todayStr2) {
                        checkDate.setDate(checkDate.getDate() - 1);
                        continue;
                    }
                    break;
                }
                
                if (newStreak > 1000) break;
            }
            
            var longest = Math.max(stats.longest_streak || 0, newStreak);
            
            /* مكافأة 7 أيام متتالية */
            if (newStreak > 0 && newStreak % 7 === 0 && newStreak > (stats.current_streak || 0)) {
                streakBonus = 50;
                await db.updateUserPoints(req.userId, streakBonus);
            }
            
            console.log('✓ Streak محدّث:', newStreak);
            
            /* حفظ */
            var finalStats = await db.getUserStats(req.userId);
            await db.saveUserStats(req.userId, {
                points: finalStats.points,
                currentStreak: newStreak,
                longestStreak: longest,
                lastCompletedDay: todayStr2,
                repairCost: stats.repair_cost,
                repairCount: stats.repair_count,
                lastRepairDay: stats.last_repair_day
            });
        }
        
        var finalStats = await db.getUserStats(req.userId);
        
                /* افحص الشارات بعد كل مهمة */
        var newlyUnlockedBadges = [];
        try {
            newlyUnlockedBadges = await db.checkAndUnlockBadges(req.userId);
        } catch (e) {
            console.error('Badges check error:', e.message);
        }

        /* المرحلة 11: تحديث تقدم التحديات الاجتماعية النشطة */
        try {
            if (delta > 0) await socialBumpChallenges(req.userId, delta);
        } catch (e) {
            console.error('Social challenge bump error:', e.message);
        }
        
        res.json({
            ok: true,
            pointsAdded: pointsToAdd,
            boostMult: boostMult,
            bonusPoints: bonusPoints,
            streakBonus: streakBonus,
            totalPoints: finalStats.points,
            currentStreak: finalStats.current_streak,
            goalMet: goalMetNow,
            newBadges: newlyUnlockedBadges
        });
    } catch (err) {
        console.error('Complete task error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* ترميم الأيام الفائتة */
app.post('/api/stats/repair', userAuthRequired, async function(req, res) {
    try {
        var days = req.body.days || [];
        if (!Array.isArray(days) || days.length === 0) {
            return res.status(400).json({ error: 'no_days' });
        }
        
        var stats = await db.getUserStats(req.userId);
        var currentCost = stats.repair_cost || 20;
        var totalCost = 0;
        var cost = currentCost;
        
        for (var i = 0; i < days.length; i++) {
            totalCost += cost;
            cost += 10;
        }
        
        if (stats.points < totalCost) {
            return res.status(400).json({ 
                error: 'not_enough_points', 
                needed: totalCost,
                have: stats.points
            });
        }
        
        /* اخصم النقاط */
        await db.updateUserPoints(req.userId, -totalCost);
        
        /* ارجع الأيام الفائتة كـ "محققة" */
        for (var j = 0; j < days.length; j++) {
            await db.ensureDayMet(req.userId, days[j]);
        }
        
        /* ═══════════════════════════════════════════════════
           احتساب Streak بعد الترميم
           ═══════════════════════════════════════════════════ */
        
        var todayRepair = new Date();
        todayRepair.setHours(0, 0, 0, 0);
        var todayRepairStr = todayRepair.getFullYear() + '-' + 
                             String(todayRepair.getMonth() + 1).padStart(2, '0') + '-' + 
                             String(todayRepair.getDate()).padStart(2, '0');
        
        var consecutive = await db.getConsecutiveDays(req.userId, todayRepairStr, 365);
        
        var metDays = {};
        consecutive.forEach(function(d) {
            var dayStr = typeof d === 'string' ? d.slice(0, 10) : '';
            if (dayStr) metDays[dayStr] = true;
        });
        
        console.log('🔍 الأيام المحققة:', Object.keys(metDays).sort().reverse().slice(0, 10));
        
        var newStreak = 0;
        var checkDate = new Date(todayRepair);
        
        while (true) {
            var checkStr = checkDate.getFullYear() + '-' + 
                          String(checkDate.getMonth() + 1).padStart(2, '0') + '-' + 
                          String(checkDate.getDate()).padStart(2, '0');
            
            if (metDays[checkStr]) {
                newStreak++;
                checkDate.setDate(checkDate.getDate() - 1);
            } else {
                if (newStreak === 0 && checkStr === todayRepairStr) {
                    checkDate.setDate(checkDate.getDate() - 1);
                    continue;
                }
                break;
            }
            
            if (newStreak > 1000) break;
        }
        
        var longest = Math.max(stats.longest_streak || 0, newStreak);
        
        console.log('✓ Streak الجديد:', newStreak);
        
        /* أحدث يوم محقق */
        var sortedMetDays = Object.keys(metDays).sort().reverse();
        var latestMetDay = sortedMetDays[0] || stats.last_completed_day;
        
        /* حفظ */
        await db.saveUserStats(req.userId, {
            points: stats.points - totalCost,
            currentStreak: newStreak,
            longestStreak: longest,
            lastCompletedDay: latestMetDay,
            repairCost: cost,
            repairCount: (stats.repair_count || 0) + days.length,
            lastRepairDay: todayRepairStr
        });
        
        res.json({
            ok: true,
            costPaid: totalCost,
            newPoints: stats.points - totalCost,
            newStreak: newStreak,
            newRepairCost: cost
        });
    } catch (err) {
        console.error('Repair error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* إعادة تعيين سعر الترميم (دفع 100 نقطة) */
app.post('/api/stats/reset-repair-cost', userAuthRequired, async function(req, res) {
    try {
        var stats = await db.getUserStats(req.userId);
        
        if (stats.points < 100) {
            return res.status(400).json({ 
                error: 'not_enough_points',
                needed: 100,
                have: stats.points
            });
        }
        
        await db.updateUserPoints(req.userId, -100);
        
        var today = new Date();
        var todayStr = today.getFullYear() + '-' + 
                       String(today.getMonth() + 1).padStart(2, '0') + '-' + 
                       String(today.getDate()).padStart(2, '0');
        
        await db.saveUserStats(req.userId, {
            points: stats.points - 100,
            currentStreak: stats.current_streak,
            longestStreak: stats.longest_streak,
            lastCompletedDay: stats.last_completed_day,
            repairCost: 20,  /* إعادة الضبط */
            repairCount: 0,
            lastRepairDay: todayStr
        });
        
        res.json({
            ok: true,
            newPoints: stats.points - 100,
            newRepairCost: 20
        });
    } catch (err) {
        console.error('Reset repair cost error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* حفظ الهدف اليومي */
app.get('/api/stats/today', userAuthRequired, async function(req, res) {
    try {
        var today = new Date();
        var todayStr = today.getFullYear() + '-' + 
                       String(today.getMonth() + 1).padStart(2, '0') + '-' + 
                       String(today.getDate()).padStart(2, '0');
        
        var progress = await db.getDailyProgress(req.userId, todayStr);
        
        if (!progress) {
            /* إنشاء هدف افتراضي */
            await db.upsertDailyProgress(req.userId, todayStr, {
                goalType: 'papers',
                goalValue: 5,
                currentValue: 0
            });
            progress = await db.getDailyProgress(req.userId, todayStr);
        }
        
        res.json({ ok: true, progress: progress, todayStr: todayStr });
    } catch (err) {
        console.error('Get today error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});
/* ============================================================
   المكافآت (المرحلة 10): مستويات + صندوق يومي + متجر + مضاعفات
   تُخزَّن حالة المكافآت في user_data.extras.rewards (بدون جدول جديد)
   ============================================================ */

var REWARD_LEVELS = [0, 150, 400, 750, 1200, 1800, 2600, 3600, 4900, 6500];

var REWARD_SHOP = [
    { id: 'boost2_15', name: 'مضاعف ×2 (15 دقيقة)', desc: 'النقاط من كل مهمة تتضاعف ×2 لمدة 15 دقيقة', cost: 60, type: 'boost', mult: 2, minutes: 15, icon: 'fa-bolt' },
    { id: 'boost2_30', name: 'مضاعف ×2 (30 دقيقة)', desc: 'النقاط من كل مهمة تتضاعف ×2 لمدة 30 دقيقة', cost: 100, type: 'boost', mult: 2, minutes: 30, icon: 'fa-bolt' },
    { id: 'boost2_60', name: 'مضاعف ×2 (ساعة)', desc: 'النقاط من كل مهمة تتضاعف ×2 لمدة ساعة كاملة', cost: 180, type: 'boost', mult: 2, minutes: 60, icon: 'fa-bolt' },
    { id: 'boost2_180', name: 'مضاعف ×2 (3 ساعات)', desc: 'النقاط من كل مهمة تتضاعف ×2 لمدة 3 ساعات', cost: 420, type: 'boost', mult: 2, minutes: 180, icon: 'fa-bolt' },
    { id: 'boost3_15', name: 'مضاعف ×3 (15 دقيقة)', desc: 'النقاط من كل مهمة تتضاعف ×3 لمدة 15 دقيقة', cost: 180, type: 'boost', mult: 3, minutes: 15, icon: 'fa-fire-flame-curved' },
    { id: 'boost3_30', name: 'مضاعف ×3 (30 دقيقة)', desc: 'النقاط من كل مهمة تتضاعف ×3 لمدة 30 دقيقة', cost: 320, type: 'boost', mult: 3, minutes: 30, icon: 'fa-fire-flame-curved' },
    { id: 'boost3_60', name: 'مضاعف ×3 (ساعة)', desc: 'النقاط من كل مهمة تتضاعف ×3 لمدة ساعة', cost: 560, type: 'boost', mult: 3, minutes: 60, icon: 'fa-fire-flame-curved' },
    { id: 'boost4_20', name: 'مضاعف ×4 (20 دقيقة)', desc: 'النقاط من كل مهمة تتضاعف ×4 لمدة 20 دقيقة', cost: 420, type: 'boost', mult: 4, minutes: 20, icon: 'fa-rocket' },
    { id: 'boost5_10', name: 'مضاعف ×5 (10 دقائق)', desc: 'النقاط من كل مهمة تتضاعف ×5 لمدة 10 دقائق', cost: 360, type: 'boost', mult: 5, minutes: 10, icon: 'fa-rocket' },
    { id: 'repair_discount', name: 'تخفيض الترميم 10 نقاط', desc: 'ينخفض سعر ترميم الأيام الفائتة 10 نقاط (الحد الأدنى 10)', cost: 150, type: 'repair', amount: 10, icon: 'fa-wrench' },
    { id: 'repair_20', name: 'تخفيض الترميم 20 نقطة', desc: 'ينخفض سعر ترميم الأيام الفائتة 20 نقطة (الحد الأدنى 10)', cost: 280, type: 'repair', amount: 20, icon: 'fa-screwdriver-wrench' },
    { id: 'repair_35', name: 'تخفيض الترميم 35 نقطة', desc: 'ينخفض سعر ترميم الأيام الفائتة 35 نقطة (الحد الأدنى 10)', cost: 460, type: 'repair', amount: 35, icon: 'fa-screwdriver-wrench' },
    { id: 'mystery_box', name: 'صندوق مفاجآت', desc: 'صندوق إضافي: نقاط أو مضاعف عشوائي فوراً', cost: 200, type: 'box', box: 'normal', icon: 'fa-box-open' },
    { id: 'mega_box', name: 'صندوق ذهبي', desc: 'صندوق أقوى: حتى 100 نقطة أو مضاعف ×4 لمدة أطول', cost: 500, type: 'box', box: 'mega', icon: 'fa-treasure-chest' }
];

var REWARD_MEGA_BOX = [
    { type: 'points', amount: 50, weight: 30 },
    { type: 'points', amount: 75, weight: 25 },
    { type: 'points', amount: 100, weight: 15 },
    { type: 'boost', mult: 2, minutes: 60, weight: 15 },
    { type: 'boost', mult: 3, minutes: 30, weight: 10 },
    { type: 'boost', mult: 4, minutes: 20, weight: 5 }
];

function rewardPickBox(table) {
    var totalW = table.reduce(function(s, r) { return s + r.weight; }, 0);
    var roll = Math.random() * totalW;
    var picked = table[0];
    for (var i = 0; i < table.length; i++) {
        roll -= table[i].weight;
        if (roll <= 0) { picked = table[i]; break; }
    }
    return picked;
}

var REWARD_BOX = [
    { type: 'points', amount: 20, weight: 30 },
    { type: 'points', amount: 30, weight: 25 },
    { type: 'points', amount: 50, weight: 15 },
    { type: 'points', amount: 75, weight: 8 },
    { type: 'boost', mult: 2, minutes: 20, weight: 15 },
    { type: 'boost', mult: 3, minutes: 10, weight: 7 }
];

function rewardDateStr() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function rewardLevelInfo(points) {
    points = points || 0;
    var level = 1;
    for (var i = 0; i < REWARD_LEVELS.length; i++) {
        if (points >= REWARD_LEVELS[i]) level = i + 1;
    }
    var cur = REWARD_LEVELS[level - 1] || 0;
    var next = REWARD_LEVELS[level] != null ? REWARD_LEVELS[level] : null;
    return {
        level: level,
        levelPoints: cur,
        nextLevelPoints: next,
        progress: next ? Math.round((points - cur) / (next - cur) * 100) : 100
    };
}

async function getRewards(userId) {
    var ud = (await db.getUserData(userId)) || {};
    var extras = parseJsonField(ud.extras, {});
    var rw = extras.rewards || {};
    if (!Array.isArray(rw.boosts)) rw.boosts = [];
    if (!Array.isArray(rw.history)) rw.history = [];
    if (!rw.lastBoxDay) rw.lastBoxDay = null;
    rw.boxesOpened = rw.boxesOpened || 0;
    rw.purchases = rw.purchases || 0;
    return { ud: ud, extras: extras, rewards: rw };
}

async function saveRewards(userId, ud, extras, rewards) {
    extras.rewards = rewards;
    await db.saveUserData(userId, {
        subjects: parseJsonField(ud.subjects, []),
        timetable: parseJsonField(ud.timetable, {}),
        homework: parseJsonField(ud.homework, []),
        preparation: parseJsonField(ud.preparation, {}),
        prepChecked: parseJsonField(ud.prep_checked, { date: null, checked: {} }),
        extras: extras,
        lang: ud.lang || 'ar',
        darkMode: !!ud.dark_mode
    });
}

function rewardPublic(rewards) {
    return {
        lastBoxDay: rewards.lastBoxDay || null,
        boxesOpened: rewards.boxesOpened || 0,
        purchases: rewards.purchases || 0,
        boosts: rewards.boosts || [],
        history: (rewards.history || []).slice(-10)
    };
}

/* مفتاح الأسبوع (ISO week) لجائزة الأسبوع */
function rewardWeekKey() {
    var d = new Date();
    var day = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - day + 3);
    var first = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
    var week = 1 + Math.round(((d - first) / 86400000 - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
    return d.getUTCFullYear() + '-W' + week;
}

app.get('/api/rewards', userAuthRequired, async function(req, res) {
    try {
        var stats = await db.getUserStats(req.userId);
        var points = stats.points || 0;
        var ctx = await getRewards(req.userId);
        var nowTs = Date.now();
        var activeBoosts = ctx.rewards.boosts.filter(function(b) { return b && b.expiresAt > nowTs; });
        if (activeBoosts.length !== ctx.rewards.boosts.length) {
            ctx.rewards.boosts = activeBoosts;
            await saveRewards(req.userId, ctx.ud, ctx.extras, ctx.rewards);
        }
        res.json({
            ok: true,
            points: points,
            level: rewardLevelInfo(points),
            canOpenBox: ctx.rewards.lastBoxDay !== rewardDateStr(),
            canOpenWeekly: ctx.rewards.lastWeeklyKey !== rewardWeekKey(),
            rewards: rewardPublic(ctx.rewards),
            shop: REWARD_SHOP,
            levels: REWARD_LEVELS
        });
    } catch (err) {
        console.error('Get rewards error:', err);
        res.status(500).json({ ok: false, error: 'server_error' });
    }
});

/* صندوق يومي — مرة واحدة في اليوم */
app.post('/api/rewards/box', userAuthRequired, async function(req, res) {
    try {
        var todayStr = rewardDateStr();
        var ctx = await getRewards(req.userId);
        if (ctx.rewards.lastBoxDay === todayStr) {
            return res.status(400).json({ ok: false, error: 'already_claimed', message: 'فتحت صندوق اليوم. عد غداً.' });
        }

        var totalW = REWARD_BOX.reduce(function(s, r) { return s + r.weight; }, 0);
        var roll = Math.random() * totalW;
        var picked = REWARD_BOX[0];
        for (var i = 0; i < REWARD_BOX.length; i++) {
            roll -= REWARD_BOX[i].weight;
            if (roll <= 0) { picked = REWARD_BOX[i]; break; }
        }

        var reward = {};
        if (picked.type === 'points') {
            await db.updateUserPoints(req.userId, picked.amount);
            reward = { type: 'points', amount: picked.amount, label: '+' + picked.amount + ' نقطة' };
        } else {
            var boost = {
                mult: picked.mult,
                minutes: picked.minutes,
                expiresAt: Date.now() + picked.minutes * 60000,
                label: 'مضاعف ×' + picked.mult + ' (' + picked.minutes + ' دقيقة)'
            };
            ctx.rewards.boosts.push(boost);
            reward = { type: 'boost', mult: picked.mult, minutes: picked.minutes, label: boost.label };
        }

        ctx.rewards.lastBoxDay = todayStr;
        ctx.rewards.boxesOpened = (ctx.rewards.boxesOpened || 0) + 1;
        ctx.rewards.history.push({ day: todayStr, label: reward.label, ts: Date.now() });
        if (ctx.rewards.history.length > 50) ctx.rewards.history = ctx.rewards.history.slice(-50);
        await saveRewards(req.userId, ctx.ud, ctx.extras, ctx.rewards);

        var stats = await db.getUserStats(req.userId);
        var points = stats.points || 0;
        res.json({
            ok: true,
            reward: reward,
            points: points,
            level: rewardLevelInfo(points),
            canOpenBox: false,
            rewards: rewardPublic(ctx.rewards)
        });
    } catch (err) {
        console.error('Open box error:', err);
        res.status(500).json({ ok: false, error: 'server_error' });
    }
});

/* جائزة الأسبوع (صندوق مثل بلاي ستور) — مرة واحدة في الأسبوع */
app.post('/api/rewards/weekly', userAuthRequired, async function(req, res) {
    try {
        var wk = rewardWeekKey();
        var ctx = await getRewards(req.userId);
        if (ctx.rewards.lastWeeklyKey === wk) {
            return res.status(400).json({ ok: false, error: 'already_claimed', message: 'فتحت جائزة هذا الأسبوع. عد الأسبوع القادم.' });
        }
        var totalW = REWARD_BOX.reduce(function(s, r) { return s + r.weight; }, 0);
        var roll = Math.random() * totalW;
        var picked = REWARD_BOX[0];
        for (var i = 0; i < REWARD_BOX.length; i++) {
            roll -= REWARD_BOX[i].weight;
            if (roll <= 0) { picked = REWARD_BOX[i]; break; }
        }
        var reward = {};
        if (picked.type === 'points') {
            await db.updateUserPoints(req.userId, picked.amount);
            reward = { type: 'points', amount: picked.amount, label: '+' + picked.amount + ' نقطة (جائزة الأسبوع)' };
        } else {
            var boost = {
                mult: picked.mult,
                minutes: picked.minutes,
                expiresAt: Date.now() + picked.minutes * 60000,
                label: 'مضاعف ×' + picked.mult + ' (' + picked.minutes + ' دقيقة) — جائزة الأسبوع'
            };
            ctx.rewards.boosts.push(boost);
            reward = { type: 'boost', mult: picked.mult, minutes: picked.minutes, label: boost.label };
        }
        ctx.rewards.lastWeeklyKey = wk;
        ctx.rewards.history.push({ day: rewardDateStr(), label: reward.label, ts: Date.now() });
        if (ctx.rewards.history.length > 50) ctx.rewards.history = ctx.rewards.history.slice(-50);
        await saveRewards(req.userId, ctx.ud, ctx.extras, ctx.rewards);
        var stats = await db.getUserStats(req.userId);
        var points = stats.points || 0;
        res.json({
            ok: true,
            reward: reward,
            points: points,
            level: rewardLevelInfo(points),
            canOpenWeekly: false,
            rewards: rewardPublic(ctx.rewards)
        });
    } catch (err) {
        console.error('Weekly reward error:', err);
        res.status(500).json({ ok: false, error: 'server_error' });
    }
});

/* شراء من متجر النقاط */
app.post('/api/rewards/buy', userAuthRequired, async function(req, res) {
    try {
        var itemId = (req.body && req.body.itemId) || '';
        var item = null;
        for (var i = 0; i < REWARD_SHOP.length; i++) {
            if (REWARD_SHOP[i].id === itemId) { item = REWARD_SHOP[i]; break; }
        }
        if (!item) return res.status(400).json({ ok: false, error: 'unknown_item', message: 'عنصر غير معروف' });

        var stats = await db.getUserStats(req.userId);
        var points = stats.points || 0;
        if (points < item.cost) {
            return res.status(400).json({ ok: false, error: 'not_enough_points', message: 'نقاطك غير كافية', have: points, needed: item.cost });
        }

        await db.updateUserPoints(req.userId, -item.cost);

        var ctx = await getRewards(req.userId);
        ctx.rewards.boosts = (ctx.rewards.boosts || []).filter(function(b) { return b && b.expiresAt > Date.now(); });

        if (item.type === 'boost') {
            ctx.rewards.boosts.push({
                mult: item.mult,
                minutes: item.minutes,
                expiresAt: Date.now() + item.minutes * 60000,
                label: item.name
            });
        } else if (item.type === 'repair') {
            var curCost = stats.repair_cost || 20;
            var newCost = Math.max(10, curCost - (item.amount || 10));
            await db.saveUserStats(req.userId, {
                points: Math.max(0, points - item.cost),
                currentStreak: stats.current_streak || 0,
                longestStreak: stats.longest_streak || 0,
                lastCompletedDay: stats.last_completed_day,
                repairCost: newCost,
                repairCount: stats.repair_count || 0,
                lastRepairDay: stats.last_repair_day
            });
        } else if (item.type === 'box') {
            var boxTable = item.box === 'mega' ? REWARD_MEGA_BOX : REWARD_BOX;
            var picked = rewardPickBox(boxTable);
            if (picked.type === 'points') {
                await db.updateUserPoints(req.userId, picked.amount);
                item.boxReward = { type: 'points', amount: picked.amount, label: '+' + picked.amount + ' نقطة' };
            } else {
                var bBoost = {
                    mult: picked.mult,
                    minutes: picked.minutes,
                    expiresAt: Date.now() + picked.minutes * 60000,
                    label: 'مضاعف ×' + picked.mult + ' (' + picked.minutes + ' دقيقة)'
                };
                ctx.rewards.boosts.push(bBoost);
                item.boxReward = { type: 'boost', mult: picked.mult, minutes: picked.minutes, label: bBoost.label };
            }
            ctx.rewards.boxesOpened = (ctx.rewards.boxesOpened || 0) + 1;
        }

        ctx.rewards.purchases = (ctx.rewards.purchases || 0) + 1;
        ctx.rewards.history.push({ day: rewardDateStr(), label: 'شراء: ' + item.name + (item.boxReward ? ' → ' + item.boxReward.label : '') + ' (-' + item.cost + ')', ts: Date.now() });
        if (ctx.rewards.history.length > 50) ctx.rewards.history = ctx.rewards.history.slice(-50);
        await saveRewards(req.userId, ctx.ud, ctx.extras, ctx.rewards);

        var finalStats = await db.getUserStats(req.userId);
        var finalPoints = finalStats.points || 0;
        res.json({
            ok: true,
            item: { id: item.id, name: item.name },
            reward: item.boxReward || null,
            points: finalPoints,
            level: rewardLevelInfo(finalPoints),
            repairCost: finalStats.repair_cost || 20,
            rewards: rewardPublic(ctx.rewards)
        });
    } catch (err) {
        console.error('Buy reward error:', err);
        res.status(500).json({ ok: false, error: 'server_error' });
    }
});

/* ============================================================
   نظام تسجيل النتائج الفعلية
   ============================================================ */

/* جلب كل النتائج + الإحصائيات */
app.get('/api/results', userAuthRequired, async function(req, res) {
    try {
        var results = await db.getExamResults(sessionUid(req));
        var coefficients = await db.getSubjectCoefficients(sessionUid(req));
        
        res.json({
            ok: true,
            results: results,
            coefficients: coefficients
        });
    } catch (err) {
        console.error('Get results error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* إضافة نتيجة جديدة */
app.post('/api/results', userAuthRequired, async function(req, res) {
    try {
        var body = req.body || {};
        if (!body.subjectId || !body.subjectName || !body.examType || !body.examDate || body.score == null) {
            return res.status(400).json({ error: 'missing_fields', message: 'املأ كل الحقول المطلوبة' });
        }
        
        var id = await db.createExamResult(sessionUid(req), {
            subjectId: body.subjectId,
            subjectName: body.subjectName,
            examType: body.examType,
            examDate: body.examDate,
            score: parseFloat(body.score),
            maxScore: parseFloat(body.maxScore) || 20,
            coefficient: parseFloat(body.coefficient) || 1,
            note: body.note || ''
        });
        
        res.json({ ok: true, id: id });
    } catch (err) {
        console.error('Create result error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* تحديث نتيجة */
app.put('/api/results/:id', userAuthRequired, async function(req, res) {
    try {
        var resultId = parseInt(req.params.id, 10);
        var existing = await db.getExamResultById(resultId, sessionUid(req));
        if (!existing) {
            return res.status(404).json({ error: 'not_found' });
        }
        
        var body = req.body || {};
        await db.updateExamResult(resultId, sessionUid(req), {
            subjectId: body.subjectId,
            subjectName: body.subjectName,
            examType: body.examType,
            examDate: body.examDate,
            score: body.score != null ? parseFloat(body.score) : null,
            maxScore: body.maxScore != null ? parseFloat(body.maxScore) : null,
            coefficient: body.coefficient != null ? parseFloat(body.coefficient) : null,
            note: body.note
        });
        
        res.json({ ok: true });
    } catch (err) {
        console.error('Update result error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* حذف نتيجة */
app.delete('/api/results/:id', userAuthRequired, async function(req, res) {
    try {
        var resultId = parseInt(req.params.id, 10);
        await db.deleteExamResult(resultId, sessionUid(req));
        res.json({ ok: true });
    } catch (err) {
        console.error('Delete result error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* حفظ معامل مادة */
app.post('/api/results/coefficient', userAuthRequired, async function(req, res) {
    try {
        var body = req.body || {};
        if (!body.subjectId || body.coefficient == null) {
            return res.status(400).json({ error: 'missing_fields' });
        }
        
        await db.setSubjectCoefficient(sessionUid(req), body.subjectId, parseFloat(body.coefficient));
        res.json({ ok: true });
    } catch (err) {
        console.error('Set coefficient error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* المعاملات الأوتوماتيكية التي يضعها المدير */
app.get('/api/coefficients/defaults', userAuthRequired, async function(req, res) {
    try {
        var raw = await db.getAppSetting('default_coefficients');
        var coefs = {};
        try { coefs = raw ? JSON.parse(raw) : {}; } catch (e) { coefs = {}; }
        res.json({ ok: true, coefficients: coefs || {} });
    } catch (err) {
        console.error('Get default coefficients error:', err);
        res.status(500).json({ ok: false, error: 'server_error' });
    }
});
app.get('/api/admin/coefficients/defaults', adminRequired, async function(req, res) {
    try {
        var raw = await db.getAppSetting('default_coefficients');
        var coefs = {};
        try { coefs = raw ? JSON.parse(raw) : {}; } catch (e) { coefs = {}; }
        res.json({ ok: true, coefficients: coefs || {} });
    } catch (err) {
        console.error('Admin get default coefficients error:', err);
        res.status(500).json({ ok: false, error: 'server_error' });
    }
});
app.post('/api/admin/coefficients/defaults', adminRequired, async function(req, res) {
    try {
        var src = (req.body && req.body.coefficients) || {};
        var clean = {};
        Object.keys(src).forEach(function(k) {
            var name = String(k || '').trim().slice(0, 80);
            var v = parseFloat(src[k]);
            if (name && !isNaN(v) && v > 0 && v <= 20) clean[name] = v;
        });
        await db.setAppSetting('default_coefficients', JSON.stringify(clean));
        res.json({ ok: true, coefficients: clean });
    } catch (err) {
        console.error('Admin save default coefficients error:', err);
        res.status(500).json({ ok: false, error: 'server_error' });
    }
});

/* جلب الثلاثيات (للمستخدم) */
app.get('/api/terms', userAuthRequired, async function(req, res) {
    try {
        var terms = await db.getTerms();
        res.json({ ok: true, terms: terms });
    } catch (err) {
        console.error('Get terms error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* حفظ الثلاثيات (للمدير) */
app.post('/api/admin/terms', adminRequired, async function(req, res) {
    try {
        var terms = (req.body && req.body.terms) || [];
        /* تحقق من صحة التواريخ */
        for (var i = 0; i < terms.length; i++) {
            var t = terms[i] || {};
            if (t.start_date && t.end_date && String(t.start_date) > String(t.end_date)) {
                return res.status(400).json({ error: 'invalid_dates', message: 'تاريخ البداية بعد النهاية في الثلاثي ' + (t.term_number || (i + 1)) });
            }
        }
        await db.setTerms(terms);
        res.json({ ok: true, message: 'تم حفظ الثلاثيات' });
    } catch (err) {
        console.error('Set terms error:', err);
        if (err && /terms/i.test(err.message || '') && /does not exist/i.test(err.message || '')) {
            return res.status(400).json({ error: 'table_missing', message: 'جدول terms غير موجود. أنشئه في Supabase أولاً.' });
        }
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   نظام توزيع الفروض (Exam Schedule)
   ============================================================ */
var EXAM_SCHEDULE_TABLE_MSG = 'جدول exam_schedule غير موجود. أنشئه في Supabase أولاً.';

function isExamScheduleTableMissing(err) {
    return err && /exam_schedule/i.test(err.message || '') && /does not exist/i.test(err.message || '');
}

function cleanScheduleDate(v) {
    var s = String(v || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

/* جلب توزيع الفروض للمستخدم */
app.get('/api/exam-schedule', userAuthRequired, async function(req, res) {
    try {
        var schedule = await db.getExamSchedule(sessionUid(req));
        res.json({ ok: true, schedule: schedule });
    } catch (err) {
        console.error('Get exam schedule error:', err);
        if (isExamScheduleTableMissing(err)) {
            return res.status(400).json({ error: 'table_missing', message: EXAM_SCHEDULE_TABLE_MSG });
        }
        res.status(500).json({ error: 'server_error' });
    }
});

/* إضافة فرض */
app.post('/api/exam-schedule', userAuthRequired, async function(req, res) {
    try {
        var body = req.body || {};
        var examDate = cleanScheduleDate(body.examDate);
        if (!examDate || !body.examType) {
            return res.status(400).json({ error: 'missing_fields', message: 'حدد النوع والتاريخ' });
        }
        var row = await db.createExamSchedule(sessionUid(req), {
            subjectId: body.subjectId || '',
            subjectName: String(body.subjectName || '').slice(0, 120),
            examType: String(body.examType).slice(0, 60),
            examDate: examDate,
            timeStart: String(body.timeStart || '').slice(0, 10),
            timeEnd: String(body.timeEnd || '').slice(0, 10),
            room: String(body.room || '').slice(0, 60),
            note: String(body.note || '').slice(0, 300)
        });
        res.json({ ok: true, item: row });
    } catch (err) {
        console.error('Create exam schedule error:', err);
        if (isExamScheduleTableMissing(err)) {
            return res.status(400).json({ error: 'table_missing', message: EXAM_SCHEDULE_TABLE_MSG });
        }
        res.status(500).json({ error: 'server_error' });
    }
});

/* تحديث فرض */
app.put('/api/exam-schedule/:id', userAuthRequired, async function(req, res) {
    try {
        var scheduleId = parseInt(req.params.id, 10);
        if (!scheduleId) return res.status(400).json({ error: 'invalid_id' });
        var existing = await db.getExamScheduleById(scheduleId, sessionUid(req));
        if (!existing) return res.status(404).json({ error: 'not_found' });
        var body = req.body || {};
        var examDate = cleanScheduleDate(body.examDate);
        if (!examDate || !body.examType) {
            return res.status(400).json({ error: 'missing_fields', message: 'حدد النوع والتاريخ' });
        }
        await db.updateExamSchedule(scheduleId, sessionUid(req), {
            subjectId: body.subjectId || '',
            subjectName: String(body.subjectName || '').slice(0, 120),
            examType: String(body.examType).slice(0, 60),
            examDate: examDate,
            timeStart: String(body.timeStart || '').slice(0, 10),
            timeEnd: String(body.timeEnd || '').slice(0, 10),
            room: String(body.room || '').slice(0, 60),
            note: String(body.note || '').slice(0, 300)
        });
        res.json({ ok: true });
    } catch (err) {
        console.error('Update exam schedule error:', err);
        if (isExamScheduleTableMissing(err)) {
            return res.status(400).json({ error: 'table_missing', message: EXAM_SCHEDULE_TABLE_MSG });
        }
        res.status(500).json({ error: 'server_error' });
    }
});

/* حذف فرض */
app.delete('/api/exam-schedule/:id', userAuthRequired, async function(req, res) {
    try {
        var scheduleId = parseInt(req.params.id, 10);
        if (!scheduleId) return res.status(400).json({ error: 'invalid_id' });
        await db.deleteExamSchedule(scheduleId, sessionUid(req));
        res.json({ ok: true });
    } catch (err) {
        console.error('Delete exam schedule error:', err);
        if (isExamScheduleTableMissing(err)) {
            return res.status(400).json({ error: 'table_missing', message: EXAM_SCHEDULE_TABLE_MSG });
        }
        res.status(500).json({ error: 'server_error' });
    }
});
/* ============================================================
   نظام لوحة ولي الأمر
   ============================================================ */

/* رمز جلسة ولي الأمر */
function signParentToken(parent) {
    return jwt.sign(
        { parentId: parent.id, email: parent.email, type: 'parent' },
        JWT_SECRET,
        { expiresIn: '30d' }
    );
}

/* التحقق من رمز ولي الأمر */
function parentAuthRequired(req, res, next) {
    var token = req.cookies.parent_token ||
        (req.headers.authorization && req.headers.authorization.replace('Bearer ', ''));
    if (!token) {
        return res.status(401).json({ error: 'not_authenticated' });
    }
    try {
        var payload = jwt.verify(token, JWT_SECRET);
        if (payload.type !== 'parent') {
            return res.status(401).json({ error: 'wrong_token_type' });
        }
        req.parentId = payload.parentId;
        req.parentEmail = payload.email;
        next();
    } catch (e) {
        return res.status(401).json({ error: 'invalid_token' });
    }
}

/* تسجيل حساب ولي أمر جديد */
app.post('/api/parent/register', async function(req, res) {
    try {
        var email = (req.body.email || '').trim().toLowerCase();
        var password = req.body.password || '';
        var name = (req.body.name || '').trim();
        var phone = (req.body.phone || '').trim();
        
        if (!email || !password || !name) {
            return res.status(400).json({ error: 'missing_fields', message: 'املأ كل الحقول' });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({ error: 'invalid_email', message: 'البريد الإلكتروني غير صالح' });
        }
        if (password.length < 6) {
            return res.status(400).json({ error: 'short_password', message: 'كلمة السر قصيرة (6 أحرف على الأقل)' });
        }
        
        var existing = await db.findParentByEmail(email);
        if (existing) {
            return res.status(409).json({ error: 'email_taken', message: 'البريد مستعمل' });
        }
        
        var hashed = bcrypt.hashSync(password, 10);
        var parentId = await db.createParent(email, hashed, name, phone);
        
        var parent = { id: parentId, email: email, name: name };
        var token = signParentToken(parent);
        setCookie(res, 'parent_token', token, 30);
        
        res.json({ ok: true, parent: parent, token: token });
    } catch (err) {
        console.error('Parent register error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* تسجيل دخول ولي الأمر */
app.post('/api/parent/login', async function(req, res) {
    try {
        var email = (req.body.email || '').trim().toLowerCase();
        var password = req.body.password || '';
        
        if (!email || !password) {
            return res.status(400).json({ error: 'missing_fields', message: 'املأ الحقول' });
        }
        
        var parent = await db.findParentByEmail(email);
        if (!parent) {
            return res.status(401).json({ error: 'invalid_credentials', message: 'البريد أو كلمة السر غير صحيحة' });
        }
        
        var ok = bcrypt.compareSync(password, parent.password);
        if (!ok) {
            return res.status(401).json({ error: 'invalid_credentials', message: 'البريد أو كلمة السر غير صحيحة' });
        }
        
        var token = signParentToken(parent);
        setCookie(res, 'parent_token', token, 30);
        
        res.json({
            ok: true,
            parent: { id: parent.id, email: parent.email, name: parent.name },
            token: token
        });
    } catch (err) {
        console.error('Parent login error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* تسجيل خروج ولي الأمر */
app.post('/api/parent/logout', function(req, res) {
    res.clearCookie('parent_token');
    res.json({ ok: true });
});

/* معلومات ولي الأمر الحالي */
app.get('/api/parent/me', parentAuthRequired, async function(req, res) {
    try {
        var parent = await db.findParentById(req.parentId);
        if (!parent) {
            return res.status(404).json({ error: 'not_found' });
        }
        res.json({ parent: { id: parent.id, email: parent.email, name: parent.name, phone: parent.phone } });
    } catch (err) {
        res.status(500).json({ error: 'server_error' });
    }
});

/* جلب أبناء ولي الأمر */
app.get('/api/parent/children', parentAuthRequired, async function(req, res) {
    try {
        var children = await db.getParentChildren(req.parentId);
        res.json({ children: children });
    } catch (err) {
        console.error('Get children error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* ربط ابن بواسطة الكود */
app.post('/api/parent/link', parentAuthRequired, async function(req, res) {
    try {
        var code = (req.body.code || '').trim();
        if (!code || code.length !== 6) {
            return res.status(400).json({ error: 'invalid_code', message: 'الكود يجب أن يكون 6 أرقام' });
        }
        
        var linkCode = await db.findLinkCode(code);
        if (!linkCode) {
            return res.status(404).json({ error: 'code_not_found', message: 'الكود غير صالح أو منتهي' });
        }
        
        /* أنشئ العلاقة */
        var relationId = await db.createParentChild(req.parentId, linkCode.user_id);
        if (!relationId) {
            return res.status(409).json({ error: 'already_linked', message: 'هذا الابن مرتبط بك مسبقاً' });
        }
        
        /* استعمل الكود */
        await db.useLinkCode(linkCode.id);
        
        res.json({ ok: true, message: 'تم إرسال الطلب. في انتظار موافقة ابنك.' });
    } catch (err) {
        console.error('Link error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* إلغاء ربط ابن */
app.delete('/api/parent/children/:userId', parentAuthRequired, async function(req, res) {
    try {
        var userId = parseInt(req.params.userId, 10);
        await db.removeParentChild(req.parentId, userId);
        res.json({ ok: true });
    } catch (err) {
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   Routes للابن
   ============================================================ */

/* توليد كود لربط ولي أمر */
app.post('/api/me/generate-link-code', userAuthRequired, async function(req, res) {
    try {
        var code = await db.createLinkCode(req.userId);
        res.json({ ok: true, code: code });
    } catch (err) {
        console.error('Generate code error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* جلب طلبات ولي الأمر المعلقة */
app.get('/api/me/parent-requests', userAuthRequired, async function(req, res) {
    try {
        var requests = await db.getPendingParentRequests(req.userId);
        res.json({ requests: requests });
    } catch (err) {
        console.error('Get requests error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* قبول طلب ولي الأمر */
app.post('/api/me/parent-requests/accept', userAuthRequired, async function(req, res) {
    try {
        var parentId = parseInt(req.body.parentId, 10);
        if (!parentId) {
            return res.status(400).json({ error: 'missing_parent_id' });
        }
        await db.confirmParentChild(parentId, req.userId);
        res.json({ ok: true });
    } catch (err) {
        console.error('Accept error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* رفض طلب ولي الأمر */
app.post('/api/me/parent-requests/reject', userAuthRequired, async function(req, res) {
    try {
        var parentId = parseInt(req.body.parentId, 10);
        if (!parentId) {
            return res.status(400).json({ error: 'missing_parent_id' });
        }
        await db.removeParentChild(parentId, req.userId);
        res.json({ ok: true });
    } catch (err) {
        console.error('Reject error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* جلب أولياء أمر المستخدم */
app.get('/api/me/parents', userAuthRequired, async function(req, res) {
    try {
        var parents = await db.getUserParents(req.userId);
        res.json({ parents: parents });
    } catch (err) {
        res.status(500).json({ error: 'server_error' });
    }
});

/* جلب بيانات ابن معين لولي الأمر */
app.get('/api/parent/children/:userId/data', parentAuthRequired, async function(req, res) {
    try {
        var userId = parseInt(req.params.userId, 10);
        
        /* تحقق أن الابن مرتبط ومؤكد */
        var children = await db.getParentChildren(req.parentId);
        var child = null;
        for (var i = 0; i < children.length; i++) {
            if (children[i].id === userId && children[i].confirmed) {
                child = children[i];
                break;
            }
        }
        if (!child) {
            return res.status(403).json({ error: 'forbidden', message: 'غير مسموح بالوصول' });
        }
        
        /* بيانات الابن */
        var userData = await db.getUserData(userId);
        var stats = await db.getUserStats(userId);
        var recent = await db.getRecentProgress(userId, 30);
        var results = await db.getExamResults(userId);
        
        /* استخرج المواضيع والواجبات */
        var subjects = [];
        var homework = [];
        try { subjects = JSON.parse(userData.subjects || '[]'); } catch(e) {}
        try { homework = JSON.parse(userData.homework || '[]'); } catch(e) {}
        
        /* احسب التقدم */
        var totalItems = 0, doneItems = 0;
        subjects.forEach(function(s) {
            if (s.sections) {
                s.sections.forEach(function(sec) {
                    sec.items.forEach(function(it) { totalItems++; if (it.checked) doneItems++; });
                });
            } else if (s.items) {
                s.items.forEach(function(it) { totalItems++; if (it.checked) doneItems++; });
            }
        });
        
        var pendingHw = homework.filter(function(h) { return !h.completed; });
        
        res.json({
            ok: true,
            child: {
                id: child.id,
                name: child.name,
                avatar: child.avatar,
                grade: child.grade,
                term: child.term,
                schoolYear: child.school_year
            },
            progress: {
                totalItems: totalItems,
                doneItems: doneItems,
                percent: totalItems > 0 ? Math.round((doneItems / totalItems) * 100) : 0
            },
            stats: {
                points: stats.points || 0,
                currentStreak: stats.current_streak || 0,
                longestStreak: stats.longest_streak || 0
            },
            homework: {
                pending: pendingHw.length,
                pendingList: pendingHw.slice(0, 10),
                total: homework.length
            },
            recent: recent,
            results: results
        });
    } catch (err) {
        console.error('Get child data error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});
/* ============================================================
   نظام جلسات التركيز (Pomodoro)
   ============================================================ */

/* بدء جلسة جديدة */
app.post('/api/focus/start', userAuthRequired, async function(req, res) {
    try {
        var body = req.body || {};
        
        /* نظف الجلسات القديمة */
        await db.cleanupStaleSessions(req.userId);
        
        /* تحقق من عدم وجود جلسة نشطة */
        var active = await db.getActiveFocusSession(req.userId);
        if (active) {
            return res.status(409).json({ 
                error: 'session_active', 
                message: 'لديك جلسة نشطة بالفعل',
                session: active
            });
        }
        
        var session = await db.startFocusSession(req.userId, {
            subjectId: body.subjectId || '',
            subjectName: body.subjectName || '',
            goal: body.goal || '',
            sessionType: body.sessionType || 'focus',
            plannedMinutes: body.plannedMinutes || 25
        });
        
        res.json({ ok: true, session: session });
    } catch (err) {
        console.error('Start focus error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* إنهاء الجلسة */
app.post('/api/focus/end', userAuthRequired, async function(req, res) {
    try {
        var sessionId = parseInt(req.body.sessionId, 10);
        var actualMinutes = parseInt(req.body.actualMinutes, 10) || 0;
        var completed = !!req.body.completed;
        
        if (!sessionId) {
            return res.status(400).json({ error: 'missing_session_id' });
        }
        
        var result = await db.endFocusSession(sessionId, req.userId, actualMinutes, completed);
        
        /* إذا حسبت كمهمة، أضف النقاط */
        if (result.countedAsTask) {
            await db.updateUserPoints(req.userId, 15);
        }
        
        res.json({ 
            ok: true, 
            countedAsTask: result.countedAsTask,
            pointsEarned: result.countedAsTask ? 15 : 0
        });
    } catch (err) {
        console.error('End focus error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* جلب الجلسة النشطة */
app.get('/api/focus/active', userAuthRequired, async function(req, res) {
    try {
        var active = await db.getActiveFocusSession(req.userId);
        res.json({ ok: true, session: active });
    } catch (err) {
        console.error('Get active focus error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* جلب إحصائيات اليوم */
app.get('/api/focus/today', userAuthRequired, async function(req, res) {
    try {
        var sessions = await db.getTodayFocusSessions(req.userId);
        var stats = await db.getFocusStats(req.userId, 1);
        
        res.json({
            ok: true,
            sessions: sessions,
            stats: stats
        });
    } catch (err) {
        console.error('Get today focus error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* جلب إحصائيات آخر 7 أيام */
app.get('/api/focus/stats', userAuthRequired, async function(req, res) {
    try {
        var days = parseInt(req.query.days, 10) || 7;
        var stats = await db.getFocusStats(req.userId, days);
        var bySubject = await db.getFocusBySubject(req.userId, days);
        var recent = await db.getRecentFocusSessions(req.userId, days);
        
        res.json({
            ok: true,
            stats: stats,
            bySubject: bySubject,
            recent: recent
        });
    } catch (err) {
        console.error('Get focus stats error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   Pomodoro جماعي — غرف مشتركة
   ============================================================ */
function genFocusGroupCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var c = '';
    for (var i = 0; i < 6; i++) c += chars.charAt(Math.floor(Math.random() * chars.length));
    return c;
}

app.post('/api/focus/group/create', userAuthRequired, async function(req, res) {
    try {
        var body = req.body || {};
        var duration = Math.max(1, Math.min(180, parseInt(body.duration, 10) || 25));
        var code = genFocusGroupCode();
        var room = {
            code: code,
            owner: req.userId,
            duration: duration,
            phase: 'idle', /* idle | running | break */
            endAt: null,
            startedAt: null,
            participants: [req.userId],
            createdAt: Date.now()
        };
        await db.focusGroupSave(room);
        res.json({ ok: true, room: room });
    } catch (err) {
        console.error('Focus group create error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

app.post('/api/focus/group/join', userAuthRequired, async function(req, res) {
    try {
        var code = String((req.body && req.body.code) || '').trim().toUpperCase();
        if (!code) return res.status(400).json({ error: 'missing_code' });
        var room = await db.focusGroupGet(code);
        if (!room) return res.status(404).json({ error: 'not_found' });
        room.participants = room.participants || [];
        if (room.participants.indexOf(req.userId) === -1) room.participants.push(req.userId);
        await db.focusGroupSave(room);
        res.json({ ok: true, room: room });
    } catch (err) {
        console.error('Focus group join error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

app.get('/api/focus/group/:code', userAuthRequired, async function(req, res) {
    try {
        var room = await db.focusGroupGet(req.params.code);
        if (!room) return res.status(404).json({ error: 'not_found' });
        res.json({ ok: true, room: room });
    } catch (err) {
        console.error('Focus group get error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

app.post('/api/focus/group/:code/start', userAuthRequired, async function(req, res) {
    try {
        var code = req.params.code;
        var room = await db.focusGroupGet(code);
        if (!room) return res.status(404).json({ error: 'not_found' });
        var body = req.body || {};
        var duration = Math.max(1, Math.min(180, parseInt(body.duration, 10) || room.duration || 25));
        room.duration = duration;
        room.phase = 'running';
        room.startedAt = Date.now();
        room.endAt = Date.now() + duration * 60 * 1000;
        await db.focusGroupSave(room);
        res.json({ ok: true, room: room });
    } catch (err) {
        console.error('Focus group start error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

app.post('/api/focus/group/:code/stop', userAuthRequired, async function(req, res) {
    try {
        var code = req.params.code;
        var room = await db.focusGroupGet(code);
        if (!room) return res.status(404).json({ error: 'not_found' });
        room.phase = 'idle';
        room.endAt = null;
        room.startedAt = null;
        await db.focusGroupSave(room);
        res.json({ ok: true, room: room });
    } catch (err) {
        console.error('Focus group stop error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   إضافة ساعات التركيز لبيانات ولي الأمر
   ============================================================ */

/* جلب إحصائيات التركيز لابن معين (لولي الأمر) */
app.get('/api/parent/children/:userId/focus', parentAuthRequired, async function(req, res) {
    try {
        var userId = parseInt(req.params.userId, 10);
        
        /* تحقق أن الابن مرتبط ومؤكد */
        var children = await db.getParentChildren(req.parentId);
        var child = null;
        for (var i = 0; i < children.length; i++) {
            if (children[i].id === userId && children[i].confirmed) {
                child = children[i];
                break;
            }
        }
        if (!child) {
            return res.status(403).json({ error: 'forbidden' });
        }
        
        var stats = await db.getFocusStats(userId, 7);
        var bySubject = await db.getFocusBySubject(userId, 7);
        var todayStats = await db.getFocusStats(userId, 1);
        
        res.json({
            ok: true,
            week: stats,
            today: todayStats,
            bySubject: bySubject
        });
    } catch (err) {
        console.error('Get child focus error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});
/* ============================================================
   لوحة المدير (للحساب ayoub_jawedi فقط)
   ============================================================ */
function adminRequired(req, res, next) {
    accountAuthRequired(req, res, async function() {
        try {
            var account = await db.findAccountByIdWithRole(req.accountId);
            if (!account || account.role !== 'admin') {
                return res.status(403).json({ error: 'forbidden' });
            }
            req.isAdmin = true;
            next();
        } catch (e) {
            console.error('adminRequired error:', e);
            res.status(500).json({ error: 'server_error' });
        }
    });
}

/* إرسال بريد للمستخدم عبر Resend (يتطلب RESEND_API_KEY و RESEND_FROM) */
var RESEND_API_KEY = process.env.RESEND_API_KEY || '';
var RESEND_FROM = process.env.RESEND_FROM || '';
function isResendConfigured() {
    var k = String(RESEND_API_KEY || '').trim();
    var f = String(RESEND_FROM || '').trim();
    if (!k || !f || k === 'XXXX' || f === 'XXXX') return false;
    var m = f.match(/^(.*)<(.+)>$/);
    var email = m ? m[2].trim() : f;
    return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}
async function sendResend(to, subject, html) {
    if (!isResendConfigured()) return { ok: false, error: 'mail_not_configured' };
    try {
        var from = String(RESEND_FROM).trim();
        var fromName = 'Study Portal';
        var fromEmail = from;
        var m = from.match(/^(.*)<(.+)>$/);
        if (m) { fromName = m[1].trim() || fromName; fromEmail = m[2].trim(); }
        if (fromEmail === from) from = fromName + ' <' + fromEmail + '>';
        var r = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                from: from,
                to: [String(to)],
                subject: String(subject || 'Study Portal'),
                html: String(html || '')
            })
        });
        if (!r.ok) {
            var errText = '';
            try { errText = await r.text(); } catch (e2) { }
            console.error('Resend failed:', r.status, String(errText).slice(0, 300));
            return { ok: false, error: 'mail_failed', status: r.status };
        }
        return { ok: true };
    } catch (e) {
        console.error('Resend request error:', e && e.message ? e.message : e);
        return { ok: false, error: 'mail_failed' };
    }
}
app.post('/api/admin/send-email', adminRequired, async function(req, res) {
    try {
        var to = String((req.body && req.body.to) || '').trim();
        var subject = String((req.body && req.body.subject) || 'Study Portal').trim();
        var message = String((req.body && req.body.message) || '').trim();
        if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return res.status(400).json({ ok: false, error: 'invalid_email' });
        if (!isResendConfigured()) return res.status(503).json({ ok: false, error: 'mail_not_configured', message: 'البريد غير مهيأ: تأكد من RESEND_API_KEY وأن RESEND_FROM بريد إلكتروني صحيح' });
        var out = await sendResend(to, subject, '<div style="font-family:Tahoma,Arial,sans-serif;font-size:14px;line-height:1.8;direction:rtl">' + message.replace(/\n/g, '<br>') + '</div>');
        if (!out.ok) return res.status(502).json({ ok: false, error: out.error, message: 'تعذر إرسال البريد' });
        res.json({ ok: true });
    } catch (err) {
        console.error('Send email error:', err);
        res.status(500).json({ ok: false, error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* إرسال التقرير الأسبوعي للمستخدم الحالي عبر Resend */
app.post('/api/reports/weekly', userAuthRequired, async function(req, res) {
    try {
        var email = String((req.body && req.body.email) || '').trim();
        var report = String((req.body && req.body.report) || '').trim();
        if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ ok: false, error: 'invalid_email', message: 'البريد الإلكتروني غير صحيح' });
        if (!report) return res.status(400).json({ ok: false, error: 'empty_report', message: 'التقرير فارغ' });
        if (!isResendConfigured()) return res.status(503).json({ ok: false, error: 'mail_not_configured', message: 'البريد غير مهيأ: تأكد من RESEND_API_KEY وأن RESEND_FROM بريد إلكتروني صحيح' });
        var html = '<div style="font-family:Tahoma,Arial,sans-serif;font-size:14px;line-height:1.8;direction:rtl">' + report.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>') + '</div>';
        var out = await sendResend(email, 'تقريرك الأسبوعي - Study Portal', html);
        if (!out.ok) return res.status(502).json({ ok: false, error: out.error, message: 'تعذر إرسال البريد' });
        res.json({ ok: true });
    } catch (err) {
        console.error('Weekly report email error:', err);
        res.status(500).json({ ok: false, error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

app.get('/api/admin/overview', adminRequired, async function(req, res) {
    try {
        res.json(await db.getAdminOverview());
    } catch (err) {
        console.error('Admin overview error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});
/* ============================================================
   الجزء الجديد: الإعلان + المحادثات + التعطيل + النشاط
   ============================================================ */

/* ============================================================
   1) الإعلان العام — للمستخدمين
   ============================================================ */

/* جلب الإعلان (لا يحتاج تسجيل دخول) */
app.get('/api/announcement', async function(req, res) {
    try {
        var announcement = await db.getAnnouncement();
        res.json({ ok: true, announcement: announcement });
    } catch (err) {
        console.error('Get announcement error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   2) المحادثات — للمستخدم
   ============================================================ */

/* جلب كل رسائل المستخدم الحالي */
app.get('/api/messages', userAuthRequired, async function(req, res) {
    try {
        var messages = await db.getUserMessages(req.userId);
        var unreadCount = await db.getUnreadCount(req.userId, 'user');
        res.json({ 
            ok: true, 
            messages: messages,
            unreadCount: unreadCount
        });
    } catch (err) {
        console.error('Get messages error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* إرسال رسالة جديدة (من المستخدم) */
app.post('/api/messages', userAuthRequired, async function(req, res) {
    try {
        var body = (req.body.body || '').trim();
        if (!body) {
            return res.status(400).json({ error: 'empty_message', message: 'الرسالة فارغة' });
        }
        if (body.length > 5000) {
            return res.status(400).json({ error: 'too_long', message: 'الرسالة طويلة جدًا' });
        }
        
        var result = await db.sendMessage(req.userId, 'user', body);
        res.json({ ok: true, messageId: result.id, createdAt: result.createdAt });
    } catch (err) {
        console.error('Send message error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* تحديد الرسائل كمقروءة (المستخدم) */
app.post('/api/messages/read', userAuthRequired, async function(req, res) {
    try {
        await db.markMessagesRead(req.userId, 'user');
        res.json({ ok: true });
    } catch (err) {
        console.error('Mark read error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   3) الإدارة — التعطيل والتفعيل
   ============================================================ */

/* تعطيل مستخدم */
app.post('/api/admin/users/:userId/disable', adminRequired, async function(req, res) {
    try {
        var userId = parseInt(req.params.userId, 10);
        if (!userId) {
            return res.status(400).json({ error: 'invalid_user_id' });
        }
        
        var user = await db.findUserById(userId);
        if (!user) {
            return res.status(404).json({ error: 'user_not_found' });
        }
        
        await db.setUserDisabled(userId, true);
        res.json({ ok: true, message: 'تم تعطيل المستخدم' });
    } catch (err) {
        console.error('Disable user error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* تفعيل مستخدم */
app.post('/api/admin/users/:userId/enable', adminRequired, async function(req, res) {
    try {
        var userId = parseInt(req.params.userId, 10);
        if (!userId) {
            return res.status(400).json({ error: 'invalid_user_id' });
        }
        
        var user = await db.findUserById(userId);
        if (!user) {
            return res.status(404).json({ error: 'user_not_found' });
        }
        
        await db.setUserDisabled(userId, false);
        res.json({ ok: true, message: 'تم تفعيل المستخدم' });
    } catch (err) {
        console.error('Enable user error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   4) الإدارة — إعادة تعيين كلمة السر
   ============================================================ */

/* إعادة تعيين كلمة سر مستخدم (المدير يكتب الجديدة) */
app.post('/api/admin/users/:userId/reset-password', adminRequired, async function(req, res) {
    try {
        var userId = parseInt(req.params.userId, 10);
        var newPassword = (req.body.newPassword || '').trim();
        
        if (!userId) {
            return res.status(400).json({ error: 'invalid_user_id' });
        }
        if (!newPassword || newPassword.length < 4) {
            return res.status(400).json({ 
                error: 'short_password', 
                message: 'كلمة السر قصيرة (4 أحرف على الأقل)' 
            });
        }
        
        var user = await db.findUserById(userId);
        if (!user) {
            return res.status(404).json({ error: 'user_not_found' });
        }
        
        var bcrypt = require('bcryptjs');
        var hashed = bcrypt.hashSync(newPassword, 10);
        await db.updateUserPassword(userId, hashed);
        
        res.json({ ok: true, message: 'تم إعادة تعيين كلمة السر' });
    } catch (err) {
        console.error('Reset password error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   5) الإدارة — الرسم البياني (النشاط اليومي)
   ============================================================ */

app.get('/api/admin/activity', adminRequired, async function(req, res) {
    try {
        var days = parseInt(req.query.days, 10) || 30;
        var activity = await db.getAdminActivity(days);
        res.json({ ok: true, activity: activity, days: days });
    } catch (err) {
        console.error('Get activity error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   6) الإدارة — المحادثات
   ============================================================ */

/* قائمة كل المحادثات */
app.get('/api/admin/conversations', adminRequired, async function(req, res) {
    try {
        var conversations = await db.getConversationsList();
        var totalUnread = await db.getTotalUnreadForAdmin();
        res.json({ 
            ok: true, 
            conversations: conversations,
            totalUnread: totalUnread
        });
    } catch (err) {
        console.error('Get conversations error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* جلب محادثة معينة مع مستخدم */
app.get('/api/admin/conversations/:userId', adminRequired, async function(req, res) {
    try {
        var userId = parseInt(req.params.userId, 10);
        if (!userId) {
            return res.status(400).json({ error: 'invalid_user_id' });
        }
        
        var user = await db.findUserById(userId);
        if (!user) {
            return res.status(404).json({ error: 'user_not_found' });
        }
        
        var messages = await db.getUserMessages(userId);
        
        /* حدّد رسائل المستخدم كمقروءة (لأن المدير يقرأها الآن) */
        await db.markMessagesRead(userId, 'admin');
        
        res.json({ 
            ok: true, 
            user: { id: user.id, name: user.name, avatar: user.avatar || '' },
            messages: messages
        });
    } catch (err) {
        console.error('Get conversation error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* رد المدير على مستخدم */
app.post('/api/admin/conversations/:userId/reply', adminRequired, async function(req, res) {
    try {
        var userId = parseInt(req.params.userId, 10);
        var body = (req.body.body || '').trim();
        
        if (!userId) {
            return res.status(400).json({ error: 'invalid_user_id' });
        }
        if (!body) {
            return res.status(400).json({ error: 'empty_message', message: 'الرسالة فارغة' });
        }
        if (body.length > 5000) {
            return res.status(400).json({ error: 'too_long', message: 'الرسالة طويلة جدًا' });
        }
        
        var user = await db.findUserById(userId);
        if (!user) {
            return res.status(404).json({ error: 'user_not_found' });
        }
        
        var result = await db.sendMessage(userId, 'admin', body);
        res.json({ ok: true, messageId: result.id, createdAt: result.createdAt });
    } catch (err) {
        console.error('Admin reply error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   7) الإدارة — الإعلان العام
   ============================================================ */

/* نشر / تحديث إعلان */
app.post('/api/admin/announcement', adminRequired, async function(req, res) {
    try {
        var text = (req.body.text || '').trim();
        
        if (!text) {
            return res.status(400).json({ error: 'empty_text', message: 'نص الإعلان فارغ' });
        }
        if (text.length > 500) {
            return res.status(400).json({ error: 'too_long', message: 'الإعلان طويل جدًا (500 حرف كحد أقصى)' });
        }
        
        var announcementId = await db.setAnnouncement(text);
        res.json({ ok: true, id: announcementId, message: 'تم نشر الإعلان' });
    } catch (err) {
        console.error('Set announcement error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* حذف الإعلان */
app.delete('/api/admin/announcement', adminRequired, async function(req, res) {
    try {
        await db.clearAnnouncement();
        res.json({ ok: true, message: 'تم حذف الإعلان' });
    } catch (err) {
        console.error('Clear announcement error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});
/* ============================================================
   نظام الشارات (Badges) — API
   ============================================================ */

/* جلب شارات المستخدم الحالي */
app.get('/api/badges', userAuthRequired, async function(req, res) {
    try {
        /* افحص وافتح أي شارات جديدة أولاً */
        var newlyUnlocked = await db.checkAndUnlockBadges(req.userId);
        
        /* ثم اجلب كل الشارات */
        var badges = await db.getUserBadges(req.userId);
        
        res.json({
            ok: true,
            badges: badges,
            newlyUnlocked: newlyUnlocked
        });
    } catch (err) {
        console.error('Get badges error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* فحص يدوي للشارات (يُستدعى بعد أي مهمة) */
app.post('/api/badges/check', userAuthRequired, async function(req, res) {
    try {
        var newlyUnlocked = await db.checkAndUnlockBadges(req.userId);
        res.json({ ok: true, newlyUnlocked: newlyUnlocked });
    } catch (err) {
        console.error('Check badges error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* جلب شارات أي مستخدم (للمدير) */
app.get('/api/admin/users/:userId/badges', adminRequired, async function(req, res) {
    try {
        var userId = parseInt(req.params.userId, 10);
        var badges = await db.getUserBadges(userId);
        res.json({ ok: true, badges: badges });
    } catch (err) {
        console.error('Admin get badges error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* منح شارة يدوياً (للمدير) */
app.post('/api/admin/users/:userId/badges', adminRequired, async function(req, res) {
    try {
        var userId = parseInt(req.params.userId, 10);
        var badgeId = (req.body.badgeId || '').trim();
        
        if (!userId || !badgeId) {
            return res.status(400).json({ error: 'missing_fields' });
        }
        
        var unlocked = await db.unlockBadge(userId, badgeId);
        res.json({ ok: true, unlocked: unlocked });
    } catch (err) {
        console.error('Admin grant badge error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* إزالة شارة (للمدير) */
app.delete('/api/admin/users/:userId/badges/:badgeId', adminRequired, async function(req, res) {
    try {
        var userId = parseInt(req.params.userId, 10);
        var badgeId = req.params.badgeId;
        
        await db.pool.query(
            'DELETE FROM user_badges WHERE user_id = $1 AND badge_id = $2',
            [userId, badgeId]
        );
        res.json({ ok: true });
    } catch (err) {
        console.error('Admin remove badge error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});
/* نسخ الشارات من مستخدم لآخر */
app.post('/api/users/copy-badges', accountAuthRequired, async function(req, res) {
    try {
        var sourceUserId = parseInt(req.body.sourceUserId, 10);
        var targetUserId = parseInt(req.body.targetUserId, 10);
        
        if (!sourceUserId || !targetUserId) {
            return res.status(400).json({ error: 'missing_fields' });
        }
        
        /* تحقق أن كلا المستخدمين لهذا الحساب */
        var source = await db.findUserById(sourceUserId);
        var target = await db.findUserById(targetUserId);
        
        if (!source || source.account_id !== req.accountId) {
            return res.status(403).json({ error: 'forbidden' });
        }
        if (!target || target.account_id !== req.accountId) {
            return res.status(403).json({ error: 'forbidden' });
        }
        
        /* انسخ الشارات */
        var badges = await db.getUserBadges(sourceUserId);
        var count = 0;
        for (var i = 0; i < badges.length; i++) {
            var ok = await db.unlockBadge(targetUserId, badges[i].badge_id);
            if (ok) count++;
        }
        
        res.json({ ok: true, copied: count });
    } catch (err) {
        console.error('Copy badges error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   رفع الملفات (Cloudinary + Multer) — المرحلة 6
   ============================================================ */
var multer = require('multer');
var cloudinary = require('cloudinary').v2;

var upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: function(req, file, cb) {
        var ok = /^image\//i.test(file.mimetype || '') || file.mimetype === 'application/pdf';
        if (!ok) return cb(new Error('unsupported_type'));
        cb(null, true);
    }
});

/* حسابات Cloudinary: حتى 3 حسابات عبر CLOUDINARY_*_1 و _2 و _3 (والاسم المفرد القديم يبقى مدعوماً) */
function getCloudinaryAccounts() {
    var list = [];
    [1, 2, 3].forEach(function(i) {
        var name = process.env['CLOUDINARY_CLOUD_NAME_' + i];
        var key = process.env['CLOUDINARY_API_KEY_' + i];
        var secret = process.env['CLOUDINARY_API_SECRET_' + i];
        if (name && key && secret) {
            list.push({ label: 'account_' + i, cloud_name: name, api_key: key, api_secret: secret });
        }
    });
    if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
        list.push({
            label: 'account_default',
            cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
            api_key: process.env.CLOUDINARY_API_KEY,
            api_secret: process.env.CLOUDINARY_API_SECRET
        });
    }
    return list;
}

/* توزيع الطلبات بالتناوب بين الحسابات المتاحة */
var cloudinaryNextIndex = 0;

function uploadBufferToAccount(account, buffer, folder) {
    return new Promise(function(resolve, reject) {
        var stream = cloudinary.uploader.upload_stream({
            folder: folder,
            resource_type: 'auto',
            cloud_name: account.cloud_name,
            api_key: account.api_key,
            api_secret: account.api_secret
        }, function(error, result) {
            if (error || !result) {
                reject(error || new Error('empty_result'));
                return;
            }
            resolve(result);
        });
        stream.end(buffer);
    });
}

app.post('/api/upload', userAuthRequired, function(req, res) {
    var accounts = getCloudinaryAccounts();
    if (accounts.length === 0) {
        return res.status(503).json({
            error: 'cloudinary_not_configured',
            message: 'رفع الملفات غير مهيأ. أضف مفاتيح Cloudinary في Environment Variables (مثل CLOUDINARY_CLOUD_NAME_1 وCLOUDINARY_API_KEY_1 وCLOUDINARY_API_SECRET_1).'
        });
    }
    upload.single('file')(req, res, function(err) {
        if (err) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(413).json({ error: 'file_too_large', message: 'الملف أكبر من 10 ميغابايت' });
            }
            if (err.message === 'unsupported_type') {
                return res.status(400).json({ error: 'unsupported_type', message: 'الملف يجب أن يكون صورة أو PDF' });
            }
            console.error('Upload error:', err);
            return res.status(400).json({ error: 'upload_failed' });
        }
        if (!req.file) {
            return res.status(400).json({ error: 'no_file', message: 'لم يُرسل أي ملف' });
        }
        var folder = 'studyportal/' + req.userId;
        /* ابدأ من الحساب التالي في الدورة، وإن فشل انتقل إلى الحساب الموالي */
        var startIdx = cloudinaryNextIndex % accounts.length;
        cloudinaryNextIndex = (startIdx + 1) % accounts.length;
        var lastError = null;
        var tryAccount = function(offset) {
            if (offset >= accounts.length) {
                console.error('Cloudinary upload failed on all accounts:', accounts.length, lastError && lastError.message);
                return res.status(502).json({ error: 'upload_failed', message: 'فشل رفع الملف إلى خدمة التخزين' });
            }
            var account = accounts[(startIdx + offset) % accounts.length];
            uploadBufferToAccount(account, req.file.buffer, folder).then(function(result) {
                res.json({
                    ok: true,
                    url: result.secure_url,
                    publicId: result.public_id,
                    resourceType: result.resource_type,
                    format: result.format,
                    bytes: result.bytes,
                    cloudName: account.cloud_name
                });
            }).catch(function(uploadErr) {
                lastError = uploadErr;
                console.error('Cloudinary upload error (' + account.label + '):', uploadErr && (uploadErr.message || uploadErr));
                tryAccount(offset + 1);
            });
        };
        tryAccount(0);
    });
});

app.delete('/api/upload', userAuthRequired, async function(req, res) {
    var publicId = req.query.publicId || (req.body && req.body.publicId);
    var resourceType = req.query.resourceType || (req.body && req.body.resourceType) || 'raw';
    if (!publicId) {
        return res.status(400).json({ error: 'missing_public_id' });
    }
    var prefix = 'studyportal/' + req.userId + '/';
    if (String(publicId).indexOf(prefix) !== 0) {
        return res.status(403).json({ error: 'forbidden' });
    }
    var accounts = getCloudinaryAccounts();
    if (accounts.length === 0) {
        return res.status(503).json({ error: 'cloudinary_not_configured' });
    }
    var rt = resourceType === 'image' ? 'image' : 'raw';
    var destroyed = false;
    for (var i = 0; i < accounts.length; i++) {
        var acc = accounts[i];
        try {
            var r = await cloudinary.uploader.destroy(publicId, {
                resource_type: rt,
                invalidate: true,
                cloud_name: acc.cloud_name,
                api_key: acc.api_key,
                api_secret: acc.api_secret
            });
            if (r && r.result === 'ok') { destroyed = true; break; }
        } catch (destroyErr) {
            console.error('Cloudinary destroy error (' + acc.label + '):', destroyErr && (destroyErr.message || destroyErr));
        }
    }
    res.json({ ok: true, destroyed: destroyed });
});

/* ============================================================
   المرحلة 11: الاجتماعية — أصدقاء + تحديات + مجموعات + مسابقات WebSocket
   التخزين في user_data.extras.social (بدون جدول جديد)
   ============================================================ */

function socialNorm(s) {
    s = (s && typeof s === 'object') ? s : {};
    return {
        friends: Array.isArray(s.friends) ? s.friends : [],
        requests: Array.isArray(s.requests) ? s.requests : [],
        sentRequests: Array.isArray(s.sentRequests) ? s.sentRequests : [],
        challenges: Array.isArray(s.challenges) ? s.challenges : [],
        groups: Array.isArray(s.groups) ? s.groups : [],
        quizStats: (s.quizStats && typeof s.quizStats === 'object') ? s.quizStats : { played: 0, wins: 0, bestScore: 0 }
    };
}

async function socialRead(userId) {
    var ud = (await db.getUserData(userId)) || {};
    var extras = parseJsonField(ud.extras, {});
    if (!extras || typeof extras !== 'object') extras = {};
    return { ud: ud, extras: extras, social: socialNorm(extras.social) };
}

async function socialWrite(userId, ctx) {
    ctx.extras.social = ctx.social;
    await db.saveUserData(userId, {
        subjects: parseJsonField(ctx.ud.subjects, []),
        timetable: parseJsonField(ctx.ud.timetable, {}),
        homework: parseJsonField(ctx.ud.homework, []),
        preparation: parseJsonField(ctx.ud.preparation, {}),
        prepChecked: parseJsonField(ctx.ud.prep_checked, { date: null, checked: {} }),
        extras: ctx.extras,
        lang: ctx.ud.lang || 'ar',
        darkMode: !!ctx.ud.dark_mode
    });
}

function socialNewId(prefix) {
    return prefix + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
}

function socialCode(n, alphabet) {
    var chars = alphabet || 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var out = '';
    var bytes = crypto.randomBytes(n);
    for (var i = 0; i < n; i++) out += chars[bytes[i] % chars.length];
    return out;
}

function socialFindFriend(social, id) {
    for (var i = 0; i < social.friends.length; i++) {
        if (String(social.friends[i].id) === String(id)) return social.friends[i];
    }
    return null;
}

function socialFindMember(members, id) {
    for (var i = 0; i < members.length; i++) {
        if (String(members[i].id) === String(id)) return true;
    }
    return false;
}

/* تحديث تقدم تحديات مستخدم (تُستدعى من complete-task ومن مسار التقدم اليدوي):
   ترجع { bonus: عدد النقاط الممنوحة } */
async function socialAdvanceChallenges(userId, delta, onlyId) {
    var ctxA = await socialRead(userId);
    var list = ctxA.social.challenges.filter(function(c) {
        return c && c.status === 'active' && (!onlyId || String(c.id) === String(onlyId));
    });
    if (list.length === 0) return { bonus: 0, completed: [] };

    var others = {};
    var target = parseInt(delta, 10) || 1;
    if (target < 1) target = 1;
    var completed = [];
    var bonus = 0;

    for (var i = 0; i < list.length; i++) {
        var ch = list[i];
        var tgt = Math.max(1, parseInt(ch.target, 10) || 1);
        ch.myProgress = Math.min(tgt, (parseInt(ch.myProgress, 10) || 0) + target);
        var oppId = ch.oppId;
        if (!others[oppId]) others[oppId] = await socialRead(oppId);
        var ctxB = others[oppId];
        var chB = null;
        for (var k = 0; k < ctxB.social.challenges.length; k++) {
            if (String(ctxB.social.challenges[k].id) === String(ch.id)) { chB = ctxB.social.challenges[k]; break; }
        }
        if (chB) {
            chB.oppProgress = ch.myProgress;
        }
        if (ch.myProgress >= tgt) {
            var now = new Date().toISOString();
            ch.status = 'won';
            ch.finishedAt = now;
            if (chB) { chB.status = 'lost'; chB.finishedAt = now; }
            if (!ch.rewarded) {
                ch.rewarded = true;
                bonus += 30;
                try { await db.updateUserPoints(userId, 30); } catch (e) { console.error('Challenge bonus error:', e.message); }
            }
            completed.push(ch.id);
        }
    }

    await socialWrite(userId, ctxA);
    var oppIds = Object.keys(others);
    for (var j = 0; j < oppIds.length; j++) {
        await socialWrite(oppIds[j], others[oppIds[j]]);
    }
    return { bonus: bonus, completed: completed };
}

/* اسم مختصر لاستخدامه من complete-task */
async function socialBumpChallenges(userId, delta) {
    return socialAdvanceChallenges(userId, delta, null);
}

/* ---------- GET /api/social ---------- */
/* إحصائيات المجتمع: كل المستخدمين */
app.get('/api/social/global-stats', userAuthRequired, async function(req, res) {
    async function one(sql) {
        try { var r = await db.pool.query(sql); return (r.rows[0] && (r.rows[0].n || 0)) || 0; } catch (e) { return 0; }
    }
    try {
        var users = await one('SELECT COUNT(*)::int AS n FROM users');
        var accounts = await one('SELECT COUNT(*)::int AS n FROM accounts');
        var points = await one('SELECT COALESCE(SUM(points), 0)::int AS n FROM user_stats');
        var bestStreak = await one('SELECT COALESCE(MAX(longest_streak), 0)::int AS n FROM user_stats');
        var activeWeek = await one("SELECT COUNT(*)::int AS n FROM user_data WHERE updated_at > NOW() - INTERVAL '7 days'");
        var papers = await one('SELECT COALESCE(SUM(current_value), 0)::int AS n FROM daily_progress');
        res.json({ ok: true, users: users, accounts: accounts, points: points, bestStreak: bestStreak, activeWeek: activeWeek, papers: papers });
    } catch (err) {
        console.error('Global stats error:', err);
        res.status(500).json({ ok: false, error: 'server_error' });
    }
});

app.get('/api/social', userAuthRequired, async function(req, res) {
    try {
        var ctx = await socialRead(req.userId);
        var users = [];
        try { users = await db.getUsersByAccount(req.accountId); } catch (e) { users = []; }
        var others = users.filter(function(u) { return String(u.id) !== String(req.userId); }).map(function(u) {
            return { id: u.id, name: u.name, avatar: u.avatar || '' };
        });
        res.json({
            ok: true,
            social: ctx.social,
            users: others,
            user: { id: req.userId, name: req.userName },
            wsPath: '/ws',
            realtime: { provider: socialRealtimeProvider() },
            quizRooms: await socialRoomList()
        });
    } catch (err) {
        console.error('Social get error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* ---------- طلب صداقة ---------- */
app.post('/api/social/friends/request', userAuthRequired, async function(req, res) {
    try {
        var body = req.body || {};
        var other = null;
        if (body.friendId != null) {
            other = await db.findUserById(parseInt(body.friendId, 10));
        } else if ((body.name || '').trim()) {
            other = await db.findUserByName(req.accountId, (body.name || '').trim());
        }
        if (!other || other.account_id !== req.accountId) {
            return res.status(404).json({ error: 'user_not_found', message: 'لا يوجد مستخدم بهذا الاسم' });
        }
        if (String(other.id) === String(req.userId)) {
            return res.status(400).json({ error: 'self', message: 'لا يمكنك إضافة نفسك' });
        }
        var ctxA = await socialRead(req.userId);
        var ctxB = await socialRead(other.id);
        if (socialFindFriend(ctxA.social, other.id)) {
            return res.status(409).json({ error: 'already_friends', message: 'أنتما صديقان بالفعل' });
        }
        if (ctxA.social.requests.some(function(r) { return String(r.id) === String(other.id); })) {
            return res.status(409).json({ error: 'incoming_exists', message: 'لديك طلب منه — اقبله من قائمة الطلبات' });
        }
        if (ctxA.social.sentRequests.some(function(r) { return String(r.id) === String(other.id); })) {
            return res.status(409).json({ error: 'already_sent', message: 'الطلب مرسل بالفعل' });
        }
        var now = new Date().toISOString();
        ctxB.social.requests = ctxB.social.requests.filter(function(r) { return String(r.id) !== String(req.userId); });
        ctxB.social.requests.push({ id: req.userId, name: req.userName, at: now });
        ctxA.social.sentRequests = ctxA.social.sentRequests.filter(function(r) { return String(r.id) !== String(other.id); });
        ctxA.social.sentRequests.push({ id: other.id, name: other.name, at: now });
        await socialWrite(other.id, ctxB);
        await socialWrite(req.userId, ctxA);
        res.json({ ok: true, social: ctxA.social, message: 'تم إرسال طلب الصداقة' });
    } catch (err) {
        console.error('Friend request error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* ---------- قبول/رفض طلب صداقة ---------- */
app.post('/api/social/friends/respond', userAuthRequired, async function(req, res) {
    try {
        var body = req.body || {};
        var fromId = parseInt(body.fromId, 10);
        var accept = !!body.accept;
        var ctxA = await socialRead(req.userId);
        var pending = ctxA.social.requests.filter(function(r) { return String(r.id) === String(fromId); })[0];
        if (!pending) {
            return res.status(404).json({ error: 'not_found', message: 'لا يوجد طلب صداقة' });
        }
        ctxA.social.requests = ctxA.social.requests.filter(function(r) { return String(r.id) !== String(fromId); });
        var other = await db.findUserById(fromId);
        var ctxB = null;
        if (other && other.account_id === req.accountId) {
            ctxB = await socialRead(fromId);
            ctxB.social.sentRequests = ctxB.social.sentRequests.filter(function(r) { return String(r.id) !== String(req.userId); });
        }
        if (accept && ctxB) {
            var now = new Date().toISOString();
            if (!socialFindFriend(ctxA.social, fromId)) ctxA.social.friends.push({ id: fromId, name: other.name, since: now });
            if (!socialFindFriend(ctxB.social, req.userId)) ctxB.social.friends.push({ id: req.userId, name: req.userName, since: now });
            ctxA.social.sentRequests = ctxA.social.sentRequests.filter(function(r) { return String(r.id) !== String(fromId); });
            ctxB.social.requests = ctxB.social.requests.filter(function(r) { return String(r.id) !== String(req.userId); });
        }
        await socialWrite(req.userId, ctxA);
        if (ctxB) await socialWrite(fromId, ctxB);
        res.json({ ok: true, social: ctxA.social, message: accept ? 'تمت الإضافة إلى الأصدقاء' : 'تم رفض الطلب' });
    } catch (err) {
        console.error('Friend respond error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* ---------- حذف صديق ---------- */
app.delete('/api/social/friends/:id', userAuthRequired, async function(req, res) {
    try {
        var otherId = parseInt(req.params.id, 10);
        var ctxA = await socialRead(req.userId);
        ctxA.social.friends = ctxA.social.friends.filter(function(f) { return String(f.id) !== String(otherId); });
        ctxA.social.requests = ctxA.social.requests.filter(function(r) { return String(r.id) !== String(otherId); });
        ctxA.social.sentRequests = ctxA.social.sentRequests.filter(function(r) { return String(r.id) !== String(otherId); });
        await socialWrite(req.userId, ctxA);
        var other = await db.findUserById(otherId);
        if (other && other.account_id === req.accountId) {
            var ctxB = await socialRead(otherId);
            ctxB.social.friends = ctxB.social.friends.filter(function(f) { return String(f.id) !== String(req.userId); });
            ctxB.social.requests = ctxB.social.requests.filter(function(r) { return String(r.id) !== String(req.userId); });
            ctxB.social.sentRequests = ctxB.social.sentRequests.filter(function(r) { return String(r.id) !== String(req.userId); });
            await socialWrite(otherId, ctxB);
        }
        res.json({ ok: true, social: ctxA.social });
    } catch (err) {
        console.error('Friend delete error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* ---------- إنشاء تحدٍّ ---------- */
app.post('/api/social/challenges', userAuthRequired, async function(req, res) {
    try {
        var body = req.body || {};
        var friendId = parseInt(body.friendId, 10);
        var title = String(body.title || '').trim().slice(0, 60) || 'تحدي مراجعة';
        var subject = String(body.subject || '').trim().slice(0, 40);
        var target = parseInt(body.target, 10) || 10;
        if (target < 1) target = 1;
        if (target > 999) target = 999;

        var ctxA = await socialRead(req.userId);
        var friend = socialFindFriend(ctxA.social, friendId);
        if (!friend) {
            return res.status(403).json({ error: 'not_friend', message: 'أضف المستخدم كصديق أولاً' });
        }
        var ctxB = await socialRead(friendId);
        var other = await db.findUserById(friendId);
        if (!other || other.account_id !== req.accountId) {
            return res.status(403).json({ error: 'forbidden', message: 'غير مسموح' });
        }
        var id = socialNewId('ch_');
        var now = new Date().toISOString();
        var common = { id: id, title: title, subject: subject, target: target, status: 'active', createdAt: now, finishedAt: null, rewarded: false };
        var mine = Object.assign({}, common, { myProgress: 0, oppProgress: 0, oppId: friendId, oppName: other.name });
        var theirs = Object.assign({}, common, { myProgress: 0, oppProgress: 0, oppId: req.userId, oppName: req.userName });
        ctxA.social.challenges.unshift(mine);
        ctxB.social.challenges.unshift(theirs);
        await socialWrite(req.userId, ctxA);
        await socialWrite(friendId, ctxB);
        res.json({ ok: true, social: ctxA.social, challenge: mine, message: 'تم إنشاء التحدي' });
    } catch (err) {
        console.error('Challenge create error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* ---------- تقدّم يدوي في تحدٍّ (+1) ---------- */
app.post('/api/social/challenges/:id/progress', userAuthRequired, async function(req, res) {
    try {
        var delta = parseInt(req.body && req.body.delta, 10) || 1;
        var out = await socialAdvanceChallenges(req.userId, delta, req.params.id);
        var ctx = await socialRead(req.userId);
        res.json({ ok: true, social: ctx.social, bonus: out.bonus, completed: out.completed });
    } catch (err) {
        console.error('Challenge progress error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* ---------- حذف تحدٍّ ---------- */
app.delete('/api/social/challenges/:id', userAuthRequired, async function(req, res) {
    try {
        var cid = String(req.params.id);
        var ctxA = await socialRead(req.userId);
        var ch = ctxA.social.challenges.filter(function(c) { return String(c.id) === cid; })[0];
        ctxA.social.challenges = ctxA.social.challenges.filter(function(c) { return String(c.id) !== cid; });
        await socialWrite(req.userId, ctxA);
        if (ch && ch.oppId != null) {
            var other = await db.findUserById(ch.oppId);
            if (other && other.account_id === req.accountId) {
                var ctxB = await socialRead(ch.oppId);
                ctxB.social.challenges = ctxB.social.challenges.filter(function(c) { return String(c.id) !== cid; });
                await socialWrite(ch.oppId, ctxB);
            }
        }
        res.json({ ok: true, social: ctxA.social });
    } catch (err) {
        console.error('Challenge delete error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* ---------- إنشاء مجموعة ---------- */
app.post('/api/social/groups', userAuthRequired, async function(req, res) {
    try {
        var name = String((req.body && req.body.name) || '').trim().slice(0, 40);
        if (name.length < 2) {
            return res.status(400).json({ error: 'invalid_name', message: 'اسم المجموعة قصير (حرفان على الأقل)' });
        }
        var code = '';
        for (var tries = 0; tries < 10; tries++) {
            code = socialCode(6);
            var used = await socialGroupCodeUsed(req.accountId, code, null);
            if (!used) break;
            code = '';
        }
        if (!code) code = socialCode(8);
        var group = {
            id: socialNewId('gr_'),
            name: name,
            code: code,
            ownerId: req.userId,
            members: [{ id: req.userId, name: req.userName }],
            createdAt: new Date().toISOString()
        };
        var ctx = await socialRead(req.userId);
        ctx.social.groups.push(group);
        await socialWrite(req.userId, ctx);
        res.json({ ok: true, social: ctx.social, group: group, message: 'تم إنشاء المجموعة. كود الدعوة: ' + code });
    } catch (err) {
        console.error('Group create error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

async function socialGroupCodeUsed(accountId, code, exceptGroupId) {
    try {
        var users = await db.getUsersByAccount(accountId);
        for (var i = 0; i < users.length; i++) {
            var ctx = await socialRead(users[i].id);
            for (var j = 0; j < ctx.social.groups.length; j++) {
                var g = ctx.social.groups[j];
                if (g && g.code && String(g.code).toUpperCase() === String(code).toUpperCase() && String(g.id) !== String(exceptGroupId)) {
                    return true;
                }
            }
        }
    } catch (e) { /* تجاهل */ }
    return false;
}

/* البحث عن مجموعة بالكود داخل مستخدمي الحساب */
async function socialFindGroupByCode(accountId, code) {
    var users = await db.getUsersByAccount(accountId);
    for (var i = 0; i < users.length; i++) {
        var ctx = await socialRead(users[i].id);
        for (var j = 0; j < ctx.social.groups.length; j++) {
            var g = ctx.social.groups[j];
            if (g && g.code && String(g.code).toUpperCase() === String(code).toUpperCase()) {
                return { group: g, ownerUserId: users[i].id };
            }
        }
    }
    return null;
}

/* ---------- الانضمام لمجموعة بالكود ---------- */
app.post('/api/social/groups/join', userAuthRequired, async function(req, res) {
    try {
        var code = String((req.body && req.body.code) || '').trim().toUpperCase();
        if (!code) {
            return res.status(400).json({ error: 'missing_code', message: 'أدخل كود المجموعة' });
        }
        var found = await socialFindGroupByCode(req.accountId, code);
        if (!found) {
            return res.status(404).json({ error: 'group_not_found', message: 'لا توجد مجموعة بهذا الكود' });
        }
        var group = found.group;
        if (!socialFindMember(group.members, req.userId)) {
            group.members.push({ id: req.userId, name: req.userName });
        }
        await socialSyncGroupMembers(req.accountId, group, req.userId);
        var ctx = await socialRead(req.userId);
        if (!ctx.social.groups.some(function(g) { return String(g.id) === String(group.id); })) {
            ctx.social.groups.push({
                id: group.id, name: group.name, code: group.code, ownerId: group.ownerId,
                members: group.members.slice(), createdAt: group.createdAt
            });
            await socialWrite(req.userId, ctx);
        }
        res.json({ ok: true, social: ctx.social, group: group, message: 'انضممت إلى مجموعة ' + group.name });
    } catch (err) {
        console.error('Group join error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* مزامنة نسخة المجموعة عند كل أعضائها */
async function socialSyncGroupMembers(accountId, group, skipUserId) {
    var seen = {};
    for (var i = 0; i < group.members.length; i++) {
        var mid = group.members[i].id;
        if (String(mid) === String(skipUserId) || seen[String(mid)]) continue;
        seen[String(mid)] = true;
        var other = await db.findUserById(mid);
        if (!other || other.account_id !== accountId) continue;
        var ctx = await socialRead(mid);
        var found = false;
        for (var j = 0; j < ctx.social.groups.length; j++) {
            if (String(ctx.social.groups[j].id) === String(group.id)) {
                ctx.social.groups[j].members = group.members.slice();
                ctx.social.groups[j].name = group.name;
                ctx.social.groups[j].ownerId = group.ownerId;
                found = true;
                break;
            }
        }
        if (!found) {
            ctx.social.groups.push({
                id: group.id, name: group.name, code: group.code, ownerId: group.ownerId,
                members: group.members.slice(), createdAt: group.createdAt
            });
        }
        await socialWrite(mid, ctx);
    }
}

/* ---------- مغادرة مجموعة ---------- */
app.post('/api/social/groups/:id/leave', userAuthRequired, async function(req, res) {
    try {
        var gid = String(req.params.id);
        var ctx = await socialRead(req.userId);
        var group = ctx.social.groups.filter(function(g) { return String(g.id) === gid; })[0];
        if (!group) {
            return res.status(404).json({ error: 'not_found', message: 'المجموعة غير موجودة' });
        }
        group.members = (group.members || []).filter(function(m) { return String(m.id) !== String(req.userId); });
        if (group.members.length === 0) {
            ctx.social.groups = ctx.social.groups.filter(function(g) { return String(g.id) !== gid; });
            await socialWrite(req.userId, ctx);
            res.json({ ok: true, social: ctx.social });
            return;
        }
        if (String(group.ownerId) === String(req.userId)) {
            group.ownerId = group.members[0].id;
        }
        ctx.social.groups = ctx.social.groups.filter(function(g) { return String(g.id) !== gid; });
        await socialWrite(req.userId, ctx);
        await socialSyncGroupMembers(req.accountId, group, req.userId);
        var fresh = await socialRead(req.userId);
        res.json({ ok: true, social: fresh.social, message: 'غادرت المجموعة' });
    } catch (err) {
        console.error('Group leave error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* ---------- ترتيب أعضاء مجموعة حسب النقاط ---------- */
app.get('/api/social/groups/:id/leaderboard', userAuthRequired, async function(req, res) {
    try {
        var gid = String(req.params.id);
        var ctx = await socialRead(req.userId);
        var group = ctx.social.groups.filter(function(g) { return String(g.id) === gid; })[0];
        if (!group) {
            return res.status(404).json({ error: 'not_found', message: 'المجموعة غير موجودة' });
        }
        var rows = [];
        for (var i = 0; i < (group.members || []).length; i++) {
            var m = group.members[i];
            var pts = 0;
            try {
                var st = await db.getUserStats(m.id);
                pts = (st && st.points) || 0;
            } catch (e) { pts = 0; }
            rows.push({ id: m.id, name: m.name, points: pts, isMe: String(m.id) === String(req.userId) });
        }
        rows.sort(function(a, b) { return b.points - a.points; });
        res.json({ ok: true, groupId: gid, name: group.name, leaderboard: rows });
    } catch (err) {
        console.error('Group leaderboard error:', err);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* ---------- محادثات المجموعات: تُحفظ في Postgres وتُنشر فوراً عبر Ably ---------- */
function socialFindGroupIn(social, gid) {
    var groups = (social && social.groups) || [];
    for (var i = 0; i < groups.length; i++) {
        if (String(groups[i].id) === String(gid)) return groups[i];
    }
    return null;
}

function socialPublishGroup(group, obj) {
    if (!group) return;
    if (socialWss) {
        var ids = {};
        (group.members || []).forEach(function(m) { ids[String(m.id)] = true; });
        var data = JSON.stringify(obj);
        socialWss.clients.forEach(function(c) {
            if (c.readyState === 1 && c.userId != null && ids[String(c.userId)]) {
                try { c.send(data); } catch (e) { /* تجاهل */ }
            }
        });
    }
    socialPublishAbly('group:' + String(group.id), obj);
}

app.get('/api/social/groups/:id/messages', userAuthRequired, async function(req, res) {
    try {
        var ctx = await socialRead(req.userId);
        var group = socialFindGroupIn(ctx.social, req.params.id);
        if (!group) return res.status(404).json({ error: 'not_found', message: 'المجموعة غير موجودة' });
        var messages = await db.getGroupMessages(req.accountId, group.id, 80);
        res.json({ ok: true, groupId: String(group.id), messages: messages });
    } catch (err) {
        console.error('Group messages get error:', err.message);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

app.post('/api/social/groups/:id/messages', userAuthRequired, async function(req, res) {
    try {
        var ctx = await socialRead(req.userId);
        var group = socialFindGroupIn(ctx.social, req.params.id);
        if (!group) return res.status(404).json({ error: 'not_found', message: 'المجموعة غير موجودة' });
        var body = String((req.body && req.body.body) || '').trim();
        if (!body) return res.status(400).json({ error: 'empty', message: 'اكتب الرسالة أولاً' });
        if (body.length > 1000) body = body.slice(0, 1000);
        var msg = await db.addGroupMessage(req.accountId, group.id, req.userId, req.userName, body);
        socialPublishGroup(group, { type: 'group:message', groupId: String(group.id), message: msg });
        res.json({ ok: true, message: msg });
    } catch (err) {
        console.error('Group messages post error:', err.message);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

/* ============================================================
   مسابقات مباشرة عبر WebSocket (/ws)
   ============================================================ */

var socialRoomTimers = Object.create(null);
var socialRoomLocks = Object.create(null);
var socialWss = null;

/* Ably: WebSocket خارجي (حالة الغرف في Postgres وليس في ذاكرة Render) */
var ABLY_API_KEY = process.env.ABLY_API_KEY || '';
var ablyRest = null;
if (ABLY_API_KEY) {
    try {
        ablyRest = new Ably.Rest({ key: ABLY_API_KEY });
        console.log('✓ Ably مهيأ للرسائل الخارجية (WebSocket)');
    } catch (e) {
        ablyRest = null;
        console.error('✗ فشل تهيئة Ably:', e.message);
    }
} else {
    console.log('ℹ ABLY_API_KEY غير موجود — المسابقات تستخدم WebSocket المحلي مؤقتاً');
}

function socialRealtimeProvider() {
    return ablyRest ? 'ably' : 'local';
}

function socialRoomChannel(code) {
    return 'quiz:' + String(code || '').toUpperCase();
}

function socialPublishAbly(channelName, obj) {
    if (!ablyRest) return;
    try {
        ablyRest.channels.get(channelName).publish('message', obj).catch(function(e) {
            console.error('Ably publish error:', (e && e.message) || e);
        });
    } catch (e) {
        console.error('Ably publish error:', (e && e.message) || e);
    }
}

function socialLockRoom(code, fn) {
    var key = String(code || '').toUpperCase();
    var prev = socialRoomLocks[key] || Promise.resolve();
    var run = prev.then(function() { return fn(); }, function() { return fn(); });
    socialRoomLocks[key] = run.then(function() {}, function() {});
    return run;
}

function socialClearRoomTimer(code) {
    var key = String(code || '').toUpperCase();
    var t = socialRoomTimers[key];
    if (t) { clearTimeout(t); delete socialRoomTimers[key]; }
}

function socialSchedule(code, fn, delay) {
    var key = String(code || '').toUpperCase();
    socialClearRoomTimer(key);
    var t = setTimeout(function() {
        delete socialRoomTimers[key];
        Promise.resolve(fn(key)).catch(function(e) {
            console.error('Quiz timer error:', (e && e.message) || e);
        });
    }, Math.max(30, delay || 0));
    if (t.unref) t.unref();
    socialRoomTimers[key] = t;
}

async function socialRoomList() {
    var all = await db.quizRoomListAll();
    return all.map(function(room) { return quizEngine.publicRoom(room); })
        .sort(function(a, b) { return b.createdAt - a.createdAt; });
}

function socialParseCookies(header) {
    var out = {};
    String(header || '').split(';').forEach(function(part) {
        var i = part.indexOf('=');
        if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    });
    return out;
}

function socialWsSend(ws, obj) {
    try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); } catch (e) { /* تجاهل */ }
}

function socialBroadcastRoom(room, obj) {
    if (!room) return;
    if (socialWss) {
        var ids = {};
        (room.players || []).forEach(function(p) { ids[String(p.id)] = true; });
        var data = JSON.stringify(obj);
        socialWss.clients.forEach(function(c) {
            if (c.readyState === 1 && c.userId != null && ids[String(c.userId)]) {
                try { c.send(data); } catch (e) { /* تجاهل */ }
            }
        });
    }
    socialPublishAbly(socialRoomChannel(room.code), obj);
}

async function socialBroadcastRoomList() {
    var rooms = [];
    try { rooms = await socialRoomList(); } catch (e) { rooms = []; }
    var payload = { type: 'quiz:rooms', rooms: rooms };
    if (socialWss) {
        var data = JSON.stringify(payload);
        socialWss.clients.forEach(function(c) {
            if (c.readyState === 1 && c.userId != null) {
                try { c.send(data); } catch (e) { /* تجاهل */ }
            }
        });
    }
    socialPublishAbly('quiz:rooms', payload);
}

/* كل عمليات الغرف تُقرأ وتُحفظ في Postgres حتى لا تضيع عند إعادة تشغيل Render */

async function socialRevealRoom(room) {
    if (!room || room.status !== 'playing' || room.phase === 'reveal') return;
    socialClearRoomTimer(room.code);
    var q = quizEngine.currentQuestion(room);
    var answers = {};
    Object.keys(room.answers || {}).forEach(function(uid) { answers[uid] = room.answers[uid].answer; });
    room.phase = 'reveal';
    room.revealEndsAt = Date.now() + 3500;
    await db.quizRoomSave(room);
    socialBroadcastRoom(room, {
        type: 'quiz:reveal',
        index: room.qIndex,
        total: room.questions.length,
        correct: q ? q.a : -1,
        answers: answers,
        ranking: quizEngine.ranking(room)
    });
    socialSchedule(room.code, socialTimerNext, 3500);
}

async function socialTimerReveal(code) {
    return socialLockRoom(code, async function() {
        var room = await db.quizRoomGet(code);
        if (!room || room.status !== 'playing' || room.phase === 'reveal') return;
        await socialRevealRoom(room);
    });
}

async function socialTimerNext(code) {
    return socialLockRoom(code, async function() {
        var room = await db.quizRoomGet(code);
        if (!room || room.status !== 'playing' || room.phase !== 'reveal') return;
        await socialNextRoom(room);
    });
}

/* يُستدعى داخل قفل الغرفة */
async function socialNextRoom(room) {
    if (!room || room.status !== 'playing') return;
    socialClearRoomTimer(room.code);
    var q = quizEngine.nextQuestion(room);
    if (!q) { await socialFinishRoom(room); return; }
    room.phase = 'question';
    room.questionEndsAt = Date.now() + 15000;
    delete room.revealEndsAt;
    await db.quizRoomSave(room);
    socialBroadcastRoom(room, {
        type: 'quiz:question',
        index: room.qIndex,
        total: room.questions.length,
        question: q.q,
        options: q.options,
        durationMs: 15000,
        scores: quizEngine.ranking(room)
    });
    socialSchedule(room.code, socialTimerReveal, 15000);
}

async function socialAwardQuiz(room, result) {
    if (!room || room.awarded) return;
    room.awarded = true;
    var winnerId = result.winnerId;
    for (var i = 0; i < room.players.length; i++) {
        var p = room.players[i];
        try {
            var ctx = await socialRead(p.id);
            var qs = ctx.social.quizStats || { played: 0, wins: 0, bestScore: 0 };
            qs.played = (qs.played || 0) + 1;
            if (winnerId != null && String(winnerId) === String(p.id)) qs.wins = (qs.wins || 0) + 1;
            if ((p.score || 0) > (qs.bestScore || 0)) qs.bestScore = p.score || 0;
            ctx.social.quizStats = qs;
            await socialWrite(p.id, ctx);
            var pts = (winnerId != null && String(winnerId) === String(p.id)) ? 25 : 10;
            if (p.score > 0 || winnerId === p.id) await db.updateUserPoints(p.id, pts);
        } catch (e) {
            console.error('Quiz award error:', e.message);
        }
    }
}

/* يُستدعى داخل قفل الغرفة */
async function socialFinishRoom(room) {
    if (!room) return;
    socialClearRoomTimer(room.code);
    room.phase = 'finished';
    var result = quizEngine.finishGame(room);
    await db.quizRoomSave(room);
    socialBroadcastRoom(room, {
        type: 'quiz:finished',
        ranking: result.ranking,
        winnerId: result.winnerId
    });
    var awardPromise = socialAwardQuiz(room, result).catch(function(e) { console.error('Quiz award error:', e.message); });
    await socialBroadcastRoomList();
    await awardPromise;
}

async function socialQuizLeave(userId, code) {
    var key = String(code || '').toUpperCase();
    return socialLockRoom(key, async function() {
        var room = await db.quizRoomGet(key);
        if (!room) return { ok: false, error: 'not_found' };
        quizEngine.removePlayer(room, userId);
        if (room.players.length === 0) {
            socialClearRoomTimer(room.code);
            await db.quizRoomDelete(room.code);
            await socialBroadcastRoomList();
            return { ok: true, deleted: true };
        }
        await db.quizRoomSave(room);
        if (room.status === 'playing' && room.phase !== 'reveal' && quizEngine.allAnswered(room)) {
            await socialRevealRoom(room);
        }
        socialBroadcastRoom(room, { type: 'quiz:room', room: quizEngine.publicRoom(room) });
        return { ok: true };
    });
}

/* إخراج المستخدم من أي غرفة أخرى قبل إنشاء/الانضمام */
async function socialDetachUser(userId, exceptCode) {
    var all = [];
    try { all = await db.quizRoomListAll(); } catch (e) { all = []; }
    var except = String(exceptCode || '').toUpperCase();
    for (var i = 0; i < all.length; i++) {
        var r = all[i];
        if (!r || !r.code) continue;
        var rcode = String(r.code).toUpperCase();
        if (rcode === except) continue;
        if (!quizEngine.findPlayer(r, userId)) continue;
        await socialQuizLeave(userId, rcode);
    }
}

async function socialQuizCreate(host) {
    var code = '';
    for (var t = 0; t < 12; t++) {
        code = socialCode(4);
        if (!(await db.quizRoomGet(code))) break;
        code = '';
    }
    if (!code) {
        code = socialCode(5);
        while (await db.quizRoomGet(code)) code = socialCode(5);
    }
    var room = quizEngine.createRoom(code, host);
    room.phase = 'waiting';
    await db.quizRoomSave(room);
    socialBroadcastRoom(room, { type: 'quiz:room', room: quizEngine.publicRoom(room) });
    await socialBroadcastRoomList();
    return room;
}

async function socialQuizJoin(user, rawCode) {
    var code = String(rawCode || '').trim().toUpperCase();
    return socialLockRoom(code, async function() {
        var room = await db.quizRoomGet(code);
        if (!room) return { ok: false, error: 'room_not_found', message: 'الغرفة غير موجودة أو انتهت' };
        if (room.status === 'finished') return { ok: false, error: 'room_finished', message: 'انتهت هذه المسابقة' };
        var added = quizEngine.addPlayer(room, { id: user.id, name: user.name });
        if (!added) return { ok: false, error: 'join_failed', message: 'لم نتمكن من الانضمام' };
        await db.quizRoomSave(room);
        socialBroadcastRoom(room, { type: 'quiz:room', room: quizEngine.publicRoom(room), you: user.id, joinedId: user.id });
        var cq = null;
        if (room.status === 'playing') {
            var q = quizEngine.currentQuestion(room);
            if (q) {
                cq = {
                    type: 'quiz:question', index: room.qIndex, total: room.questions.length,
                    question: q.q, options: q.options, durationMs: 15000,
                    scores: quizEngine.ranking(room)
                };
            }
        }
        await socialBroadcastRoomList();
        return { ok: true, room: room, question: cq };
    });
}

async function socialQuizStart(userId, rawCode) {
    var code = String(rawCode || '').trim().toUpperCase();
    return socialLockRoom(code, async function() {
        var room = await db.quizRoomGet(code);
        if (!room) return { ok: false, error: 'not_in_room', message: 'أنت لست في غرفة' };
        if (String(room.hostId) !== String(userId)) return { ok: false, error: 'not_host', message: 'المضيف فقط يمكنه البدء' };
        if (room.status === 'playing') return { ok: true, room: room, alreadyPlaying: true };
        if (room.status === 'finished') {
            room.status = 'waiting';
            room.awarded = false;
            room.qIndex = -1;
            room.answers = {};
            room.players.forEach(function(p) { p.score = 0; });
            room.questions = [];
        }
        if (!quizEngine.startGame(room, 5)) return { ok: false, error: 'start_failed', message: 'تعذّر بدء المسابقة' };
        room.phase = 'starting';
        room.questionEndsAt = Date.now();
        delete room.revealEndsAt;
        await db.quizRoomSave(room);
        socialBroadcastRoom(room, { type: 'quiz:room', room: quizEngine.publicRoom(room) });
        await socialNextRoom(room);
        await socialBroadcastRoomList();
        return { ok: true, room: room };
    });
}

async function socialQuizAnswer(userId, rawCode, answer) {
    var code = String(rawCode || '').trim().toUpperCase();
    return socialLockRoom(code, async function() {
        var room = await db.quizRoomGet(code);
        if (!room) return { ok: false, error: 'not_in_room' };
        var out = quizEngine.submitAnswer(room, userId, answer);
        if (!out.ok) return out;
        await db.quizRoomSave(room);
        socialBroadcastRoom(room, {
            type: 'quiz:progress',
            answered: out.answered,
            total: room.players.length,
            ranking: quizEngine.ranking(room)
        });
        if (out.allAnswered) await socialRevealRoom(room);
        return out;
    });
}

async function socialHandleQuizMessage(ws, msg) {
    if (!msg || typeof msg !== 'object') return;
    var type = msg.type;

    if (type === 'ping') { socialWsSend(ws, { type: 'pong' }); return; }

    if (type === 'quiz:rooms') {
        var rooms = await socialRoomList();
        socialWsSend(ws, { type: 'quiz:rooms', rooms: rooms });
        return;
    }

    if (type === 'quiz:create') {
        if (ws.roomCode) { await socialQuizLeave(ws.userId, ws.roomCode); ws.roomCode = null; }
        await socialDetachUser(ws.userId, null);
        var room = await socialQuizCreate({ id: ws.userId, name: ws.userName });
        ws.roomCode = room.code;
        socialWsSend(ws, { type: 'quiz:room', room: quizEngine.publicRoom(room), you: ws.userId, host: true });
        return;
    }

    if (type === 'quiz:join') {
        var joinedCode = String(msg.code || '').trim().toUpperCase();
        if (ws.roomCode && ws.roomCode !== joinedCode) { await socialQuizLeave(ws.userId, ws.roomCode); ws.roomCode = null; }
        await socialDetachUser(ws.userId, joinedCode);
        var joined = await socialQuizJoin({ id: ws.userId, name: ws.userName }, joinedCode);
        if (!joined.ok) {
            socialWsSend(ws, { type: 'quiz:error', error: joined.error, message: joined.message });
            return;
        }
        ws.roomCode = joined.room.code;
        socialWsSend(ws, { type: 'quiz:room', room: quizEngine.publicRoom(joined.room), you: ws.userId });
        if (joined.question) socialWsSend(ws, joined.question);
        return;
    }

    if (type === 'quiz:leave') {
        if (ws.roomCode) { await socialQuizLeave(ws.userId, ws.roomCode); ws.roomCode = null; }
        return;
    }

    if (type === 'quiz:start') {
        if (!ws.roomCode) { socialWsSend(ws, { type: 'quiz:error', error: 'not_in_room', message: 'أنت لست في غرفة' }); return; }
        var started = await socialQuizStart(ws.userId, ws.roomCode);
        if (!started.ok) socialWsSend(ws, { type: 'quiz:error', error: started.error, message: started.message });
        return;
    }

    if (type === 'quiz:answer') {
        if (!ws.roomCode) { socialWsSend(ws, { type: 'quiz:error', error: 'not_in_room', message: 'أنت لست في غرفة' }); return; }
        var out = await socialQuizAnswer(ws.userId, ws.roomCode, msg.answer);
        socialWsSend(ws, { type: 'quiz:answer:ack', ok: out.ok, error: out.error, correct: out.correct });
        return;
    }
}

/* استرجاع الغرف الجارية من Postgres بعد أي إعادة تشغيل لـ Render */
async function socialRecoverRooms() {
    try {
        var all = await db.quizRoomListAll();
        var now = Date.now();
        var changed = false;
        for (var i = 0; i < all.length; i++) {
            var room = all[i];
            if (!room || !room.code) continue;
            var key = String(room.code).toUpperCase();
            if (room.status === 'playing') {
                if (!room.phase || room.phase === 'starting' || room.phase === 'question') {
                    if (room.questionEndsAt && room.questionEndsAt <= now) await socialTimerReveal(key);
                    else if (!socialRoomTimers[key] && room.questionEndsAt) socialSchedule(key, socialTimerReveal, room.questionEndsAt - now);
                } else if (room.phase === 'reveal') {
                    if (room.revealEndsAt && room.revealEndsAt <= now) await socialTimerNext(key);
                    else if (!socialRoomTimers[key] && room.revealEndsAt) socialSchedule(key, socialTimerNext, room.revealEndsAt - now);
                }
                continue;
            }
            var idle = now - (room.finishedAt || room.startedAt || room.createdAt || now);
            if ((room.status === 'waiting' && idle > 30 * 60 * 1000) ||
                (room.status === 'finished' && idle > 10 * 60 * 1000) ||
                ((room.players || []).length === 0 && idle > 2 * 60 * 1000)) {
                socialClearRoomTimer(key);
                await db.quizRoomDelete(key);
                changed = true;
            }
        }
        if (changed) await socialBroadcastRoomList();
    } catch (e) {
        console.error('Quiz recover error:', (e && e.message) || e);
    }
}

/* ---------- مسارات REST للمسابقات (العميل يستخدمها مع Ably) ---------- */
app.get('/api/social/quiz/token', userAuthRequired, async function(req, res) {
    if (!ablyRest) return res.status(400).json({ error: 'not_configured', message: 'WebSocket الخارجي غير مهيأ' });
    try {
        var tokenRequest = await ablyRest.auth.createTokenRequest({
            clientId: 'u' + req.userId,
            capability: { '*': ['subscribe'] },
            ttl: 60 * 60 * 1000
        });
        res.json(tokenRequest);
    } catch (err) {
        console.error('Ably token error:', err.message);
        res.status(500).json({ error: 'token_error', message: 'تعذر إنشاء رمز الاتصال' });
    }
});

app.get('/api/social/quiz/rooms', userAuthRequired, async function(req, res) {
    try {
        res.json({ ok: true, rooms: await socialRoomList() });
    } catch (err) {
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

app.post('/api/social/quiz/create', userAuthRequired, async function(req, res) {
    try {
        if (req.body && req.body.leaveCode) await socialQuizLeave(req.userId, req.body.leaveCode);
        await socialDetachUser(req.userId, null);
        var room = await socialQuizCreate({ id: req.userId, name: req.userName });
        res.json({ ok: true, room: quizEngine.publicRoom(room), you: req.userId, host: true });
    } catch (err) {
        console.error('Quiz create error:', err.message);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

app.post('/api/social/quiz/join', userAuthRequired, async function(req, res) {
    try {
        var code = String((req.body && req.body.code) || '').trim().toUpperCase();
        if (!code) return res.status(400).json({ error: 'bad_code', message: 'اكتب كود الغرفة' });
        if (req.body.leaveCode && String(req.body.leaveCode).toUpperCase() !== code) await socialQuizLeave(req.userId, req.body.leaveCode);
        await socialDetachUser(req.userId, code);
        var out = await socialQuizJoin({ id: req.userId, name: req.userName }, code);
        if (!out.ok) return res.status(404).json({ error: out.error, message: out.message });
        res.json({ ok: true, room: quizEngine.publicRoom(out.room), you: req.userId, question: out.question || null });
    } catch (err) {
        console.error('Quiz join error:', err.message);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

app.post('/api/social/quiz/rooms/:code/leave', userAuthRequired, async function(req, res) {
    try {
        var out = await socialQuizLeave(req.userId, req.params.code);
        res.json({ ok: true, deleted: !!out.deleted });
    } catch (err) {
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

app.post('/api/social/quiz/rooms/:code/start', userAuthRequired, async function(req, res) {
    try {
        var out = await socialQuizStart(req.userId, req.params.code);
        if (!out.ok) return res.status(400).json({ error: out.error, message: out.message });
        res.json({ ok: true });
    } catch (err) {
        console.error('Quiz start error:', err.message);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

app.post('/api/social/quiz/rooms/:code/answer', userAuthRequired, async function(req, res) {
    try {
        var out = await socialQuizAnswer(req.userId, req.params.code, req.body && req.body.answer);
        if (!out.ok) return res.status(400).json({ ok: false, error: out.error, message: 'لم تُقبل الإجابة' });
        res.json({ ok: true, correct: out.correct });
    } catch (err) {
        console.error('Quiz answer error:', err.message);
        res.status(500).json({ error: 'server_error', message: 'خطأ في السيرفر' });
    }
});

function attachSocialWebSocket(server) {
    socialWss = new WebSocketServer({ server: server, path: '/ws' });
    socialWss.on('connection', async function(ws, req) {
        ws.roomCode = null;
        try {
            var cookies = socialParseCookies(req.headers && req.headers.cookie);
            var token = cookies.user_token || null;
            if (!token) throw new Error('no_token');
            var payload = jwt.verify(token, JWT_SECRET);
            if (payload.type !== 'user') throw new Error('wrong_token');
            var user = await db.findUserById(payload.userId);
            if (!user || user.disabled) throw new Error('user_invalid');
            ws.userId = user.id;
            ws.userName = user.name;
        } catch (e) {
            try {
                ws.send(JSON.stringify({ type: 'quiz:error', error: 'unauthorized', message: 'يجب تسجيل الدخول لاستخدام المسابقات' }), function() {
                    try { ws.terminate(); } catch (e2) { /* تجاهل */ }
                });
            } catch (e) {
                try { ws.terminate(); } catch (e3) { /* تجاهل */ }
            }
            return;
        }
        var helloRooms = [];
        try { helloRooms = await socialRoomList(); } catch (e) { helloRooms = []; }
        socialWsSend(ws, { type: 'quiz:hello', you: ws.userId, rooms: helloRooms });

        ws.on('message', function(raw) {
            var msg = null;
            try { msg = JSON.parse(String(raw)); } catch (e) { return; }
            Promise.resolve(socialHandleQuizMessage(ws, msg)).catch(function(e) { console.error('WS message error:', (e && e.message) || e); });
        });
        ws.on('close', function() {
            if (ws.roomCode) {
                var c = ws.roomCode;
                ws.roomCode = null;
                socialQuizLeave(ws.userId, c).catch(function() {});
            }
        });
        ws.on('error', function() { /* تجاهل */ });
    });
    setInterval(function() { socialRecoverRooms(); }, 10 * 1000);
    setTimeout(function() { socialRecoverRooms(); }, 2500);
    console.log('✓ مسارات المسابقات جاهزة — المزوّد: ' + socialRealtimeProvider());
}

/* ============================================================
   Web Push (VAPID) — مسارات
   ============================================================ */

function webPushAvailable() { return !!webpush && !!VAPID_PUBLIC_KEY && !!VAPID_PRIVATE_KEY; }

app.get('/api/push/vapid-public-key', function(req, res) {
    res.json({ publicKey: webPushAvailable() ? VAPID_PUBLIC_KEY : null });
});

app.post('/api/push/subscribe', userAuthRequired, async function(req, res) {
    if (!webPushAvailable()) return res.status(503).json({ error: 'push_not_configured' });
    try {
        var sub = req.body && req.body.subscription ? req.body.subscription : req.body;
        if (!sub || !sub.endpoint) return res.status(400).json({ error: 'invalid_subscription' });
        var subs = await db.getUserPushSubscriptions(req.userId);
        /* إزالة أي اشتراك بنفس endpoint */
        subs = subs.filter(function(s) { return s && s.endpoint !== sub.endpoint; });
        subs.push(sub);
        await db.saveUserPushSubscriptions(req.userId, subs);
        res.json({ ok: true });
    } catch (err) {
        console.error('Push subscribe error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

app.post('/api/push/unsubscribe', userAuthRequired, async function(req, res) {
    try {
        var endpoint = req.body && req.body.endpoint;
        var subs = await db.getUserPushSubscriptions(req.userId);
        if (endpoint) subs = subs.filter(function(s) { return !s || s.endpoint !== endpoint; });
        else subs = [];
        await db.saveUserPushSubscriptions(req.userId, subs);
        res.json({ ok: true });
    } catch (err) {
        console.error('Push unsubscribe error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

async function sendPushToUser(userId, payload) {
    if (!webPushAvailable()) return { sent: 0, failed: 0 };
    var subs = await db.getUserPushSubscriptions(userId);
    var sent = 0, failed = 0;
    var remaining = [];
    for (var i = 0; i < subs.length; i++) {
        var sub = subs[i];
        if (!sub || !sub.endpoint) continue;
        try {
            await webpush.sendNotification(sub, JSON.stringify(payload || {}));
            sent++;
            remaining.push(sub);
        } catch (err) {
            failed++;
            /* 410 Gone / 404: الاشتراك لم يعد صالحاً */
            if (err && (err.statusCode === 410 || err.statusCode === 404)) {
                /* drop */
            } else {
                remaining.push(sub);
            }
        }
    }
    await db.saveUserPushSubscriptions(userId, remaining);
    return { sent: sent, failed: failed };
}

app.post('/api/push/test', userAuthRequired, async function(req, res) {
    if (!webPushAvailable()) return res.status(503).json({ error: 'push_not_configured' });
    try {
        var result = await sendPushToUser(req.userId, {
            title: 'اختبار Push',
            body: 'إشعار تجريبي من Study Portal',
            tag: 'push-test',
            url: '/'
        });
        res.json({ ok: true, sent: result.sent, failed: result.failed });
    } catch (err) {
        console.error('Push test error:', err);
        res.status(500).json({ error: 'server_error' });
    }
});

/* ============================================================
   نهاية الإضافات
   ============================================================ */
app.get('*', function(req, res) {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

/* ============================================================
   تشغيل السيرفر
   ============================================================ */
var server = http.createServer(app);
attachSocialWebSocket(server);
server.listen(PORT, '0.0.0.0', function() {
    console.log('============================================');
    console.log('  بوابة المساعد الدراسي');
    console.log('  السيرفر يعمل على المنفذ: ' + PORT);
    console.log('============================================');
});
