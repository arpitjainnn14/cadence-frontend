// The fun part of Add → UPI app: a grid of brand tiles. Tap one to pick it
// (it pops), or type a name for any app that isn't listed.
import { MerchantLogo } from "../components/MerchantLogo";
import { FieldLabel } from "../components/Sheet";
import { pastelOf } from "../lib/cardStyle";
import { upiLogoUrl, type UpiApp } from "../lib/upiApps";

interface Props {
  apps: (UpiApp & { added: boolean })[];
  selected: string | null;
  custom: string;
  onSelect: (name: string) => void;
  onCustom: (name: string) => void;
}

export function UpiPicker({ apps, selected, custom, onSelect, onCustom }: Props) {
  return (
    <>
      <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="UPI app">
        {apps.map((a, i) => {
          const on = selected === a.name;
          const pastel = pastelOf(a.color);
          return (
            <button
              key={a.name}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={a.added ? `${a.name}, already added` : a.name}
              disabled={a.added}
              onClick={() => onSelect(a.name)}
              className="relative flex flex-col items-center gap-1.5 rounded-[18px] border-none px-1.5 pt-3 pb-2.5 transition-transform duration-200 ease-[cubic-bezier(.3,1.5,.5,1)] active:scale-90 active:-rotate-3 disabled:opacity-55"
              style={{
                background: pastel.bg,
                color: pastel.ink,
                transform: on ? `scale(1.06) rotate(${i % 2 ? 2 : -2}deg)` : undefined,
                boxShadow: on ? `0 0 0 2px var(--color-s1), 0 0 0 4px ${a.color}, 0 10px 18px -10px ${a.color}` : "inset 0 0 0 1px rgba(0,0,0,0.05)",
              }}
            >
              <MerchantLogo name={a.name} logoUrl={upiLogoUrl(a)} size={40} radius={13} />
              <span className="text-[13px] leading-tight font-semibold">{a.name}</span>
              <span className="text-[10.5px] leading-tight opacity-75">{a.added ? "added" : a.tagline}</span>
              {(a.added || on) && (
                <span
                  aria-hidden
                  className="absolute top-1.5 right-1.5 grid h-[18px] w-[18px] place-items-center rounded-full text-[11px] font-bold"
                  style={{ background: a.color, color: a.ink }}
                >
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>
      <label className="flex flex-col gap-2">
        <FieldLabel>Something else? Type its name</FieldLabel>
        <input value={custom} onChange={(e) => onCustom(e.target.value)} placeholder="e.g. Mobikwik" maxLength={60} className="field" />
      </label>
    </>
  );
}
