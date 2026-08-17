import type { Grade } from "../game/types";

const GRADE_STYLE: Record<Grade, string> = {
  일반: "bg-(--color-grade-normal)/15 text-(--color-grade-normal) border-(--color-grade-normal)/40",
  희귀: "bg-(--color-grade-rare)/15 text-(--color-grade-rare) border-(--color-grade-rare)/40",
  영웅: "bg-(--color-grade-epic)/15 text-(--color-grade-epic) border-(--color-grade-epic)/40",
  전설: "bg-(--color-grade-legend)/15 text-(--color-grade-legend) border-(--color-grade-legend)/40",
};

export function GradeBadge({ grade }: { grade: Grade }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none ${GRADE_STYLE[grade]}`}
    >
      {grade}
    </span>
  );
}
