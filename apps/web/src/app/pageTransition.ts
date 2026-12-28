/**
 * Seitenwechsel über die ganze Breite (NFA-DES-09): Der Browser hält die alte Seite als Bild
 * fest und schiebt beide gegeneinander (View Transitions, iOS ab 18). Kann er das nicht,
 * übernimmt die einfachere Bewegung in AppShell.
 */
import { matchRoutes, resolvePath, type createHashRouter } from 'react-router';
import { isAreaState, pageMotion } from './pageMotion.ts';
import { isRouteHandle } from './routeHandle.ts';

export type Router = ReturnType<typeof createHashRouter>;

/** Länger wartet der Übergang nicht auf die neue Seite; so lange steht das Bild still. */
const COMMIT_TIMEOUT_MS = 500;
/** So lange hat der Browser Zeit, einen Tipp selbst als Klick zu melden. */
const TAP_WAIT_MS = 60;
/** Bewegt sich der Finger weiter, war es kein Tipp. */
const TAP_TOLERANCE_PX = 10;

let onCommit: (() => void) | undefined;

/** AppShell meldet, dass die neue Seite im Dokument steht. */
export function pageCommitted(): void {
  onCommit?.();
}

/** Läuft gerade ein Übergang des Browsers? */
export function isPageTransitionRunning(): boolean {
  return document.documentElement.dataset['pageMotion'] !== undefined;
}

/** Wartet auf die neue Seite; `false`, wenn eine Rückfrage den Wechsel anhält. */
export function nextPage(router: Router): Promise<boolean> {
  return new Promise((resolve) => {
    const finish = (arrived: boolean) => {
      clearTimeout(timer);
      unsubscribe();
      onCommit = undefined;
      resolve(arrived);
    };
    const timer = setTimeout(() => {
      finish(false);
    }, COMMIT_TIMEOUT_MS);
    const unsubscribe = router.subscribe(({ blockers }) => {
      if ([...blockers.values()].some(({ state }) => state === 'blocked')) finish(false);
    });
    onCommit = () => {
      finish(true);
    };
  });
}

/**
 * Während des Übergangs liegt das Bild des Browsers über der Seite, ein Tipp trifft nur
 * `<html>`. Meldet der Browser den Klick dort oder gar nicht, wird er hier nachgeholt.
 */
function forwardTap(down: PointerEvent): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const root = document.documentElement;
  const click = (x: number, y: number): boolean => {
    const hit = document.elementFromPoint(x, y);
    if (!hit || hit === root) return false;
    stop();
    const target = hit.closest<HTMLElement>('a, button, input, select, textarea, label, summary');
    target?.focus({ preventScroll: true });
    target?.click();
    return true;
  };
  const onClick = (event: MouseEvent) => {
    if (event.target !== root) stop();
    else click(event.clientX, event.clientY);
  };
  const onUp = (up: PointerEvent) => {
    const moved = Math.hypot(up.clientX - down.clientX, up.clientY - down.clientY);
    if (moved > TAP_TOLERANCE_PX) {
      stop();
      return;
    }
    timer = setTimeout(() => {
      if (!click(up.clientX, up.clientY)) stop();
    }, TAP_WAIT_MS);
  };
  const stop = () => {
    clearTimeout(timer);
    document.removeEventListener('click', onClick, { capture: true });
    document.removeEventListener('pointerup', onUp, { capture: true });
    document.removeEventListener('pointercancel', stop, { capture: true });
  };
  document.addEventListener('click', onClick, { capture: true });
  document.addEventListener('pointerup', onUp, { capture: true, once: true });
  // Aus dem Tipp wurde Scrollen.
  document.addEventListener('pointercancel', stop, { capture: true, once: true });
}

async function slide(router: Router, motion: 'forward' | 'back', navigate: () => Promise<void>) {
  const root = document.documentElement;
  root.dataset['pageMotion'] = motion;
  const transition = document.startViewTransition(async () => {
    const arrived = nextPage(router);
    await navigate();
    if (!(await arrived)) transition.skipTransition();
  });
  // Wer schon weitertippt, wartet nicht auf das Ende: Die neue Seite steht dann sofort da.
  const skip = (event: PointerEvent) => {
    transition.skipTransition();
    forwardTap(event);
  };
  document.addEventListener('pointerdown', skip, { capture: true });
  // Ein übersprungener Übergang ist kein Fehler.
  transition.ready.catch(() => undefined);
  void transition.finished
    .catch(() => undefined)
    .finally(() => {
      document.removeEventListener('pointerdown', skip, { capture: true });
      delete root.dataset['pageMotion'];
    });
  await transition.updateCallbackDone;
}

/** Ergänzt den Router: Hineingehen und Zurück laufen als Übergang, alles andere wie bisher. */
export function withPageTransitions(router: Router): Router {
  const navigate = router.navigate.bind(router) as (
    to: unknown,
    options?: unknown,
  ) => Promise<void>;
  const isSubPage = (path: string) => {
    const handle: unknown = matchRoutes(router.routes, path)?.at(-1)?.route.handle;
    return isRouteHandle(handle) && Boolean(handle.back);
  };

  const animated = async (
    to: Parameters<typeof resolvePath>[0] | number | null,
    options?: { readonly replace?: boolean; readonly state?: unknown },
  ): Promise<void> => {
    const run = () => navigate(to, options);
    if (to === null || !('startViewTransition' in document) || isPageTransitionRunning()) {
      return run();
    }
    const from = router.state.location.pathname;
    const back = to === -1;
    const target = typeof to === 'number' ? '' : resolvePath(to, from).pathname;
    const motion = pageMotion({
      from,
      to: target,
      fromSubPage: isSubPage(from),
      toSubPage: isSubPage(target),
      type: typeof to === 'number' ? 'POP' : options?.replace ? 'REPLACE' : 'PUSH',
      backPressed: back,
      areaPressed: isAreaState(options?.state),
    });
    return motion === 'forward' || motion === 'back' ? slide(router, motion, run) : run();
  };
  router.navigate = animated;
  return router;
}
