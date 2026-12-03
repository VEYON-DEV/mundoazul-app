/** El comienzo automático depende de un número realmente reproducido. */
export function runChairCount(
  spoken: Promise<boolean>,
  milliseconds: number,
  next: () => void,
  interrupted: () => void,
): () => void {
  let active = true;
  let heard = false;
  let elapsed = false;
  const continueIfReady = () => { if (active && heard && elapsed) next(); };
  const timer = setTimeout(() => { elapsed = true; continueIfReady(); }, milliseconds);
  const fail = () => { if (active && !heard) { active = false; interrupted(); } };
  const deadline = setTimeout(fail, 15_000);
  void spoken.then((completed) => {
    if (!completed) return fail();
    heard = true;
    continueIfReady();
  }, fail);
  return () => { active = false; clearTimeout(timer); clearTimeout(deadline); };
}
