import { useCallback, useEffect } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { t } from '../i18n';
import * as haptics from '../lib/haptics';
import { durations, easings, fadeTiming, springs } from '../motion';
import { colors, fontSizes, radii, spacing } from '../theme';

/** Mirrors the messages.content CHECK (char_length between 1 and 4000). */
export const MESSAGE_MAX = 4000;

const SEND_SIZE = 44;
/** Empty input: the button sits a little smaller and faded, in the rule colour. */
const IDLE_SCALE = 0.9;
const IDLE_OPACITY = 0.55;
/** On send the arrow flicks up this far (px) and springs back. */
const NUDGE_PX = 6;

export interface ChatInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  /** A send is in flight: the button is blocked, typing stays allowed. */
  sending?: boolean;
  /** Blocks both typing and sending. */
  disabled?: boolean;
}

export default function ChatInput({
  value,
  onChangeText,
  onSend,
  sending = false,
  disabled = false,
}: ChatInputProps) {
  const canSend = value.trim().length > 0 && !sending && !disabled;
  const reduced = useReducedMotion();

  // T21: 0 = dim (nothing to send), 1 = ready. Springs between the two on the
  // UI thread; reduced motion fades the colour instead of scaling.
  const ready = useSharedValue(canSend ? 1 : 0);
  const nudge = useSharedValue(0);

  useEffect(() => {
    const target = canSend ? 1 : 0;
    ready.value = reduced ? withTiming(target, fadeTiming) : withSpring(target, springs.ui);
  }, [canSend, reduced, ready]);

  const buttonStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(ready.value, [0, 1], [colors.border, colors.primary]),
    opacity: IDLE_OPACITY + (1 - IDLE_OPACITY) * ready.value,
    transform: [{ scale: reduced ? 1 : IDLE_SCALE + (1 - IDLE_SCALE) * ready.value }],
  }));

  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -NUDGE_PX * nudge.value }],
  }));

  const handlePress = useCallback(() => {
    haptics.tap();
    if (!reduced) {
      nudge.value = withSequence(
        withTiming(1, { duration: durations.fast, easing: easings.enter }),
        withSpring(0, springs.pop)
      );
    }
    onSend();
  }, [nudge, onSend, reduced]);

  return (
    <View style={styles.bar}>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={t('chat.messagePlaceholder')}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={t('chat.messageLabel')}
        multiline
        maxLength={MESSAGE_MAX}
        editable={!disabled}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('chat.send')}
        accessibilityState={{ disabled: !canSend, busy: sending }}
        style={({ pressed }) => pressed && canSend && styles.sendButtonPressed}
        onPress={handlePress}
        disabled={!canSend}
      >
        <Animated.View style={[styles.sendButton, buttonStyle]}>
          <Animated.View style={arrowStyle}>
            <Ionicons name="arrow-up" size={20} color={colors.primaryText} />
          </Animated.View>
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: spacing.sm,
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  input: {
    flex: 1,
    minHeight: SEND_SIZE,
    // About five lines, then it scrolls inside instead of pushing the thread away.
    maxHeight: 120,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: fontSizes.md,
    color: colors.text,
    textAlignVertical: 'center',
  },
  sendButton: {
    width: SEND_SIZE,
    height: SEND_SIZE,
    borderRadius: SEND_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonPressed: { opacity: 0.85 },
});
