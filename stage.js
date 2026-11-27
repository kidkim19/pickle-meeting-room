/* ==========================================================================
   합동 비서실 — 무대(stage.js)
   --------------------------------------------------------------------------
   채팅 탭 위쪽의 "비주얼 회의실 무대"를 담당합니다.

   · 도트·픽셀 오피스 캐릭터 8종 / 피클 자음 캐릭터 10종 + 색상 8종
   · 방 아이콘에 맞춘 배경 테마 6종(카페 라운지·보드룸·스튜디오·서재·다이닝·브리핑 룸)
     — 새 방을 만들거나 아이콘을 바꿔도 themeKeyFor() 규칙이 자동 적용
   · 접속한 피클의 캐릭터가 무대를 걸어 다니고, 누르면 그 자리로 이동
   · 채팅 말풍선(최대 40자) · 입력 중 표시 · 이모지 리액션
   · 혼자일 때 체험할 수 있는 로컬 데모 동료 3명(DB에는 쓰지 않음)

   app.js 는 아래 공개 API 만 사용합니다.
     PickleStage.mount(opts)      무대를 만들고 이벤트를 연결
     PickleStage.sync(payload)    방·접속자 정보를 무대에 반영
     PickleStage.say(memberId,t)  해당 캐릭터 머리 위에 말풍선
     PickleStage.emote(id)        내 캐릭터 리액션 + 말풍선
     PickleStage.sitToggle()
     PickleStage.localPose()      내 캐릭터의 현재 위치(0~100)
     PickleStage.theme()          지금 배경 테마 { key, name, icon }
     PickleStage.variants()       선택 UI 에 쓸 캐릭터 목록
   ========================================================================== */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------ 캐릭터 목록 */

  var PIXEL_VARIANTS = [
    { id: 'cat', name: '고양이' },
    { id: 'dog', name: '강아지' },
    { id: 'bear', name: '곰' },
    { id: 'bunny', name: '토끼' },
    { id: 'fox', name: '여우' },
    { id: 'frog', name: '개구리' },
    { id: 'penguin', name: '펭귄' },
    { id: 'chick', name: '병아리' }
  ];

  var PICKLE_CONSONANTS = ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅇ', 'ㅈ', 'ㅎ'];

  var PICKLE_COLORS = [
    { id: 'mint', name: '민트', body: '#69C3A3', edge: '#3C8B70', ink: '#1F5C47' },
    { id: 'lime', name: '라임', body: '#B9CE6B', edge: '#83994A', ink: '#4C6130' },
    { id: 'apricot', name: '살구', body: '#F3B36C', edge: '#C07C3B', ink: '#7A4A1F' },
    { id: 'coral', name: '코랄', body: '#EE8B77', edge: '#BB5B49', ink: '#7A3327' },
    { id: 'sky', name: '하늘', body: '#86B9DF', edge: '#4F83AD', ink: '#2C5B80' },
    { id: 'lavender', name: '라벤더', body: '#B0A0D8', edge: '#7C6BAA', ink: '#4F4079' },
    { id: 'butter', name: '버터', body: '#EFD275', edge: '#C0A347', ink: '#7A6520' },
    { id: 'rose', name: '로즈', body: '#E9A3B9', edge: '#B96C84', ink: '#7A3B4F' }
  ];

  var EMOTES = {
    wave: { emoji: '👋', label: '인사', text: '안녕하세요!' },
    idea: { emoji: '💡', label: '번뜩', text: '좋은 생각이에요!' },
    clap: { emoji: '👏', label: '박수', text: '짝짝짝' },
    coffee: { emoji: '☕', label: '휴식', text: '잠깐 쉬어요' }
  };

  var DEMO_LINES = [
    '오늘 회의 시작할까요?',
    '자료 정리해 두었어요 📚',
    '이 안건은 어떠세요?',
    '커피 한 잔 하실래요? ☕',
    '좋은 의견 감사합니다!',
    '일정은 제가 맞춰 볼게요 📅',
    '잠깐 자리 비울게요',
    '회의실 분위기 좋네요 :)'
  ];

  var DEMO_REPLIES = ['확인했어요 👍', '좋은 생각이에요!', '조금만 더 볼게요', '그렇게 해요!', '메모해 둘게요 ✏️'];

  /* ----------------------------------------------------------- 픽셀 스프라이트 */

  var OUTLINE = '#332C27';

  var PIXEL_PALETTES = {
    cat: { fur: '#F0A968', dark: '#D4884A', light: '#FFEED6', cloth: '#7FB8A4', pants: '#4C6472', shoe: '#3A4A54', nose: '#E88079', ear: '#F6B4B4' },
    dog: { fur: '#C69567', dark: '#A3774D', light: '#F5E4CF', cloth: '#E9B85C', pants: '#5A4A3C', shoe: '#463A30', nose: '#4A3628', ear: '#8E6743' },
    bear: { fur: '#BB8E68', dark: '#9A7351', light: '#F1DDC8', cloth: '#8FB2D8', pants: '#4C5B6B', shoe: '#3E3A36', nose: '#4A3628', ear: '#9A7351' },
    bunny: { fur: '#F6F1E9', dark: '#DDD3C4', light: '#FFFFFF', cloth: '#EDA7BB', pants: '#8C7F74', shoe: '#6E635A', nose: '#E88079', ear: '#F6C4CE' },
    fox: { fur: '#E8834F', dark: '#C5653A', light: '#FFF1E0', cloth: '#6F92CC', pants: '#4A4038', shoe: '#3E3630', nose: '#3A2A24', ear: '#C5653A' },
    frog: { fur: '#93C46B', dark: '#71A24E', light: '#EDF7DA', cloth: '#F0CE6B', pants: '#5C7442', shoe: '#4A5A3A', nose: '#5C8B3C', ear: '#93C46B' },
    penguin: { fur: '#414E60', dark: '#2E3949', light: '#FBF7EF', cloth: '#E9B44C', pants: '#2E3949', shoe: '#E9B44C', nose: '#F0A04B', ear: '#414E60' },
    chick: { fur: '#F6D75E', dark: '#E2BE3C', light: '#FFF7D2', cloth: '#8FC7E8', pants: '#E2BE3C', shoe: '#E08E43', nose: '#E08E43', ear: '#E2BE3C' }
  };

  function pt(x, y, w, h, fill, opacity) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + fill + '"' +
      (opacity ? ' opacity="' + opacity + '"' : '') + '/>';
  }

  /* 동물 귀 — 머리 뒤에 그립니다. */
  function pixelEars(variant, p) {
    var s = '';
    if (variant === 'cat' || variant === 'fox') {
      s += pt(3.5, 1.5, 3, 3.5, OUTLINE) + pt(13.5 - 2, 1.5, 3, 3.5, OUTLINE);
      s += pt(4.5, 2, 1.5, 3, p.ear) + pt(12, 2, 1.5, 3, p.ear);
    } else if (variant === 'bear') {
      s += pt(2.5, 1, 4, 4, OUTLINE) + pt(11.5, 1, 4, 4, OUTLINE);
      s += pt(3.5, 2, 2, 2, p.ear) + pt(12.5, 2, 2, 2, p.ear);
    } else if (variant === 'bunny') {
      s += pt(6, 0, 3, 6, OUTLINE) + pt(9, 0, 3, 6, OUTLINE);
      s += pt(6.5, 0.75, 2, 4.5, p.ear) + pt(9.5, 0.75, 2, 4.5, p.ear);
    } else if (variant === 'dog') {
      s += pt(1.5, 5, 3.5, 6, OUTLINE) + pt(13, 5, 3.5, 6, OUTLINE);
      s += pt(2.25, 6, 2, 4, p.ear) + pt(13.75, 6, 2, 4, p.ear);
    }
    return s;
  }

  function pixelSvg(variant, frame) {
    var p = PIXEL_PALETTES[variant] || PIXEL_PALETTES.cat;
    var s = [];
    var sit = frame === 'sit';
    var walkA = frame === 'walkA';
    var walkB = frame === 'walkB';

    s.push(pixelEars(variant, p));

    /* 머리 */
    s.push(pt(3, 4, 12, 10, OUTLINE));
    s.push(pt(4, 5, 10, 8, p.fur));

    if (variant === 'penguin') {
      s.push(pt(5.5, 6.5, 7, 5.5, p.light));
    }
    if (variant === 'frog') {
      /* 개구리는 눈이 머리 위로 솟습니다. */
      s.push('<circle cx="5.6" cy="4.2" r="2.6" fill="' + OUTLINE + '"/>');
      s.push('<circle cx="12.4" cy="4.2" r="2.6" fill="' + OUTLINE + '"/>');
      s.push('<circle cx="5.6" cy="4.2" r="1.9" fill="' + p.light + '"/>');
      s.push('<circle cx="12.4" cy="4.2" r="1.9" fill="' + p.light + '"/>');
    } else {
      s.push(pt(7, 10, 4, 2, p.light));
    }

    /* 볼 · 코 · 입 */
    s.push(pt(5, 10, 1, 1, p.nose, 0.4));
    s.push(pt(12, 10, 1, 1, p.nose, 0.4));
    if (variant === 'chick') {
      s.push(pt(8, 10, 2, 1.5, p.nose));
    } else if (variant === 'frog') {
      s.push(pt(8, 9.5, 2, 1, p.nose));
    } else {
      s.push(pt(8, 10, 2, 1, p.nose));
    }
    s.push(pt(9, 11, 1, 1, OUTLINE));

    /* 눈 — CSS 로 깜빡입니다. */
    if (variant !== 'frog') {
      s.push('<g class="st-eyes">' +
        pt(6, 7.5, 2, 2, '#2B2320') + pt(11, 7.5, 2, 2, '#2B2320') +
        pt(6, 7.5, 1, 1, '#FFFFFF') + pt(11, 7.5, 1, 1, '#FFFFFF') +
        '</g>');
    } else {
      s.push('<g class="st-eyes">' +
        '<circle cx="5.6" cy="4.4" r="0.95" fill="#2B2320"/>' +
        '<circle cx="12.4" cy="4.4" r="0.95" fill="#2B2320"/>' +
        '</g>');
    }

    /* 몸통 */
    var bodyTop = sit ? 14 : 13;
    var bodyH = sit ? 5.5 : 6;
    s.push(pt(5, bodyTop, 8, bodyH, OUTLINE));
    s.push(pt(6, bodyTop + 1, 6, bodyH - 2, p.cloth));
    s.push(pt(7, bodyTop + 1, 1, 2, p.light, 0.55));

    /* 팔 */
    var armY = sit ? bodyTop - 2 : bodyTop - 1;
    s.push(pt(2.5, armY + 1, 2.5, 4.5, OUTLINE));
    s.push(pt(13, armY + 1, 2.5, 4.5, OUTLINE));
    s.push(pt(3, armY + 2, 1.5, 2.5, p.fur));
    s.push(pt(13.5, armY + 2, 1.5, 2.5, p.fur));

    /* 다리 · 신발 */
    if (sit) {
      s.push(pt(6, 19.5, 6, 2, OUTLINE));
      s.push(pt(6.5, 20, 5, 1, p.pants));
      s.push(pt(5.5, 21, 2.5, 1.5, p.shoe));
      s.push(pt(10, 21, 2.5, 1.5, p.shoe));
    } else {
      var lx = walkA ? 6 : walkB ? 7.5 : 6.8;
      var rx = walkA ? 9.8 : walkB ? 8.4 : 9.4;
      s.push(pt(lx - 0.4, 18.5, 2.6, 3.6, OUTLINE));
      s.push(pt(lx, 19, 1.8, 2.6, p.pants));
      s.push(pt(rx - 0.4, 18.5, 2.6, 3.6, OUTLINE));
      s.push(pt(rx, 19, 1.8, 2.6, p.pants));
      s.push(pt(lx - 1.2, 21.5, 3.2, 1.5, p.shoe));
      s.push(pt(rx - 1.2, walkA ? 21.8 : 21.5, 3.2, 1.5, p.shoe));
    }

    return '<svg viewBox="0 0 18 24" preserveAspectRatio="xMidYMax meet" shape-rendering="crispEdges" aria-hidden="true">' + s.join('') + '</svg>';
  }

  /* ------------------------------------------------------ 피클 자음 스프라이트 */

  var JAMO_PATHS = {
    'ㄱ': 'M4.6 4.4 H13.4 V16',
    'ㄴ': 'M4.6 3.8 V16 H13.4',
    'ㄷ': 'M13.4 4.4 H4.6 V15.6 H13.4',
    'ㄹ': 'M4.6 4 H13.4 V8.6 H4.6 V13 H13.4',
    'ㅁ': 'M4.6 4 H13.4 V16 H4.6 Z',
    'ㅂ': 'M4.6 3.6 V16 M13.4 3.6 V16 M4.6 9.2 H13.4 M4.6 14 H13.4',
    'ㅅ': 'M9 3.6 L4.6 16 M9 3.6 L13.4 16',
    'ㅇ': 'M9 10 m-5 0 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0',
    'ㅈ': 'M4.2 4.2 H13.8 M9 6.6 L5 16 M9 6.6 L13 16',
    'ㅎ': 'M6.4 3.4 H11.6 M4.4 7 H13.6 M9 13.2 m-3.6 0 a3.6 3.6 0 1 0 7.2 0 a3.6 3.6 0 1 0 -7.2 0'
  };

  function pickleColor(colorId) {
    for (var i = 0; i < PICKLE_COLORS.length; i += 1) {
      if (PICKLE_COLORS[i].id === colorId) return PICKLE_COLORS[i];
    }
    return PICKLE_COLORS[0];
  }

  function pickleSvg(consonant, colorId) {
    var c = pickleColor(colorId);
    var d = JAMO_PATHS[consonant] || JAMO_PATHS['ㅁ'];
    var s = [];

    /* 발 */
    s.push(pt(5.6, 19.6, 2.6, 2.2, OUTLINE));
    s.push(pt(9.8, 19.6, 2.6, 2.2, OUTLINE));
    s.push(pt(6.1, 19.6, 1.7, 1.2, c.edge));
    s.push(pt(10.3, 19.6, 1.7, 1.2, c.edge));

    /* 자음 몸체 — 테두리를 한 번 더 크게 그려 도톰하게 */
    s.push('<path d="' + d + '" fill="none" stroke="' + c.edge + '" stroke-width="3.9" stroke-linecap="square" stroke-linejoin="miter"/>');
    s.push('<path d="' + d + '" fill="none" stroke="' + c.body + '" stroke-width="2.5" stroke-linecap="square" stroke-linejoin="miter"/>');

    /* 하이라이트 */
    s.push('<ellipse cx="6" cy="6.4" rx="1.5" ry="1" fill="#FFFFFF" opacity=".22"/>');

    /* 눈 — 깜빡임 */
    s.push('<g class="st-eyes">' +
      '<circle cx="6.4" cy="8.2" r="1.85" fill="#FFFFFF"/>' +
      '<circle cx="11.6" cy="8.2" r="1.85" fill="#FFFFFF"/>' +
      '<circle cx="6.6" cy="8.3" r="0.95" fill="#26201B"/>' +
      '<circle cx="11.4" cy="8.3" r="0.95" fill="#26201B"/>' +
      '</g>');

    /* 볼 · 입 */
    s.push('<circle cx="4.6" cy="10.8" r="0.85" fill="#F27E7E" opacity=".5"/>');
    s.push('<circle cx="13.4" cy="10.8" r="0.85" fill="#F27E7E" opacity=".5"/>');
    s.push('<path d="M7.7 12 q1.3 1.3 2.6 0" fill="none" stroke="#26201B" stroke-width="0.85" stroke-linecap="round"/>');

    return '<svg viewBox="0 0 18 24" preserveAspectRatio="xMidYMax meet" aria-hidden="true">' + s.join('') + '</svg>';
  }

  function spriteMarkup(kind, variant, color, frame) {
    if (kind === 'pickle') return pickleSvg(variant, color);
    return pixelSvg(variant, frame || 'idle');
  }

  /* ------------------------------------------------------------- 무대 배경 */

  /* 방 아이콘·이름으로 배경 테마를 고릅니다. 방을 새로 만들거나 아이콘을 바꿔도
     같은 규칙이 그대로 적용됩니다. */

  var DEFAULT_THEME = 'lounge';

  var STAGE_THEMES = {
    lounge: { name: '카페 라운지', icon: '☕' },
    boardroom: { name: '보드룸', icon: '📅' },
    studio: { name: '브레인스토밍 스튜디오', icon: '💡' },
    archive: { name: '서재 아카이브', icon: '🗂️' },
    dining: { name: '다이닝 여행 라운지', icon: '🍽️' },
    newsroom: { name: '브리핑 룸', icon: '📌' }
  };

  /* 이모지에서 변이 선택자(U+FE0F)를 떼고 비교합니다. */
  function plainEmoji(value) {
    return String(value == null ? '' : value).replace(/[\uFE0E\uFE0F]/g, '').trim();
  }

  var EMOJI_THEME = {
    '💬': 'lounge', '🛋': 'lounge', '☕': 'lounge', '🏠': 'lounge', '🍵': 'lounge', '🌿': 'lounge',
    '📅': 'boardroom', '📆': 'boardroom', '🗓': 'boardroom', '🎯': 'boardroom', '⏰': 'boardroom', '🕒': 'boardroom',
    '💡': 'studio', '🧪': 'studio', '🎨': 'studio', '✏': 'studio', '🧠': 'studio',
    '🗂': 'archive', '🗃': 'archive', '📚': 'archive', '🧾': 'archive', '📎': 'archive',
    '🍽': 'dining', '✈': 'dining', '🌍': 'dining', '🍜': 'dining', '🧭': 'dining',
    '📌': 'newsroom', '📢': 'newsroom', '🚨': 'newsroom', '📰': 'newsroom', '🎬': 'newsroom'
  };

  /* 이름에 이 낱말이 있으면 아이콘보다 먼저 봅니다(💬 처럼 두루 쓰는 아이콘일 때). */
  var THEME_KEYWORDS = [
    ['newsroom', ['공지', '긴급', '알림', '뉴스', '브리핑', '속보', '안내']],
    ['studio', ['아이디어', '브레인', '발상', '창작', '스튜디오', '실험', '기획']],
    ['dining', ['맛집', '여행', '음식', '식당', '다이닝', '먹거리', '카페투어']],
    ['archive', ['자료', '링크', '문서', '파일', '서재', '아카이브', '노트', '정리']],
    ['boardroom', ['일정', '회의', '스케줄', '약속', '조율', '캘린더', '계획']],
    ['lounge', ['자유', '대화', '수다', '라운지', '카페', '잡담', '친목']]
  ];

  var GENERIC_THEMES = { lounge: true };

  function themeKeyFor(room) {
    var emoji = plainEmoji(room && (room.emoji || room.icon));
    var name = String((room && room.name) || '');
    var explicit = emoji ? EMOJI_THEME[emoji] : '';
    var i;
    var j;
    if (explicit && !GENERIC_THEMES[explicit]) return explicit;
    for (i = 0; i < THEME_KEYWORDS.length; i += 1) {
      for (j = 0; j < THEME_KEYWORDS[i][1].length; j += 1) {
        if (name.indexOf(THEME_KEYWORDS[i][1][j]) >= 0) return THEME_KEYWORDS[i][0];
      }
    }
    if (explicit) return explicit;
    return DEFAULT_THEME;
  }

  /* ------------------------------------------------------------- 그리기 도구 */

  function stGrad(id, colors) {
    return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + colors[0] + '"/><stop offset="1" stop-color="' + colors[1] + '"/></linearGradient>';
  }

  function stPlant(x, baseY, k, greens) {
    var g1 = greens ? greens[0] : '#7FB384';
    var g2 = greens ? greens[1] : '#8FC48F';
    var g3 = greens ? greens[2] : '#6FA772';
    var s = '<g transform="translate(' + x + ' ' + baseY + ') scale(' + k + ')">';
    s += '<ellipse cx="0" cy="2" rx="30" ry="8" fill="#3A2E22" opacity=".12"/>';
    s += '<path d="M-8 -44 q-30 -34 -6 -70 q28 26 14 70 Z" fill="' + g1 + '"/>';
    s += '<path d="M6 -44 q34 -30 10 -68 q-32 24 -18 68 Z" fill="' + g2 + '"/>';
    s += '<path d="M-1 -44 q-8 -46 4 -80 q18 32 8 80 Z" fill="' + g3 + '"/>';
    s += '<path d="M-20 -42 h40 l-6 42 h-28 Z" fill="#D79A6A"/>';
    s += '<rect x="-23" y="-48" width="46" height="10" rx="5" fill="#C98A5C"/>';
    s += '</g>';
    return s;
  }

  function stWindow(u, x, y, w, h, mode) {
    var ix = x + 12;
    var iy = y + 12;
    var iw = w - 24;
    var ih = h - 24;
    var frame = mode === 'blinds' ? '#D3DDE6' : '#DECFB8';
    var s = '';
    var i;
    s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="14" fill="#FBF6EC" stroke="' + frame + '" stroke-width="7"/>';
    s += '<rect x="' + ix + '" y="' + iy + '" width="' + iw + '" height="' + ih + '" rx="6" fill="url(#' + u + '-sky)"/>';
    if (mode === 'landscape') {
      s += '<circle cx="' + (ix + iw * 0.74) + '" cy="' + (iy + ih * 0.28) + '" r="19" fill="#FFE7A2"/>';
      s += '<path d="M' + ix + ' ' + (iy + ih * 0.72) + ' l' + (iw * 0.24) + ' -' + (ih * 0.34) + ' l' + (iw * 0.2) + ' ' + (ih * 0.26) + ' l' + (iw * 0.16) + ' -' + (ih * 0.18) + ' l' + (iw * 0.4) + ' ' + (ih * 0.26) + ' Z" fill="#9BB6A6"/>';
      s += '<rect x="' + ix + '" y="' + (iy + ih * 0.72) + '" width="' + iw + '" height="' + (ih * 0.28) + '" fill="#9CC7D8"/>';
      s += '<path d="M' + (ix + iw * 0.12) + ' ' + (iy + ih * 0.85) + ' h' + (iw * 0.16) + '" stroke="#FFFFFF" stroke-width="2" opacity=".55"/>';
      s += '<path d="M' + (ix + iw * 0.4) + ' ' + (iy + ih * 0.9) + ' h' + (iw * 0.12) + '" stroke="#FFFFFF" stroke-width="2" opacity=".45"/>';
    } else if (mode === 'blinds') {
      for (i = 0; i < 6; i += 1) {
        s += '<rect x="' + ix + '" y="' + (iy + 6 + i * ((ih - 8) / 6)) + '" width="' + iw + '" height="' + ((ih - 8) / 14) + '" fill="#FFFFFF" opacity=".5"/>';
      }
      s += '<circle cx="' + (ix + iw * 0.28) + '" cy="' + (iy + 22) + '" r="14" fill="#FFFFFF" opacity=".65"/>';
    } else {
      s += '<circle cx="' + (ix + iw * 0.8) + '" cy="' + (iy + 30) + '" r="17" fill="' + (mode === 'warm' ? '#FFD98A' : '#FFE9A8') + '"/>';
      s += '<ellipse cx="' + (ix + iw * 0.3) + '" cy="' + (iy + 34) + '" rx="30" ry="13" fill="#FFFFFF" opacity=".9"/>';
      s += '<ellipse cx="' + (ix + iw * 0.42) + '" cy="' + (iy + 27) + '" rx="21" ry="12" fill="#FFFFFF" opacity=".9"/>';
      s += '<ellipse cx="' + (ix + iw * 0.62) + '" cy="' + (iy + ih * 0.7) + '" rx="34" ry="11" fill="#FFFFFF" opacity=".5"/>';
      s += '<path d="M' + ix + ' ' + (iy + ih) + ' q' + (iw * 0.3) + ' -' + (ih * 0.24) + ' ' + (iw * 0.62) + ' 0 T' + (ix + iw) + ' ' + (iy + ih) + ' Z" fill="#BBDDB4" opacity=".5"/>';
    }
    s += '<rect x="' + (x + w / 2 - 3) + '" y="' + iy + '" width="6" height="' + ih + '" fill="#FBF6EC"/>';
    if (mode !== 'blinds') s += '<rect x="' + ix + '" y="' + (y + h * 0.54) + '" width="' + iw + '" height="6" fill="#FBF6EC"/>';
    s += '<rect x="' + (x - 14) + '" y="' + (y + h) + '" width="' + (w + 28) + '" height="12" rx="6" fill="' + (mode === 'blinds' ? '#D8DEE6' : '#EBDCC0') + '"/>';
    if (mode === 'warm') {
      s += '<rect x="' + (ix + iw * 0.34) + '" y="' + (y + h) + '" width="26" height="26" rx="4" fill="#C7A987"/>';
      s += '<ellipse cx="' + (ix + iw * 0.34 + 13) + '" cy="' + (y + h) + '" rx="14" ry="6" fill="#8FBF77"/>';
    }
    return s;
  }

  /* ------------------------------------------------------------- 방별 배경 */

  function drawLounge(u, t) {
    var s = '';
    var i;
    /* 러그 */
    s += '<ellipse cx="800" cy="488" rx="466" ry="72" fill="' + t.rug + '"/>';
    s += '<ellipse cx="800" cy="488" rx="424" ry="58" fill="none" stroke="#FFFFFF" stroke-width="3" opacity=".5"/>';
    s += '<ellipse cx="800" cy="488" rx="360" ry="44" fill="none" stroke="#FFFFFF" stroke-width="2" opacity=".35"/>';

    /* 벽 몰딩 */
    s += '<rect y="282" width="1600" height="7" fill="#EBD6B8" opacity=".9"/>';
    s += '<rect y="289" width="1600" height="3" fill="#DCC4A2" opacity=".7"/>';

    /* 창문 */
    s += stWindow(u, 1124, 150, 320, 160, 'warm');

    /* 메뉴판 */
    s += '<rect x="176" y="146" width="242" height="162" rx="12" fill="#463A31"/>';
    s += '<rect x="188" y="158" width="218" height="22" rx="6" fill="#F6E6C8"/>';
    s += '<rect x="198" y="164" width="104" height="10" rx="5" fill="#B98A5E"/>';
    s += '<rect x="188" y="194" width="150" height="7" rx="3" fill="#EBD8B8" opacity=".9"/>';
    s += '<rect x="188" y="212" width="176" height="7" rx="3" fill="#EBD8B8" opacity=".75"/>';
    s += '<rect x="188" y="230" width="132" height="7" rx="3" fill="#EBD8B8" opacity=".75"/>';
    s += '<rect x="188" y="248" width="160" height="7" rx="3" fill="#EBD8B8" opacity=".6"/>';
    s += '<rect x="188" y="272" width="90" height="6" rx="3" fill="#C9A276" opacity=".85"/>';
    s += '<path d="M356 268 q12 -18 24 -4" fill="none" stroke="#EBD8B8" stroke-width="3" stroke-linecap="round"/>';
    s += '<circle cx="392" cy="169" r="8" fill="#C98A5C"/>';
    s += '<path d="M388 166 q4 -10 10 -2" fill="none" stroke="#F6E6C8" stroke-width="2"/>';

    /* 펜던트 조명 */
    [524, 668, 812].forEach(function (x, k) {
      s += '<rect x="' + (x - 1.5) + '" y="126" width="3" height="' + (52 + k * 10) + '" fill="#B9A184"/>';
      s += '<path d="M' + (x - 27) + ' ' + (178 + k * 10) + ' h54 l-11 24 h-32 Z" fill="#F4DCB2" stroke="#D9BC8C" stroke-width="2"/>';
      s += '<ellipse cx="' + x + '" cy="' + (204 + k * 10) + '" rx="15" ry="5" fill="#FFE9AE"/>';
      s += '<circle cx="' + x + '" cy="' + (202 + k * 10) + '" r="60" fill="url(#' + u + '-glow)"/>';
    });

    /* 소파 */
    s += '<ellipse cx="298" cy="440" rx="192" ry="17" fill="#3A2E22" opacity=".1"/>';
    s += '<rect x="146" y="296" width="312" height="100" rx="26" fill="#C9A583"/>';
    s += '<rect x="160" y="310" width="284" height="70" rx="18" fill="#E0C5A2"/>';
    s += '<rect x="176" y="318" width="80" height="52" rx="14" fill="#EDD6B6"/>';
    s += '<rect x="264" y="318" width="80" height="52" rx="14" fill="#E5CAA6"/>';
    s += '<rect x="352" y="318" width="78" height="52" rx="14" fill="#EDD6B6"/>';
    s += '<rect x="132" y="330" width="36" height="98" rx="17" fill="#CBA885"/>';
    s += '<rect x="436" y="330" width="36" height="98" rx="17" fill="#CBA885"/>';
    s += '<rect x="154" y="386" width="300" height="36" rx="15" fill="#D9BC99"/>';
    s += '<rect x="152" y="418" width="304" height="12" rx="6" fill="#C7A582"/>';
    s += '<rect x="178" y="430" width="12" height="18" rx="4" fill="#8C6B4C"/>';
    s += '<rect x="410" y="430" width="12" height="18" rx="4" fill="#8C6B4C"/>';
    s += '<rect x="196" y="330" width="34" height="34" rx="10" fill="#E9A0B4" transform="rotate(-8 213 347)"/>';
    s += '<rect x="252" y="334" width="32" height="32" rx="10" fill="#8FC4A8" transform="rotate(6 268 350)"/>';

    /* 라운드 테이블 */
    s += '<ellipse cx="774" cy="500" rx="72" ry="13" fill="#3A2E22" opacity=".08"/>';
    s += '<ellipse cx="774" cy="496" rx="64" ry="12" fill="#C9A276"/>';
    s += '<rect x="762" y="450" width="24" height="46" rx="10" fill="#C9A276"/>';
    s += '<ellipse cx="774" cy="468" rx="176" ry="20" fill="#3A2E22" opacity=".08"/>';
    s += '<ellipse cx="774" cy="446" rx="172" ry="42" fill="#E2C7A4"/>';
    s += '<ellipse cx="774" cy="438" rx="172" ry="42" fill="#F2DFC0"/>';
    s += '<ellipse cx="774" cy="434" rx="146" ry="32" fill="#FAEED8"/>';
    /* 컵 · 접시 */
    s += '<ellipse cx="706" cy="424" rx="21" ry="9" fill="#FFFFFF"/>';
    s += '<ellipse cx="706" cy="422" rx="15" ry="6" fill="#8B5E3C"/>';
    s += '<rect x="686" y="424" width="40" height="12" rx="5" fill="#F8F2E7"/>';
    s += '<ellipse cx="838" cy="432" rx="19" ry="8" fill="#FFFFFF"/>';
    s += '<ellipse cx="838" cy="430" rx="12" ry="5" fill="#B98A5E"/>';
    s += '<ellipse cx="800" cy="450" rx="32" ry="11" fill="#FFFFFF"/>';
    s += '<ellipse cx="800" cy="447" rx="23" ry="7" fill="#EFD7A8"/>';
    s += '<path d="M792 442 q8 -10 16 0 q-8 6 -16 0 Z" fill="#C98A5C"/>';
    s += '<rect x="748" y="394" width="18" height="20" rx="5" fill="#9FBFD8"/>';
    s += '<path d="M757 394 q-12 -18 -2 -28 q14 12 8 28 Z" fill="#8FC48F"/>';
    s += '<circle cx="748" cy="382" r="6" fill="#F3A7BC"/>';

    /* 커피 카운터 */
    s += '<rect x="1122" y="396" width="308" height="18" rx="7" fill="#C89A6E"/>';
    s += '<rect x="1140" y="414" width="272" height="66" rx="8" fill="#B98A61"/>';
    s += '<rect x="1156" y="426" width="112" height="44" rx="6" fill="#A9774F"/>';
    s += '<rect x="1280" y="426" width="112" height="44" rx="6" fill="#A9774F"/>';
    s += '<circle cx="1212" cy="448" r="5" fill="#E7CFA8"/>';
    s += '<circle cx="1336" cy="448" r="5" fill="#E7CFA8"/>';
    s += '<rect x="1236" y="330" width="82" height="66" rx="10" fill="#4E4B47"/>';
    s += '<rect x="1248" y="342" width="58" height="24" rx="4" fill="#93A0AC"/>';
    s += '<rect x="1256" y="348" width="30" height="6" rx="3" fill="#D8E5EC"/>';
    s += '<circle cx="1264" cy="382" r="7" fill="#E8C27A"/>';
    s += '<rect x="1286" y="378" width="22" height="9" rx="3" fill="#B9B3AA"/>';
    s += '<ellipse cx="1264" cy="394" rx="7" ry="4" fill="#FFFFFF"/>';
    s += '<rect x="1344" y="378" width="26" height="18" rx="3" fill="#FFFFFF" opacity=".9"/>';
    s += '<rect x="1348" y="374" width="18" height="4" rx="2" fill="#E4D3B6"/>';

    /* 화분 */
    s += stPlant(64, 516, 1.2);
    s += stPlant(1518, 500, 0.9);
    return s;
  }

  function drawBoardroom(u, t) {
    var s = '';
    var r;
    var c;
    /* 카펫 러그 */
    s += '<rect x="220" y="330" width="1160" height="200" rx="18" fill="' + t.rug + '" opacity=".5"/>';
    /* 벽 패널 */
    for (var p = 0; p < 8; p += 1) s += '<rect x="' + (p * 200) + '" y="0" width="2" height="306" fill="#FFFFFF" opacity=".4"/>';
    s += '<rect y="296" width="1600" height="6" fill="#C9D8E3" opacity=".9"/>';

    /* 일정 보드 */
    s += '<rect x="204" y="146" width="566" height="176" rx="12" fill="#FFFFFF" stroke="#C6D4E0" stroke-width="6"/>';
    s += '<rect x="204" y="146" width="566" height="34" rx="12" fill="#5D7E9C"/>';
    s += '<rect x="204" y="168" width="566" height="12" fill="#5D7E9C"/>';
    s += '<rect x="222" y="158" width="138" height="10" rx="5" fill="#E6F0F7"/>';
    s += '<rect x="380" y="158" width="42" height="10" rx="5" fill="#B9D1E3"/>';
    s += '<rect x="704" y="158" width="46" height="10" rx="5" fill="#B9D1E3"/>';
    var cw = (566 - 44) / 7;
    var chips = ['#8FC4A8', '#F0C97A', '#E8A0B4', '#A9C7E8'];
    for (r = 0; r < 4; r += 1) {
      for (c = 0; c < 7; c += 1) {
        var cx = (226 + c * cw).toFixed(1);
        var cy = 192 + r * 30;
        s += '<rect x="' + cx + '" y="' + cy + '" width="' + (cw - 6).toFixed(1) + '" height="24" rx="5" fill="#EDF4F9"/>';
        s += '<rect x="' + (226 + c * cw + 5).toFixed(1) + '" y="' + (cy + 5) + '" width="' + (cw * 0.46).toFixed(1) + '" height="4" rx="2" fill="#C7D8E5"/>';
        if ((r * 3 + c) % 4 === 1) {
          s += '<rect x="' + (226 + c * cw + 4).toFixed(1) + '" y="' + (cy + 12) + '" width="' + (cw * 0.6).toFixed(1) + '" height="8" rx="4" fill="' + chips[(r + c) % 4] + '"/>';
        }
      }
    }
    s += '<rect x="' + (226 + cw * 2).toFixed(1) + '" y="192" width="' + (cw - 6).toFixed(1) + '" height="24" rx="5" fill="none" stroke="#E2735F" stroke-width="3"/>';

    /* 시계 */
    s += '<circle cx="858" cy="196" r="40" fill="#FCFDFE" stroke="#C6D4E0" stroke-width="6"/>';
    s += '<rect x="856" y="174" width="4" height="24" rx="2" fill="#5D7E9C"/>';
    s += '<rect x="856" y="192" width="18" height="4" rx="2" fill="#8FA9BC"/>';
    s += '<circle cx="858" cy="196" r="4" fill="#5D7E9C"/>';

    /* 창문 */
    s += stWindow(u, 1070, 146, 348, 168, 'blinds');

    /* 천장 조명 */
    [420, 800, 1180].forEach(function (x) {
      s += '<path d="M' + (x - 14) + ' 118 l28 0 l58 118 l-144 0 Z" fill="#FFFFFF" opacity=".1"/>';
      s += '<rect x="' + (x - 22) + '" y="112" width="44" height="10" rx="5" fill="#DEE8F0"/>';
    });

    /* 뒤 의자 */
    [[556, 296], [700, 286], [940, 286], [1084, 296]].forEach(function (pos) {
      s += '<rect x="' + pos[0] + '" y="' + pos[1] + '" width="88" height="58" rx="18" fill="#A9BECD"/>';
      s += '<rect x="' + (pos[0] + 10) + '" y="' + (pos[1] + 34) + '" width="68" height="24" rx="10" fill="#8FA7B8"/>';
    });

    /* 회의 테이블 */
    s += '<ellipse cx="800" cy="452" rx="342" ry="24" fill="#22303C" opacity=".1"/>';
    s += '<ellipse cx="800" cy="420" rx="342" ry="64" fill="#AF8C64"/>';
    s += '<ellipse cx="800" cy="412" rx="342" ry="64" fill="#D7B991"/>';
    s += '<ellipse cx="800" cy="408" rx="312" ry="52" fill="#E4C9A3"/>';

    /* 테이블 위 */
    s += '<rect x="690" y="360" width="96" height="50" rx="6" fill="#5C6B79"/>';
    s += '<rect x="698" y="366" width="80" height="38" rx="3" fill="#D2E4EE"/>';
    s += '<rect x="706" y="372" width="46" height="4" fill="#FFFFFF" opacity=".8"/>';
    s += '<rect x="706" y="382" width="60" height="4" fill="#B9CDD9"/>';
    s += '<rect x="702" y="404" width="72" height="6" rx="3" fill="#4A5866"/>';
    s += '<rect x="880" y="386" width="72" height="38" rx="4" fill="#FFFFFF" transform="rotate(-7 916 405)"/>';
    s += '<rect x="890" y="394" width="46" height="3" fill="#DCD5C9" transform="rotate(-7 916 405)"/>';
    s += '<rect x="890" y="402" width="34" height="3" fill="#DCD5C9" transform="rotate(-7 916 405)"/>';
    s += '<ellipse cx="614" cy="398" rx="17" ry="8" fill="#FFFFFF"/>';
    s += '<ellipse cx="614" cy="396" rx="12" ry="5" fill="#BFD8E4"/>';
    s += '<ellipse cx="1000" cy="392" rx="16" ry="7" fill="#FFFFFF"/>';
    s += '<ellipse cx="1000" cy="390" rx="10" ry="4" fill="#E8D6BF"/>';
    s += '<rect x="790" y="352" width="30" height="48" rx="9" fill="#8A96A4"/>';
    s += '<rect x="798" y="344" width="14" height="10" rx="3" fill="#6C7A88"/>';
    s += '<ellipse cx="806" cy="400" rx="30" ry="8" fill="#7FA663" opacity=".25"/>';

    /* 플립차트 (안건 보드) */
    s += '<path d="M1218 548 L1246 372 M1326 548 L1300 372" stroke="#B08A5E" stroke-width="7" stroke-linecap="round" fill="none"/>';
    s += '<rect x="1210" y="360" width="118" height="152" rx="5" fill="#FFFFFF" stroke="#E4D7C2" stroke-width="3"/>';
    s += '<rect x="1222" y="372" width="66" height="6" rx="3" fill="#5D7E9C"/>';
    s += '<rect x="1222" y="388" width="92" height="5" rx="2" fill="#D6E0E8"/>';
    s += '<rect x="1222" y="400" width="78" height="5" rx="2" fill="#D6E0E8"/>';
    s += '<rect x="1222" y="420" width="92" height="8" rx="4" fill="#8FC4A8"/>';
    s += '<rect x="1222" y="436" width="62" height="8" rx="4" fill="#F0C97A"/>';
    s += '<rect x="1222" y="452" width="80" height="8" rx="4" fill="#E8A0B4"/>';
    s += '<rect x="1222" y="474" width="52" height="5" rx="2" fill="#D6E0E8"/>';
    s += '<rect x="1210" y="472" width="118" height="7" rx="3" fill="#D8C7A6"/>';
    s += '<rect x="1240" y="464" width="10" height="8" rx="2" fill="#5C6B79"/>';

    /* 화분 */
    s += stPlant(1508, 512, 0.95);
    return s;
  }

  function drawStudio(u, t) {
    var s = '';
    var r;
    var c;
    /* 러그 */
    s += '<ellipse cx="830" cy="492" rx="440" ry="66" fill="' + t.rug + '"/>';
    s += '<ellipse cx="830" cy="492" rx="396" ry="52" fill="none" stroke="#FFFFFF" stroke-width="3" opacity=".5"/>';

    /* 코르크 보드 */
    s += '<rect x="184" y="144" width="618" height="180" rx="10" fill="#C79E6C"/>';
    s += '<rect x="196" y="156" width="594" height="156" rx="6" fill="#DBBE92"/>';
    var notes = ['#F7D96B', '#F3A7BC', '#9BD3B4', '#F2B47A', '#A9C7E8', '#E8A0B4'];
    for (r = 0; r < 4; r += 1) {
      for (c = 0; c < 8; c += 1) {
        if (r === 3 && c > 5) continue;
        var nx = 210 + c * 72 + (r % 2 ? 5 : 0);
        var ny = 168 + r * 34;
        var rot = ((r * 7 + c * 3) % 9) - 4;
        s += '<rect x="' + nx + '" y="' + ny + '" width="54" height="26" rx="2" fill="' + notes[(r + c) % 6] + '" transform="rotate(' + rot + ' ' + (nx + 27) + ' ' + (ny + 13) + ')"/>';
        s += '<rect x="' + (nx + 8) + '" y="' + (ny + 7) + '" width="34" height="2.6" fill="#FFFFFF" opacity=".85"/>';
        s += '<rect x="' + (nx + 8) + '" y="' + (ny + 14) + '" width="22" height="2.6" fill="#FFFFFF" opacity=".7"/>';
      }
    }
    s += '<path d="M300 200 q120 40 210 -10 q80 -40 150 20" fill="none" stroke="#D9584A" stroke-width="2" opacity=".7"/>';
    s += '<circle cx="300" cy="200" r="4" fill="#D9584A"/>';
    s += '<circle cx="660" cy="210" r="4" fill="#D9584A"/>';

    /* 전구 */
    s += '<rect x="910" y="126" width="4" height="66" fill="#C9B79A"/>';
    s += '<circle cx="912" cy="232" r="52" fill="url(#' + u + '-glow)"/>';
    s += '<path d="M912 190 a28 28 0 0 1 13 51 q-6 6 -6 13 h-15 q0 -7 -5 -13 a28 28 0 0 1 13 -51 Z" fill="#F7D96B" stroke="#DDBE4E" stroke-width="2.5"/>';
    s += '<rect x="904" y="252" width="16" height="10" rx="4" fill="#B9A16A"/>';
    s += '<path d="M906 202 q-6 12 -2 22" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity=".7"/>';

    /* 스트링 조명 (오른쪽) */
    s += '<path d="M840 150 q210 62 380 18 q180 -46 340 24" fill="none" stroke="#CBB99B" stroke-width="2.5"/>';
    [[900, 184], [1040, 196], [1190, 190], [1340, 178], [1480, 192]].forEach(function (b) {
      s += '<circle cx="' + b[0] + '" cy="' + b[1] + '" r="18" fill="#FFE9A8" opacity=".2"/>';
      s += '<circle cx="' + b[0] + '" cy="' + b[1] + '" r="5" fill="#FFE08A"/>';
    });

    /* 스탠딩 데스크 */
    s += '<ellipse cx="1272" cy="486" rx="176" ry="16" fill="#3A2E22" opacity=".08"/>';
    s += '<rect x="1104" y="374" width="308" height="14" rx="5" fill="#DBBE92"/>';
    s += '<rect x="1118" y="388" width="10" height="84" fill="#B99B72"/>';
    s += '<rect x="1388" y="388" width="10" height="84" fill="#B99B72"/>';
    s += '<rect x="1126" y="430" width="266" height="6" fill="#C9AB80"/>';
    s += '<rect x="1150" y="338" width="98" height="38" rx="5" fill="#5C6672"/>';
    s += '<rect x="1157" y="344" width="84" height="26" rx="3" fill="#D8E7EF"/>';
    s += '<rect x="1184" y="374" width="30" height="5" rx="2" fill="#4A5460"/>';
    s += '<rect x="1288" y="352" width="86" height="22" rx="3" fill="#FFFFFF" transform="rotate(-4 1331 363)"/>';
    s += '<rect x="1296" y="358" width="60" height="2.5" fill="#DCD5C9" transform="rotate(-4 1331 363)"/>';
    s += '<rect x="1296" y="364" width="44" height="2.5" fill="#DCD5C9" transform="rotate(-4 1331 363)"/>';
    s += '<ellipse cx="1290" cy="470" rx="44" ry="13" fill="#E9B85C"/>';
    s += '<rect x="1284" y="470" width="12" height="38" fill="#B99B72"/>';

    /* 이젤 */
    s += '<path d="M238 486 L288 356 M344 486 L298 356" stroke="#B08A5E" stroke-width="8" stroke-linecap="round" fill="none"/>';
    s += '<rect x="244" y="330" width="96" height="122" rx="4" fill="#FFFFFF" stroke="#E7DAC5" stroke-width="3" transform="rotate(-3 292 391)"/>';
    s += '<rect x="256" y="346" width="30" height="26" rx="2" fill="#F7D96B" transform="rotate(-4 271 359)"/>';
    s += '<rect x="292" y="352" width="30" height="24" rx="2" fill="#F3A7BC" transform="rotate(3 307 364)"/>';
    s += '<rect x="260" y="380" width="28" height="24" rx="2" fill="#9BD3B4" transform="rotate(-2 274 392)"/>';
    s += '<rect x="296" y="384" width="28" height="22" rx="2" fill="#A9C7E8" transform="rotate(4 310 395)"/>';
    s += '<rect x="262" y="416" width="52" height="4" rx="2" fill="#DCD5C9"/>';
    s += '<path d="M266 428 q18 -8 34 2" fill="none" stroke="#DCD5C9" stroke-width="3" stroke-linecap="round"/>';

    /* 바닥에 흩어진 스케치 */
    s += '<rect x="470" y="486" width="52" height="34" rx="3" fill="#FFFFFF" transform="rotate(9 496 503)" opacity=".95"/>';
    s += '<rect x="522" y="510" width="44" height="28" rx="3" fill="#FFFDF5" transform="rotate(-6 544 524)"/>';
    s += '<rect x="980" y="500" width="48" height="30" rx="3" fill="#FFFFFF" transform="rotate(12 1004 515)"/>';
    s += '<rect x="474" y="492" width="34" height="2.5" fill="#DCD5C9" transform="rotate(9 496 503)"/>';

    /* 화분 */
    s += stPlant(1512, 462, 0.75);
    return s;
  }

  function drawArchive(u, t) {
    var s = '';
    var row;
    /* 러그 */
    s += '<ellipse cx="800" cy="494" rx="450" ry="64" fill="' + t.rug + '"/>';
    s += '<ellipse cx="800" cy="494" rx="400" ry="50" fill="none" stroke="#FFFFFF" stroke-width="3" opacity=".22"/>';
    /* 벽 패널 */
    for (var p = 0; p < 7; p += 1) s += '<rect x="' + (p * 240 + 90) + '" y="0" width="3" height="306" fill="#FFFFFF" opacity=".18"/>';
    s += '<rect y="292" width="1600" height="8" fill="#CDB99A" opacity=".55"/>';

    /* 책장 */
    s += '<rect x="108" y="144" width="528" height="342" rx="8" fill="#8B6B4A"/>';
    s += '<rect x="120" y="156" width="504" height="318" fill="#6B5036"/>';
    var palette = ['#C97B5A', '#7E9C88', '#D8B45E', '#8FA7C4', '#B07C8E', '#E0CBA8', '#6E8FA6', '#A88B5E'];
    for (row = 0; row < 5; row += 1) {
      var baseY = 216 + row * 60;
      s += '<rect x="120" y="' + baseY + '" width="504" height="7" fill="#8B6B4A"/>';
      var bx = 128;
      var idx = 0;
      while (bx < 606) {
        var bw = 7 + ((bx + row * 29) % 11);
        var bh = 30 + ((bx * 3 + row * 17) % 16);
        if ((idx + row) % 11 === 3) {
          bx += 14;
          idx += 1;
          continue;
        }
        s += '<rect x="' + bx + '" y="' + (baseY - bh) + '" width="' + bw + '" height="' + bh + '" fill="' + palette[(idx + row * 3) % 8] + '"/>';
        s += '<rect x="' + (bx + 2) + '" y="' + (baseY - bh + 6) + '" width="' + Math.max(2, bw - 4) + '" height="2" fill="#FFFFFF" opacity=".35"/>';
        bx += bw + 3;
        idx += 1;
      }
    }

    /* 사다리 */
    s += '<g stroke="#A9834F" stroke-width="7" stroke-linecap="round" fill="none">';
    s += '<path d="M652 496 L628 190"/>';
    s += '<path d="M690 496 L666 190"/>';
    s += '</g>';
    for (var i = 0; i < 8; i += 1) {
      var ry = 210 + i * 36;
      var off = (ry - 190) * (24 / 306);
      s += '<path d="M' + (628 + off).toFixed(1) + ' ' + ry + ' h38" stroke="#A9834F" stroke-width="5" stroke-linecap="round"/>';
    }

    /* 책상 */
    s += '<rect x="790" y="382" width="368" height="14" rx="5" fill="#CBAA80"/>';
    s += '<rect x="806" y="396" width="10" height="82" fill="#A98B67"/>';
    s += '<rect x="1132" y="396" width="10" height="82" fill="#A98B67"/>';
    s += '<rect x="880" y="326" width="124" height="64" rx="6" fill="#4C4A46"/>';
    s += '<rect x="888" y="334" width="108" height="46" rx="3" fill="#DCE9F1"/>';
    s += '<rect x="896" y="342" width="56" height="4" fill="#FFFFFF" opacity=".8"/>';
    s += '<rect x="896" y="352" width="80" height="4" fill="#B9CDD9"/>';
    s += '<rect x="896" y="362" width="64" height="4" fill="#B9CDD9"/>';
    s += '<rect x="932" y="390" width="20" height="16" fill="#3E3C39"/>';
    s += '<rect x="904" y="404" width="76" height="7" rx="3" fill="#3E3C39"/>';
    s += '<rect x="1062" y="344" width="6" height="38" rx="2" fill="#8C6B4C"/>';
    s += '<path d="M1040 346 h50 l-12 -28 h-26 Z" fill="#E9C86B"/>';
    s += '<ellipse cx="1065" cy="346" rx="20" ry="5" fill="#FFE9A8"/>';
    s += '<circle cx="1065" cy="352" r="40" fill="url(#' + u + '-glow)"/>';
    s += '<rect x="820" y="352" width="56" height="30" rx="3" fill="#D9A46B"/>';
    s += '<rect x="826" y="344" width="56" height="30" rx="3" fill="#E8C9A2"/>';
    s += '<rect x="1060" y="362" width="60" height="20" rx="3" fill="#FFFFFF"/>';
    s += '<rect x="1064" y="366" width="40" height="3" fill="#DCD5C9"/>';
    s += '<rect x="1064" y="372" width="28" height="3" fill="#DCD5C9"/>';
    s += '<rect x="1096" y="430" width="78" height="18" rx="8" fill="#7C8A83"/>';
    s += '<rect x="1150" y="392" width="12" height="40" rx="5" fill="#7C8A83"/>';

    /* 서류 캐비닛 */
    s += '<rect x="1244" y="312" width="204" height="176" rx="8" fill="#9AA7B0"/>';
    s += '<rect x="1244" y="312" width="204" height="10" rx="5" fill="#B4BFC7"/>';
    for (var d = 0; d < 3; d += 1) {
      var dy = 324 + d * 54;
      s += '<rect x="1254" y="' + dy + '" width="184" height="48" rx="5" fill="#ADB8C0"/>';
      s += '<rect x="1300" y="' + (dy + 8) + '" width="92" height="14" rx="3" fill="#F4F1E9"/>';
      s += '<rect x="1320" y="' + (dy + 32) + '" width="52" height="6" rx="3" fill="#7E8A93"/>';
    }
    s += '<rect x="1258" y="288" width="74" height="24" rx="3" fill="#D9A46B"/>';
    s += '<rect x="1266" y="278" width="64" height="22" rx="3" fill="#E8C9A2"/>';

    /* 벽 액자 */
    s += '<rect x="836" y="176" width="150" height="104" rx="6" fill="#FBF6EA" stroke="#C6B294" stroke-width="5"/>';
    s += '<rect x="852" y="192" width="60" height="5" fill="#B9C7CF"/>';
    s += '<rect x="852" y="206" width="118" height="4" fill="#D8D2C6"/>';
    s += '<rect x="852" y="220" width="98" height="4" fill="#D8D2C6"/>';
    s += '<circle cx="954" cy="242" r="14" fill="#A8C4A0"/>';

    /* 화분 */
    s += stPlant(1480, 470, 0.7);
    return s;
  }

  function drawDining(u, t) {
    var s = '';
    /* 러그 */
    s += '<ellipse cx="800" cy="494" rx="452" ry="62" fill="' + t.rug + '"/>';
    s += '<ellipse cx="800" cy="494" rx="404" ry="48" fill="none" stroke="#FFFFFF" stroke-width="3" opacity=".55"/>';

    /* 세계지도 */
    s += '<rect x="176" y="144" width="540" height="176" rx="10" fill="#F4EBD6" stroke="#C9B99A" stroke-width="6"/>';
    s += '<rect x="188" y="156" width="516" height="152" rx="4" fill="#CFE6EA"/>';
    s += '<path d="M232 186 q40 -22 78 -6 q20 12 4 26 q-26 20 -60 12 q-30 -8 -22 -32 Z" fill="#A8C9A0"/>';
    s += '<path d="M330 232 q44 -18 74 4 q16 20 -12 30 q-40 14 -62 -8 q-14 -12 0 -26 Z" fill="#B7D2A6"/>';
    s += '<path d="M212 218 q26 -14 44 4 q8 18 -14 26 q-30 10 -34 -10 q-2 -14 4 -20 Z" fill="#C8D9A8"/>';
    s += '<path d="M464 172 q54 -20 96 4 q18 16 -8 26 q-46 16 -84 -2 q-24 -10 -4 -28 Z" fill="#A8C9A0"/>';
    s += '<path d="M520 238 q34 -10 58 6 q10 14 -12 18 q-34 6 -48 -8 q-8 -8 2 -16 Z" fill="#B7D2A6"/>';
    s += '<path d="M628 200 q28 -12 46 6 q6 12 -12 16 q-28 4 -38 -8 q-6 -8 4 -14 Z" fill="#C8D9A8"/>';
    s += '<path d="M262 212 q148 -42 276 8" fill="none" stroke="#E2735F" stroke-width="2.5" stroke-dasharray="7 7" opacity=".85"/>';
    s += '<circle cx="262" cy="212" r="5" fill="#E2735F"/>';
    s += '<circle cx="538" cy="220" r="5" fill="#E2735F"/>';
    s += '<circle cx="646" cy="196" r="4" fill="#4C7FA8"/>';
    s += '<rect x="188" y="196" width="516" height="1.5" fill="#FFFFFF" opacity=".4"/>';
    s += '<rect x="188" y="252" width="516" height="1.5" fill="#FFFFFF" opacity=".4"/>';

    /* 여행 포스터 */
    s += '<rect x="760" y="160" width="112" height="150" rx="6" fill="#FBF4E4" stroke="#D8C7A6" stroke-width="5"/>';
    s += '<rect x="770" y="170" width="92" height="104" rx="3" fill="#F6C98C"/>';
    s += '<circle cx="816" cy="206" r="17" fill="#FFF0C0"/>';
    s += '<rect x="770" y="250" width="92" height="24" fill="#9CC7D8"/>';
    s += '<path d="M806 274 q6 -20 18 -26 q4 16 -4 26 Z" fill="#5C7C58"/>';
    s += '<rect x="774" y="286" width="58" height="4" fill="#B9A98C"/>';
    s += '<rect x="896" y="160" width="112" height="150" rx="6" fill="#FBF4E4" stroke="#D8C7A6" stroke-width="5"/>';
    s += '<rect x="906" y="170" width="92" height="104" rx="3" fill="#BFD8E8"/>';
    s += '<path d="M906 250 l26 -36 l18 22 l14 -16 l30 30 Z" fill="#7C9C8A"/>';
    s += '<circle cx="976" cy="196" r="12" fill="#FFE7A2"/>';
    s += '<rect x="906" y="250" width="92" height="24" fill="#9CC7B4"/>';
    s += '<rect x="910" y="286" width="50" height="4" fill="#B9A98C"/>';

    /* 창문 */
    s += stWindow(u, 1100, 148, 336, 166, 'landscape');

    /* 천장 조명 */
    s += '<circle cx="800" cy="196" r="92" fill="url(#' + u + '-glow)"/>';

    /* 테이블 */
    s += '<ellipse cx="800" cy="470" rx="250" ry="22" fill="#3A2E22" opacity=".1"/>';
    s += '<rect x="604" y="392" width="392" height="58" rx="14" fill="#FBF7EF"/>';
    s += '<rect x="604" y="392" width="392" height="10" rx="5" fill="#FFFFFF"/>';
    s += '<ellipse cx="800" cy="392" rx="196" ry="30" fill="#FFFFFF"/>';
    s += '<ellipse cx="800" cy="388" rx="176" ry="24" fill="#FAF3E6"/>';
    [[696, 388], [904, 388]].forEach(function (p) {
      s += '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="34" ry="13" fill="#FFFFFF" stroke="#E7DCC8" stroke-width="2"/>';
      s += '<ellipse cx="' + p[0] + '" cy="' + (p[1] - 2) + '" rx="22" ry="7" fill="#F2E6D2"/>';
      s += '<ellipse cx="' + p[0] + '" cy="' + (p[1] - 2) + '" rx="12" ry="4" fill="#D9A46B"/>';
    });
    s += '<path d="M760 372 l6 -22 h10 l6 22 Z" fill="#DCECF4" stroke="#BFD6E2" stroke-width="2"/>';
    s += '<path d="M824 372 l6 -22 h10 l6 22 Z" fill="#DCECF4" stroke="#BFD6E2" stroke-width="2"/>';
    s += '<rect x="790" y="348" width="18" height="28" rx="5" fill="#9FBFD8"/>';
    s += '<path d="M799 348 q-10 -18 0 -28 q12 12 6 28 Z" fill="#8FC48F"/>';
    s += '<circle cx="791" cy="326" r="6" fill="#F3A7BC"/>';
    s += '<circle cx="809" cy="332" r="5" fill="#F7D96B"/>';

    /* 의자 */
    s += '<rect x="520" y="344" width="72" height="56" rx="18" fill="#BCA47A"/>';
    s += '<rect x="530" y="354" width="52" height="7" rx="3" fill="#D6BD93"/>';
    s += '<rect x="530" y="370" width="52" height="4" rx="2" fill="#A98F65" opacity=".6"/>';
    s += '<ellipse cx="556" cy="402" rx="46" ry="13" fill="#CBAF84"/>';
    s += '<rect x="534" y="410" width="8" height="16" rx="3" fill="#9C8760"/>';
    s += '<rect x="570" y="410" width="8" height="16" rx="3" fill="#9C8760"/>';
    s += '<rect x="996" y="344" width="72" height="56" rx="18" fill="#BCA47A"/>';
    s += '<rect x="1006" y="354" width="52" height="7" rx="3" fill="#D6BD93"/>';
    s += '<rect x="1006" y="370" width="52" height="4" rx="2" fill="#A98F65" opacity=".6"/>';
    s += '<ellipse cx="1032" cy="402" rx="46" ry="13" fill="#CBAF84"/>';
    s += '<rect x="1010" y="410" width="8" height="16" rx="3" fill="#9C8760"/>';
    s += '<rect x="1046" y="410" width="8" height="16" rx="3" fill="#9C8760"/>';

    /* 여행 가방 */
    s += '<rect x="238" y="452" width="130" height="76" rx="10" fill="#C97B5A"/>';
    s += '<rect x="252" y="464" width="102" height="52" rx="6" fill="#D69A79"/>';
    s += '<rect x="274" y="440" width="58" height="14" rx="7" fill="none" stroke="#8E5A40" stroke-width="5"/>';
    s += '<rect x="286" y="452" width="10" height="76" fill="#A9614A"/>';
    s += '<rect x="310" y="452" width="10" height="76" fill="#A9614A"/>';
    s += '<rect x="316" y="476" width="18" height="12" rx="3" fill="#F0D9B6"/>';

    /* 지구본 */
    s += '<ellipse cx="1396" cy="500" rx="34" ry="8" fill="#3A2E22" opacity=".08"/>';
    s += '<rect x="1392" y="458" width="8" height="38" fill="#A9834F"/>';
    s += '<ellipse cx="1396" cy="496" rx="28" ry="7" fill="#A9834F"/>';
    s += '<circle cx="1396" cy="424" r="34" fill="#9CC7D8"/>';
    s += '<path d="M1374 408 q18 -12 32 2 q10 12 -4 16 q-20 6 -28 -6 Z" fill="#A8C9A0"/>';
    s += '<path d="M1404 436 q16 -6 18 6 q0 12 -14 10 q-10 -6 -4 -16 Z" fill="#A8C9A0"/>';
    s += '<path d="M1364 436 a34 34 0 0 0 64 0" fill="none" stroke="#7FA5C0" stroke-width="2" opacity=".55"/>';
    s += '<ellipse cx="1396" cy="424" rx="34" ry="34" fill="none" stroke="#7FA5C0" stroke-width="2" opacity=".35"/>';

    /* 화분 */
    s += stPlant(1512, 486, 0.9);
    return s;
  }

  function drawNewsroom(u, t) {
    var s = '';
    var i;
    /* 바닥 반사 */
    s += '<ellipse cx="800" cy="472" rx="520" ry="60" fill="' + t.rug + '" opacity=".45"/>';
    s += '<ellipse cx="800" cy="472" rx="440" ry="42" fill="#FFFFFF" opacity=".12"/>';
    /* 벽 패널 */
    for (var p = 0; p < 8; p += 1) s += '<rect x="' + (p * 200 + 60) + '" y="0" width="3" height="306" fill="#FFFFFF" opacity=".5"/>';
    s += '<rect y="290" width="1600" height="8" fill="#CBD3DB" opacity=".8"/>';

    /* 전광판 */
    s += '<rect x="242" y="140" width="672" height="184" rx="14" fill="#263444"/>';
    s += '<rect x="250" y="148" width="656" height="168" rx="9" fill="#16212D"/>';
    s += '<rect x="250" y="148" width="656" height="34" rx="9" fill="#C24B43"/>';
    s += '<rect x="250" y="170" width="656" height="12" fill="#C24B43"/>';
    s += '<rect x="268" y="158" width="96" height="12" rx="4" fill="#FFE8E4"/>';
    s += '<rect x="376" y="158" width="52" height="12" rx="4" fill="#F2B4AC"/>';
    s += '<rect x="760" y="158" width="120" height="12" rx="4" fill="#E89A92"/>';
    var widths = [132, 176, 154, 116, 88, 126];
    for (i = 0; i < 6; i += 1) {
      s += '<circle cx="272" cy="' + (206 + i * 18) + '" r="4" fill="#F0C97A"/>';
      s += '<rect x="288" y="' + (201 + i * 18) + '" width="' + widths[i] + '" height="7" rx="3" fill="#E7EEF6" opacity="' + (0.92 - i * 0.08).toFixed(2) + '"/>';
      s += '<rect x="' + (288 + widths[i] + 16) + '" y="' + (201 + i * 18) + '" width="' + (40 + (i % 3) * 30) + '" height="7" rx="3" fill="#7FA5C0" opacity=".5"/>';
    }
    s += '<rect x="250" y="298" width="656" height="18" fill="#0D151E"/>';
    s += '<rect x="268" y="303" width="520" height="8" rx="4" fill="#E2735F" opacity=".8"/>';
    s += '<rect x="800" y="303" width="86" height="8" rx="4" fill="#7FA5C0" opacity=".7"/>';

    /* 시계 */
    s += '<circle cx="982" cy="188" r="42" fill="#FCFDFE" stroke="#CDD6DE" stroke-width="6"/>';
    s += '<rect x="980" y="166" width="4" height="24" rx="2" fill="#5A6774"/>';
    s += '<rect x="980" y="184" width="18" height="4" rx="2" fill="#8E9AA6"/>';
    s += '<circle cx="982" cy="188" r="4" fill="#5A6774"/>';

    /* 스포트라이트 */
    s += '<path d="M238 112 l64 0 l120 156 l-248 0 Z" fill="#FFFFFF" opacity=".08"/>';
    s += '<path d="M1076 112 l64 0 l120 156 l-248 0 Z" fill="#FFFFFF" opacity=".08"/>';


    /* 연단 */
    s += '<rect x="292" y="470" width="156" height="16" rx="6" fill="#6E5138"/>';
    s += '<path d="M318 330 h132 l-12 142 h-108 Z" fill="#8E6A4C"/>';
    s += '<path d="M282 306 l172 -18 l10 34 l-172 18 Z" fill="#A67C56"/>';
    s += '<rect x="330" y="348" width="108" height="104" rx="6" fill="#7E5C41" opacity=".35"/>';
    s += '<circle cx="384" cy="404" r="19" fill="none" stroke="#F0D9B6" stroke-width="3" opacity=".5"/>';
    s += '<rect x="336" y="308" width="58" height="7" rx="3" fill="#F8F2E4" transform="rotate(-6 365 311)"/>';
    s += '<rect x="346" y="320" width="70" height="5" rx="2" fill="#FFFFFF" opacity=".85" transform="rotate(-6 381 322)"/>';
    s += '<rect x="436" y="258" width="7" height="66" rx="3" fill="#59606A"/>';
    s += '<circle cx="440" cy="252" r="10" fill="#3E454E"/>';
    s += '<circle cx="440" cy="252" r="4" fill="#7B848E"/>';

    /* 뉴스 데스크 */
    s += '<rect x="1040" y="398" width="330" height="18" rx="6" fill="#DDE4EA"/>';
    s += '<rect x="1054" y="416" width="302" height="72" rx="8" fill="#C7D2DC"/>';
    s += '<rect x="1054" y="416" width="302" height="8" fill="#DCE5EC"/>';
    s += '<circle cx="1204" cy="454" r="16" fill="#E6ECF1"/>';
    s += '<rect x="1078" y="372" width="86" height="24" rx="4" fill="#EEF2F5"/>';
    s += '<rect x="1084" y="378" width="56" height="3" fill="#C4CDD5"/>';
    s += '<rect x="1084" y="385" width="40" height="3" fill="#C4CDD5"/>';
    s += '<rect x="1180" y="356" width="8" height="42" rx="3" fill="#59606A"/>';
    s += '<circle cx="1184" cy="352" r="11" fill="#3E454E"/>';
    s += '<path d="M1178 348 h12" stroke="#7B848E" stroke-width="2"/>';
    s += '<rect x="1246" y="352" width="8" height="46" rx="3" fill="#59606A"/>';
    s += '<circle cx="1250" cy="348" r="11" fill="#3E454E"/>';
    s += '<rect x="1290" y="378" width="58" height="20" rx="4" fill="#C24B43"/>';
    s += '<rect x="1298" y="384" width="42" height="8" rx="4" fill="#FFD9D4"/>';

    /* 화분 */
    s += stPlant(1508, 508, 0.9);
    return s;
  }

  var THEME_SCENES = {
    lounge: {
      wall: ['#FDF4E5', '#F1DFC6'], floor: ['#D8B98F', '#ECD3AE'], trim: '#E7D1B2',
      style: 'wood', rug: '#E9D2AF', sky: ['#FFE6B4', '#FFF7E6'], draw: drawLounge
    },
    boardroom: {
      wall: ['#EDF3F9', '#DBE6F0'], floor: ['#A9BDCB', '#C2D3DE'], trim: '#CDDCE7',
      style: 'carpet', rug: '#93A9B8', sky: ['#BCE0F2', '#EAF6FC'], draw: drawBoardroom
    },
    studio: {
      wall: ['#FEF8E8', '#F6EBCF'], floor: ['#E0C79C', '#EFDDBB'], trim: '#EAD8B6',
      style: 'wood', rug: '#CDE0D6', sky: ['#CDE8F5', '#F1FAFE'], draw: drawStudio
    },
    archive: {
      wall: ['#F0E9DA', '#E2D6C1'], floor: ['#B98F62', '#D2AC80'], trim: '#DCC9AC',
      style: 'wood', rug: '#8E9C86', sky: ['#CBE3EE', '#EFF8FB'], draw: drawArchive
    },
    dining: {
      wall: ['#EDF5EC', '#DBEADF'], floor: ['#D6B48B', '#E9CDA8'], trim: '#E3CDB0',
      style: 'tile', rug: '#DCE7D4', sky: ['#BFE2F0', '#F2FAFD'], draw: drawDining
    },
    newsroom: {
      wall: ['#F2F4F7', '#E1E6EC'], floor: ['#B7C0C9', '#CFD7DE'], trim: '#D5DDE4',
      style: 'tile', rug: '#A9B4BF', sky: ['#C3DDF1', '#EDF7FD'], draw: drawNewsroom
    }
  };

  /* ------------------------------------------------------------- 바닥 결 */

  function floorDetail(t) {
    var s = '';
    var i;
    var x;
    var y;
    if (t.style === 'carpet') {
      s += '<rect y="318" width="1600" height="242" fill="#FFFFFF" opacity=".05"/>';
      for (i = 0; i < 90; i += 1) {
        x = (i * 137 + 40) % 1580;
        y = 330 + ((i * 61) % 210);
        s += '<circle cx="' + x + '" cy="' + y + '" r="1.6" fill="#FFFFFF" opacity=".16"/>';
      }
    } else if (t.style === 'tile') {
      for (i = 0; i < 9; i += 1) s += '<rect x="' + (i * 200) + '" y="318" width="2" height="242" fill="#FFFFFF" opacity=".16"/>';
      for (i = 0; i < 6; i += 1) s += '<rect y="' + (340 + i * 44) + '" width="1600" height="2" fill="#FFFFFF" opacity=".16"/>';
    } else {
      for (i = 0; i < 7; i += 1) {
        s += '<rect y="' + (340 + i * 33) + '" width="1600" height="1.6" fill="#FFFFFF" opacity="' + (0.17 - i * 0.014).toFixed(3) + '"/>';
      }
      for (i = 0; i < 6; i += 1) {
        s += '<rect x="' + (90 + i * 270) + '" y="322" width="2" height="' + (70 + (i % 3) * 46) + '" fill="#000000" opacity=".04"/>';
      }
    }
    return s;
  }

  /* ------------------------------------------------------------- SVG 조립 */

  function backgroundSvg(key) {
    var id = THEME_SCENES[key] ? key : DEFAULT_THEME;
    var t = THEME_SCENES[id];
    var u = 'st-' + id;
    var s = [];
    s.push('<svg class="st-bg" data-theme="' + id + '" viewBox="0 0 1600 560" preserveAspectRatio="xMidYMax slice" aria-hidden="true">');
    s.push('<defs>');
    s.push(stGrad(u + '-wall', t.wall));
    s.push(stGrad(u + '-floor', t.floor));
    s.push(stGrad(u + '-sky', t.sky));
    s.push('<radialGradient id="' + u + '-glow"><stop offset="0" stop-color="#FFF0C2" stop-opacity=".55"/><stop offset="1" stop-color="#FFF0C2" stop-opacity="0"/></radialGradient>');
    s.push('</defs>');
    s.push('<rect width="1600" height="324" fill="url(#' + u + '-wall)"/>');
    s.push('<rect y="318" width="1600" height="242" fill="url(#' + u + '-floor)"/>');
    s.push('<rect y="306" width="1600" height="16" fill="' + t.trim + '"/>');
    s.push('<rect y="306" width="1600" height="4" fill="#000000" opacity=".07"/>');
    s.push(floorDetail(t));
    s.push(t.draw(u, t));
    s.push('</svg>');
    return s.join('');
  }

  /* ------------------------------------------------------------ 테마 전환 */

  function buildBgNode(key) {
    var host = document.createElement('div');
    host.innerHTML = backgroundSvg(key);
    var node = host.firstChild;
    if (!node) return null;
    node.style.opacity = '0';
    return node;
  }

  function updateThemeTag() {
    if (!S.scene) return;
    var tag = document.getElementById('stage-theme');
    if (!tag) {
      tag = document.createElement('span');
      tag.className = 'st-theme-tag';
      tag.id = 'stage-theme';
      tag.setAttribute('aria-hidden', 'true');
      S.scene.appendChild(tag);
    }
    var meta = STAGE_THEMES[S.themeKey] || STAGE_THEMES[DEFAULT_THEME];
    tag.textContent = meta.icon + ' ' + meta.name;
  }

  /* 배경 한 장을 겹쳐 올리고 이전 배경은 서서히 지웁니다. */
  function applyTheme(key, immediate) {
    if (!S.scene || !S.floorEl) return;
    var id = THEME_SCENES[key] ? key : DEFAULT_THEME;
    if (S.themeKey === id && S.bgEl && S.bgEl.parentNode) {
      updateThemeTag();
      return;
    }
    var node = buildBgNode(id);
    if (!node) return;
    S.scene.insertBefore(node, S.floorEl);
    var prev = S.bgEl;
    S.bgEl = node;
    S.themeKey = id;
    S.scene.dataset.theme = id;
    updateThemeTag();
    if (immediate || !window.requestAnimationFrame) {
      node.style.opacity = '1';
    } else {
      window.requestAnimationFrame(function () { node.style.opacity = '1'; });
    }
    if (prev && prev !== node) {
      prev.style.opacity = '0';
      window.setTimeout(function () {
        if (prev.parentNode) prev.parentNode.removeChild(prev);
      }, 560);
    }
  }

  /* ---------------------------------------------------------------- 상태 */

  var FLOOR = { x0: 6, x1: 94, y0: 70, y1: 93 };
  var SPEED = 30;          /* 무대 폭 대비 %/초 */
  var SIT_AFTER_MS = 26000;
  var PUBLISH_MS = 420;

  var S = {
    ready: false,
    scene: null,
    floorEl: null,
    tipEl: null,
    peopleEl: null,
    demoBtn: null,
    sizeBtn: null,
    foldBtn: null,
    roomId: null,
    me: null,
    chars: {},
    demoChars: [],
    demoOn: true,
    demoVisible: false,
    folded: false,
    large: false,
    themeKey: '',
    bgEl: null,
    raf: 0,
    lastTs: 0,
    publishAt: 0,
    lastPublished: { x: -1, y: -1 },
    onPose: null,
    poses: {},
    hintShown: false,
    sitTimer: 0
  };

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function hash(text) {
    var h = 0;
    var str = String(text || '');
    for (var i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) % 100003;
    return h;
  }

  function defaultPixel(id) {
    return PIXEL_VARIANTS[hash(id) % PIXEL_VARIANTS.length].id;
  }

  function normalizeChar(source, id) {
    var kind = source && source.charType === 'pickle' ? 'pickle' : 'pixel';
    var variant;
    if (kind === 'pickle') {
      variant = PICKLE_CONSONANTS.indexOf(source && source.charVariant) >= 0
        ? source.charVariant
        : PICKLE_CONSONANTS[hash(id) % PICKLE_CONSONANTS.length];
    } else {
      variant = PIXEL_VARIANTS.some(function (v) { return v.id === (source && source.charVariant); })
        ? source.charVariant
        : defaultPixel(id);
    }
    var color = kind === 'pickle' ? pickleColor(source && source.charColor).id : '';
    return { kind: kind, variant: variant, color: color };
  }

  /* -------------------------------------------------------------- 캐릭터 DOM */

  function buildChar(spec) {
    var el = document.createElement('div');
    el.className = 'st-char';
    el.dataset.member = spec.id;
    if (spec.isDemo) el.classList.add('demo');

    var shadow = document.createElement('span');
    shadow.className = 'st-shadow';
    shadow.setAttribute('aria-hidden', 'true');

    var depth = document.createElement('div');
    depth.className = 'st-depth';

    var bob = document.createElement('div');
    bob.className = 'st-bob';

    var flip = document.createElement('div');
    flip.className = 'st-flip';

    var frames = document.createElement('div');
    frames.className = 'st-frames';

    ['idle', 'walkA', 'walkB', 'sit'].forEach(function (frame) {
      var node = document.createElement('div');
      node.className = 'st-frame';
      node.dataset.frame = frame;
      frames.appendChild(node);
    });

    var bubble = document.createElement('div');
    bubble.className = 'st-bubble';
    bubble.hidden = true;
    var bubbleText = document.createElement('span');
    bubbleText.className = 'st-bubble-text';
    bubble.appendChild(bubbleText);

    var tag = document.createElement('span');
    tag.className = 'st-tag';
    var tagText = document.createElement('span');
    tagText.className = 'st-tag-text';
    tag.appendChild(tagText);

    if (spec.isDemo) el.dataset.demo = '1';

    flip.appendChild(frames);
    bob.appendChild(flip);
    depth.appendChild(bob);
    el.appendChild(shadow);
    el.appendChild(depth);
    el.appendChild(bubble);
    el.appendChild(tag);

    var char = {
      id: spec.id,
      name: spec.name || '피클',
      isMe: !!spec.isMe,
      isDemo: !!spec.isDemo,
      kind: spec.kind,
      variant: spec.variant,
      color: spec.color,
      x: spec.x,
      y: spec.y,
      tx: spec.x,
      ty: spec.y,
      facing: spec.facing || 1,
      moving: false,
      sitting: !!spec.sitting,
      el: el,
      frames: frames,
      depthEl: depth,
      flipEl: flip,
      bubble: bubble,
      bubbleText: bubbleText,
      tagText: tagText,
      frameName: '',
      bubbleUntil: 0,
      bubbleKind: '',
      reactUntil: 0,
      reactName: '',
      idleSince: Date.now(),
      typingUntil: 0,
      lastEmoteAt: 0,
      nextWanderAt: 0,
      nextSayAt: 0,
      nextSitAt: 0
    };

    paintChar(char);
    setTag(char);
    S.floorEl.appendChild(el);
    S.chars[spec.id] = char;
    return char;
  }

  function paintChar(char) {
    var frames = char.frames.children;
    for (var i = 0; i < frames.length; i += 1) {
      var frame = frames[i];
      frame.innerHTML = char.kind === 'pickle'
        ? pickleSvg(char.variant, char.color)
        : pixelSvg(char.variant, frame.dataset.frame);
    }
    char.el.dataset.kind = char.kind;
    char.el.dataset.variant = char.variant;
    if (char.kind === 'pickle') char.el.dataset.color = char.color;
    setFrame(char, 'idle', true);
  }

  function setFrame(char, name, force) {
    if (!force && char.frameName === name) return;
    char.frameName = name;
    var frames = char.frames.children;
    for (var i = 0; i < frames.length; i += 1) {
      frames[i].classList.toggle('on', frames[i].dataset.frame === name);
    }
  }

  function setTag(char) {
    char.tagText.textContent = char.name;
    char.el.classList.toggle('me', char.isMe);
    char.el.setAttribute('data-name', char.name);
  }

  function removeChar(id) {
    var char = S.chars[id];
    if (!char) return;
    if (char.el.parentNode) char.el.parentNode.removeChild(char.el);
    delete S.chars[id];
  }

  function applyConfig(char, spec) {
    var next = normalizeChar(spec, char.id);
    var changed = next.kind !== char.kind || next.variant !== char.variant || next.color !== char.color;
    var renamed = char.name !== (spec.name || '피클');
    char.kind = next.kind;
    char.variant = next.variant;
    char.color = next.color;
    char.name = spec.name || '피클';
    if (changed) paintChar(char);
    if (renamed || changed) setTag(char);
  }

  /* -------------------------------------------------------------- 말풍선 */

  function showBubble(char, text, opts) {
    if (!char || !char.bubble) return;
    var options = opts || {};
    var value = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (options.emoji) {
      char.bubble.classList.add('emoji');
      char.bubbleText.textContent = options.emoji + (value ? ' ' + value : '');
    } else {
      char.bubble.classList.remove('emoji');
      char.bubbleText.textContent = value.length > 40 ? value.slice(0, 40) + '…' : value;
    }
    char.bubbleKind = options.kind || 'message';
    char.bubble.hidden = false;
    char.bubbleUntil = Date.now() + (options.ms || 6200);
  }

  function hideBubble(char) {
    if (!char || !char.bubble) return;
    char.bubble.hidden = true;
    char.bubbleUntil = 0;
    char.bubbleKind = '';
    char.bubble.classList.remove('typing', 'emoji');
  }

  function showTyping(char) {
    if (!char) return;
    if (char.bubbleKind === 'typing' && !char.bubble.hidden) {
      char.bubbleUntil = Date.now() + 6000;
      return;
    }
    if (char.bubbleKind === 'message' && !char.bubble.hidden && char.bubbleUntil > Date.now() + 1200) return;
    char.bubble.classList.remove('emoji');
    char.bubble.classList.add('typing');
    char.bubbleText.textContent = '···';
    char.bubbleKind = 'typing';
    char.bubble.hidden = false;
    char.bubbleUntil = Date.now() + 6000;
  }

  function react(char, name) {
    if (!char || !char.el) return;
    char.el.dataset.react = name;
    char.reactName = name;
    char.reactUntil = Date.now() + 1400;
    char.sitting = false;
    char.idleSince = Date.now();
  }

  /* -------------------------------------------------------------- 이동 */

  function moveTo(char, x, y) {
    if (!char) return;
    char.tx = clamp(x, FLOOR.x0, FLOOR.x1);
    char.ty = clamp(y, FLOOR.y0, FLOOR.y1);
    char.sitting = false;
    char.idleSince = Date.now();
    if (Math.abs(char.tx - char.x) > 0.6) char.facing = char.tx > char.x ? 1 : -1;
  }

  function localChar() {
    if (!S.me) return null;
    return S.chars[S.me.id] || null;
  }

  function defaultSpot(id) {
    var h = hash(id);
    return {
      x: FLOOR.x0 + 8 + (h % 70),
      y: FLOOR.y0 + 4 + (h % 18)
    };
  }

  function ensureLocal() {
    if (!S.me) return;
    var id = S.me.id;
    var char = S.chars[id];
    if (!char) {
      var pose = S.poses[S.roomId + '|' + id] || { x: 44, y: 87 };
      char = buildChar({
        id: id,
        name: S.me.name,
        isMe: true,
        kind: normalizeChar(S.me, id).kind,
        variant: normalizeChar(S.me, id).variant,
        color: normalizeChar(S.me, id).color,
        x: pose.x,
        y: pose.y,
        facing: 1
      });
    } else {
      applyConfig(char, S.me);
    }
    char.el.dataset.me = '1';
  }

  /* -------------------------------------------------------------- 공개 API */

  function mount(opts) {
    var options = opts || {};
    S.scene = document.getElementById('stage-scene');
    S.floorEl = document.getElementById('stage-floor');
    S.tipEl = document.getElementById('stage-tip');
    S.peopleEl = document.getElementById('stage-people');
    S.demoBtn = document.getElementById('stage-demo');
    S.sizeBtn = document.getElementById('stage-size');
    S.foldBtn = document.getElementById('stage-fold');
    S.onPose = options.onPose || null;
    if (!S.scene || !S.floorEl) return;

    applyTheme(DEFAULT_THEME, true);

    var saved = readPrefs();
    S.demoOn = saved.demo !== false;
    S.folded = !!saved.folded;
    S.large = !!saved.large;
    applyStageFlags();
    renderDemoButton();

    S.scene.addEventListener('click', onSceneClick);
    S.scene.addEventListener('keydown', onSceneKey);

    var emoteBox = document.getElementById('stage-emotes');
    if (emoteBox) {
      emoteBox.addEventListener('click', function (event) {
        var button = event.target.closest('[data-emote]');
        if (!button) return;
        var id = button.dataset.emote;
        if (id === 'sit') {
          sitToggle();
          return;
        }
        emote(id);
        if (typeof options.onEmote === 'function') options.onEmote(id);
      });
    }

    if (S.demoBtn) {
      S.demoBtn.addEventListener('click', function () {
        setDemo(!S.demoOn);
        if (typeof options.onDemoChange === 'function') options.onDemoChange(S.demoOn);
      });
    }
    if (S.sizeBtn) S.sizeBtn.addEventListener('click', function () { setLarge(!S.large); });
    if (S.foldBtn) S.foldBtn.addEventListener('click', function () { setFolded(!S.folded); });

    S.ready = true;
    startLoop();
    window.setTimeout(function () { if (S.tipEl) S.tipEl.classList.add('fade'); }, 5200);
  }

  function readPrefs() {
    try {
      var raw = window.localStorage.getItem('pickle-meeting-room:stage');
      return raw ? (JSON.parse(raw) || {}) : {};
    } catch (err) {
      return {};
    }
  }

  function writePrefs() {
    try {
      window.localStorage.setItem('pickle-meeting-room:stage', JSON.stringify({
        demo: S.demoOn,
        folded: S.folded,
        large: S.large
      }));
    } catch (err) {
      /* 무시 */
    }
  }

  function applyStageFlags() {
    var stage = document.getElementById('stage');
    if (!stage) return;
    stage.dataset.folded = S.folded ? '1' : '0';
    stage.dataset.large = S.large ? '1' : '0';
    if (S.sizeBtn) {
      S.sizeBtn.textContent = S.large ? '작게' : '크게';
      S.sizeBtn.setAttribute('aria-pressed', S.large ? 'true' : 'false');
    }
    if (S.foldBtn) {
      S.foldBtn.textContent = S.folded ? '펼치기' : '접기';
      S.foldBtn.setAttribute('aria-expanded', S.folded ? 'false' : 'true');
    }
  }

  function renderDemoButton() {
    if (!S.demoBtn) return;
    S.demoBtn.setAttribute('aria-pressed', S.demoOn ? 'true' : 'false');
    S.demoBtn.innerHTML = 'AI 동료 데모 <b>' + (S.demoOn ? 'ON' : 'OFF') + '</b>';
  }

  function setDemo(on) {
    S.demoOn = !!on;
    renderDemoButton();
    writePrefs();
    refreshDemo();
  }

  function setLarge(on) {
    S.large = !!on;
    applyStageFlags();
    writePrefs();
  }

  function setFolded(on) {
    S.folded = !!on;
    applyStageFlags();
    writePrefs();
  }

  function sitToggle() {
    var char = localChar();
    if (!char) return;
    char.sitting = !char.sitting;
    char.idleSince = Date.now();
    if (char.sitting) {
      showBubble(char, '잠깐 앉아 있을게요 🪑', { emoji: '🪑', ms: 2600 });
    }
    var button = document.getElementById('stage-sit');
    if (button) button.setAttribute('aria-pressed', char.sitting ? 'true' : 'false');
  }

  function sync(payload) {
    if (!S.ready || !payload) return;
    var roomChanged = payload.roomId !== S.roomId;
    if (roomChanged) {
      if (S.roomId && S.me) {
        var me = S.chars[S.me.id];
        if (me) S.poses[S.roomId + '|' + S.me.id] = { x: me.x, y: me.y };
      }
      S.roomId = payload.roomId || null;
      Object.keys(S.chars).forEach(function (id) { removeChar(id); });
    }

    /* 방 아이콘·이름이 바뀌면 배경 테마도 따라 바뀝니다. */
    if (payload.room) applyTheme(themeKeyFor(payload.room));
    else if (roomChanged) applyTheme(DEFAULT_THEME);

    S.me = payload.me || null;
    ensureLocal();

    var presence = payload.presence || {};
    var seen = {};
    Object.keys(presence).forEach(function (id) {
      if (!S.me || id !== S.me.id) {
        seen[id] = true;
        syncRemote(id, presence[id] || {});
      }
    });
    Object.keys(S.chars).forEach(function (id) {
      if (!S.chars[id].isMe && !S.chars[id].isDemo && !seen[id]) removeChar(id);
    });

    refreshDemo();
    renderPeople();
  }

  function syncRemote(id, p) {
    var char = S.chars[id];
    if (!char) {
      var spot = (p.x != null && p.y != null)
        ? { x: p.x / 10, y: p.y / 10 }
        : defaultSpot(id);
      var conf = normalizeChar(p, id);
      char = buildChar({
        id: id,
        name: p.name || '피클',
        kind: conf.kind,
        variant: conf.variant,
        color: conf.color,
        x: clamp(spot.x, FLOOR.x0, FLOOR.x1),
        y: clamp(spot.y, FLOOR.y0, FLOOR.y1),
        facing: p.facing === 'l' ? -1 : 1
      });
      char.nextWanderAt = 0;
    } else {
      applyConfig(char, p);
    }
    if (p.x != null && p.y != null) {
      var nx = clamp(p.x / 10, FLOOR.x0, FLOOR.x1);
      var ny = clamp(p.y / 10, FLOOR.y0, FLOOR.y1);
      if (Math.abs(nx - char.tx) > 0.15 || Math.abs(ny - char.ty) > 0.15) {
        char.tx = nx;
        char.ty = ny;
        char.sitting = false;
        if (Math.abs(nx - char.x) > 0.8) char.facing = nx > char.x ? 1 : -1;
      }
    }
    if (p.facing === 'l' && !char.moving) char.facing = -1;
    if (p.facing === 'r' && !char.moving) char.facing = 1;

    var now = Date.now();
    if (p.typing && p.typingAt && now - p.typingAt < 6000) showTyping(char);
    else if (char.bubbleKind === 'typing') hideBubble(char);

    if (p.emote && p.emoteAt && p.emoteAt !== char.lastEmoteAt && now - p.emoteAt < 8000) {
      char.lastEmoteAt = p.emoteAt;
      var meta = EMOTES[p.emote];
      if (meta) {
        react(char, p.emote);
        showBubble(char, meta.text, { emoji: meta.emoji, ms: 4200 });
      }
    }
  }

  function renderPeople() {
    if (!S.peopleEl) return;
    var count = 0;
    Object.keys(S.chars).forEach(function (id) { if (!S.chars[id].isDemo) count += 1; });
    S.peopleEl.textContent = count + '명';
  }

  function localPose() {
    var char = localChar();
    if (!char) return { x: 44, y: 87, facing: 1 };
    return { x: char.x, y: char.y, facing: char.facing };
  }

  function say(memberId, text) {
    if (!memberId || memberId === (S.me && S.me.id)) return;
    var char = S.chars[memberId];
    if (!char) return;
    react(char, 'talk');
    showBubble(char, text);
  }

  /* 내가 보낸 메시지 — 내 캐릭터 머리 위에 바로 말풍선을 띄우고,
     데모 동료가 있으면 잠시 뒤 한 마디 받아 칩니다. */
  function sayMine(text) {
    var char = localChar();
    if (!char) return;
    react(char, 'talk');
    showBubble(char, text);
    demoReply();
  }

  function emote(id) {
    var meta = EMOTES[id];
    var char = localChar();
    if (!char) return;
    if (!meta) return;
    react(char, id);
    showBubble(char, meta.text, { emoji: meta.emoji, ms: 3200 });
    if (S.demoVisible) {
      var demo = S.demoChars.filter(function (c) { return S.chars[c]; })[0];
      if (demo) {
        window.setTimeout(function () {
          var node = S.chars[demo];
          if (!node) return;
          react(node, id);
          showBubble(node, meta.text, { emoji: meta.emoji, ms: 3000 });
        }, 700);
      }
    }
  }

  /* ------------------------------------------------------------ 데모 동료 */

  var DEMO_SPECS = [
    { id: 'demo-dot', name: '도트 비서', kind: 'pixel', variant: 'penguin', x: 13, y: 79, nextSayAt: 9000 },
    { id: 'demo-n', name: '피클 ㄴ', kind: 'pickle', variant: 'ㄴ', color: 'mint', x: 63, y: 76, nextSayAt: 15000 },
    { id: 'demo-m', name: '피클 ㅁ', kind: 'pickle', variant: 'ㅁ', color: 'coral', x: 85, y: 91, nextSayAt: 21000 }
  ];

  function refreshDemo() {
    if (!S.ready) return;
    var others = Object.keys(S.chars).filter(function (id) {
      return !S.chars[id].isMe && !S.chars[id].isDemo;
    }).length;
    S.demoVisible = !!S.demoOn && others === 0;
    if (S.demoVisible) {
      DEMO_SPECS.forEach(function (spec) {
        if (S.chars[spec.id]) return;
        var char = buildChar({
          id: spec.id,
          name: spec.name,
          isDemo: true,
          kind: spec.kind,
          variant: spec.variant,
          color: spec.color,
          x: spec.x,
          y: spec.y,
          facing: 1
        });
        char.nextWanderAt = Date.now() + 1200 + Math.random() * 3000;
        char.nextSayAt = Date.now() + (spec.nextSayAt || 9000);
      });
      S.demoChars = DEMO_SPECS.map(function (spec) { return spec.id; });
    } else {
      DEMO_SPECS.forEach(function (spec) { removeChar(spec.id); });
      S.demoChars = [];
    }
    renderPeople();
  }

  function demoTick(char, now) {
    if (char.moving) return;
    if (now > char.nextWanderAt) {
      char.nextWanderAt = now + 4200 + Math.random() * 5200;
      if (Math.random() < 0.28) {
        char.sitting = !char.sitting;
        char.idleSince = now;
      } else {
        var spot = freeSpotFor(char);
        if (spot) moveTo(char, spot.x, spot.y);
      }
    }
    if (now > char.nextSayAt) {
      char.nextSayAt = now + 11000 + Math.random() * 12000;
      var line = DEMO_LINES[Math.floor(Math.random() * DEMO_LINES.length)];
      char.sitting = false;
      react(char, 'talk');
      showBubble(char, line, { ms: 4200 });
    }
  }

  /* 데모 동료끼리, 그리고 내 캐릭터와 겹치지 않는 자리를 고릅니다. */
  function freeSpotFor(char) {
    for (var attempt = 0; attempt < 8; attempt += 1) {
      var x = FLOOR.x0 + 4 + Math.random() * (FLOOR.x1 - FLOOR.x0 - 8);
      var y = FLOOR.y0 + 2 + Math.random() * 20;
      var clash = Object.keys(S.chars).some(function (id) {
        var other = S.chars[id];
        if (other === char) return false;
        return Math.abs(other.tx - x) < 11 && Math.abs(other.ty - y) < 7;
      });
      if (!clash) return { x: x, y: y };
    }
    return null;
  }

  function demoReply() {
    if (!S.demoVisible) return;
    var alive = S.demoChars.filter(function (id) { return S.chars[id]; });
    if (!alive.length) return;
    var id = alive[Math.floor(Math.random() * alive.length)];
    window.setTimeout(function () {
      var char = S.chars[id];
      if (!char || !S.demoVisible) return;
      char.sitting = false;
      react(char, 'talk');
      showBubble(char, DEMO_REPLIES[Math.floor(Math.random() * DEMO_REPLIES.length)], { ms: 3600 });
    }, 900 + Math.random() * 1600);
  }

  /* ------------------------------------------------------------- 상호작용 */

  function onSceneClick(event) {
    var char = localChar();
    if (!char || !S.scene) return;
    var rect = S.scene.getBoundingClientRect();
    var width = rect.width || S.scene.clientWidth || 900;
    var height = rect.height || S.scene.clientHeight || 420;
    var x = ((event.clientX - rect.left) / width) * 100;
    var y = ((event.clientY - rect.top) / height) * 100;
    moveTo(char, x, y);
    publishPose(true);
    if (S.tipEl) S.tipEl.classList.add('fade');
  }

  function onSceneKey(event) {
    var char = localChar();
    if (!char) return;
    var step = 6;
    var handled = true;
    if (event.key === 'ArrowLeft') moveTo(char, char.tx - step, char.ty);
    else if (event.key === 'ArrowRight') moveTo(char, char.tx + step, char.ty);
    else if (event.key === 'ArrowUp') moveTo(char, char.tx, char.ty - step);
    else if (event.key === 'ArrowDown') moveTo(char, char.tx, char.ty + step);
    else handled = false;
    if (handled) {
      event.preventDefault();
      publishPose(true);
    }
  }

  function publishPose(force) {
    if (!S.onPose || !S.me) return;
    var char = localChar();
    if (!char) return;
    var now = Date.now();
    if (!force && now - S.publishAt < PUBLISH_MS) return;
    if (!force && Math.abs(char.x - S.lastPublished.x) < 0.25 && Math.abs(char.y - S.lastPublished.y) < 0.25) return;
    S.publishAt = now;
    S.lastPublished = { x: char.x, y: char.y };
    S.onPose({ x: char.x, y: char.y, facing: char.facing });
  }

  /* ----------------------------------------------------------------- 루프 */

  function startLoop() {
    if (S.raf) return;
    S.lastTs = 0;
    var step = function (ts) {
      S.raf = window.requestAnimationFrame(step);
      tick(ts);
    };
    S.raf = window.requestAnimationFrame(step);
  }

  function tick(ts) {
    var now = Date.now();
    var dt = S.lastTs ? Math.min(0.06, (ts - S.lastTs) / 1000) : 0.016;
    S.lastTs = ts;

    Object.keys(S.chars).forEach(function (id) {
      var char = S.chars[id];
      var dx = char.tx - char.x;
      var dy = char.ty - char.y;
      var dist = Math.sqrt(dx * dx + dy * dy);

      if (char.sitting) {
        char.moving = false;
      } else if (dist > 0.5) {
        char.moving = true;
        var stepLen = (char.isMe ? SPEED : SPEED * 1.05) * dt;
        if (stepLen > dist) stepLen = dist;
        char.x += (dx / dist) * stepLen;
        char.y += (dy / dist) * stepLen;
        if (Math.abs(dx) > 0.3) char.facing = dx > 0 ? 1 : -1;
      } else {
        if (char.moving) {
          char.x = char.tx;
          char.y = char.ty;
        }
        char.moving = false;
        if (!char.idleSince) char.idleSince = now;
      }

      /* 자동 앉기 — 픽셀 캐릭터가 한참 서 있으면 의자에 앉은 자세 */
      if (!char.isDemo && char.kind === 'pixel' && !char.moving && !char.sitting &&
        now - char.idleSince > SIT_AFTER_MS) {
        char.sitting = true;
      }

      if (char.isDemo) demoTick(char, now);

      applyTransform(char, now);
    });

    if (S.me) publishPose(false);
  }

  function applyTransform(char, now) {
    var depth = clamp((char.y - FLOOR.y0) / (FLOOR.y1 - FLOOR.y0), 0, 1);
    var scale = 0.84 + depth * 0.24;

    char.el.style.left = char.x.toFixed(2) + '%';
    char.el.style.top = char.y.toFixed(2) + '%';
    char.el.style.zIndex = String(20 + Math.round(char.y));
    char.el.dataset.x = char.x.toFixed(1);
    char.el.dataset.y = char.y.toFixed(1);
    char.el.dataset.moving = char.moving ? '1' : '0';
    char.el.dataset.sitting = char.sitting ? '1' : '0';

    char.depthEl.style.transform = 'scale(' + scale.toFixed(3) + ')';
    char.flipEl.style.transform = char.facing < 0 ? 'scaleX(-1)' : 'none';

    /* 무대 위쪽에 있을 때는 말풍선이 잘리지 않도록 머리에 바짝 붙입니다. */
    if (char.y <= 78) char.el.style.setProperty('--bubble-gap', '2px');
    else char.el.style.removeProperty('--bubble-gap');

    var frame;
    if (char.sitting) frame = 'sit';
    else if (char.moving) frame = (Math.floor(now / 170) % 2) ? 'walkB' : 'walkA';
    else frame = 'idle';
    setFrame(char, frame);

    if (char.reactUntil && now > char.reactUntil) {
      char.reactUntil = 0;
      if (char.el.dataset.react) delete char.el.dataset.react;
      char.el.classList.remove('reacting');
    } else if (char.reactUntil) {
      char.el.classList.add('reacting');
    }

    if (char.bubbleUntil && now > char.bubbleUntil) hideBubble(char);
  }

  /* ------------------------------------------------------------- 공개 객체 */

  function variants() {
    return {
      pixel: PIXEL_VARIANTS.slice(),
      consonants: PICKLE_CONSONANTS.slice(),
      colors: PICKLE_COLORS.slice(),
      emotes: EMOTES
    };
  }

  function getChars() {
    return Object.keys(S.chars).map(function (id) {
      var c = S.chars[id];
      return {
        id: id,
        name: c.name,
        kind: c.kind,
        variant: c.variant,
        color: c.color,
        x: c.x,
        y: c.y,
        tx: c.tx,
        ty: c.ty,
        moving: c.moving,
        sitting: c.sitting,
        isMe: c.isMe,
        isDemo: c.isDemo,
        bubble: c.bubble.hidden ? '' : c.bubbleText.textContent,
        bubbleKind: c.bubbleKind
      };
    });
  }

  global.PickleStage = {
    mount: mount,
    sync: sync,
    say: say,
    sayMine: sayMine,
    emote: emote,
    sitToggle: sitToggle,
    localPose: localPose,
    setDemo: setDemo,
    isDemoOn: function () { return S.demoOn; },
    variants: variants,
    getChars: getChars,
    spriteMarkup: spriteMarkup,
    normalizeChar: normalizeChar,
    themeKeyFor: themeKeyFor,
    theme: function () {
      var key = S.themeKey || DEFAULT_THEME;
      var meta = STAGE_THEMES[key] || STAGE_THEMES[DEFAULT_THEME];
      return { key: key, name: meta.name, icon: meta.icon };
    },
    replyDemo: demoReply
  };
})(window);
