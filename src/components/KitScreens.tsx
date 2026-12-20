/**
 * src/components/KitScreens.tsx
 *
 * react-navigation 页面包装器与一键注册函数：
 * - 宿主在 Stack.Navigator 中调用 registerEmkitScreens(Stack, kit, dataLayer)
 *   即可一次性注册全部 kit 页面，后续 kit 新增页面时宿主无需修改代码。
 * - 使用 navigation.addListener('beforeRemove', ...) 统一捕获所有返回路径
 *   （硬件返回键、侧滑手势、标题栏返回、goBack），避免叠加多套检测。
 */

import React, { useCallback, useEffect, useRef } from 'react';
import { ReactNavigationAdapter } from '../adapters/ReactNavigationAdapter';
import { KitEngine, PageResult } from '../core/engine';
import { ContactAddData } from '../core/ops';
import { DataLayer } from '../data/DataLayer';
import { ConversationType, Location, PageIds } from '../generated/catalog';
import ChatPage from '../pages/ChatPage';
import ConfirmDialogPage from '../pages/ConfirmDialogPage';
import ContactListPage from '../pages/ContactListPage';
import ContactRequestListPage from '../pages/ContactRequestListPage';
import ConversationListPage from '../pages/ConversationListPage';
import GroupDetailPage from '../pages/GroupDetailPage';
import GroupInfoFormPage from '../pages/GroupInfoFormPage';
import GroupListPage from '../pages/GroupListPage';
import GroupMemberListPage from '../pages/GroupMemberListPage';
import LocationExamplePage from '../pages/LocationExamplePage';
import MemberSelectPage from '../pages/MemberSelectPage';
import RequestComposePage from '../pages/RequestComposePage';
import UserProfilePage from '../pages/UserProfilePage';

// ---------------------------------------------------------------------------
// 供 kit 页面与宿主自定义步骤页面复用的结果绑定 Hook
// ---------------------------------------------------------------------------

export interface KitRouteParams {
  callbackId: string;
  sessionId: string;
  [key: string]: unknown;
}

/** react-navigation 最小导航接口约束 */
export interface NavObject {
  goBack(): void;
  addListener(event: 'beforeRemove', handler: () => void): () => void;
}

/**
 * 将 react-navigation 页面绑定到 emkit 的 presentForResult 回调机制：
 * - complete(value) 正常完成并回传结果，同时弹出页面
 * - back() 或任意系统返回均触发 beforeRemove 并回传 { type: 'back' }
 */
export function useKitPageResult<T>(
  kit: KitEngine,
  route: { params: KitRouteParams },
  navigation: NavObject,
): { complete: (value: T) => void; back: () => void } {
  const adapter = kit.navAdapter as ReactNavigationAdapter | null;
  const { callbackId } = route.params ?? {};
  const settledRef = useRef(false);

  useEffect(() => {
    const unsub = navigation.addListener('beforeRemove', () => {
      if (!settledRef.current && callbackId) {
        settledRef.current = true;
        adapter?.resolveCallback(callbackId, { type: 'back' });
      }
    });
    return unsub;
  }, [navigation, adapter, callbackId]);

  const complete = useCallback(
    (value: T) => {
      if (!settledRef.current) {
        settledRef.current = true;
        if (callbackId) {
          adapter?.resolveCallback(callbackId, { type: 'ok', value } as PageResult<unknown>);
        }
        navigation.goBack();
      }
    },
    [adapter, callbackId, navigation],
  );

  const back = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  return { complete, back };
}

// ---------------------------------------------------------------------------
// 单个 kit 页面包装器
// ---------------------------------------------------------------------------

interface ScreenProps {
  route: { params: KitRouteParams };
  navigation: NavObject;
  kit: KitEngine;
  dataLayer?: DataLayer;
}

export function KitUserProfileScreen({
  route,
  navigation,
  kit,
}: ScreenProps): React.ReactElement {
  const { complete, back } = useKitPageResult<void>(kit, route, navigation);
  const { userId } = route.params;

  return (
    <UserProfilePage
      userId={userId as string}
      onComplete={() => complete(undefined as unknown as void)}
      onBack={back}
    />
  );
}

