import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Button from '../../components/Button';
import ErrorText from '../../components/ErrorText';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../i18n';
import { friendlyError } from '../../lib/errors';
import { colors, fontSizes, spacing } from '../../theme';

// Shown when the user is signed in but their profile couldn't be fetched
// (offline, server error). Sending them to RoleSelection instead would make
// them re-create a profile that already exists.
export default function ProfileLoadErrorScreen() {
  const { profileError, retryProfile, signOut } = useAuth();

  const [retrying, setRetrying] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  // Ref guard: see BrowseGigsScreen — state alone can't stop a fast double tap.
  const busyRef = useRef(false);

  const handleRetry = useCallback(async (): Promise<void> => {
    if (busyRef.current) return;
    busyRef.current = true;
    setRetrying(true);
    setSignOutError(null);
    try {
      await retryProfile();
    } finally {
      busyRef.current = false;
      setRetrying(false);
    }
  }, [retryProfile]);

  const handleSignOut = useCallback(async (): Promise<void> => {
    if (busyRef.current) return;
    busyRef.current = true;
    setSigningOut(true);
    setSignOutError(null);
    let message: string | null;
    try {
      message = await signOut();
    } catch (err: unknown) {
      message = friendlyError(err);
    }
    busyRef.current = false;
    if (message) {
      setSignOutError(message);
      setSigningOut(false);
    }
    // On success the gate swaps to the Auth stack and unmounts this screen.
  }, [signOut]);

  const busy = retrying || signingOut;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.title}>{t('profileLoad.title')}</Text>
        <Text style={styles.message}>{profileError ?? t('common.genericError')}</Text>

        <Button
          title={t('common.retry')}
          onPress={handleRetry}
          loading={retrying}
          disabled={busy}
          style={styles.retry}
        />

        <TouchableOpacity
          onPress={handleSignOut}
          disabled={busy}
          accessibilityRole="button"
          style={styles.signOut}
        >
          <Text style={styles.signOutText}>{t('profile.logOut')}</Text>
        </TouchableOpacity>

        <ErrorText message={signOutError} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  title: {
    fontSize: fontSizes.lg,
    fontWeight: 'bold',
    color: colors.text,
    textAlign: 'center',
  },
  message: {
    fontSize: fontSizes.md,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  retry: {
    alignSelf: 'stretch',
  },
  signOut: {
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
  },
  signOutText: {
    fontSize: fontSizes.md,
    color: colors.primary,
    textAlign: 'center',
  },
});
