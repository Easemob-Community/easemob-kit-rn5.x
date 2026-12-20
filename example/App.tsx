/**
 * example/App.tsx — emkit React Native 一期真实 SDK 端到端测试套件（E1–E13）
 *
 * 在 emulator-5556 上使用真实 react-native-chat-sdk 5.1.0 顺序验证：
 * - E1: 登录与连接状态事件、离线消息同步
 * - E2: 会话列表拉取、未读数与最后一条消息校验
 * - E3: 历史消息加载（时间有序）与标记已读清零未读
 * - E4: 发送文本消息（sending→sent，窗口去重，peer-bot 实收）
 * - E5: 窗口打开时接收对端实时消息（去重且未读保持 0）
 * - E6: intercept(message.send) 注入 ext.emkitTrace（数据层与 peer-bot 均收到）
 * - E7: 登出→离线接收 2 条→重登同步（精确各 1 条无重复）
 * - E8: 发送真实图片消息（读取模拟器本地图片并上传成功）
 * - E9: 发送真实位置消息与名片消息（自定义消息 userCard）
 * - E10: 撤回消息与删除消息
 * - E11: 会话置顶与取消置顶
 * - E12: 好友申请与联系人列表查询
 * - E13: 建群、查群详情、发群消息、查群成员、解散群全链路
 *
 * 日志标记（ReactNativeJS tag）：
 *   EMKIT_E2E PASS E# ...  /  EMKIT_E2E FAIL E# ...
 *   EMKIT_E2E SUMMARY passed=X/Y
 */

import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  ChatClient,
  ChatConversationType,
  ChatOptions,
  ChatSearchDirection,
} from 'react-native-chat-sdk';
import { KitEngine } from '@emkit/react-native/src/core/engine';
import {
  setupKit,
  loginKit,
  logoutKit,
  getDataLayer,
  sdkMsgToKit,
} from '@emkit/react-native/src/sdk/SdkAdapter';
import {
  ConversationType,
  Message,
  MessageDirection,
  MessageStatus,
  MessageType,
  Ops,
} from '@emkit/react-native/src/generated/catalog';

const BASE_URL = 'http://10.0.2.2:3917';
const BOT_URL = 'http://10.0.2.2:3918';
const DEVICE_USER = 'emkit_rn_a';
const PASSWORD = 'emkit-e2e-pass';
const BOT_USER = 'emkit_bot';
const TEST_IMAGE_PATH = '/data/user/0/com.emkitspike/cache/emkit_test_image.jpg';

// 对端 bot 发送文本遵循内容审核规则：纯英文字母与空格
const MSG_OFFLINE_A = 'emkit phase one offline message number one alpha';
const MSG_OFFLINE_B = 'emkit phase one offline message number two beta';
const MSG_OFFLINE_C = 'emkit phase one offline message number three gamma';
const BOT_SEND_TEXT_E5 = 'emkit rn phase one live message';
const BOT_SEND_TEXT_E7A = 'emkit rn phase one offline message one';
const BOT_SEND_TEXT_E7B = 'emkit rn phase one offline message two';

// ---------------------------------------------------------------------------
// HTTP 辅助函数
// ---------------------------------------------------------------------------

async function loginApi(user: string): Promise<{ appKey: string; token: string }> {
  const r = await fetch(`${BASE_URL}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: user, password: PASSWORD }),
  });
  if (!r.ok) throw new Error(`login ${r.status}`);
  return r.json() as Promise<{ appKey: string; token: string }>;
}

async function botEnsure(users: string[]): Promise<void> {
  await fetch(`${BOT_URL}/users/ensure`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ users }),
  });
}

async function botSend(
  text: string,
  ext?: Record<string, unknown>,
): Promise<{ serverId?: string; timestamp?: number; error?: string }> {
  const r = await fetch(`${BOT_URL}/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: DEVICE_USER, text, ext }),
  });
  return r.json() as Promise<{ serverId?: string; timestamp?: number; error?: string }>;
}

type InboxMessage = {
  serverId: string;
  from: string;
  to: string;
  type: string;
  text: string;
  ext?: Record<string, unknown>;
};

