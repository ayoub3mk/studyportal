p='public/js/app.js'
s=open(p).read()
old = """        if (!res.ok) {
            err.textContent = res.data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        AUTH_TOKEN = res.data.token;"""
new = """        if (!res.ok) {
            err.textContent = res.data.message || 'خطأ';
            err.classList.remove('hidden');
            return;
        }
        if (res.data && res.data.requires2fa) {
            var code = prompt('أدخل رمز 2FA (6 أرقام):');
            if (!code) return;
            fetch('/api/account/login/2fa', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ username: u, password: p, code: code })
            })
            .then(function(r) { return r.json().then(function(j) { return { ok: r.ok, data: j }; }); })
            .then(function(res2) {
                if (!res2.ok) { err.textContent = res2.data.message || 'رمز 2FA غير صحيح'; err.classList.remove('hidden'); return; }
                AUTH_TOKEN = res2.data.token;
                CURRENT_ACCOUNT = res2.data.account;
                try { localStorage.setItem('acc_token', AUTH_TOKEN); } catch (e) {}
                offlineCacheAccount();
                enterAccountPanel();
            })
            .catch(function() { err.textContent = 'خطأ في الاتصال'; err.classList.remove('hidden'); });
            return;
        }
        AUTH_TOKEN = res.data.token;"""
assert old in s, 'login then block not found'
s=s.replace(old,new,1)
open(p,'w').write(s)
print('app patched')
