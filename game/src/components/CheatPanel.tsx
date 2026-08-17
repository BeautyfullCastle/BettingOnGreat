import { useState } from "react";
import clsx from "clsx";
import { useShallow } from "zustand/react/shallow";
import { NORMAL_BATTLE_COUNT } from "../game/data";
import { useGameStore } from "../game/store";

export function CheatPanel() {
  const [open, setOpen] = useState(false);
  const [stageInput, setStageInput] = useState("1");

  const {
    phase,
    stageIndex,
    meta,
    fastForward,
    setFastForward,
    cheatSetStage,
    cheatWinBattle,
    cheatLoseBattle,
    cheatHealTeam,
    cheatGrantXp,
    cheatUnlockAll,
    cheatResetMeta,
  } = useGameStore(
    useShallow((s) => ({
      phase: s.phase,
      stageIndex: s.stageIndex,
      meta: s.meta,
      fastForward: s.fastForward,
      setFastForward: s.setFastForward,
      cheatSetStage: s.cheatSetStage,
      cheatWinBattle: s.cheatWinBattle,
      cheatLoseBattle: s.cheatLoseBattle,
      cheatHealTeam: s.cheatHealTeam,
      cheatGrantXp: s.cheatGrantXp,
      cheatUnlockAll: s.cheatUnlockAll,
      cheatResetMeta: s.cheatResetMeta,
    })),
  );

  const inBattle = phase === "battle";

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-3 right-3 z-40 rounded-full border border-(--color-border) bg-(--color-bg-panel) px-3 py-1.5 text-[11px] text-white/60 shadow-lg hover:border-white/30 hover:text-white/90"
      >
        치트
      </button>
    );
  }

  return (
    <>
      {/* 치트 패널이 열려있는 동안은 뒤 화면 클릭을 의도적으로 막는다. 예전엔 배경 없이
          패널만 떠 있어서, 화면 크기에 따라 "턴 진행" 같은 버튼이 패널 밑에 깔려
          클릭이 씹히는 문제가 있었음. */}
      <div className="fixed inset-0 z-30 bg-black/40" onClick={() => setOpen(false)} />
      <div className="fixed bottom-3 right-3 z-40 max-h-[80vh] w-64 overflow-y-auto rounded-xl border border-(--color-border) bg-(--color-bg-panel) p-3 text-left shadow-2xl">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-white/80">밸런싱 치트</span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-[11px] text-white/40 hover:text-white/80"
          >
            닫기
          </button>
        </div>

        <div className="mb-2 text-[10px] text-white/50">
          phase: {phase} · stage {stageIndex + 1}/{NORMAL_BATTLE_COUNT + 1} · 계정 Lv.{meta.level}
        </div>

        <div className="mb-2 border-t border-(--color-border) pt-2">
          <div className="mb-1 text-[10px] uppercase tracking-wide text-white/40">전투</div>
          <div className="flex flex-wrap gap-1">
            <CheatButton disabled={!inBattle} onClick={cheatWinBattle}>
              즉시 승리
            </CheatButton>
            <CheatButton disabled={!inBattle} onClick={cheatLoseBattle}>
              즉시 패배
            </CheatButton>
            <CheatButton disabled={!inBattle} onClick={cheatHealTeam}>
              팀 회복
            </CheatButton>
          </div>
          <div className="mt-1 flex items-center gap-1">
            <input
              type="number"
              min={1}
              max={NORMAL_BATTLE_COUNT + 1}
              value={stageInput}
              onChange={(e) => setStageInput(e.target.value)}
              className="w-14 rounded border border-(--color-border) bg-black/30 px-1 py-0.5 text-[11px] text-white/80"
            />
            <CheatButton disabled={!inBattle} onClick={() => cheatSetStage(Number(stageInput) - 1)}>
              스테이지 이동
            </CheatButton>
            <CheatButton disabled={!inBattle} onClick={() => cheatSetStage(NORMAL_BATTLE_COUNT)}>
              보스전으로
            </CheatButton>
          </div>
        </div>

        <div className="mb-2 border-t border-(--color-border) pt-2">
          <div className="mb-1 text-[10px] uppercase tracking-wide text-white/40">연출</div>
          <label className="flex items-center gap-1.5 text-[11px] text-white/70">
            <input
              type="checkbox"
              checked={fastForward}
              onChange={(e) => setFastForward(e.target.checked)}
            />
            애니메이션 스킵
          </label>
        </div>

        <div className="border-t border-(--color-border) pt-2">
          <div className="mb-1 text-[10px] uppercase tracking-wide text-white/40">계정</div>
          <div className="flex flex-wrap gap-1">
            <CheatButton onClick={() => cheatGrantXp(50)}>XP +50</CheatButton>
            <CheatButton onClick={() => cheatGrantXp(500)}>XP +500</CheatButton>
            <CheatButton onClick={cheatUnlockAll}>전체 언락</CheatButton>
            <CheatButton onClick={cheatResetMeta}>진행도 초기화</CheatButton>
          </div>
        </div>
      </div>
    </>
  );
}

function CheatButton({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        "rounded border px-2 py-1 text-[10px] transition-colors",
        disabled
          ? "cursor-not-allowed border-(--color-border) text-white/30"
          : "border-(--color-border) text-white/80 hover:border-(--color-player) hover:text-(--color-player)",
      )}
    >
      {children}
    </button>
  );
}
