import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

const { AndroidHaptics } = Haptics;

// Haptics only on meaningful state changes: something was sent, confirmed,
// completed, or a value was picked. Never on every tap, scroll or render; a
// phone that buzzes all the time says nothing.
//
// They stay on under "reduce motion": that setting is about visual movement,
// and a haptic is how a reduced-motion user still feels the moment land.
//
// Fire-and-forget: call as `haptics.success()`, never await it. A phone with no
// vibration motor, or a failing native call, must never reach the caller.
//
// On Android (the launch platform) these use the system haptic engine
// (View.performHapticFeedback): crisp clicks instead of Vibrator buzzes, and
// they respect the user's "touch feedback" setting. Each constant is picked by
// API level, because expo-haptics doesn't surface "unsupported on this
// Android version" to the caller: Confirm/Reject need Android 11 (API 30),
// Segment_Tick needs Android 14 (API 34). Older phones get the Vibrator
// version; other platforms get the cross-platform call.

const IS_ANDROID = Platform.OS === 'android';
const ANDROID_API = IS_ANDROID ? Number(Platform.Version) : 0;

function fire(effect: () => Promise<void>): void {
  try {
    effect().catch(() => {});
  } catch {
    // Native module missing or threw synchronously: haptics are optional.
  }
}

/** A light click for a deliberate press that changes something (send, like). */
export function tap(): void {
  fire(() =>
    IS_ANDROID
      ? Haptics.performAndroidHapticsAsync(AndroidHaptics.Virtual_Key)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
  );
}

/** A selection changed: a star picked, a segment switched, a hold step reached. */
export function select(): void {
  fire(() =>
    IS_ANDROID
      ? Haptics.performAndroidHapticsAsync(
          ANDROID_API >= 34 ? AndroidHaptics.Segment_Tick : AndroidHaptics.Clock_Tick
        )
      : Haptics.selectionAsync()
  );
}

/** Something succeeded: interest sent, job confirmed. */
export function success(): void {
  fire(() =>
    ANDROID_API >= 30
      ? Haptics.performAndroidHapticsAsync(AndroidHaptics.Confirm)
      : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  );
}

/** Something was refused or needs attention: a blocked action, a failed send. */
export function warning(): void {
  fire(() =>
    ANDROID_API >= 30
      ? Haptics.performAndroidHapticsAsync(AndroidHaptics.Reject)
      : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
  );
}

/** A physical thunk for a threshold crossed (pull-to-refresh cracking open). */
export function heavy(): void {
  fire(() =>
    IS_ANDROID
      ? Haptics.performAndroidHapticsAsync(AndroidHaptics.Long_Press)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
  );
}
