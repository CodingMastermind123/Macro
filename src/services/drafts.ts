// Hands a food to the review screen. Only the id goes into the route, so no
// large or lossy route params.
import type { FoodDraft, Unit } from '@/domain/types';

export interface ReviewInput {
  draft: FoodDraft;
  /** Set when the draft is a food already stored. */
  foodId?: string;
  isSaved?: boolean;
  amount?: number;
  unit?: Unit;
}

const drafts = new Map<string, ReviewInput>();
let next = 0;

export function putDraft(input: ReviewInput): string {
  const id = String(++next);
  drafts.set(id, input);
  return id;
}

export const getDraft = (id: string): ReviewInput | undefined => drafts.get(id);

export const emptyDraft = (): FoodDraft => ({
  name: '',
  brand: null,
  source: 'manual',
  sourceId: null,
  barcode: null,
  basis: 'per_serving',
  kcal: null,
  proteinG: null,
  carbsG: null,
  fatG: null,
  servingLabel: null,
  servingSize: null,
  servingSizeUnit: null,
});
