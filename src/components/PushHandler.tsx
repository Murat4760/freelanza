import { useAuth } from '../context/AuthContext';
import { usePushNotifications } from '../lib/push';

/**
 * Renders nothing. Mounted once inside AuthProvider so push handling knows
 * who is signed in: refreshes the device token and routes notification taps.
 */
export default function PushHandler() {
  const { profile } = useAuth();
  usePushNotifications(profile?.id ?? null);
  return null;
}
