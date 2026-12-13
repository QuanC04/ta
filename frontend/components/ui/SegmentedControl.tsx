import { cx } from "@/lib/cx";

interface SegmentedControlProps<T extends string> {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  label: string;
}

/** Pill tabs: the chosen one is raised out of a sunken track. */
export function SegmentedControl<T extends string>({ value, options, onChange, label }: SegmentedControlProps<T>) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-full bg-sunken p-1 shadow-well">
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cx(
            "rounded-full px-3.5 py-1 text-sm font-semibold",
            value === option ? "bg-surface text-ink shadow-soft" : "text-ink-muted hover:text-ink",
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
