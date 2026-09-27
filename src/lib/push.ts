import { useEffect } from 'react';
import { Alert, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { t } from '../i18n';
import { navigationRef } from '../navigation/navigationRef';
import { colors } from '../theme';
import { supabase } from './supabase';

// Push notifications (T14). The texts are built server-side by the `notify`
// Edge Function; this file registers the device, asks for permission at a
// meaningful moment, and routes taps. Every failure here is silent: push is
// a nice-to-have and must never block or error the action that triggered it.

/** Must match `channelId` in supabase/functions/notify. */
const CHANNEL_ID = 'default';
/** Set once the permission rationale has been shown on this device. */
const ASKED_KEY = 'nar.push.asked';
/** The token this device last registered, so sign-out can delete its row offline-safe. */
const TOKEN_KEY = 'nar.push.token';
/** Sign-out waits at most this long for the token delete. */
const UNREGISTER_TIMEOUT_MS = 3000;

type PushTarget =
  | {
      kind: 'message';
      recipientId: string;
      conversationId: string;
      gigTitle: string;
      otherPartyId: string;
      otherPartyName: string;
    }
  | { kind: 'interest'; recipientId: string; gigId: string; gigTitle: string };

/** The chat currently on screen; its message pushes aren't shown as banners. */
let openConversationId: string | null = null;
/** Signed-in profile, so a tap on the previous account's notification is dropped. */
let currentProfileId: string | null = null;
/** A tapped notification waiting for navigation + a signed-in profile. */
let pendingTarget: PushTarget | null = null;
let lastHandledNotificationId: string | null = null;
let askChecked = false;

function devWarn(message: string, err?: unknown): void {
  if (__DEV__) console.warn(`[push] ${message}`, err ?? '');
}

/**
 * The EAS project id Expo issues push tokens for, or null when push can't
 * work here: not a real phone, or no project yet (until `eas init` writes
 * extra.eas.projectId into app.json).
 */
function pushProjectId(): string | null {
  if (!Device.isDevice || (Platform.OS !== 'android' && Platform.OS !== 'ios')) return null;
  const id: unknown = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const data = notification.request.content.data ?? {};
    // A message for the chat that's already open would just duplicate what's
    // on screen. Everything else (new applications, other chats) is shown.
    const inThisChat =
      data.type === 'message' &&
      openConversationId !== null &&
      data.conversationId === openConversationId;
    return {
      shouldShowBanner: !inThisChat,
      shouldShowList: !inThisChat,
      shouldPlaySound: !inThisChat, // Android only shows the heads-up banner with sound on
      shouldSetBadge: false,
    };
  },
});

/** ChatThreadScreen calls this on focus... */
export function setOpenConversationId(id: string): void {
  openConversationId = id;
}

/** ...and this on blur. Only clears its own id: another chat may already be focused. */
export function clearOpenConversationId(id: string): void {
  if (openConversationId === id) openConversationId = null;
}

/**
 * Gets this device's Expo push token and stores it for the signed-in user.
 * `prompt: true` shows the OS permission dialog if it hasn't been answered
 * yet; otherwise it only refreshes the token when permission already exists.
 */
export async function registerForPushAsync(options: { prompt?: boolean } = {}): Promise<void> {
  try {
    const projectId = pushProjectId();
    if (!projectId) return;
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';

    // Android 13+ only shows the permission dialog once a channel exists.
    if (platform === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: t('push.channelName'),
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: colors.primary,
      });
    }

    const permission = await Notifications.getPermissionsAsync();
    let granted = permission.granted;
    if (!granted && options.prompt && permission.canAskAgain) {
      granted = (await Notifications.requestPermissionsAsync()).granted;
    }
    if (!granted) return;

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    // An RPC rather than an upsert: it also takes the token over from another
    // account that used this phone before (see the push_tokens migration).
    const { error } = await supabase.rpc('register_push_token', {
      p_token: token,
      p_platform: platform,
    });
    if (error) throw error;
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } catch (err) {
    devWarn('registration failed', err);
  }
}

/**
 * Call (fire-and-forget) after a user's successful action: an application,
 * a posted gig, a sent message. The first time on this device it explains why
 * and then asks for permission; after that it does nothing. Never re-asks.
 */
