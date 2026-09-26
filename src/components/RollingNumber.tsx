import { useEffect } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { fadeTiming, springs } from '../motion';

// A counter whose digits roll (T21, T24). Every digit is a vertical 0–9 strip
// clipped to one line; when the value changes, each strip springs to its new
// digit on the UI thread. Above `max` it shows "9+" (the "+" is static).
//
// Digits are keyed by their place from the right, so going 9 → 12 keeps the
// ones strip and rolls it 9 → 2 while the tens strip joins. Nothing animates
// on mount: a badge that's already there when the screen opens just sits.
//
// Reduced motion: the strip jumps to the new digit and the digit fades in.
//
// Screen readers hear the whole value once (or `accessibilityLabel`), not the
// ten digits of every strip.

export interface RollingNumberProps {
  value: number;
  /** Above this it shows `${max}+`. Default 9. */
  max?: number;
  /** Font size in px. The strip's line height is derived from it. Default 13. */
  fontSize?: number;
  color?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

interface DigitProps {
  digit: number;
  lineHeight: number;
  width: number;
  textStyle: StyleProp<TextStyle>;
}

function Digit({ digit, lineHeight, width, textStyle }: DigitProps) {
  const reduced = useReducedMotion();
  const position = useSharedValue(digit);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (position.value === digit) return;
    if (reduced) {
      position.value = digit;
      opacity.value = 0;
      opacity.value = withTiming(1, fadeTiming);
    } else {
      position.value = withSpring(digit, springs.ui);
    }
  }, [digit, reduced, position, opacity]);

  const stripStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: -position.value * lineHeight }],
  }));

  return (
    <View style={[styles.window, { height: lineHeight, width }]}>
      <Animated.View style={stripStyle}>
        {DIGITS.map((d) => (
          <Text key={d} style={[textStyle, styles.center, { lineHeight, height: lineHeight }]}>
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

export default function RollingNumber({
  value,
  max = 9,
  fontSize = 13,
  color,
  accessibilityLabel,
  style,
  textStyle,
}: RollingNumberProps) {
  const capped = Math.max(0, Math.min(Math.floor(value), max));
  const overflow = value > max;
  const digits = String(capped).split('').map(Number);
  const lineHeight = Math.round(fontSize * 1.3);
  const digitWidth = Math.ceil(fontSize * 0.64);
  const text: StyleProp<TextStyle> = [styles.text, { fontSize }, color ? { color } : null, textStyle];

  return (
    <View
      accessible
      accessibilityLabel={accessibilityLabel ?? (overflow ? `${max}+` : String(capped))}
      style={[styles.row, style]}
    >
      {digits.map((digit, i) => (
        <Digit
          key={digits.length - i}
          digit={digit}
          lineHeight={lineHeight}
          width={digitWidth}
          textStyle={text}
        />
      ))}
      {overflow ? <Text style={[text, { lineHeight, height: lineHeight }]}>+</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  window: {
    overflow: 'hidden',
  },
  text: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  center: { textAlign: 'center' },
});
