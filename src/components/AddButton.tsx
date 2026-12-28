import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from './Button';

/** The one large action, pinned to the bottom of a screen. */
export function AddButton({ title, onPress }: { title: string; onPress: () => void }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(bottom, 12) }]}>
      <Button title={title} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({ bar: { paddingHorizontal: 16, paddingTop: 12 } });
