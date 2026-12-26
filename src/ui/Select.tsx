import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Check, ChevronDown } from './icons';

export type SelectOption = {
  value: string;
  label: string;
  /** Said on the right, such as a price or why it cannot be picked. */
  note?: string;
  /** Shown before the label, in the list and once picked. */
  icon?: ReactNode;
  disabled?: boolean;
};
/**
 * The one way to pick from a list. A field with its label by default; `chip` is the small round one, with the label read out only.
 * `placeholder` stands in while nothing, or the option with an empty value, is picked.
 */
export function Select({
  label,
  options,
  value,
  onChange,
  placeholder,
  disabled = false,
  chip = false,
  icon,
}: {
  label: string;
  options: readonly SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  chip?: boolean;
  icon?: ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const shown = open && !disabled && options.length > 0;
  const chosen = options.findIndex((option) => option.value === value);
  const current = value === '' && placeholder ? undefined : options[chosen];

  useLayoutEffect(() => {
    if (!shown) return;
    const box = list.current!;
    // In the top layer nothing cuts it off, neither a dialog nor a panel that scrolls.
    box.showPopover?.();
    const place = () => {
      const at = button.current!.getBoundingClientRect(),
        width = document.documentElement.clientWidth,
        below = window.innerHeight - at.bottom - 18,
        above = at.top - 18;
      box.style.minWidth = `${Math.min(at.width, width - 24)}px`;
      box.style.maxHeight = '';
      const up = below < Math.min(box.offsetHeight, 240) && above > below;
      box.style.maxHeight = `${Math.min(360, up ? above : below)}px`;
      box.style.left = `${Math.max(12, Math.min(at.left, width - box.offsetWidth - 12))}px`;
      box.style.top = `${up ? at.top - box.offsetHeight - 6 : at.bottom + 6}px`;
    };
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!box.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    const follow = (event: Event) => {
      if (event.target !== box) place();
    };
    place();
    window.addEventListener('scroll', follow, true);
    window.addEventListener('resize', place);
    document.addEventListener('pointerdown', outside, true);
    return () => {
      window.removeEventListener('scroll', follow, true);
      window.removeEventListener('resize', place);
      document.removeEventListener('pointerdown', outside, true);
    };
  }, [shown]);
  useEffect(() => {
    if (shown) list.current?.children[active]?.scrollIntoView?.({ block: 'nearest' });
  }, [shown, active]);

  /** The nearest option that can be picked, looking from `from` in steps of `step`. */
  const seek = (from: number, step: 1 | -1) => {
    for (let index = from; index >= 0 && index < options.length; index += step)
      if (!options[index].disabled) return index;
    return -1;
  };
  function show() {
    // Safari does not focus a pressed button, and the keys and closing on leaving both need it.
    button.current?.focus();
    setActive(chosen >= 0 ? chosen : seek(0, 1));
    setOpen(true);
  }
  function pick(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    setOpen(false);
    if (option.value !== value) onChange(option.value);
  }
  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
    const { key } = event;
    if (key === 'Tab') return setOpen(false);
    if (key === 'Escape') {
      if (!shown) return;
      // Closes the list only, not the dialog or panel it is in.
      event.stopPropagation();
      event.preventDefault();
      return setOpen(false);
    }
    const press = key === 'Enter' || key === ' ',
      move = {
        ArrowDown: () => seek(active + 1, 1),
        ArrowUp: () => seek(active - 1, -1),
        Home: () => seek(0, 1),
        End: () => seek(options.length - 1, -1),
      }[key];
    if (!press && !move && key.length !== 1) return;
    event.preventDefault();
    if (press) return shown ? pick(active) : show();
    if (move) {
      if (!shown) return show();
      const next = move();
      if (next >= 0) setActive(next);
      return;
    }
    const now = Date.now(),
      text = (now - typed.current.at < 700 ? typed.current.text : '') + key.toLowerCase();
    typed.current = { text, at: now };
    const found = options.findIndex(
      (option) => !option.disabled && option.label.toLowerCase().startsWith(text),
    );
    if (found < 0) return;
    if (!shown) show();
    setActive(found);
  }

  const picker = (
    <>
      <button
        ref={button}
        id={id}
        type="button"
        role="combobox"
        className={`ui-select${chip ? ' ui-select--chip' : ''}${current ? '' : ' is-empty'}`}
        aria-label={chip ? label : undefined}
        aria-labelledby={chip ? undefined : `${id}-label`}
        aria-haspopup="listbox"
        aria-expanded={shown}
        aria-controls={`${id}-list`}
        aria-activedescendant={shown && active >= 0 ? `${id}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (shown ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        // Firefox presses a button when the space bar comes up, even if going down was handled.
        onKeyUp={(event) => event.key === ' ' && event.preventDefault()}
        onBlur={() => setOpen(false)}
      >
        {current?.icon ?? icon}
        <span className="ui-select-value">{current?.label ?? placeholder}</span>
        {current?.note && <small>{current.note}</small>}
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {shown && (
        <div
          ref={list}
          id={`${id}-list`}
          className="ui-select-list"
          role="listbox"
          aria-label={label}
          popover="manual"
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((option, index) => (
            <div
              key={option.value}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === chosen}
              aria-disabled={option.disabled || undefined}
              data-active={index === active || undefined}
              onMouseMove={() => !option.disabled && setActive(index)}
              onClick={() => pick(index)}
            >
              {option.icon}
              <span>{option.label}</span>
              {option.note && <small>{option.note}</small>}
              <Check size={16} aria-hidden="true" />
            </div>
          ))}
        </div>
      )}
    </>
  );
  return chip ? (
    picker
  ) : (
    <div className="ui-field">
      <label id={`${id}-label`} htmlFor={id}>
        {label}
      </label>
      {picker}
    </div>
  );
}
