import { useCallback, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { t, type TranslationKey } from '../i18n';
import {
  REPORT_CATEGORIES,
  REPORT_REASON_MAX,
  blockUser,
  reportUser,
  unblockUser,
  type ReportCategory,
} from '../lib/blocks';
import { friendlyError } from '../lib/errors';
import * as haptics from '../lib/haptics';
import { charLength } from '../lib/profileFields';
import { colors, fontSizes, radii, spacing } from '../theme';
import Button from './Button';
import { toast } from './Toast';

const CATEGORY_LABELS: Record<ReportCategory, TranslationKey> = {
  spam: 'safety.category.spam',
  harassment: 'safety.category.harassment',
  inappropriate: 'safety.category.inappropriate',
  scam: 'safety.category.scam',
  other: 'safety.category.other',
};

export interface SafetyMenuProps {
  myId: string;
  otherId: string;
  otherName: string;
  /** the caller has blocked this person */
  iBlocked: boolean;
  /** called after a block or unblock went through */
  onBlockChange: (iBlocked: boolean) => void;
}

/**
 * The "…" header button: report the other person, or block / unblock them.
 * Used in the chat header and on a public profile.
 */
export default function SafetyMenu({
  myId,
  otherId,
  otherName,
  iBlocked,
  onBlockChange,
}: SafetyMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [note, setNote] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // Ref guards, same as BrowseGigsScreen: state alone can't stop a second tap
  // that lands before React re-renders.
  const sendingRef = useRef(false);
  const blockingRef = useRef(false);

  const openReport = useCallback(() => {
    setMenuOpen(false);
    setCategory(null);
    setNote('');
    setFieldError(null);
    setReportOpen(true);
  }, []);

  const submitReport = useCallback(async (): Promise<void> => {
    if (sendingRef.current) return;
    if (!category) {
      setFieldError(t('safety.reportCategoryRequired'));
      return;
    }
    const reason = note.trim();
    if (charLength(reason) > REPORT_REASON_MAX) {
      setFieldError(t('safety.reportNoteTooLong', { max: REPORT_REASON_MAX }));
      return;
    }
    sendingRef.current = true;
    setSending(true);
    const error = await reportUser(myId, otherId, category, reason || null);
    sendingRef.current = false;
    setSending(false);
    if (error) {
      toast.error(friendlyError(error));
      return;
    }
    setReportOpen(false);
    haptics.success();
    toast.success(t('safety.reportSent'));
  }, [category, myId, note, otherId]);

  const toggleBlock = useCallback(async (): Promise<void> => {
    if (blockingRef.current) return;
    blockingRef.current = true;
    const error = iBlocked ? await unblockUser(myId, otherId) : await blockUser(myId, otherId);
    blockingRef.current = false;
    if (error) {
      toast.error(friendlyError(error));
      return;
    }
    haptics.success();
    toast.success(t(iBlocked ? 'safety.unblockDone' : 'safety.blockDone'));
    onBlockChange(!iBlocked);
  }, [iBlocked, myId, onBlockChange, otherId]);

  const confirmBlock = useCallback(() => {
    setMenuOpen(false);
    Alert.alert(
      t(iBlocked ? 'safety.unblockConfirmTitle' : 'safety.blockConfirmTitle'),
      t(iBlocked ? 'safety.unblockConfirmMessage' : 'safety.blockConfirmMessage', {
        name: otherName,
      }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t(iBlocked ? 'safety.unblock' : 'safety.block'),
          style: 'destructive',
          onPress: () => void toggleBlock(),
        },
      ]
    );
  }, [iBlocked, otherName, toggleBlock]);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('safety.menuA11y')}
        hitSlop={spacing.sm}
        onPress={() => setMenuOpen(true)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <Ionicons name="ellipsis-vertical" size={20} color={colors.text} />
      </Pressable>

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setMenuOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
          />
          <View style={styles.sheet}>
            <Pressable
              accessibilityRole="button"
              onPress={openReport}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}
            >
              <Ionicons name="flag-outline" size={20} color={colors.text} />
              <Text style={styles.optionLabel}>{t('safety.report')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={confirmBlock}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}
            >
              <Ionicons
                name={iBlocked ? 'lock-open-outline' : 'ban-outline'}
                size={20}
                color={colors.danger}
              />
              <Text style={[styles.optionLabel, styles.danger]}>
                {t(iBlocked ? 'safety.unblock' : 'safety.block')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        visible={reportOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setReportOpen(false)}
      >
        {/* Top-aligned so the keyboard never covers the note field. */}
        <View style={[styles.backdrop, styles.backdropTop]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setReportOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
          />
          <View style={styles.card}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.title}>{t('safety.reportTitle')}</Text>
              <Text style={styles.body}>{t('safety.reportPrivacy', { name: otherName })}</Text>
              {REPORT_CATEGORIES.map((option) => {
                const selected = category === option;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setCategory(option);
                      setFieldError(null);
                    }}
                    style={({ pressed }) => [
                      styles.reason,
                      selected && styles.reasonSelected,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={20}
                      color={selected ? colors.primary : colors.textMuted}
                    />
                    <Text style={styles.reasonLabel}>{t(CATEGORY_LABELS[option])}</Text>
                  </Pressable>
                );
              })}
              <Text style={styles.noteLabel}>
                {t('safety.reportNoteLabel', { count: charLength(note), max: REPORT_REASON_MAX })}
              </Text>
              <TextInput
                style={styles.note}
                value={note}
                onChangeText={(text) => {
                  setNote(text);
                  setFieldError(null);
                }}
                placeholder={t('safety.reportNotePlaceholder')}
                placeholderTextColor={colors.textMuted}
                accessibilityLabel={t('safety.reportNoteA11y')}
                multiline
              />
              {fieldError ? <Text style={styles.error}>{fieldError}</Text> : null}
              <View style={styles.actions}>
                <Button
                  title={t('common.cancel')}
                  variant="secondary"
                  onPress={() => setReportOpen(false)}
                  style={styles.action}
                />
                <Button
                  title={t('safety.reportSubmit')}
                  loading={sending}
                  onPress={() => void submitReport()}
                  style={styles.action}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { padding: spacing.xs },
  pressed: { opacity: 0.7 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(36, 31, 22, 0.5)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  backdropTop: { justifyContent: 'flex-start', paddingTop: spacing.xl * 2 },
  sheet: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    paddingVertical: spacing.sm,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  optionLabel: { fontSize: fontSizes.md, color: colors.text },
  danger: { color: colors.danger },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: spacing.lg,
    maxHeight: '85%',
  },
  title: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.text },
  body: {
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
    fontSize: fontSizes.sm,
    color: colors.textMuted,
    lineHeight: fontSizes.sm * 1.5,
  },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
  },
  reasonSelected: { backgroundColor: colors.bg },
  reasonLabel: { fontSize: fontSizes.md, color: colors.text },
  noteLabel: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
    fontSize: fontSizes.sm,
    fontWeight: '600',
    color: colors.textMuted,
  },
  note: {
    minHeight: 80,
    textAlignVertical: 'top',
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.sm,
    fontSize: fontSizes.md,
    color: colors.text,
  },
  error: { marginTop: spacing.xs, fontSize: fontSizes.sm, color: colors.danger },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  action: { flex: 1 },
});
