import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import WeightScreen from '@/app/weight';
import { DbContext } from '@/components/DatabaseProvider';
import type { Db } from '@/db/createDb';
import { saveGoalPlan } from '@/db/repos/goals';
import { getWeights, saveWeight } from '@/db/repos/weights';
import { openTestDb } from '@/db/testDb';
import { addDays, toDayKey } from '@/domain/dates';
import { lbToKg } from '@/domain/units';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('@/testUtils/routerMock').routerMock);
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@/testUtils/swipeableMock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

let db: Db;
const today = toDayKey(new Date());

beforeEach(async () => {
  db = await openTestDb();
});

const show = () =>
  render(
    <DbContext value={db}>
      <WeightScreen />
    </DbContext>,
  );
const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

test('saves today, with a comma, and refuses a slip', async () => {
  await show();
  await screen.findByText('No weigh-ins yet.');

  await type('Weight today (lb)', '1765');
  expect(screen.getByRole('button', { name: 'Save weight' })).toBeDisabled();

  await type('Weight today (lb)', '176,5');
  await press('Save weight');

  expect(await screen.findByText('Trend: 176.5 lb')).toBeOnTheScreen();
  expect(await getWeights(db)).toMatchObject([{ day: today }]);
});

test('an earlier weigh-in can be corrected and deleted', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await saveWeight(db, addDays(today, -1), lbToKg(180));
  await show();

  await fireEvent.press(await screen.findByRole('button', { name: '180.0 lb, Yesterday' }));
  await type('Weight on Yesterday (lb)', '178');
  await press('Save weight');

  await screen.findByRole('button', { name: '178.0 lb, Yesterday' });
  expect(await getWeights(db)).toHaveLength(1);

  await press('Delete');
  await act(async () => alert.mock.calls[0][2]?.[1].onPress?.());
  await waitFor(() => expect(screen.getByText('No weigh-ins yet.')).toBeOnTheScreen());
});

test('shows the trend and its rate against the goal', async () => {
  for (const [ago, lb] of [[14, 182], [7, 181], [0, 180]]) {
    await saveWeight(db, addDays(today, -ago), lbToKg(lb));
  }
  await saveGoalPlan(db, {
    profile: { sex: 'male', birthDate: '2000-01-01', heightCm: 180, activityFactor: 1.375 },
    goal: {
      startWeightKg: lbToKg(182),
      goalWeightKg: lbToKg(170),
      rateLbPerWeek: 1,
      proteinGPerLb: 0.8,
      fatPct: 28,
    },
    target: {
      effectiveDay: today,
      kcal: 2000,
      proteinG: 144,
      carbsG: 216,
      fatG: 62,
      burnKcal: 2500,
      method: 'formula',
    },
  });
  await show();

  expect(await screen.findByText('Change: −1.00 lb a week')).toBeOnTheScreen();
  expect(screen.getByText('Goal: 170.0 lb · 10.0 lb to go')).toBeOnTheScreen();
});
