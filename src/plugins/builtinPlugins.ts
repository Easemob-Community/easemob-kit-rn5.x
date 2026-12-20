/**
 * src/plugins/builtinPlugins.ts
 *
 * 一期内置插件集合：
 * - builtin.location（示例位置页、位置发送流、location.view 占位事件）
 * - builtin.card（名片选择、确认与发送流）
 * - builtin.file（文件选择与发送流）
 * - builtin.media（图片/视频/拍摄选择与发送流）
 * - builtin.voice（语音录制与发送流）
 * - 通用 UI 操作（dialog.confirm、members.select、contact.pick）与一期核心流程
 *
 * 所有内置插件均标记 isBuiltin: true，第三方插件可直接替换或通过 replaces 声明接管。
 */

import { EmFlow, KitEngine, StepResult } from '../core/engine';
import type { EmPlugin } from '../core/plugin';
import type { DataLayer } from '../data/DataLayer';
import { createPhase2BuiltinPlugins } from './phase2BuiltinPlugins';
import {
  BuiltinPluginIds,
  CandidateSource,
  ContactAddFlowData,
  ContactAddFlowSteps,
  ContactRemoveFlowData,
  ContactRemoveFlowSteps,
  ConversationDeleteFlowData,
  ConversationDeleteFlowSteps,
  EventNames,
  FlowNames,
  GroupCreateFlowData,
  GroupCreateFlowSteps,
  GroupDestroyFlowData,
  GroupDestroyFlowSteps,
  GroupInviteFlowData,
  GroupInviteFlowSteps,
  GroupKickFlowData,
  GroupKickFlowSteps,
  GroupLeaveFlowData,
  GroupLeaveFlowSteps,
  GroupTransferFlowData,
  GroupTransferFlowSteps,
  Location,
  MediaFile,
  Message,
  MessageDirection,
  MessageRecallFlowData,
  MessageRecallFlowSteps,
  MessageSendCaptureFlowData,
  MessageSendCaptureFlowSteps,
  MessageSendCardFlowData,
  MessageSendCardFlowSteps,
  MessageSendFileFlowData,
  MessageSendFileFlowSteps,
  MessageSendImageFlowData,
  MessageSendImageFlowSteps,
  MessageSendLocationFlowData,
  MessageSendLocationFlowSteps,
  MessageSendVideoFlowData,
  MessageSendVideoFlowSteps,
  MessageSendVoiceFlowData,
  MessageSendVoiceFlowSteps,
  MessageStatus,
  MessageType,
  Ops,
  PageIds,
} from '../generated/catalog';

/** 构造一条待发送消息骨架，交由 message.send 补全并发送 */
function buildOutgoingMessage(
  conversationId: string,
  conversationType: Message['conversationType'],
  type: MessageType,
  extra: Partial<Message>,
): Message {
  const now = Date.now();
  return {
    messageId: '',
    localId: '',
    conversationId,
    conversationType,
    from: '',
    to: conversationId,
    type,
    timestamp: now,
    localTimestamp: now,
    status: MessageStatus.Sending,
    direction: MessageDirection.Send,
    ext: {},
    ...extra,
  };
}

/** 创建内置位置插件（可被第三方地图插件替换） */
export function createBuiltinLocationPlugin(engine: KitEngine): EmPlugin {
  return {
    id: BuiltinPluginIds.location,
    version: '0.1.0',
    isBuiltin: true,
    install(api) {
      // location.pick：打开示例位置页（无导航适配器时返回默认示例坐标）
      api.register(Ops.locationPick, async () => {
        if (engine.navAdapter) {
          const res = await engine.presentPage<Location>(
            PageIds.locationExample,
            {},
            `loc-${Date.now()}`,
          );
          if (res.type === 'ok') {
            return { location: res.value };
          }
          throw new Error('已取消选择位置');
        }
        return {
          location: {
            latitude: 39.908722,
            longitude: 116.397499,
            name: '天安门广场（示例位置）',
            address: '北京市东城区东长安街',
          },
        };
      });

      // location.view：默认占位行为，发出 feature.custom 事件由宿主处理
      api.register(Ops.locationView, async (input) => {
        engine.emitKitEvent(EventNames.featureCustom, {
          actionId: 'location.view',
          location: input.location,
          messageId: input.messageId,
        });
      });

      // 注册位置发送流程：pick -> send
      const flow = new EmFlow<MessageSendLocationFlowData>()
        .addStep({
          id: MessageSendLocationFlowSteps.pick,
          requiredOps: [Ops.locationPick.name],
          async run(ctx) {
            const { location } = await engine.run(Ops.locationPick, undefined as unknown as void);
            ctx.data.location = location;
            return StepResult.ok(location);
          },
        })
        .addStep({
          id: MessageSendLocationFlowSteps.send,
          requiredOps: [Ops.messageSend.name],
          async run(ctx) {
            if (!ctx.data.location) return StepResult.cancel();
            const msg = buildOutgoingMessage(
              ctx.data.conversationId,
              ctx.data.type,
              MessageType.Location,
              {
                location: ctx.data.location,
                ext: { coordType: 'gcj02' },
              },
            );
            await engine.run(Ops.messageSend, { message: msg });
            return StepResult.ok(undefined);
          },
        });
      api.flows.register(FlowNames.messageSendLocationFlow, flow);
    },
  };
}

