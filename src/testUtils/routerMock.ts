// A stand-in for expo-router in screen tests.
import { useEffect } from 'react';

export const router = { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
export const params: { current: Record<string, string> } = { current: {} };

export const routerMock = {
  router,
  useLocalSearchParams: () => params.current,
  useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  Stack: { Screen: () => null },
  Link: jest.requireActual('react-native').Text,
  Redirect: () => null,
  useTheme: () => ({
    colors: {
      text: '#000',
      primary: '#00f',
      card: '#fff',
      border: '#ccc',
      notification: '#f00',
      background: '#fff',
    },
  }),
};
