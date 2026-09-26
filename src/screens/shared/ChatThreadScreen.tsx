import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, FlatList, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useHeaderHeight } from '@react-navigation/elements';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useAuth } from '../../context/AuthContext';
import { formatTime, t } from '../../i18n';
import { clearOpenConversationId, maybeAskForPush, setOpenConversationId } from '../../lib/push';
import { friendlyError } from '../../lib/errors';
import { supabase } from '../../lib/supabase';
import { useTypingIndicator } from '../../lib/useTypingIndicator';
import { fadeTiming, springs } from '../../motion';
import { colors, fontSizes, radii, spacing } from '../../theme';
import type { JobCompletion, Message } from '../../types/models';
import type { MessagesStackParamList } from '../../types/navigation';
import Button from '../../components/Button';
import ChatInput from '../../components/ChatInput';

import ChatHeaderTitle from '../../components/ChatHeaderTitle';
import SafetyMenu from '../../components/SafetyMenu';
import { useBlockState } from '../../lib/blocks';
import ErrorText from '../../components/ErrorText';
import HoldToConfirmButton from '../../components/HoldToConfirmButton';
import LoadingView from '../../components/LoadingView';
import Seeds from '../../components/Seeds';

type Props = NativeStackScreenProps<MessagesStackParamList, 'ChatThread'>;

// realtime-js hands back the existing channel when a topic matches. Reopening
// this chat right after leaving it would get the old mount's channel while it
// is still leaving, and subscribe() on that is a silent no-op. A per-mount
// suffix keeps every subscription on a fresh channel.
let channelSeq = 0;

/** Newest first (the list is inverted). Skips a message that's already shown. */
function prependIfNew(current: Message[], message: Message): Message[] {
  return current.some((m) => m.id === message.id) ? current : [message, ...current];
}

/** T21: a new bubble grows from this scale, out of its tail corner. */
const BUBBLE_FROM_SCALE = 0.85;

/** T22: set once this device has played a conversation's completion confetti. */
const CONFETTI_SEEN_KEY = 'nar.completionConfetti.';
/** T22: the Review button rises this far (px) as it slides in. */
const REVEAL_RISE_PX = 16;

/** T22: slides its children up into place on mount (or just shows them). */
function RevealIn({ animate, children }: { animate: boolean; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const [play] = useState(animate);
  const progress = useSharedValue(play ? 0 : 1);

  useEffect(() => {
    if (!play) return;
    progress.value = reduced ? withTiming(1, fadeTiming) : withSpring(1, springs.ui);
  }, [play, reduced, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value),
    transform: [{ translateY: reduced ? 0 : (1 - progress.value) * REVEAL_RISE_PX }],
  }));

  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
}

/**
 * Server rows are the truth, in server order. A local row the fetch didn't
 * return is kept only if it arrived (realtime or own send) after the fetch
 * started: it committed after the fetch's snapshot, so it's newer than every
 * fetched row and goes on top. A local row that was already shown before the
 * fetch and is now missing was deleted server-side, so it's dropped.
 */
function mergeFetched(current: Message[], fetched: Message[], knownBefore: Set<string>): Message[] {
  const fetchedIds = new Set(fetched.map((m) => m.id));
  const arrivedDuringFetch = current.filter(
    (m) => !fetchedIds.has(m.id) && !knownBefore.has(m.id)
  );
  return arrivedDuringFetch.length > 0 ? arrivedDuringFetch.concat(fetched) : fetched;
}

interface BubbleProps {
  message: Message;
  mine: boolean;
  /** Arrived or sent while the thread was open: grow in. Loaded rows just appear. */
  animateIn: boolean;
  onAnimated: (id: string) => void;
}

