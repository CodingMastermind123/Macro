import { Link, Stack, useTheme } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export default function HomeScreen() {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Macro' }} />
      <Text style={{ color: colors.text }}>Macro</Text>
      <Link href="/dev/health" style={[styles.link, { color: colors.primary }]}>
        Health diagnostic
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  link: {
    fontSize: 17,
    padding: 12,
  },
});
