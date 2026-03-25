require('dotenv').config();
const path = require('path');
const {
  Client,
  GatewayIntentBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require('discord.js');
const { watchPairs, alertIntervalMs, maxAlertCount } = require('./config');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.DirectMessages,
  ],
});

const activeAlerts = new Map();
let alertSequence = 0;

function getPairKey(pair) {
  return `${pair.guildId}:${pair.userAId}:${pair.userBId}:${pair.voiceChannelId}`;
}

function getOtherUserId(pair, userId) {
  if (userId === pair.userAId) return pair.userBId;
  if (userId === pair.userBId) return pair.userAId;
  return null;
}

function isAFirst(state) {
  return state.initiatorUserId === state.pair.userAId;
}

function getAlertImagesForState(state) {
  return isAFirst(state)
    ? state.pair.alertImagesWhenAFirst
    : state.pair.alertImagesWhenBFirst;
}

function getAckImageForState(state) {
  return isAFirst(state)
    ? state.pair.ackImageWhenAFirst
    : state.pair.ackImageWhenBFirst;
}

function getAcknowledgeButton(alertId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`ack:${alertId}`)
      .setLabel('확인')
      .setStyle(ButtonStyle.Success)
  );
}

function getDisplayNames(state) {
  return {
    initiatorName: `<@${state.initiatorUserId}>`,
    recipientName: `<@${state.recipientUserId}>`,
  };
}

function getAlertMessage(state) {
  const { initiatorName, recipientName } = getDisplayNames(state);
  const messages = [
    `${initiatorName} 님이 ${recipientName} 님을 기다리고 있어요!`,
    `${initiatorName} 님이 ${recipientName} 님을 아직 기다리고 있어요!`,
    `${initiatorName} 님이 지쳐가요!`,
    `${initiatorName} 님이 기운이 없어 보여요!`,
    `${initiatorName} 님이 투덜대기 시작했어요!`,
    `${initiatorName} 님이 심통이 잔뜩 났어요!`,
    `${initiatorName} 님이 삐져 버렸어요!`,
  ];

  return messages[state.alertCount - 1] ?? messages[messages.length - 1];
}

function getAckNoticeToInitiator(state) {
  const { recipientName } = getDisplayNames(state);
  return `${recipientName} 님이 조금만 기다려 달래요!`;
}

async function getMember(guild, userId) {
  return guild.members.fetch(userId).catch(() => null);
}

async function getVoiceStateSummary(guild, pair) {
  const memberA = await getMember(guild, pair.userAId);
  const memberB = await getMember(guild, pair.userBId);

  const userAChannelId = memberA?.voice?.channelId ?? null;
  const userBChannelId = memberB?.voice?.channelId ?? null;

  return {
    userAChannelId,
    userBChannelId,
    userAInTargetChannel: userAChannelId === pair.voiceChannelId,
    userBInTargetChannel: userBChannelId === pair.voiceChannelId,
    bothInSameVoiceChannel: Boolean(
      userAChannelId && userBChannelId && userAChannelId === userBChannelId
    ),
  };
}

function stopAlert(alertId, reason) {
  const state = activeAlerts.get(alertId);
  if (!state) return;

  if (state.timeoutId) {
    clearTimeout(state.timeoutId);
  }

  activeAlerts.delete(alertId);
  console.log(`[STOP] ${alertId} reason=${reason}`);
}

function stopAlertsForPair(pair, reason) {
  const pairKey = getPairKey(pair);
  for (const [alertId, state] of activeAlerts.entries()) {
    if (state.pairKey === pairKey) {
      stopAlert(alertId, reason);
    }
  }
}

function buildAttachment(relativePath) {
  if (!relativePath) return null;
  const resolvedPath = path.resolve(__dirname, '..', relativePath);
  return new AttachmentBuilder(resolvedPath);
}

function getAttachmentForCount(state, count) {
  const imagePath = getAlertImagesForState(state)?.[count - 1];
  return buildAttachment(imagePath);
}

function getAckAttachment(state) {
  return buildAttachment(getAckImageForState(state));
}

async function shouldStopAlert(guild, state) {
  const voiceState = await getVoiceStateSummary(guild, state.pair);
  const initiatorChannelId =
    state.initiatorUserId === state.pair.userAId
      ? voiceState.userAChannelId
      : voiceState.userBChannelId;

  if (initiatorChannelId !== state.pair.voiceChannelId) {
    return 'initiator_left_target_channel';
  }

  if (voiceState.bothInSameVoiceChannel) {
    return 'same_voice_channel';
  }

  return null;
}

