import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import AddScreen from '@/app/add';
import HomeScreen from '@/app/index';
import { DbContext } from '@/components/DatabaseProvider';
import { ProgressSummary } from '@/components/ProgressSummary';
import type { Db } from '@/db/createDb';
import { getSavedFoods } from '@/db/repos/foods';
import { getDay, logFood } from '@/db/repos/logEntries';
import { openTestDb } from '@/db/testDb';
import { addDays, toDayKey } from '@/domain/dates';
import { emptyDraft, getDraft } from '@/services/drafts';
import { params, router } from '@/testUtils/routerMock';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('@/testUtils/routerMock').routerMock);
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@/testUtils/swipeableMock'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

let db: Db;
const today = toDayKey(new Date());
const yesterday = addDays(today, -1);

beforeEach(async () => {
  jest.clearAllMocks();
  params.current = {};
  db = await openTestDb();
});

const show = (node: React.ReactNode) => render(<DbContext value={db}>{node}</DbContext>);

const log = (name: string, day = today, isSaved = false) =>
  logFood(db, {
    food: { ...emptyDraft(), name, kcal: 200, proteinG: 10, carbsG: 20, fatG: 8 },
    foodId: null,
    isSaved,
    amount: 2,
    unit: 'serving',
    day,
  });

const press = (label: string) => fireEvent.press(screen.getByRole('button', { name: label }));

test('shows loading until the day is read', async () => {
  const slow: Db = { ...db, all: () => new Promise(() => {}) };
  await render(
    <DbContext value={slow}>
      <HomeScreen />
    </DbContext>,
  );
  expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
  expect(screen.queryByText('Nothing logged.')).toBeNull();
});

test('an empty day shows dashes, not zeros', async () => {
  await show(<HomeScreen />);
  expect(await screen.findByText('Nothing logged.')).toBeOnTheScreen();
  expect(screen.getByText('—')).toBeOnTheScreen();
  expect(screen.queryByText('0')).toBeNull();
});

test('shows the entries and their totals', async () => {
  await log('Toast');
  await log('Egg');
  await show(<HomeScreen />);

  expect(await screen.findByText('Toast')).toBeOnTheScreen();
  expect(screen.getByText('800')).toBeOnTheScreen();
  expect(screen.getByText('40 g')).toBeOnTheScreen();
});

test('over target is said in words', async () => {
  const totals = { kcal: 2200, proteinG: 100, carbsG: 250, fatG: 80 };
  await render(
    <ProgressSummary totals={totals} targets={{ kcal: 2000, proteinG: 140, carbsG: 200, fatG: 70 }} />,
  );
  expect(screen.getByText('kcal · 200 over target')).toBeOnTheScreen();
  expect(screen.getByText('50 g over')).toBeOnTheScreen();
  expect(screen.getByText('10 g over')).toBeOnTheScreen();
  expect(screen.getByText('100 / 140 g')).toBeOnTheScreen();
});

test('one tap logs an entry again, and a double tap does not log it twice', async () => {
  await log('Toast');
  await show(<HomeScreen />);
  const plus = await screen.findByRole('button', { name: 'Log Toast again' });

  await act(async () => {
    fireEvent.press(plus);
    fireEvent.press(plus);
  });

  await waitFor(() => expect(screen.getAllByText('Toast')).toHaveLength(2));
  expect(await getDay(db, today)).toHaveLength(2);
});

test('logging again after midnight uses the new day', async () => {
  jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 2, 7, 23, 59) });
  try {
    await log('Toast', '2026-03-07');
    await show(<HomeScreen />);
    const plus = await screen.findByRole('button', { name: 'Log Toast again' });

    jest.setSystemTime(new Date(2026, 2, 8, 0, 1));
    await fireEvent.press(plus);

    await waitFor(async () => expect(await getDay(db, '2026-03-08')).toHaveLength(1));
    expect(await getDay(db, '2026-03-07')).toHaveLength(1);
  } finally {
    jest.useRealTimers();
  }
});

test('delete can be undone', async () => {
  const id = await log('Toast');
  await show(<HomeScreen />);
  await screen.findByText('Toast');

  await press('Delete');
  expect(await screen.findByText('Deleted Toast')).toBeOnTheScreen();
  expect(await getDay(db, today)).toEqual([]);

  await press('Undo');
  await waitFor(() => expect(screen.queryByText('Deleted Toast')).toBeNull());
  expect((await getDay(db, today)).map((e) => e.id)).toEqual([id]);
});

test('earlier days can be browsed and added to', async () => {
  await log('Yesterday toast', yesterday);
  await show(<HomeScreen />);
  await screen.findByText('Nothing logged.');
  expect(screen.getByRole('button', { name: 'Next day' })).toBeDisabled();

  await press('Add food');
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/add', params: {} });

  await press('Previous day');
  expect(await screen.findByText('Yesterday toast')).toBeOnTheScreen();
  await press('Add food');
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/add', params: { day: yesterday } });
});

test('a recent food is logged again with one tap on the add screen', async () => {
  await log('Toast', yesterday);
  await show(<AddScreen />);
  await screen.findByText('Recent');

  await press('Log Toast again');

  await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith('/'));
  expect(await getDay(db, today)).toMatchObject([{ amount: 2, unit: 'serving' }]);
});

test('tapping a recent food reviews it with the previous amount', async () => {
  await log('Toast');
  await show(<AddScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: /^Toast, / }));

  const { params: sent } = router.push.mock.calls[0][0];
  expect(getDraft(sent.draft)).toMatchObject({ draft: { name: 'Toast' }, amount: 2 });
  expect(getDraft(sent.draft)?.foodId).toBeDefined();
});

test('a food can be removed from My foods, after confirming', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await log('Toast', today, true);
  await show(<AddScreen />);
  await screen.findByText('My foods');

  await press('Remove');
  expect(await getSavedFoods(db)).toHaveLength(1);
  await act(async () => alert.mock.calls[0][2]?.[1].onPress?.());

  await waitFor(() => expect(screen.queryByText('My foods')).toBeNull());
  expect(await getSavedFoods(db)).toEqual([]);
  expect(await getDay(db, today)).toHaveLength(1);
});
