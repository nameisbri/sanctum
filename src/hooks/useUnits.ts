// Sanctum tracks all weights in kilograms. Values are stored and displayed
// exactly as entered — there is no unit conversion.

export function formatWeight(weight: number): string {
  return `${weight} kg`;
}

export function formatVolumeWithUnit(volume: number): string {
  if (volume >= 10000) {
    return `${(volume / 1000).toFixed(1)}k kg`;
  }
  return `${volume.toLocaleString()} kg`;
}
