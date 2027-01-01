/**
 * Zeile, die sich mit dem Finger nach links schieben lässt und rechts „Löschen“ freigibt
 * (FA-BUC-14). Verhalten wie in Mail-Apps: Der Knopf fährt mit der Zeile herein, zu weites Ziehen
 * federt nach, beim Löschen gleitet die Zeile hinaus und die Lücke schließt sich. Nur eine Abkürzung für Touch: Mit Maus, Tastatur und Vorlesefunktion führt der
 * Weg weiter über das Antippen der Zeile. Ganz durchziehen löscht nicht, erst der Knopf.
 */
import { Trash2 } from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { t } from '../i18n/index.ts';
import { afterAnimations } from './afterAnimations.ts';
import styles from './SwipeRow.module.css';

/** Ab diesem Weg ist klar, ob gewischt, gescrollt oder nur getippt wird. */
const DECIDE_PX = 10;
/** Ab diesem Tempo (Pixel je Millisekunde) zählt die Richtung, nicht der Weg. */
const FLING_SPEED = 0.25;
/** So viel vom Weg kommt noch an, wenn der Knopf schon ganz zu sehen ist. */
const ELASTIC_SHARE = 0.55;

type Phase = 'closed' | 'dragging' | 'open' | 'closing';

interface Drag {
  readonly pointerId: number;
  /** Hier wurde aus der Berührung ein Wischen; ab da hängt die Zeile am Finger. */
  startX: number;
  readonly startY: number;
  /** Stand der Zeile zu Beginn: offen oder zu. */
  readonly wasOpen: boolean;
  active: boolean;
  last: { readonly x: number; readonly time: number };
  speed: number;
}

interface SwipeRowProps {
  readonly children: ReactNode;
  /** Tipp auf „Löschen“; die Zeile verschwindet erst mit `removing`. */
  readonly onDelete: () => void;
  /** Lässt die Zeile hinausgleiten und ruft danach `onRemoved` auf. */
  readonly removing: boolean;
  readonly onRemoved: () => void;
  /** Die Zeile wurde aufgeschoben, die Geste ist also bekannt. */
  readonly onOpened?: (() => void) | undefined;
}

export function SwipeRow({ children, onDelete, removing, onRemoved, onOpened }: SwipeRowProps) {
  const [phase, setPhase] = useState<Phase>('closed');
  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<Drag | null>(null);
  /** Der Finger hat gezogen; ein Klick, der danach noch kommt, war nicht gemeint. */
  const draggedRef = useRef(false);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    if (phase === 'open') {
      track.style.transform = `translateX(${String(-(buttonRef.current?.offsetWidth ?? 0))}px)`;
    } else if (phase === 'closing') {
      track.style.transform = '';
      afterAnimations(track, () => {
        setPhase((current) => (current === 'closing' ? 'closed' : current));
      });
    }
  }, [phase]);

  const onRemovedRef = useRef(onRemoved);
  useLayoutEffect(() => {
    onRemovedRef.current = onRemoved;
  });
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!removing || !root) return;
    root.style.setProperty('--swipe-row-height', `${String(root.offsetHeight)}px`);
    root.dataset['removing'] = 'true';
    // Endet auch, wenn die Seite vorher verlassen wird; das Löschen geht dann nicht verloren.
    afterAnimations(root, () => {
      onRemovedRef.current();
    });
    return () => {
      delete root.dataset['removing'];
    };
  }, [removing]);

  // Eine Berührung woanders schließt die Zeile, auch wenn dort eine andere aufgeht.
  useEffect(() => {
    if (phase !== 'open') return;
    const onOutside = (event: Event) => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) return;
      setPhase('closing');
    };
    document.addEventListener('pointerdown', onOutside, { capture: true });
    return () => {
      document.removeEventListener('pointerdown', onOutside, { capture: true });
    };
  }, [phase]);

  /** Verschiebung bei dieser Fingerposition; über die Breite des Knopfs hinaus federnd. */
  const offsetAt = (drag: Drag, x: number, width: number) => {
    const offset = Math.min(0, x - drag.startX - (drag.wasOpen ? width : 0));
    return offset < -width ? -width + (offset + width) * ELASTIC_SHARE : offset;
  };

  const onPointerDown = (event: PointerEvent) => {
    draggedRef.current = false;
    if (event.pointerType === 'mouse' || !event.isPrimary) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      wasOpen: phase === 'open',
      active: false,
      last: { x: event.clientX, time: event.timeStamp },
      speed: 0,
    };
  };

  const onPointerMove = (event: PointerEvent) => {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    const { clientX: x, clientY: y, timeStamp: time } = event;
    if (!drag.active) {
      const [dx, dy] = [x - drag.startX, y - drag.startY];
      if (Math.hypot(dx, dy) < DECIDE_PX) return;
      // Scrollen, oder nach rechts, wo es nichts zu öffnen gibt.
      if (Math.abs(dx) <= Math.abs(dy) || (dx > 0 && !drag.wasOpen)) {
        dragRef.current = null;
        return;
      }
      drag.active = true;
      // Ab hier folgen, sonst spränge die Zeile um den schon zurückgelegten Weg.
      drag.startX += Math.sign(dx) * DECIDE_PX;
      draggedRef.current = true;
      setPhase('dragging');
    }
    drag.speed = (x - drag.last.x) / Math.max(1, time - drag.last.time);
    drag.last = { x, time };
    const width = buttonRef.current?.offsetWidth ?? 0;
    if (trackRef.current) {
      trackRef.current.style.transform = `translateX(${String(offsetAt(drag, x, width))}px)`;
    }
  };

  const onPointerEnd = (event: PointerEvent) => {
    const drag = dragRef.current;
    if (drag?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.active) return;
    const width = buttonRef.current?.offsetWidth ?? 0;
    const speed = event.timeStamp - drag.last.time > 100 ? 0 : drag.speed;
    const open =
      event.type === 'pointercancel'
        ? drag.wasOpen
        : Math.abs(speed) > FLING_SPEED
          ? speed < 0
          : offsetAt(drag, drag.last.x, width) < -width / 2;
    setPhase(open ? 'open' : 'closing');
    if (open) onOpened?.();
  };

  /** Nach dem Ziehen und bei offener Zeile führt ein Tipp nicht weiter, sondern schließt nur. */
  const onClickCapture = (event: MouseEvent) => {
    if (!draggedRef.current && phase !== 'open') return;
    const onButton = event.target instanceof Node && buttonRef.current?.contains(event.target);
    if (!draggedRef.current && onButton) return;
    event.preventDefault();
    event.stopPropagation();
    if (!draggedRef.current) setPhase('closing');
    draggedRef.current = false;
  };

  return (
    <div ref={rootRef} className={styles['swipe']} data-phase={phase}>
      <div
        ref={trackRef}
        className={styles['track']}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={onClickCapture}
      >
        {children}
        {phase === 'closed' ? null : (
          <button
            ref={buttonRef}
            type="button"
            className={styles['delete']}
            onClick={() => {
              // Ein zweiter Tipp, während die Zeile schon zugeht, löscht nicht noch einmal.
              if (phase !== 'open') return;
              onDelete();
            }}
          >
            <Trash2 size={18} strokeWidth={2} aria-hidden="true" />
            {t('swipe.delete')}
          </button>
        )}
      </div>
    </div>
  );
}
