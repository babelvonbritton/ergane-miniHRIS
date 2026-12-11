// Replays the press-confirmation ring on a control without delaying
// its action: pointerdown only toggles a class, so the control's own
// submit or click still runs immediately.
export function startPressPulse(element: HTMLElement | null): void {
  if (!element) return;
  element.classList.remove("is-pulsing");
  void element.offsetWidth;
  element.classList.add("is-pulsing");
}
