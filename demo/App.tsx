/**
 * App.tsx — 环信 UIKit 5.x React Native Demo（v0.2.0 翡翠绿设计稿对齐版）
 *
 * 作为真实集成方展示如何接入 @emkit/react-native：
 * - 标准登录 / 注册页（对齐设计稿 01 & 01b），支持「注册并登录」一键闭环
 * - 三 Tab 主框架：「消息」「通讯录」「我的」（翡翠绿选中态 + 实时未读红点）
 * - 完整接通真模糊搜索加好友、多选发起群聊、好友资料/群详情危险操作二次确认
 * - 监听 feature.unavailable 事件，对后续期功能统一提示“下期见”
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AddContactPage,
  BuiltinStackAdapter,
  ChatPage,
  CombineDetailPage,
  ContactListPage,
  ContactRequestListPage,
  ContactRequestStatus,
  ConversationListPage,
  ConversationType,
  CreateGroupPage,
  DataLayer,
  EM_COLORS,
  EmkitStackHost,
  EventNames,
  GroupDetailPage,
  GroupListPage,
  GroupMemberListPage,
  Intents,
  Ops,
  PinnedMessagesPage,
  UserProfilePage,
} from '@emkit/react-native';
import { ThreadChatPage, ThreadListPage } from '@emkit/react-native-thread';
import {
  DemoUserProfile,
  demoKit,
  demoLogout,
  initDemoKit,
} from './src/chatService';
import LoginScreen from './src/LoginScreen';
import MineScreen from './src/MineScreen';

type MainTab = 'messages' | 'contacts' | 'mine';

type OverlayPage =
  | { kind: 'chat'; conversationId: string; type: ConversationType; title?: string }
  | { kind: 'addContact' }
  | { kind: 'createGroup' }
  | { kind: 'userProfile'; userId: string }
  | { kind: 'groupDetail'; groupId: string }
  | { kind: 'contactRequests' }
  | { kind: 'groupList' }
  | { kind: 'groupMembers'; groupId: string }
  | { kind: 'pinnedMessages'; conversationId: string; type: ConversationType }
  | { kind: 'combineDetail'; messageId: string }
  | { kind: 'threadList'; groupId: string }
  | { kind: 'threadChat'; groupId: string; threadId: string; messageId?: string };

export default function App(): React.ReactElement {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<DemoUserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<MainTab>('messages');
  const [overlay, setOverlay] = useState<OverlayPage | null>(null);
  const [totalUnread, setTotalUnread] = useState(0);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const dataLayerRef = useRef<DataLayer | null>(null);
  const adapterRef = useRef<BuiltinStackAdapter | null>(null);
  const passwordRef = useRef('emkit-e2e-pass');

  useEffect(() => {
    let unsubUnavailable: (() => void) | undefined;
    let unsubCustom: (() => void) | undefined;
    let unsubFeedback: (() => void) | undefined;
    let unsubConvs: (() => void) | undefined;
    let unsubReqs: (() => void) | undefined;

    void initDemoKit(() => passwordRef.current)
      .then(({ dataLayer, adapter }) => {
        dataLayerRef.current = dataLayer;
        adapterRef.current = adapter;

        // 实时汇总会话总未读数与待处理好友申请数，驱动底部 Tab 红点
        unsubConvs = dataLayer.subscribeConversations((list) => {
          const sum = list.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
          setTotalUnread(sum);
        });
        unsubReqs = dataLayer.subscribeContactRequests((reqs) => {
          setPendingRequests(
            reqs.filter((r) => r.status === ContactRequestStatus.Pending).length,
          );
        });

        // 后续期入口被点击时，宿主统一提示“下期见”
        unsubUnavailable = demoKit.onKitEvent(EventNames.featureUnavailable, (payload) => {
          const p = payload as { feature?: string };
          Alert.alert('下期见', `功能「${p.feature ?? ''}」暂未开放，敬请期待。`);
        });

        // 需宿主接入原生能力（相册/拍摄/视频/文件/录音等）的默认占位提示
        unsubCustom = demoKit.onKitEvent(EventNames.featureCustom, (payload) => {
          const p = payload as { actionId?: string };
          Alert.alert('需接入原生能力', `操作「${p.actionId ?? ''}」可通过 override 接入原生选择器。`);
        });

        // 通用反馈提示事件（如复制成功、语音录制完成）
        unsubFeedback = demoKit.onKitEvent(EventNames.feedback, (payload) => {
          const p = payload as { message?: string };
          if (p.message) {
            Alert.alert('提示', p.message);
          }
        });

        // 绑定全部核心页面意图
        demoKit.intents.bind(Intents.conversationTap, (payload) => {
          setOverlay({
            kind: 'chat',
            conversationId: payload.conversationId,
            type: payload.type,
          });
        });
        demoKit.intents.bind(Intents.contactsAddTap, () => {
          setOverlay({ kind: 'addContact' });
        });
        demoKit.intents.bind(Intents.conversationsNewChatTap, () => {
          setOverlay({ kind: 'addContact' });
        });
        demoKit.intents.bind(Intents.conversationsCreateGroupTap, () => {
          setOverlay({ kind: 'createGroup' });
        });
        demoKit.intents.bind(Intents.contactTap, ({ userId }) => {
          setOverlay({ kind: 'userProfile', userId });
        });
        demoKit.intents.bind(Intents.chatInfoTap, ({ conversationId, type }) => {
          if (type === ConversationType.Group) {
            setOverlay({ kind: 'groupDetail', groupId: conversationId });
          } else {
            setOverlay({ kind: 'userProfile', userId: conversationId });
          }
        });
        demoKit.intents.bind(Intents.contactListRequestsTap, () => {
          setOverlay({ kind: 'contactRequests' });
        });
        demoKit.intents.bind(Intents.contactListGroupsTap, () => {
          setOverlay({ kind: 'groupList' });
        });
        demoKit.intents.bind(Intents.groupDetailMembersTap, ({ groupId }) => {
          setOverlay({ kind: 'groupMembers', groupId });
        });
        // 绑定二期页面意图：置顶列表、合并转发详情、群话题列表与话题聊天页
        demoKit.intents.bind(Intents.chatPinnedBannerTap, ({ conversationId, type }) => {
          setOverlay({ kind: 'pinnedMessages', conversationId, type });
        });
        demoKit.intents.bind(Intents.messageCombineTap, ({ messageId }) => {
          setOverlay({ kind: 'combineDetail', messageId });
        });
        demoKit.intents.bind(Intents.groupDetailThreadsTap, ({ groupId }) => {
          setOverlay({ kind: 'threadList', groupId });
        });
        demoKit.intents.bind(Intents.messageThreadTap, ({ groupId, threadId, messageId }) => {
          setOverlay({ kind: 'threadChat', groupId, threadId, messageId });
        });

        setReady(true);
      })
      .catch((err) => {
        setErrorMsg(String(err));
      });

    return () => {
      unsubUnavailable?.();
      unsubCustom?.();
      unsubFeedback?.();
      unsubConvs?.();
      unsubReqs?.();
    };
  }, []);

  const handleLogout = async () => {
    await demoLogout().catch(() => {});
    setOverlay(null);
    setActiveTab('messages');
    setProfile(null);
  };

  if (!ready || !dataLayerRef.current || !adapterRef.current) {
    return (
      <SafeAreaView style={styles.center}>
        <View style={styles.initBadge}>
          <Text style={styles.initGlyph}>环</Text>
        </View>
        <Text style={styles.initTitle}>环信 UIKit 5.x RN Demo</Text>
        <Text style={styles.initSub}>{errorMsg ?? '正在初始化 SDK…'}</Text>
      </SafeAreaView>
    );
  }

  if (!profile) {
    return (
      <SafeAreaView style={styles.container}>
        <LoginScreen
          onPasswordChange={(pwd) => {
            passwordRef.current = pwd;
          }}
          onAuthSuccess={(nextProfile) => {
            // 登录成功后同步写入数据层用户资料缓存
            dataLayerRef.current?.upsertUsers([
              {
                userId: nextProfile.userId,
                nickname: nextProfile.nickname || nextProfile.username || nextProfile.userId,
                avatarUrl: nextProfile.avatarUrl || undefined,
              },
            ]);
            setProfile(nextProfile);
          }}
        />
      </SafeAreaView>
    );
  }

  const dataLayer = dataLayerRef.current;
  const adapter = adapterRef.current;

  /** 渲染二级页面（聊天、添加好友、发起群聊、用户资料、群详情） */
  const renderOverlay = (): React.ReactElement | null => {
    if (!overlay) return null;
    switch (overlay.kind) {
      case 'chat':
        return (
          <ChatPage
            kit={demoKit}
            dataLayer={dataLayer}
            conversationId={overlay.conversationId}
            conversationType={overlay.type}
            title={overlay.title}
            currentUserId={profile.userId}
            onBack={() => setOverlay(null)}
          />
        );
      case 'addContact':
        return (
          <AddContactPage
            kit={demoKit}
            onBack={() => setOverlay(null)}
          />
        );
      case 'createGroup':
        return (
          <CreateGroupPage
            kit={demoKit}
            dataLayer={dataLayer}
            onBack={() => setOverlay(null)}
            onCreated={(group) => {
              setOverlay({
                kind: 'chat',
                conversationId: group.groupId,
                type: ConversationType.Group,
                title: group.name,
              });
            }}
          />
        );
      case 'userProfile': {
        const contact = dataLayer.getContacts().find((c) => c.userId === overlay.userId);
        return (
          <UserProfilePage
            userId={overlay.userId}
            nickname={contact?.nickname}
            isFriend={Boolean(contact)}
            onBack={() => setOverlay(null)}
            onComplete={() => {
              void demoKit
                .run(Ops.contactSendRequest, {
                  userId: overlay.userId,
                  reason: '你好，请求添加你为好友',
                })
                .then(() => {
                  Alert.alert('已发送', '好友申请已发送');
                  setOverlay(null);
                })
                .catch((e) => Alert.alert('发送失败', e instanceof Error ? e.message : String(e)));
            }}
            onSendMessage={(uid) => {
              setOverlay({
                kind: 'chat',
                conversationId: uid,
                type: ConversationType.Single,
                title: contact?.nickname || uid,
              });
            }}
            onDeleteFriend={async (uid) => {
              try {
                await demoKit.run(Ops.contactRemove, { userId: uid });
                setOverlay(null);
              } catch (e) {
                Alert.alert('删除失败', e instanceof Error ? e.message : String(e));
              }
            }}
          />
        );
      }
      case 'groupDetail': {
        const grp = dataLayer.getGroups().find((g) => g.groupId === overlay.groupId);
        return (
          <GroupDetailPage
            kit={demoKit}
            groupId={overlay.groupId}
            groupName={grp?.name}
            memberUserId={profile.userId}
            isOwner={grp?.ownerId === profile.userId}
            onBack={() => setOverlay(null)}
            onExited={() => setOverlay(null)}
          />
        );
      }
      case 'contactRequests':
        return (
          <ContactRequestListPage
            kit={demoKit}
            dataLayer={dataLayer}
            onBack={() => setOverlay(null)}
          />
        );
      case 'groupList':
        return (
          <GroupListPage
            kit={demoKit}
            dataLayer={dataLayer}
            onBack={() => setOverlay(null)}
          />
        );
      case 'groupMembers':
        return (
          <GroupMemberListPage
            kit={demoKit}
            dataLayer={dataLayer}
            groupId={overlay.groupId}
            onBack={() => setOverlay({ kind: 'groupDetail', groupId: overlay.groupId })}
          />
        );
      case 'pinnedMessages':
        return (
          <PinnedMessagesPage
            kit={demoKit}
            dataLayer={dataLayer}
            conversationId={overlay.conversationId}
            conversationType={overlay.type}
            onSelectMessage={(msgId) => {
              setOverlay({
                kind: 'chat',
                conversationId: overlay.conversationId,
                type: overlay.type,
              });
              setTimeout(() => {
                demoKit.emitKitEvent('chat.scrollToMessage', {
                  conversationId: overlay.conversationId,
                  messageId: msgId,
                });
              }, 100);
            }}
            onBack={() =>
              setOverlay({
                kind: 'chat',
                conversationId: overlay.conversationId,
                type: overlay.type,
              })
            }
          />
        );
      case 'combineDetail': {
        const origMsg = dataLayer.findMessageById(overlay.messageId);
        return (
          <CombineDetailPage
            kit={demoKit}
            messageId={overlay.messageId}
            onBack={() =>
              origMsg
                ? setOverlay({
                    kind: 'chat',
                    conversationId: origMsg.conversationId,
                    type: origMsg.conversationType,
                  })
                : setOverlay(null)
            }
          />
        );
      }
      case 'threadList':
        return (
          <ThreadListPage
            kit={demoKit}
            dataLayer={dataLayer}
            groupId={overlay.groupId}
            onBack={() => setOverlay({ kind: 'groupDetail', groupId: overlay.groupId })}
          />
        );
      case 'threadChat':
        return (
          <ThreadChatPage
            kit={demoKit}
            dataLayer={dataLayer}
            groupId={overlay.groupId}
            threadId={overlay.threadId}
            messageId={overlay.messageId}
            currentUserId={profile.userId}
            onBack={() => setOverlay({ kind: 'threadList', groupId: overlay.groupId })}
          />
        );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <EmkitStackHost kit={demoKit} adapter={adapter}>
        {overlay ? (
          renderOverlay()
        ) : (
          <View style={styles.container}>
            {/* 主 Tab 内容区 */}
            <View style={styles.content}>
              {activeTab === 'messages' && (
                <ConversationListPage kit={demoKit} dataLayer={dataLayer} />
              )}
              {activeTab === 'contacts' && (
                <ContactListPage kit={demoKit} dataLayer={dataLayer} />
              )}
              {activeTab === 'mine' && (
                <MineScreen
                  profile={profile}
                  onProfileChange={(nextProfile) => {
                    // 编辑保存个人资料后同步写入数据层，确保聊天页/会话列表实时刷新
                    dataLayer.upsertUsers([
                      {
                        userId: nextProfile.userId,
                        nickname: nextProfile.nickname || nextProfile.username || nextProfile.userId,
                        avatarUrl: nextProfile.avatarUrl || undefined,
                      },
                    ]);
                    setProfile(nextProfile);
                  }}
                  onConfirmLogout={handleLogout}
                />
              )}
            </View>

            {/* 底部三 Tab 导航栏：消息 / 通讯录 / 我的 */}
            <View style={styles.tabBar} testID="main-tab-bar">
              <TouchableOpacity
                style={styles.tabItem}
                testID="tab-messages"
                onPress={() => setActiveTab('messages')}
              >
                <View style={styles.tabIconWrap}>
                  <Text
                    style={[
                      styles.tabIcon,
                      activeTab === 'messages' && styles.tabIconActive,
                    ]}
                  >
                    💬
                  </Text>
                  {totalUnread > 0 && (
                    <View style={styles.tabBadge}>
                      <Text style={styles.tabBadgeText}>
                        {totalUnread > 99 ? '99+' : totalUnread}
                      </Text>
                    </View>
                  )}
                </View>
                <Text
                  style={[
                    styles.tabText,
                    activeTab === 'messages' && styles.tabTextActive,
                  ]}
                >
                  消息
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.tabItem}
                testID="tab-contacts"
                onPress={() => setActiveTab('contacts')}
              >
                <View style={styles.tabIconWrap}>
                  <Text
                    style={[
                      styles.tabIcon,
                      activeTab === 'contacts' && styles.tabIconActive,
                    ]}
                  >
                    👥
                  </Text>
                  {pendingRequests > 0 && (
                    <View style={styles.tabBadge}>
                      <Text style={styles.tabBadgeText}>
                        {pendingRequests > 99 ? '99+' : pendingRequests}
                      </Text>
                    </View>
                  )}
                </View>
                <Text
                  style={[
                    styles.tabText,
                    activeTab === 'contacts' && styles.tabTextActive,
                  ]}
                >
                  通讯录
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.tabItem}
                testID="tab-mine"
                onPress={() => setActiveTab('mine')}
              >
                <View style={styles.tabIconWrap}>
                  <Text
                    style={[
                      styles.tabIcon,
                      activeTab === 'mine' && styles.tabIconActive,
                    ]}
                  >
                    👤
                  </Text>
                </View>
                <Text
                  style={[
                    styles.tabText,
                    activeTab === 'mine' && styles.tabTextActive,
                  ]}
                >
                  我的
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </EmkitStackHost>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EM_COLORS.bg },
  content: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: EM_COLORS.bg,
  },
  initBadge: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: EM_COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  initGlyph: { color: '#FFFFFF', fontSize: 26, fontWeight: '800' },
  initTitle: { fontSize: 20, fontWeight: '700', color: EM_COLORS.ink },
  initSub: { fontSize: 13, color: EM_COLORS.muted, marginTop: 6 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: EM_COLORS.line,
    backgroundColor: EM_COLORS.surface,
    paddingTop: 6,
    paddingBottom: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconWrap: {
    position: 'relative',
    paddingHorizontal: 10,
  },
  tabIcon: { fontSize: 18, opacity: 0.6 },
  tabIconActive: { opacity: 1 },
  tabBadge: {
    position: 'absolute',
    top: -4,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: EM_COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  tabBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  tabText: { fontSize: 11, color: EM_COLORS.muted, marginTop: 2, fontWeight: '500' },
  tabTextActive: { color: EM_COLORS.brand, fontWeight: '700' },
});
