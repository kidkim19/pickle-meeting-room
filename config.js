/* ==========================================================================
   합동 비서실 — 설정(config.js)
   --------------------------------------------------------------------------
   여기만 채우면 실시간 모드로 바뀝니다. 비워 두면 데모 모드(localStorage)로
   동작하므로, 설정 없이도 화면과 기능을 그대로 확인할 수 있습니다.

   [사용법]
   1) https://console.firebase.google.com 에서 프로젝트를 만듭니다.
   2) 빌드 > Realtime Database 를 만들고(지역: asia-southeast1 권장) 규칙을 넣습니다.
   3) 프로젝트 설정 > 내 앱 > 웹 앱 추가 후 나오는 firebaseConfig 를 아래에 붙여넣습니다.
   4) 아래 firebaseConfig 의 null 을 지우고 객체를 넣으면 끝입니다.

   [예시]
   window.PICKLE_CONFIG = {
     rootPath: 'pickle-meeting-room',
     firebaseConfig: {
       apiKey: 'AIza...',
       authDomain: 'my-office.firebaseapp.com',
       databaseURL: 'https://my-office-default-rtdb.asia-southeast1.firebasedatabase.app',
       projectId: 'my-office',
       storageBucket: 'my-office.appspot.com',
       messagingSenderId: '1234567890',
       appId: '1:1234567890:web:abcdef'
     }
   };

   * firebaseConfig 의 apiKey 는 비밀번호가 아니라 프로젝트 식별자입니다.
     실제 보호는 Realtime Database 규칙이 담당하므로, 규칙을 반드시 함께 설정하세요.
     (database.rules.json 참고)
   * rootPath 를 바꾸면 규칙의 노드 이름도 같게 맞춰야 합니다.
   ========================================================================== */
window.PICKLE_CONFIG = {
  rootPath: 'pickle-meeting-room',
  firebaseConfig: {
    apiKey: 'AIzaSyAAlVpGn5pCxRfw3vva25A0fk53D_GBAKM',
    authDomain: 'pickle-meeting-room.firebaseapp.com',
    databaseURL: 'https://pickle-meeting-room-default-rtdb.firebaseio.com',
    projectId: 'pickle-meeting-room',
    storageBucket: 'pickle-meeting-room.firebasestorage.app',
    messagingSenderId: '157509367816',
    appId: '1:157509367816:web:7e25e1d409236015e479bd'
  }
};
