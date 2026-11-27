# 합동 비서실 🥒

피클들이 함께 쓰는 공동 작업 공간입니다. 방(회의실)마다 **실시간 채팅 · 공유 메모 · 할 일 · 투표**를 따로 쓸 수 있고, Firebase Realtime Database로 연결되어 있어 휴대폰과 PC에서 동시에 같은 화면을 봅니다.

채팅 위에는 **비주얼 회의실 무대**가 있습니다. 입장할 때 고른 캐릭터(도트 오피스 캐릭터 8종 또는 피클 자음 캐릭터 10종 × 8색)가 무대를 걸어 다니고, 채팅을 보내면 머리 위에 말풍선이 뜹니다. 무대를 누르면 내 캐릭터가 그 자리로 걸어가고, 접속한 다른 피클의 움직임·말풍선·리액션이 실시간으로 보입니다.

- 순수 정적 웹앱입니다. 빌드 과정이 없고, `index.html`을 열면 바로 동작합니다.
- Firebase 설정이 없으면 자동으로 **데모 모드**(localStorage)로 떨어져 혼자서도 모든 기능을 확인할 수 있습니다.
- 한국어 UI, 모바일/PC 공용 반응형 레이아웃입니다.

---

## 1. 파일 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 화면 뼈대(사이드바 · 상단바 · 탭 · 4개 뷰) |
| `style.css` | 전체 디자인, 반응형(900px 이하 모바일 드로어) |
| `app.js` | 화면 로직 — 방 관리, 채팅, 메모, 할 일, 투표, 모달, 접속 표시 |
| `store.js` | 저장소 계층 — Firebase 실시간 모드 / localStorage 데모 모드 |
| `stage.js` | 비주얼 회의실 무대 — 캐릭터 스프라이트, 이동, 말풍선, 리액션, 데모 동료 |
| `config.js` | **Firebase 설정값** (여기만 채우면 실시간 연결) |
| `database.rules.json` | Realtime Database 보안 규칙 |
| `.nojekyll` | GitHub Pages에서 Jekyll 처리 없이 그대로 배포 |

---

## 2. 바로 열어 보기

```bash
# 폴더 안에서
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```

`index.html`을 더블클릭해도 데모 모드로 열립니다. 다만 Firebase 연결은 `http://` 또는 `https://` 주소에서만 동작합니다(파일 직접 열기는 보안 정책상 CDN·DB 접속이 막힐 수 있음).

---

## 3. Firebase 연결 상태

이 저장소의 `config.js`에는 이미 연결된 설정이 들어 있습니다.

```
프로젝트      : pickle-meeting-room
데이터베이스  : https://pickle-meeting-room-default-rtdb.firebaseio.com
rootPath      : pickle-meeting-room
```

앱을 처음 열면 이 노드 아래에 기본 회의실 6개가 한 번만 생성됩니다: 자유 대화방 💬 · 일정 조율방 📅 · 아이디어 방 💡 · 자료·링크 방 🗂️ · 맛집·여행 방 🍽️ · 공지·긴급 방 📌 여러 기기가 동시에 처음 열어도 `meta/seedClaim` 트랜잭션으로 한 번만 만들어지도록 처리했습니다.

### 규칙(보안) — 꼭 확인하세요

Firebase 콘솔에서 Realtime Database를 "테스트 모드"로 만들면 **30일 뒤 규칙이 만료**되어 읽기/쓰기가 막힙니다(이 프로젝트 기준 2026년 12월 말). 그 전에 콘솔 → Realtime Database → **규칙** 탭에 `database.rules.json` 내용을 붙여 넣으세요.

```json
{
  "rules": {
    "pickle-meeting-room": {
      ".read": true,
      ".write": true
    }
  }
}
```

- 이 앱은 로그인 없이 쓰는 공유 링크형 앱이라, 규칙을 열어 두면 **주소를 아는 사람은 누구나 읽고 쓸 수 있습니다.** 링크는 아는 사람에게만 공유하세요.
- 더 조이고 싶다면 Firebase **익명 인증**을 켜고 규칙을 `".read": "auth != null", ".write": "auth != null"`로 바꾸는 방법이 있습니다. (이 경우 `config.js`와 `store.js`에 인증 코드를 조금 추가해야 합니다.)
- `firebaseConfig`의 `apiKey`는 비밀번호가 아니라 프로젝트 식별자입니다. 보호는 위 규칙이 담당합니다.

