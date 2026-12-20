"use client";

import { CheckIcon } from "./icons";

type Props<T extends string> = {
  label: string;
  options: readonly T[];
  labels: Record<T, string>;
  selected: T[];
  onChange: (next: T[]) => void;
};

/** A row of toggle chips. Nothing selected means "all". Scrolls sideways on phones. */
export function FilterChips<T extends string>({ label, options, labels, selected, onChange }: Props<T>) {
  const set = new Set(selected);
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs font-medium tracking-wide text-stone-500">{label}</legend>
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
        <button
          type="button"
          aria-pressed={selected.length === 0}
          onClick={() => onChange([])}
          className={selected.length === 0 ? "chip-on" : "chip-off"}
        >
          All
        </button>
        {options.map((opt) => {
          const on = set.has(opt);
          return (
            <button
              key={opt}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? selected.filter((s) => s !== opt) : [...selected, opt])}
              className={on ? "chip-on" : "chip-off"}
            >
              {on && <CheckIcon width={14} height={14} strokeWidth={2.4} />}
              {labels[opt]}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
