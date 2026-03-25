# discord-voice-alert-bot

같은 서버 안의 특정 사용자 A와 B를 한 쌍으로 묶고, 둘 중 **누가 먼저 지정 음성 채널 X에 들어와 있느냐**에 따라 반대편에게 반복 DM 알림을 보내는 디스코드 봇입니다.

## 현재 동작

- A / B / X는 모두 같은 서버(`guildId`) 기준으로 관리
- A가 먼저 X에 들어와 있으면 B에게 알림 전송
- B가 먼저 X에 들어와 있으면 A에게 알림 전송
- 즉, **먼저 들어온 사람 = 발신 기준**, **나중에 아직 안 들어온 사람 = 수신 대상**
- 알림은 즉시 1회 전송 후 5분마다 반복
- 총 7회 전송 기준: **0, 5, 10, 15, 20, 25, 30분**
- 각 방향마다 서로 다른 사진 세트를 사용 가능
- 수신자가 `확인` 버튼을 누르면 반복 알림이 중단되고, 먼저 들어와 있던 사람에게 ACK DM이 해당 방향 전용 사진과 함께 전송됨

## 방향별 이미지 규칙

### 1) A가 먼저 들어왔을 때
- B에게 보내는 반복 알림: `alertImagesWhenAFirst`
- A에게 보내는 ACK: `ackImageWhenAFirst`

### 2) B가 먼저 들어왔을 때
- A에게 보내는 반복 알림: `alertImagesWhenBFirst`
- B에게 보내는 ACK: `ackImageWhenBFirst`

## 알림 중단 조건

1. **먼저 들어와 있던 특정인**이 대상 음성 채널 X에서 나가면 자동 중단
2. A와 B가 같은 음성 채널에 있게 되면 자동 중단
3. 현재 알림 수신자가 DM에 포함된 `확인` 버튼을 누르면 수동 중단
4. 7번 사진까지 모두 전송되면 자동 중단

## 확인(ACK) 동작

- 현재 알림 수신자가 DM의 `확인` 버튼을 클릭하면:
  1. 진행 중이던 반복 알림 중단
  2. 확인 사실을 **먼저 들어와 있던 사람**에게 DM으로 전달
  3. 해당 방향의 ACK 전용 사진이 있으면 함께 첨부

## 구조

- `src/config.js`: A/B/X/guild 하드코딩 설정 + 방향별 알림/ACK 이미지 경로
- `src/index.js`: 대칭 알림 로직, 반복 알림, 버튼 처리, ACK 응답 전송, 첨부 파일 전송
- `.env.example`: 봇 토큰 예시

## 설정

1. `.env.example` 파일을 복사해서 `.env` 파일 생성
2. `.env`에 봇 토큰 입력
3. `src/config.js`에서 아래 값 입력
   - `guildId`: A, B, X가 속한 서버 ID
   - `userAId`: 사용자 A ID
   - `userBId`: 사용자 B ID
   - `voiceChannelId`: 감시할 음성 채널 X
   - `alertImagesWhenAFirst`: A가 먼저 들어왔을 때 사용할 7장의 알림 이미지
   - `ackImageWhenAFirst`: A가 먼저 들어왔을 때 ACK 이미지
   - `alertImagesWhenBFirst`: B가 먼저 들어왔을 때 사용할 7장의 알림 이미지
   - `ackImageWhenBFirst`: B가 먼저 들어왔을 때 ACK 이미지

예시:

```js
{
  guildId: 'GUILD_ID',
  userAId: 'A_USER_ID',
  userBId: 'B_USER_ID',
  voiceChannelId: 'X_CHANNEL_ID',
  alertImagesWhenAFirst: [
    'assets/alert-01.png',
    'assets/alert-02.png',
    'assets/alert-03.png',
    'assets/alert-04.png',
    'assets/alert-05.png',
    'assets/alert-06.png',
    'assets/alert-07.png',
  ],
  ackImageWhenAFirst: 'assets/ack.png',
  alertImagesWhenBFirst: [
    'assets/reverse-alert-01.png',
    'assets/reverse-alert-02.png',
    'assets/reverse-alert-03.png',
    'assets/reverse-alert-04.png',
    'assets/reverse-alert-05.png',
    'assets/reverse-alert-06.png',
    'assets/reverse-alert-07.png',
  ],
  ackImageWhenBFirst: 'assets/reverse-ack.png',
}
```

경로는 프로젝트 루트 기준 상대경로입니다.

## 실행

```bash
npm install
npm start
```

## 주의

- 봇에 `GuildVoiceStates` 인텐트가 필요합니다.
- A 또는 B가 봇 DM을 차단한 경우 DM 전송이 실패할 수 있습니다.
- 현재는 DB 없이 하드코딩 기반입니다.
- 반복 알림 상태는 메모리에만 저장되므로 봇이 재시작되면 진행 중인 알림은 초기화됩니다.
- 해당 방향 이미지가 부족하면 없는 회차는 사진 없이 메시지만 전송됩니다.
- 해당 방향 ACK 이미지가 없으면 ACK는 텍스트만 전송됩니다.
