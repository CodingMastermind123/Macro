import { render, screen } from '@testing-library/react-native';

import HomeScreen from '@/app/index';

jest.mock('expo-router', () => ({
  Link: jest.requireActual('react-native').Text,
  Stack: { Screen: () => null },
  useTheme: () => ({ colors: { text: '#000', primary: '#00f' } }),
}));

test('Home links to the Health diagnostic', async () => {
  await render(<HomeScreen />);
  expect(screen.getByText('Health diagnostic')).toBeOnTheScreen();
});
