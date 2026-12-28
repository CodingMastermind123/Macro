import { useTheme } from 'expo-router';
import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';

interface Props extends TextInputProps {
  label: string;
  /** Shown under the input and marks it, for example "Required". */
  problem?: string | null;
}

export function Field({ label, problem, style, ...input }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={problem ?? undefined}
        placeholderTextColor={colors.border}
        {...input}
        style={[
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.card,
            borderColor: problem ? colors.notification : colors.border,
          },
          style,
        ]}
      />
      {!!problem && <Text style={[styles.problem, { color: colors.notification }]}>{problem}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4, flexGrow: 1, flexBasis: 120 },
  label: { fontSize: 15 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 17 },
  problem: { fontSize: 13 },
});
