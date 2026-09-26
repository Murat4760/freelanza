import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../i18n';
import { useBlockState } from '../../lib/blocks';
import { districtLabel } from '../../lib/districts';
import { friendlyError } from '../../lib/errors';
import { initials } from '../../lib/initials';
import { formatRating } from '../../lib/ratings';
import { supabase } from '../../lib/supabase';
import { colors, fontSizes, radii, spacing } from '../../theme';
import type { Profile, ProfileRating, ReviewRow } from '../../types/models';
import type { PublicProfileStackParamList } from '../../types/navigation';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import EmptyState from '../../components/EmptyState';
import LoadingView from '../../components/LoadingView';
import ReviewItem from '../../components/ReviewItem';
import SafetyMenu from '../../components/SafetyMenu';
import Stars from '../../components/Stars';
import { toast } from '../../components/Toast';

// Registered in three stacks (business gigs, messages, freelancer feed); it
// only reads its own params, so it's typed against a one-screen param list.
type Props = NativeStackScreenProps<PublicProfileStackParamList, 'PublicProfile'>;

type PublicProfile = Pick<
  Profile,
  'id' | 'role' | 'full_name' | 'district' | 'bio' | 'instagram' | 'skills' | 'deleted_at'
>;

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: PublicProfile | null };

export default function PublicProfileScreen({ route, navigation }: Props) {
  const { userId, gigId } = route.params;
  const { profile: me } = useAuth();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [rating, setRating] = useState<ProfileRating | null>(null);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [opening, setOpening] = useState(false);
  // Same double-tap guard as BrowseGigsScreen.
  const openingRef = useRef(false);

  const {
    iBlocked,
    refresh: refreshBlock,
    setState: setBlockState,
  } = useBlockState(me && me.id !== userId ? userId : null);

  const handleBlockChange = useCallback(
    (nowBlocked: boolean) => {
      setBlockState({ iBlocked: nowBlocked, blocked: nowBlocked });
      void refreshBlock();
    },
    [refreshBlock, setBlockState]
  );

  // "…" (report / block) once we know it's someone else's live profile (T12).
  const menuTarget =
    state.status === 'ready' && state.profile && !state.profile.deleted_at && me?.id !== userId
      ? state.profile
      : null;
  const myId = me?.id ?? null;
  useEffect(() => {
    navigation.setOptions({
      title: t('publicProfile.title'),
      headerRight:
        menuTarget && myId
          ? () => (
              <SafetyMenu
                myId={myId}
                otherId={menuTarget.id}
                otherName={menuTarget.full_name}
                iBlocked={iBlocked}
                onBlockChange={handleBlockChange}
              />
            )
          : undefined,
    });
  }, [navigation, menuTarget, myId, iBlocked, handleBlockChange]);

  const load = useCallback(async (): Promise<void> => {
    setState({ status: 'loading' });
    const [profileRes, ratingRes, reviewsRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, role, full_name, district, bio, instagram, skills, deleted_at')
        .eq('id', userId)
        .maybeSingle(),
      supabase.from('profile_ratings').select('*').eq('reviewee_id', userId).maybeSingle(),
      supabase
        .from('reviews')
        .select('*, profiles:reviewer_id(full_name)')
        .eq('reviewee_id', userId)
        .order('created_at', { ascending: false }),
    ]);
    const failure = profileRes.error ?? ratingRes.error ?? reviewsRes.error;
    if (failure) {
      setState({ status: 'error', message: friendlyError(failure) });
      return;
    }
    setRating((ratingRes.data as unknown as ProfileRating) ?? null);
    setReviews((reviewsRes.data ?? []) as unknown as ReviewRow[]);
    setState({ status: 'ready', profile: (profileRes.data as PublicProfile | null) ?? null });
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openInstagram = useCallback((handle: string) => {
    Linking.openURL(`https://instagram.com/${encodeURIComponent(handle)}`).catch(() => {
      toast.error(t('publicProfile.instagramFailed'));
    });
  }, []);

  // The business opened an applicant from its gig: jump to their chat in the
  // Messages tab. The interests trigger (T07) created it, so it should exist.
  const openChat = useCallback(
    async (target: PublicProfile): Promise<void> => {
      if (!gigId || openingRef.current) return;
      openingRef.current = true;
      setOpening(true);
      const { data, error } = await supabase
        .from('conversations')
        .select('id, gigs(title)')
        .eq('gig_id', gigId)
        .eq('freelancer_id', target.id)
        .maybeSingle();
      openingRef.current = false;
      setOpening(false);
      if (error) {
        toast.error(friendlyError(error));
        return;
      }
      const row = data as unknown as { id: string; gigs: { title: string } | null } | null;
      if (!row) {
        toast.error(t('publicProfile.noConversation'));
        return;
      }
      // Across tabs: the parent is the tab navigator. initial: false keeps the
      // conversations list underneath, so "back" lands somewhere sensible.
      navigation.getParent()?.navigate('MessagesTab', {
        screen: 'ChatThread',
        initial: false,
        params: {
          conversationId: row.id,
          gigTitle: row.gigs?.title ?? '',
          otherPartyId: target.id,
          otherPartyName: target.full_name,
        },
      });
    },
    [gigId, navigation]
  );

  if (state.status === 'loading') return <LoadingView />;

  if (state.status === 'error') {
    return (
      <View style={styles.centered}>
        <EmptyState
          title={t('publicProfile.loadFailedTitle')}
          message={state.message}
          actionLabel={t('common.retry')}
          onAction={() => void load()}
        />
      </View>
    );
  }

  const person = state.profile;
  if (!person) {
    return (
      <View style={styles.centered}>
        <EmptyState
          title={t('publicProfile.notFoundTitle')}
          message={t('publicProfile.notFoundMessage')}
        />
      </View>
    );
  }

  if (person.deleted_at) {
    return (
      <View style={styles.centered}>
        <EmptyState
          title={t('publicProfile.deletedTitle')}
          message={t('publicProfile.deletedMessage')}
        />
      </View>
    );
  }

  const canMessage =
    !!gigId && me?.role === 'business' && person.role === 'freelancer' && me.id !== person.id;

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={reviews}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <ReviewItem review={item} />}
      ListHeaderComponent={
        <>
          <View style={styles.card}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials(person.full_name)}</Text>
            </View>
            <Text style={styles.name}>{person.full_name}</Text>
            <Badge
              label={t(
                person.role === 'business' ? 'profile.roleBusiness' : 'profile.roleFreelancer'
              )}
              tone="neutral"
            />
            {rating && rating.review_count > 0 ? (
              <View style={styles.ratingRow}>
                <Stars rating={rating.average_rating ?? 0} size={18} />
                <Text style={styles.ratingText}>
                  {t(
                    rating.review_count === 1
                      ? 'profile.ratingSummary.one'
                      : 'profile.ratingSummary.other',
                    {
                      rating: formatRating(rating.average_rating ?? 0),
                      count: rating.review_count,
                    }
                  )}
                </Text>
              </View>
            ) : (
              <Text style={styles.noRatingText}>{t('profile.noReviews')}</Text>
            )}
            {person.district || person.instagram ? (
              <View style={styles.metaRow}>
                {person.district ? (
                  <View style={styles.metaItem}>
                    <Ionicons name="location-outline" size={16} color={colors.textMuted} />
                    <Text style={styles.metaText}>{districtLabel(person.district)}</Text>
                  </View>
                ) : null}
                {person.instagram ? (
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={t('publicProfile.instagramA11y', {
                      handle: person.instagram,
                    })}
                    hitSlop={spacing.sm}
                    onPress={() => openInstagram(person.instagram as string)}
                    style={({ pressed }) => [styles.metaItem, pressed && styles.pressed]}
                  >
                    <Ionicons name="logo-instagram" size={16} color={colors.primary} />
                    <Text style={styles.linkText}>
                      {t('profileFields.instagramHandle', { handle: person.instagram })}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {person.bio ? <Text style={styles.bio}>{person.bio}</Text> : null}
            {person.skills && person.skills.length > 0 ? (
              <View style={styles.skillsRow}>
                {person.skills.map((skill, index) => (
                  <View key={`${index}-${skill}`} style={styles.skillChip}>
                    <Text style={styles.skillText}>{skill}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          {canMessage ? (
            <Button
              title={t('publicProfile.sendMessage')}
              loading={opening}
              onPress={() => void openChat(person)}
              style={styles.messageButton}
            />
          ) : null}

          {reviews.length > 0 ? (
            <Text style={styles.sectionHeader}>{t('publicProfile.reviews')}</Text>
          ) : null}
        </>
      }
      ListEmptyComponent={
        <View style={styles.emptyWrap}>
          <EmptyState
            title={t('profile.noReviews')}
            message={t('publicProfile.noReviewsMessage')}
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flexGrow: 1,
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  centered: { flex: 1, backgroundColor: colors.bg },
  emptyWrap: { flexGrow: 1, justifyContent: 'center' },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
    alignItems: 'center',
  },
  avatar: {
    width: spacing.xl * 2,
    height: spacing.xl * 2,
    borderRadius: spacing.xl,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.primaryText,
    fontSize: fontSizes.xl,
    fontWeight: '700',
  },
  name: {
    fontSize: fontSizes.xl,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  ratingText: { fontSize: fontSizes.sm, color: colors.textMuted },
  noRatingText: { fontSize: fontSizes.sm, color: colors.textMuted, marginTop: spacing.sm },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  metaText: { fontSize: fontSizes.sm, color: colors.textMuted },
  linkText: { fontSize: fontSizes.sm, color: colors.primary, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  bio: {
    marginTop: spacing.md,
    fontSize: fontSizes.md,
    color: colors.text,
    textAlign: 'center',
    lineHeight: fontSizes.md * 1.4,
  },
  skillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  skillChip: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  skillText: { fontSize: fontSizes.sm, color: colors.text },
  messageButton: { marginTop: spacing.lg },
  sectionHeader: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    fontSize: fontSizes.lg,
    fontWeight: '700',
    color: colors.text,
  },
});
