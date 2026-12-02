"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { moveApplicant } from "./actions";
import { stageLabelKey } from "@/lib/stages";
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
  const tStages = useTranslations("stages");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>();
  const [value, setValue] = useState(currentStageId);
  // The current stage can change after a move, when the server hands
  // back fresh values: follow it instead of keeping the first one.
  const [prevStageId, setPrevStageId] = useState(currentStageId);
  if (currentStageId !== prevStageId) {
    setPrevStageId(currentStageId);
    setValue(currentStageId);
  }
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
        {stages.map((stage) => {
          const key = stageLabelKey(stage.name);
          return (
            <option key={stage.id} value={stage.id}>
              {key ? tStages(key) : stage.name}
            </option>
          );
        })}
      </Select>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {t(`errors.${error}`)}
        </p>
      )}
    </div>
  );
}
