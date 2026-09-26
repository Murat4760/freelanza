import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Button from '../../components/Button';
import CategoryPicker from '../../components/CategoryPicker';
import Chip from '../../components/Chip';
import DistrictPicker from '../../components/DistrictPicker';
import SegmentedControl from '../../components/SegmentedControl';
import ErrorText from '../../components/ErrorText';
import TextField from '../../components/TextField';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../i18n';
import { maybeAskForPush } from '../../lib/push';
import { friendlyError } from '../../lib/errors';
import { GIG_TEMPLATES, type GigTemplate } from '../../lib/gigTemplates';
import { formatPrice, PRICE_MAX_TRY } from '../../lib/price';
import { supabase } from '../../lib/supabase';
import { colors, fontSizes, spacing } from '../../theme';
import type { District, GigCategory } from '../../types/models';
import type { BusinessStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<BusinessStackParamList, 'PostGig'>;

export default function PostGigScreen({ navigation }: Props) {
  const { profile } = useAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GigCategory | null>(null);
  const [budgetNote, setBudgetNote] = useState('');
  const [district, setDistrict] = useState<District | null>(profile?.district ?? null);
  const [isOnsite, setIsOnsite] = useState(true);
  const [price, setPrice] = useState(''); // digits only
  const [template, setTemplate] = useState<GigTemplate | null>(null);
  const [districtError, setDistrictError] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!profile) return null;

  // Mirrors the DB CHECK constraints (gigs_title_length / gigs_description_length)
  // so an over-length submission gets a friendly message here instead of the
  // raw Postgres constraint-violation error surfaced from the insert below.
  const TITLE_MAX = 200;
  const DESCRIPTION_MAX = 5000;

  const validate = (): boolean => {
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    let nextTitleError: string | null = null;
    if (!trimmedTitle) nextTitleError = t('postGig.titleRequired');
    else if (trimmedTitle.length > TITLE_MAX) {
      nextTitleError = t('postGig.titleTooLong', { max: TITLE_MAX });
    }
    let nextDescriptionError: string | null = null;
    if (!trimmedDescription) nextDescriptionError = t('postGig.descriptionRequired');
    else if (trimmedDescription.length > DESCRIPTION_MAX) {
      nextDescriptionError = t('postGig.descriptionTooLong', { max: DESCRIPTION_MAX });
    }
    const nextCategoryError = category ? null : t('postGig.categoryRequired');
    const nextDistrictError = district ? null : t('postGig.districtRequired');
    const nextPriceError =
      price && Number(price) > PRICE_MAX_TRY
        ? t('postGig.priceTooHigh', { max: formatPrice(PRICE_MAX_TRY) })
        : null;
    setTitleError(nextTitleError);
    setDescriptionError(nextDescriptionError);
    setCategoryError(nextCategoryError);
    setDistrictError(nextDistrictError);
    setPriceError(nextPriceError);
    return (
      !nextTitleError &&
      !nextDescriptionError &&
      !nextCategoryError &&
      !nextDistrictError &&
      !nextPriceError
    );
  };

  // Prefills every field from the template; all of them stay editable.
  const applyTemplate = (next: GigTemplate): void => {
    setTemplate(next);
    setTitle(t(next.titleKey));
    setDescription(t(next.descriptionKey));
    setCategory(next.category);
    setIsOnsite(next.isOnsite);
    setPrice(String(next.suggestedPrice));
    setTitleError(null);
    setDescriptionError(null);
    setCategoryError(null);
    setPriceError(null);
  };

  const onSubmit = async (): Promise<void> => {
    setSubmitError(null);
    if (!validate() || !category) return;
    setSubmitting(true);
    const { error } = await supabase.from('gigs').insert({
      business_id: profile.id,
      title: title.trim(),
      description: description.trim(),
      category,
      budget_note: budgetNote.trim() || null,
      district,
      is_onsite: isOnsite,
      price_try: price ? Number(price) : null,
    });
    setSubmitting(false);
    if (error) {
      setSubmitError(friendlyError(error));
      return;
    }
    // MyGigs refetches on focus, so the new gig is there when we land back.
    navigation.goBack();
    void maybeAskForPush();
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.sectionLabel}>{t('postGig.templatesLabel')}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        keyboardShouldPersistTaps="handled"
      >
        {GIG_TEMPLATES.map((item) => (
          <Chip
            key={item.id}
            label={t(item.titleKey)}
            caption={t('postGig.templateSuggested', { price: formatPrice(item.suggestedPrice) })}
            selected={template?.id === item.id}
            onPress={() => applyTemplate(item)}
          />
        ))}
      </ScrollView>
      <Text style={styles.hint}>{t('postGig.templatesHint')}</Text>

      <TextField
        label={t('postGig.titleLabel')}
        value={title}
        onChangeText={(text) => {
          setTitle(text);
          if (titleError) setTitleError(null);
        }}
        placeholder={t('postGig.titlePlaceholder')}
        error={titleError}
        autoCapitalize="sentences"
      />
      <TextField
        label={t('postGig.descriptionLabel')}
        value={description}
        onChangeText={(text) => {
          setDescription(text);
          if (descriptionError) setDescriptionError(null);
        }}
        placeholder={t('postGig.descriptionPlaceholder')}
        error={descriptionError}
        multiline
        autoCapitalize="sentences"
      />
      <CategoryPicker
        label={t('postGig.categoryLabel')}
        value={category}
        onChange={(c) => {
          setCategory(c);
          if (categoryError) setCategoryError(null);
        }}
        error={categoryError}
      />
      <DistrictPicker
        label={t('postGig.districtLabel')}
        value={district}
        onChange={(d) => {
          setDistrict(d);
          if (districtError) setDistrictError(null);
        }}
        error={districtError}
      />
      <Text style={styles.sectionLabel}>{t('postGig.workplaceLabel')}</Text>
      <SegmentedControl
        options={[
          { value: 'onsite', label: t('gigFields.onsite') },
          { value: 'remote', label: t('gigFields.remote') },
        ]}
        value={isOnsite ? 'onsite' : 'remote'}
        onChange={(v) => setIsOnsite(v === 'onsite')}
      />
      <Text style={[styles.hint, styles.workplaceHint]}>
        {isOnsite ? t('postGig.onsiteHint') : t('postGig.remoteHint')}
      </Text>
      <TextField
        label={
          template
            ? t('postGig.priceLabelSuggested', { price: formatPrice(template.suggestedPrice) })
            : t('postGig.priceLabel')
        }
        value={price}
        onChangeText={(text) => {
          setPrice(text.replace(/\D/g, ''));
          if (priceError) setPriceError(null);
        }}
        placeholder={t('postGig.pricePlaceholder')}
        error={priceError}
        keyboardType="number-pad"
        autoCapitalize="none"
      />
      <TextField
        label={t('postGig.budgetLabel')}
        value={budgetNote}
        onChangeText={setBudgetNote}
        placeholder={t('postGig.budgetPlaceholder')}
        autoCapitalize="none"
      />

      <View style={styles.submitBlock}>
        <ErrorText message={submitError} />
        <Button
          title={t('postGig.submit')}
          onPress={() => void onSubmit()}
          loading={submitting}
          disabled={submitting}
          style={styles.submitButton}
        />
      </View>
    </ScrollView>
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
  sectionLabel: {
    fontSize: fontSizes.sm,
    fontWeight: '600',
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  chipRow: {
    gap: spacing.sm,
  },
  hint: {
    fontSize: fontSizes.sm,
    color: colors.textMuted,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  workplaceHint: {
    marginTop: spacing.sm,
  },
  submitBlock: {
    marginTop: spacing.lg,
  },
  submitButton: {
    marginTop: spacing.sm,
  },
});
