// Shows the swipe actions next to the row, since a test cannot swipe.
import type { ReactNode } from 'react';
import { View } from 'react-native';

export default function Swipeable({
  children,
  renderRightActions,
}: {
  children: ReactNode;
  renderRightActions?: () => ReactNode;
}) {
  return (
    <View>
      {children}
      {renderRightActions?.()}
    </View>
  );
}
