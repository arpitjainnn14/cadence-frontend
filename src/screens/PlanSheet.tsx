import { PrimaryButton, Sheet } from "../components/Sheet";
import { useUi } from "../ui/UiContext";

export function PlanSheet() {
  const { closeSheet } = useUi();
  return (
    <Sheet title="Plan cash" footer={<PrimaryButton type="button" onClick={closeSheet}>Done</PrimaryButton>}>
      <span />
    </Sheet>
  );
}
