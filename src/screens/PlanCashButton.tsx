import { useUi } from "../ui/UiContext";

/** "Plan cash" next to the Cards | Pots switch: opens the cash plan sheet. */
export function PlanCashButton() {
  const { openPlan } = useUi();
  return (
    <button
      type="button"
      onClick={openPlan}
      className="h-[52px] flex-none rounded-xl border-none bg-inv px-4 text-[13.5px] font-semibold whitespace-nowrap text-invfg transition-transform duration-150 active:scale-[0.97]"
    >
      Plan cash
    </button>
  );
}
