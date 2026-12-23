import os, re

def read(p): return open(p, encoding='utf-8').read()
def write(p, s): open(p, 'w', encoding='utf-8').write(s)

# 1. DB patch (account_security)
p = 'db.js'
s = read(p)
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
if 'getAccountSecurity: getAccountSecurity,' not in s:
    s = s.replace(marker, real_funcs + '\n' + marker, 1)
    old_export = '    findAccountByIdWithRole: findAccountByIdWithRole,\n'
    new_export = old_export + '    getAccountSecurity: getAccountSecurity,\n    setAccountTotp: setAccountTotp,\n    disableAccountTotp: disableAccountTotp,\n'
    assert old_export in s, 'db export line missing'
    s = s.replace(old_export, new_export, 1)
write(p, s)
print('db patched')

# 2. Dev-plan files
for p in ['dev-plan.html', 'public/devplan.html']:
    s = read(p)
    assert '45 من 56' in s
    s = s.replace('45 من 56', '46 من 56', 1)
    assert 'width:80%' in s
    s = s.replace('width:80%', 'width:82%', 1)
    assert '10 / 20' in s
    s = s.replace('10 / 20', '11 / 20', 1)
    lines = s.split('\n')
    for i, line in enumerate(lines):
        if 'المرحلة 16: الأمان المتقدم' in line:
            line = line.replace('item pending', 'item done')
            line = line.replace('state wait', 'state ok')
            line = line.replace('بانتظار التنفيذ', 'منجز')
            lines[i] = line
    s = '\n'.join(lines)
    write(p, s)
    print('devplan patched', p)

# 3. AI_GUIDE.md
p = 'AI_GUIDE.md'
s = read(p)
addition = "\n- **رابعًا/16 الأمان المتقدم:** `public/js/p16.js` (يُحمَّل بعد `app.js`): 2FA TOTP (إعداد/تحقق/تعطيل) عبر endpoints `/api/account/2fa/*` و`/api/account/login/2fa`، PIN محلي (Web Crypto SHA-256) وAES-GCM (مفتاح من PIN) لتخزين حساس، واجهة في بطاقة «الأمان». `db.js`: جدول `account_security` + `getAccountSecurity`/`setAccountTotp`/`disableAccountTotp`. `CACHE_NAME = study-portal-v70`.\n"
s = s.rstrip() + "\n" + addition
write(p, s)
print('ai guide patched')

# 4. Bump CACHE_NAME
p = 'public/service-worker.js'
s = read(p)
assert 'study-portal-v69' in s
s = s.replace('study-portal-v69', 'study-portal-v70', 1)
write(p, s)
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
