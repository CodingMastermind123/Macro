import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';

export default function AddScreen() {
  const { day } = useLocalSearchParams<{ day?: string }>();
  return (
    <View style={styles.content}>
      <Stack.Screen options={{ title: 'Add food' }} />
      <Button
        title="Enter manually"
        onPress={() => router.push({ pathname: '/review', params: day ? { day } : {} })}
      />
    </View>
  );
}

const styles = StyleSheet.create({ content: { padding: 16, gap: 12 } });
