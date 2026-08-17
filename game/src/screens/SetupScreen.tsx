import { useState } from "react";
import clsx from "clsx";
import { motion } from "motion/react";
import { useShallow } from "zustand/react/shallow";
import { CHARACTER_POOL, STARTING_COST_BUDGET, STARTING_TEAM_SIZE } from "../game/data";
import { effectiveCost, isUnlocked, XP_PER_LEVEL } from "../game/meta";
import { useGameStore } from "../game/store";
import { GradeBadge } from "../components/GradeBadge";
import { Tooltip } from "../components/Tooltip";

export function SetupScreen() {
  const { startRun, meta } = useGameStore(
    useShallow((s) => ({ startRun: s.startRun, meta: s.meta })),
  );
  const [selected, setSelected] = useState<string[]>([]);

  const costOf = (id: string) => effectiveCost(CHARACTER_POOL.find((c) => c.id === id)!, meta);
  const totalCost = selected.reduce((sum, id) => sum + costOf(id), 0);
  const canStart = selected.length === STARTING_TEAM_SIZE && totalCost <= STARTING_COST_BUDGET;
  const xpIntoLevel = meta.xp % XP_PER_LEVEL;

  function toggle(id: string) {
    const template = CHARACTER_POOL.find((c) => c.id === id)!;
    if (!isUnlocked(template, meta)) return;
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= STARTING_TEAM_SIZE) return prev;
      if (totalCost + costOf(id) > STARTING_COST_BUDGET) return prev;
      return [...prev, id];
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6 px-4 py-10">
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight text-white">Betting On Great</h1>
        <p className="mt-1 text-sm text-white/50">주사위 분배 오토배틀러 프로토타입</p>
      </div>

      <div className="w-full rounded-xl border border-(--color-border) bg-(--color-bg-panel) p-3">
        <div className="mb-1 flex items-center justify-between text-xs text-white/60">
          <span>계정 레벨 {meta.level}</span>
          <span>
            {xpIntoLevel} / {XP_PER_LEVEL} XP
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full bg-(--color-grade-legend)"
            style={{ width: `${(xpIntoLevel / XP_PER_LEVEL) * 100}%` }}
          />
        </div>
      </div>

      <div className="w-full rounded-xl border border-(--color-border) bg-(--color-bg-panel) p-4">
        <div className="mb-3 flex items-center justify-between text-sm">
          <span className="text-white/70">
            스타팅 캐릭터 {selected.length}/{STARTING_TEAM_SIZE}
          </span>
          <span
            className={clsx(
              "font-medium",
              totalCost > STARTING_COST_BUDGET ? "text-(--color-hp)" : "text-white/70",
            )}
          >
            코스트 {totalCost} / {STARTING_COST_BUDGET}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CHARACTER_POOL.map((template) => {
            const unlocked = isUnlocked(template, meta);
            const level = meta.characterLevels[template.id] ?? 0;
            const cost = effectiveCost(template, meta);
            const isSelected = selected.includes(template.id);
            const wouldExceed =
              unlocked &&
              !isSelected &&
              (selected.length >= STARTING_TEAM_SIZE || totalCost + cost > STARTING_COST_BUDGET);
            return (
              <motion.button
                key={template.id}
                type="button"
                whileTap={unlocked ? { scale: 0.96 } : undefined}
                onClick={() => toggle(template.id)}
                disabled={!unlocked || wouldExceed}
                className={clsx(
                  "rounded-lg border p-2 text-left transition-colors",
                  !unlocked && "cursor-not-allowed border-(--color-border) bg-black/20 opacity-50",
                  unlocked &&
                    (isSelected
                      ? "border-(--color-player) bg-(--color-player)/10"
                      : "border-(--color-border) bg-(--color-bg-panel-soft)"),
                  unlocked && wouldExceed && "cursor-not-allowed opacity-40",
                  unlocked && !wouldExceed && !isSelected && "hover:border-white/30",
                )}
              >
                {!unlocked ? (
                  <div className="flex h-full min-h-16 flex-col items-center justify-center gap-1 text-center">
                    <span className="text-[9px] text-white/40">잠김</span>
                    <span className="text-[10px] text-white/60">{template.name}</span>
                  </div>
                ) : (
                  <>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-semibold text-white/90">{template.name}</span>
                      <GradeBadge grade={template.grade} />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-white/60">
                      <span>
                        코스트 {cost}
                        {level > 0 && <span className="text-(--color-grade-legend)"> (Lv.{level})</span>}
                      </span>
                      <span>
                        HP {template.maxHp} / ATK {template.atk}
                      </span>
                    </div>
                    {template.abilityId !== "none" && (
                      <Tooltip label={template.abilityDesc} className="mt-1 w-full">
                        <div className="truncate text-[9px] text-(--color-grade-rare) underline decoration-dotted">
                          {template.abilityName}
                        </div>
                      </Tooltip>
                    )}
                  </>
                )}
              </motion.button>
            );
          })}
        </div>
      </div>

      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        disabled={!canStart}
        onClick={() => startRun(selected)}
        className={clsx(
          "rounded-lg px-8 py-3 text-sm font-semibold transition-colors",
          canStart
            ? "bg-(--color-player) text-black hover:brightness-110"
            : "cursor-not-allowed bg-white/10 text-white/40",
        )}
      >
        런 시작
      </motion.button>
    </div>
  );
}
