import { useState } from "react";
import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { useShallow } from "zustand/react/shallow";
import { useGameStore } from "../game/store";
import { canAssignGroup, groupUnassignedDice } from "../game/engine";
import { CharacterCard } from "../components/CharacterCard";
import { DiceTray } from "../components/DiceTray";
import { RollingDice } from "../components/RollingDice";
import { BattleLog } from "../components/BattleLog";
import type { DiceFace } from "../game/types";
import { NORMAL_BATTLE_COUNT } from "../game/data";

export function BattleScreen() {
  const {
    playerTeam,
    enemyTeam,
    playerDice,
    assignedThisTurn,
    battleStep,
    turnCount,
    priority,
    stageIndex,
    isResolving,
    assignGroup,
    confirmTurn,
  } = useGameStore(
    useShallow((s) => ({
      playerTeam: s.playerTeam,
      enemyTeam: s.enemyTeam,
      playerDice: s.playerDice,
      assignedThisTurn: s.assignedThisTurn,
      battleStep: s.battleStep,
      turnCount: s.turnCount,
      priority: s.priority,
      stageIndex: s.stageIndex,
      isResolving: s.isResolving,
      assignGroup: s.assignGroup,
      confirmTurn: s.confirmTurn,
    })),
  );

  const [selectedFace, setSelectedFace] = useState<DiceFace | null>(null);

  const assignedSet = new Set(assignedThisTurn);
  const groups = groupUnassignedDice(playerDice);
  const selectedGroup = groups.find((g) => g.face === selectedFace) ?? null;
  const isBoss = stageIndex >= NORMAL_BATTLE_COUNT;

  function handleSelectTarget(characterId: string) {
    if (!selectedGroup) return;
    assignGroup(selectedGroup.face, characterId);
    setSelectedFace(null);
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-3 py-6">
      <div className="flex items-center justify-between text-xs text-white/60">
        <span>{isBoss ? "보스전" : `전투 ${stageIndex + 1} / ${NORMAL_BATTLE_COUNT}`}</span>
        <span>
          {turnCount}턴 ·{" "}
          <span className={priority === "player" ? "text-(--color-player)" : "text-(--color-enemy)"}>
            {priority === "player" ? "내 선공" : "상대 선공"}
          </span>
        </span>
      </div>

      <div className="rounded-xl border border-(--color-border) bg-black/10 p-3">
        <div className="mb-2 text-[10px] uppercase tracking-wide text-(--color-enemy)/80">상대</div>
        <div className="grid grid-cols-5 justify-items-center gap-2">
          <AnimatePresence mode="popLayout">
            {enemyTeam.map((c) => (
              <CharacterCard key={c.instanceId} instance={c} side="enemy" />
            ))}
          </AnimatePresence>
        </div>
      </div>

      <div className="rounded-xl border border-(--color-border) bg-black/10 p-3">
        <div className="mb-2 text-[10px] uppercase tracking-wide text-(--color-player)/80">내 팀</div>
        <div className="grid grid-cols-5 justify-items-center gap-2">
          <AnimatePresence mode="popLayout">
            {playerTeam.map((c) => {
              const selectable =
                battleStep === "assigning" &&
                Boolean(selectedGroup) &&
                canAssignGroup(c, selectedGroup!, assignedSet);
              return (
                <CharacterCard
                  key={c.instanceId}
                  instance={c}
                  side="player"
                  selectable={selectable}
                  onSelect={() => handleSelectTarget(c.instanceId)}
                />
              );
            })}
          </AnimatePresence>
        </div>
      </div>

      <div className="rounded-xl border border-(--color-border) bg-(--color-bg-panel) p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs text-white/60">
            {battleStep === "assigning"
              ? "주사위 그룹을 고른 뒤 배분할 캐릭터를 선택하라"
              : battleStep === "resolving"
                ? "전투 진행 중..."
                : "주사위를 굴리는 중..."}
          </span>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={battleStep !== "assigning" || isResolving}
            onClick={() => confirmTurn()}
            className={clsx(
              "rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors",
              battleStep === "assigning" && !isResolving
                ? "bg-(--color-player) text-black hover:brightness-110"
                : "cursor-not-allowed bg-white/10 text-white/40",
            )}
          >
            턴 진행
          </motion.button>
        </div>
        {battleStep === "rolling" ? (
          <RollingDice dice={playerDice} />
        ) : (
          <DiceTray
            dice={playerDice}
            selectedFace={selectedFace}
            onSelectFace={setSelectedFace}
            disabled={battleStep !== "assigning"}
          />
        )}
      </div>

      <details className="rounded-xl border border-(--color-border) bg-(--color-bg-panel) p-3 text-left">
        <summary className="cursor-pointer text-xs text-white/60">전투 로그</summary>
        <div className="mt-2">
          <BattleLog />
        </div>
      </details>
    </div>
  );
}
