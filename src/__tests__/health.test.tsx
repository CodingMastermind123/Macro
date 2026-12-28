import { fireEvent, render, screen } from '@testing-library/react-native';

import HealthDiagnosticScreen from '@/app/dev/health';
import { toDayKey } from '@/domain/dates';
import * as healthkit from '@/services/health/healthkit';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useTheme: () => ({ colors: { text: '#000' } }),
}));
jest.mock('@/services/health/healthkit', () => ({
  isAvailable: jest.fn(() => true),
  requestReadAccess: jest.fn(async () => {}),
  getDailyTotals: jest.fn(),
  getWorkouts: jest.fn(),
}));

const mocked = jest.mocked(healthkit);
const press = () => fireEvent.press(screen.getByText('Request access and load'));

beforeEach(() => jest.clearAllMocks());

test('does not query before the button is pressed', async () => {
  await render(<HealthDiagnosticScreen />);
  expect(mocked.requestReadAccess).not.toHaveBeenCalled();
  expect(mocked.getDailyTotals).not.toHaveBeenCalled();
});

test('shows totals and workouts, with a dash for missing values', async () => {
  mocked.getDailyTotals.mockResolvedValue([
    {
      day: toDayKey(new Date()),
      steps: 1234,
      distanceMi: null,
      activeKcal: 300,
      restingKcal: 1600,
    },
  ]);
  mocked.getWorkouts.mockResolvedValue([
    {
      uuid: 'a',
      activityType: 37,
      startAt: new Date(),
      endAt: new Date(),
      durationS: 1800,
      activeKcal: null,
      sourceName: 'Watch',
    },
  ]);

  await render(<HealthDiagnosticScreen />);
  await press();

  expect(screen.getByText('Steps: 1234')).toBeOnTheScreen();
  expect(screen.getByText('Distance: — mi')).toBeOnTheScreen();
  expect(screen.getByText(/Running .* 30 min · — kcal · Watch/)).toBeOnTheScreen();
});

test('shows a failure in full and still shows what loaded', async () => {
  mocked.getDailyTotals.mockRejectedValue(new Error('totals exploded'));
  mocked.getWorkouts.mockResolvedValue([]);

  await render(<HealthDiagnosticScreen />);
  await press();

  expect(screen.getByText(/Daily totals: Error: totals exploded/)).toBeOnTheScreen();
  expect(screen.getByText('None found.')).toBeOnTheScreen();
});
