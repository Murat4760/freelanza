import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { t } from '../i18n';
import { DISTRICTS, districtLabel } from '../lib/districts';
import type { District } from '../types/models';
import { colors, fontSizes, radii, spacing } from '../theme';

export interface DistrictPickerProps {
  label: string;
  value: District | null;
  onChange: (d: District) => void;
  error?: string | null;
  /** Shown while nothing is picked. Defaults to "İlçe seç". */
  placeholder?: string;
}

// Same look and behaviour as CategoryPicker. The option list is longer (11
// rows), so it scrolls inside the sheet, and the backdrop is a sibling behind
// the sheet rather than a wrapper, so it can't swallow the scroll gesture.
export default function DistrictPicker({
  label,
  value,
  onChange,
  error,
  placeholder,
}: DistrictPickerProps) {
  const [open, setOpen] = useState(false);

  const select = (d: District) => {
    onChange(d);
    setOpen(false);
  };

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity
        accessibilityRole="button"
        style={[styles.field, !!error && styles.fieldError]}
        onPress={() => setOpen(true)}
        activeOpacity={0.8}
      >
        <Text style={value ? styles.value : styles.placeholder}>
          {value ? districtLabel(value) : (placeholder ?? t('district.placeholder'))}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </TouchableOpacity>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
          />
          <View style={styles.sheet}>
            <ScrollView>
              {DISTRICTS.map((option) => (
                <TouchableOpacity
                  key={option}
                  style={styles.option}
                  onPress={() => select(option)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: value === option }}
                >
                  <Text style={styles.optionLabel}>{districtLabel(option)}</Text>
                  {value === option ? (
                    <Ionicons name="checkmark" size={18} color={colors.primary} />
                  ) : null}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: spacing.md },
  label: {
    fontSize: fontSizes.sm,
    fontWeight: '600',
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  field: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldError: { borderColor: colors.danger },
  value: { fontSize: fontSizes.md, color: colors.text },
  placeholder: { fontSize: fontSizes.md, color: colors.textMuted },
  error: {
    color: colors.danger,
    fontSize: fontSizes.sm,
    marginTop: spacing.xs,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    paddingVertical: spacing.sm,
    maxHeight: '80%',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  optionLabel: { fontSize: fontSizes.md, color: colors.text },
});
