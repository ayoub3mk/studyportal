(function () {
  'use strict';
  function sha256Hex(str) {
    if (window.crypto && crypto.subtle) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)).then(function (buf) {
        return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
      });
    }
    return Promise.resolve(null);
  }
  function p16GetPinHash() { try { return localStorage.getItem('p16PinHash'); } catch (e) { return null; } }
  function p16SetPinHash(h) { try { localStorage.setItem('p16PinHash', h); } catch (e) { } }
  function p16RemovePinHash() { try { localStorage.removeItem('p16PinHash'); } catch (e) { } }

  function p16ShowLock() {
    if (document.getElementById('p16LockOverlay')) return;
    var ov = document.createElement('div');
    ov.id = 'p16LockOverlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#0f172a;display:flex;align-items:center;justify-content:center;';
    ov.innerHTML = '<div style="background:#fff;padding:24px;border-radius:16px;max-width:320px;width:90%;text-align:center">' +
      '<h3 style="margin:0 0 12px;font-size:16px;font-weight:700">أدخل رمز PIN</h3>' +
      '<input id="p16PinInput" type="password" inputmode="numeric" maxlength="8" style="width:100%;padding:10px;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:12px;font-size:18px;text-align:center;letter-spacing:6px" />' +
      '<button id="p16PinUnlockBtn" style="width:100%;padding:10px;border:none;border-radius:8px;background:#2563eb;color:#fff;font-weight:700">فتح</button>' +
      '<p id="p16PinErr" style="color:#dc2626;font-size:12px;margin-top:8px;display:none">رمز غير صحيح</p>' +
      '</div>';
    document.body.appendChild(ov);
    document.getElementById('p16PinUnlockBtn').onclick = function () {
      var v = document.getElementById('p16PinInput').value.trim();
      sha256Hex(v).then(function (h) {
        if (h && h === p16GetPinHash()) {
          ov.remove();
        } else {
          document.getElementById('p16PinErr').style.display = 'block';
        }
      });
    };
  }

  function p16CheckPinOnLoad() {
    if (p16GetPinHash()) {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', p16ShowLock);
      } else {
        p16ShowLock();
      }
    }
  }

  function p16InjectSettings() {
    if (document.getElementById('p16SecurityCard')) return;
    var modal = document.getElementById('settingsModal');
    if (!modal) return;
    var card = document.createElement('div');
    card.id = 'p16SecurityCard';
    card.className = 'mt-4 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800';
    card.innerHTML =
      '<h4 class="font-bold text-sm text-slate-900 dark:text-white mb-2">الأمان المتقدم</h4>' +
      '<div class="flex flex-wrap gap-2 mb-2">' +
      '<button type="button" onclick="p16Setup2FA()" class="px-3 py-2 rounded-lg bg-brand-600 text-white text-xs font-bold">إعداد 2FA (TOTP)</button>' +
      '<button type="button" onclick="p16Disable2FA()" class="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-bold">تعطيل 2FA</button>' +
      '</div>' +
      '<div id="p16TwoFaStatus" class="text-xs text-slate-500 dark:text-slate-400 mb-3"></div>' +
      '<div class="flex flex-wrap gap-2 mb-2">' +
      '<button type="button" onclick="p16SetPin()" class="px-3 py-2 rounded-lg bg-brand-600 text-white text-xs font-bold">تعيين PIN</button>' +
      '<button type="button" onclick="p16RemovePin()" class="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-bold">إزالة PIN</button>' +
      '</div>' +
      '<div class="flex flex-wrap gap-2">' +
      '<button type="button" onclick="p16EncryptPrompt()" class="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-bold">تشفير نص (AES-GCM)</button>' +
      '<button type="button" onclick="p16DecryptPrompt()" class="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-bold">فك تشفير</button>' +
      '</div>';
    modal.appendChild(card);
    p16Refresh2FAStatus();
  }

  function p16Refresh2FAStatus() {
    fetch('/api/account/2fa/status', { credentials: 'include' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var el = document.getElementById('p16TwoFaStatus');
        if (el) el.textContent = d.enabled ? '2FA مفعّل' : '2FA غير مفعّل';
      }).catch(function () { });
  }

  window.p16Setup2FA = function () {
    fetch('/api/account/2fa/setup', { method: 'POST', credentials: 'include' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.secret) { alert('فشل إعداد 2FA'); return; }
        var code = prompt('أدخل secret في تطبيق المصادقة:\n' + d.secret + '\n\nأدخل رمز 6 أرقام للتفعيل:');
        if (!code) return;
        fetch('/api/account/2fa/verify', {
          method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: code })
        }).then(function (r) { return r.json(); }).then(function (r) {
          if (r && r.ok) { alert('تم تفعيل 2FA'); p16Refresh2FAStatus(); }
          else alert('رمز غير صحيح');
        });
      }).catch(function () { alert('خطأ في الاتصال'); });
  };

  window.p16Disable2FA = function () {
    var code = prompt('أدخل رمز 2FA لتعطيل:');
    if (code === null) return;
    fetch('/api/account/2fa/disable', {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code })
    }).then(function (r) { return r.json(); }).then(function (r) {
      if (r && r.ok) { alert('تم تعطيل 2FA'); p16Refresh2FAStatus(); }
      else alert('رمز غير صحيح');
    }).catch(function () { alert('خطأ في الاتصال'); });
  };

  window.p16SetPin = function () {
    var pin = prompt('أدخل PIN جديد (4-8 أرقام):');
    if (!pin) return;
    if (!/^\d{4,8}$/.test(pin)) { alert('PIN يجب أن يكون 4-8 أرقام'); return; }
    sha256Hex(pin).then(function (h) { if (h) { p16SetPinHash(h); alert('تم تعيين PIN'); } });
  };

  window.p16RemovePin = function () {
    p16RemovePinHash();
    alert('تم إزالة PIN');
  };

  window.p16EncryptPrompt = function () {
    var text = prompt('أدخل النص للتشفير:');
    if (!text) return;
    var pass = prompt('أدخل كلمة مرور التشفير:');
    if (!pass) return;
    p16Encrypt(text, pass).then(function (out) {
      prompt('النص المشفر (انسخه):', out);
    }).catch(function () { alert('فشل التشفير'); });
  };

  window.p16DecryptPrompt = function () {
    var text = prompt('أدخل النص المشفر:');
    if (!text) return;
    var pass = prompt('أدخل كلمة مرور التشفير:');
    if (!pass) return;
    p16Decrypt(text, pass).then(function (out) {
      prompt('النص المفكوك:', out);
    }).catch(function () { alert('فشل فك التشفير'); });
  };

  async function p16Encrypt(plaintext, password) {
    var enc = new TextEncoder();
    var keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 100000, hash: 'SHA-256' }, keyMaterial, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(plaintext));
    var buf = new Uint8Array(salt.length + iv.length + ct.byteLength);
    buf.set(salt, 0); buf.set(iv, salt.length); buf.set(new Uint8Array(ct), salt.length + iv.length);
    return btoa(String.fromCharCode.apply(null, buf));
  }

  async function p16Decrypt(b64, password) {
    var enc = new TextEncoder();
    var buf = Uint8Array.from(atob(b64), function (c) { return c.charCodeAt(0); });
    var salt = buf.slice(0, 16);
    var iv = buf.slice(16, 28);
    var ct = buf.slice(28);
    var keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    var key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 100000, hash: 'SHA-256' }, keyMaterial, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    var pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ct);
    return new TextDecoder().decode(pt);
  }

  window.p16Encrypt = p16Encrypt;
  window.p16Decrypt = p16Decrypt;

  function p16Wrap() {
    if (window.openSettingsModal && !window.__p16Wrapped) {
      var orig = window.openSettingsModal;
      window.openSettingsModal = function () {
        var r = orig.apply(this, arguments);
        setTimeout(p16InjectSettings, 0);
        return r;
      };
      window.__p16Wrapped = true;
    }
  }

  p16CheckPinOnLoad();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(p16Wrap, 0); });
  } else {
    setTimeout(p16Wrap, 0);
  }
})();
