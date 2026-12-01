"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { moveApplicant } from "./actions";
import Select from "@/components/Select";

export default function StageMoveSelect({
  applicantId,
  stages,
  currentStageId,
}: {
  applicantId: string;
  stages: { id: string; name: string }[];
  currentStageId: string;
}) {
  const t = useTranslations("recruitment");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>();
  const [value, setValue] = useState(currentStageId);
  return (
    <div className="flex flex-col gap-1">
      <Select
        id={`stage-${applicantId}`}
        name="stageId"
        value={value}
        disabled={pending}
        aria-label={t("moveToStage")}
        onChange={(event) => {
          const next = event.target.value;
          setValue(next);
          startTransition(async () => {
            const result = await moveApplicant(applicantId, next);
            if (!result.ok) {
              setError(result.error);
              setValue(currentStageId);
            }
          });
        }}
      >
        {stages.map((stage) => (
          <option key={stage.id} value={stage.id}>
            {stage.name}
          </option>
        ))}
      </Select>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {t(`errors.${error}`)}
        </p>
      )}
    </div>
  );
}
