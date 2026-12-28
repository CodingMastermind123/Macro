import { useTheme } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

interface Props<T extends string> {
  label: string;
  options: { value: T; title: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A row of options where exactly one is picked. */
export function Choice<T extends string>({ label, options, value, onChange }: Props<T>) {
  const { colors } = useTheme();
  return (
    <View style={styles.group}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View style={styles.row}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityLabel={`${label}: ${option.title}`}
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
              style={[
                styles.option,
                { borderColor: selected ? colors.primary : colors.border },
                selected && { backgroundColor: colors.card },
              ]}>
              <Text style={[{ color: colors.text }, selected && styles.selected]}>
                {option.title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 4 },
  label: { fontSize: 15 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    minHeight: 44,
    minWidth: 64,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { fontWeight: '700' },
});
