import { useCallback, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, fontSizes, radii, spacing } from '../theme';

export interface OtpInputProps {
  value: string;
  /** receives digits only, never longer than `length` */
  onChangeCode: (code: string) => void;
  /** fires once when the code reaches `length` digits (typed, pasted or autofilled) */
  onComplete?: (code: string) => void;
  length?: number;
  hasError?: boolean;
  autoFocus?: boolean;
  accessibilityLabel: string;
}

// One real TextInput, invisible and stretched over the boxes, instead of one
// input per box: Android's paste menu, keyboard clipboard chips and one-time
// code autofill all target a single field, and backspace naturally walks back
// through the digits. The boxes only render `value`.
export default function OtpInput({
  value,
  onChangeCode,
  onComplete,
  length = 6,
  hasError = false,
  autoFocus = true,
  accessibilityLabel,
}: OtpInputProps) {
  const [focused, setFocused] = useState(false);

  const handleChangeText = useCallback(
    (text: string) => {
      const digits = text.replace(/\D/g, '').slice(0, length);
      onChangeCode(digits);
      if (digits.length === length && digits !== value) onComplete?.(digits);
    },
    [length, onChangeCode, onComplete, value]
  );

  // The box the next digit lands in (the last one once the code is full).
  const activeIndex = Math.min(value.length, length - 1);

  return (
    <View style={styles.row}>
      {Array.from({ length }, (_, index) => (
        <View
          key={index}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[
            styles.box,
            focused && index === activeIndex && styles.boxActive,
            hasError && styles.boxError,
          ]}
        >
          <Text style={styles.digit}>{value[index] ?? ''}</Text>
        </View>
      ))}
      <TextInput
        style={styles.hiddenInput}
        value={value}
        onChangeText={handleChangeText}
        maxLength={length}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        autoFocus={autoFocus}
        caretHidden
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={accessibilityLabel}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  box: {
    flex: 1,
    maxWidth: 52,
    height: 56,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxActive: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  boxError: {
    borderColor: colors.danger,
  },
  digit: {
    fontSize: fontSizes.xl,
    fontWeight: '700',
    color: colors.text,
  },
  // Covers the boxes so a tap anywhere focuses it and a long press offers
  // Paste. The 1pt text keeps the cursor at the end wherever the tap lands.
  hiddenInput: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0,
    fontSize: 1,
    color: 'transparent',
  },
});
