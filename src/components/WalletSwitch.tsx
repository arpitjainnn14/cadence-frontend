// Cards | Pots switch under the Wallet title (the "Plan cash" button joins it with the plan sheet).
import { useNavigate } from "react-router";
import { Segmented } from "./Segmented";

export type WalletView = "cards" | "pots";

export function WalletSwitch({ active, extra }: { active: WalletView; extra?: React.ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-2">
      <Segmented<WalletView>
        height={36}
        className="min-w-0 flex-1 sm:max-w-[240px]"
        value={active}
        onChange={(v) => navigate(v === "cards" ? "/cards" : "/pots", { replace: true })}
        options={[
          { value: "cards", label: "Cards" },
          { value: "pots", label: "Pots" },
        ]}
      />
      {extra}
    </div>
  );
}
