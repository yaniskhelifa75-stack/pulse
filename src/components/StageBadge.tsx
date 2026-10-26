// The deal-stage badge on transfer stories ("HERE WE GO" in gold, "Agreement", "Off"...). See src/lib/stages.ts.

import { STAGE_LABEL } from "@/lib/stages";
import type { TransferStage } from "@/lib/types";

export function StageBadge({ stage, className = "" }: { stage: TransferStage; className?: string }) {
  return (
    <span className={`stage ${className}`} data-stage={stage}>
      {stage === "official" ? <span aria-hidden>✓</span> : null}
      {STAGE_LABEL[stage]}
    </span>
  );
}
