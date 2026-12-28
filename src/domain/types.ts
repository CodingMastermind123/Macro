// The shapes shared by every input method, the database and the screens.

export type Basis = 'per_100g' | 'per_100ml' | 'per_serving';
export type Unit = 'g' | 'ml' | 'serving';
export type FoodSource = 'manual' | 'usda' | 'open_food_facts' | 'ai_estimate';

export interface Nutrients {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

/** A value that the source did not give is `null`, never 0. */
export type PartialNutrients = { [K in keyof Nutrients]: number | null };

/** What every input method produces and the review screen receives. */
export interface FoodDraft extends PartialNutrients {
  name: string;
  brand: string | null;
  source: FoodSource;
  /** FDC id or barcode. */
  sourceId: string | null;
  barcode: string | null;
  basis: Basis;
  /** For example "1 cup". */
  servingLabel: string | null;
  /** Amount of `servingSizeUnit` in one serving. */
  servingSize: number | null;
  servingSizeUnit: 'g' | 'ml' | null;
}

/** A draft whose missing nutrients have been resolved, so it can be saved. */
export type ResolvedFood = FoodDraft & Nutrients;
