import { StyleSheet, Text } from 'react-native';

import { colors, fontSizes, spacing } from '../theme';

export interface ErrorTextProps {
  message: string | null;
}

export default function ErrorText({ message }: ErrorTextProps) {
  if (!message) return null;
  return <Text style={styles.text}>{message}</Text>;
}

const styles = StyleSheet.create({
  text: {
    color: colors.danger,
    fontSize: fontSizes.sm,
    marginVertical: spacing.sm,
  },
});
