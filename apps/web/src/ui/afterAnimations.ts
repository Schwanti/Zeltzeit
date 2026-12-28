/**
 * Ruft `done` auf, sobald die laufenden Animationen des Elements zu Ende sind, ohne
 * Animation sofort. So bleibt ein Element bis zum Ende seiner Ausblendung stehen.
 */
export function afterAnimations(element: Element, done: () => void): void {
  const running = 'getAnimations' in element ? element.getAnimations() : [];
  if (running.length === 0) {
    done();
    return;
  }
  void Promise.allSettled(running.map((animation) => animation.finished)).then(done);
}
