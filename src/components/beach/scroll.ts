const ease = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

/**
 * Reads the normal page scroll and returns 0 (morning) to 4 (dusk).
 * Each new section starts its change of light as it enters the bottom of the
 * window and finishes once it is a fifth of the way from the top.
 */
export function readDay(): number {
  const h = window.innerHeight;
  let t = 0;
  document.querySelectorAll<HTMLElement>("[data-day]").forEach((el, i) => {
    if (i > 0) t += ease((h - el.getBoundingClientRect().top) / (h * 0.8));
  });
  return t;
}