/** 创建内置名片插件 */
export function createBuiltinCardPlugin(engine: KitEngine): EmPlugin {
  return {
    id: BuiltinPluginIds.card,
    version: '0.1.0',
    isBuiltin: true,
    install(api) {
      // 注册名片发送流程：pick -> confirm -> send
      const flow = new EmFlow<MessageSendCardFlowData>()
        .addStep({
          id: MessageSendCardFlowSteps.pick,
          requiredOps: [Ops.contactPick.name],
          async run(ctx) {
            const { userId } = await engine.run(Ops.contactPick, {
              source: CandidateSource.Contacts,
            });
            ctx.data.userId = userId;
            return StepResult.ok(userId);
          },
        })
        .addStep({
          id: MessageSendCardFlowSteps.confirm,
          requiredOps: [Ops.dialogConfirm.name],
          async run(ctx) {
            const { confirmed } = await engine.run(Ops.dialogConfirm, {
              title: '发送个人名片',
              message: `确认将 ${ctx.data.userId ?? ''} 的名片发送到当前会话？`,
              confirmText: '发送',
              destructive: false,
            });
            return confirmed ? StepResult.ok(true) : StepResult.cancel();
          },
        })
        .addStep({
          id: MessageSendCardFlowSteps.send,
          requiredOps: [Ops.messageSend.name],
          async run(ctx) {
            if (!ctx.data.userId) return StepResult.cancel();
            const msg = buildOutgoingMessage(
              ctx.data.conversationId,
              ctx.data.type,
              MessageType.UserCard,
              {
                card: {
                  userId: ctx.data.userId,
                  nickname: ctx.data.userId,
                },
              },
            );
            await engine.run(Ops.messageSend, { message: msg });
            return StepResult.ok(undefined);
          },
        });
      api.flows.register(FlowNames.messageSendCardFlow, flow);
    },
  };
}

/** 创建内置文件插件 */
export function createBuiltinFilePlugin(engine: KitEngine): EmPlugin {
  return {
    id: BuiltinPluginIds.file,
    version: '0.1.0',
    isBuiltin: true,
    install(api) {
      // file.pick：默认占位实现（宿主可 override 接入系统文档选择器）
      api.register(Ops.filePick, async () => {
        engine.emitKitEvent(EventNames.featureCustom, { actionId: Ops.filePick.name });
        throw new Error('请通过 override(Ops.filePick, ...) 接入原生文件选择器');
      });

      const flow = new EmFlow<MessageSendFileFlowData>()
        .addStep({
          id: MessageSendFileFlowSteps.pick,
          requiredOps: [Ops.filePick.name],
          async run(ctx) {
            const { file } = await engine.run(Ops.filePick, undefined as unknown as void);
            ctx.data.file = file;
            return StepResult.ok(file);
          },
        })
        .addStep({
          id: MessageSendFileFlowSteps.send,
          requiredOps: [Ops.messageSend.name],
          async run(ctx) {
            if (!ctx.data.file) return StepResult.cancel();
            const f: MediaFile = ctx.data.file;
            const msg = buildOutgoingMessage(
              ctx.data.conversationId,
              ctx.data.type,
              MessageType.File,
              {
                attachment: {
                  localPath: f.localPath,
                  fileName: f.fileName,
                  mimeType: f.mimeType,
                  sizeBytes: f.sizeBytes,
                },
              },
            );
            await engine.run(Ops.messageSend, { message: msg });
            return StepResult.ok(undefined);
          },
        });
      api.flows.register(FlowNames.messageSendFileFlow, flow);
    },
  };
}

