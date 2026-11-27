/* ==========================================================================
   합동 비서실 — 무대(stage.js)
   --------------------------------------------------------------------------
   채팅 탭 위쪽의 "비주얼 회의실 무대"를 담당합니다.

   · 도트·픽셀 오피스 캐릭터 8종 / 피클 자음 캐릭터 10종 + 색상 8종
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

  function backgroundSvg() {
    var s = [];
    s.push('<svg class="st-bg" viewBox="0 0 1600 560" preserveAspectRatio="xMidYMax slice" aria-hidden="true">');
    s.push('<defs>');
    s.push('<linearGradient id="stWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FDF8F0"/><stop offset="1" stop-color="#F2E7D6"/></linearGradient>');
    s.push('<linearGradient id="stFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E4D2B8"/><stop offset="1" stop-color="#EFE1CB"/></linearGradient>');
    s.push('<linearGradient id="stSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BCE2F5"/><stop offset="1" stop-color="#EDF8FD"/></linearGradient>');
    s.push('<linearGradient id="stTable" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F1DDBC"/><stop offset="1" stop-color="#DFC49C"/></linearGradient>');
    s.push('<linearGradient id="stRug" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#DCC3A0"/><stop offset="1" stop-color="#E7D3B4"/></linearGradient>');
    s.push('</defs>');

    /* 벽 · 바닥 */
    s.push('<rect width="1600" height="322" fill="url(#stWall)"/>');
    s.push('<rect y="318" width="1600" height="242" fill="url(#stFloor)"/>');
    s.push('<rect y="306" width="1600" height="16" fill="#E9DBC4"/>');
    s.push('<rect y="306" width="1600" height="4" fill="#D9C6A8"/>');
    for (var i = 0; i < 6; i += 1) {
      s.push('<rect y="' + (352 + i * 34) + '" width="1600" height="1.5" fill="#DDCBB0" opacity="' + (0.55 - i * 0.06) + '"/>');
    }

    /* 러그 */
    s.push('<ellipse cx="800" cy="472" rx="440" ry="86" fill="url(#stRug)"/>');
    s.push('<ellipse cx="800" cy="472" rx="404" ry="70" fill="none" stroke="#DCC7A9" stroke-width="4" opacity=".8"/>');
    s.push('<ellipse cx="800" cy="472" rx="330" ry="50" fill="none" stroke="#E2D0B5" stroke-width="3" opacity=".9"/>');

    /* 창문 */
    s.push('<rect x="1150" y="76" width="272" height="196" rx="12" fill="#FBF4E7" stroke="#DDCEB1" stroke-width="6"/>');
    s.push('<rect x="1162" y="88" width="248" height="172" rx="6" fill="url(#stSky)"/>');
    s.push('<circle cx="1358" cy="128" r="22" fill="#FFE9A8"/>');
    s.push('<ellipse cx="1226" cy="126" rx="32" ry="15" fill="#FFFFFF" opacity=".92"/>');
    s.push('<ellipse cx="1254" cy="118" rx="22" ry="13" fill="#FFFFFF" opacity=".92"/>');
    s.push('<ellipse cx="1272" cy="208" rx="36" ry="13" fill="#FFFFFF" opacity=".7"/>');
    s.push('<rect x="1282" y="88" width="6" height="172" fill="#FBF4E7"/>');
    s.push('<rect x="1162" y="170" width="248" height="6" fill="#FBF4E7"/>');
    s.push('<rect x="1132" y="268" width="308" height="14" rx="7" fill="#EBDCC0"/>');
    s.push('<rect x="1200" y="234" width="24" height="34" rx="4" fill="#C7A987"/>');
    s.push('<ellipse cx="1212" cy="234" rx="12" ry="6" fill="#8FBF77"/>');
    s.push('<rect x="1272" y="242" width="28" height="26" rx="4" fill="#B9A0C9"/>');
    s.push('<ellipse cx="1286" cy="242" rx="13" ry="5" fill="#7FA663"/>');

    /* 화이트보드 */
    s.push('<rect x="216" y="74" width="306" height="180" rx="10" fill="#FFFFFF" stroke="#DACDB8" stroke-width="7"/>');
    s.push('<rect x="234" y="94" width="150" height="9" rx="4" fill="#9FB8C9"/>');
    s.push('<rect x="234" y="126" width="196" height="5" rx="2" fill="#CBD8E1"/>');
    s.push('<rect x="234" y="146" width="172" height="5" rx="2" fill="#CBD8E1"/>');
    s.push('<rect x="234" y="166" width="188" height="5" rx="2" fill="#CBD8E1"/>');
    s.push('<path d="M252 216 q40 -38 74 -8 q30 26 58 -22" fill="none" stroke="#8FC4A8" stroke-width="5" stroke-linecap="round"/>');
    s.push('<circle cx="452" cy="110" r="8" fill="#E8A0B4"/>');
    s.push('<circle cx="476" cy="110" r="8" fill="#8FC4A8"/>');
    s.push('<rect x="300" y="256" width="140" height="8" rx="4" fill="#DCD0BC"/>');

    /* 액자 · 벽시계 */
    s.push('<rect x="590" y="96" width="90" height="100" rx="8" fill="#F8F1E2" stroke="#DACDB8" stroke-width="5"/>');
    s.push('<path d="M603 176 l20 -34 l15 20 l12 -15 l16 29 Z" fill="#A8C4A0"/>');
    s.push('<circle cx="635" cy="122" r="9" fill="#F0C99A"/>');
    s.push('<rect x="700" y="96" width="90" height="100" rx="8" fill="#F8F1E2" stroke="#DACDB8" stroke-width="5"/>');
    s.push('<circle cx="745" cy="146" r="22" fill="#E8B4B8"/>');
    s.push('<circle cx="745" cy="146" r="11" fill="#F6E0E2"/>');
    s.push('<circle cx="886" cy="128" r="38" fill="#FFFDF7" stroke="#DACDB8" stroke-width="6"/>');
    s.push('<path d="M886 110 V130 H900" fill="none" stroke="#9A8E7C" stroke-width="4" stroke-linecap="round"/>');

    /* 화분 (왼쪽) */
    s.push('<ellipse cx="140" cy="492" rx="58" ry="15" fill="#D6C3A6" opacity=".45"/>');
    s.push('<path d="M118 396 q-34 -56 -8 -92 q34 26 26 92 Z" fill="#7FB384"/>');
    s.push('<path d="M152 398 q38 -54 10 -98 q-38 28 -28 98 Z" fill="#8FC48F"/>');
    s.push('<path d="M132 398 q-8 -70 6 -106 q18 44 12 106 Z" fill="#6FA772"/>');
    s.push('<path d="M108 400 h64 l-9 54 h-46 Z" fill="#D79A6A"/>');
    s.push('<rect x="104" y="394" width="72" height="12" rx="6" fill="#C98A5C"/>');

    /* 화분 (오른쪽) */
    s.push('<ellipse cx="1512" cy="470" rx="44" ry="12" fill="#D6C3A6" opacity=".4"/>');
    s.push('<path d="M1506 400 q22 -40 4 -66 q-26 20 -18 66 Z" fill="#8FC48F"/>');
    s.push('<path d="M1520 400 q30 -34 16 -68 q-30 22 -24 68 Z" fill="#7FB384"/>');
    s.push('<path d="M1492 400 h44 l-6 36 h-32 Z" fill="#C7A987"/>');

    /* 의자 (뒤) */
    s.push('<rect x="604" y="176" width="96" height="70" rx="20" fill="#A9BFB1"/>');
    s.push('<rect x="748" y="164" width="100" height="72" rx="20" fill="#B7CBBE"/>');
    s.push('<rect x="900" y="164" width="100" height="72" rx="20" fill="#B7CBBE"/>');
    s.push('<rect x="1048" y="176" width="96" height="70" rx="20" fill="#A9BFB1"/>');

    /* 회의 테이블 */
    s.push('<ellipse cx="800" cy="342" rx="300" ry="66" fill="#A98354" opacity=".3"/>');
    s.push('<rect x="540" y="286" width="520" height="46" rx="14" fill="#C6A87F" opacity=".5"/>');
    s.push('<ellipse cx="800" cy="302" rx="280" ry="76" fill="url(#stTable)"/>');
    s.push('<ellipse cx="800" cy="294" rx="280" ry="76" fill="#EFD9B8"/>');
    s.push('<ellipse cx="800" cy="292" rx="256" ry="64" fill="#E7CFA9"/>');
    s.push('<ellipse cx="800" cy="288" rx="228" ry="52" fill="#F2E1C4" opacity=".85"/>');

    /* 테이블 위 소품 */
    s.push('<rect x="716" y="258" width="98" height="52" rx="6" fill="#6E7C8C"/>');
    s.push('<rect x="724" y="265" width="82" height="38" rx="3" fill="#D3E5EE"/>');
    s.push('<rect x="748" y="310" width="34" height="7" rx="3" fill="#5B6775"/>');
    s.push('<ellipse cx="884" cy="278" rx="17" ry="8" fill="#FFFFFF"/>');
    s.push('<rect x="868" y="258" width="32" height="20" rx="4" fill="#F3E6D4"/>');
    s.push('<rect x="874" y="252" width="20" height="8" rx="3" fill="#E8D6BF"/>');
    s.push('<ellipse cx="640" cy="290" rx="20" ry="9" fill="#F8F2E7"/>');
    s.push('<ellipse cx="640" cy="288" rx="15" ry="6" fill="#FFFFFF"/>');
    s.push('<rect x="618" y="290" width="44" height="16" rx="4" fill="#F1E9DC"/>');
    s.push('<rect x="946" y="276" width="52" height="30" rx="4" fill="#FFFFFF" transform="rotate(-8 972 291)"/>');
    s.push('<rect x="956" y="283" width="34" height="3" fill="#DCD5C9" transform="rotate(-8 972 291)"/>');
    s.push('<rect x="956" y="291" width="26" height="3" fill="#DCD5C9" transform="rotate(-8 972 291)"/>');
    s.push('<ellipse cx="800" cy="322" rx="22" ry="9" fill="#7FA663"/>');
    s.push('<path d="M800 310 q-14 -18 -3 -30 q14 12 11 30 Z" fill="#8FC48F"/>');
    s.push('<rect x="772" y="316" width="56" height="12" rx="4" fill="#E4D3B6" opacity=".9"/>');

    /* 앞 의자 */
    s.push('<rect x="628" y="348" width="92" height="40" rx="16" fill="#B2C6B9"/>');
    s.push('<rect x="880" y="348" width="92" height="40" rx="16" fill="#B2C6B9"/>');

    /* 협탁 */
    s.push('<ellipse cx="1236" cy="462" rx="56" ry="18" fill="#D6C3A6" opacity=".5"/>');
    s.push('<ellipse cx="1236" cy="430" rx="60" ry="22" fill="#EBD3AF"/>');
    s.push('<rect x="1218" y="430" width="36" height="32" fill="#D3B183"/>');
    s.push('<ellipse cx="1236" cy="462" rx="70" ry="12" fill="#D3B183"/>');
    s.push('<ellipse cx="1226" cy="416" rx="15" ry="7" fill="#FFFFFF"/>');
    s.push('<rect x="1214" y="402" width="24" height="14" rx="3" fill="#F3E6D4"/>');
    s.push('<rect x="1252" y="410" width="22" height="10" rx="4" fill="#E8A0B4"/>');

    /* 벽 걸이 화분 */
    s.push('<rect x="1030" y="150" width="16" height="16" rx="3" fill="#C7A987"/>');
    s.push('<ellipse cx="1038" cy="150" rx="18" ry="8" fill="#8FBF77"/>');
    s.push('<path d="M1038 150 q-10 -22 4 -34 q12 16 6 34 Z" fill="#7FA663"/>');

    s.push('</svg>');
    return s.join('');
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

    S.scene.insertAdjacentHTML('afterbegin', backgroundSvg());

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
    replyDemo: demoReply
  };
})(window);
