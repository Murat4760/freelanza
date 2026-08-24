import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { ensureConversation } from '../../lib/conversations';
import { supabase } from '../../lib/supabase';
import { colors, fontSizes, radii, spacing } from '../../theme';
import type { ConversationListItem, ConversationSummary } from '../../types/models';
import type { MessagesStackParamList } from '../../types/navigation';
import EmptyState from '../../components/EmptyState';
import ErrorText from '../../components/ErrorText';
import LoadingView from '../../components/LoadingView';

type Props = NativeStackScreenProps<MessagesStackParamList, 'ConversationsList'>;

function formatTime(iso: string): string {
  const date = new Date(iso);
  const isToday = date.toDateString() === new Date().toDateString();
  return isToday
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString();
}

function ConversationRow({
  item,
  onPress,
}: {
  item: ConversationListItem;
  onPress: (item: ConversationListItem) => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={() => onPress(item)}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{item.other_party_name.charAt(0).toUpperCase()}</Text>
      </View>
      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <Text style={styles.name} numberOfLines={1}>
            {item.other_party_name}
          </Text>
          {item.last_message_at ? (
            <Text style={styles.time}>{formatTime(item.last_message_at)}</Text>
          ) : null}
        </View>
        <Text style={styles.gigTitle} numberOfLines={1}>
          {item.gig_title}
        </Text>
        <Text
          style={[styles.preview, item.unread_count > 0 && styles.previewUnread]}
          numberOfLines={1}
        >
          {item.last_message ?? 'No messages yet — say hello.'}
        </Text>
      </View>
      {item.unread_count > 0 ? (
        <View style={styles.unreadDot}>
          <Text style={styles.unreadDotText}>
            {item.unread_count > 9 ? '9+' : item.unread_count}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

async function reconcileFreelancerConversations(freelancerId: string): Promise<void> {
  // Best-effort: covers the case where the insert in BrowseGigsScreen's
  // handleInterest failed silently (e.g. offline tap) — no-op if all
  // matches already have a conversation row (unique constraint + ignoreDuplicates).
  const { data } = await supabase
    .from('interests')
    .select('gig_id, gigs(business_id)')
    .eq('freelancer_id', freelancerId);
  const rows = (data ?? []) as unknown as { gig_id: string; gigs: { business_id: string } | null }[];
  await Promise.all(
    rows
      .filter((row) => row.gigs)
      .map((row) => ensureConversation(row.gig_id, row.gigs!.business_id, freelancerId))
  );
}

export default function ConversationsListScreen({ navigation }: Props) {
  const { profile } = useAuth();
  const [items, setItems] = useState<ConversationListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (mode: 'initial' | 'refresh'): Promise<void> => {
      if (!profile) return;
      if (mode === 'refresh') setRefreshing(true);
      else setLoading(true);

      if (profile.role === 'freelancer') {
        await reconcileFreelancerConversations(profile.id);
      }

      const { data, error: loadError } = await supabase
        .from('conversation_summaries')
        .select('*')
        .order('last_message_at', { ascending: false, nullsFirst: false });

      if (loadError) {
        setError(loadError.message);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const summaries = (data ?? []) as unknown as ConversationSummary[];
      const otherIds = Array.from(
        new Set(
          summaries.map((s) => (profile.role === 'business' ? s.freelancer_id : s.business_id))
        )
      );

      let names = new Map<string, string>();
      if (otherIds.length > 0) {
        const { data: profiles, error: profileError } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', otherIds);
        if (profileError) {
          setError(profileError.message);
          setLoading(false);
          setRefreshing(false);
          return;
        }
        names = new Map(
          ((profiles ?? []) as { id: string; full_name: string }[]).map((p) => [p.id, p.full_name])
        );
      }

      setItems(
        summaries.map((s) => {
          const otherId = profile.role === 'business' ? s.freelancer_id : s.business_id;
          return {
            ...s,
            other_party_id: otherId,
            other_party_name: names.get(otherId) ?? 'Unknown',
          };
        })
      );
      setError(null);
      setLoading(false);
      setRefreshing(false);
    },
    [profile]
  );

  useEffect(() => {
    void load('initial');
  }, [load]);

  // Re-fetch on focus so unread counts / new matches show up when returning
  // from a chat thread or the browse-gigs tab.
  useFocusEffect(
    useCallback(() => {
      void load('initial');
    }, [load])
  );

  const openThread = useCallback(
    (item: ConversationListItem) => {
      navigation.navigate('ChatThread', {
        conversationId: item.conversation_id,
        gigTitle: item.gig_title,
        otherPartyId: item.other_party_id,
        otherPartyName: item.other_party_name,
      });
    },
    [navigation]
  );

  if (!profile) return null;
  if (loading) return <LoadingView />;

  return (
    <View style={styles.screen}>
      {error ? (
        <View style={styles.errorBar}>
          <ErrorText message={error} />
        </View>
      ) : null}
      <FlatList
        data={items}
        keyExtractor={(item) => item.conversation_id}
        renderItem={({ item }) => <ConversationRow item={item} onPress={openThread} />}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void load('refresh');
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <EmptyState
              title="No conversations yet"
              message={
                profile.role === 'business'
                  ? 'Once a freelancer expresses interest in your gig, you can message them here.'
                  : "Tap \"I'm Interested\" on a gig to start a conversation with the business."
              }
            />
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  listContent: { flexGrow: 1, padding: spacing.md },
  errorBar: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  emptyWrap: { flexGrow: 1, justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  rowPressed: { opacity: 0.85 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.primaryText, fontSize: fontSizes.lg, fontWeight: '700' },
  rowBody: { flex: 1, minWidth: 0 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { flex: 1, fontSize: fontSizes.md, fontWeight: '700', color: colors.text },
  time: { fontSize: fontSizes.sm, color: colors.textMuted, marginLeft: spacing.sm },
  gigTitle: { fontSize: fontSizes.sm, color: colors.textMuted, marginTop: 2 },
  preview: { fontSize: fontSizes.sm, color: colors.textMuted, marginTop: 2 },
  previewUnread: { color: colors.text, fontWeight: '600' },
  unreadDot: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 5,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadDotText: { color: colors.primaryText, fontSize: fontSizes.sm, fontWeight: '700' },
});