/** 创建内置媒体插件（图片、视频、拍摄） */
export function createBuiltinMediaPlugin(engine: KitEngine): EmPlugin {
  return {
    id: BuiltinPluginIds.media,
    version: '0.1.0',
    isBuiltin: true,
    install(api) {
      api.register(Ops.mediaPickImage, async () => {
        engine.emitKitEvent(EventNames.featureCustom, { actionId: Ops.mediaPickImage.name });
        throw new Error('请通过 override(Ops.mediaPickImage, ...) 接入相册选择库');
      });

      api.register(Ops.mediaPickVideo, async () => {
        engine.emitKitEvent(EventNames.featureCustom, { actionId: Ops.mediaPickVideo.name });
        throw new Error('请通过 override(Ops.mediaPickVideo, ...) 接入视频选择库');
      });

      api.register(Ops.mediaCapture, async () => {
        engine.emitKitEvent(EventNames.featureCustom, { actionId: Ops.mediaCapture.name });
        throw new Error('请通过 override(Ops.mediaCapture, ...) 接入相机拍摄库');
      });

      // 图片发送流
      const imageFlow = new EmFlow<MessageSendImageFlowData>()
        .addStep({
          id: MessageSendImageFlowSteps.pick,
          requiredOps: [Ops.mediaPickImage.name],
          async run(ctx) {
            const { files } = await engine.run(Ops.mediaPickImage, { maxCount: 9 });
            ctx.data.files = files;
            return StepResult.ok(files);
          },
        })
        .addStep({
          id: MessageSendImageFlowSteps.send,
          requiredOps: [Ops.messageSend.name],
          async run(ctx) {
            for (const f of ctx.data.files) {
              const msg = buildOutgoingMessage(
                ctx.data.conversationId,
                ctx.data.type,
                MessageType.Image,
                {
                  attachment: {
                    localPath: f.localPath,
                    fileName: f.fileName,
                    sizeBytes: f.sizeBytes,
                    width: f.width,
                    height: f.height,
                  },
                },
              );
              await engine.run(Ops.messageSend, { message: msg });
            }
            return StepResult.ok(undefined);
          },
        });
      api.flows.register(FlowNames.messageSendImageFlow, imageFlow);

      // 视频发送流
      const videoFlow = new EmFlow<MessageSendVideoFlowData>()
        .addStep({
          id: MessageSendVideoFlowSteps.pick,
          requiredOps: [Ops.mediaPickVideo.name],
          async run(ctx) {
            const { file } = await engine.run(Ops.mediaPickVideo, undefined as unknown as void);
            ctx.data.file = file;
            return StepResult.ok(file);
          },
        })
        .addStep({
          id: MessageSendVideoFlowSteps.send,
          requiredOps: [Ops.messageSend.name],
          async run(ctx) {
            if (!ctx.data.file) return StepResult.cancel();
            const f = ctx.data.file;
            const msg = buildOutgoingMessage(
              ctx.data.conversationId,
              ctx.data.type,
              MessageType.Video,
              {
                attachment: {
                  localPath: f.localPath,
                  fileName: f.fileName,
                  sizeBytes: f.sizeBytes,
                  width: f.width,
                  height: f.height,
                  durationMs: f.durationMs,
                },
              },
            );
            await engine.run(Ops.messageSend, { message: msg });
            return StepResult.ok(undefined);
          },
        });
      api.flows.register(FlowNames.messageSendVideoFlow, videoFlow);

      // 拍摄发送流
      const captureFlow = new EmFlow<MessageSendCaptureFlowData>()
        .addStep({
          id: MessageSendCaptureFlowSteps.capture,
          requiredOps: [Ops.mediaCapture.name],
          async run(ctx) {
            const { file } = await engine.run(Ops.mediaCapture, { mode: 'photo' as never });
            ctx.data.file = file;
            return StepResult.ok(file);
          },
        })
        .addStep({
          id: MessageSendCaptureFlowSteps.send,
          requiredOps: [Ops.messageSend.name],
          async run(ctx) {
            if (!ctx.data.file) return StepResult.cancel();
            const f = ctx.data.file;
            const isVideo = (f.mimeType ?? '').startsWith('video/');
            const msg = buildOutgoingMessage(
              ctx.data.conversationId,
              ctx.data.type,
              isVideo ? MessageType.Video : MessageType.Image,
              {
                attachment: {
                  localPath: f.localPath,
                  fileName: f.fileName,
                  sizeBytes: f.sizeBytes,
                  width: f.width,
                  height: f.height,
                  durationMs: f.durationMs,
                },
              },
            );
            await engine.run(Ops.messageSend, { message: msg });
            return StepResult.ok(undefined);
          },
        });
      api.flows.register(FlowNames.messageSendCaptureFlow, captureFlow);
    },
  };
}