export function KitRequestComposeScreen({
  route,
  navigation,
  kit,
}: ScreenProps): React.ReactElement {
  const { complete } = useKitPageResult<string>(kit, route, navigation);
  const { sessionId } = route.params;

  const session = kit.getSession(sessionId);
  const data = session?.data as ContactAddData | undefined;
  const initialReason = data?.reason ?? '';

  const handleReasonChange = useCallback(
    (reason: string) => kit.updateSessionData(sessionId, { reason }),
    [kit, sessionId],
  );

  return (
    <RequestComposePage
      initialReason={initialReason}
      onComplete={complete}
      onBack={() => navigation.goBack()}
      onReasonChange={handleReasonChange}
    />
  );
}

// ---------------------------------------------------------------------------
// 一键注册全部 kit 页面到 react-navigation Stack.Navigator
// ---------------------------------------------------------------------------

/** 最小 Stack.Screen 描述，兼容 @react-navigation/native-stack 与 @react-navigation/stack */
export interface StackLike {
  Screen: React.ComponentType<{
    name: string;
    component?: React.ComponentType<any>;
    children?: (props: any) => React.ReactElement;
  }>;
}

/**
 * 一次性向宿主 Stack.Navigator 注册全部 emkit 一期页面：
 * ```tsx
 * <Stack.Navigator>
 *   <Stack.Screen name="Home" component={HomeScreen} />
 *   {registerEmkitScreens(Stack, kit, dataLayer)}
 * </Stack.Navigator>
 * ```
 */
