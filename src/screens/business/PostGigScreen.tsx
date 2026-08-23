import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Button from '../../components/Button';
import CategoryPicker from '../../components/CategoryPicker';
import ErrorText from '../../components/ErrorText';
import TextField from '../../components/TextField';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { colors, spacing } from '../../theme';
import type { GigCategory } from '../../types/models';
import type { BusinessStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<BusinessStackParamList, 'PostGig'>;

export default function PostGigScreen({ navigation }: Props) {
  const { profile } = useAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GigCategory | null>(null);
  const [budgetNote, setBudgetNote] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!profile) return null;

  const validate = (): boolean => {
    const nextTitleError = title.trim() ? null : 'Title is required.';
    const nextDescriptionError = description.trim() ? null : 'Description is required.';
    const nextCategoryError = category ? null : 'Pick a category.';
    setTitleError(nextTitleError);
    setDescriptionError(nextDescriptionError);
    setCategoryError(nextCategoryError);
    return !nextTitleError && !nextDescriptionError && !nextCategoryError;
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
    });
    setSubmitting(false);
    if (error) {
      setSubmitError(error.message);
      return;
    }
    // MyGigs refetches on focus, so the new gig is there when we land back.
    navigation.goBack();
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <TextField
        label="Title"
        value={title}
        onChangeText={(t) => {
          setTitle(t);
          if (titleError) setTitleError(null);
        }}
        placeholder="e.g. Instagram reels for our cafe"
        error={titleError}
        autoCapitalize="sentences"
      />
      <TextField
        label="Description"
        value={description}
        onChangeText={(t) => {
          setDescription(t);
          if (descriptionError) setDescriptionError(null);
        }}
        placeholder="What needs doing, and what does done look like?"
        error={descriptionError}
        multiline
        autoCapitalize="sentences"
      />
      <CategoryPicker
        label="Category"
        value={category}
        onChange={(c) => {
          setCategory(c);
          if (categoryError) setCategoryError(null);
        }}
        error={categoryError}
      />
      <TextField
        label="Estimated budget (optional, not a payment)"
        value={budgetNote}
        onChangeText={setBudgetNote}
        placeholder="e.g. ₺2000-3000 est."
        autoCapitalize="none"
      />

      <View style={styles.submitBlock}>
        <ErrorText message={submitError} />
        <Button
          title="Post Gig"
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
  submitBlock: {
    marginTop: spacing.lg,
  },
  submitButton: {
    marginTop: spacing.sm,
  },
});
