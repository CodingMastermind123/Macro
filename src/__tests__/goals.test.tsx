import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import GoalsScreen from '@/app/goals';
import HomeScreen from '@/app/index';
import { DbContext } from '@/components/DatabaseProvider';
import type { Db } from '@/db/createDb';
import { getActiveGoal } from '@/db/repos/goals';
import { getTargetForDay } from '@/db/repos/targets';
import { getWeights, saveWeight } from '@/db/repos/weights';
import { openTestDb } from '@/db/testDb';
import { addDays, toDayKey } from '@/domain/dates';
import { lbToKg } from '@/domain/units';
import { params, router } from '@/testUtils/routerMock';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('@/testUtils/routerMock').routerMock);
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@/testUtils/swipeableMock'),
);
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

let db: Db;
const today = toDayKey(new Date());
// 25 years old on any day the tests run.
const birthDate = `${Number(today.slice(0, 4)) - 25}-01-01`;

beforeEach(async () => {
  jest.clearAllMocks();
  params.current = {};
  db = await openTestDb();
});

const show = (node: React.ReactNode) => render(<DbContext value={db}>{node}</DbContext>);
const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const save = () => screen.getByRole('button', { name: 'Save' });

/** 5 ft 11 in, 176.4 lb, male, 25, light activity: the plan's example, near enough. */
async function fill(goal = '165') {
  await show(<GoalsScreen />);
  await screen.findByText('Save');
  await press('Sex (used by the calorie formula): Male');
  await type('Birth date', birthDate);
  await type('Height (ft)', '5');
  await type('Height (in)', '11');
  await press('Activity: Light');
  await type('Current weight (lb)', '176.4');
  await type('Goal weight (lb)', goal);
}

test('shows how the target was reached, then saves it and the first weigh-in', async () => {
  await show(<GoalsScreen />);
  await screen.findByText('Save');
  expect(save()).toBeDisabled();
  await screen.unmount();

  await fill();
  expect(screen.getByText(/^Daily burn: 2,485 kcal$/)).toBeOnTheScreen();
  expect(screen.getByText(/^Deficit: /)).toBeOnTheScreen();
  expect(screen.getByText('Target: 1,980 kcal a day')).toBeOnTheScreen();
  expect(screen.getByText(/^Estimated goal date: \w{3} \d/)).toBeOnTheScreen();

  await fireEvent.press(save());

  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(await getTargetForDay(db, today)).toMatchObject({ kcal: 1980, method: 'formula' });
  expect(await getTargetForDay(db, addDays(today, -1))).toBeNull();
  expect(await getActiveGoal(db)).toMatchObject({ rateLbPerWeek: 1 });
  expect(await getWeights(db)).toMatchObject([{ day: today }]);
});

test('a goal above the current weight is a gain', async () => {
  await fill('185');
  expect(screen.getByText(/^Surplus: /)).toBeOnTheScreen();
});

test('too fast a pace is explained and only changed when asked', async () => {
  await fill();
  await type('Pace toward the goal (lb a week)', '3');

  expect(screen.getByText(/Losing faster than 1.76 lb a week/)).toBeOnTheScreen();
  expect(save()).toBeDisabled();
  expect(screen.getByLabelText('Pace toward the goal (lb a week)').props.value).toBe('3');

  await press('Use this plan');
  expect(save()).toBeEnabled();
  expect(screen.queryByText(/Losing faster/)).toBeNull();
});

test('calories typed by hand are kept as manual, and held to the floor', async () => {
  await fill();
  await type('Calories by hand', '1400');
  expect(screen.getByText(/below the minimum of 1500/)).toBeOnTheScreen();
  expect(save()).toBeDisabled();

  await type('Calories by hand', '1800');
  await fireEvent.press(save());
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(await getTargetForDay(db, today)).toMatchObject({ kcal: 1800, method: 'manual' });
});

test('uses the weigh-in trend, and Home shows the target from the day it was set', async () => {
  await saveWeight(db, addDays(today, -1), lbToKg(177));
  await saveWeight(db, today, lbToKg(175.8));
  await show(<GoalsScreen />);
  expect(await screen.findByText('Current weight: 176.4 lb, from your weigh-ins')).toBeOnTheScreen();
  await press('Sex (used by the calorie formula): Male');
  await type('Birth date', birthDate);
  await type('Height (ft)', '5');
  await type('Height (in)', '11');
  await press('Activity: Light');
  await type('Goal weight (lb)', '165');
  await fireEvent.press(save());
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  await screen.unmount();

  await show(<HomeScreen />);
  expect(await screen.findByText('— / 1,980')).toBeOnTheScreen();

  await press('Previous day');
  await waitFor(() => expect(screen.getByText('—')).toBeOnTheScreen());
});
