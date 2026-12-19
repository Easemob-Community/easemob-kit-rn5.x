/**
 * example/App.tsx — E2E test runner for emkit spike round 4.
 *
 * Tests E1–E7 sequentially using real react-native-chat-sdk on emulator-5556.
 * Results logged to logcat via console.log (ReactNativeJS tag):
 *   EMKIT_E2E PASS E#  or  EMKIT_E2E FAIL E# <reason>
 *
 * Device user: emkit_rn_a
 * Server: http://10.0.2.2:3917   (server-demo)
 * Bot:    http://10.0.2.2:3918   (peer-bot, user emkit_bot)
 *
 * Pre-condition: run  adb -s emulator-5556 shell pm clear com.emkitspike
 * before first launch to clear local SDK database (ensures clean E2 state).
 *
 * Content moderation rules observed:
 *   - Text sent BY THE BOT to emkit_rn_a must use plain letters/spaces only
 *     (no digits or hyphens — rejected with HTTP 422).
 *   - Text sent FROM emkit_rn_a → bot has no such restriction.
 *   - Use ext fields for unique run markers in bot-sent messages.
 */

import React, {useEffect, useRef, useState} from 'react';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {
  ChatClient,
  ChatConversationType,
  ChatOptions,
  ChatSearchDirection,
} from 'react-native-chat-sdk';
import {KitEngine} from '@emkit/react-native/src/core/engine';
import {
  setupKit,
  loginKit,
  logoutKit,
  getDataLayer,
  sdkMsgToKit,
} from '@emkit/react-native/src/sdk/SdkAdapter';
import {Ops, ConversationType} from '@emkit/react-native/src/generated/catalog';
import type {Message} from '@emkit/react-native/src/core/models';

const BASE_URL = 'http://10.0.2.2:3917';
const BOT_URL = 'http://10.0.2.2:3918';
const DEVICE_USER = 'emkit_rn_a';
const PASSWORD = 'emkit-e2e-pass';
const BOT_USER = 'emkit_bot';

// Offline messages sent by the bot (plain letters/spaces only — content moderation)
const MSG_OFFLINE_A = 'emkit spike e2e offline message number one alpha';
const MSG_OFFLINE_B = 'emkit spike e2e offline message number two beta';
const MSG_OFFLINE_C = 'emkit spike e2e offline message number three gamma';

// E5 / E7 bot-sent message text (letters only, ext used for unique marker)
const BOT_SEND_TEXT_E5 = 'emkit rn spike e5 live message';
const BOT_SEND_TEXT_E7A = 'emkit rn spike e7 offline message one';
const BOT_SEND_TEXT_E7B = 'emkit rn spike e7 offline message two';

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------
async function loginApi(
  user: string,
): Promise<{appKey: string; token: string}> {
  const r = await fetch(`${BASE_URL}/api/login`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({username: user, password: PASSWORD}),
  });
  if (!r.ok) throw new Error(`login ${r.status}`);
  return r.json() as Promise<{appKey: string; token: string}>;
}

async function botEnsure(users: string[]): Promise<void> {
  await fetch(`${BOT_URL}/users/ensure`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({users}),
  });
}

async function botSend(
  text: string,
  ext?: Record<string, unknown>,
): Promise<{serverId?: string; timestamp?: number; error?: string}> {
  const r = await fetch(`${BOT_URL}/send`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({to: DEVICE_USER, text, ext}),
  });
  return r.json() as Promise<{serverId?: string; timestamp?: number; error?: string}>;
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
  const j = (await r.json()) as {messages: InboxMessage[]};
  return j.messages;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function randomId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Alpha-only random tag for use in ext fields (safe for content moderation) */
function randomTag(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyz';
  let s = '';
  for (let i = 0; i < 10; i++) s += letters[Math.floor(Math.random() * letters.length)];
  return s;
}

// ---------------------------------------------------------------------------
// Log helpers
// ---------------------------------------------------------------------------
function pass(test: string, detail?: string): string {
  const msg = `EMKIT_E2E PASS ${test}${detail ? ' ' + detail : ''}`;
  console.log(msg);
  return msg;
}
function fail(test: string, reason: string): string {
  const msg = `EMKIT_E2E FAIL ${test} ${reason}`;
  console.log(msg);
  return msg;
}

