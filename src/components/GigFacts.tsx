import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import Badge from './Badge';
import { t } from '../i18n';
import { districtLabel } from '../lib/districts';
import { formatPrice } from '../lib/price';
import type { Gig } from '../types/models';
import { colors, fontSizes, spacing } from '../theme';

export interface GigFactsProps {
  gig: Pick<Gig, 'district' | 'is_onsite' | 'price_try'>;
}

// The at-a-glance line on a gig card: on-site/remote badge, district, price.
// District and price are left out when a gig (posted before T10) has none.
export default function GigFacts({ gig }: GigFactsProps) {
  return (
    <View style={styles.row}>
      <Badge label={gig.is_onsite ? t('gigFields.onsite') : t('gigFields.remote')} />
      {gig.district ? (
        <View style={styles.district}>
          <Ionicons name="location-outline" size={14} color={colors.textMuted} />
          <Text style={styles.districtText}>{districtLabel(gig.district)}</Text>
        </View>
      ) : null}
      {gig.price_try !== null ? (
        <Text style={styles.price}>{formatPrice(gig.price_try)}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  district: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  districtText: { fontSize: fontSizes.sm, color: colors.textMuted },
  price: { fontSize: fontSizes.md, fontWeight: '700', color: colors.text },
});
