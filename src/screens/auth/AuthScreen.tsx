import React, { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Button from '../../components/Button';
import TextField from '../../components/TextField';
import ErrorText from '../../components/ErrorText';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../i18n';
import { emailError, passwordError } from '../../lib/validation';
import { colors, fontSizes, spacing } from '../../theme';

type Mode = 'login' | 'signup';

function messageFrom(err: unknown): string {
  return err instanceof Error ? err.message : t('common.genericError');
}

export default function AuthScreen() {
  const { signIn, signUp } = useAuth();

  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailFieldError, setEmailFieldError] = useState<string | null>(null);
  const [passwordFieldError, setPasswordFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const toggleMode = useCallback(() => {
    setMode((current) => (current === 'login' ? 'signup' : 'login'));
    setEmailFieldError(null);
    setPasswordFieldError(null);
    setFormError(null);
    setInfo(null);
  }, []);

  const handleSubmit = useCallback(async () => {
    const nextEmailError = emailError(email);
    const nextPasswordError = passwordError(password);
    setEmailFieldError(nextEmailError);
    setPasswordFieldError(nextPasswordError);
    setFormError(null);
    setInfo(null);
    if (nextEmailError || nextPasswordError) return;

    setSubmitting(true);
    try {
      const trimmedEmail = email.trim();
      if (mode === 'signup') {
        const result = await signUp(trimmedEmail, password);
        if (result.error) {
          setFormError(result.error);
          return;
        }
        if (result.needsEmailConfirm) {
          setInfo(t('auth.signUpConfirmEmail'));
          setMode('login');
        }
        // With a session, RootNavigator's gate moves on by itself.
      } else {
        const error = await signIn(trimmedEmail, password);
        if (error) setFormError(error);
        // On success the gate reacts to the new session — no manual navigation.
      }
    } catch (err: unknown) {
      setFormError(messageFrom(err));
    } finally {
      setSubmitting(false);
    }
  }, [email, mode, password, signIn, signUp]);

  const isLogin = mode === 'login';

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
          <Text style={styles.title}>Nar</Text>
          <Text style={styles.tagline}>{t('auth.tagline')}</Text>

          <TextField
            label={t('auth.emailLabel')}
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (emailFieldError) setEmailFieldError(null);
            }}
            error={emailFieldError}
            placeholder={t('auth.emailPlaceholder')}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TextField
            label={t('auth.passwordLabel')}
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              if (passwordFieldError) setPasswordFieldError(null);
            }}
            error={passwordFieldError}
            placeholder={t('auth.passwordPlaceholder')}
            secureTextEntry
            autoCapitalize="none"
          />

          <Button
            title={isLogin ? t('auth.logIn') : t('auth.signUp')}
            onPress={handleSubmit}
            loading={submitting}
            disabled={submitting}
            style={styles.submit}
          />

          <ErrorText message={formError} />
          {info ? <Text style={styles.info}>{info}</Text> : null}

          <TouchableOpacity
            onPress={toggleMode}
            disabled={submitting}
            accessibilityRole="button"
            style={styles.toggle}
          >
            <Text style={styles.toggleText}>
              {isLogin ? t('auth.switchToSignUp') : t('auth.switchToLogIn')}
            </Text>
          </TouchableOpacity>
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
    color: colors.primary,
    textAlign: 'center',
  },
  tagline: {
    fontSize: fontSizes.md,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
  },
  submit: {
    marginTop: spacing.md,
  },
  info: {
    fontSize: fontSizes.sm,
    color: colors.success,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  toggle: {
    marginTop: spacing.lg,
    paddingVertical: spacing.sm,
  },
  toggleText: {
    fontSize: fontSizes.md,
    color: colors.primary,
    textAlign: 'center',
  },
});