---

## 4. 기능

### 회의실
- 기본 6개 방(자유 대화 · 일정 조율 · 아이디어 · 자료·링크 · 맛집·여행 · 공지·긴급) + `+ 새 회의실`로 추가, 상단 `⋯` 메뉴에서 이름·아이콘 변경 / 삭제(방의 채팅·메모·할 일·투표가 함께 삭제, 마지막 한 개는 삭제 불가).
- 방마다 안 읽은 메시지 점 표시, 방 목록에 마지막 메시지 미리보기.

### 실시간 채팅
- 입장할 때 정한 **피클 이름 + 이모지**로 말합니다. 이모지 24종 중 선택.
- 말풍선에 보낸 시각, 3분 이내 연속 메시지는 묶어서 표시, 날짜 구분선(오늘/날짜).
- 내 메시지는 오른쪽 초록 말풍선, 마우스를 올리면 `×`로 삭제.
- Enter 전송 / Shift+Enter 줄바꿈 (한글 조합 중 Enter는 전송되지 않음).
- 위로 스크롤한 상태에서 새 메시지가 오면 "새 메시지 ↓" 버튼.

### 공유 메모
- 방마다 하나의 공동 메모. 입력하면 0.7초 뒤 자동 저장(모두 함께 편집).
- 마지막 수정자·시간 표시, 글자 수 표시.
- 내가 입력 중일 때 다른 사람이 고치면 "최신 내용 불러오기" 안내가 뜹니다(내 입력을 덮어쓰지 않음).

### 할 일
- 할 일 추가 + **담당 피클** 지정, 완료 체크, 삭제.
- 진행률 바와 `완료 / 전체` 표시, 전체·진행 중·완료 필터.

### 투표
- 주제 + 선택지 2~6개로 투표 생성.
- 선택지를 누르면 즉시 투표(같은 항목을 다시 누르면 취소, 다른 항목을 누르면 변경).
- 실시간 득표 수·득표율·투표자 이름 표시.
- **투표 마감**(결과만 보기) → **재투표 열기**(기존 표 초기화 후 다시 받기), 삭제.

### 비주얼 회의실 무대 (움직이는 캐릭터 · 말풍선)
- 채팅 탭 위쪽의 2D 오피스 회의실(회의 테이블, 의자, 화이트보드, 창문, 화분, 협탁, 러그). PC·모바일 모두 배경이 잘리지 않도록 가운데를 기준으로 배치했습니다.
- **캐릭터 두 종류**: `🕹️ 도트 캐릭터` 8종(고양이 · 강아지 · 곰 · 토끼 · 여우 · 개구리 · 펭귄 · 병아리, 걷기 2프레임·좌우 방향·앉기)과 `🥒 피클 자음` 10종(ㄱ ㄴ ㄷ ㄹ ㅁ ㅂ ㅅ ㅇ ㅈ ㅎ) × 색상 8종. 입장 모달과 `내 프로필`에서 언제든 바꿀 수 있습니다.
- **실시간 이동**: 무대를 누르거나(모바일 탭) 무대에 포커스를 두고 방향키를 누르면 내 캐릭터가 그 자리로 걸어갑니다. 움직임은 접속 정보(`presence`)의 `x`·`y`·`facing`으로 0.4초 간격으로 공유되어 다른 기기에서도 바로 보입니다.
- **실시간 말풍선**: 채팅을 보내면 그 캐릭터 머리 위에 40자까지(넘으면 말줄임) 말풍선이 뜨고 캐릭터가 반응합니다. 다른 피클이 입력 중이면 `···` 말풍선이 보입니다.
- **리액션**: 채팅창 위 버튼 `👋 인사 · 💡 번뜩 · 👏 박수 · ☕ 휴식`을 누르면 모션과 이모지 말풍선이 함께 나가고, `🪑 앉기`로 앉았다 일어납니다. 한참 서 있으면 픽셀 캐릭터가 자연스럽게 앉습니다.
- **AI 동료 데모**: 무대 오른쪽 위 `AI 동료 데모 ON/OFF`. 혼자 들어왔을 때 `도트 비서`, `피클 ㄴ`, `피클 ㅁ` 세 동료가 돌아다니고 가끔 말을 겁니다. 실제 접속자가 있으면 자동으로 숨고, 이 동료들은 **화면에만 그려질 뿐 Firebase에는 아무것도 쓰지 않습니다.**
- 무대는 `접기`와 `크게`로 접거나 키울 수 있고, 선택은 이 브라우저에 기억됩니다.

