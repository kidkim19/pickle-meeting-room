/* ==========================================================================
   합동 비서실 — 화면 애플리케이션(app.js)
   방 목록 · 실시간 채팅 · 공유 메모 · 할 일 · 투표
   ========================================================================== */
(function () {
  'use strict';

  var Store = window.PickleStore;

  var EMOJI_CHOICES = [
    '🥒', '🥬', '🍋', '🍑', '🌱', '🦝', '🐣', '🍀',
    '🧋', '☕', '🌙', '⭐', '🐶', '🐱', '🐰', '🍓',
    '🥑', '🍯', '🎧', '📎', '🧭', '🪴', '🧩', '📚'
  ];

  var ROOM_EMOJI = ['💬', '📅', '💡', '🗂️', '🧾', '🎯', '🧪', '🍽️', '✈️', '🏠', '📌', '🎬'];
  var ROOM_PRESETS = ['💬', '📅', '💡', '🗂️', '🧾', '🎯', '🧪', '🍽️', '✈️', '🏠', '📌', '🎬'];

  var DEFAULT_ROOMS = [
    { name: '자유 대화방', emoji: '💬', caption: '아무 이야기나 편하게' },
    { name: '일정 조율방', emoji: '📅', caption: '모임·약속 시간 맞추기' },
    { name: '아이디어 방', emoji: '💡', caption: '떠오른 생각 모으기' },
    { name: '자료·링크 방', emoji: '🗂️', caption: '링크·파일·참고자료 모음' },
    { name: '맛집·여행 방', emoji: '🍽️', caption: '갈 곳, 먹을 곳 후보' },
    { name: '공지·긴급 방', emoji: '📌', caption: '꼭 봐야 할 소식' }
  ];

  var LS = {
    identity: 'pickle-meeting-room:identity',
    seen: 'pickle-meeting-room:seen',
    banner: 'pickle-meeting-room:banner-closed'
  };

  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  var state = {
    mode: 'demo',
    reason: '',
    detail: '',
    db: {},
    identity: null,
    activeRoomId: null,
    tab: 'chat',
    todoFilter: 'all',
    online: true,
    seen: {},
    atBottom: true,
    signatures: { chat: '', note: '', todos: '', polls: '', rooms: '', header: '' },
    lastMessageCount: 0,
    note: { dirty: false, timer: null, lastLocalAt: 0, conflict: false, roomId: null, saving: false },
    presenceTimer: null,
    presenceRoomId: null,
    pendingRoomId: null,
    seeded: false,
    bubbleMark: {},
    bubbleRoom: null,
    typingOn: false,
    typingAt: 0,
    typingSentAt: 0,
    typingTimer: null,
    emoteState: null
  };

  /* ------------------------------------------------------------------ helpers */

  function $(id) {
    return document.getElementById(id);
  }

  function h(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key];
        if (value === null || value === undefined || value === false) return;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = value;
        else if (key === 'dataset') Object.keys(value).forEach(function (k) { node.dataset[k] = value[k]; });
        else if (key.slice(0, 2) === 'on' && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
        else if (value === true) node.setAttribute(key, '');
        else node.setAttribute(key, value);
      });
    }
    for (var i = 2; i < arguments.length; i += 1) addChild(node, arguments[i]);
    return node;
  }

  function addChild(node, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) {
      child.forEach(function (item) { addChild(node, item); });
      return;
    }
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
      return;
    }
    node.appendChild(child);
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function fmtTime(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    var hour = d.getHours();
    return (hour < 12 ? '오전 ' : '오후 ') + (hour % 12 || 12) + ':' + pad2(d.getMinutes());
  }

  function dayKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function fmtDay(ts) {
    var d = new Date(ts);
    var today = dayKey(Date.now());
    if (dayKey(ts) === today) return '오늘 · ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WEEKDAYS[d.getDay()] + '요일';
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + WEEKDAYS[d.getDay()] + '요일';
  }

  function fmtRelative(ts) {
    if (!ts) return '';
    var diff = Date.now() - ts;
    if (diff < 60 * 1000) return '방금';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + '분 전';
    if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + '시간 전';
    if (diff < 48 * 60 * 60 * 1000) return '어제 ' + fmtTime(ts);
    var d = new Date(ts);
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
  }

  function truncate(text, max) {
    var value = String(text || '').replace(/\s+/g, ' ').trim();
    return value.length > max ? value.slice(0, max) + '…' : value;
  }

  function at(path) {
    var parts = String(path).split('/').filter(Boolean);
    var cur = state.db;
    for (var i = 0; i < parts.length; i += 1) {
      if (cur === null || typeof cur !== 'object') return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function listAt(path) {
    var node = at(path);
    if (!node || typeof node !== 'object') return [];
    return Object.keys(node).map(function (id) {
      var value = node[id];
      return Object.assign({ id: id }, value && typeof value === 'object' ? value : {});
    });
  }

  function loadJSON(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch (err) {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* 무시 */
    }
  }

  /* --------------------------------------------------------------- 데이터 뷰 */

  function getRooms() {
    return listAt('rooms').sort(function (a, b) {
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
  }

  function activeRoom() {
    var rooms = getRooms();
    for (var i = 0; i < rooms.length; i += 1) {
      if (rooms[i].id === state.activeRoomId) return rooms[i];
    }
    return null;
  }

  function messagesOf(roomId) {
    return listAt('messages/' + roomId).sort(function (a, b) {
      return (a.at || 0) - (b.at || 0) || (a.id < b.id ? -1 : 1);
    });
  }

  function todosOf(roomId) {
    return listAt('todos/' + roomId).sort(function (a, b) {
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
  }

  function pollsOf(roomId) {
    return listAt('polls/' + roomId).sort(function (a, b) {
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function roster() {
    var map = {};
    var members = at('members') || {};
    Object.keys(members).forEach(function (id) {
      var m = members[id] || {};
      if (m.name) map[id] = { id: id, name: m.name, emoji: m.emoji || '🥒' };
    });
    var presenceAll = at('presence') || {};
    Object.keys(presenceAll).forEach(function (roomId) {
      var room = presenceAll[roomId] || {};
      Object.keys(room).forEach(function (id) {
        var p = room[id] || {};
        if (p.name && !map[id]) map[id] = { id: id, name: p.name, emoji: p.emoji || '🥒' };
      });
    });
    var authors = at('messages') || {};
    Object.keys(authors).forEach(function (roomId) {
      var room = authors[roomId] || {};
      Object.keys(room).forEach(function (msgId) {
        var m = room[msgId] || {};
        if (m.memberId && m.name && !map[m.memberId]) {
          map[m.memberId] = { id: m.memberId, name: m.name, emoji: m.emoji || '🥒' };
        }
      });
    });
    if (state.identity) {
      map[state.identity.id] = { id: state.identity.id, name: state.identity.name, emoji: state.identity.emoji };
    }
    return Object.keys(map).map(function (id) { return map[id]; }).sort(function (a, b) {
      return a.name.localeCompare(b.name, 'ko');
    });
  }

  function nameOf(memberId, fallback) {
    if (!memberId) return fallback || '';
    if (state.identity && state.identity.id === memberId) return state.identity.name;
    var members = at('members') || {};
    if (members[memberId] && members[memberId].name) return members[memberId].name;
    var found = roster().filter(function (m) { return m.id === memberId; })[0];
    return found ? found.name : (fallback || '피클');
  }

  function emojiOf(memberId) {
    if (state.identity && state.identity.id === memberId) return state.identity.emoji;
    var found = roster().filter(function (m) { return m.id === memberId; })[0];
    return found ? found.emoji : '🥒';
  }

  function presenceOf(roomId) {
    var node = at('presence/' + roomId) || {};
    var now = Date.now();
    var maxAge = state.mode === 'live' ? Infinity : 90000;
    return Object.keys(node).map(function (id) {
      var p = node[id] || {};
      return { id: id, name: p.name || '피클', emoji: p.emoji || '🥒', at: p.at || 0 };
    }).filter(function (p) {
      return now - p.at < maxAge;
    }).sort(function (a, b) {
      return b.at - a.at;
    });
  }

  /* ---------------------------------------------------------------- 렌더링 */

  function renderAll() {
    state.rooms = getRooms();

    var ids = state.rooms.map(function (r) { return r.id; });

    /* 방금 만든 회의실이 DB에 들어오면 그 방으로 이동합니다. */
    if (state.pendingRoomId && ids.indexOf(state.pendingRoomId) >= 0) {
      state.activeRoomId = state.pendingRoomId;
      state.pendingRoomId = null;
      enterRoom(state.activeRoomId);
      markSeen(state.activeRoomId);
    }

    if (state.activeRoomId && ids.indexOf(state.activeRoomId) < 0) {
      state.activeRoomId = null;
      state.note.dirty = false;
      state.note.conflict = false;
    }
    if (!state.activeRoomId && ids.length) {
      state.activeRoomId = ids[0];
      enterRoom(state.activeRoomId);
      markSeen(state.activeRoomId, true);
    }

    renderRoomList();
    renderHeader();
    renderPresence();
    renderTabs();
    renderActiveView(false);
    renderMe();
    stageSync();
  }

  function renderRoomList() {
    var list = $('room-list');
    if (!list) return;
    var rooms = state.rooms;
    var signature = JSON.stringify(rooms.map(function (r) {
      var msgs = messagesOf(r.id);
      var last = msgs[msgs.length - 1];
      return [r.id, r.name, r.emoji, last ? [last.id, last.at, last.text, last.name] : null];
    })) + '|' + state.activeRoomId + '|' + JSON.stringify(state.seen);

    if (signature === state.signatures.rooms) return;
    state.signatures.rooms = signature;

    list.textContent = '';
    rooms.forEach(function (room) {
      var msgs = messagesOf(room.id);
      var last = msgs[msgs.length - 1];
      var seenAt = state.seen[room.id] || 0;
      var unread = !!last && (last.at || 0) > seenAt && (last.memberId !== (state.identity && state.identity.id));
      var active = room.id === state.activeRoomId;

      var metaText;
      if (last) {
        metaText = (last.memberId === (state.identity && state.identity.id) ? '나' : last.name || '피클') + ': ' + truncate(last.text, 26);
      } else {
        metaText = room.caption || '아직 대화가 없어요';
      }

      var item = h('li', {},
        h('button', {
          type: 'button',
          class: 'room-item' + (active ? ' active' : ''),
          'aria-current': active ? 'true' : null,
          onclick: function () { setActiveRoom(room.id); }
        },
          h('span', { class: 'room-emoji-badge', 'aria-hidden': 'true' }, room.emoji || '💬'),
          h('span', { class: 'room-item-body' },
            h('span', { class: 'room-item-name' }, room.name || '이름 없는 방'),
            h('span', { class: 'room-item-meta' }, metaText)
          ),
          unread ? h('span', { class: 'unread-dot', 'aria-label': '새 메시지' }) : null
        )
      );
      list.appendChild(item);
    });

    var count = $('room-count');
    if (count) count.textContent = rooms.length + '개';
  }

  function renderHeader() {
    var room = activeRoom();
    var emoji = $('room-emoji');
    var name = $('room-name');
    var meta = $('room-meta');
    if (!emoji || !name || !meta) return;

    if (!room) {
      emoji.textContent = '🏢';
      name.textContent = '회의실이 없어요';
      meta.textContent = '왼쪽에서 새 회의실을 만들어 주세요';
      return;
    }

    emoji.textContent = room.emoji || '💬';
    name.textContent = room.name || '이름 없는 방';

    var msgs = messagesOf(room.id);
    var todos = todosOf(room.id);
    var openTodos = todos.filter(function (t) { return !t.done; }).length;
    var openPolls = pollsOf(room.id).filter(function (p) { return !p.closed; }).length;
    var parts = ['메시지 ' + msgs.length];
    if (todos.length) parts.push('할 일 ' + openTodos + '개 남음');
    if (openPolls) parts.push('열린 투표 ' + openPolls);
    meta.textContent = parts.join(' · ');
  }

  function renderPresence() {
    var box = $('presence');
    if (!box || !state.activeRoomId) return;
    var people = presenceOf(state.activeRoomId);
    var signature = JSON.stringify(people.map(function (p) { return [p.id, p.name, p.emoji]; }));
    if (signature === state.signatures.presence) return;
    state.signatures.presence = signature;

    box.textContent = '';
    if (!people.length) return;

    people.slice(0, 4).forEach(function (p) {
      box.appendChild(h('span', {
        class: 'pres-avatar',
        title: p.name + (p.id === (state.identity && state.identity.id) ? ' (나)' : '')
      }, p.emoji));
    });
    if (people.length > 4) {
      box.appendChild(h('span', { class: 'pres-avatar more', title: people.slice(4).map(function (p) { return p.name; }).join(', ') },
        '+' + (people.length - 4)));
    }
    box.appendChild(h('span', { class: 'pres-label' }, people.length + '명'));
  }

  function renderTabs() {
    var roomId = state.activeRoomId;
    var counts = {
      chat: roomId ? messagesOf(roomId).length : 0,
      todos: roomId ? todosOf(roomId).filter(function (t) { return !t.done; }).length : 0,
      polls: roomId ? pollsOf(roomId).filter(function (p) { return !p.closed; }).length : 0
    };
    ['chat', 'todos', 'polls'].forEach(function (key) {
      var el = $('count-' + key);
      if (!el) return;
      el.textContent = counts[key] ? String(counts[key]) : '';
      el.hidden = !counts[key];
    });
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (tab) {
      var active = tab.dataset.tab === state.tab;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    ['chat', 'note', 'todos', 'polls'].forEach(function (view) {
      var el = $('view-' + view);
      if (el) el.classList.toggle('active', view === state.tab);
    });
  }

  function renderActiveView(force) {
    if (!state.activeRoomId) return;
    if (state.tab === 'chat') renderChat(force);
    else if (state.tab === 'note') renderNote(force);
    else if (state.tab === 'todos') renderTodos(force);
    else if (state.tab === 'polls') renderPolls(force);
  }

  function renderMe() {
    var avatar = $('me-avatar');
    var name = $('me-name');
    var composerAvatar = $('composer-avatar');
    if (state.identity) {
      if (avatar) avatar.textContent = state.identity.emoji;
      if (name) name.textContent = state.identity.name;
      if (composerAvatar) composerAvatar.textContent = state.identity.emoji;
    } else {
      if (avatar) avatar.textContent = '🫥';
      if (name) name.textContent = '피클 정하기';
      if (composerAvatar) composerAvatar.textContent = '🥒';
    }
  }

  /* ------------------------------------------------------------- 무대 연동 */

  function stageSync() {
    var Stage = window.PickleStage;
    if (!Stage) return;
    var roomId = state.activeRoomId;
    var room = activeRoom();
    var presenceNode = roomId ? (at('presence/' + roomId) || {}) : {};

    /* 데모 모드에서는 오래된 접속 표시를 걸러 봅니다(Firebase 는 onDisconnect 가 정리). */
    if (state.mode !== 'live') {
      var cutoff = Date.now() - 90000;
      var fresh = {};
      Object.keys(presenceNode).forEach(function (id) {
        var p = presenceNode[id] || {};
        if ((p.at || 0) > cutoff) fresh[id] = p;
      });
      presenceNode = fresh;
    }

    /* 방을 처음 열면 지난 대화에는 말풍선을 띄우지 않고, 그때의 마지막 메시지를 기준점으로 잡습니다. */
    if (state.bubbleRoom !== roomId) {
      var history = roomId ? messagesOf(roomId) : [];
      state.bubbleRoom = roomId;
      state.bubbleMark[roomId] = history.length ? history[history.length - 1].id : null;
    }

    Stage.sync({
      roomId: roomId,
      room: room ? { name: room.name || '', emoji: room.emoji || '' } : null,
      me: state.identity,
      presence: presenceNode
    });
    bubbleNewMessages();
  }

  function bubbleNewMessages() {
    var Stage = window.PickleStage;
    var roomId = state.activeRoomId;
    if (!Stage || !roomId) return;
    var msgs = messagesOf(roomId);
    if (!msgs.length) return;
    var last = msgs[msgs.length - 1];

    var mark = state.bubbleMark[roomId];
    if (mark === last.id) return;

    var start = 0;
    if (mark) {
      for (var i = msgs.length - 1; i >= 0; i -= 1) {
        if (msgs[i].id === mark) {
          start = i + 1;
          break;
        }
      }
    }
    var fresh = msgs.slice(start);
    if (fresh.length > 4) fresh = fresh.slice(-4);
    var myId = state.identity && state.identity.id;
    fresh.forEach(function (msg) {
      if (msg.memberId === myId) return;
      Stage.say(msg.memberId, msg.text);
    });
    state.bubbleMark[roomId] = last.id;
  }

  function publishPose(pose) {
    if (!state.identity || !state.presenceRoomId) return;
    Store.updatePresence(state.presenceRoomId, state.identity.id, {
      x: Math.round(pose.x * 10),
      y: Math.round(pose.y * 10),
      facing: pose.facing < 0 ? 'l' : 'r',
      at: Date.now()
    });
  }

  function publishEmote(id) {
    if (!state.identity) {
      toast('먼저 내 피클 이름을 정해 주세요');
      openIdentityDialog();
      return;
    }
    if (!state.presenceRoomId) return;
    var at = Date.now();
    state.emoteState = { id: id, at: at };
    Store.updatePresence(state.presenceRoomId, state.identity.id, { emote: id, emoteAt: at });
  }

  function markTyping() {
    if (!state.identity || !state.presenceRoomId) return;
    var now = Date.now();
    state.typingAt = now;
    if (!state.typingOn || now - state.typingSentAt > 2000) {
      state.typingOn = true;
      state.typingSentAt = now;
      Store.updatePresence(state.presenceRoomId, state.identity.id, { typing: true, typingAt: now });
    }
    window.clearTimeout(state.typingTimer);
    state.typingTimer = window.setTimeout(stopTyping, 3000);
  }

  function stopTyping() {
    window.clearTimeout(state.typingTimer);
    if (!state.typingOn) return;
    state.typingOn = false;
    if (state.identity && state.presenceRoomId) {
      Store.updatePresence(state.presenceRoomId, state.identity.id, { typing: false, typingAt: 0 });
    }
  }

  function mountStage() {
    var Stage = window.PickleStage;
    if (!Stage) return;
    Stage.mount({
      onPose: publishPose,
      onEmote: publishEmote
    });
  }

  /* --------------------------------------------------------------- 채팅 렌더 */

  function renderChat(force) {
    var roomId = state.activeRoomId;
    if (!roomId) return;
    var msgs = messagesOf(roomId);
    var signature = roomId + '|' + (state.identity ? state.identity.id : '-') + '|' + JSON.stringify(
      msgs.map(function (m) { return [m.id, m.at, m.text, m.memberId, m.name, m.emoji]; })
    );
    if (!force && signature === state.signatures.chat) {
      updateJumpButton();
      return;
    }
    var grew = state.lastMessageCount !== 0 && msgs.length > state.lastMessageCount;
    state.signatures.chat = signature;
    state.lastMessageCount = msgs.length;

    var list = $('msg-list');
    if (!list) return;
    list.textContent = '';

    if (!msgs.length) {
      list.appendChild(h('div', { class: 'empty chat-empty' },
        h('div', { class: 'empty-emoji', 'aria-hidden': 'true' }, '📮'),
        h('h4', {}, '아직 대화가 없어요'),
        h('p', {}, '이 방의 첫 메시지를 남겨 보세요.')
      ));
      return;
    }

    var lastDay = '';
    var prev = null;
    msgs.forEach(function (msg) {
      var key = dayKey(msg.at || Date.now());
      if (key !== lastDay) {
        lastDay = key;
        prev = null;
        list.appendChild(h('div', { class: 'day-divider' }, h('span', {}, fmtDay(msg.at || Date.now()))));
      }
      var mine = !!state.identity && msg.memberId === state.identity.id;
      var sameDay = prev && dayKey(prev.at) === key;
      var grouped = !!prev && prev.memberId === msg.memberId && sameDay && (msg.at - prev.at) < 3 * 60 * 1000;
      list.appendChild(messageNode(msg, mine, grouped));
      prev = msg;
    });

    if (state.atBottom) {
      requestAnimationFrame(scrollChatToBottom);
    }
    if (grew && !state.atBottom) showJump(true);
    updateJumpButton();
  }

  function messageNode(msg, mine, grouped) {
    var body = h('div', { class: 'msg-body' },
      !grouped && h('div', { class: 'msg-name' },
        h('span', { class: 'msg-name-text' }, msg.name || '피클'),
        h('span', { class: 'msg-name-time' }, fmtTime(msg.at))
      ),
      h('div', { class: 'bubble-row' },
        mine ? h('button', {
          type: 'button',
          class: 'msg-delete',
          title: '메시지 삭제',
          'aria-label': '메시지 삭제',
          onclick: function () { deleteMessage(msg.id); }
        }, '×') : null,
        h('div', { class: 'msg-bubble' },
          h('span', { class: 'bubble-text' }, msg.text || ''),
          h('span', { class: 'msg-time' }, fmtTime(msg.at))
        )
      )
    );

    if (grouped) body.classList.add('grouped');

    return h('div', { class: 'msg' + (mine ? ' mine' : '') + (grouped ? ' grouped' : '') },
      h('div', {
        class: 'msg-avatar' + (grouped ? ' ghost' : ''),
        'aria-hidden': 'true'
      }, grouped ? '' : (msg.emoji || '🥒')),
      body
    );
  }

  function scrollChatToBottom() {
    var box = $('msg-scroll');
    if (!box) return;
    box.scrollTop = box.scrollHeight;
    showJump(false);
  }

  function updateJumpButton() {
    var box = $('msg-scroll');
    var jump = $('jump-latest');
    if (!box || !jump) return;
    var distance = box.scrollHeight - box.scrollTop - box.clientHeight;
    if (distance < 40) jump.hidden = true;
  }

  function showJump(show) {
    var jump = $('jump-latest');
    if (jump) jump.hidden = !show;
  }

  function sendMessage() {
    var input = $('composer-input');
    if (!input) return;
    var text = input.value.replace(/\s+$/, '');
    if (!text.trim()) return;
    if (!state.identity) {
      toast('먼저 내 피클 이름을 정해 주세요');
      openIdentityDialog();
      return;
    }
    if (!state.activeRoomId) return;

    var roomId = state.activeRoomId;
    var id = Store.newId();
    Store.set('messages/' + roomId + '/' + id, {
      text: text,
      at: Date.now(),
      memberId: state.identity.id,
      name: state.identity.name,
      emoji: state.identity.emoji
    });
    Store.update('members/' + state.identity.id, {
      name: state.identity.name,
      emoji: state.identity.emoji,
      at: Date.now()
    });
    input.value = '';
    autoGrow(input);
    updateSendState();
    stopTyping();
    if (window.PickleStage) window.PickleStage.sayMine(text);
    state.atBottom = true;
    requestAnimationFrame(scrollChatToBottom);
  }

  function deleteMessage(msgId) {
    if (!state.activeRoomId) return;
    Store.remove('messages/' + state.activeRoomId + '/' + msgId);
    toast('메시지를 삭제했어요');
  }

  function autoGrow(el) {
    if (!el) return;
    el.style.height = 'auto';
    var next = Math.min(el.scrollHeight, 168);
    el.style.height = next + 'px';
  }

  function updateSendState() {
    var input = $('composer-input');
    var button = $('send-btn');
    if (!input || !button) return;
    button.disabled = !input.value.trim();
  }

  /* ------------------------------------------------------------------ 메모 */

  function renderNote(force) {
    var roomId = state.activeRoomId;
    if (!roomId) return;
    var note = at('notes/' + roomId) || {};
    var text = typeof note.text === 'string' ? note.text : '';
    var input = $('note-input');
    if (!input) return;

    var signature = roomId + '|' + text + '|' + (note.at || 0) + '|' + (note.name || '');
    var focused = document.activeElement === input;

    if (!force && signature === state.signatures.note) return;

    var remoteChanged = focused && state.note.dirty && (note.at || 0) > state.note.lastLocalAt;

    if (!state.note.dirty && !remoteChanged) {
      if (input.value !== text) input.value = text;
    }
    state.signatures.note = signature;

    var meta = $('note-meta');
    if (meta) {
      meta.textContent = note.at
        ? '마지막 수정: ' + (note.name || '피클') + ' · ' + fmtRelative(note.at)
        : '이 방의 피클들이 함께 보고 고칩니다';
    }
    var count = $('note-count');
    if (count) count.textContent = (state.note.dirty ? input.value.length : text.length) + '자';

    showConflict(!!remoteChanged);
  }

  function showConflict(show) {
    var box = $('note-conflict');
    if (!box) return;
    box.hidden = !show;
  }

  function onNoteInput() {
    var input = $('note-input');
    if (!input || !state.activeRoomId) return;
    state.note.dirty = true;
    state.note.roomId = state.activeRoomId;
    showConflict(false);
    var count = $('note-count');
    if (count) count.textContent = input.value.length + '자';
    setSavePill('저장 중…', false);

    window.clearTimeout(state.note.timer);
    state.note.timer = window.setTimeout(flushNote, 700);
  }

  function flushNote() {
    window.clearTimeout(state.note.timer);
    if (!state.note.dirty || !state.note.roomId) return;
    var input = $('note-input');
    var roomId = state.note.roomId;
    var text = input ? input.value : '';
    if (!state.identity) {
      toast('먼저 내 피클 이름을 정해 주세요');
      return;
    }
    state.note.dirty = false;
    state.note.lastLocalAt = Date.now();
    state.signatures.note = ''; // 우리 저장 결과를 다시 그리도록
    Store.set('notes/' + roomId, {
      text: text,
      at: Date.now(),
      memberId: state.identity.id,
      name: state.identity.name
    }).then(function () {
      setSavePill('저장됨', true);
    }).catch(function () {
      setSavePill('저장 실패', false);
      toast('메모를 저장하지 못했어요');
    });
  }

  function setSavePill(text, fade) {
    var pill = $('note-status');
    if (!pill) return;
    pill.textContent = text;
    pill.hidden = false;
    pill.classList.toggle('ok', !!fade);
    if (fade) {
      window.clearTimeout(pill._timer);
      pill._timer = window.setTimeout(function () {
        pill.classList.add('fade');
        window.setTimeout(function () { pill.hidden = true; pill.classList.remove('fade'); }, 400);
      }, 2200);
    }
  }

  function reloadNoteFromServer() {
    var roomId = state.activeRoomId;
    var note = at('notes/' + roomId) || {};
    var input = $('note-input');
    if (!input) return;
    input.value = typeof note.text === 'string' ? note.text : '';
    state.note.dirty = false;
    state.note.lastLocalAt = note.at || 0;
    state.signatures.note = '';
    showConflict(false);
    setSavePill('불러옴', true);
  }

  /* ------------------------------------------------------------------ 할 일 */

  function renderTodos(force) {
    var roomId = state.activeRoomId;
    if (!roomId) return;
    var todos = todosOf(roomId);
    var members = roster();

    var signature = roomId + '|' + state.todoFilter + '|' + JSON.stringify(
      todos.map(function (t) { return [t.id, t.text, !!t.done, t.assignee, t.createdAt, t.name]; })
    ) + '|' + JSON.stringify(members.map(function (m) { return [m.id, m.name, m.emoji]; }));
    if (!force && signature === state.signatures.todos) return;
    state.signatures.todos = signature;
    var list = $('todo-list');
    if (!list) return;
    list.textContent = '';

    var done = todos.filter(function (t) { return !!t.done; }).length;
    var total = todos.length;

    var progressText = $('todo-progress-text');
    if (progressText) progressText.textContent = total ? done + ' / ' + total : '';
    var bar = $('todo-progress-bar');
    if (bar) bar.style.width = total ? Math.round((done / total) * 100) + '%' : '0%';
    var summary = $('todo-summary');
    if (summary) {
      summary.textContent = total
        ? '완료 ' + done + '개 · 남은 일 ' + (total - done) + '개'
        : '아직 할 일이 없습니다';
    }

    var select = $('todo-assignee');
    if (select) {
      var current = select.value;
      select.textContent = '';
      select.appendChild(h('option', { value: '' }, '담당 없음'));
      members.forEach(function (m) {
        select.appendChild(h('option', { value: m.id }, m.emoji + ' ' + m.name));
      });
      if (current && members.some(function (m) { return m.id === current; })) select.value = current;
    }

    var filtered = todos.filter(function (t) {
      if (state.todoFilter === 'done') return !!t.done;
      if (state.todoFilter === 'open') return !t.done;
      return true;
    });

    if (!filtered.length) {
      list.appendChild(h('li', { class: 'empty-list' },
        h('span', { class: 'empty-emoji', 'aria-hidden': 'true' }, state.todoFilter === 'done' ? '🎉' : '🗒️'),
        h('p', {}, state.todoFilter === 'done'
          ? '완료한 일이 아직 없어요'
          : state.todoFilter === 'open'
            ? '진행 중인 할 일이 없어요'
            : '첫 할 일을 추가해 보세요')
      ));
      return;
    }

    filtered.forEach(function (todo) {
      list.appendChild(todoNode(todo));
    });
  }

  function todoNode(todo) {
    var assignee = todo.assignee
      ? { name: nameOf(todo.assignee), emoji: emojiOf(todo.assignee) }
      : null;

    return h('li', { class: 'todo' + (todo.done ? ' done' : '') },
      h('button', {
        type: 'button',
        class: 'todo-check',
        role: 'checkbox',
        'aria-checked': todo.done ? 'true' : 'false',
        'aria-label': (todo.done ? '완료 취소: ' : '완료로 표시: ') + (todo.text || ''),
        onclick: function () { toggleTodo(todo); }
      }, h('span', { class: 'check-mark', 'aria-hidden': 'true' }, todo.done ? '✓' : '')),
      h('div', { class: 'todo-main' },
        h('p', { class: 'todo-text' }, todo.text || ''),
        h('p', { class: 'todo-meta' },
          assignee ? h('span', { class: 'assignee' }, assignee.emoji + ' ' + assignee.name) : null,
          h('span', {},
            todo.done
              ? '완료 · ' + fmtRelative(todo.doneAt || todo.createdAt)
              : (todo.name || '피클') + '님이 올림 · ' + fmtRelative(todo.createdAt))
        )
      ),
      h('button', {
        type: 'button',
        class: 'todo-del',
        title: '삭제',
        'aria-label': '할 일 삭제',
        onclick: function () { deleteTodo(todo.id); }
      }, '×')
    );
  }

  function addTodo(event) {
    if (event) event.preventDefault();
    var input = $('todo-input');
    var select = $('todo-assignee');
    if (!input || !state.activeRoomId) return;
    var text = input.value.trim();
    if (!text) {
      input.focus();
      return;
    }
    if (!state.identity) {
      toast('먼저 내 피클 이름을 정해 주세요');
      openIdentityDialog();
      return;
    }
    var roomId = state.activeRoomId;
    var id = Store.newId();
    Store.set('todos/' + roomId + '/' + id, {
      text: text,
      done: false,
      assignee: select ? select.value : '',
      createdAt: Date.now(),
      memberId: state.identity.id,
      name: state.identity.name
    });
    input.value = '';
    input.focus();
    state.todoFilter = 'all';
    syncTodoFilterChips();
  }

  function toggleTodo(todo) {
    if (!state.activeRoomId) return;
    var next = !todo.done;
    Store.update('todos/' + state.activeRoomId + '/' + todo.id, {
      done: next,
      doneAt: next ? Date.now() : null
    });
  }

  function deleteTodo(todoId) {
    if (!state.activeRoomId) return;
    Store.remove('todos/' + state.activeRoomId + '/' + todoId);
    toast('할 일을 삭제했어요');
  }

  function syncTodoFilterChips() {
    Array.prototype.forEach.call(document.querySelectorAll('#todo-filters .chip'), function (chip) {
      chip.classList.toggle('active', chip.dataset.filter === state.todoFilter);
    });
  }

  /* ------------------------------------------------------------------ 투표 */

  function renderPolls(force) {
    var roomId = state.activeRoomId;
    if (!roomId) return;
    var polls = pollsOf(roomId);
    var signature = roomId + '|' + JSON.stringify(polls.map(function (p) {
      return [p.id, p.topic, !!p.closed, p.createdAt, p.name, p.options, p.votes];
    }));
    if (!force && signature === state.signatures.polls) return;
    state.signatures.polls = signature;

    var list = $('poll-list');
    if (!list) return;
    list.textContent = '';

    if (!polls.length) {
      list.appendChild(h('div', { class: 'empty' },
        h('div', { class: 'empty-emoji', 'aria-hidden': 'true' }, '🗳️'),
        h('h4', {}, '아직 투표가 없어요'),
        h('p', {}, '주제와 선택지를 올리면 모두가 바로 투표할 수 있어요.')
      ));
      return;
    }

    polls.forEach(function (poll) {
      list.appendChild(pollCard(poll));
    });
  }

  function pollCard(poll) {
    var options = Object.keys(poll.options || {}).map(function (id) {
      return Object.assign({ id: id }, poll.options[id] || {});
    });
    var votes = poll.votes || {};
    var total = Object.keys(votes).length;
    var counts = {};
    options.forEach(function (opt) { counts[opt.id] = 0; });
    Object.keys(votes).forEach(function (voterId) {
      var optionId = votes[voterId];
      if (counts[optionId] !== undefined) counts[optionId] += 1;
    });
    var myVote = state.identity ? votes[state.identity.id] : null;
    var maxCount = options.reduce(function (max, opt) { return Math.max(max, counts[opt.id]); }, 0);

    var rows = options.map(function (opt) {
      var count = counts[opt.id];
      var pct = total ? Math.round((count / total) * 100) : 0;
      var voters = Object.keys(votes)
        .filter(function (voterId) { return votes[voterId] === opt.id; })
        .map(function (voterId) { return nameOf(voterId); });

      var votersRow = voters.length
        ? h('span', { class: 'opt-voters' },
          voters.slice(0, 4).map(function (name) {
            return h('span', { class: 'voter-chip' }, name);
          }),
          voters.length > 4 ? h('span', { class: 'voter-chip more' }, '+' + (voters.length - 4)) : null
        )
        : null;

      return h('button', {
        type: 'button',
        class: 'poll-opt' +
          (myVote === opt.id ? ' voted' : '') +
          (!poll.closed && myVote === opt.id ? ' mine' : '') +
          (poll.closed && count === maxCount && maxCount > 0 ? ' top' : '') +
          (poll.closed ? ' locked' : ''),
        disabled: !!poll.closed,
        onclick: function () { votePoll(poll.id, opt.id); }
      },
        h('span', { class: 'opt-fill', style: 'width:' + pct + '%' }),
        h('span', { class: 'opt-inner' },
          h('span', { class: 'opt-label' },
            opt.text || '선택지',
            myVote === opt.id ? h('span', { class: 'opt-check', 'aria-label': '내 선택' }, '✓') : null
          ),
          h('span', { class: 'opt-count' }, count + '표 · ' + pct + '%')
        ),
        votersRow
      );
    });

    return h('article', { class: 'poll-card' + (poll.closed ? ' closed' : '') },
      h('header', { class: 'poll-head' },
        h('div', { class: 'poll-head-text' },
          h('h4', {}, poll.topic || '제목 없는 투표'),
          h('p', { class: 'poll-meta' },
            (poll.name || '피클') + '님이 올림 · ' + fmtRelative(poll.createdAt) + ' · ' + total + '명 참여'
          )
        ),
        h('span', { class: 'badge ' + (poll.closed ? 'closed' : 'open') }, poll.closed ? '마감' : '진행 중')
      ),
      h('div', { class: 'poll-options' }, rows),
      h('div', { class: 'poll-foot' },
        poll.closed
          ? h('button', { type: 'button', class: 'btn ghost', onclick: function () { reopenPoll(poll); } }, '재투표 열기')
          : h('button', { type: 'button', class: 'btn ghost', onclick: function () { closePoll(poll); } }, '투표 마감'),
        h('span', { class: 'poll-hint' }, poll.closed ? '마감된 투표는 결과만 볼 수 있어요' : '선택지를 누르면 바로 투표됩니다'),
        h('button', { type: 'button', class: 'btn ghost danger', onclick: function () { deletePoll(poll); } }, '삭제')
      )
    );
  }

  function votePoll(pollId, optionId) {
    if (!state.identity) {
      toast('먼저 내 피클 이름을 정해 주세요');
      openIdentityDialog();
      return;
    }
    if (!state.activeRoomId) return;
    var base = 'polls/' + state.activeRoomId + '/' + pollId + '/votes/' + state.identity.id;
    var poll = at('polls/' + state.activeRoomId + '/' + pollId) || {};
    var myVote = (poll.votes || {})[state.identity.id];
    if (myVote === optionId) {
      Store.remove(base);
      toast('표를 취소했어요');
    } else {
      Store.set(base, optionId);
      if (myVote) toast('표를 바꿨어요');
    }
  }

  function closePoll(poll) {
    var total = Object.keys(poll.votes || {}).length;
    confirmDialog({
      title: '투표를 마감할까요?',
      message: '‘' + (poll.topic || '투표') + '’ · ' + total + '명 참여',
      detail: '마감하면 결과만 볼 수 있고, 필요하면 재투표로 다시 열 수 있어요.',
      confirmLabel: '마감하기'
    }).then(function (ok) {
      if (!ok) return;
      Store.update('polls/' + state.activeRoomId + '/' + poll.id, {
        closed: true,
        closedAt: Date.now(),
        closedBy: state.identity ? state.identity.name : ''
      });
      toast('투표를 마감했어요');
    });
  }

  function reopenPoll(poll) {
    var total = Object.keys(poll.votes || {}).length;
    confirmDialog({
      title: '다시 투표를 열까요?',
      message: total ? '지금까지의 ' + total + '표가 초기화됩니다.' : '아직 표가 없어요.',
      detail: '새 기준으로 다시 모을 때 사용하세요.',
      confirmLabel: '재투표 시작'
    }).then(function (ok) {
      if (!ok) return;
      Store.remove('polls/' + state.activeRoomId + '/' + poll.id + '/votes');
      Store.update('polls/' + state.activeRoomId + '/' + poll.id, { closed: false, closedAt: null });
      toast('투표를 다시 열었어요');
    });
  }

  function deletePoll(poll) {
    confirmDialog({
      title: '투표를 삭제할까요?',
      message: '‘' + (poll.topic || '투표') + '’',
      detail: '지금까지의 표도 함께 사라지며 되돌릴 수 없어요.',
      confirmLabel: '삭제',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      Store.remove('polls/' + state.activeRoomId + '/' + poll.id);
      toast('투표를 삭제했어요');
    });
  }

  function openPollComposer() {
    if (!state.activeRoomId) return;
    if (!state.identity) {
      toast('먼저 내 피클 이름을 정해 주세요');
      openIdentityDialog();
      return;
    }

    var topicInput = h('input', {
      type: 'text',
      class: 'text-input',
      placeholder: '예: 이번 주 모임은 언제?',
      maxlength: '80',
      'data-autofocus': ''
    });
    var optionBox = h('div', { class: 'option-editor' });
    var error = h('p', { class: 'form-error', hidden: true });

    function addOptionRow(value) {
      var input = h('input', {
        type: 'text',
        class: 'text-input',
        placeholder: '선택지 ' + (optionBox.children.length + 1),
        maxlength: '60'
      });
      if (value) input.value = value;
      var row = h('div', { class: 'option-row' },
        input,
        h('button', {
          type: 'button',
          class: 'opt-remove',
          'aria-label': '선택지 삭제',
          onclick: function () {
            if (optionBox.children.length <= 2) {
              toast('선택지는 두 개 이상 필요해요');
              return;
            }
            row.remove();
          }
        }, '×')
      );
      optionBox.appendChild(row);
      return input;
    }

    addOptionRow();
    addOptionRow();

    var body = h('div', { class: 'poll-form' },
      h('label', { class: 'field' }, h('span', {}, '주제'), topicInput),
      h('div', { class: 'field' },
        h('span', {}, '선택지'),
        optionBox,
        h('button', {
          type: 'button',
          class: 'link-btn',
          onclick: function () {
            if (optionBox.children.length >= 6) {
              toast('선택지는 최대 6개까지 만들 수 있어요');
              return;
            }
            addOptionRow().focus();
          }
        }, '+ 선택지 추가'),
        h('p', { class: 'field-hint' }, '두 개 이상, 최대 여섯 개까지 만들 수 있어요')
      ),
      error
    );

    var close = openModal({
      title: '새 투표',
      subtitle: '이 방의 피클들이 함께 투표합니다',
      body: body,
      actions: [
        { label: '취소', kind: 'ghost' },
        {
          label: '투표 올리기',
          kind: 'primary',
          onClick: function () {
            var topic = topicInput.value.trim();
            var texts = Array.prototype.map.call(optionBox.querySelectorAll('input'), function (input) {
              return input.value.trim();
            }).filter(Boolean);
            if (!topic) {
              error.textContent = '투표 주제를 입력해 주세요';
              error.hidden = false;
              topicInput.focus();
              return false;
            }
            if (texts.length < 2) {
              error.textContent = '선택지를 두 개 이상 입력해 주세요';
              error.hidden = false;
              return false;
            }
            var options = {};
            texts.forEach(function (text, index) {
              options['o' + (index + 1)] = { text: text };
            });
            Store.set('polls/' + state.activeRoomId + '/' + Store.newId(), {
              topic: topic,
              options: options,
              votes: {},
              closed: false,
              createdAt: Date.now(),
              memberId: state.identity.id,
              name: state.identity.name
            });
            toast('투표를 올렸어요');
          }
        }
      ],
      onClose: null
    });
    return close;
  }

  /* ------------------------------------------------------------------ 모달 */

  function openModal(opts) {
    var host = $('modal-root');
    if (!host) return function () {};

    var titleId = 'modal-title-' + Math.random().toString(36).slice(2, 8);
    var overlay = h('div', { class: 'modal-backdrop' });

    function close() {
      document.removeEventListener('keydown', onKey);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (opts.onClose) opts.onClose();
      if (opts.returnFocus && typeof opts.returnFocus.focus === 'function') opts.returnFocus.focus();
    }

    function onKey(event) {
      if (event.key === 'Escape' && opts.dismissible !== false) {
        event.stopPropagation();
        close();
      }
    }

    var bodyHost = h('div', { class: 'modal-body' });
    addChild(bodyHost, opts.body || null);

    var actions = h('footer', { class: 'modal-actions' });
    (opts.actions || []).forEach(function (action) {
      actions.appendChild(h('button', {
        type: 'button',
        class: 'btn ' + (action.kind || 'ghost'),
        dataset: action.role ? { role: action.role } : null,
        onclick: function () {
          var keep = action.onClick ? action.onClick(close) : undefined;
          if (keep !== false) close();
        }
      }, action.label));
    });

    var modal = h('div', {
      class: 'modal' + (opts.wide ? ' wide' : ''),
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': titleId
    },
      h('div', { class: 'modal-head' },
        h('div', {},
          h('h3', { class: 'modal-title', id: titleId }, opts.title || ''),
          opts.subtitle ? h('p', { class: 'modal-sub' }, opts.subtitle) : null
        ),
        h('button', { type: 'button', class: 'icon-btn modal-close', 'aria-label': '닫기', onclick: close }, '×')
      ),
      bodyHost,
      (opts.actions && opts.actions.length) ? actions : null
    );

    overlay.appendChild(modal);
    overlay.addEventListener('mousedown', function (event) {
      if (event.target === overlay && opts.dismissible !== false) close();
    });

    host.appendChild(overlay);
    document.addEventListener('keydown', onKey);

    requestAnimationFrame(function () {
      var target = modal.querySelector('[data-autofocus]') ||
        modal.querySelector('input, textarea, select') ||
        modal.querySelector('.modal-actions .btn.primary') ||
        modal.querySelector('button');
      if (target) target.focus();
      if (opts.onMount) opts.onMount(modal);
    });

    return close;
  }

  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      var settled = false;
      function settle(value) {
        if (settled) return;
        settled = true;
        resolve(value);
      }
      openModal({
        title: opts.title || '확인',
        subtitle: opts.message || '',
        body: opts.detail ? h('p', { class: 'confirm-detail' }, opts.detail) : null,
        actions: [
          { label: opts.cancelLabel || '취소', kind: 'ghost', onClick: function () { settle(false); } },
          { label: opts.confirmLabel || '확인', kind: opts.danger ? 'danger' : 'primary', onClick: function () { settle(true); } }
        ],
        onClose: function () { settle(false); }
      });
    });
  }

  function toast(message, kind) {
    var root = $('toast-root');
    if (!root) return;
    var node = h('div', { class: 'toast' + (kind ? ' ' + kind : ''), role: 'status' }, message);
    root.appendChild(node);
    window.setTimeout(function () { node.classList.add('out'); }, 2400);
    window.setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 2800);
  }

  /* -------------------------------------------------------- 내 프로필(피클) */

  function loadIdentity() {
    var saved = loadJSON(LS.identity, null);
    if (saved && saved.id && saved.name) {
      var conf = window.PickleStage
        ? window.PickleStage.normalizeChar(saved, saved.id)
        : { kind: 'pixel', variant: 'cat', color: '' };
      return {
        id: String(saved.id),
        name: String(saved.name),
        emoji: saved.emoji || '🥒',
        charType: conf.kind,
        charVariant: conf.variant,
        charColor: conf.color || ''
      };
    }
    return null;
  }

  /* 입장·프로필 모달의 캐릭터 선택기 (도트 캐릭터 / 피클 자음) */
  function buildCharPicker(initial) {
    var Stage = window.PickleStage;
    var api = Stage ? Stage.variants() : { pixel: [], consonants: [], colors: [] };
    var current = {
      kind: initial && initial.charType === 'pickle' ? 'pickle' : 'pixel',
      variant: initial ? initial.charVariant : '',
      color: initial && initial.charColor ? initial.charColor : ''
    };

    if (current.kind === 'pickle') {
      if (api.consonants.indexOf(current.variant) < 0) current.variant = api.consonants[0] || 'ㄴ';
      if (!api.colors.some(function (c) { return c.id === current.color; })) {
        current.color = api.colors[0] ? api.colors[0].id : 'mint';
      }
    } else if (!api.pixel.some(function (v) { return v.id === current.variant; })) {
      current.variant = api.pixel[0] ? api.pixel[0].id : 'cat';
    }

    var previewFig = h('div', { class: 'preview-figure', 'aria-hidden': 'true' });
    var previewName = h('b', {}, '');
    var previewDesc = h('p', {}, '');
    var previewBox = h('div', { class: 'char-preview' }, previewFig, h('div', {}, previewName, previewDesc));

    var pixelGrid = h('div', { class: 'char-grid', role: 'group', 'aria-label': '도트 캐릭터 선택' });
    var pickleGrid = h('div', { class: 'char-grid', role: 'group', 'aria-label': '자음 선택' });
    var colorBox = h('div', { class: 'char-colors', role: 'group', 'aria-label': '자음 색상' });
    var colorLabel = h('span', { class: 'field-hint' }, '색상');
    var pixelPanel = h('div', { class: 'char-panel' }, pixelGrid);
    var picklePanel = h('div', { class: 'char-panel' }, pickleGrid, colorLabel, colorBox);

    var tabPixel = h('button', { type: 'button', class: 'char-tab', onclick: function () { current.kind = 'pixel'; if (!api.pixel.some(function (v) { return v.id === current.variant; })) current.variant = api.pixel[0].id; sync(); } }, '🕹️ 도트 캐릭터');
    var tabPickle = h('button', { type: 'button', class: 'char-tab', onclick: function () { current.kind = 'pickle'; if (api.consonants.indexOf(current.variant) < 0) current.variant = api.consonants[0]; if (!current.color) current.color = api.colors[0].id; sync(); } }, '🥒 피클 자음');
    var tabs = h('div', { class: 'char-tabs', role: 'group' }, tabPixel, tabPickle);

    function cellButton(kind, value, label) {
      var cell = h('button', { type: 'button', class: 'char-cell', 'aria-pressed': 'false', title: label, onclick: function () {
        current.kind = kind;
        current.variant = value;
        sync();
      } });
      cell.dataset.value = value;
      cell.innerHTML = Stage ? Stage.spriteMarkup(kind, value, current.color, 'idle') : '';
      cell.appendChild(h('span', {}, label));
      return cell;
    }

    api.pixel.forEach(function (variant) {
      pixelGrid.appendChild(cellButton('pixel', variant.id, variant.name));
    });

    function renderPickles() {
      pickleGrid.textContent = '';
      api.consonants.forEach(function (letter) {
        pickleGrid.appendChild(cellButton('pickle', letter, letter));
      });
    }

    function renderColors() {
      colorBox.textContent = '';
      api.colors.forEach(function (color) {
        var dot = h('button', {
          type: 'button',
          class: 'color-dot',
          title: color.name,
          'aria-label': color.name,
          'aria-pressed': current.color === color.id ? 'true' : 'false',
          onclick: function () {
            current.color = color.id;
            current.kind = 'pickle';
            renderPickles();
            sync();
          }
        });
        dot.style.background = color.body;
        colorBox.appendChild(dot);
      });
    }

    function sync() {
      var pickle = current.kind === 'pickle';
      tabPixel.classList.toggle('active', !pickle);
      tabPickle.classList.toggle('active', pickle);
      pixelPanel.hidden = pickle;
      picklePanel.hidden = !pickle;
      Array.prototype.forEach.call(pixelGrid.children, function (cell) {
        var on = !pickle && cell.dataset.value === current.variant;
        cell.classList.toggle('selected', on);
        cell.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      Array.prototype.forEach.call(pickleGrid.children, function (cell) {
        var on = pickle && cell.dataset.value === current.variant;
        cell.classList.toggle('selected', on);
        cell.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      Array.prototype.forEach.call(colorBox.children, function (dot, index) {
        var on = pickle && api.colors[index] && api.colors[index].id === current.color;
        dot.classList.toggle('selected', on);
        dot.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      previewFig.innerHTML = Stage ? Stage.spriteMarkup(current.kind, current.variant, current.color, 'idle') : '';
      if (pickle) {
        var colorInfo = api.colors.filter(function (c) { return c.id === current.color; })[0];
        previewName.textContent = '피클 ' + current.variant + ' 캐릭터';
        previewDesc.textContent = '자음 몸체 · ' + (colorInfo ? colorInfo.name : '기본') + ' 색';
      } else {
        var info = api.pixel.filter(function (v) { return v.id === current.variant; })[0];
        previewName.textContent = info ? info.name + ' 도트 캐릭터' : '도트 캐릭터';
        previewDesc.textContent = '무대를 걸어 다니고 말풍선으로 대화해요';
      }
    }

    renderPickles();
    renderColors();
    sync();

    return {
      node: h('div', { class: 'char-picker' }, tabs, previewBox, pixelPanel, picklePanel),
      get value() {
        return {
          charType: current.kind,
          charVariant: current.variant,
          charColor: current.kind === 'pickle' ? current.color : ''
        };
      }
    };
  }

  function buildEmojiGrid(choices, initialEmoji, onPick) {
    var current = initialEmoji;
    var list = choices.slice();
    if (current && list.indexOf(current) < 0) list.unshift(current);
    var grid = h('div', { class: 'emoji-grid', role: 'group', 'aria-label': '이모지 선택' });
    list.forEach(function (emoji) {
      var button = h('button', {
        type: 'button',
        class: 'emoji-btn' + (emoji === current ? ' selected' : ''),
        'aria-pressed': emoji === current ? 'true' : 'false',
        title: emoji,
        onclick: function () {
          current = emoji;
          Array.prototype.forEach.call(grid.children, function (child) {
            var selected = child.dataset.emoji === emoji;
            child.classList.toggle('selected', selected);
            child.setAttribute('aria-pressed', selected ? 'true' : 'false');
          });
          if (onPick) onPick(emoji);
        }
      }, emoji);
      button.dataset.emoji = emoji;
      grid.appendChild(button);
    });
    return {
      node: grid,
      get value() { return current; }
    };
  }

  function openIdentityDialog(first) {
    var initial = state.identity;
    var nameInput = h('input', {
      type: 'text',
      class: 'text-input',
      value: initial ? initial.name : '',
      placeholder: '예: 일정 담당 피클',
      maxlength: '20',
      'data-autofocus': ''
    });
    var error = h('p', { class: 'form-error', hidden: true });
    var emojiGrid = buildEmojiGrid(EMOJI_CHOICES, initial ? initial.emoji : '🥒');
    var picker = buildCharPicker(initial);

    var body = h('div', { class: 'form-stack' },
      h('label', { class: 'field' }, h('span', {}, '이름 · 역할'), nameInput),
      h('p', { class: 'field-hint' }, first
        ? '이름은 방 안의 다른 피클에게 보입니다. 이 기기에만 저장돼요.'
        : '이름이나 이모지를 바꾸면 새 메시지부터 적용됩니다.'),
      h('div', { class: 'field' }, h('span', {}, '이모지'), emojiGrid.node),
      h('div', { class: 'field' },
        h('span', {}, '회의실 캐릭터'),
        picker.node,
        h('p', { class: 'field-hint' }, '무대에서 걸어 다니고 말풍선으로 대화합니다. 언제든 내 프로필에서 바꿀 수 있어요.')
      ),
      error
    );

    openModal({
      title: first ? '어떤 피클로 입장할까요?' : '내 프로필',
      subtitle: first ? '비서실에서 불릴 이름을 정해 주세요' : null,
      dismissible: !first,
      body: body,
      actions: (first ? [] : [{ label: '취소', kind: 'ghost' }]).concat([{
        label: first ? '입장하기' : '저장',
        kind: 'primary',
        role: 'submit',
        onClick: function () {
          var name = nameInput.value.trim();
          if (!name) {
            error.textContent = '이름을 입력해 주세요';
            error.hidden = false;
            nameInput.focus();
            return false;
          }
          saveIdentity({
            id: initial ? initial.id : 'm-' + Math.random().toString(36).slice(2, 10),
            name: name,
            emoji: emojiGrid.value,
            charType: picker.value.charType,
            charVariant: picker.value.charVariant,
            charColor: picker.value.charColor
          }, !first);
          return true;
        }
      }]),
      onMount: function (modal) {
        nameInput.addEventListener('keydown', function (event) {
          if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) {
            event.preventDefault();
            var submit = modal.querySelector('[data-role="submit"]');
            if (submit) submit.click();
          }
        });
        nameInput.select();
      }
    });
  }

  function saveIdentity(next, isEdit) {
    state.identity = next;
    saveJSON(LS.identity, next);
    registerMember();
    state.signatures.chat = '';
    state.signatures.rooms = '';
    state.signatures.todos = '';
    renderMe();
    renderAll();
    if (state.activeRoomId) {
      state.presenceRoomId = null;
      enterRoom(state.activeRoomId);
    }
    toast(isEdit ? '프로필을 저장했어요' : next.name + ' 피클로 입장했어요');
  }

  function registerMember() {
    if (!state.identity) return;
    Store.update('members/' + state.identity.id, {
      name: state.identity.name,
      emoji: state.identity.emoji,
      at: Date.now()
    });
  }

  /* -------------------------------------------------------------- 회의실 관리 */

  function openRoomDialog(room) {
    var isEdit = !!room;
    var nameInput = h('input', {
      type: 'text',
      class: 'text-input',
      value: room ? room.name || '' : '',
      placeholder: '예: 여행 준비방',
      maxlength: '20',
      'data-autofocus': ''
    });
    var error = h('p', { class: 'form-error', hidden: true });
    var emojiGrid = buildEmojiGrid(ROOM_PRESETS, room ? room.emoji || '💬' : '💬');

    var body = h('div', {},
      h('label', { class: 'field' }, h('span', {}, '회의실 이름'), nameInput),
      h('div', { class: 'field' }, h('span', {}, '아이콘'), emojiGrid.node),
      error
    );

    openModal({
      title: isEdit ? '회의실 바꾸기' : '새 회의실',
      subtitle: isEdit ? null : '방마다 채팅·공유 메모·할 일·투표가 따로 생깁니다',
      body: body,
      actions: [{ label: '취소', kind: 'ghost' }, {
        label: isEdit ? '저장' : '만들기',
        kind: 'primary',
        role: 'submit',
        onClick: function () {
          var name = nameInput.value.trim();
          if (!name) {
            error.textContent = '회의실 이름을 입력해 주세요';
            error.hidden = false;
            nameInput.focus();
            return false;
          }
          if (isEdit) {
            Store.update('rooms/' + room.id, { name: name, emoji: emojiGrid.value });
            toast('회의실을 바꿨어요');
          } else {
            var id = Store.newId();
            state.pendingRoomId = id;
            Store.set('rooms/' + id, {
              name: name,
              emoji: emojiGrid.value,
              caption: '',
              createdAt: Date.now(),
              createdBy: state.identity ? state.identity.id : 'system'
            });
            toast('회의실을 만들었어요');
          }
        }
      }],
      onMount: function (modal) {
        nameInput.addEventListener('keydown', function (event) {
          if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) {
            event.preventDefault();
            var submit = modal.querySelector('[data-role="submit"]');
            if (submit) submit.click();
          }
        });
      }
    });
  }

  function deleteRoom(room) {
    if (!room) return;
    if (getRooms().length <= 1) {
      toast('회의실은 하나 이상 있어야 해요');
      return;
    }
    confirmDialog({
      title: '회의실을 삭제할까요?',
      message: '‘' + (room.name || '이름 없는 방') + '’',
      detail: '이 방의 채팅·공유 메모·할 일·투표가 모두 지워지고, 되돌릴 수 없어요.',
      confirmLabel: '삭제',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      if (state.presenceRoomId === room.id) {
        leavePresence(room.id);
      }
      if (state.activeRoomId === room.id) {
        state.activeRoomId = null;
        state.note.dirty = false;
        state.note.conflict = false;
      }
      ['rooms', 'messages', 'notes', 'todos', 'polls', 'presence'].forEach(function (node) {
        Store.remove(node + '/' + room.id);
      });
      toast('회의실을 삭제했어요');
    });
  }

  function toggleRoomMenu(force) {
    var menu = $('room-menu');
    var button = $('room-menu-btn');
    if (!menu || !button) return;
    var open = typeof force === 'boolean' ? force : menu.hidden;
    menu.hidden = !open;
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function handleRoomMenu(action) {
    toggleRoomMenu(false);
    var room = activeRoom();
    if (!room) return;
    if (action === 'rename') openRoomDialog(room);
    else if (action === 'delete') deleteRoom(room);
  }

  /* ------------------------------------------------------------ 방 이동·접속 */

  function setActiveRoom(roomId) {
    closeSidebar();
    if (!roomId || roomId === state.activeRoomId) return;
    flushNote();
    window.clearTimeout(state.note.timer);
    state.note.dirty = false;
    state.note.conflict = false;
    state.note.roomId = roomId;
    state.note.lastLocalAt = 0;
    showConflict(false);

    var previous = state.activeRoomId;
    state.activeRoomId = roomId;
    state.atBottom = true;
    state.lastMessageCount = 0;
    state.signatures.chat = '';
    state.signatures.note = '';
    state.signatures.todos = '';
    state.signatures.polls = '';
    state.signatures.presence = '';

    if (previous && previous !== roomId) leavePresence(previous);
    state.typingOn = false;
    state.emoteState = null;
    enterRoom(roomId);
    markSeen(roomId);
    renderAll();
    if (state.tab === 'chat') requestAnimationFrame(scrollChatToBottom);
  }

  function markSeen(roomId) {
    if (!roomId) return;
    state.seen[roomId] = Date.now();
    saveJSON(LS.seen, state.seen);
  }

  function presencePayload() {
    var pose = window.PickleStage ? window.PickleStage.localPose() : { x: 32, y: 84, facing: 1 };
    var payload = {
      name: state.identity.name,
      emoji: state.identity.emoji,
      at: Date.now(),
      charType: state.identity.charType || 'pixel',
      charVariant: state.identity.charVariant || 'cat',
      charColor: state.identity.charColor || '',
      x: Math.round(pose.x * 10),
      y: Math.round(pose.y * 10),
      facing: pose.facing < 0 ? 'l' : 'r'
    };
    if (state.typingOn) {
      payload.typing = true;
      payload.typingAt = state.typingAt;
    }
    if (state.emoteState) {
      payload.emote = state.emoteState.id;
      payload.emoteAt = state.emoteState.at;
    }
    return payload;
  }

  function writePresence() {
    if (!state.identity || !state.presenceRoomId) return;
    Store.setPresence(state.presenceRoomId, state.identity.id, presencePayload());
  }

  function enterRoom(roomId) {
    if (!roomId || !state.identity) return;
    if (state.presenceRoomId !== roomId) {
      state.presenceRoomId = roomId;
    }
    writePresence();
    if (Store.needsPresenceHeartbeat()) {
      window.clearInterval(state.presenceTimer);
      state.presenceTimer = window.setInterval(writePresence, 15000);
    }
  }

  function leavePresence(roomId) {
    if (!state.identity) return;
    window.clearInterval(state.presenceTimer);
    state.presenceTimer = null;
    if (state.presenceRoomId === roomId) state.presenceRoomId = null;
    Store.clearPresence(roomId, state.identity.id);
  }

  /* ---------------------------------------------------------- 탭·사이드바 UI */

  function switchTab(tab) {
    if (!tab || tab === state.tab) return;
    if (state.tab === 'note') flushNote();
    state.tab = tab;
    state.signatures[tab] = '';
    renderTabs();
    renderActiveView(true);
    if (tab === 'chat') {
      state.atBottom = true;
      requestAnimationFrame(scrollChatToBottom);
    }
    if (tab === 'note') {
      var noteInput = $('note-input');
      if (noteInput && !state.note.dirty) {
        var note = at('notes/' + state.activeRoomId) || {};
        noteInput.value = typeof note.text === 'string' ? note.text : '';
      }
    }
  }

  function openSidebar() {
    var sidebar = $('sidebar');
    var scrim = $('scrim');
    if (!sidebar) return;
    sidebar.classList.add('open');
    if (scrim) scrim.hidden = false;
  }

  function closeSidebar() {
    var sidebar = $('sidebar');
    var scrim = $('scrim');
    if (!sidebar) return;
    sidebar.classList.remove('open');
    if (scrim) scrim.hidden = true;
  }

  /* ------------------------------------------------------------ 연결 상태 UI */

  function renderBanner() {
    var banner = $('conn-banner');
    if (!banner) return;
    if (state.mode === 'live') {
      banner.hidden = true;
      return;
    }
    if (loadJSON(LS.banner, false)) {
      banner.hidden = true;
      return;
    }
    var text = $('banner-text');
    if (text) {
      text.textContent = state.reason === 'error'
        ? 'Firebase 연결에 실패해 데모 모드로 시작했어요. 지금 작성한 내용은 이 브라우저에만 저장됩니다.'
        : '데모 모드 — 이 브라우저에만 저장됩니다. Firebase를 연결하면 여러 기기에서 실시간으로 함께 써요.';
    }
    banner.classList.toggle('warn', state.reason === 'error');
    banner.hidden = false;
  }

  function renderConn() {
    var label = $('conn-label');
    var status = $('conn-status');
    if (!label || !status) return;
    if (state.mode === 'live') {
      label.textContent = state.online ? '실시간 연결됨' : '연결 중…';
      status.classList.add('live');
      status.classList.toggle('offline', !state.online);
    } else {
      label.textContent = '데모 모드 · 이 브라우저에만 저장';
      status.classList.remove('live', 'offline');
      status.classList.add('demo');
    }
  }

  function openConnectHelp() {
    var snippet = [
      'window.PICKLE_CONFIG = {',
      "  rootPath: 'pickle-meeting-room',",
      '  firebaseConfig: {',
      "    apiKey: 'AIza...',",
      "    databaseURL: 'https://<프로젝트ID>-default-rtdb.firebaseio.com',",
      "    projectId: '<프로젝트ID>',",
      "    appId: '1:000000000000:web:xxxxxxxx'",
      '  }',
      '};'
    ].join('\n');

    openModal({
      title: '실시간 연결 방법',
      subtitle: 'Firebase Realtime Database를 붙이면 모든 기기에서 함께 씁니다',
      wide: true,
      body: h('div', { class: 'help' },
        h('ol', { class: 'help-steps' },
          h('li', {}, 'console.firebase.google.com 에서 프로젝트를 만들고 Realtime Database를 생성합니다.'),
          h('li', {}, '프로젝트 설정 > 내 앱 > 웹 앱 추가에서 firebaseConfig 값을 복사합니다.'),
          h('li', {}, 'config.js 의 firebaseConfig 를 그 값으로 바꿉니다.'),
          h('li', {}, 'database.rules.json 규칙을 Database > 규칙 화면에 붙여 넣습니다.')
        ),
        h('pre', { class: 'code' }, snippet),
        h('p', { class: 'field-hint' }, '설정이 비어 있으면 앱은 자동으로 데모 모드로 동작합니다.')
      ),
      actions: [{ label: '닫기', kind: 'primary' }]
    });
  }

  /* ------------------------------------------------------------------ 시드 */

  function ensureSeed() {
    if (state.seeded) return;
    var roomsNode = at('rooms');
    if (roomsNode && Object.keys(roomsNode).length) {
      state.seeded = true;
      return;
    }
    state.seeded = true;
    var fresh = !state.db || Object.keys(state.db).length === 0;

    Store.claimSeed().then(function (claimed) {
      if (!claimed) {
        /* 다른 기기가 먼저 만들고 있을 수 있습니다. 잠시 뒤에도 비어 있으면 직접 만듭니다. */
        window.setTimeout(function () {
          var again = at('rooms');
          if (!again || !Object.keys(again).length) createDefaultRooms(false);
        }, 4000);
        return;
      }
      var check = at('rooms');
      if (check && Object.keys(check).length) return;
      createDefaultRooms(fresh);
    }).catch(function () {
      createDefaultRooms(false);
    });
  }

  function createDefaultRooms(withSamples) {
    var now = Date.now();
    var ids = [];
    DEFAULT_ROOMS.forEach(function (room, index) {
      var id = Store.newId();
      ids.push(id);
      Store.set('rooms/' + id, {
        name: room.name,
        emoji: room.emoji,
        caption: room.caption,
        createdAt: now + index,
        createdBy: 'system'
      });
    });

    if (!withSamples || state.mode !== 'demo' || ids.length < 3) return;

    Store.update('members/office', { name: '합동 비서실', emoji: '🥒', at: now });
    Store.set('messages/' + ids[0] + '/' + Store.newId(), {
      text: '여기는 합동 비서실입니다. 방마다 채팅·공유 메모·할 일·투표를 함께 쓸 수 있어요.',
      at: now - 60000,
      memberId: 'office',
      name: '합동 비서실',
      emoji: '🥒'
    });
    Store.set('notes/' + ids[0], {
      text: '이번 주 할 일\n\n· 장보기 목록 정리\n· 모임 시간 확정\n· 다음 주 계획 초안',
      at: now - 120000,
      memberId: 'office',
      name: '합동 비서실'
    });
    Store.set('todos/' + ids[2] + '/' + Store.newId(), {
      text: '주간 브리핑 템플릿 만들기',
      done: false,
      assignee: '',
      createdAt: now - 30000,
      memberId: 'office',
      name: '합동 비서실'
    });
    Store.set('polls/' + ids[1] + '/' + Store.newId(), {
      topic: '이번 주 모임은 언제가 좋을까요?',
      options: {
        o1: { text: '금요일 저녁' },
        o2: { text: '토요일 오후' },
        o3: { text: '일요일 오후' }
      },
      votes: {},
      closed: false,
      createdAt: now - 50000,
      memberId: 'office',
      name: '합동 비서실'
    });
  }

  /* --------------------------------------------------------------- 이벤트 */

  function wireEvents() {
    var addRoom = $('add-room');
    if (addRoom) addRoom.addEventListener('click', function () { openRoomDialog(null); });

    var meBtn = $('me-btn');
    if (meBtn) meBtn.addEventListener('click', function () { openIdentityDialog(false); });

    var menuBtn = $('menu-btn');
    if (menuBtn) menuBtn.addEventListener('click', openSidebar);

    var sidebarClose = $('sidebar-close');
    if (sidebarClose) sidebarClose.addEventListener('click', closeSidebar);

    var scrim = $('scrim');
    if (scrim) scrim.addEventListener('click', closeSidebar);

    var roomMenuBtn = $('room-menu-btn');
    if (roomMenuBtn) {
      roomMenuBtn.addEventListener('click', function (event) {
        event.stopPropagation();
        toggleRoomMenu();
      });
    }

    var roomMenu = $('room-menu');
    if (roomMenu) {
      roomMenu.addEventListener('click', function (event) {
        event.stopPropagation();
        var button = event.target.closest('[data-action]');
        if (button) handleRoomMenu(button.dataset.action);
      });
    }

    document.addEventListener('click', function () { toggleRoomMenu(false); });

    var tabs = $('tabs');
    if (tabs) {
      tabs.addEventListener('click', function (event) {
        var button = event.target.closest('.tab');
        if (button) switchTab(button.dataset.tab);
      });
    }

    var composer = $('composer');
    if (composer) {
      composer.addEventListener('submit', function (event) {
        event.preventDefault();
        sendMessage();
      });
    }

    var input = $('composer-input');
    if (input) {
      input.addEventListener('input', function () {
        autoGrow(input);
        updateSendState();
        if (input.value.trim()) markTyping();
        else stopTyping();
      });
      input.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
          event.preventDefault();
          sendMessage();
        }
      });
    }

    var scroller = $('msg-scroll');
    if (scroller) {
      scroller.addEventListener('scroll', function () {
        var distance = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
        state.atBottom = distance < 60;
        if (state.atBottom) showJump(false);
      });
    }

    var jump = $('jump-latest');
    if (jump) {
      jump.addEventListener('click', function () {
        state.atBottom = true;
        scrollChatToBottom();
      });
    }

    var noteInput = $('note-input');
    if (noteInput) noteInput.addEventListener('input', onNoteInput);

    var noteReload = $('note-reload');
    if (noteReload) noteReload.addEventListener('click', reloadNoteFromServer);

    var todoForm = $('todo-form');
    if (todoForm) todoForm.addEventListener('submit', addTodo);

    var filters = $('todo-filters');
    if (filters) {
      filters.addEventListener('click', function (event) {
        var chip = event.target.closest('.chip');
        if (!chip) return;
        state.todoFilter = chip.dataset.filter;
        syncTodoFilterChips();
        state.signatures.todos = '';
        renderTodos(true);
      });
    }

    var addPoll = $('add-poll');
    if (addPoll) addPoll.addEventListener('click', openPollComposer);

    var bannerHelp = $('banner-help');
    if (bannerHelp) bannerHelp.addEventListener('click', openConnectHelp);

    var bannerClose = $('banner-close');
    if (bannerClose) {
      bannerClose.addEventListener('click', function () {
        saveJSON(LS.banner, true);
        var banner = $('conn-banner');
        if (banner) banner.hidden = true;
      });
    }

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && state.activeRoomId && state.tab === 'chat') {
        markSeen(state.activeRoomId);
        renderRoomList();
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        closeSidebar();
        toggleRoomMenu(false);
      }
    });

    window.addEventListener('beforeunload', function () {
      if (state.identity && state.presenceRoomId) {
        Store.clearPresence(state.presenceRoomId, state.identity.id);
      }
    });
  }

  /* ------------------------------------------------------------------ 시작 */

  function onDb(db) {
    state.db = db && typeof db === 'object' ? db : {};
    if (state.activeRoomId && state.tab === 'chat' && document.visibilityState !== 'hidden') {
      markSeen(state.activeRoomId);
    }
    renderAll();
  }

  function boot() {
    state.seen = loadJSON(LS.seen, {}) || {};
    state.identity = loadIdentity();

    Store.init().then(function () {
      state.mode = Store.mode;
      state.reason = Store.reason;
      state.detail = Store.detail;
      renderBanner();
      renderConn();
      Store.onConnection(function (online) {
        state.online = online;
        renderConn();
      });
      mountStage();
      Store.subscribe(onDb);
      ensureSeed();
      wireEvents();
      renderMe();
      if (state.identity) registerMember();
      else window.setTimeout(function () { openIdentityDialog(true); }, 400);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
