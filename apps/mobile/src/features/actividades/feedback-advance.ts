/** Espera la narración y deja tiempo para leer aunque el audio no esté disponible. */
export function scheduleFeedbackAdvance(
  narration: Promise<boolean>,
  minimumMs: number,
  advance: () => void,
): () => void {
  let finished = false;
  let elapsed = false;
  let narrated = false;
  const complete = () => {
    if (finished || !elapsed || !narrated) return;
    cancel();
    advance();
  };
  const heard = () => { narrated = true; complete(); };
  const minimum = setTimeout(() => { elapsed = true; complete(); }, minimumMs);
  const deadline = setTimeout(heard, Math.max(minimumMs, 60_000));
  const cancel = () => {
    finished = true;
    clearTimeout(minimum);
    clearTimeout(deadline);
  };
  void narration.then(heard, heard);
  return cancel;
}
