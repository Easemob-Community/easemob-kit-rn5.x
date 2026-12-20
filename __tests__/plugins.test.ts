/**
 * __tests__/plugins.test.ts
 *
 * 插件机制、冲突检测、依赖校验、消息中间件与内置插件流程单测。
 */

import { KitEngine } from '../src/core/engine';
import type { EmPlugin } from '../src/core/plugin';
import {
  BuiltinPluginIds,
  ConversationType,
  EventNames,
  FlowNames,
  Message,
  MessageDirection,
  MessageStatus,
  MessageType,
  Ops,
} from '../src/generated/catalog';
import {
  createAllBuiltinPlugins,
  registerPhase1CoreOpsAndFlows,
} from '../src/plugins/builtinPlugins';

describe('插件机制与内置插件', () => {
  it('安装全部一期内置插件，并允许第三方插件替换内置插件', async () => {
    const engine = new KitEngine();
    engine.installPlugins(createAllBuiltinPlugins(engine));
    expect(engine.getInstalledPlugins().map((p) => p.id)).toEqual([
      BuiltinPluginIds.location,
      BuiltinPluginIds.card,
      BuiltinPluginIds.file,
      BuiltinPluginIds.media,
      BuiltinPluginIds.voice,
      BuiltinPluginIds.quote,
      BuiltinPluginIds.edit,
      BuiltinPluginIds.pin,
      BuiltinPluginIds.forward,
      BuiltinPluginIds.report,
    ]);

    // 第三方地图插件替换内置 builtin.location 不应报错
    const amapPlugin: EmPlugin = {
      id: 'plugin.amap',
      version: '1.0.0',
      replaces: [BuiltinPluginIds.location],
      install(api) {
        api.override(Ops.locationPick, async () => ({
          location: { latitude: 31.23, longitude: 121.47, name: '高德位置' },
        }));
      },
    };
    engine.installPlugins([amapPlugin]);

    const res = await engine.run(Ops.locationPick, undefined as unknown as void);
    expect(res.location.name).toBe('高德位置');
  });

  it('两个非内置插件冲突注册同一操作时直接抛错，声明 replaces 后允许替换', () => {
    const engine = new KitEngine();
    const pluginA: EmPlugin = {
      id: 'plugin.a',
      version: '1.0.0',
      install(api) {
        api.register(Ops.locationPick, async () => ({
          location: { latitude: 1, longitude: 1 },
        }));
      },
    };
    const pluginB: EmPlugin = {
      id: 'plugin.b',
      version: '1.0.0',
      install(api) {
        api.register(Ops.locationPick, async () => ({
          location: { latitude: 2, longitude: 2 },
        }));
      },
    };

    engine.installPlugins([pluginA]);
    expect(() => engine.installPlugins([pluginB])).toThrow(/插件冲突/);

    // 声明 replaces 后允许覆盖
    const pluginBWithReplace: EmPlugin = { ...pluginB, replaces: ['plugin.a'] };
    expect(() => engine.installPlugins([pluginBWithReplace])).not.toThrow();
  });

  it('requires.plugins 依赖缺失或 validateRequiredOps 缺失操作时抛错', () => {
    const engine = new KitEngine();
    const dependentPlugin: EmPlugin = {
      id: 'plugin.dep',
      version: '1.0.0',
      requires: { plugins: ['plugin.missing'] },
      install() {},
    };
    expect(() => engine.installPlugins([dependentPlugin])).toThrow(/依赖未安装的插件/);

    // 注册流程但未注册底层 SDK Op，validateRequiredOps 应报错
    registerPhase1CoreOpsAndFlows(engine);
    expect(() => engine.validateRequiredOps()).toThrow(/存在未注册的流程依赖操作/);
  });

  it('内置位置流与名片流可端到端执行并调用 message.send，同时支持 beforeSend 中间件', async () => {
    const engine = new KitEngine();
    const sent: Message[] = [];
    const customEvents: unknown[] = [];

    engine.onKitEvent(EventNames.featureCustom, (p) => customEvents.push(p));
    engine.register(Ops.messageSend, async ({ message }) => {
      const processed = await engine.runBeforeSend(message);
      if (!processed) throw new Error('cancelled');
      sent.push(processed);
      return { message: processed };
    });
    engine.register(Ops.contactPick, async () => ({ userId: 'alice' }));

    registerPhase1CoreOpsAndFlows(engine);
    engine.installPlugins(createAllBuiltinPlugins(engine));

    // beforeSend 中间件给所有消息打上追踪标记
    engine.useBeforeSend((msg) => ({ ...msg, ext: { ...msg.ext, via: 'mw' } }));

    // 1. 位置发送流
    const locRes = await engine.runFlow(FlowNames.messageSendLocationFlow, {
      conversationId: 'bob',
      type: ConversationType.Single,
    });
    expect(locRes.type).toBe('ok');
    expect(sent[0]?.type).toBe(MessageType.Location);
    expect(sent[0]?.ext.coordType).toBe('gcj02');
    expect(sent[0]?.ext.via).toBe('mw');

    // 2. location.view 触发 feature.custom 事件
    await engine.run(Ops.locationView, {
      location: { latitude: 39.9, longitude: 116.4 },
      messageId: 'm-loc',
    });
    expect(customEvents).toHaveLength(1);

    // 3. 名片发送流
    const cardRes = await engine.runFlow(FlowNames.messageSendCardFlow, {
      conversationId: 'bob',
      type: ConversationType.Single,
    });
    expect(cardRes.type).toBe('ok');
    expect(sent[1]?.type).toBe(MessageType.UserCard);
    expect(sent[1]?.card?.userId).toBe('alice');

    // 4. afterReceive 中间件过滤测试
    engine.useAfterReceive((msg) => (msg.text === 'blocked' ? null : msg));
    const filtered = await engine.runAfterReceive({
      messageId: 'm2',
      localId: 'l2',
      conversationId: 'bob',
      conversationType: ConversationType.Single,
      from: 'bob',
      to: 'me',
      type: MessageType.Text,
      text: 'blocked',
      timestamp: 1,
      localTimestamp: 1,
      status: MessageStatus.Received,
      direction: MessageDirection.Receive,
      ext: {},
    });
    expect(filtered).toBeNull();
  });

  it('插件 onLogin / onLogout 生命周期回调正常触发', async () => {
    const engine = new KitEngine();
    const events: string[] = [];
    engine.installPlugins([
      {
        id: 'plugin.lifecycle',
        version: '1.0.0',
        install() {},
        onLogin(uid) {
          events.push(`login:${uid}`);
        },
        onLogout() {
          events.push('logout');
        },
      },
    ]);

    await engine.notifyPluginLogin('u1');
    await engine.notifyPluginLogout();
    expect(events).toEqual(['login:u1', 'logout']);
  });
});
