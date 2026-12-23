p='server.js'
s=open(p).read()
old = """        if (!ok) {
            return res.status(401).json({ error: 'invalid_credentials', message: 'اسم الحساب أو كلمة السر غير صحيحة' });
        }
"""
new = """        if (!ok) {
            return res.status(401).json({ error: 'invalid_credentials', message: 'اسم الحساب أو كلمة السر غير صحيحة' });
        }
        try {
            var sec = await db.getAccountSecurity(account.id);
            if (sec && sec.totp_enabled) {
                return res.json({ ok: false, requires2fa: true, accountId: account.id });
            }
        } catch (e) { console.error('2fa check', e); }
"""
assert old in s, 'if block not found'
s=s.replace(old,new,1)

helper = r'''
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
'''
anchor='/* تسجيل خروج الحساب */'
assert anchor in s, 'anchor missing'
s=s.replace(anchor, helper+'\n'+anchor, 1)

endpoints = r'''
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
'''
s=s.replace('/* تسجيل خروج الحساب */', endpoints+'\n/* تسجيل خروج الحساب */', 1)
open(p,'w').write(s)
print('server patched')
