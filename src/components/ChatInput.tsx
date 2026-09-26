import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { t } from '../i18n';
import { colors, fontSizes, radii, spacing } from '../theme';

/** Mirrors the messages.content CHECK (char_length between 1 and 4000). */
export const MESSAGE_MAX = 4000;

const SEND_SIZE = 44;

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
        style={({ pressed }) => [
          styles.sendButton,
          !canSend && styles.sendButtonDisabled,
          pressed && canSend && styles.sendButtonPressed,
        ]}
        onPress={onSend}
        disabled={!canSend}
      >
        <Ionicons name="arrow-up" size={20} color={colors.primaryText} />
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
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: { opacity: 0.4 },
  sendButtonPressed: { opacity: 0.85 },
});