async function sendAlert(alertId) {
  const state = activeAlerts.get(alertId);
  if (!state) return;

  const guild = await client.guilds.fetch(state.pair.guildId).catch(() => null);
  if (!guild) {
    stopAlert(alertId, 'guild_not_found');
    return;
  }

  const stopReason = await shouldStopAlert(guild, state);
  if (stopReason) {
    stopAlert(alertId, stopReason);
    return;
  }

  if (state.alertCount >= maxAlertCount) {
    stopAlert(alertId, 'max_alert_count_reached');
    return;
  }

  const recipientUser = await client.users.fetch(state.recipientUserId).catch(() => null);
  if (!recipientUser) {
    stopAlert(alertId, 'recipient_not_found');
    return;
  }

  state.alertCount += 1;

  const payload = {
    content: getAlertMessage(state),
    components: [getAcknowledgeButton(alertId)],
  };

  const attachment = getAttachmentForCount(state, state.alertCount);
  if (attachment) {
    payload.files = [attachment];
  }

  await recipientUser.send(payload);
  console.log(`[ALERT] ${alertId} count=${state.alertCount}/${maxAlertCount}`);

  if (state.alertCount >= maxAlertCount) {
    stopAlert(alertId, 'completed_seven_alerts');
    return;
  }

  state.timeoutId = setTimeout(() => {
    sendAlert(alertId).catch((error) => {
      console.error('[ERROR] 반복 알림 전송 실패:', error);
      stopAlert(alertId, 'send_failure');
    });
  }, alertIntervalMs);
}

async function startAlert(pair, initiatorUserId) {
  const recipientUserId = getOtherUserId(pair, initiatorUserId);
  if (!recipientUserId) return;

  stopAlertsForPair(pair, 'replaced_by_new_alert');

  alertSequence += 1;
  const alertId = `a${alertSequence.toString(36)}`;

  activeAlerts.set(alertId, {
    alertId,
    pair,
    pairKey: getPairKey(pair),
    initiatorUserId,
    recipientUserId,
    alertCount: 0,
    timeoutId: null,
  });

  await sendAlert(alertId);
}

client.once('ready', () => {
  console.log(`[READY] ${client.user.tag} 로그인 완료`);
});

client.on('voiceStateUpdate', async (oldState, newState) => {
  try {
    const changedUserId = newState.member?.user?.id;
    const guildId = newState.guild?.id;
    if (!changedUserId || !guildId) return;

    const pair = watchPairs.find(
      (item) =>
        item.guildId === guildId &&
        (item.userAId === changedUserId || item.userBId === changedUserId)
    );
    if (!pair) return;

    const joinedTargetChannel =
      oldState.channelId !== pair.voiceChannelId &&
      newState.channelId === pair.voiceChannelId;

    const guild = newState.guild;

    if (joinedTargetChannel) {
      const voiceState = await getVoiceStateSummary(guild, pair);
      const otherUserId = getOtherUserId(pair, changedUserId);
      const otherInTargetChannel =
        otherUserId === pair.userAId
          ? voiceState.userAInTargetChannel
          : voiceState.userBInTargetChannel;

      if (!otherInTargetChannel) {
        await startAlert(pair, changedUserId);
        return;
      }

      stopAlertsForPair(pair, 'both_in_same_voice_channel');
      return;
    }

    const relevantEntries = [...activeAlerts.entries()].filter(
      ([, state]) => state.pairKey === getPairKey(pair)
    );

    if (relevantEntries.length === 0) return;

    const voiceState = await getVoiceStateSummary(guild, pair);

    if (voiceState.bothInSameVoiceChannel) {
      stopAlertsForPair(pair, 'same_voice_channel');
      return;
    }

    for (const [alertId, state] of relevantEntries) {
      const initiatorLeft =
        state.initiatorUserId === changedUserId &&
        oldState.channelId === pair.voiceChannelId &&
        newState.channelId !== pair.voiceChannelId;

      if (initiatorLeft) {
        stopAlert(alertId, 'initiator_left_target_channel');
      }
    }
  } catch (error) {
    console.error('[ERROR] voiceStateUpdate 처리 중 오류:', error);
  }
});

client.on('interactionCreate', async (interaction) => {
  try {
    if (!interaction.isButton()) return;
    if (!interaction.customId.startsWith('ack:')) return;

    const alertId = interaction.customId.slice(4);
    const state = activeAlerts.get(alertId);

    if (!state) {
      await interaction.reply({
        content: '이미 중단되었거나 만료된 알림입니다.',
        ephemeral: true,
      });
      return;
    }

    if (interaction.user.id !== state.recipientUserId) {
      await interaction.reply({
        content: '이 확인 버튼은 현재 알림 수신자만 누를 수 있습니다.',
        ephemeral: true,
      });
      return;
    }

    const initiatorUser = await client.users.fetch(state.initiatorUserId).catch(() => null);

    stopAlert(alertId, 'acknowledged_by_recipient');

    await interaction.update({
      content: '확인 처리되어 반복 알림을 중단했습니다.',
      components: [],
    });

    if (initiatorUser) {
      const ackPayload = {
        content: getAckNoticeToInitiator(state),
      };

      const ackAttachment = getAckAttachment(state);
      if (ackAttachment) {
        ackPayload.files = [ackAttachment];
      }

      await initiatorUser.send(ackPayload);
      console.log(`[ACK] ${alertId} acknowledged_by=${interaction.user.id}`);
    } else {
      console.log(`[ACK] ${alertId} acknowledged_by=${interaction.user.id} initiator_notify_failed`);
    }
  } catch (error) {
    console.error('[ERROR] interactionCreate 처리 중 오류:', error);

    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: '처리 중 오류가 발생했습니다.',
        ephemeral: true,
      });
    }
  }
});

client.login(process.env.DISCORD_BOT_TOKEN);
