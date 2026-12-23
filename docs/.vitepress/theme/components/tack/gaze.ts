// One pointer tracker and one visibility observer for every Tack on the page. A single
// `pointermove` listener on window stores the position; one requestAnimationFrame then lets each
// instance read its box first and write its transforms after, so a frame lays out at most once.
// Nothing here touches window or document until the first instance subscribes in onMounted.

export interface PointerState {
  x: number;
  y: number;
  active: boolean;
}

export interface GazeListener {
  measure: () => void;
  update: (pointer: Readonly<PointerState>) => void;
}

const listeners = new Set<GazeListener>();
const pointer: PointerState = { x: 0, y: 0, active: false };
let frame = 0;

function flush(): void {
  frame = 0;
  for (const listener of listeners) {
    listener.measure();
  }
  for (const listener of listeners) {
    listener.update(pointer);
  }
}

function schedule(): void {
  if (frame === 0) {
    frame = requestAnimationFrame(flush);
  }
}

function onMove(event: PointerEvent): void {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  pointer.active = true;
  schedule();
}

// The pointer left the window: the eyes go back to the work in front of them.
function onOut(event: PointerEvent): void {
  if (event.relatedTarget === null && event.pointerType === 'mouse') {
    pointer.active = false;
    schedule();
  }
}

// Content moves under a still pointer when the page scrolls.
function onScroll(): void {
  if (pointer.active) {
    schedule();
  }
}

const passive = { passive: true } as const;

function attach(): void {
  window.addEventListener('pointermove', onMove, passive);
  // On touch screens there is no hover: the eyes look at the last tap.
  window.addEventListener('pointerdown', onMove, passive);
  window.addEventListener('pointerout', onOut, passive);
  window.addEventListener('scroll', onScroll, passive);
}

function detach(): void {
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerdown', onMove);
  window.removeEventListener('pointerout', onOut);
  window.removeEventListener('scroll', onScroll);
  if (frame !== 0) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

export function watchPointer(listener: GazeListener): () => void {
  if (listeners.size === 0) {
    attach();
  }
  listeners.add(listener);
  if (pointer.active) {
    schedule();
  }
  return (): void => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      detach();
    }
  };
}

type VisibleCallback = (visible: boolean) => void;

const watched = new Map<Element, VisibleCallback>();
let observer: IntersectionObserver | undefined;

function onIntersect(entries: readonly IntersectionObserverEntry[]): void {
  for (const entry of entries) {
    watched.get(entry.target)?.(entry.isIntersecting);
  }
}

// Calls back when the element enters or leaves the viewport, through one shared observer.
export function watchVisible(element: Element, callback: VisibleCallback): () => void {
  observer ??= new IntersectionObserver(onIntersect, { rootMargin: '64px' });
  watched.set(element, callback);
  observer.observe(element);
  return (): void => {
    watched.delete(element);
    observer?.unobserve(element);
    if (watched.size === 0) {
      observer?.disconnect();
      observer = undefined;
    }
  };
}