function Bubble({ message, mine, animateIn, onAnimated }: BubbleProps) {
  const reduced = useReducedMotion();
  // Read once: whether this mount grows in is decided when it first renders.
  const [grow] = useState(animateIn);
  const progress = useSharedValue(grow ? 0 : 1);

  useEffect(() => {
    if (!grow) return;
    progress.value = reduced ? withTiming(1, fadeTiming) : withSpring(1, springs.ui);
    // Played: if the row scrolls away and remounts, it just appears.
    onAnimated(message.id);
  }, [grow, reduced, progress, onAnimated, message.id]);

  // Scale is anchored at the bubble's bottom corner on its own side (the
  // static transformOrigin below), so it grows out of where its tail would be.
  // The inverted list's flips cancel out, so "bottom" is the visual bottom.
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: reduced ? progress.value : Math.min(1, progress.value * 2),
    transform: [
      { scale: reduced ? 1 : BUBBLE_FROM_SCALE + (1 - BUBBLE_FROM_SCALE) * progress.value },
    ],
  }));

  return (
    <View style={[styles.bubbleRow, mine && styles.bubbleRowMine]}>
      <Animated.View
        style={[
          styles.bubble,
          mine ? styles.bubbleMine : styles.bubbleTheirs,
          grow && animatedStyle,
        ]}
      >
        <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{message.content}</Text>
        <Text style={[styles.bubbleTime, mine && styles.bubbleTimeMine]}>
          {formatTime(message.created_at)}
        </Text>
      </Animated.View>
    </View>
  );
}

