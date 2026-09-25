import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { t } from '../i18n';
import { CATEGORIES, categoryLabel } from '../lib/categories';
import type { GigCategory } from '../types/models';
import { colors, fontSizes, radii, spacing } from '../theme';

export interface CategoryPickerProps {
  label: string;
  value: GigCategory | null;
  onChange: (c: GigCategory) => void;
  error?: string | null;
}

export default function CategoryPicker({ label, value, onChange, error }: CategoryPickerProps) {
  const [open, setOpen] = useState(false);

  const select = (c: GigCategory) => {
    onChange(c);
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
          {value ? categoryLabel(value) : t('components.categoryPlaceholder')}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </TouchableOpacity>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet}>
            {CATEGORIES.map((option) => (
              <TouchableOpacity
                key={option.value}
                style={styles.option}
                onPress={() => select(option.value)}
              >
                <Text style={styles.optionLabel}>{option.label}</Text>
                {value === option.value ? (
                  <Ionicons name="checkmark" size={18} color={colors.primary} />
                ) : null}
              </TouchableOpacity>
            ))}
          </Pressable>
        </Pressable>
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
