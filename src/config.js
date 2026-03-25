module.exports = {
  watchPairs: [
    {
      guildId: '1339305722890162236', // A, B, X가 속한 같은 서버 ID
      userAId: '687869198327742464',
      userBId: '313593438602002432',
      voiceChannelId: '1339305723645005827', // 감시할 음성 채널 X

      // A가 먼저 들어왔을 때 사용할 알림 이미지 7장
      alertImagesWhenAFirst: [
        'assets/alert-01.png',
        'assets/alert-02.png',
        'assets/alert-03.png',
        'assets/alert-04.png',
        'assets/alert-05.png',
        'assets/alert-06.png',
        'assets/alert-07.png',
      ],

      // A가 먼저 들어왔을 때 ACK 이미지
      ackImageWhenAFirst: 'assets/ack.png',

      // B가 먼저 들어왔을 때 사용할 알림 이미지 7장
      alertImagesWhenBFirst: [
        'assets/reverse-alert-01.png',
        'assets/reverse-alert-02.png',
        'assets/reverse-alert-03.png',
        'assets/reverse-alert-04.png',
        'assets/reverse-alert-05.png',
        'assets/reverse-alert-06.png',
        'assets/reverse-alert-07.png',
      ],

      // B가 먼저 들어왔을 때 ACK 이미지
      ackImageWhenBFirst: 'assets/reverse-ack.png',
    },
  ],

  // 최초 1회 전송 후 5분마다 반복
  alertIntervalMs: 5 * 60 * 1000,

  // 총 7회 전송: 0, 5, 10, 15, 20, 25, 30분
  maxAlertCount: 7,
};
