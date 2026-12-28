/**
 * Zurückwischen vom linken Rand (NFA-DES-09): Die Seite hängt am Finger, die vorige liegt schon
 * darunter. Ersetzt die Geste von iOS, die in einer Web-App nur ein altes Bild zeigt und beim
 * Wechsel zur echten Seite ruckelt. Ohne View Transitions (iOS vor 18) bleibt die von iOS.
 */
import { isPageTransitionRunning, nextPage, type Router } from './pageTransition.ts';

/** So nah am Rand beginnt die Geste. */
const EDGE_PX = 24;
/** Ab diesem Weg ist klar, ob gewischt, gescrollt oder nur getippt wird. */
const DECIDE_PX = 10;
/** Ab diesem Anteil der Breite führt Loslassen zurück … */
const COMPLETE_SHARE = 0.4;
/** … oder ab diesem Tempo (Pixel je Millisekunde), auch bei kurzem Weg. */
const FLING_SPEED = 0.25;
/** Dauer für das letzte Stück nach dem Loslassen, bei ganzer Breite. */
const SETTLE_MS = 300;

const TAPPABLE = 'a, button, input, select, textarea, label, summary';

interface Swipe {
  readonly move: (share: number) => void;
  readonly release: (complete: boolean) => void;
}

/** Schaltet die Geste ein; gilt für alle Seiten, solange es eine vorige gibt. */
export function enableSwipeBack(router: Router): void {
  if (!('startViewTransition' in document)) return;
  document.addEventListener(
    'touchstart',
    (event) => {
      const [touch] = event.touches;
      if (!touch || event.touches.length > 1 || touch.clientX > EDGE_PX) return;
      if (!canGoBack() || document.querySelector('dialog:modal')) return;
      // Hält die Geste von iOS an. Tippen und Scrollen am Rand übernimmt deshalb `track`.
      event.preventDefault();
      if (!isPageTransitionRunning() && event.target)
        track(router, event.target, touch, event.timeStamp);
    },
    { capture: true, passive: false },
  );
}

/** Der Router zählt die Einträge im Verlauf mit; der erste der App hat die Nummer 0. */
function canGoBack(): boolean {
  const state = window.history.state as { readonly idx?: number } | null;
  return (state?.idx ?? 0) > 0;
}

/** Verfolgt einen Finger. Hängt am berührten Element: Nur dort kommen die Ereignisse weiter an,
    auch wenn seine Seite inzwischen aus dem Dokument verschwunden ist. */
function track(router: Router, target: EventTarget, start: Touch, startTime: number): void {
  const controller = new AbortController();
  const { signal } = controller;
  const { clientX: startX, clientY: startY } = start;
  // Zeiten aus den Ereignissen: Die Uhr der App hinkt nach, solange sie die Seite aufbaut.
  let last = { x: startX, y: startY, time: startTime };
  let speed = 0;
  let scrolling = false;
  let swipe: Swipe | undefined;

  const onMove = (event: Event) => {
    const [touch] = (event as TouchEvent).touches;
    if (!touch) return;
    const { clientX: x, clientY: y } = touch;
    const time = event.timeStamp;
    if (!swipe && !scrolling) {
      const [dx, dy] = [x - startX, y - startY];
      if (Math.hypot(dx, dy) < DECIDE_PX) return;
      if (dx > Math.abs(dy)) swipe = startSwipe(router);
      else scrolling = true;
    }
    if (scrolling) window.scrollBy(0, last.y - y);
    swipe?.move((x - startX) / window.innerWidth);
    speed = (x - last.x) / Math.max(1, time - last.time);
    last = { x, y, time };
  };

  const onEnd = (event: Event) => {
    controller.abort();
    if (swipe) {
      const share = (last.x - startX) / window.innerWidth;
      const resting = event.timeStamp - last.time > 100;
      const flung = resting ? 0 : speed;
      const complete = flung > FLING_SPEED || (share > COMPLETE_SHARE && flung > -FLING_SPEED);
      swipe.release(event.type === 'touchend' && complete);
    } else if (!scrolling && event.type === 'touchend' && target instanceof Element) {
      const element = target.closest<HTMLElement>(TAPPABLE);
      element?.focus({ preventScroll: true });
      element?.click();
    }
  };

  target.addEventListener('touchmove', onMove, { signal, passive: true });
  target.addEventListener('touchend', onEnd, { signal });
  target.addEventListener('touchcancel', onEnd, { signal });
}

/**
 * Wechselt sofort zur vorigen Seite, hält aber das Bild der jetzigen darüber und bewegt beide
 * mit dem Finger. Bricht jemand ab, geht es im Verlauf wieder vor, noch unter dem Bild.
 */
function startSwipe(router: Router): Swipe {
  const root = document.documentElement;
  // Tastatur schließen, sonst klappt sie mitten in der Bewegung ein.
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  root.dataset['pageMotion'] = 'swipe';

  let share = 0;
  let released: boolean | undefined;
  let animations: Animation[] | undefined;

  const show = () => {
    for (const animation of animations ?? []) {
      const { duration } = animation.effect?.getComputedTiming() ?? {};
      animation.currentTime = share * Number(duration ?? 0);
    }
  };

  const settle = (complete: boolean) => {
    const from = share;
    const to = complete ? 1 : 0;
    const duration = Math.max(1, SETTLE_MS * Math.abs(to - from));
    const start = performance.now();
    const step = (now: number) => {
      const time = Math.min(1, Math.max(0, now - start) / duration);
      share = from + (to - from) * (1 - (1 - time) ** 2);
      show();
      if (time < 1) requestAnimationFrame(step);
      else void end(complete);
    };
    requestAnimationFrame(step);
  };

  const end = async (complete: boolean) => {
    if (!complete) {
      const arrived = nextPage(router);
      await router.navigate(1);
      await arrived;
    }
    transition.skipTransition();
  };

  const transition = document.startViewTransition(async () => {
    const arrived = nextPage(router);
    await router.navigate(-1);
    // Eine Rückfrage („Eingaben verwerfen?“) hält den Wechsel an.
    if (!(await arrived)) transition.skipTransition();
  });
  transition.ready.then(
    () => {
      animations = document
        .getAnimations()
        .filter((a) => a instanceof CSSAnimation && a.animationName.startsWith('page-'));
      show();
      if (released !== undefined) settle(released);
    },
    // Abgebrochen; die Seite steht dann schon richtig.
    () => undefined,
  );
  void transition.finished
    .catch(() => undefined)
    .finally(() => {
      delete root.dataset['pageMotion'];
    });

  return {
    move: (next) => {
      share = Math.min(1, Math.max(0, next));
      show();
    },
    release: (complete) => {
      released = complete;
      if (animations) settle(complete);
    },
  };
}