### 접속 표시
- 방에 들어 있으면 상단에 접속 중인 피클 아바타가 쌓입니다. Firebase 모드에서는 창을 닫으면 `onDisconnect`로 자동 정리됩니다.

---

## 5. 데이터 구조 (Realtime Database)

```
pickle-meeting-room
├── meta/seedClaim                 # 기본 방 생성 잠금
├── rooms/{roomId}                 # name, emoji, caption, createdAt, createdBy
├── messages/{roomId}/{msgId}      # text, at, memberId, name, emoji
├── notes/{roomId}                 # text, at, memberId, name
├── todos/{roomId}/{todoId}        # text, done, assignee, createdAt, doneAt, memberId, name
├── polls/{roomId}/{pollId}        # topic, options{o1..o6}, votes{memberId: optionId},
│                                  # closed, createdAt, memberId, name
├── presence/{roomId}/{memberId}   # name, emoji, at,
│                                  # charType(pixel|pickle), charVariant, charColor,
│                                  # x, y(0~1000), facing(l|r), typing, typingAt, emote, emoteAt
└── members/{memberId}             # name, emoji, at
```

`config.js`의 `rootPath`를 바꾸면 이 최상위 노드 이름이 바뀝니다. 규칙의 노드 이름도 함께 맞춰 주세요.

---

## 6. GitHub Pages로 배포하기

```bash
git init
git add .
git commit -m "합동 비서실"
git branch -M main
git remote add origin https://github.com/<아이디>/pickle-meeting-room.git
git push -u origin main
```

그다음 저장소 → **Settings → Pages → Source: Deploy from a branch → `main` / `(root)` → Save**.
잠시 뒤 `https://<아이디>.github.io/pickle-meeting-room/` 에서 열립니다.

> Firebase 콘솔 → Authentication → Settings → **승인된 도메인**에 `<아이디>.github.io`를 추가하면 이후 익명 인증 등을 쓸 때 막히지 않습니다. (지금 구성은 인증을 쓰지 않아 필수는 아닙니다.)

---

## 7. 커스터마이즈

| 바꾸고 싶은 것 | 위치 |
| --- | --- |
| 기본 회의실 이름·아이콘 | `app.js` 상단 `DEFAULT_ROOMS` |
| 고를 수 있는 피클 이모지 | `app.js` 상단 `EMOJI_CHOICES` |
| 도트 캐릭터 · 자음 · 색상 · 데모 동료 | `stage.js` 상단 `PIXEL_VARIANTS` · `PICKLE_CONSONANTS` · `PICKLE_COLORS` · `DEMO_SPECS` |
| 회의실 아이콘 목록 | `app.js` 상단 `ROOM_PRESETS` |
| 색상·글꼴·간격 | `style.css` 상단 `:root` 변수 |
| Firebase 프로젝트/노드 | `config.js` |

---

## 8. 알려진 제한

- 무료 Spark 요금제: 동시 접속 100명, 저장 1GB, 월 전송 10GB 수준입니다(가족·지인 단위 사용에는 충분).
- 계정 구분이 없어 **누구나 모든 메시지를 삭제**할 수 있습니다. 필요한 경우 규칙과 인증을 추가하세요.
- 공유 메모는 마지막 저장이 이깁니다(동시 편집 충돌 시 최신 저장 우선). 충돌 시 화면에서 알려 줍니다.
- 시각은 각 기기의 시계를 사용합니다(서버 시각 아님). 기기 시계가 많이 틀어지면 순서가 어긋날 수 있습니다.
- 캐릭터 움직임은 위치만 주고받고, 그 사이는 각 기기가 부드럽게 이어 그립니다. 네트워크가 아주 느리면 상대 캐릭터가 조금 끊겨 보일 수 있습니다.
- AI 동료 데모는 접속자가 나 혼자일 때만 보입니다. 여럿이 있을 때는 실제 피클의 캐릭터만 무대에 섭니다.
