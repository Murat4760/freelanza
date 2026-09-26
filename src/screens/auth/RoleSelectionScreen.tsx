import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Button from '../../components/Button';
import TextField from '../../components/TextField';
import DistrictPicker from '../../components/DistrictPicker';
import ErrorText from '../../components/ErrorText';
import { useAuth } from '../../context/AuthContext';
import { t, type TranslationKey } from '../../i18n';
import { friendlyError } from '../../lib/errors';
import * as haptics from '../../lib/haptics';
import { districtError, fullNameError } from '../../lib/profileFields';
import { fadeTiming, springs } from '../../motion';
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

// The two role cards are doors (T25): a press gives slightly under the finger,
// the chosen one steps forward with the accent border while the other fades
// back, and only then does Continue slide up. Reduced motion keeps the colour
// and opacity changes and drops the scaling and sliding.

/** Scale while a finger is down on a card. */
const PRESSED_SCALE = 0.97;
/** Scale of the chosen card. */
const CHOSEN_SCALE = 1.02;
/** Opacity of the card that wasn't chosen. */
const PASSED_OPACITY = 0.5;
/** How far below its resting place Continue starts (px). */
const CONTINUE_RISE = 16;

interface RoleCardProps {
  option: RoleOption;
  /** This card is the chosen one. */
  chosen: boolean;
  /** The other card is the chosen one. */
  passed: boolean;
  /** Its profile is being created right now. */
  pending: boolean;
  disabled: boolean;
  reduced: boolean;
  onChoose: (role: Role) => void;
}

function RoleCard({ option, chosen, passed, pending, disabled, reduced, onChoose }: RoleCardProps) {
  const press = useSharedValue(0); // 1 while a finger is down
  const choice = useSharedValue(chosen ? 1 : 0); // 1 = chosen: bigger, accent border
  const fade = useSharedValue(passed ? 1 : 0); // 1 = the other card was chosen

  useEffect(() => {
    const target = chosen ? 1 : 0;
    choice.value = reduced ? withTiming(target, fadeTiming) : withSpring(target, springs.ui);
  }, [chosen, reduced, choice]);

  useEffect(() => {
    fade.value = withTiming(passed ? 1 : 0, fadeTiming);
  }, [passed, fade]);

  const handlePressIn = useCallback(() => {
    if (!reduced) press.value = withSpring(1, springs.ui);
  }, [reduced, press]);

  const handlePressOut = useCallback(() => {
    if (!reduced) press.value = withSpring(0, springs.ui);
  }, [reduced, press]);

  const handlePress = useCallback(() => onChoose(option.role), [onChoose, option.role]);

  const animatedStyle = useAnimatedStyle(() => {
    const scale = reduced
      ? 1
      : (1 + (CHOSEN_SCALE - 1) * choice.value) * (1 - (1 - PRESSED_SCALE) * press.value);
    return {
      opacity: 1 - (1 - PASSED_OPACITY) * fade.value,
      borderColor: interpolateColor(choice.value, [0, 1], [colors.border, colors.primary]),
      transform: [{ scale }],
    };
  });

  return (
    <Animated.View style={[styles.card, animatedStyle]}>
      <Pressable
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        accessibilityRole="radio"
        accessibilityState={{ selected: chosen, checked: chosen, disabled, busy: pending }}
        style={styles.cardBody}
      >
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{t(option.titleKey)}</Text>
          {pending ? <ActivityIndicator size="small" color={colors.primary} /> : null}
        </View>
        <Text style={styles.cardSubtitle}>{t(option.subtitleKey)}</Text>
      </Pressable>
    </Animated.View>
  );
}

export default function RoleSelectionScreen() {
  const { createProfile } = useAuth();

  const [fullName, setFullName] = useState('');
  const [nameFieldError, setNameFieldError] = useState<string | null>(null);
  const [district, setDistrict] = useState<District | null>(null);
  const [districtFieldError, setDistrictFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingRole, setPendingRole] = useState<Role | null>(null);
  const [chosenRole, setChosenRole] = useState<Role | null>(null);
  const reduced = useReducedMotion();
  // Same state-vs-ref gap as BrowseGigsScreen: two quick taps on Continue can
  // both read `pendingRole` as null before the first one's update commits.
  const submittingRef = useRef(false);

  const handleChooseRole = useCallback(
    (role: Role) => {
      if (role === chosenRole) return;
      haptics.select();
      setChosenRole(role);
    },
    [chosenRole]
  );

  const handleSelectRole = useCallback(
    async (role: Role) => {
      if (submittingRef.current) return;
      const nextNameError = fullNameError(fullName);
      const nextDistrictError = districtError(district);
      setNameFieldError(nextNameError);
      setDistrictFieldError(nextDistrictError);
      setFormError(null);
      if (nextNameError || nextDistrictError || !district) return;

      submittingRef.current = true;
      setPendingRole(role);
      try {
        const error = await createProfile(role, fullName.trim(), district);
        if (error) setFormError(error);
        // On success the profile row appears in context and the gate moves on.
      } catch (err: unknown) {
        setFormError(friendlyError(err));
      } finally {
        submittingRef.current = false;
        setPendingRole(null);
      }
    },
    [createProfile, fullName, district]
  );

  const busy = pendingRole !== null;

  // Continue rises into place once a role is chosen. It keeps its space in
  // the layout from the start, so nothing above it jumps when it appears.
  const rise = useSharedValue(0);
  useEffect(() => {
    const target = chosenRole ? 1 : 0;
    rise.value = reduced ? withTiming(target, fadeTiming) : withSpring(target, springs.ui);
  }, [chosenRole, reduced, rise]);

  const continueStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, rise.value)),
    transform: [{ translateY: reduced ? 0 : (1 - rise.value) * CONTINUE_RISE }],
  }));

  const handleContinue = useCallback(() => {
    if (chosenRole) void handleSelectRole(chosenRole);
  }, [chosenRole, handleSelectRole]);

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

          <View style={styles.cards} accessibilityRole="radiogroup">
            {ROLE_OPTIONS.map((option) => (
              <RoleCard
                key={option.role}
                option={option}
                chosen={chosenRole === option.role}
                passed={chosenRole !== null && chosenRole !== option.role}
                pending={pendingRole === option.role}
                disabled={busy}
                reduced={reduced}
                onChoose={handleChooseRole}
              />
            ))}
          </View>

          <ErrorText message={formError} />

          <Animated.View
            style={continueStyle}
            pointerEvents={chosenRole ? 'auto' : 'none'}
            importantForAccessibility={chosenRole ? 'auto' : 'no-hide-descendants'}
            accessibilityElementsHidden={!chosenRole}
          >
            <Button
              title={t('common.continue')}
              loading={busy}
              disabled={!chosenRole}
              onPress={handleContinue}
            />
          </Animated.View>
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
  },
  cardBody: {
    padding: spacing.lg,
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