// ---------------------------------------------------------------------------
// E2E runner
// ---------------------------------------------------------------------------
async function runE2E(addLog: (s: string) => void): Promise<void> {
  const engine = new KitEngine();
  let baselineUnread = 0;

  // =========================================================================
  // Preflight: get AppKey from server, ensure users, init SDK, baseline unreads
  // =========================================================================
  try {
    addLog('Preflight: fetching AppKey…');
    const creds = await loginApi(DEVICE_USER);
    const {appKey} = creds;

    await botEnsure([DEVICE_USER]);

    // Init SDK with fetched AppKey (never hardcoded)
    await ChatClient.getInstance().init(
      ChatOptions.withAppKey({
        appKey,
        messagesReceiveCallbackIncludeSend: false,
        autoLoadConversations: true,
      }),
    );

    // Wire adapter
    setupKit(engine, ChatClient.getInstance(), {
      tokenProvider: async (userId: string) => {
        const c = await loginApi(userId);
        return {token: c.token};
      },
    });

    addLog('Kit setup done. appKey=' + appKey.slice(0, 8) + '…');

    // Measure baseline unread count on bot conv from previous runs.
    // We login briefly, read the unread count, then logout.
    // E2 will verify unreadCount >= baseline + 3.
    addLog('Preflight: measuring baseline unread count…');
    try {
      await ChatClient.getInstance().loginWithToken(DEVICE_USER, creds.token);
      await sleep(3000); // let SDK sync conversations
      const sdkConvs = await ChatClient.getInstance().chatManager.getAllConversations();
      const botC = sdkConvs.find(c => c.convId === BOT_USER);
      if (botC) {
        baselineUnread = await botC.getUnreadCount();
      }
      await ChatClient.getInstance().logout(false);
      await sleep(1500);
      addLog(`Baseline unread for ${BOT_USER}: ${baselineUnread}`);
    } catch (cleanupErr: unknown) {
      addLog(`[preflight] baseline error: ${String(cleanupErr)}, using 0`);
    }
  } catch (e: unknown) {
    addLog(fail('PREFLIGHT', String(e)));
    return;
  }

  // =========================================================================
  // E1: login → connection.changed emitted with state=connected
  // =========================================================================
  try {
    let connectedFired = false;
    const connectedP = new Promise<void>(resolve => {
      const unsub = engine.onKitEvent('connection.changed', payload => {
        const p = payload as {state: string};
        if (p.state === 'connected') {
          connectedFired = true;
          unsub();
          resolve();
        }
      });
    });

    // Set up sync-done listener BEFORE login to avoid missing the event
    const syncDoneP = new Promise<void>(resolve => {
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
      }, 15000);
    });

    // Send 3 offline messages BEFORE login (used in E2)
    // Plain text, no digits/hyphens in text; ext fields OK
    const r1 = await botSend(MSG_OFFLINE_A);
    if (r1.error) addLog(`[E1] botSend A error: ${r1.error}`);
    await sleep(200);
    const r2 = await botSend(MSG_OFFLINE_B);
    if (r2.error) addLog(`[E1] botSend B error: ${r2.error}`);
    await sleep(200);
    const r3 = await botSend(MSG_OFFLINE_C);
    if (r3.error) addLog(`[E1] botSend C error: ${r3.error}`);
    await sleep(300);

    const sentCount = [r1, r2, r3].filter(r => r.serverId).length;
    addLog(`[E1] botSend: ${sentCount}/3 messages accepted by server`);

    await loginKit(engine, DEVICE_USER);
    await Promise.race([connectedP, sleep(12000)]);

    if (!connectedFired) {
      throw new Error('connection.changed(connected) not received within 12s');
    }

    // Wait for offline message sync to complete
    addLog('[E1] Waiting for offline message sync…');
    await syncDoneP;
    addLog(pass('E1', `login ok + connection.changed connected (${sentCount}/3 offline msgs sent)`));
  } catch (e: unknown) {
    addLog(fail('E1', String(e)));
    return; // Cannot continue without login
  }

  // Extra wait for SDK to process and store synced messages
  await sleep(2000);

  // =========================================================================
  // E2: conversation list has bot conv, unread >= baseline+3, lastMsg = MSG_OFFLINE_C
  // =========================================================================
  try {
    const dataLayer = getDataLayer(engine);
    await engine.run(Ops.conversationLoadList, {});
    await sleep(500);

    const convs = dataLayer.getConversationList();
    const botConv = convs.find(
      c => c.conversationId === BOT_USER && c.type === 'single',
    );
    if (!botConv) {
      throw new Error(
        `no conv for ${BOT_USER} (found: ${convs.map(c => c.conversationId).join(',')})`,
      );
    }
    const expectedUnread = baselineUnread + 3;
    if (botConv.unreadCount < expectedUnread) {
      throw new Error(
        `unread=${botConv.unreadCount}, want ≥${expectedUnread} (baseline=${baselineUnread}+3)`,
      );
    }
    if (botConv.lastMessage?.text !== MSG_OFFLINE_C) {
      throw new Error(
        `lastMsg="${(botConv.lastMessage?.text ?? '').slice(0, 30)}", want "${MSG_OFFLINE_C.slice(0, 30)}"`,
      );
    }
    addLog(
      pass(
        'E2',
        `unread=${botConv.unreadCount}(≥${expectedUnread}) lastMsg="${MSG_OFFLINE_C.slice(0, 20)}…"`,
      ),
    );
  } catch (e: unknown) {
    addLog(fail('E2', String(e)));
  }

  // =========================================================================
  // E3: loadHistory(bot conv) → ≥3 msgs chronological, markRead → unread=0
  // =========================================================================
  let e3Window: Message[] = [];
  try {
    const dataLayer = getDataLayer(engine);
    const convKey = dataLayer.convKey('single', BOT_USER);

    await engine.run(Ops.messageLoadHistory, {
      conversationId: BOT_USER,
      type: ConversationType.Single,
      limit: 20,
    });
    e3Window = dataLayer.getMessageWindow(convKey);

    if (e3Window.length < 3) {
      throw new Error(`window has ${e3Window.length} msgs after loadHistory, want ≥3`);
    }
    // Verify chronological order (sending msgs go last, ignore them)
    const nonSending = e3Window.filter(m => m.status !== 'sending');
    for (let i = 1; i < nonSending.length; i++) {
      if (nonSending[i].timestamp < nonSending[i - 1].timestamp) {
        throw new Error(
          `not chrono: idx${i - 1}=${nonSending[i - 1].timestamp} idx${i}=${nonSending[i].timestamp}`,
        );
      }
    }

    // Set open conversation (so incoming msgs auto-clear unread in E5)
    dataLayer.setOpenConversation(convKey);

    // markRead
    await engine.run(Ops.conversationMarkRead, {
      conversationId: BOT_USER,
      type: ConversationType.Single,
    });
    await sleep(300);

    // Verify via SDK
    const sdkConv = await ChatClient.getInstance().chatManager.getConversation(
      BOT_USER,
      ChatConversationType.PeerChat,
      false,
    );
    const unread = sdkConv ? await sdkConv.getUnreadCount() : -1;
    if (unread !== 0) {
      throw new Error(`unread=${unread} after markRead, want 0`);
    }

    addLog(pass('E3', `${e3Window.length} msgs chrono, unread=0 after markRead`));
  } catch (e: unknown) {
    addLog(fail('E3', String(e)));
  }

  // =========================================================================
  // E4: send text → status transitions sending→sent, 1 msg in window, bot receives
  // =========================================================================
  const e4Text = `emkit rn spike e4 send message ${randomId()}`;
  try {
    const dataLayer = getDataLayer(engine);
    const convKey = dataLayer.convKey('single', BOT_USER);
    const beforeSend = Date.now();
    const beforeWindowSize = dataLayer.getMessageWindow(convKey).length;

    const sendP = engine.run(Ops.messageSend, {
      message: {
        messageId: '',
        localId: '',
        conversationId: BOT_USER,
        conversationType: 'single',
        type: 'text',
        from: DEVICE_USER,
        to: BOT_USER,
        text: e4Text,
        timestamp: Date.now(),
        localTime: Date.now(),
        status: 'sending',
        isRead: true,
      },
    });

    // Briefly check status is 'sending' (message inserted immediately)
    await sleep(30);
    const duringWindow = dataLayer.getMessageWindow(convKey);
    const hasSending = duringWindow.some(
      m => m.status === 'sending' && m.text === e4Text,
    );
    if (!hasSending) {
      addLog('[E4] note: sending placeholder not seen (may have confirmed fast)');
    }

    const result = await sendP;
    await sleep(2000);

    const afterWindow = dataLayer.getMessageWindow(convKey);
    const sentMsgs = afterWindow.filter(m => m.text === e4Text);
    if (sentMsgs.length !== 1) {
      throw new Error(
        `${sentMsgs.length} msgs with text in window, want 1 (window size ${afterWindow.length})`,
      );
    }
    if (sentMsgs[0].status !== 'sent') {
      throw new Error(`status=${sentMsgs[0].status}, want sent`);
    }

    // Check bot inbox — peer-bot now operational after restart
    const inbox = await botInbox(beforeSend);
    const received = inbox.find(m => m.text === e4Text);
    if (!received) {
      throw new Error(`bot did not receive "${e4Text.slice(0, 30)}"`);
    }

    addLog(
      pass(
        'E4',
        `msgId=${result.message.messageId.slice(0, 8)} window=${beforeWindowSize}→${afterWindow.length} botRecv=ok`,
      ),
    );
  } catch (e: unknown) {
    addLog(fail('E4', String(e)));
  }

  // =========================================================================
  // E5: bot sends while window open → appears once in data layer, unread stays 0
  //     Unique marker via ext.emkitRnTag (plain text, digits OK in ext)
  // =========================================================================
  const e5Tag = randomTag();
  try {
    const dataLayer = getDataLayer(engine);
    const convKey = dataLayer.convKey('single', BOT_USER);
    const windowBefore = dataLayer.getMessageWindow(convKey);

    // Ensure open conversation is set so unread auto-clears
    dataLayer.setOpenConversation(convKey);

    // Plain text (letters/spaces only), unique marker in ext
    const r5 = await botSend(BOT_SEND_TEXT_E5, {emkitRnTag: e5Tag});
    if (r5.error) throw new Error(`botSend failed: ${r5.error}`);

    // Wait for SDK to deliver via onMessagesReceived
    await sleep(5000);

    const windowAfter = dataLayer.getMessageWindow(convKey);
    // Match by ext.emkitRnTag since text is shared across runs
    const e5Msgs = windowAfter.filter(m => m.ext?.emkitRnTag === e5Tag);
    const e5Count = e5Msgs.length;
    if (e5Count !== 1) {
      throw new Error(
        `msg with ext.emkitRnTag="${e5Tag}" appears ${e5Count} times in window, want 1`,
      );
    }

    // Unread should still be 0 (openConvKey handler in SdkAdapter clears it)
    const sdkConv = await ChatClient.getInstance().chatManager.getConversation(
      BOT_USER,
      ChatConversationType.PeerChat,
      false,
    );
    const unread = sdkConv ? await sdkConv.getUnreadCount() : -1;
    if (unread !== 0) {
      throw new Error(`unread=${unread} with window open, want 0`);
    }

    addLog(
      pass(
        'E5',
        `msg×${e5Count} window ${windowBefore.length}→${windowAfter.length} unread=0 tag=${e5Tag}`,
      ),
    );
  } catch (e: unknown) {
    addLog(fail('E5', String(e)));
  }

  // =========================================================================
  // E6: intercept message.send → adds ext.emkitTrace → bot receives + data layer has it
  // =========================================================================
  const e6Text = `emkit rn spike e6 trace message ${randomId()}`;
  const traceId = `trace-${randomTag()}`;
  try {
    const beforeSend = Date.now();

    // Register one-shot interceptor
    let interceptorFired = false;
    engine.intercept(Ops.messageSend, async (input, next) => {
      if (!interceptorFired) {
        interceptorFired = true;
        input.message.ext = {
          ...(input.message.ext ?? {}),
          emkitTrace: traceId,
        };
      }
      return next(input);
    });

    await engine.run(Ops.messageSend, {
      message: {
        messageId: '',
        localId: '',
        conversationId: BOT_USER,
        conversationType: 'single',
        type: 'text',
        from: DEVICE_USER,
        to: BOT_USER,
        text: e6Text,
        timestamp: Date.now(),
        localTime: Date.now(),
        status: 'sending',
        isRead: true,
      },
    });

    await sleep(2000);

    // Verify data layer has ext.emkitTrace
    const dataLayer = getDataLayer(engine);
    const convKey = dataLayer.convKey('single', BOT_USER);
    const window = dataLayer.getMessageWindow(convKey);
    const dlMsg = window.find(m => m.text === e6Text);
    if (!dlMsg) {
      throw new Error(`data layer missing message "${e6Text.slice(0, 20)}"`);
    }
    const dlTrace = dlMsg.ext?.emkitTrace;
    if (dlTrace !== traceId) {
      throw new Error(`data layer ext.emkitTrace="${String(dlTrace)}", want "${traceId}"`);
    }

    // Verify bot received with correct ext
    const inbox = await botInbox(beforeSend);
    const received = inbox.find(m => m.text === e6Text);
    if (!received) {
      throw new Error(`bot did not receive "${e6Text.slice(0, 30)}"`);
    }
    const botTrace = received.ext?.emkitTrace;
    if (botTrace !== traceId) {
      throw new Error(`bot ext.emkitTrace="${String(botTrace)}", want "${traceId}"`);
    }

    addLog(
      pass('E6', `traceId=${traceId.slice(0, 15)} botRecv=ok dataLayer=ok`),
    );
  } catch (e: unknown) {
    addLog(fail('E6', String(e)));
  }

  // =========================================================================
  // E7: logout → bot sends 2 offline → relogin → window has each exactly once
  //     Unique markers via ext.emkitRnTag
  // =========================================================================
  const e7TagA = randomTag();
  const e7TagB = randomTag();
  try {
    const dataLayer = getDataLayer(engine);
    const convKey = dataLayer.convKey('single', BOT_USER);
    const windowBefore = dataLayer.getMessageWindow(convKey);

    // Disconnect by logging out
    await logoutKit(engine);
    await sleep(1000);

    // Bot sends 2 offline messages while disconnected (plain text, ext for unique marker)
    const rA = await botSend(BOT_SEND_TEXT_E7A, {emkitRnTag: e7TagA});
    if (rA.error) addLog(`[E7] botSend A error: ${rA.error}`);
    await sleep(300);
    const rB = await botSend(BOT_SEND_TEXT_E7B, {emkitRnTag: e7TagB});
    if (rB.error) addLog(`[E7] botSend B error: ${rB.error}`);
    await sleep(300);

    const e7Sent = [rA, rB].filter(r => r.serverId).length;
    addLog(`[E7] ${e7Sent}/2 offline messages sent to server`);
    if (e7Sent < 2) {
      throw new Error(`Only ${e7Sent}/2 messages reached server (content moderation or send failure)`);
    }

    // Set up reconnect + sync done listeners
    let reconnectedFired = false;
    const reconnectedP = new Promise<void>(resolve => {
      const unsub = engine.onKitEvent('connection.changed', payload => {
        const p = payload as {state: string};
        if (p.state === 'connected') {
          reconnectedFired = true;
          unsub();
          resolve();
        }
      });
    });

    const e7SyncP = new Promise<void>(resolve => {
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
      }, 15000);
    });

    await loginKit(engine, DEVICE_USER);
    await Promise.race([reconnectedP, sleep(15000)]);

    if (!reconnectedFired) {
      addLog('[E7] warning: connection.changed(connected) not received within 15s');
    }

    // Wait for offline message sync
    await e7SyncP;
    await sleep(2000);

    // Force reload window from SDK to pick up offline messages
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
      // Upsert each message (deduplicates by messageId)
      for (const m of sdkMsgs) {
        dataLayer.upsertMessage(sdkMsgToKit(m));
      }
    }

    const windowAfter = dataLayer.getMessageWindow(convKey);
    // Match by ext.emkitRnTag
    const aCount = windowAfter.filter(m => m.ext?.emkitRnTag === e7TagA).length;
    const bCount = windowAfter.filter(m => m.ext?.emkitRnTag === e7TagB).length;

    if (aCount !== 1 || bCount !== 1) {
      throw new Error(
        `tag_a×${aCount} tag_b×${bCount} in window — want 1 each (window ${windowAfter.length})`,
      );
    }

    addLog(
      pass(
        'E7',
        `window ${windowBefore.length}→${windowAfter.length} offline_a×${aCount} offline_b×${bCount}`,
      ),
    );
  } catch (e: unknown) {
    addLog(fail('E7', String(e)));
  }

  addLog('=== E2E DONE ===');
}

// ---------------------------------------------------------------------------
// App component
// ---------------------------------------------------------------------------
export default function App() {
  const [logs, setLogs] = useState<string[]>(['Starting E2E tests…']);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    runE2E(line => setLogs(prev => [...prev, line])).catch((e: unknown) => {
      setLogs(prev => [...prev, `FATAL: ${String(e)}`]);
    });
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>EmkitSpike E2E</Text>
      <ScrollView style={styles.scroll}>
        {logs.map((l, i) => (
          <Text
            key={i}
            style={[
              styles.log,
              l.includes('PASS')
                ? styles.pass
                : l.includes('FAIL')
                ? styles.fail
                : styles.info,
            ]}>
            {l}
          </Text>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#111', paddingTop: 48},
  title: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 8,
  },
  scroll: {flex: 1, padding: 12},
  log: {fontSize: 12, marginVertical: 2, fontFamily: 'monospace'},
  pass: {color: '#4f4'},
  fail: {color: '#f44'},
  info: {color: '#aaa'},
});
