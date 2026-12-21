// An on/off switch with a 44px-tall tap area. Use inside a labelled row.
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className="relative grid h-11 w-[60px] flex-none place-items-center border-none bg-transparent p-0"
    >
      <span className={`block h-[30px] w-[50px] rounded-full transition-colors duration-200 ${on ? "bg-good" : "bg-s3"}`} />
      <span
        className="absolute top-1/2 left-[7px] h-[26px] w-[26px] -translate-y-1/2 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.35)] transition-transform duration-200"
        style={{ transform: `translate(${on ? 20 : 0}px, -50%)` }}
      />
    </button>
  );
}
