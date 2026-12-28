import { render, screen } from '@testing-library/react-native';

import HomeScreen from '@/app/index';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useTheme: () => ({ colors: { text: '#000' } }),
}));

test('Home renders', async () => {
  await render(<HomeScreen />);
  expect(screen.getByText('Macro')).toBeOnTheScreen();
});
