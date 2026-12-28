import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import ReviewScreen from '@/app/review';
import { DbContext } from '@/components/DatabaseProvider';
import type { Db } from '@/db/createDb';
import { getSavedFoods } from '@/db/repos/foods';
import { getDay, logFood } from '@/db/repos/logEntries';
import { openTestDb } from '@/db/testDb';
import { toDayKey } from '@/domain/dates';
import { emptyDraft, putDraft } from '@/services/drafts';
import { params, router } from '@/testUtils/routerMock';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('expo-router', () => require('@/testUtils/routerMock').routerMock);
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

let db: Db;
const today = toDayKey(new Date());

beforeEach(async () => {
  jest.clearAllMocks();
  params.current = {};
  db = await openTestDb();
});

async function open(next: Record<string, string> = {}) {
  params.current = next;
  await render(
    <DbContext value={db}>
      <ReviewScreen />
    </DbContext>,
  );
  await screen.findByText('Save');
}

const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);
const save = () => screen.getByRole('button', { name: 'Save' });
const pressSave = () => fireEvent.press(save());

async function fill() {
  await type('Name', 'Toast');
  await type('Calories (kcal)', '150');
  await type('Protein (g)', '5,5');
  await type('Carbs (g)', '28');
  await type('Fat (g)', '1.5');
}

const draft = {
  ...emptyDraft(),
  name: 'Oats',
  basis: 'per_100g' as const,
  kcal: 380,
  proteinG: 13,
  carbsG: 66,
  fatG: 7,
};

test('manual entry logs one serving to today', async () => {
  await open();
  expect(screen.getByText('Source: Manual')).toBeOnTheScreen();
  await fill();
  expect(screen.getByText('150 kcal · P 5.5 g · C 28 g · F 1.5 g')).toBeOnTheScreen();
  await pressSave();

  await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith('/'));
  expect(await getDay(db, today)).toMatchObject([
    { amount: 1, unit: 'serving', food: { name: 'Toast' }, totals: { proteinG: 5.5 } },
  ]);
  expect(await getSavedFoods(db)).toEqual([]);
});

test('the top of the form is not left behind a transparent header', async () => {
  await open();
  const [scroll] = screen.root!.queryAll((node) => node.type === 'RCTScrollView');
  expect(scroll.props.contentInsetAdjustmentBehavior).toBe('automatic');
});

test('the switch saves the food, and a past day is logged to', async () => {
  await open({ day: '2026-01-05' });
  await fill();
  await fireEvent(screen.getByLabelText('Save to my foods'), 'valueChange', true);
  await pressSave();

  await waitFor(() => expect(router.dismissTo).toHaveBeenCalled());
  expect(await getDay(db, '2026-01-05')).toHaveLength(1);
  expect(await getSavedFoods(db)).toMatchObject([{ name: 'Toast' }]);
});

test('Save stays disabled until name, nutrients and amount are valid', async () => {
  await open();
  expect(save()).toBeDisabled();
  expect(screen.getAllByText('Required')).toHaveLength(5);

  await fill();
  expect(save()).toBeEnabled();
  expect(screen.queryByText('Required')).toBeNull();

  for (const [label, bad, good] of [
    ['Name', '  ', 'Toast'],
    ['Fat (g)', '', '0'],
    ['Amount', '0', '2'],
    ['Serving size', '0', ''],
  ]) {
    await type(label, bad);
    expect(save()).toBeDisabled();
    await type(label, good);
    expect(save()).toBeEnabled();
  }
  await pressSave();
  await waitFor(() => expect(router.dismissTo).toHaveBeenCalled());
});

test('warns about mismatched calories without blocking', async () => {
  await open();
  await fill();
  expect(screen.queryByText(/Check the numbers/)).toBeNull();
  await type('Calories (kcal)', '900');
  expect(screen.getByText(/Check the numbers/)).toBeOnTheScreen();
  expect(save()).toBeEnabled();
});

test('a double tap saves once', async () => {
  await open();
  await fill();
  const button = save();
  await act(async () => {
    fireEvent.press(button);
    fireEvent.press(button);
  });

  await waitFor(() => expect(router.dismissTo).toHaveBeenCalled());
  expect(router.dismissTo).toHaveBeenCalledTimes(1);
  expect(await getDay(db, today)).toHaveLength(1);
});

test('a draft with a missing nutrient highlights it until filled', async () => {
  await open({ draft: putDraft({ draft: { ...draft, source: 'usda', fatG: null } }) });
  expect(screen.getByText('Source: USDA')).toBeOnTheScreen();
  expect(screen.getAllByText('Required')).toHaveLength(1);
  expect(save()).toBeDisabled();
});

test('offers servings only with a serving size, and resets the amount with the unit', async () => {
  await open({ draft: putDraft({ draft }) });
  expect(screen.getByLabelText('Amount')).toHaveDisplayValue('100');
  expect(screen.queryByLabelText('Unit: servings')).toBeNull();

  await type('Serving size', '40');
  await type('Amount', '250');
  await fireEvent.press(screen.getByLabelText('Unit: servings'));

  expect(screen.getByLabelText('Amount')).toHaveDisplayValue('1');
  expect(screen.getByText(/^152 kcal/)).toBeOnTheScreen();
});

test('a food seen before opens with the stored corrections', async () => {
  const usda = { ...draft, source: 'usda' as const, sourceId: '1' };
  await logFood(db, {
    food: { ...usda, name: 'My oats', kcal: 400 },
    foodId: null,
    isSaved: true,
    amount: 40,
    unit: 'g',
    day: '2026-01-01',
  });

  await open({ draft: putDraft({ draft: usda }) });

  expect(screen.getByLabelText('Name')).toHaveDisplayValue('My oats');
  expect(screen.getByLabelText('Calories (kcal)')).toHaveDisplayValue('400');
});

test('editing an entry changes its amount only', async () => {
  const id = await logFood(db, {
    food: draft,
    foodId: null,
    isSaved: false,
    amount: 50,
    unit: 'g',
    day: today,
  });

  await open({ entry: id });
  expect(screen.queryByLabelText('Calories (kcal)')).toBeNull();
  await type('Amount', '80');
  await pressSave();

  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(await getDay(db, today)).toMatchObject([{ id, amount: 80, totals: { kcal: 304 } }]);
});
