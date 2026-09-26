import React, { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../i18n';
import { friendlyError } from '../../lib/errors';
import { supabase } from '../../lib/supabase';
import { colors, fontSizes, spacing } from '../../theme';
import type { MessagesStackParamList } from '../../types/navigation';
import Button from '../../components/Button';
import ErrorText from '../../components/ErrorText';
import TextField from '../../components/TextField';

type Props = NativeStackScreenProps<MessagesStackParamList, 'ReviewForm'>;

/** Postgres unique_violation — a review for this conversation already exists. */
const UNIQUE_VIOLATION = '23505';

function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          accessibilityRole="button"
          accessibilityLabel={t(n === 1 ? 'review.starLabel.one' : 'review.starLabel.other', {
            count: n,
          })}
          onPress={() => onChange(n)}
          hitSlop={8}
        >
          <Ionicons
            name={n <= value ? 'star' : 'star-outline'}
            size={36}
            color={n <= value ? colors.primary : colors.border}
          />
        </Pressable>
      ))}
    </View>
  );
}

export default function ReviewFormScreen({ route, navigation }: Props) {
  const { conversationId, gigId, revieweeId, revieweeName } = route.params;
  const { profile } = useAuth();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Same state-vs-ref timing gap as BrowseGigsScreen/ChatThreadScreen: two
  // rapid taps can both read `submitting` as false before the first tap's
  // setSubmitting(true) commits. The DB unique constraint keeps a duplicate
  // insert harmless, but without this guard both calls would reach
  // navigation.goBack(), popping two screens instead of one.
  const submittingRef = useRef(false);

  const handleSubmit = useCallback(async (): Promise<void> => {
    if (!profile || rating < 1 || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    const { error: insertError } = await supabase.from('reviews').insert({
      conversation_id: conversationId,
      gig_id: gigId,
      reviewer_id: profile.id,
      reviewee_id: revieweeId,
      rating,
      comment: comment.trim() || null,
    });

    // A unique violation means this review was already submitted (e.g. a
    // retried tap) — the intended end state either way.
    if (insertError && insertError.code !== UNIQUE_VIOLATION) {
      setError(friendlyError(insertError));
      submittingRef.current = false;
      setSubmitting(false);
      return;
    }
    navigation.goBack();
  }, [comment, conversationId, gigId, navigation, profile, rating, revieweeId]);

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{t('review.title', { name: revieweeName })}</Text>
      <Text style={styles.subtitle}>{t('review.subtitle')}</Text>

      <StarPicker value={rating} onChange={setRating} />

      <TextField
        label={t('review.commentLabel')}
        value={comment}
        onChangeText={setComment}
        placeholder={t('review.commentPlaceholder')}
        multiline
      />

      <ErrorText message={error} />

      <Button
        title={t('review.submit')}
        loading={submitting}
        disabled={rating < 1 || submitting}
        onPress={() => void handleSubmit()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: spacing.md },
  title: { fontSize: fontSizes.xl, fontWeight: '700', color: colors.text },
  subtitle: {
    fontSize: fontSizes.sm,
    color: colors.textMuted,
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
    lineHeight: fontSizes.sm * 1.5,
  },
  stars: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
});
