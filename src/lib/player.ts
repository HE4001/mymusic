export function clampMediaTime(seconds: number, duration: number): number {
  if (!Number.isFinite(seconds) || !Number.isFinite(duration) || duration <= 0) return 0;
  return Math.min(Math.max(0, seconds), Math.max(0, duration - 0.05));
}

export function mayContinueAsyncPlayback(
  operationId: number,
  currentOperationId: number,
  wantsPlayback: boolean,
): boolean {
  return operationId === currentOperationId && wantsPlayback;
}
