/** Never let optional remote metadata prevent a durable result for an already paid request. */
export function requestId(value: unknown): string | undefined {
  return typeof value === 'string' && value.length <= 128 && /^[A-Za-z0-9][A-Za-z0-9_.:/@+-]*$/.test(value) ? value : undefined;
}
export function tokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}
export function difference(total: number | undefined, subset: number | undefined): number | undefined {
  return total !== undefined && subset !== undefined && subset <= total ? total - subset : undefined;
}
