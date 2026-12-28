// Rounding happens here, for display only. Stored values are never rounded.
import { addDays, dayKeyToLocalDate } from '@/domain/dates';
import type { Nutrients, PartialNutrients, Unit } from '@/domain/types';

export const formatKcal = (value: number | null) =>
  value === null ? '—' : Math.round(value).toLocaleString('en-US');

export const formatGrams = (value: number | null) =>
  value === null ? '—' : String(Math.round(value * 10) / 10);

export const formatMacros = (n: PartialNutrients | Nutrients) =>
  `P ${formatGrams(n.proteinG)} g · C ${formatGrams(n.carbsG)} g · F ${formatGrams(n.fatG)} g`;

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
