import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import Button from '../../components/Button';
import TextField from '../../components/TextField';
import ErrorText from '../../components/ErrorText';
import OtpInput from '../../components/OtpInput';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../i18n';
import { friendlyError } from '../../lib/errors';
import { emailError } from '../../lib/validation';
import { colors, fontSizes, spacing } from '../../theme';

type Step = 'email' | 'code';

const CODE_LENGTH = 6;
// Matches Supabase's default minimum interval between emails to one address.
const RESEND_SECONDS = 60;

export default function AuthScreen() {
  const { sendEmailCode, verifyEmailCode } = useAuth();

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [emailFieldError, setEmailFieldError] = useState<string | null>(null);
  // The address the current code went to (the field can change afterwards).
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resendAt, setResendAt] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  // Ref guard: see BrowseGigsScreen. Auto-submit at 6 digits and the Verify
  // button can both fire for the same code, so state alone isn't enough.
  const busyRef = useRef(false);

  // Countdown from a deadline rather than decrementing, so time spent with
  // the app in the background still counts. The interval dies on unmount.
  useEffect(() => {
    if (resendAt === null) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) clearInterval(id);
    };
    const id = setInterval(tick, 1000);
    tick();
    return () => clearInterval(id);
  }, [resendAt]);

  const requestCode = useCallback(
    async (address: string): Promise<boolean> => {
      let message: string | null;
      try {
        message = await sendEmailCode(address);
      } catch (err: unknown) {
        message = friendlyError(err);
      }
      if (message) {
        setFormError(message);
        return false;
      }
      setSentTo(address);
      setCode('');
      setResendAt(Date.now() + RESEND_SECONDS * 1000);
      setSecondsLeft(RESEND_SECONDS);
      return true;
    },
    [sendEmailCode]
  );

  const handleSendCode = useCallback(async (): Promise<void> => {
    if (busyRef.current) return;
    const nextEmailError = emailError(email);
    setEmailFieldError(nextEmailError);
    setFormError(null);
    setInfo(null);
    if (nextEmailError) return;

    const address = email.trim();
    // Back from "change email" with the same address while the last code is
    // still fresh: reuse it instead of hitting the resend rate limit.
    if (address.toLowerCase() === sentTo.toLowerCase() && secondsLeft > 0) {
      setCode('');
      setStep('code');
      return;
    }

    busyRef.current = true;
    setSending(true);
    const sent = await requestCode(address);
    busyRef.current = false;
    setSending(false);
    if (sent) setStep('code');
  }, [email, requestCode, secondsLeft, sentTo]);

  const handleVerify = useCallback(
    async (submitted: string): Promise<void> => {
      if (busyRef.current || submitted.length !== CODE_LENGTH) return;
      busyRef.current = true;
      setVerifying(true);
      setFormError(null);
      setInfo(null);
      let message: string | null;
      try {
        message = await verifyEmailCode(sentTo, submitted);
      } catch (err: unknown) {
        message = friendlyError(err);
      }
      busyRef.current = false;
      setVerifying(false);
      if (message) {
        setFormError(message);
        // Empty boxes so a fresh code can be typed or pasted straight in.
        setCode('');
      }
      // On success the gate reacts to the new session — no manual navigation.
    },
    [sentTo, verifyEmailCode]
  );

  const handleResend = useCallback(async (): Promise<void> => {
    if (busyRef.current || secondsLeft > 0) return;
    busyRef.current = true;
    setSending(true);
    setFormError(null);
    setInfo(null);
    const sent = await requestCode(sentTo);
    busyRef.current = false;
    setSending(false);
    if (sent) setInfo(t('auth.codeResent'));
  }, [requestCode, secondsLeft, sentTo]);

  const handleChangeEmail = useCallback(() => {
    if (busyRef.current) return;
    setStep('email');
    setCode('');
    setFormError(null);
    setInfo(null);
  }, []);

  const handleCodeChange = useCallback(
    (next: string) => {
      setCode(next);
      if (formError) setFormError(null);
    },
    [formError]
  );

  const busy = sending || verifying;

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title}>Nar</Text>
          <Text style={styles.tagline}>{t('auth.tagline')}</Text>

          {step === 'email' ? (
            <>
              <Text style={styles.heading}>{t('auth.emailStepTitle')}</Text>
              <Text style={styles.hint}>{t('auth.emailStepHint')}</Text>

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

              <Button
                title={t('auth.sendCode')}
                onPress={handleSendCode}
                loading={sending}
                disabled={busy}
                style={styles.submit}
              />

              <ErrorText message={formError} />
            </>
          ) : (
            <>
              <Text style={styles.heading}>{t('auth.codeStepTitle')}</Text>
              <Text style={styles.hint}>{t('auth.codeSentTo', { email: sentTo })}</Text>

              <OtpInput
                value={code}
                onChangeCode={handleCodeChange}
                onComplete={handleVerify}
                length={CODE_LENGTH}
                hasError={!!formError}
                accessibilityLabel={t('auth.codeLabel')}
              />

              <Button
                title={t('auth.verifyCode')}
                onPress={() => void handleVerify(code)}
                loading={verifying}
                disabled={busy || code.length !== CODE_LENGTH}
                style={styles.submit}
              />

              <ErrorText message={formError} />
              {info ? <Text style={styles.info}>{info}</Text> : null}

              {secondsLeft > 0 ? (
                <Text style={styles.countdown}>
                  {t('auth.resendIn', { seconds: secondsLeft })}
                </Text>
              ) : (
                <TouchableOpacity
                  onPress={handleResend}
                  disabled={busy}
                  accessibilityRole="button"
                  style={styles.resend}
                >
                  <Text style={styles.linkText}>{t('auth.resendCode')}</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={handleChangeEmail}
                disabled={busy}
                accessibilityRole="button"
                style={styles.link}
              >
                <Text style={styles.linkText}>{t('auth.changeEmail')}</Text>
              </TouchableOpacity>
            </>
          )}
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
  heading: {
    fontSize: fontSizes.lg,
    fontWeight: 'bold',
    color: colors.text,
  },
  hint: {
    fontSize: fontSizes.md,
    color: colors.textMuted,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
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
  // Countdown and resend link swap in place, so they share the same box.
  countdown: {
    fontSize: fontSizes.md,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
  },
  resend: {
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
  },
  link: {
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
  },
  linkText: {
    fontSize: fontSizes.md,
    color: colors.primary,
    textAlign: 'center',
  },
});
