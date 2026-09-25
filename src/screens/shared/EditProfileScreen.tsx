import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Button from '../../components/Button';
import DistrictPicker from '../../components/DistrictPicker';
import ErrorText from '../../components/ErrorText';
import TextField from '../../components/TextField';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../i18n';
import {
  BIO_MAX,
  bioError,
  charLength,
  districtError,
  fullNameError,
  instagramError,
  normalizeInstagram,
  parseSkills,
  skillsError,
} from '../../lib/profileFields';
import { colors, spacing } from '../../theme';
import type { District } from '../../types/models';
import type { ProfileStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<ProfileStackParamList, 'EditProfile'>;

interface FieldErrors {
  fullName: string | null;
  district: string | null;
  bio: string | null;
  instagram: string | null;
  skills: string | null;
}

const NO_ERRORS: FieldErrors = {
  fullName: null,
  district: null,
  bio: null,
  instagram: null,
  skills: null,
};

export default function EditProfileScreen({ navigation }: Props) {
  const { profile, updateProfile } = useAuth();
  // Seeded once from the profile in context; the form owns the values after that.
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [district, setDistrict] = useState<District | null>(profile?.district ?? null);
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [instagram, setInstagram] = useState(profile?.instagram ?? '');
  const [skills, setSkills] = useState((profile?.skills ?? []).join(', '));
  const [errors, setErrors] = useState<FieldErrors>(NO_ERRORS);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Same double-tap guard as BrowseGigsScreen: `saving` state alone can't stop
  // a second tap that lands before React re-renders.
  const savingRef = useRef(false);

  const clearError = useCallback((field: keyof FieldErrors) => {
    setErrors((prev) => (prev[field] ? { ...prev, [field]: null } : prev));
  }, []);

  const handleSave = useCallback(async (): Promise<void> => {
    if (savingRef.current) return;
    const handle = normalizeInstagram(instagram);
    const skillList = parseSkills(skills);
    const next: FieldErrors = {
      fullName: fullNameError(fullName),
      district: districtError(district),
      bio: bioError(bio),
      instagram: instagramError(handle),
      skills: skillsError(skillList),
    };
    setErrors(next);
    setSaveError(null);
    if (Object.values(next).some((message) => message !== null) || !district) return;

    savingRef.current = true;
    setSaving(true);
    const message = await updateProfile({
      full_name: fullName.trim(),
      district,
      bio: bio.trim() || null,
      instagram: handle || null,
      skills: skillList.length > 0 ? skillList : null,
    });
    savingRef.current = false;
    setSaving(false);
    if (message) {
      setSaveError(message);
      return;
    }
    // AuthContext already holds the saved row, so Profile shows it right away.
    navigation.goBack();
  }, [bio, district, fullName, instagram, navigation, skills, updateProfile]);

  if (!profile) return null;

  return (
    <KeyboardAwareScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      bottomOffset={spacing.lg}
    >
      <TextField
        label={t('profileFields.fullNameLabel')}
        value={fullName}
        onChangeText={(text) => {
          setFullName(text);
          clearError('fullName');
        }}
        error={errors.fullName}
        placeholder={t('role.fullNamePlaceholder')}
        autoCapitalize="words"
      />
      <DistrictPicker
        label={t('profileFields.districtLabel')}
        value={district}
        onChange={(d) => {
          setDistrict(d);
          clearError('district');
        }}
        error={errors.district}
      />
      <TextField
        label={t('editProfile.bioLabelWithCount', { count: charLength(bio), max: BIO_MAX })}
        accessibilityLabel={t('editProfile.bioLabel')}
        value={bio}
        onChangeText={(text) => {
          setBio(text);
          clearError('bio');
        }}
        error={errors.bio}
        placeholder={t('editProfile.bioPlaceholder')}
        multiline
      />
      <TextField
        label={t('editProfile.instagramLabel')}
        value={instagram}
        onChangeText={(text) => {
          setInstagram(text);
          clearError('instagram');
        }}
        error={errors.instagram}
        placeholder={t('editProfile.instagramPlaceholder')}
        autoCapitalize="none"
      />
      <TextField
        label={t('editProfile.skillsLabel')}
        value={skills}
        onChangeText={(text) => {
          setSkills(text);
          clearError('skills');
        }}
        error={errors.skills}
        placeholder={t('editProfile.skillsPlaceholder')}
      />

      <View style={styles.submitBlock}>
        <ErrorText message={saveError} />
        <Button
          title={t('common.save')}
          onPress={() => void handleSave()}
          loading={saving}
          disabled={saving}
          style={styles.submitButton}
        />
      </View>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  submitBlock: {
    marginTop: spacing.lg,
  },
  submitButton: {
    marginTop: spacing.sm,
  },
});
