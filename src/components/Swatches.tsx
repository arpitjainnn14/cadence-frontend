import { CARD_COLORS, pastelOf } from "../lib/cardStyle";

/** Colour swatches: the pastel a card gets from each colour, edged in its wordmark colour. */
export function Swatches({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (c: string) => void;
}) {
  return (
    <div className="flex gap-2.5" role="radiogroup" aria-label="Colour">
      {CARD_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          onClick={() => onChange(c)}
          className="relative h-[34px] w-[34px] rounded-[17px] border-none transition-shadow duration-200 before:absolute before:-inset-1.5 before:content-['']"
          style={{
            background: pastelOf(c).bg,
            boxShadow:
              value === c
                ? `inset 0 0 0 2px ${pastelOf(c).ink}, 0 0 0 2px var(--color-s1), 0 0 0 4px var(--color-fg)`
                : `inset 0 0 0 2px ${pastelOf(c).ink}`,
          }}
        />
      ))}
    </div>
  );
}