export default function ChatThreadScreen({ route, navigation }: Props) {
  const { conversationId, gigTitle, otherPartyId, otherPartyName } = route.params;
  const { profile } = useAuth();
  const myId = profile?.id ?? null;
  const headerHeight = useHeaderHeight();

  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  // Same double-tap guard as BrowseGigsScreen: state alone can't stop a second
  // tap dispatched before React re-renders.
  const sendingRef = useRef(false);

  const [completion, setCompletion] = useState<JobCompletion | null>(null);
  const [confirming, setConfirming] = useState(false);
  const confirmingRef = useRef(false);
  const [alreadyReviewed, setAlreadyReviewed] = useState(false);

  const listRef = useRef<FlatList<Message>>(null);

  // T21: ids that should grow in when their bubble mounts. Only rows that
  // arrive (realtime) or are sent after the first load land here; the first
  // load and refetch merges never do. Each id leaves once its bubble played.
  const animateIdsRef = useRef<Set<string>>(new Set());
  const initialLoadDoneRef = useRef(false);
  const handleBubbleAnimated = useCallback((id: string) => {
    animateIdsRef.current.delete(id);
  }, []);
  /** prependIfNew, plus marking a genuinely new row to grow in. Idempotent. */
  const prependLive = useCallback((current: Message[], message: Message): Message[] => {
    const next = prependIfNew(current, message);
    if (next !== current && initialLoadDoneRef.current) animateIdsRef.current.add(message.id);
    return next;
  }, []);

  const { otherTyping, notifyTyping, clearOtherTyping } = useTypingIndicator(
    conversationId,
    myId
  );
  // T12: either side blocked → no sending (the DB refuses it too).
  const {
    iBlocked,
    blocked,
    refresh: refreshBlock,
    setState: setBlockState,
  } = useBlockState(otherPartyId);
  const handleBlockChange = useCallback(
    (nowBlocked: boolean) => {
      setBlockState({ iBlocked: nowBlocked, blocked: nowBlocked });
      void refreshBlock(); // after an unblock they may still have blocked us
    },
    [refreshBlock, setBlockState]
  );

  // T22: the one-time completion confetti. 'pending' until both sides have
  // confirmed and this device has checked whether it already played it here.
  const [celebration, setCelebration] = useState<'pending' | 'playing' | 'done'>('pending');
  const revealAnimatedRef = useRef(false);
  const completedNow = !!completion?.business_confirmed && !!completion?.freelancer_confirmed;

  useEffect(() => {
    if (!completedNow || celebration !== 'pending') return undefined;
    if (alreadyReviewed) {
      setCelebration('done');
      return undefined;
    }
    let active = true;
    const key = `${CONFETTI_SEEN_KEY}${conversationId}`;
    void (async () => {
      let seen = true;
      try {
        seen = (await AsyncStorage.getItem(key)) !== null;
      } catch {
        // Storage unavailable: skip the show rather than replay it every time.
      }
      if (!active) return;
      setCelebration(seen ? 'done' : 'playing');
      if (!seen) void AsyncStorage.setItem(key, '1').catch(() => {});
    })();
    return () => {
      active = false;
    };
  }, [completedNow, celebration, alreadyReviewed, conversationId]);

  const handleConfettiDone = useCallback(() => {
    revealAnimatedRef.current = true;
    setCelebration('done');
  }, []);

  useEffect(() => {
    navigation.setOptions({
      title: gigTitle,
      // T09: tap the title to open the other person's public profile.
      headerTitle: () => (
        <ChatHeaderTitle
          gigTitle={gigTitle}
          otherPartyId={otherPartyId}
          otherPartyName={otherPartyName}
          onPress={() => navigation.navigate('PublicProfile', { userId: otherPartyId })}
        />
      ),
      headerRight: myId
        ? () => (
            <SafetyMenu
              myId={myId}
              otherId={otherPartyId}
              otherName={otherPartyName}
              iBlocked={iBlocked}
              onBlockChange={handleBlockChange}
            />
          )
        : undefined,
    });
  }, [navigation, gigTitle, otherPartyId, otherPartyName, myId, iBlocked, handleBlockChange]);

  // Mirrors `messages` so a refetch knows which rows were already shown when
  // it started (see mergeFetched).
  const messagesRef = useRef<Message[]>([]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Mark read only while the thread is really on screen, not from a refetch or
  // realtime event while another tab or the app switcher is showing.
  const focusedRef = useRef(false);
  const markReadIfVisible = useCallback(() => {
    if (!focusedRef.current || AppState.currentState !== 'active') return;
    void supabase.rpc('mark_conversation_read', { p_conversation_id: conversationId });
  }, [conversationId]);

  // `loading` starts true and is only ever cleared: every later refetch (focus,
  // app foreground, realtime rejoin) is silent and merges into what's shown.
  const loadMessages = useCallback(async (): Promise<void> => {
    const knownBefore = new Set(messagesRef.current.map((m) => m.id));
    const { data, error: loadError } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false });
    if (loadError) {
      setError(friendlyError(loadError));
    } else {
      const fetched = (data ?? []) as unknown as Message[];
      setMessages((current) => mergeFetched(current, fetched, knownBefore));
      initialLoadDoneRef.current = true;
      setError(null);
      markReadIfVisible();
    }
    setLoading(false);
  }, [conversationId, markReadIfVisible]);

  const loadCompletionState = useCallback(async (): Promise<void> => {
    if (!myId) return;
    const [completionRes, reviewRes] = await Promise.all([
      supabase.from('job_completions').select('*').eq('conversation_id', conversationId).maybeSingle(),
      supabase
        .from('reviews')
        .select('id')
        .eq('conversation_id', conversationId)
        .eq('reviewer_id', myId)
        .maybeSingle(),
    ]);
    const failure = completionRes.error ?? reviewRes.error;
    if (failure) {
      setError(friendlyError(failure));
      return;
    }
    setCompletion((completionRes.data as unknown as JobCompletion) ?? null);
    setAlreadyReviewed(!!reviewRes.data);
  }, [conversationId, myId]);

  // Refetch whenever the thread gains focus, and whenever the app returns to
  // the foreground while it's focused: the socket may have dropped meanwhile,
  // and realtime doesn't replay what it missed.
  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      void loadMessages();
      const appStateSub = AppState.addEventListener('change', (state) => {
        if (state === 'active') void loadMessages();
      });
      return () => {
        focusedRef.current = false;
        appStateSub.remove();
      };
    }, [loadMessages])
  );

  // Refetch on focus (not just mount) so returning from ReviewForm reflects
  // the review that was just submitted.
  useFocusEffect(
    useCallback(() => {
      void loadCompletionState();
    }, [loadCompletionState])
  );

  // While this chat is on screen, its own message pushes don't show a banner.
  useFocusEffect(
    useCallback(() => {
      setOpenConversationId(conversationId);
      return () => clearOpenConversationId(conversationId);
    }, [conversationId])
  );

  useEffect(() => {
    channelSeq += 1;
    const channel = supabase
      .channel(`messages:${conversationId}:${channelSeq}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const incoming = payload.new as unknown as Message;
          setMessages((current) => prependLive(current, incoming));
          if (incoming.sender_id !== myId) {
            markReadIfVisible();
            // Their message landed: they've stopped typing it.
            clearOtherTyping();
          }
        }
      )
      // realtime-js rejoins by itself after a dropped socket and reports
      // SUBSCRIBED on the first join and on every rejoin. Refetch each time to
      // pick up inserts made while no subscription was live, including the gap
      // between the first load and the first join.
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void loadMessages();
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId, myId, loadMessages, markReadIfVisible, prependLive, clearOtherTyping]);

  const handleSend = useCallback(async (): Promise<void> => {
    const content = input.trim();
    if (!content || !myId || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setInput('');
    const { data, error: sendError } = await supabase
      .from('messages')
      .insert({ conversation_id: conversationId, sender_id: myId, content })
      .select()
      .single();
    if (sendError) {
      setError(friendlyError(sendError));
      setInput(content);
    } else {
      setError(null);
      // Show it now rather than waiting for the realtime echo, which never
      // comes while the socket is down. The echo is deduped by id.
      setMessages((current) => prependLive(current, data as unknown as Message));
      void maybeAskForPush();
    }
    sendingRef.current = false;
    setSending(false);
  }, [conversationId, input, myId, prependLive]);

  const handleChangeText = useCallback(
    (text: string) => {
      setInput(text);
      if (text.trim().length > 0) notifyTyping();
    },
    [notifyTyping]
  );

  const handleConfirmComplete = useCallback(async (): Promise<void> => {
    if (confirmingRef.current) return;
    confirmingRef.current = true;
    setConfirming(true);
    const { data, error: rpcError } = await supabase.rpc('confirm_job_complete', {
      p_conversation_id: conversationId,
    });
    if (rpcError) {
      Alert.alert(t('chat.confirmFailedTitle'), friendlyError(rpcError));
    } else {
      setCompletion(data as unknown as JobCompletion);
    }
    confirmingRef.current = false;
    setConfirming(false);
  }, [conversationId]);

  if (!profile || !myId) return null;
  if (loading) return <LoadingView />;

  const myConfirmed = completion
    ? profile.role === 'business'
      ? completion.business_confirmed
      : completion.freelancer_confirmed
    : false;
  const bothConfirmed = !!completion?.business_confirmed && !!completion?.freelancer_confirmed;

  // keyboard-controller's view, not RN's: with SDK 54 edge-to-edge (and the
  // KeyboardProvider) Android doesn't resize the window for the keyboard, so
  // the padding is computed from the real keyboard height. Its frame is
  // measured relative to the screen under the native header, hence the header
  // height as offset; the tab bar below is covered by the frame itself.
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
    >
      <View style={styles.completionBar}>
        {bothConfirmed ? (
          alreadyReviewed ? (
            <Text style={styles.completionText}>
              {t('chat.completedReviewed', { name: otherPartyName })}
            </Text>
          ) : (
            <View style={styles.completionRow}>
              <Text style={[styles.completionText, styles.completionRowText]}>
                {t('chat.completedBoth')}
              </Text>
              {/* T22: after the one-time confetti (or straight away if it already played). */}
              {celebration === 'done' ? (
                <RevealIn animate={revealAnimatedRef.current}>
                  <Button
                    title={t('chat.reviewButton', { name: otherPartyName })}
                    variant="secondary"
                    onPress={() =>
                      navigation.navigate('ReviewForm', {
                        conversationId,
                        gigId: completion!.gig_id,
                        revieweeId: otherPartyId,
                        revieweeName: otherPartyName,
                      })
                    }
                  />
                </RevealIn>
              ) : null}
            </View>
          )
        ) : myConfirmed ? (
          <Text style={styles.completionText}>
            {t('chat.waitingForOther', { name: otherPartyName })}
          </Text>
        ) : (
          <View style={styles.completionRow}>
            <Text style={[styles.completionText, styles.completionRowText]}>
              {t('chat.isJobDone')}
            </Text>
            <HoldToConfirmButton
              title={t('chat.holdToComplete')}
              accessibilityLabel={t('chat.markComplete')}
              accessibilityHint={t('chat.holdToCompleteHint')}
              loading={confirming}
              onConfirm={() => void handleConfirmComplete()}
            />
          </View>
        )}
      </View>

      <ErrorText message={error} />

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        inverted
        renderItem={({ item }) => (
          <Bubble
            message={item}
            mine={item.sender_id === myId}
            animateIn={animateIdsRef.current.has(item.id)}
            onAnimated={handleBubbleAnimated}
          />
        )}
        // Inverted: the header sits under the newest message, where their
        // next bubble will appear.
        ListHeaderComponent={
          otherTyping ? (
            <View
              accessible
              accessibilityLabel={t('chat.typing', { name: otherPartyName })}
              accessibilityLiveRegion="polite"
              style={styles.typingBubble}
            >
              <Seeds mode="bounce" count={3} size={7} color={colors.textMuted} />
            </View>
          ) : null
        }
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>
              {t('chat.emptyThread', { name: otherPartyName })}
            </Text>
          </View>
        }
      />

      {blocked ? (
        <View style={styles.blockedNotice}>
          <Text style={styles.blockedNoticeText}>
            {t(iBlocked ? 'safety.blockedNoticeMine' : 'safety.blockedNoticeTheirs')}
          </Text>
        </View>
      ) : (
        <ChatInput
          value={input}
          onChangeText={handleChangeText}
          onSend={() => void handleSend()}
          sending={sending}
        />
      )}

      {celebration === 'playing' ? (
        <View pointerEvents="none" style={styles.confettiHost}>
          <Seeds mode="confetti" count={24} playOnMount onDone={handleConfettiDone} />
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  completionBar: {
    padding: spacing.sm,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  completionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  completionText: { fontSize: fontSizes.sm, color: colors.textMuted },
  completionRowText: { flex: 1 },
  listContent: { flexGrow: 1, padding: spacing.md },
  emptyWrap: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { fontSize: fontSizes.sm, color: colors.textMuted, textAlign: 'center' },
  bubbleRow: { flexDirection: 'row', marginBottom: spacing.sm },
  bubbleRowMine: { justifyContent: 'flex-end' },
  bubble: {
    maxWidth: '80%',
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  bubbleTheirs: {
    transformOrigin: 'left bottom',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleMine: { transformOrigin: 'right bottom', backgroundColor: colors.primary },
  bubbleText: { fontSize: fontSizes.md, color: colors.text },
  bubbleTextMine: { color: colors.primaryText },
  bubbleTime: { fontSize: 11, color: colors.textMuted, marginTop: spacing.xs, alignSelf: 'flex-end' },
  bubbleTimeMine: { color: colors.primaryText, opacity: 0.8 },
  blockedNotice: {
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.card,
  },
  blockedNoticeText: { fontSize: fontSizes.sm, color: colors.textMuted, textAlign: 'center' },
  typingBubble: {
    alignSelf: 'flex-start',
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm + 2,
    borderRadius: radii.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  // The confetti's origin (its centre) sits just under the completion bar, so
  // the seeds are thrown up over it and fall back through the thread.
  confettiHost: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 360,
  },
});
