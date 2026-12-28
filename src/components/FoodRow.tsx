import { useTheme } from 'expo-router';
import { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

interface Props {
  title: string;
  detail: string;
  onPress: () => void;
  /** A "+" that logs the same thing again. */
  onRelog?: () => void;
  /** Revealed by swiping left, and offered to VoiceOver as an action. */
  swipeAction?: { label: string; run: () => void };
}

export function FoodRow({ title, detail, onPress, onRelog, swipeAction }: Props) {
  const { colors } = useTheme();
  const swipeable = useRef<SwipeableMethods>(null);
  const runSwipeAction = () => {
    swipeable.current?.close();
    swipeAction?.run();
  };

  const row = (
    <View style={[styles.row, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${detail}`}
        accessibilityActions={
          swipeAction ? [{ name: 'delete', label: swipeAction.label }] : undefined
        }
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'delete') runSwipeAction();
        }}
        onPress={onPress}
        style={styles.main}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.detail, { color: colors.text }]}>{detail}</Text>
      </Pressable>
      {onRelog && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Log ${title} again`}
          onPress={onRelog}
          style={styles.relog}>
          <Text style={[styles.plus, { color: colors.primary }]}>+</Text>
        </Pressable>
      )}
    </View>
  );

  if (!swipeAction) return row;
  return (
    <ReanimatedSwipeable
      ref={swipeable}
      overshootRight={false}
      renderRightActions={() => (
        <Pressable
          accessibilityRole="button"
          onPress={runSwipeAction}
          style={[styles.action, { backgroundColor: colors.notification }]}>
          <Text style={styles.actionText}>{swipeAction.label}</Text>
        </Pressable>
      )}>
      {row}
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  main: { flex: 1, minHeight: 56, paddingHorizontal: 16, paddingVertical: 8, gap: 2 },
  title: { fontSize: 17 },
  detail: { fontSize: 13, opacity: 0.7 },
  relog: { minWidth: 56, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  plus: { fontSize: 28 },
  action: { minWidth: 88, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  actionText: { color: '#fff', fontSize: 15, fontWeight: '600' },
});