export function registerEmkitScreens(
  Stack: StackLike,
  kit: KitEngine,
  dataLayer: DataLayer,
): React.ReactElement[] {
  const Screen = Stack.Screen;

  return [
    <Screen key={PageIds.conversationList} name={PageIds.conversationList}>
      {() => <ConversationListPage kit={kit} dataLayer={dataLayer} />}
    </Screen>,
    <Screen key={PageIds.chat} name={PageIds.chat}>
      {(props: { route: { params: KitRouteParams }; navigation: NavObject }) => (
        <ChatPage
          kit={kit}
          dataLayer={dataLayer}
          conversationId={String(props.route.params?.conversationId ?? '')}
          conversationType={
            (props.route.params?.type as ConversationType) ?? ConversationType.Single
          }
          title={props.route.params?.title as string | undefined}
          onBack={() => props.navigation.goBack()}
        />
      )}
    </Screen>,
    <Screen key={PageIds.contactList} name={PageIds.contactList}>
      {() => <ContactListPage kit={kit} dataLayer={dataLayer} />}
    </Screen>,
    <Screen key={PageIds.contactRequestList} name={PageIds.contactRequestList}>
      {(props: { navigation: NavObject }) => (
        <ContactRequestListPage
          kit={kit}
          dataLayer={dataLayer}
          onBack={() => props.navigation.goBack()}
        />
      )}
    </Screen>,
    <Screen key={PageIds.userProfile} name={PageIds.userProfile}>
      {(props: { route: { params: KitRouteParams }; navigation: NavObject }) => (
        <KitUserProfileScreen
          route={props.route}
          navigation={props.navigation}
          kit={kit}
        />
      )}
    </Screen>,
    <Screen key={PageIds.requestCompose} name={PageIds.requestCompose}>
      {(props: { route: { params: KitRouteParams }; navigation: NavObject }) => (
        <KitRequestComposeScreen
          route={props.route}
          navigation={props.navigation}
          kit={kit}
        />
      )}
    </Screen>,
    <Screen key={PageIds.groupList} name={PageIds.groupList}>
      {(props: { navigation: NavObject }) => (
        <GroupListPage
          kit={kit}
          dataLayer={dataLayer}
          onBack={() => props.navigation.goBack()}
        />
      )}
    </Screen>,
    <Screen key={PageIds.groupDetail} name={PageIds.groupDetail}>
      {(props: { route: { params: KitRouteParams } }) => (
        <GroupDetailPage
          kit={kit}
          groupId={String(props.route.params?.groupId ?? '')}
          memberUserId={String(props.route.params?.memberUserId ?? '')}
        />
      )}
    </Screen>,
    <Screen key={PageIds.groupMemberList} name={PageIds.groupMemberList}>
      {(props: { route: { params: KitRouteParams }; navigation: NavObject }) => (
        <GroupMemberListPage
          kit={kit}
          dataLayer={dataLayer}
          groupId={String(props.route.params?.groupId ?? '')}
          onBack={() => props.navigation.goBack()}
        />
      )}
    </Screen>,
    <Screen key={PageIds.memberSelect} name={PageIds.memberSelect}>
      {(props: { route: { params: KitRouteParams }; navigation: NavObject }) => {
        const MemberSelectWrapper = () => {
          const { complete, back } = useKitPageResult<string[]>(
            kit,
            props.route,
            props.navigation,
          );
          const candidates = dataLayer.getContacts().map((u) => u.userId);
          return (
            <MemberSelectPage
              candidates={candidates}
              preselected={(props.route.params?.preselected as string[]) ?? []}
              max={(props.route.params?.max as number) ?? 200}
              onComplete={complete}
              onBack={back}
            />
          );
        };
        return <MemberSelectWrapper />;
      }}
    </Screen>,
    <Screen key={PageIds.contactPick} name={PageIds.contactPick}>
      {(props: { route: { params: KitRouteParams }; navigation: NavObject }) => {
        const ContactPickWrapper = () => {
          const { complete, back } = useKitPageResult<string>(
            kit,
            props.route,
            props.navigation,
          );
          const candidates = dataLayer.getContacts().map((u) => u.userId);
          return (
            <MemberSelectPage
              candidates={candidates}
              max={1}
              onComplete={(ids) => {
                if (ids[0]) complete(ids[0]);
                else back();
              }}
              onBack={back}
            />
          );
        };
        return <ContactPickWrapper />;
      }}
    </Screen>,
    <Screen key={PageIds.groupInfoForm} name={PageIds.groupInfoForm}>
      {(props: { route: { params: KitRouteParams }; navigation: NavObject }) => {
        const GroupInfoWrapper = () => {
          const { complete, back } = useKitPageResult<{ name: string; description?: string }>(
            kit,
            props.route,
            props.navigation,
          );
          return (
            <GroupInfoFormPage
              initialName={props.route.params?.initialName as string | undefined}
              initialDescription={props.route.params?.initialDescription as string | undefined}
              onComplete={complete}
              onBack={back}
            />
          );
        };
        return <GroupInfoWrapper />;
      }}
    </Screen>,
    <Screen key={PageIds.locationExample} name={PageIds.locationExample}>
      {(props: { route: { params: KitRouteParams }; navigation: NavObject }) => {
        const LocationWrapper = () => {
          const { complete, back } = useKitPageResult<Location>(
            kit,
            props.route,
            props.navigation,
          );
          return <LocationExamplePage onComplete={complete} onBack={back} />;
        };
        return <LocationWrapper />;
      }}
    </Screen>,
    <Screen key={PageIds.confirmDialog} name={PageIds.confirmDialog}>
      {(props: { route: { params: KitRouteParams }; navigation: NavObject }) => {
        const ConfirmWrapper = () => {
          const { complete, back } = useKitPageResult<boolean>(
            kit,
            props.route,
            props.navigation,
          );
          return (
            <ConfirmDialogPage
              title={String(props.route.params?.title ?? '确认')}
              message={props.route.params?.message as string | undefined}
              confirmText={props.route.params?.confirmText as string | undefined}
              destructive={Boolean(props.route.params?.destructive)}
              onComplete={complete}
              onBack={back}
            />
          );
        };
        return <ConfirmWrapper />;
      }}
    </Screen>,
  ];
}