/** 创建内置语音插件 */
export function createBuiltinVoicePlugin(engine: KitEngine): EmPlugin {
  return {
    id: BuiltinPluginIds.voice,
    version: '0.1.0',
    isBuiltin: true,
    install(api) {
      api.register(Ops.voiceRecord, async () => {
        engine.emitKitEvent(EventNames.featureCustom, { actionId: Ops.voiceRecord.name });
        throw new Error('请通过 override(Ops.voiceRecord, ...) 接入原生录音模块');
      });

      const voiceFlow = new EmFlow<MessageSendVoiceFlowData>()
        .addStep({
          id: MessageSendVoiceFlowSteps.record,
          requiredOps: [Ops.voiceRecord.name],
          async run(ctx) {
            const { file } = await engine.run(Ops.voiceRecord, { maxDurationMs: 60_000 });
            ctx.data.file = file;
            return StepResult.ok(file);
          },
        })
        .addStep({
          id: MessageSendVoiceFlowSteps.send,
          requiredOps: [Ops.messageSend.name],
          async run(ctx) {
            if (!ctx.data.file) return StepResult.cancel();
            const f = ctx.data.file;
            const msg = buildOutgoingMessage(
              ctx.data.conversationId,
              ctx.data.type,
              MessageType.Voice,
              {
                attachment: {
                  localPath: f.localPath,
                  fileName: f.fileName,
                  sizeBytes: f.sizeBytes,
                  durationMs: f.durationMs,
                },
              },
            );
            await engine.run(Ops.messageSend, { message: msg });
            return StepResult.ok(undefined);
          },
        });
      api.flows.register(FlowNames.messageSendVoiceFlow, voiceFlow);
    },
  };
}

/**
 * 注册通用 UI 操作（dialog.confirm、members.select、contact.pick）
 * 以及除插件流外的其他一期标准流程。
 */
