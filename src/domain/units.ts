// The screens show US units; storage is metric.

export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;

/** Body weights outside this are typing slips, such as a missing decimal point. */
export const WEIGHT_LB_RANGE = { min: 50, max: 1000 };

export const isPlausibleWeightLb = (lb: number | null): lb is number =>
  lb !== null && lb >= WEIGHT_LB_RANGE.min && lb <= WEIGHT_LB_RANGE.max;

export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const kgToLb = (kg: number) => kg / KG_PER_LB;

export const feetInchesToCm = (feet: number, inches: number) => (feet * 12 + inches) * CM_PER_IN;

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  // Rounded before splitting, so that 5 ft 12 in can never appear.
  const total = Math.round((cm / CM_PER_IN) * 10) / 10;
  const feet = Math.floor(total / 12);
  return { feet, inches: Math.round((total - feet * 12) * 10) / 10 };
}
