import { useTheme } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

interface Props {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  /** An outline instead of a filled button, for the lesser actions. */
  secondary?: boolean;
  accessibilityLabel?: string;
}

export function Button({ title, onPress, disabled, secondary, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { borderColor: colors.primary },
        !secondary && { backgroundColor: colors.primary },
        (pressed || disabled) && styles.dim,
      ]}>
      <Text style={[styles.title, { color: secondary ? colors.primary : '#fff' }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    minWidth: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
  dim: { opacity: 0.45 },
});