export function registerPhase1CoreOpsAndFlows(engine: KitEngine): void {
  // 确认框操作：若有导航适配器则弹出 confirmDialog 页，否则默认确认
  if (!engine.hasOp(Ops.dialogConfirm.name)) {
    engine.register(Ops.dialogConfirm, async (input) => {
      if (engine.navAdapter) {
        const res = await engine.presentPage<boolean>(
          PageIds.confirmDialog,
          { ...input },
          `confirm-${Date.now()}`,
        );
        return { confirmed: res.type === 'ok' && Boolean(res.value) };
      }
      return { confirmed: true };
    });
  }

  // 多选成员操作
  if (!engine.hasOp(Ops.membersSelect.name)) {
    engine.register(Ops.membersSelect, async (input) => {
      if (engine.navAdapter) {
        const res = await engine.presentPage<string[]>(
          PageIds.memberSelect,
          { ...input },
          `members-${Date.now()}`,
        );
        if (res.type === 'ok') {
          return { userIds: res.value };
        }
        return { userIds: [] };
      }
      return { userIds: input.preselected };
    });
  }

  // 单选联系人操作
  if (!engine.hasOp(Ops.contactPick.name)) {
    engine.register(Ops.contactPick, async (input) => {
      if (engine.navAdapter) {
        const res = await engine.presentPage<string>(
          PageIds.contactPick,
          { ...input },
          `contact-pick-${Date.now()}`,
        );
        if (res.type === 'ok') {
          return { userId: res.value };
        }
        throw new Error('已取消选择联系人');
      }
      throw new Error('contact.pick 需要导航适配器或宿主 override');
    });
  }

  // ---- 一期标准流程（遵循 FlowStepSpecs 的公开步骤 id） ----

  // 1. 添加好友流程：compose -> send
  engine.flows.register(
    FlowNames.contactAddFlow,
    new EmFlow<ContactAddFlowData>()
      .addStep({
        id: ContactAddFlowSteps.compose,
        async run(ctx) {
          const res = await engine.presentPage<string>(
            PageIds.requestCompose,
            { userId: ctx.data.userId },
            ctx.sessionId,
          );
          if (res.type === 'back') return StepResult.back();
          ctx.data.reason = res.value;
          return StepResult.ok(res.value);
        },
      })
      .addStep({
        id: ContactAddFlowSteps.send,
        requiredOps: [Ops.contactSendRequest.name],
        async run(ctx) {
          await engine.run(Ops.contactSendRequest, {
            userId: ctx.data.userId,
            reason: ctx.data.reason,
          });
          return StepResult.ok(undefined);
        },
      }),
  );

  // 2. 删除好友流程：confirm -> remove
  engine.flows.register(
    FlowNames.contactRemoveFlow,
    new EmFlow<ContactRemoveFlowData>()
      .addStep({
        id: ContactRemoveFlowSteps.confirm,
        requiredOps: [Ops.dialogConfirm.name],
        async run(ctx) {
          const { confirmed } = await engine.run(Ops.dialogConfirm, {
            title: '删除好友',
            message: `确定要删除好友 ${ctx.data.userId} 吗？`,
            confirmText: '删除',
            destructive: true,
          });
          return confirmed ? StepResult.ok(true) : StepResult.cancel();
        },
      })
      .addStep({
        id: ContactRemoveFlowSteps.remove,
        requiredOps: [Ops.contactRemove.name],
        async run(ctx) {
          await engine.run(Ops.contactRemove, { userId: ctx.data.userId });
          return StepResult.ok(undefined);
        },
      }),
  );

  // 3. 删除会话流程：confirm -> delete
  engine.flows.register(
    FlowNames.conversationDeleteFlow,
    new EmFlow<ConversationDeleteFlowData>()
      .addStep({
        id: ConversationDeleteFlowSteps.confirm,
        requiredOps: [Ops.dialogConfirm.name],
        async run() {
          const { confirmed } = await engine.run(Ops.dialogConfirm, {
            title: '删除会话',
            message: '删除后将清空该会话的本地聊天记录',
            confirmText: '删除',
            destructive: true,
          });
          return confirmed ? StepResult.ok(true) : StepResult.cancel();
        },
      })
      .addStep({
        id: ConversationDeleteFlowSteps.delete,
        requiredOps: [Ops.conversationDelete.name],
        async run(ctx) {
          await engine.run(Ops.conversationDelete, {
            conversationId: ctx.data.conversationId,
            type: ctx.data.type,
            deleteMessages: true,
          });
          return StepResult.ok(undefined);
        },
      }),
  );

  // 4. 创建群组流程：selectMembers -> fillInfo -> create -> openChat
  engine.flows.register(
    FlowNames.groupCreateFlow,
    new EmFlow<GroupCreateFlowData>()
      .addStep({
        id: GroupCreateFlowSteps.selectMembers,
        requiredOps: [Ops.membersSelect.name],
        async run(ctx) {
          const { userIds } = await engine.run(Ops.membersSelect, {
            source: CandidateSource.Contacts,
            preselected: ctx.data.memberIds,
            excluded: [],
            min: 1,
            max: 200,
          });
          ctx.data.memberIds = userIds;
          return userIds.length > 0 ? StepResult.ok(userIds) : StepResult.cancel();
        },
      })
      .addStep({
        id: GroupCreateFlowSteps.fillInfo,
        async run(ctx) {
          const res = await engine.presentPage<{ name: string; description?: string }>(
            PageIds.groupInfoForm,
            { initialName: ctx.data.name ?? '', initialDescription: ctx.data.description ?? '' },
            ctx.sessionId,
          );
          if (res.type === 'back') return StepResult.back();
          ctx.data.name = res.value.name;
          ctx.data.description = res.value.description;
          return StepResult.ok(res.value);
        },
      })
      .addStep({
        id: GroupCreateFlowSteps.create,
        requiredOps: [Ops.groupCreate.name],
        async run(ctx) {
          const { groupId } = await engine.run(Ops.groupCreate, {
            name: ctx.data.name || '新建群聊',
            description: ctx.data.description,
            memberIds: ctx.data.memberIds,
            allowMemberInvite: ctx.data.allowMemberInvite,
          });
          ctx.data.groupId = groupId;
          return StepResult.ok(groupId);
        },
      })
      .addStep({
        id: GroupCreateFlowSteps.openChat,
        async run(ctx) {
          if (ctx.data.groupId && engine.navAdapter) {
            await engine.presentPage<void>(
              PageIds.chat,
              { conversationId: ctx.data.groupId, type: 'group' },
              ctx.sessionId,
            );
          }
          return StepResult.ok(ctx.data.groupId);
        },
      }),
  );

  // 5. 邀请成员入群：selectMembers -> add
  engine.flows.register(
    FlowNames.groupInviteFlow,
    new EmFlow<GroupInviteFlowData>()
      .addStep({
        id: GroupInviteFlowSteps.selectMembers,
        requiredOps: [Ops.membersSelect.name],
        async run(ctx) {
          const { userIds } = await engine.run(Ops.membersSelect, {
            source: CandidateSource.Contacts,
            groupId: ctx.data.groupId,
            preselected: [],
            excluded: [],
            min: 1,
            max: 100,
          });
          ctx.data.userIds = userIds;
          return userIds.length > 0 ? StepResult.ok(userIds) : StepResult.cancel();
        },
      })
      .addStep({
        id: GroupInviteFlowSteps.add,
        requiredOps: [Ops.groupAddMembers.name],
        async run(ctx) {
          await engine.run(Ops.groupAddMembers, {
            groupId: ctx.data.groupId,
            userIds: ctx.data.userIds,
          });
          return StepResult.ok(undefined);
        },
      }),
  );

  // 6. 移除群成员：selectMembers -> confirm -> remove
  engine.flows.register(
    FlowNames.groupKickFlow,
    new EmFlow<GroupKickFlowData>()
      .addStep({
        id: GroupKickFlowSteps.selectMembers,
        requiredOps: [Ops.membersSelect.name],
        async run(ctx) {
          const { userIds } = await engine.run(Ops.membersSelect, {
            source: CandidateSource.GroupMembers,
            groupId: ctx.data.groupId,
            preselected: [],
            excluded: [],
            min: 1,
            max: 100,
          });
          ctx.data.userIds = userIds;
          return userIds.length > 0 ? StepResult.ok(userIds) : StepResult.cancel();
        },
      })
      .addStep({
        id: GroupKickFlowSteps.confirm,
        requiredOps: [Ops.dialogConfirm.name],
        async run(ctx) {
          const { confirmed } = await engine.run(Ops.dialogConfirm, {
            title: '移除群成员',
            message: `确定移除选中的 ${ctx.data.userIds.length} 位成员？`,
            confirmText: '移除',
            destructive: true,
          });
          return confirmed ? StepResult.ok(true) : StepResult.cancel();
        },
      })
      .addStep({
        id: GroupKickFlowSteps.remove,
        requiredOps: [Ops.groupRemoveMembers.name],
        async run(ctx) {
          await engine.run(Ops.groupRemoveMembers, {
            groupId: ctx.data.groupId,
            userIds: ctx.data.userIds,
          });
          return StepResult.ok(undefined);
        },
      }),
  );

  // 7. 退出群聊：confirm -> leave -> exitToList
  engine.flows.register(
    FlowNames.groupLeaveFlow,
    new EmFlow<GroupLeaveFlowData>()
      .addStep({
        id: GroupLeaveFlowSteps.confirm,
        requiredOps: [Ops.dialogConfirm.name],
        async run() {
          const { confirmed } = await engine.run(Ops.dialogConfirm, {
            title: '退出群聊',
            message: '退出后将不再接收此群消息',
            confirmText: '退出',
            destructive: true,
          });
          return confirmed ? StepResult.ok(true) : StepResult.cancel();
        },
      })
      .addStep({
        id: GroupLeaveFlowSteps.leave,
        requiredOps: [Ops.groupLeave.name],
        async run(ctx) {
          await engine.run(Ops.groupLeave, { groupId: ctx.data.groupId });
          return StepResult.ok(undefined);
        },
      })
      .addStep({
        id: GroupLeaveFlowSteps.exitToList,
        async run() {
          return StepResult.ok(undefined);
        },
      }),
  );

  // 8. 解散群聊：confirm -> destroy -> exitToList
  engine.flows.register(
    FlowNames.groupDestroyFlow,
    new EmFlow<GroupDestroyFlowData>()
      .addStep({
        id: GroupDestroyFlowSteps.confirm,
        requiredOps: [Ops.dialogConfirm.name],
        async run() {
          const { confirmed } = await engine.run(Ops.dialogConfirm, {
            title: '解散群聊',
            message: '解散后群组无法恢复，确认继续？',
            confirmText: '解散',
            destructive: true,
          });
          return confirmed ? StepResult.ok(true) : StepResult.cancel();
        },
      })
      .addStep({
        id: GroupDestroyFlowSteps.destroy,
        requiredOps: [Ops.groupDestroy.name],
        async run(ctx) {
          await engine.run(Ops.groupDestroy, { groupId: ctx.data.groupId });
          return StepResult.ok(undefined);
        },
      })
      .addStep({
        id: GroupDestroyFlowSteps.exitToList,
        async run() {
          return StepResult.ok(undefined);
        },
      }),
  );

  // 9. 转让群主：selectMember -> confirm -> transfer
  engine.flows.register(
    FlowNames.groupTransferFlow,
    new EmFlow<GroupTransferFlowData>()
      .addStep({
        id: GroupTransferFlowSteps.selectMember,
        requiredOps: [Ops.membersSelect.name],
        async run(ctx) {
          const { userIds } = await engine.run(Ops.membersSelect, {
            source: CandidateSource.GroupMembers,
            groupId: ctx.data.groupId,
            preselected: [],
            excluded: [],
            min: 1,
            max: 1,
          });
          ctx.data.newOwnerId = userIds[0];
          return ctx.data.newOwnerId ? StepResult.ok(ctx.data.newOwnerId) : StepResult.cancel();
        },
      })
      .addStep({
        id: GroupTransferFlowSteps.confirm,
        requiredOps: [Ops.dialogConfirm.name],
        async run(ctx) {
          const { confirmed } = await engine.run(Ops.dialogConfirm, {
            title: '转让群主',
            message: `确定将群主转让给 ${ctx.data.newOwnerId ?? ''}？`,
            confirmText: '确认转让',
            destructive: true,
          });
          return confirmed ? StepResult.ok(true) : StepResult.cancel();
        },
      })
      .addStep({
        id: GroupTransferFlowSteps.transfer,
        requiredOps: [Ops.groupTransferOwner.name],
        async run(ctx) {
          if (!ctx.data.newOwnerId) return StepResult.cancel();
          await engine.run(Ops.groupTransferOwner, {
            groupId: ctx.data.groupId,
            newOwnerId: ctx.data.newOwnerId,
          });
          return StepResult.ok(undefined);
        },
      }),
  );

  // 10. 撤回消息：confirm -> recall
  engine.flows.register(
    FlowNames.messageRecallFlow,
    new EmFlow<MessageRecallFlowData>()
      .addStep({
        id: MessageRecallFlowSteps.confirm,
        requiredOps: [Ops.dialogConfirm.name],
        async run() {
          const { confirmed } = await engine.run(Ops.dialogConfirm, {
            title: '撤回消息',
            message: '确定撤回这条消息吗？',
            confirmText: '撤回',
            destructive: false,
          });
          return confirmed ? StepResult.ok(true) : StepResult.cancel();
        },
      })
      .addStep({
        id: MessageRecallFlowSteps.recall,
        requiredOps: [Ops.messageRecall.name],
        async run(ctx) {
          await engine.run(Ops.messageRecall, { messageId: ctx.data.messageId });
          return StepResult.ok(undefined);
        },
      }),
  );
}

/** 创建全部内置插件数组（一期 5 个 + 二期 5 个，均支持宿主 replaces 替换） */
export function createAllBuiltinPlugins(engine: KitEngine, dataLayer?: DataLayer): EmPlugin[] {
  return [
    createBuiltinLocationPlugin(engine),
    createBuiltinCardPlugin(engine),
    createBuiltinFilePlugin(engine),
    createBuiltinMediaPlugin(engine),
    createBuiltinVoicePlugin(engine),
    ...createPhase2BuiltinPlugins(engine, dataLayer),
  ];
}
