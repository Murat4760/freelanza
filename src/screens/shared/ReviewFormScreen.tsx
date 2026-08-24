import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '../../context/AuthContext';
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
          accessibilityLabel={`${n} star${n === 1 ? '' : 's'}`}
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

  const handleSubmit = useCallback(async (): Promise<void> => {
    if (!profile || rating < 1) return;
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
      setError(insertError.message);
      setSubmitting(false);
      return;
    }
    navigation.goBack();
  }, [comment, conversationId, gigId, navigation, profile, rating, revieweeId]);

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Rate {revieweeName}</Text>
      <Text style={styles.subtitle}>
        This review is honor-system — both sides confirmed the job is done, but it isn't verified
        by payment or escrow.
      </Text>

      <StarPicker value={rating} onChange={setRating} />

      <TextField
        label="Comment (optional)"
        value={comment}
        onChangeText={setComment}
        placeholder="How did it go?"
        multiline
      />

      <ErrorText message={error} />

      <Button
        title="Submit review"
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
