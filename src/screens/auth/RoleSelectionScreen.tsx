import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import TextField from '../../components/TextField';
import DistrictPicker from '../../components/DistrictPicker';
import ErrorText from '../../components/ErrorText';
import { useAuth } from '../../context/AuthContext';
import { t, type TranslationKey } from '../../i18n';
import { districtError, fullNameError } from '../../lib/profileFields';
import { colors, fontSizes, radii, spacing } from '../../theme';
import type { District, Role } from '../../types/models';

interface RoleOption {
  role: Role;
  titleKey: TranslationKey;
  subtitleKey: TranslationKey;
}

const ROLE_OPTIONS: RoleOption[] = [
  {
    role: 'business',
    titleKey: 'role.businessTitle',
    subtitleKey: 'role.businessSubtitle',
  },
  {
    role: 'freelancer',
    titleKey: 'role.freelancerTitle',
    subtitleKey: 'role.freelancerSubtitle',
  },
];

function messageFrom(err: unknown): string {
  return err instanceof Error ? err.message : t('common.genericError');
}

export default function RoleSelectionScreen() {
  const { createProfile } = useAuth();

  const [fullName, setFullName] = useState('');
  const [nameFieldError, setNameFieldError] = useState<string | null>(null);
  const [district, setDistrict] = useState<District | null>(null);
  const [districtFieldError, setDistrictFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingRole, setPendingRole] = useState<Role | null>(null);

  const handleSelectRole = useCallback(
    async (role: Role) => {
      const nextNameError = fullNameError(fullName);
      const nextDistrictError = districtError(district);
      setNameFieldError(nextNameError);
      setDistrictFieldError(nextDistrictError);
      setFormError(null);
      if (nextNameError || nextDistrictError || !district) return;

      setPendingRole(role);
      try {
        const error = await createProfile(role, fullName.trim(), district);
        if (error) setFormError(error);
        // On success the profile row appears in context and the gate moves on.
      } catch (err: unknown) {
        setFormError(messageFrom(err));
      } finally {
        setPendingRole(null);
      }
    },
    [createProfile, fullName, district]
  );

  const busy = pendingRole !== null;

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title}>{t('role.welcome')}</Text>
          <Text style={styles.subtitle}>{t('role.subtitle')}</Text>

          <TextField
            label={t('role.fullNameLabel')}
            value={fullName}
            onChangeText={(text) => {
              setFullName(text);
              if (nameFieldError) setNameFieldError(null);
            }}
            error={nameFieldError}
            placeholder={t('role.fullNamePlaceholder')}
            autoCapitalize="words"
          />

          <DistrictPicker
            label={t('profileFields.districtLabel')}
            value={district}
            onChange={(d) => {
              setDistrict(d);
              if (districtFieldError) setDistrictFieldError(null);
            }}
            error={districtFieldError}
          />

          <View style={styles.cards}>
            {ROLE_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option.role}
                onPress={() => handleSelectRole(option.role)}
                disabled={busy}
                accessibilityRole="button"
                style={[styles.card, busy && pendingRole !== option.role && styles.cardDimmed]}
              >
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>{t(option.titleKey)}</Text>
                  {pendingRole === option.role ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : null}
                </View>
                <Text style={styles.cardSubtitle}>{t(option.subtitleKey)}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <ErrorText message={formError} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  fill: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  title: {
    fontSize: fontSizes.xl,
    fontWeight: 'bold',
    color: colors.text,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: fontSizes.md,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
  },
  cards: {
    gap: spacing.md,
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  cardDimmed: {
    opacity: 0.5,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: fontSizes.lg,
    fontWeight: '600',
    color: colors.text,
  },
  cardSubtitle: {
    fontSize: fontSizes.sm,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
});
