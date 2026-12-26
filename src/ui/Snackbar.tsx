import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Check } from './icons';

type Note = { id: number; text: string };
let notes: readonly Note[] = [],
  made = 0;
const watchers = new Set<() => void>(),
  change = (next: readonly Note[]) => {
    notes = next;
    for (const watcher of watchers) watcher();
  },
  watch = (watcher: () => void) => {
    watchers.add(watcher);
    return () => void watchers.delete(watcher);
  };
/** Says that something the reader just did worked. Failures stay next to what failed, where they can be put right. */
export function showSnackbar(text: string) {
  // Moving a slider saves again and again; saying it once is enough.
  if (notes.at(-1)?.text !== text) change([...notes, { id: ++made, text }]);
}
/** One at a time, four seconds each, above whatever is open. Holding it keeps it. */
export function Snackbar() {
  const note = useSyncExternalStore(
      watch,
      () => notes[0],
      () => undefined,
    ),
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!note) return;
    ref.current?.showPopover?.();
    let timer: ReturnType<typeof setTimeout>;
    const box = ref.current,
      leave = () => {
        clearTimeout(timer);
        timer = setTimeout(() => change(notes.slice(1)), 4000);
      },
      stay = () => clearTimeout(timer);
    leave();
    box?.addEventListener('pointerenter', stay);
    box?.addEventListener('pointerleave', leave);
    return () => {
      clearTimeout(timer);
      box?.removeEventListener('pointerenter', stay);
      box?.removeEventListener('pointerleave', leave);
    };
  }, [note]);
  return (
    <div role="status">
      {note && (
        <div key={note.id} ref={ref} className="ui-snackbar" popover="manual">
          <Check size={18} aria-hidden="true" />
          {note.text}
        </div>
      )}
    </div>
  );
}
