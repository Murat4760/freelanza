import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { colors, fontSizes, radii, spacing } from '../../theme';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import ErrorText from '../../components/ErrorText';

/** "Aysel Mammadova" -> "AM", "Aysel" -> "A". */
function initials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);
  const picked = parts.length > 1 ? parts.slice(0, 1).concat(parts.slice(-1)) : parts.slice(0, 1);
  const letters = picked
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
  return letters || '?';
}

export default function ProfileScreen() {
  const { profile, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignOut = useCallback(async (): Promise<void> => {
    setSigningOut(true);
    setError(null);
    const message = await signOut();
    if (message) {
      setError(message);
      setSigningOut(false);
      return;
    }
    // On success the RootNavigator gate swaps to the Auth stack and unmounts
    // this screen, so the pending flag is deliberately left set.
  }, [signOut]);

  if (!profile) return null;

  return (
    <View style={styles.screen}>
      <View style={styles.card}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials(profile.full_name)}</Text>
        </View>
        <Text style={styles.name}>{profile.full_name}</Text>
        <Badge label={profile.role === 'business' ? 'Business Owner' : 'Freelancer'} tone="neutral" />
      </View>

      <ErrorText message={error} />

      <Button
        title="Log Out"
        variant="danger"
        loading={signingOut}
        onPress={() => {
          void handleSignOut();
        }}
        style={styles.logout}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: spacing.md,
  },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
    alignItems: 'center',
  },
  avatar: {
    width: spacing.xl * 2,
    height: spacing.xl * 2,
    borderRadius: spacing.xl,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.primaryText,
    fontSize: fontSizes.xl,
    fontWeight: '700',
  },
  name: {
    fontSize: fontSizes.xl,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  logout: {
    marginTop: spacing.lg,
  },
});
