/* ==========================================================================
   합동 비서실 — 저장소(store.js)
   --------------------------------------------------------------------------
   같은 인터페이스로 두 가지 저장 방식을 제공합니다.

   1) 실시간 모드  : config.js 의 window.PICKLE_CONFIG.firebaseConfig 가 채워져 있으면
                     Firebase Realtime Database 에 연결해 모든 기기에서 실시간 동기화.
   2) 데모 모드    : 설정이 없거나 연결에 실패하면 localStorage 에 저장.
                     같은 브라우저의 탭끼리는 BroadcastChannel 로 즉시 동기화됩니다.

   앱(app.js)은 이 파일의 Store 인터페이스만 사용하며, 두 모드의 동작 차이는
   여기 안에서 흡수됩니다.
   ========================================================================== */
(function (global) {
  'use strict';

  var DEFAULT_ROOT = 'pickle-meeting-room';
  var DB_KEY = 'pickle-meeting-room:db';
  var SDK_VERSION = '10.12.2';
  var SDK_APP = 'https://www.gstatic.com/firebasejs/' + SDK_VERSION + '/firebase-app-compat.js';
  var SDK_DATABASE = 'https://www.gstatic.com/firebasejs/' + SDK_VERSION + '/firebase-database-compat.js';

  /* ---------------------------------------------------------------- helpers */

  function clone(value) {
    if (value === undefined || value === null) return null;
    return JSON.parse(JSON.stringify(value));
  }

  function splitPath(path) {
    return String(path == null ? '' : path).split('/').filter(function (part) {
      return part !== '';
    });
  }

  function readAt(tree, parts) {
    var cur = tree;
    for (var i = 0; i < parts.length; i += 1) {
      if (cur === null || typeof cur !== 'object') return undefined;
      cur = cur[parts[i]];
      if (cur === undefined) return undefined;
    }
    return cur;
  }

  function setAt(tree, parts, value) {
    if (parts.length === 0) return value === undefined ? null : value;
    var cur = tree;
    for (var i = 0; i < parts.length - 1; i += 1) {
      var key = parts[i];
      if (cur[key] === null || typeof cur[key] !== 'object') cur[key] = {};
      cur = cur[key];
    }
    var last = parts[parts.length - 1];
    if (value === undefined || value === null) delete cur[last];
    else cur[last] = value;
    return tree;
  }

  function randomKey() {
    return Math.random().toString(36).slice(2, 8);
  }

  function orderedKey() {
    return ('0000000000000' + Date.now()).slice(-13) + '-' + randomKey();
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[data-sdk="' + src + '"]');
      if (existing) {
        if (existing.dataset.loaded === '1') resolve();
        else {
          existing.addEventListener('load', function () { resolve(); });
          existing.addEventListener('error', function () { reject(new Error('SDK 스크립트를 불러오지 못했습니다')); });
        }
        return;
      }
      var script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.dataset.sdk = src;
      script.onload = function () {
        script.dataset.loaded = '1';
        resolve();
      };
      script.onerror = function () {
        reject(new Error('SDK 스크립트를 불러오지 못했습니다'));
      };
      document.head.appendChild(script);
    });
  }

  /* -------------------------------------------------------------- 데모 저장소
     localStorage 에 전체 트리를 JSON 하나로 저장합니다. 변경이 생기면
     같은 브라우저의 다른 탭에도 BroadcastChannel 로 알립니다.            */

  function LocalBackend() {
    this.tree = this._read();
    this.listeners = [];
    this._channel = null;
    this._self = 'tab-' + randomKey();

    if (typeof global.BroadcastChannel === 'function') {
      try {
        this._channel = new global.BroadcastChannel('pickle-meeting-room');
        var self = this;
        this._channel.addEventListener('message', function (event) {
          var payload = event.data;
          if (!payload || payload.from === self._self) return;
          self.tree = payload.tree || {};
          self._emit();
        });
      } catch (err) {
        this._channel = null;
      }
    }

    if (!this._channel) {
      var self2 = this;
      global.addEventListener('storage', function (event) {
        if (event.key !== DB_KEY) return;
        self2.tree = self2._read();
        self2._emit();
      });
    }
  }

  LocalBackend.prototype._read = function () {
    try {
      var raw = global.localStorage.getItem(DB_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (err) {
      return {};
    }
  };

  LocalBackend.prototype._persist = function () {
    try {
      global.localStorage.setItem(DB_KEY, JSON.stringify(this.tree));
    } catch (err) {
      /* 저장 공간이 가득 찬 경우 등 — 화면 동작은 계속되게 둡니다. */
    }
  };

  LocalBackend.prototype._emit = function () {
    var snapshot = clone(this.tree) || {};
    this.listeners.forEach(function (cb) {
      try {
        cb(snapshot);
      } catch (err) {
        console.error(err);
      }
    });
  };

  LocalBackend.prototype._commit = function (mutate) {
    mutate(this.tree);
    this._persist();
    if (this._channel) {
      try {
        this._channel.postMessage({ from: this._self, tree: this.tree });
      } catch (err) {
        /* 무시 */
      }
    }
    this._emit();
  };

  LocalBackend.prototype.subscribe = function (cb) {
    this.listeners.push(cb);
    cb(clone(this.tree) || {});
    return function () {
      var index = this.listeners.indexOf(cb);
      if (index >= 0) this.listeners.splice(index, 1);
    }.bind(this);
  };

  LocalBackend.prototype.onConnection = function (cb) {
    cb(true);
  };

  LocalBackend.prototype.set = function (path, value) {
    var parts = splitPath(path);
    this._commit(function (tree) {
      setAt(tree, parts, clone(value));
    });
    return Promise.resolve();
  };

  LocalBackend.prototype.update = function (path, patch) {
    var parts = splitPath(path);
    this._commit(function (tree) {
      var current = readAt(tree, parts);
      var base = current && typeof current === 'object' ? current : {};
      Object.keys(patch || {}).forEach(function (key) {
        if (patch[key] === null || patch[key] === undefined) delete base[key];
        else base[key] = clone(patch[key]);
      });
      setAt(tree, parts, base);
    });
    return Promise.resolve();
  };

  LocalBackend.prototype.remove = function (path) {
    var parts = splitPath(path);
    this._commit(function (tree) {
      setAt(tree, parts, null);
    });
    return Promise.resolve();
  };

  LocalBackend.prototype.newId = function () {
    return orderedKey();
  };

  LocalBackend.prototype.setPresence = function (path, payload) {
    return this.set(path, payload);
  };

  LocalBackend.prototype.clearPresence = function (path) {
    return this.remove(path);
  };

  /* 처음 방을 만들 권한을 한 번만 가져갑니다(여러 탭·기기 동시 접속 대비). */
  LocalBackend.prototype.claimSeed = function () {
    var meta = this.tree.meta;
    if (meta && meta.seedClaim) return Promise.resolve(false);
    return this.set('meta/seedClaim', Date.now()).then(function () { return true; });
  };

  /* ----------------------------------------------------------- Firebase 저장소 */

  function FirebaseBackend(cfg, rootPath) {
    var firebase = global.firebase;
    if (!firebase) throw new Error('Firebase SDK 를 찾을 수 없습니다');

    var app;
    try {
      app = firebase.app('pickle-meeting-room');
    } catch (err) {
      app = firebase.initializeApp(cfg, 'pickle-meeting-room');
    }

    this.firebase = firebase;
    this.db = app.database();
    this.root = this.db.ref(rootPath);

    var self = this;
    this.listeners = [];
    this.connectionListeners = [];
    this.connected = false;
    this.lastError = null;
    this._presenceRefs = {};

    this.root.on(
      'value',
      function (snapshot) {
        var value = snapshot.val();
        var tree = value && typeof value === 'object' ? value : {};
        self.listeners.forEach(function (cb) {
          try {
            cb(tree);
          } catch (err) {
            console.error(err);
          }
        });
      },
      function (error) {
        self.lastError = error;
        console.warn('[합동 비서실] Firebase 읽기 오류:', error && error.message);
        self.connectionListeners.forEach(function (cb) { cb(false, error); });
      }
    );

    this.db.ref('.info/connected').on('value', function (snapshot) {
      self.connected = snapshot.val() === true;
      self.connectionListeners.forEach(function (cb) { cb(self.connected, null); });
    });

    /* 오프라인에서도 즉시 반응하도록 로컬 캐시를 켭니다. */
    try {
      this.db.goOnline();
    } catch (err) {
      /* 무시 */
    }
  }

  FirebaseBackend.prototype._ref = function (path) {
    var parts = splitPath(path);
    return parts.length ? this.root.child(parts.join('/')) : this.root;
  };

  FirebaseBackend.prototype.subscribe = function (cb) {
    this.listeners.push(cb);
    return function () {
      var index = this.listeners.indexOf(cb);
      if (index >= 0) this.listeners.splice(index, 1);
    }.bind(this);
  };

  FirebaseBackend.prototype.onConnection = function (cb) {
    this.connectionListeners.push(cb);
    cb(this.connected, this.lastError);
  };

  FirebaseBackend.prototype.set = function (path, value) {
    return this._ref(path).set(value);
  };

  FirebaseBackend.prototype.update = function (path, patch) {
    var clean = {};
    Object.keys(patch || {}).forEach(function (key) {
      clean[key] = patch[key] === undefined ? null : patch[key];
    });
    return this._ref(path).update(clean);
  };

  FirebaseBackend.prototype.remove = function (path) {
    return this._ref(path).remove();
  };

  FirebaseBackend.prototype.newId = function () {
    return this.db.ref().push().key;
  };

  FirebaseBackend.prototype.setPresence = function (path, payload) {
    var ref = this._ref(path);
    this._presenceRefs[path] = ref;
    try {
      ref.onDisconnect().remove();
    } catch (err) {
      /* 무시 */
    }
    return ref.set(payload);
  };

  FirebaseBackend.prototype.clearPresence = function (path) {
    var ref = this._presenceRefs[path] || this._ref(path);
    delete this._presenceRefs[path];
    try {
      ref.onDisconnect().cancel();
    } catch (err) {
      /* 무시 */
    }
    return ref.remove();
  };

  /* Realtime Database 트랜잭션으로 "첫 시드" 권한을 한 기기만 가져갑니다. */
  FirebaseBackend.prototype.claimSeed = function () {
    var ref = this._ref('meta/seedClaim');
    return new Promise(function (resolve) {
      try {
        ref.transaction(function (current) {
          return current ? undefined : Date.now();
        }, function (error, committed) {
          resolve(!error && committed === true);
        });
      } catch (err) {
        resolve(false);
      }
    });
  };

  /* --------------------------------------------------------------- 공개 API */

  var Stores = {
    mode: 'demo',
    reason: 'no-config',
    detail: '',
    rootPath: DEFAULT_ROOT,
    backend: null,

    init: function () {
      var config = global.PICKLE_CONFIG || {};
      var firebaseConfig = config.firebaseConfig || null;
      var rootPath = (config.rootPath || DEFAULT_ROOT).replace(/^\/+|\/+$/g, '') || DEFAULT_ROOT;
      var self = this;

      this.rootPath = rootPath;

      var usable = firebaseConfig && typeof firebaseConfig === 'object' &&
        firebaseConfig.apiKey && firebaseConfig.databaseURL;

      if (!usable) {
        return Promise.resolve(this._useDemo('no-config', ''));
      }

      return loadScript(SDK_APP)
        .then(function () { return loadScript(SDK_DATABASE); })
        .then(function () {
          var backend = new FirebaseBackend(firebaseConfig, rootPath);
          self.backend = backend;
          self.mode = 'live';
          self.reason = 'live';
          return self.mode;
        })
        .catch(function (error) {
          return self._useDemo('error', error && error.message ? error.message : String(error));
        });
    },

    _useDemo: function (reason, detail) {
      this.backend = new LocalBackend();
      this.mode = 'demo';
      this.reason = reason;
      this.detail = detail;
      return this.mode;
    },

    subscribe: function (cb) {
      return this.backend.subscribe(cb);
    },

    onConnection: function (cb) {
      return this.backend.onConnection(cb);
    },

    set: function (path, value) {
      return this.backend.set(path, value);
    },

    update: function (path, patch) {
      return this.backend.update(path, patch);
    },

    remove: function (path) {
      return this.backend.remove(path);
    },

    newId: function () {
      return this.backend.newId();
    },

    /* 접속 표시: Firebase 에서는 창을 닫으면 onDisconnect 로 자동 정리됩니다. */
    needsPresenceHeartbeat: function () {
      return this.mode !== 'live';
    },

    setPresence: function (roomId, memberId, payload) {
      return this.backend.setPresence('presence/' + roomId + '/' + memberId, payload);
    },

    /* 움직임·입력 중·리액션처럼 자주 바뀌는 접속 정보는 patch 로만 갱신합니다.
       (onDisconnect 등록은 setPresence 때 걸어 둔 그대로 유지됩니다.) */
    updatePresence: function (roomId, memberId, patch) {
      return this.backend.update('presence/' + roomId + '/' + memberId, patch);
    },

    claimSeed: function () {
      return this.backend.claimSeed();
    },

    clearPresence: function (roomId, memberId) {
      return this.backend.clearPresence('presence/' + roomId + '/' + memberId);
    }
  };

  global.PickleStore = Stores;
})(window);
