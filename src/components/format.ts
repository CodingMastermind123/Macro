// Rounding happens here, for display only. Stored values are never rounded.
import { addDays, dayKeyToLocalDate } from '@/domain/dates';
import type { Basis, Nutrients, PartialNutrients, Unit } from '@/domain/types';
import { kgToLb } from '@/domain/units';

export const BASIS_NAMES: Record<Basis, string> = {
  per_serving: 'Per serving',
  per_100g: 'Per 100 g',
  per_100ml: 'Per 100 ml',
};

export const formatKcal = (value: number | null) =>
  value === null ? '—' : Math.round(value).toLocaleString('en-US');

export const formatGrams = (value: number | null) =>
  value === null ? '—' : String(Math.round(value * 10) / 10);

export const formatMacros = (n: PartialNutrients | Nutrients) =>
  `P ${formatGrams(n.proteinG)} g · C ${formatGrams(n.carbsG)} g · F ${formatGrams(n.fatG)} g`;

export const formatTotals = (totals: Nutrients | null) =>
  totals
    ? `${formatKcal(totals.kcal)} kcal · ${formatMacros(totals)}`
    : 'Fill in the marked fields to see the total';

export const formatLb = (kg: number | null) => (kg === null ? '—' : kgToLb(kg).toFixed(1));

export const formatDate = (day: string) =>
  dayKeyToLocalDate(day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

export function formatAmount(amount: number, unit: Unit): string {
  const value = Math.round(amount * 100) / 100;
  if (unit !== 'serving') return `${value} ${unit}`;
  return `${value} ${value === 1 ? 'serving' : 'servings'}`;
}

export function formatDay(day: string, today: string): string {
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  return dayKeyToLocalDate(day).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}