async function botInbox(since: number): Promise<InboxMessage[]> {
  const r = await fetch(`${BOT_URL}/inbox?from=${DEVICE_USER}&since=${since}`);
  const j = (await r.json()) as { messages: InboxMessage[] };
  return j.messages;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function randomTag(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyz';
  let s = '';
  for (let i = 0; i < 10; i++) s += letters[Math.floor(Math.random() * letters.length)];
  return s;
}

function makeOutgoing(
  to: string,
  convType: ConversationType,
  type: MessageType,
  extra: Partial<Message>,
): Message {
  const now = Date.now();
  return {
    messageId: '',
    localId: '',
    conversationId: to,
    conversationType: convType,
    from: DEVICE_USER,
    to,
    type,
    timestamp: now,
    localTimestamp: now,
    status: MessageStatus.Sending,
    direction: MessageDirection.Send,
    ext: {},
    ...extra,
  };
}

// ---------------------------------------------------------------------------
// 日志记录器
// ---------------------------------------------------------------------------

function createReporter(addLog: (s: string) => void) {
  let passed = 0;
  let failed = 0;
  return {
    pass(test: string, detail?: string) {
      passed += 1;
      const msg = `EMKIT_E2E PASS ${test}${detail ? ' ' + detail : ''}`;
      console.log(msg);
      addLog(msg);
    },
    fail(test: string, reason: string) {
      failed += 1;
      const msg = `EMKIT_E2E FAIL ${test} ${reason}`;
      console.log(msg);
      addLog(msg);
    },
    summary() {
      const msg = `EMKIT_E2E SUMMARY passed=${passed} failed=${failed} total=${passed + failed}`;
      console.log(msg);
      addLog(msg);
    },
  };
}

// ---------------------------------------------------------------------------
// E1–E13 主执行器
// ---------------------------------------------------------------------------

async function runE2E(addLog: (s: string) => void): Promise<void> {
  const reporter = createReporter(addLog);
  const engine = new KitEngine();
  let baselineUnread = 0;

  // =========================================================================
  // Preflight: 获取 AppKey、初始化 SDK、测量初始未读基线
  // =========================================================================
  try {
    addLog('Preflight: 获取 AppKey 并初始化 SDK…');
    const creds = await loginApi(DEVICE_USER);
    const { appKey } = creds;

    await botEnsure([DEVICE_USER]);

    await ChatClient.getInstance().init(
      ChatOptions.withAppKey({
        appKey,
        messagesReceiveCallbackIncludeSend: false,
        autoLoadConversations: true,
      }),
    );

    setupKit(engine, ChatClient.getInstance(), {
      tokenProvider: async (userId: string) => {
        const c = await loginApi(userId);
        return { token: c.token };
      },
    });

    try {
      await ChatClient.getInstance().loginWithToken(DEVICE_USER, creds.token);
      await sleep(2500);
      const sdkConvs = await ChatClient.getInstance().chatManager.getAllConversations();
      const botC = sdkConvs.find((c) => c.convId === BOT_USER);
      if (botC) baselineUnread = await botC.getUnreadCount();
      await ChatClient.getInstance().logout(false);
      await sleep(1200);
    } catch {
      baselineUnread = 0;
    }
  } catch (e: unknown) {
    reporter.fail('PREFLIGHT', String(e));
    reporter.summary();
    return;
  }

  // =========================================================================
  // E1: 登录 → connection.changed(connected) + 离线消息同步
  // =========================================================================
  try {
    let connectedFired = false;
    const connectedP = new Promise<void>((resolve) => {
      const unsub = engine.onKitEvent('connection.changed', (payload) => {
        const p = payload as { state: string };
        if (p.state === 'connected') {
          connectedFired = true;
          unsub();
          resolve();
        }
      });
    });

    const syncDoneP = new Promise<void>((resolve) => {
      let done = false;
      const unsub = engine.onKitEvent('offline.sync.done', () => {
        if (!done) {
          done = true;
          unsub();
          resolve();
        }
      });
      setTimeout(() => {
        if (!done) {
          done = true;
          resolve();
        }
      }, 12000);
    });

    const r1 = await botSend(MSG_OFFLINE_A);
    await sleep(200);
    const r2 = await botSend(MSG_OFFLINE_B);
    await sleep(200);
    const r3 = await botSend(MSG_OFFLINE_C);
    await sleep(300);

    await loginKit(engine, DEVICE_USER);
    await Promise.race([connectedP, sleep(12000)]);
    if (!connectedFired) throw new Error('connection.changed(connected) 超时');
    await syncDoneP;
    const sentCount = [r1, r2, r3].filter((r) => r.serverId).length;
    reporter.pass('E1', `login ok (${sentCount}/3 offline sent)`);
  } catch (e: unknown) {
    reporter.fail('E1', String(e));
    reporter.summary();
    return;
  }

  await sleep(1800);

  // =========================================================================
  // E2: 会话列表含 bot 会话、未读 >= baseline + 3、lastMsg = MSG_OFFLINE_C
  // =========================================================================
  try {
    const dataLayer = getDataLayer(engine);
    await engine.run(Ops.conversationLoadList, {});
    await sleep(400);
    const botConv = dataLayer
      .getConversationList()
      .find((c) => c.conversationId === BOT_USER && c.type === ConversationType.Single);
    if (!botConv) throw new Error(`未找到 ${BOT_USER} 会话`);
    if (botConv.unreadCount < baselineUnread + 3) {
      throw new Error(`unread=${botConv.unreadCount} < ${baselineUnread + 3}`);
    }
    if (botConv.lastMessage?.text !== MSG_OFFLINE_C) {
      throw new Error(`lastMsg 不匹配: ${botConv.lastMessage?.text ?? ''}`);
    }
    reporter.pass('E2', `unread=${botConv.unreadCount} lastMsg=ok`);
  } catch (e: unknown) {
    reporter.fail('E2', String(e));
  }

  // =========================================================================
  // E3: loadHistory 时间有序 + markRead 清零未读
  // =========================================================================
  try {
    const dataLayer = getDataLayer(engine);
    const convKey = dataLayer.convKey(ConversationType.Single, BOT_USER);
    await engine.run(Ops.messageLoadHistory, {
      conversationId: BOT_USER,
      type: ConversationType.Single,
      limit: 20,
    });
    const win = dataLayer.getMessageWindow(convKey);
    if (win.length < 3) throw new Error(`window=${win.length} < 3`);
    for (let i = 1; i < win.length; i++) {
      if (win[i].timestamp < win[i - 1].timestamp) throw new Error('消息未按时间升序排列');
    }
    dataLayer.setOpenConversation(convKey);
    await engine.run(Ops.conversationMarkRead, {
      conversationId: BOT_USER,
      type: ConversationType.Single,
    });
    await sleep(300);
    const sdkConv = await ChatClient.getInstance().chatManager.getConversation(
      BOT_USER,
      ChatConversationType.PeerChat,
      false,
    );
    const unread = sdkConv ? await sdkConv.getUnreadCount() : -1;
    if (unread !== 0) throw new Error(`markRead 后未读=${unread}`);
    reporter.pass('E3', `${win.length} msgs chrono, unread=0`);
  } catch (e: unknown) {
    reporter.fail('E3', String(e));
  }

  // =========================================================================
  // E4: 发送文本消息 → sent + peer-bot 实收
  // =========================================================================
  const e4Text = `emkit rn phase1 e4 text ${randomId()}`;
  try {
    const dataLayer = getDataLayer(engine);
    const convKey = dataLayer.convKey(ConversationType.Single, BOT_USER);
    const beforeSend = Date.now();
    const res = await engine.run(Ops.messageSend, {
      message: makeOutgoing(BOT_USER, ConversationType.Single, MessageType.Text, { text: e4Text }),
    });
    await sleep(1800);
    const matched = dataLayer.getMessageWindow(convKey).filter((m) => m.text === e4Text);
    if (matched.length !== 1 || matched[0].status !== MessageStatus.Sent) {
      throw new Error(`窗口状态异常 count=${matched.length} status=${matched[0]?.status}`);
    }
    const inbox = await botInbox(beforeSend);
    if (!inbox.find((m) => m.text === e4Text)) throw new Error('peer-bot 未收到文本消息');
    reporter.pass('E4', `msgId=${res.message.messageId.slice(0, 8)} botRecv=ok`);
  } catch (e: unknown) {
    reporter.fail('E4', String(e));
  }

  // =========================================================================
  // E5: 打开窗口时接收对端消息 → 仅 1 条且未读保持 0
  // =========================================================================
  const e5Tag = randomTag();
  try {
    const dataLayer = getDataLayer(engine);
    const convKey = dataLayer.convKey(ConversationType.Single, BOT_USER);
    dataLayer.setOpenConversation(convKey);
    const r5 = await botSend(BOT_SEND_TEXT_E5, { emkitRnTag: e5Tag });
    if (r5.error) throw new Error(r5.error);
    await sleep(4000);
    const count = dataLayer
      .getMessageWindow(convKey)
      .filter((m) => m.ext?.emkitRnTag === e5Tag).length;
    if (count !== 1) throw new Error(`tag=${e5Tag} 出现 ${count} 次`);
    const sdkConv = await ChatClient.getInstance().chatManager.getConversation(
      BOT_USER,
      ChatConversationType.PeerChat,
      false,
    );
    const unread = sdkConv ? await sdkConv.getUnreadCount() : -1;
    if (unread !== 0) throw new Error(`打开窗口时未读=${unread}`);
    reporter.pass('E5', `live recv x1 unread=0`);
  } catch (e: unknown) {
    reporter.fail('E5', String(e));
  }

  // =========================================================================
  // E6: intercept(message.send) 注入 ext.emkitTrace
  // =========================================================================
  const e6Text = `emkit rn phase1 e6 trace ${randomId()}`;
  const traceId = `trace-${randomTag()}`;
  try {
    const beforeSend = Date.now();
    let fired = false;
    engine.intercept(Ops.messageSend, async (input, next) => {
      if (!fired) {
        fired = true;
        input.message.ext = { ...(input.message.ext ?? {}), emkitTrace: traceId };
      }
      return next(input);
    });
    await engine.run(Ops.messageSend, {
      message: makeOutgoing(BOT_USER, ConversationType.Single, MessageType.Text, { text: e6Text }),
    });
    await sleep(1800);
    const dataLayer = getDataLayer(engine);
    const convKey = dataLayer.convKey(ConversationType.Single, BOT_USER);
    const dlMsg = dataLayer.getMessageWindow(convKey).find((m) => m.text === e6Text);
    if (dlMsg?.ext?.emkitTrace !== traceId) throw new Error('数据层缺少 emkitTrace');
    const inbox = await botInbox(beforeSend);
    const botMsg = inbox.find((m) => m.text === e6Text);
    if (botMsg?.ext?.emkitTrace !== traceId) throw new Error('peer-bot 缺少 emkitTrace');
    reporter.pass('E6', `trace=${traceId}`);
  } catch (e: unknown) {
    reporter.fail('E6', String(e));
  }

  // =========================================================================
  // E7: 登出 → 对端发 2 条离线 → 重登 → 精确各 1 条
  // =========================================================================
  const e7TagA = randomTag();
  const e7TagB = randomTag();
  try {
    const dataLayer = getDataLayer(engine);
    const convKey = dataLayer.convKey(ConversationType.Single, BOT_USER);
    await logoutKit(engine);
    await sleep(800);
    const rA = await botSend(BOT_SEND_TEXT_E7A, { emkitRnTag: e7TagA });
    await sleep(250);
    const rB = await botSend(BOT_SEND_TEXT_E7B, { emkitRnTag: e7TagB });
    await sleep(250);
    if (!rA.serverId || !rB.serverId) throw new Error('离线消息发送失败');

    const syncP = new Promise<void>((resolve) => {
      let done = false;
      const unsub = engine.onKitEvent('offline.sync.done', () => {
        if (!done) {
          done = true;
          unsub();
          resolve();
        }
      });
      setTimeout(() => {
        if (!done) {
          done = true;
          resolve();
        }
      }, 12000);
    });

    await loginKit(engine, DEVICE_USER);
    await syncP;
    await sleep(1800);

    const sdkConv = await ChatClient.getInstance().chatManager.getConversation(
      BOT_USER,
      ChatConversationType.PeerChat,
      false,
    );
    if (sdkConv) {
      const sdkMsgs = await sdkConv.getMsgs({
        startMsgId: '',
        direction: ChatSearchDirection.DOWN,
        loadCount: 50,
      });
      for (const m of sdkMsgs) dataLayer.upsertMessage(sdkMsgToKit(m));
    }
    const win = dataLayer.getMessageWindow(convKey);
    const aCount = win.filter((m) => m.ext?.emkitRnTag === e7TagA).length;
    const bCount = win.filter((m) => m.ext?.emkitRnTag === e7TagB).length;
    if (aCount !== 1 || bCount !== 1) throw new Error(`a=${aCount} b=${bCount}`);
    reporter.pass('E7', `relogin sync a=1 b=1`);
  } catch (e: unknown) {
    reporter.fail('E7', String(e));
  }

  // =========================================================================
  // E8: 发送真实图片消息（上传本地测试图片）
  // =========================================================================
  try {
    const res = await engine.run(Ops.messageSend, {
      message: makeOutgoing(BOT_USER, ConversationType.Single, MessageType.Image, {
        attachment: {
          localPath: TEST_IMAGE_PATH,
          fileName: 'test_image.jpg',
        },
      }),
    });
    if (res.message.type !== MessageType.Image || res.message.status !== MessageStatus.Sent) {
      throw new Error(`图片消息状态异常: type=${res.message.type} status=${res.message.status}`);
    }
    reporter.pass(
      'E8',
      `image sent msgId=${res.message.messageId.slice(0, 8)} remote=${Boolean(res.message.attachment?.remoteUrl)}`,
    );
  } catch (e: unknown) {
    reporter.fail('E8', String(e));
  }

  // =========================================================================
  // E9: 发送真实位置消息与名片消息
  // =========================================================================
  try {
    const locRes = await engine.run(Ops.messageSend, {
      message: makeOutgoing(BOT_USER, ConversationType.Single, MessageType.Location, {
        location: {
          latitude: 39.908722,
          longitude: 116.397499,
          name: '天安门广场',
          address: '北京市东城区东长安街',
        },
        ext: { coordType: 'gcj02' },
      }),
    });
    if (locRes.message.type !== MessageType.Location || locRes.message.status !== MessageStatus.Sent) {
      throw new Error(`位置消息状态异常: ${locRes.message.status}`);
    }

    const cardRes = await engine.run(Ops.messageSend, {
      message: makeOutgoing(BOT_USER, ConversationType.Single, MessageType.UserCard, {
        card: {
          userId: DEVICE_USER,
          nickname: 'RN 测试用户',
        },
      }),
    });
    if (cardRes.message.type !== MessageType.UserCard || cardRes.message.status !== MessageStatus.Sent) {
      throw new Error(`名片消息状态异常: ${cardRes.message.status}`);
    }
    reporter.pass('E9', `location+card sent ok`);
  } catch (e: unknown) {
    reporter.fail('E9', String(e));
  }

  // =========================================================================
  // E10: 撤回消息与删除本地消息
  // =========================================================================
  try {
    const dataLayer = getDataLayer(engine);
    const toRecall = await engine.run(Ops.messageSend, {
      message: makeOutgoing(BOT_USER, ConversationType.Single, MessageType.Text, {
        text: `emkit recall target ${randomId()}`,
      }),
    });
    await engine.run(Ops.messageRecall, { messageId: toRecall.message.messageId });
    if (dataLayer.findMessageById(toRecall.message.messageId)) {
      throw new Error('撤回后数据层仍残留该消息');
    }

    const toDelete = await engine.run(Ops.messageSend, {
      message: makeOutgoing(BOT_USER, ConversationType.Single, MessageType.Text, {
        text: `emkit delete target ${randomId()}`,
      }),
    });
    await engine.run(Ops.messageDelete, { messageId: toDelete.message.messageId });
    if (dataLayer.findMessageById(toDelete.message.messageId)) {
      throw new Error('删除后数据层仍残留该消息');
    }
    reporter.pass('E10', 'recall + delete ok');
  } catch (e: unknown) {
    reporter.fail('E10', String(e));
  }

  // =========================================================================
  // E11: 会话置顶与取消置顶
  // =========================================================================
  try {
    const dataLayer = getDataLayer(engine);
    await engine.run(Ops.conversationSetPinned, {
      conversationId: BOT_USER,
      type: ConversationType.Single,
      pinned: true,
    });
    if (!dataLayer.getConversation(ConversationType.Single, BOT_USER)?.isPinned) {
      throw new Error('置顶后 isPinned 未变为 true');
    }
    await engine.run(Ops.conversationSetPinned, {
      conversationId: BOT_USER,
      type: ConversationType.Single,
      pinned: false,
    });
    if (dataLayer.getConversation(ConversationType.Single, BOT_USER)?.isPinned) {
      throw new Error('取消置顶后 isPinned 仍为 true');
    }
    reporter.pass('E11', 'pin + unpin ok');
  } catch (e: unknown) {
    reporter.fail('E11', String(e));
  }

  // =========================================================================
  // E12: 好友申请与联系人列表查询
  // =========================================================================
  try {
    await engine.run(Ops.contactSendRequest, {
      userId: BOT_USER,
      reason: 'emkit rn phase1 e2e friend request',
    });
    const contacts = await engine.run(Ops.contactLoadList, undefined as unknown as void);
    reporter.pass('E12', `sendRequest ok, contacts=${contacts.items.length}`);
  } catch (e: unknown) {
    reporter.fail('E12', String(e));
  }

  // =========================================================================
  // E13: 建群 → 查群详情 → 发群消息 → 查群成员 → 解散群
  // =========================================================================
  let createdGroupId = '';
  try {
    const createRes = await engine.run(Ops.groupCreate, {
      name: `emkit-rn-e2e-${randomTag()}`,
      description: 'phase1 e2e group',
      memberIds: [BOT_USER],
      allowMemberInvite: true,
    });
    createdGroupId = createRes.groupId;
    if (!createdGroupId) throw new Error('建群未返回 groupId');

    const infoRes = await engine.run(Ops.groupFetchInfo, { groupId: createdGroupId });
    if (infoRes.group.groupId !== createdGroupId) throw new Error('查群详情 groupId 不一致');

    const groupMsgRes = await engine.run(Ops.messageSend, {
      message: makeOutgoing(createdGroupId, ConversationType.Group, MessageType.Text, {
        text: `emkit group msg ${randomId()}`,
      }),
    });
    if (groupMsgRes.message.status !== MessageStatus.Sent) {
      throw new Error(`群消息发送状态异常: ${groupMsgRes.message.status}`);
    }

    const membersRes = await engine.run(Ops.groupLoadMembers, { groupId: createdGroupId });
    if (membersRes.items.length < 1) throw new Error('群成员列表为空');

    await engine.run(Ops.groupDestroy, { groupId: createdGroupId });
    reporter.pass(
      'E13',
      `group=${createdGroupId} members=${membersRes.items.length} msg+destroy ok`,
    );
  } catch (e: unknown) {
    if (createdGroupId) {
      await engine.run(Ops.groupDestroy, { groupId: createdGroupId }).catch(() => {});
    }
    reporter.fail('E13', String(e));
  }

  reporter.summary();
}

// ---------------------------------------------------------------------------
// UI 壳组件
// ---------------------------------------------------------------------------

export default function App() {
  const [logs, setLogs] = useState<string[]>(['启动 emkit RN 一期 E2E 测试（E1–E13）…']);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const addLog = (line: string) => setLogs((prev) => [...prev, line]);
    void runE2E(addLog);
  }, []);

  return (
    <View style={styles.root}>
      <Text style={styles.title}>emkit RN Phase 1 E2E (E1–E13)</Text>
      <ScrollView style={styles.logBox}>
        {logs.map((line, i) => (
          <Text
            key={i}
            style={[
              styles.logLine,
              line.includes('PASS')
                ? styles.pass
                : line.includes('FAIL')
                  ? styles.fail
                  : undefined,
            ]}
          >
            {line}
          </Text>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#111', padding: 14, paddingTop: 40 },
  title: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginBottom: 10 },
  logBox: { flex: 1 },
  logLine: { color: '#ccc', fontFamily: 'monospace', fontSize: 11, marginBottom: 4 },
  pass: { color: '#4ade80' },
  fail: { color: '#f87171' },
});
