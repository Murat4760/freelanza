import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Button from '../../components/Button';
import TextField from '../../components/TextField';
import { toast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../i18n';
import { friendlyError } from '../../lib/errors';
import * as haptics from '../../lib/haptics';
import { supabase } from '../../lib/supabase';
import { colors, fontSizes, spacing } from '../../theme';

/**
 * Turkish-aware match for the typed confirmation word: "sil", "Sil", "SİL"
 * and a dotless "SIL" all count. String.toLocaleUpperCase('tr-TR') depends on
 * the JS engine's Intl data, so the dotted i is mapped by hand.
 */
function matchesConfirmWord(input: string, word: string): boolean {
  const upper = (value: string) => value.trim().replace(/i/g, 'İ').toUpperCase();
  const typed = upper(input);
  const target = upper(word);
  return typed === target || typed.replace(/İ/g, 'I') === target.replace(/İ/g, 'I');
}

export default function DeleteAccountScreen() {
  const { signOut } = useAuth();
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  // Same double-tap guard as BrowseGigsScreen.
  const deletingRef = useRef(false);

  const confirmWord = t('deleteAccount.confirmWord');
  const confirmed = matchesConfirmWord(typed, confirmWord);

  const handleDelete = useCallback(async (): Promise<void> => {
    if (!confirmed || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    // The Edge Function takes the user from the session's JWT, never from a body.
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error) {
      deletingRef.current = false;
      setDeleting(false);
      haptics.warning();
      toast.error(friendlyError(error));
      return;
    }
    // The server already revoked every session; this clears the local one and
    // the gate swaps to the sign-in screen (unmounting this one).
    await signOut();
  }, [confirmed, signOut]);

  return (
    <KeyboardAwareScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.lg}
    >
      <Text style={styles.title}>{t('deleteAccount.heading')}</Text>
      <Text style={styles.body}>{t('deleteAccount.consequences')}</Text>
      <TextField
        label={t('deleteAccount.typeToConfirm', { word: confirmWord })}
        value={typed}
        onChangeText={setTyped}
        placeholder={confirmWord}
        autoCapitalize="none"
      />
      <Button
        title={t('deleteAccount.submit')}
        variant="danger"
        disabled={!confirmed}
        loading={deleting}
        onPress={() => void handleDelete()}
      />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  title: { fontSize: fontSizes.xl, fontWeight: '700', color: colors.text },
  body: {
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
    fontSize: fontSizes.md,
    color: colors.text,
    lineHeight: fontSizes.md * 1.5,
  },
});
