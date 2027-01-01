var CACHE_NAME = 'study-portal-v84';
var OFFLINE_DB_NAME = 'study-portal-offline';
var OFFLINE_DB_VERSION = 2;
var OFFLINE_SNAPSHOT_STORE = 'snapshots';
var OFFLINE_QUEUE_STORE = 'queue';
var urlsToCache = [
    '/',
    '/devplan.html',
    '/manifest.json',
    '/icon-192.png',
    '/icon-512.png',
    '/css/main.css',
    '/css/wael.css',
    '/js/i18n.js',
    '/js/defaults.js',
    '/js/state.js',
    '/js/utils.js',
    '/js/app.js',
    '/js/p13.js',
    '/js/p13b.js',
    '/js/p14.js',
    '/js/p15.js',
    '/js/p16.js',
    '/js/p17.js',
    '/js/p18.js',
    '/js/p19.js',
    '/js/p20.js',
    '/js/p43.js',
    '/js/p44.js',
];

self.addEventListener('install', function(event) {
    event.waitUntil(
        caches.open(CACHE_NAME).then(function(cache) {
            return cache.addAll(urlsToCache).catch(function(err) {
                console.log('Cache addAll error:', err);
            });
        }).then(function() { return self.skipWaiting(); })
    );
});

self.addEventListener('activate', function(event) {
    event.waitUntil(
        caches.keys().then(function(cacheNames) {
            return Promise.all(
                cacheNames.map(function(cacheName) {
                    if (cacheName !== CACHE_NAME) return caches.delete(cacheName);
                })
            );
        }).then(function() { return self.clients.claim(); })
    );
});

self.addEventListener('fetch', function(event) {
    var url = new URL(event.request.url);
    if (url.pathname.startsWith('/api/')) return;
    if (url.origin !== self.location.origin) return;

    if (event.request.mode === 'navigate') {
        event.respondWith(
            fetch(event.request).catch(function() { return caches.match('/'); })
        );
        return;
    }
    /* ملفات JS/CSS: network-first حتى تصل التحديثات دائماً */
    if (url.pathname.startsWith('/js/') || url.pathname.startsWith('/css/')) {
        event.respondWith(
            fetch(event.request).then(function(response) {
                if (response && response.status === 200) {
                    var copy = response.clone();
                    caches.open(CACHE_NAME).then(function(cache) {
                        cache.put(event.request, copy);
                    });
                }
                return response;
            }).catch(function() {
                return caches.match(event.request);
            })
        );
        return;
    }

    event.respondWith(
        caches.match(event.request).then(function(response) {
            if (response) return response;
            return fetch(event.request).then(function(response) {
                if (response && response.status === 200) {
                    var responseClone = response.clone();
                    caches.open(CACHE_NAME).then(function(cache) {
                        cache.put(event.request, responseClone);
                    });
                }
                return response;
            });
        })
    );
});

self.addEventListener('message', function(event) {
    if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
    if (event.data && event.data.type === 'SP_FLUSH_OFFLINE') {
        event.waitUntil(offlineFlushAll().then(notifyClients));
    }
});

/* ============================================================
   المرحلة 8: Background Sync — مزامنة الطابور في الخلفية
   ============================================================ */
var offlineDbPromise = null;

function offlineOpenDb() {
    if (offlineDbPromise) return offlineDbPromise;
    offlineDbPromise = new Promise(function(resolve, reject) {
        if (!('indexedDB' in self)) { reject(new Error('no_indexeddb')); return; }
        var req = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
        req.onupgradeneeded = function(e) {
            var db = e.target.result;
            if (!db.objectStoreNames.contains(OFFLINE_SNAPSHOT_STORE)) {
                db.createObjectStore(OFFLINE_SNAPSHOT_STORE, { keyPath: 'userId' });
            }
            if (!db.objectStoreNames.contains(OFFLINE_QUEUE_STORE)) {
                db.createObjectStore(OFFLINE_QUEUE_STORE, { keyPath: 'id' });
            }
        };
        req.onsuccess = function() { resolve(req.result); };
        req.onerror = function() { offlineDbPromise = null; reject(req.error || new Error('idb_error')); };
    });
    return offlineDbPromise;
}

function offlineStoreAll(storeName) {
    return offlineOpenDb().then(function(db) {
        return new Promise(function(resolve) {
            var tx = db.transaction(storeName, 'readonly');
            var req = tx.objectStore(storeName).getAll();
            req.onsuccess = function() { resolve(req.result || []); };
            req.onerror = function() { resolve([]); };
        });
    }).catch(function() { return []; });
}

function offlineStoreDelete(storeName, key) {
    return offlineOpenDb().then(function(db) {
        return new Promise(function(resolve) {
            var tx = db.transaction(storeName, 'readwrite');
            tx.objectStore(storeName).delete(key);
            tx.oncomplete = function() { resolve(true); };
            tx.onerror = function() { resolve(false); };
        });
    }).catch(function() { return false; });
}

function offlineStorePut(storeName, value) {
    return offlineOpenDb().then(function(db) {
        return new Promise(function(resolve) {
            var tx = db.transaction(storeName, 'readwrite');
            tx.objectStore(storeName).put(value);
            tx.oncomplete = function() { resolve(true); };
            tx.onerror = function() { resolve(false); };
        });
    }).catch(function() { return false; });
}

