import clsx from "clsx";
import { motion } from "motion/react";
import { groupUnassignedDice } from "../game/engine";
import type { DiceFace, Die } from "../game/types";
import { DicePips } from "./DicePips";
import { Tooltip } from "./Tooltip";
import { specialDieDef } from "../game/data";

function groupHelp(face: DiceFace, count: number): string {
  return (
    `이 그룹을 받은 캐릭터는 공격 횟수 +${count}회, 이번 턴 공격력 +${face}를 얻습니다. ` +
    "그룹은 쪼갤 수 없고 한 캐릭터는 한 턴에 그룹 하나만 받을 수 있습니다. " +
    "공격 횟수는 최대 6까지만 반영되지만, 눈금 보너스와 특수 주사위 효과는 상한과 무관하게 적용됩니다."
  );
}

interface Props {
  dice: Die[];
  selectedFace: DiceFace | null;
  onSelectFace: (face: DiceFace | null) => void;
  disabled?: boolean;
}

export function DiceTray({ dice, selectedFace, onSelectFace, disabled }: Props) {
  const groups = groupUnassignedDice(dice);
  const unassignedCount = dice.filter((d) => !d.assignedTo).length;

  return (
    <div className="flex flex-wrap items-end gap-3">
      {groups.map((group, groupIndex) => {
        const special = group.dice.find((d) => d.special)?.special;
        const isSelected = selectedFace === group.face;
        const baseHelp = groupHelp(group.face, group.dice.length);
        const tooltipLabel = special
          ? `${baseHelp} / ${specialDieDef(special).name}: ${specialDieDef(special).desc}`
          : baseHelp;
        return (
          <Tooltip key={group.face} label={tooltipLabel}>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              disabled={disabled}
              onClick={() => onSelectFace(isSelected ? null : group.face)}
              className={clsx(
                "flex flex-col items-center gap-1 rounded-lg border px-2 py-2 transition-colors",
                isSelected
                  ? "border-(--color-grade-legend) bg-(--color-grade-legend)/10"
                  : "border-(--color-border) bg-(--color-bg-panel-soft) hover:border-white/30",
                disabled && "cursor-not-allowed opacity-50",
              )}
            >
              <div className="flex -space-x-3">
                {group.dice.map((d, i) => (
                  <motion.div
                    key={d.id}
                    layout
                    layoutId={d.id}
                    style={{ zIndex: i }}
                    transition={{ delay: groupIndex * 0.12, type: "spring", stiffness: 150, damping: 20 }}
                  >
                    <DicePips face={d.face} tone={special ? "special" : "default"} />
                  </motion.div>
                ))}
              </div>
              <span className="text-[10px] text-white/60">
                {group.dice.length}회 · 힘 +{group.face}
                {special && ` (${specialDieDef(special).name})`}
              </span>
            </motion.button>
          </Tooltip>
        );
      })}
      {unassignedCount === 0 && (
        <span className="pb-2 text-xs text-white/40">모든 주사위를 배분했다</span>
      )}
    </div>
  );
}
