import os

def rep(p, old, new, count=1):
    s = open(p, encoding='utf-8').read()
    assert old in s, f'not found in {p}: {old[:60]}'
    s = s.replace(old, new, count)
    open(p, 'w', encoding='utf-8').write(s)

# 1. DB patch (account_security)
p = 'db.js'
s = open(p, encoding='utf-8').read()
real_funcs = r'''
var accountSecurityReady = null;
async function ensureAccountSecurityTable() {
    if (accountSecurityReady) return accountSecurityReady;
    accountSecurityReady = pool.query(`CREATE TABLE IF NOT EXISTS account_security (
        account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
        totp_secret TEXT,
        totp_enabled BOOLEAN DEFAULT FALSE,
        pin_hash TEXT,
        webauthn_credentials JSONB DEFAULT '[]'::jsonb,
        updated_at TIMESTAMPTZ DEFAULT NOW()
    )`).then(function(){}).catch(function(e){ accountSecurityReady=null; throw e; });
    return accountSecurityReady;
}
async function getAccountSecurity(accountId) {
    await ensureAccountSecurityTable();
    var r = await pool.query('SELECT * FROM account_security WHERE account_id=$1', [accountId]);
    if (r.rows[0]) return r.rows[0];
    await pool.query('INSERT INTO account_security (account_id) VALUES ($1) ON CONFLICT (account_id) DO NOTHING', [accountId]);
    var r2 = await pool.query('SELECT * FROM account_security WHERE account_id=$1', [accountId]);
    return r2.rows[0] || null;
}
async function setAccountTotp(accountId, secret, enabled) {
    await ensureAccountSecurityTable();
    await pool.query(`INSERT INTO account_security (account_id, totp_secret, totp_enabled, updated_at)
        VALUES ($1,$2,$3,NOW())
        ON CONFLICT (account_id) DO UPDATE SET totp_secret=$2, totp_enabled=$3, updated_at=NOW()`,
        [accountId, secret, enabled]);
}
async function disableAccountTotp(accountId) {
    await ensureAccountSecurityTable();
    await pool.query('UPDATE account_security SET totp_secret=NULL, totp_enabled=FALSE, updated_at=NOW() WHERE account_id=$1', [accountId]);
}
'''
marker = 'module.exports = {'
assert marker in s, 'db marker missing'
s = s.replace(marker, real_funcs + '\n' + marker, 1)
old_export = '    findAccountByIdWithRole: findAccountByIdWithRole,\n'
new_export = old_export + '    getAccountSecurity: getAccountSecurity,\n    setAccountTotp: setAccountTotp,\n    disableAccountTotp: disableAccountTotp,\n'
assert old_export in s, 'db export line missing'
s = s.replace(old_export, new_export, 1)
open(p, 'w', encoding='utf-8').write(s)
print('db patched')

# 2. Dev-plan files
for p in ['dev-plan.html', 'public/devplan.html']:
    s = open(p, encoding='utf-8').read()
    assert '45 من 56 بندًا منجز' in s
    s = s.replace('45 من 56 بندًا منجز', '46 من 56 بندًا منجز', 1)
    assert 'style="width:80%"' in s
    s = s.replace('style="width:80%"', 'style="width:82%"', 1)
    assert '<span class="count">10 / 20</span>' in s
    s = s.replace('<span class="count">10 / 20</span>', '<span class="count">11 / 20</span>', 1)
    old_item = '<li class="item pending"><span class="mark">✓</span><div class="body"><div class="title"><span class="num">16.</span> المرحلة 16: الأمان المتقدم</div><div class="desc">2FA (TOTP) + PIN/WebAuthn + تشفير AES-256.</div></div><span class="state wait">بانتظار التنفيذ</span></li>'
    new_item = '<li class="item done"><span class="mark">✓</span><div class="body"><div class="title"><span class="num">16.</span> المرحلة 16: الأمان المتقدم</div><div class="desc">2FA (TOTP) + PIN/WebAuthn + تشفير AES-256.</div></div><span class="state ok">منجز</span></li>'
    assert old_item in s, f'pending item not found in {p}'
    s = s.replace(old_item, new_item, 1)
    open(p, 'w', encoding='utf-8').write(s)
    print('devplan patched', p)

# 3. AI_GUIDE.md
p = 'AI_GUIDE.md'
s = open(p, encoding='utf-8').read()
addition = "\n- **رابعًا/16 الأمان المتقدم:** `public/js/p16.js` (يُحمَّل بعد `app.js`): 2FA TOTP (إعداد/تحقق/تعطيل) عبر endpoints `/api/account/2fa/*` و`/api/account/login/2fa`، PIN محلي (Web Crypto SHA-256) وAES-GCM (مفتاح من PIN) لتخزين حساس، واجهة في بطاقة «الأمان». `db.js`: جدول `account_security` + `getAccountSecurity`/`setAccountTotp`/`disableAccountTotp`. `CACHE_NAME = study-portal-v70`.\n"
s = s.rstrip() + "\n" + addition
open(p, 'w', encoding='utf-8').write(s)
print('ai guide patched')

# 4. Bump CACHE_NAME
p = 'public/service-worker.js'
s = open(p, encoding='utf-8').read()
assert 'study-portal-v69' in s
s = s.replace('study-portal-v69', 'study-portal-v70', 1)
open(p, 'w', encoding='utf-8').write(s)
print('cache bumped')

# 5. Cleanup temporary files
for f in [
    '.github/workflows/grep-devplan.yml',
    '.github/workflows/grep2.yml',
    '.github/workflows/grep3.yml',
    '.github/workflows/grep4.yml',
    '.github/workflows/grep5.yml',
    '.github/workflows/grep6.yml',
    '.github/workflows/patch.yml',
    '.github/workflows/patch-server.yml',
    '.github/workflows/patch-app.yml',
    '.github/workflows/finalize-p16.yml',
    '.github/scripts/patch-backend.py',
    '.github/scripts/patch-server.py',
    '.github/scripts/patch-app.py',
    '.github/scripts/finalize-p16.py',
]:
    if os.path.exists(f):
        os.remove(f)
        print('removed', f)