function offlineSendAction(action) {
    var opts = { method: action.method, credentials: 'same-origin', headers: {} };
    if (action.scope) {
        opts.headers['X-SP-Scope'] = action.scope;
        opts.headers['X-SP-Term'] = String(action.term || 1);
    }
    if (action.body) {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(action.body);
    }
    return fetch(action.url, opts).then(function(r) {
        return r.json().catch(function() { return {}; }).then(function(data) {
            var ok = r.ok && !(data && data.ok === false);
            return { ok: ok, retry: r.status >= 500 };
        });
    });
}

function offlineFlushSnapshot() {
    return offlineStoreAll(OFFLINE_SNAPSHOT_STORE).then(function(snaps) {
        var pending = snaps.filter(function(s) { return s && s.pending && s.body; });
        var result = { synced: 0, failed: 0 };
        var chain = Promise.resolve();
        pending.forEach(function(snap) {
            chain = chain.then(function() {
                /* لا نرسل نسخة بلا جلسة معروفة حتى لا تُكتب في جلسة خاطئة */
                var key = snap.body && snap.body.spSessionKey;
                if (!key) return false;
                var parts = String(key).split(':');
                return fetch('/api/me', {
                    method: 'PUT',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json', 'X-SP-Scope': parts[0] || 'control', 'X-SP-Term': parts[1] || '1' },
                    body: JSON.stringify(snap.body)
                }).then(function(r) {
                    return r.json().catch(function() { return {}; }).then(function(d) {
                        if (r.ok && d && d.ok) {
                            result.synced++;
                            snap.pending = false;
                            return offlineStorePut(OFFLINE_SNAPSHOT_STORE, snap);
                        }
                        result.failed++;
                        return false;
                    });
                }).catch(function() { result.failed++; return false; });
            });
        });
        return chain.then(function() { return result; });
    }).catch(function() { return { synced: 0, failed: 0 }; });
}

function offlineFlushQueue() {
    return offlineStoreAll(OFFLINE_QUEUE_STORE).then(function(items) {
        var result = { flushed: 0, left: 0 };
        var chain = Promise.resolve();
        var stopped = false;
        items.forEach(function(action) {
            chain = chain.then(function() {
                if (stopped) { result.left++; return; }
                return offlineSendAction(action).then(function(res) {
                    if (res.ok) {
                        result.flushed++;
                        return offlineStoreDelete(OFFLINE_QUEUE_STORE, action.id);
                    }
                    if (res.retry) { stopped = true; result.left++; return; }
                    /* خطأ دائم من السيرفر (4xx): يُحذف حتى لا يعلق الطابور */
                    result.left++;
                    return offlineStoreDelete(OFFLINE_QUEUE_STORE, action.id);
                }).catch(function() {
                    stopped = true;
                    result.left++;
                });
            });
        });
        return chain.then(function() { return result; });
    }).catch(function() { return { flushed: 0, left: 0 }; });
}

function offlineFlushAll() {
    return offlineFlushQueue().then(function(q) {
        return offlineFlushSnapshot().then(function(s) {
            return {
                queueFlushed: q.flushed,
                queueLeft: q.left,
                snapshotSynced: s.synced > 0,
                snapshotFailed: s.failed > 0
            };
        });
    }).catch(function() {
        return { queueFlushed: 0, queueLeft: 0, snapshotSynced: false, snapshotFailed: false };
    });
}

function notifyClients(result) {
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list) {
        list.forEach(function(client) {
            client.postMessage({ type: 'SP_BACKGROUND_SYNC', result: result || {} });
        });
    });
}

/* Background Sync: يُطلق عندما يعود الاتصال حتى لو كانت الصفحة مغلقة */
self.addEventListener('sync', function(event) {
    if (event.tag === 'sp-sync-offline' || event.tag === 'sp-sync-state') {
        event.waitUntil(offlineFlushAll().then(notifyClients));
    }
});

/* Periodic Background Sync: محاولة دورية للمزامنة في الخلفية */
self.addEventListener('periodicsync', function(event) {
    if (event.tag === 'sp-periodic-sync') {
        event.waitUntil(offlineFlushAll().then(notifyClients));
    }
});

/* ============================================================
   المرحلة 18: Mobile — Web Push + smart notifications
   ============================================================ */
self.addEventListener('push', function(event) {
    var data = {};
    try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data ? event.data.text() : '' }; }
    var title = data.title || 'Study Portal';
    var body = data.body || 'لديك إشعار جديد';
    var tag = data.tag || 'sp-push';
    event.waitUntil(self.registration.showNotification(title, {
        body: body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: tag,
        data: data.url || '/'
    }));
});

self.addEventListener('notificationclick', function(event) {
    event.notification.close();
    var url = (event.notification.data) || '/';
    event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list) {
        for (var i = 0; i < list.length; i++) {
            if (list[i].url.indexOf(self.location.origin) === 0) { list[i].focus(); return; }
        }
        return clients.openWindow(url);
    }));
});
