import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '../../context/AuthContext';
import { formatTime, t } from '../../i18n';
import { clearOpenConversationId, maybeAskForPush, setOpenConversationId } from '../../lib/push';
import { supabase } from '../../lib/supabase';
import { colors, fontSizes, radii, spacing } from '../../theme';
import type { JobCompletion, Message } from '../../types/models';
import type { MessagesStackParamList } from '../../types/navigation';
import Button from '../../components/Button';
import ErrorText from '../../components/ErrorText';
import LoadingView from '../../components/LoadingView';
import TextField from '../../components/TextField';

type Props = NativeStackScreenProps<MessagesStackParamList, 'ChatThread'>;

function Bubble({ message, mine }: { message: Message; mine: boolean }) {
  return (
    <View style={[styles.bubbleRow, mine && styles.bubbleRowMine]}>
      <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
        <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>{message.content}</Text>
        <Text style={[styles.bubbleTime, mine && styles.bubbleTimeMine]}>
          {formatTime(message.created_at)}
        </Text>
      </View>
    </View>
  );
}

export default function ChatThreadScreen({ route, navigation }: Props) {
  const { conversationId, gigTitle, otherPartyId, otherPartyName } = route.params;
  const { profile } = useAuth();
  const myId = profile?.id ?? null;

  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const [completion, setCompletion] = useState<JobCompletion | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [alreadyReviewed, setAlreadyReviewed] = useState(false);

  const listRef = useRef<FlatList<Message>>(null);
  const [confirmModalVisible, setConfirmModalVisible] = useState(false);

  useEffect(() => {
    navigation.setOptions({ title: gigTitle });
  }, [navigation, gigTitle]);

  const loadMessages = useCallback(async (): Promise<void> => {
    setLoading(true);
    const { data, error: loadError } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false });
    if (loadError) {
      setError(loadError.message);
    } else {
      setMessages((data ?? []) as unknown as Message[]);
      setError(null);
    }
    setLoading(false);
    void supabase.rpc('mark_conversation_read', { p_conversation_id: conversationId });
  }, [conversationId]);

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
      setError(failure.message);
      return;
    }
    setCompletion((completionRes.data as unknown as JobCompletion) ?? null);
    setAlreadyReviewed(!!reviewRes.data);
  }, [conversationId, myId]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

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
    const channel = supabase
      .channel(`messages:${conversationId}`)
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
          setMessages((current) =>
            current.some((m) => m.id === incoming.id) ? current : [incoming, ...current]
          );
          if (incoming.sender_id !== myId) {
            void supabase.rpc('mark_conversation_read', { p_conversation_id: conversationId });
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId, myId]);

  const handleSend = useCallback(async (): Promise<void> => {
    const content = input.trim();
    if (!content || !myId || sending) return;
    setSending(true);
    setInput('');
    const { error: sendError } = await supabase
      .from('messages')
      .insert({ conversation_id: conversationId, sender_id: myId, content });
    if (sendError) {
      setError(sendError.message);
      setInput(content);
    } else {
      setError(null);
      void maybeAskForPush();
    }
    setSending(false);
  }, [conversationId, input, myId, sending]);

  const handleConfirmComplete = useCallback(async (): Promise<void> => {
    setConfirming(true);
    const { data, error: rpcError } = await supabase.rpc('confirm_job_complete', {
      p_conversation_id: conversationId,
    });
    if (rpcError) {
      Alert.alert(t('chat.confirmFailedTitle'), rpcError.message);
    } else {
      setCompletion(data as unknown as JobCompletion);
    }
    setConfirming(false);
  }, [conversationId]);

  const handleConfirmModalConfirm = useCallback(() => {
    setConfirmModalVisible(false);
    void handleConfirmComplete();
  }, [handleConfirmComplete]);

  if (!profile || !myId) return null;
  if (loading) return <LoadingView />;

  const myConfirmed = completion
    ? profile.role === 'business'
      ? completion.business_confirmed
      : completion.freelancer_confirmed
    : false;
  const bothConfirmed = !!completion?.business_confirmed && !!completion?.freelancer_confirmed;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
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
            <Button
              title={t('chat.markComplete')}
              variant="secondary"
              loading={confirming}
              disabled={confirming}
              onPress={() => setConfirmModalVisible(true)}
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
        renderItem={({ item }) => <Bubble message={item} mine={item.sender_id === myId} />}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>
              {t('chat.emptyThread', { name: otherPartyName })}
            </Text>
          </View>
        }
      />

      <View style={styles.inputBar}>
        <View style={styles.inputWrap}>
          <TextField
            label=""
            accessibilityLabel={t('chat.messageLabel')}
            value={input}
            onChangeText={setInput}
            placeholder={t('chat.messagePlaceholder')}
            multiline
          />
        </View>
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.sendButton,
            (!input.trim() || sending) && styles.sendButtonDisabled,
            pressed && styles.sendButtonPressed,
          ]}
          onPress={() => void handleSend()}
          disabled={!input.trim() || sending}
        >
          <Ionicons name="arrow-up" size={20} color={colors.primaryText} />
        </Pressable>
      </View>

      <Modal
        visible={confirmModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmModalVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setConfirmModalVisible(false)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>{t('chat.confirmTitle')}</Text>
            <Text style={styles.modalBody}>{t('chat.confirmBody')}</Text>
            <View style={styles.modalActions}>
              <Button
                title={t('common.cancel')}
                variant="secondary"
                onPress={() => setConfirmModalVisible(false)}
                style={styles.modalButton}
              />
              <Button
                title={t('chat.confirm')}
                onPress={handleConfirmModalConfirm}
                style={styles.modalButton}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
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
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleMine: { backgroundColor: colors.primary },
  bubbleText: { fontSize: fontSizes.md, color: colors.text },
  bubbleTextMine: { color: colors.primaryText },
  bubbleTime: { fontSize: 11, color: colors.textMuted, marginTop: spacing.xs, alignSelf: 'flex-end' },
  bubbleTimeMine: { color: colors.primaryText, opacity: 0.8 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: spacing.sm,
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  inputWrap: { flex: 1, marginBottom: -spacing.md },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: { opacity: 0.4 },
  sendButtonPressed: { opacity: 0.85 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(36, 31, 22, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  modalTitle: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.text },
  modalBody: {
    marginTop: spacing.sm,
    fontSize: fontSizes.sm,
    color: colors.textMuted,
    lineHeight: fontSizes.sm * 1.5,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  modalButton: { flex: 1 },
});
