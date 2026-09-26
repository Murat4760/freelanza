import { Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '../i18n';
import { useRatings } from '../lib/ratings';
import { colors, fontSizes } from '../theme';
import { RatingInline } from './Stars';

export interface ChatHeaderTitleProps {
  gigTitle: string;
  otherPartyId: string;
  otherPartyName: string;
  onPress: () => void;
}

/** Chat header: the gig on top, the other person + their rating below; tap opens their profile. */
export default function ChatHeaderTitle({
  gigTitle,
  otherPartyId,
  otherPartyName,
  onPress,
}: ChatHeaderTitleProps) {
  const ratings = useRatings([otherPartyId]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={t('publicProfile.openHint')}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.wrap, pressed && styles.pressed]}
    >
      <Text style={styles.title} numberOfLines={1}>
        {gigTitle}
      </Text>
      <View style={styles.subRow}>
        <Text style={styles.name} numberOfLines={1}>
          {otherPartyName}
        </Text>
        <RatingInline rating={ratings.get(otherPartyId)} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flexShrink: 1, maxWidth: '100%' },
  pressed: { opacity: 0.7 },
  title: { fontSize: fontSizes.md, fontWeight: '700', color: colors.text },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, fontSize: fontSizes.sm, color: colors.textMuted },
});