export async function maybeAskForPush(): Promise<void> {
  try {
    if (askChecked || !pushProjectId()) return;
    askChecked = true;
    if ((await AsyncStorage.getItem(ASKED_KEY)) !== null) return;
    await AsyncStorage.setItem(ASKED_KEY, '1');

    const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (granted) {
      // Already allowed (e.g. Android 12 and older): nothing to ask.
      await registerForPushAsync();
      return;
    }
    if (!canAskAgain) return;

    Alert.alert(t('push.askTitle'), t('push.askBody'), [
      { text: t('push.askLater'), style: 'cancel' },
      {
        text: t('push.askAllow'),
        onPress: () => {
          void registerForPushAsync({ prompt: true });
        },
      },
    ]);
  } catch (err) {
    devWarn('permission ask failed', err);
  }
}

/**
 * Deletes this device's token row so the next account on this phone doesn't
 * get the previous user's pushes. Best-effort and time-boxed: sign-out must
 * never hang on it. (If it doesn't reach the server, the next sign-in on this
 * phone takes the token over anyway.)
 */
export async function unregisterPushAsync(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    if (!token) return;
    await AsyncStorage.removeItem(TOKEN_KEY);
    await Promise.race([
      supabase.from('push_tokens').delete().eq('token', token),
      new Promise((resolve) => setTimeout(resolve, UNREGISTER_TIMEOUT_MS)),
    ]);
  } catch (err) {
    devWarn('unregister failed', err);
  }
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** Reads the `data` the notify function attaches; null if it isn't ours. */
function parseTarget(data: Record<string, unknown> | undefined): PushTarget | null {
  if (!data) return null;
  const recipientId = text(data.recipientId);
  const gigTitle = text(data.gigTitle);
  if (!recipientId || !gigTitle) return null;

  if (data.type === 'message') {
    const conversationId = text(data.conversationId);
    const otherPartyId = text(data.otherPartyId);
    const otherPartyName = text(data.otherPartyName);
    if (!conversationId || !otherPartyId || !otherPartyName) return null;
    return { kind: 'message', recipientId, conversationId, gigTitle, otherPartyId, otherPartyName };
  }
  if (data.type === 'interest') {
    const gigId = text(data.gigId);
    if (!gigId) return null;
    return { kind: 'interest', recipientId, gigId, gigTitle };
  }
  return null;
}

/**
 * Navigates to the tapped notification's screen once that's possible: the
 * container is ready and the signed-in tabs are mounted (not the auth stack or
 * role selection). Called on every navigation state change until then.
 */
function flushPendingTarget(): void {
  const target = pendingTarget;
  if (!target || !navigationRef.isReady() || !currentProfileId) return;
  if (target.recipientId !== currentProfileId) {
    // Sent to another account that used this phone: never open it here.
    pendingTarget = null;
    return;
  }
  const routeNames: string[] = navigationRef.getRootState()?.routeNames ?? [];
  if (!routeNames.includes('MessagesTab')) return; // tabs not mounted yet
  pendingTarget = null;

  if (target.kind === 'message') {
    navigationRef.navigate('MessagesTab', {
      screen: 'ChatThread',
      params: {
        conversationId: target.conversationId,
        gigTitle: target.gigTitle,
        otherPartyId: target.otherPartyId,
        otherPartyName: target.otherPartyName,
      },
      initial: false, // keep the conversation list underneath for "back"
    });
  } else if (routeNames.includes('MyGigsTab')) {
    navigationRef.navigate('MyGigsTab', {
      screen: 'GigDetail',
      params: { gigId: target.gigId, gigTitle: target.gigTitle },
      initial: false,
    });
  }
}

function handleResponse(response: Notifications.NotificationResponse): void {
  const { identifier, content } = response.notification.request;
  // A cold-start tap can arrive both from the listener and from
  // getLastNotificationResponseAsync(); handle it once.
  if (identifier === lastHandledNotificationId) return;
  lastHandledNotificationId = identifier;
  const target = parseTarget(content.data);
  if (!target) return;
  pendingTarget = target;
  flushPendingTarget();
}

/**
 * Mounted once (App.tsx, via PushHandler): refreshes this device's token for
 * the signed-in profile when permission already exists, and routes taps on
 * notifications, including the one that cold-started the app.
 */
export function usePushNotifications(profileId: string | null): void {
  useEffect(() => {
    const responseSub = Notifications.addNotificationResponseReceivedListener(handleResponse);
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) handleResponse(response);
      })
      .catch((err: unknown) => devWarn('last response failed', err));
    const unsubscribeReady = navigationRef.addListener('ready', flushPendingTarget);
    const unsubscribeState = navigationRef.addListener('state', flushPendingTarget);
    return () => {
      responseSub.remove();
      unsubscribeReady();
      unsubscribeState();
    };
  }, []);

  useEffect(() => {
    currentProfileId = profileId;
    if (!profileId) return;
    void registerForPushAsync();
    flushPendingTarget();
  }, [profileId]);
}
