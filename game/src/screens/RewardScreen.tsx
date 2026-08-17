import clsx from "clsx";
import { motion } from "motion/react";
import { useShallow } from "zustand/react/shallow";
import { proceedAfterReward, useGameStore } from "../game/store";
import { NORMAL_BATTLE_COUNT, specialDieDef } from "../game/data";
import { CharacterCard } from "../components/CharacterCard";
import { GradeBadge } from "../components/GradeBadge";
import { BattleLog } from "../components/BattleLog";
import { Tooltip } from "../components/Tooltip";
import type { PackType } from "../game/types";

const PACK_INFO: Record<PackType, { title: string; desc: string }> = {
  character: { title: "캐릭터 팩", desc: "랜덤 캐릭터를 뽑아 팀에 합류시킨다" },
  dice: { title: "주사위 팩", desc: "특수 주사위를 획득해 기본 주사위 하나와 교체한다" },
  effect: { title: "특수효과 팩", desc: "회복, 부활, 강화 등 즉시 효과 하나를 얻는다" },
};

export function RewardScreen() {
  const {
    playerTeam,
    stageIndex,
    pendingReward,
    pendingSwapTemplate,
    diceLoadout,
    rewardChosen,
    choosePack,
    confirmSwap,
    skipCharacterOffer,
    confirmDiceSlot,
    skipDiceOffer,
  } = useGameStore(
    useShallow((s) => ({
      playerTeam: s.playerTeam,
      stageIndex: s.stageIndex,
      pendingReward: s.pendingReward,
      pendingSwapTemplate: s.pendingSwapTemplate,
      diceLoadout: s.diceLoadout,
      rewardChosen: s.rewardChosen,
      choosePack: s.choosePack,
      confirmSwap: s.confirmSwap,
      skipCharacterOffer: s.skipCharacterOffer,
      confirmDiceSlot: s.confirmDiceSlot,
      skipDiceOffer: s.skipDiceOffer,
    })),
  );

  const nextIsBoss = stageIndex + 1 >= NORMAL_BATTLE_COUNT;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-5 px-4 py-10">
      <h2 className="text-xl font-bold text-(--color-player)">전투 승리</h2>

      <div className="grid grid-cols-5 justify-items-center gap-2">
        {playerTeam.map((c) => (
          <CharacterCard key={c.instanceId} instance={c} side="player" />
        ))}
      </div>

      {pendingReward?.characterTemplate && pendingSwapTemplate ? (
        <div className="w-full rounded-xl border border-(--color-border) bg-(--color-bg-panel) p-4 text-center">
          <p className="mb-1 text-sm text-white/80">
            팀이 가득 찼다. <span className="font-semibold">{pendingSwapTemplate.name}</span>(
            <GradeBadge grade={pendingSwapTemplate.grade} />)(으)로 교체할 캐릭터를 골라라.
          </p>
          <div className="mt-3 grid grid-cols-5 justify-items-center gap-2">
            {playerTeam.map((c) => (
              <CharacterCard
                key={c.instanceId}
                instance={c}
                side="player"
                selectable
                onSelect={() => confirmSwap(c.instanceId)}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={skipCharacterOffer}
            className="mt-3 text-xs text-white/50 underline hover:text-white/80"
          >
            교체하지 않고 넘어가기
          </button>
        </div>
      ) : pendingReward?.dieKind ? (
        <div className="w-full rounded-xl border border-(--color-border) bg-(--color-bg-panel) p-4 text-center">
          <p className="mb-3 text-sm text-white/80">
            <span className="font-semibold text-(--color-grade-legend)">
              {specialDieDef(pendingReward.dieKind).name}
            </span>
            을(를) 획득했다. 교체할 주사위 슬롯을 골라라.
          </p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
            {diceLoadout.map((slotKind, i) => (
              <Tooltip
                key={i}
                label={slotKind ? `${specialDieDef(slotKind).name}: ${specialDieDef(slotKind).desc}` : "일반 주사위 (특수 효과 없음)"}
              >
                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => confirmDiceSlot(i)}
                  className={clsx(
                    "flex w-full flex-col items-center gap-1 rounded-lg border px-1 py-2 text-center transition-colors",
                    slotKind
                      ? "border-(--color-grade-legend)/50 bg-(--color-grade-legend)/10"
                      : "border-(--color-border) bg-(--color-bg-panel-soft) hover:border-white/30",
                  )}
                >
                  <span className="text-[9px] text-white/40">슬롯 {i + 1}</span>
                  <span className="truncate text-[10px] text-white/80">
                    {slotKind ? specialDieDef(slotKind).name : "기본"}
                  </span>
                </motion.button>
              </Tooltip>
            ))}
          </div>
          <button
            type="button"
            onClick={skipDiceOffer}
            className="mt-3 text-xs text-white/50 underline hover:text-white/80"
          >
            교체하지 않고 넘어가기
          </button>
        </div>
      ) : !rewardChosen ? (
        <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
          {(Object.keys(PACK_INFO) as PackType[]).map((type) => (
            <motion.button
              key={type}
              type="button"
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => choosePack(type)}
              className="rounded-xl border border-(--color-border) bg-(--color-bg-panel) p-4 text-left hover:border-(--color-player)/60"
            >
              <div className="mb-1 text-sm font-semibold text-white/90">{PACK_INFO[type].title}</div>
              <div className="text-[11px] text-white/50">{PACK_INFO[type].desc}</div>
            </motion.button>
          ))}
        </div>
      ) : (
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => proceedAfterReward()}
          className={clsx(
            "rounded-lg px-8 py-3 text-sm font-semibold text-black transition-colors",
            nextIsBoss ? "bg-(--color-grade-legend)" : "bg-(--color-player)",
            "hover:brightness-110",
          )}
        >
          {nextIsBoss ? "보스전 시작" : "다음 전투로"}
        </motion.button>
      )}

      <div className="w-full">
        <BattleLog />
      </div>
    </div>
  );
}
