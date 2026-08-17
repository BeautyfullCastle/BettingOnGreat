import { motion } from "motion/react";
import { useShallow } from "zustand/react/shallow";
import { CHARACTER_POOL } from "../game/data";
import { useGameStore } from "../game/store";
import { BattleLog } from "../components/BattleLog";
import { GradeBadge } from "../components/GradeBadge";

export function EndScreen({ won }: { won: boolean }) {
  const { restart, lastMetaGain, meta } = useGameStore(
    useShallow((s) => ({ restart: s.restart, lastMetaGain: s.lastMetaGain, meta: s.meta })),
  );

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col items-center gap-6 px-4 py-16 text-center">
      <h2 className={won ? "text-3xl font-bold text-(--color-player)" : "text-3xl font-bold text-(--color-hp)"}>
        {won ? "런 클리어" : "런 종료"}
      </h2>
      <p className="text-sm text-white/60">
        {won ? "보스를 처치하고 런을 완료했다." : "팀이 전멸했다. 다시 도전해보자."}
      </p>

      {lastMetaGain && (
        <div className="w-full rounded-xl border border-(--color-border) bg-(--color-bg-panel) p-4 text-left">
          <div className="mb-2 text-sm font-semibold text-white/90">
            아웃게임 진행도 · XP +{lastMetaGain.xpGained} (계정 레벨 {meta.level})
          </div>
          {lastMetaGain.events.length === 0 ? (
            <p className="text-xs text-white/50">이번 런으로 레벨업하지는 못했다.</p>
          ) : (
            <ul className="space-y-1">
              {lastMetaGain.events.map((evt, i) => {
                const template = CHARACTER_POOL.find((c) => c.id === evt.templateId)!;
                return (
                  <li key={i} className="flex items-center gap-2 text-xs text-white/80">
                    <GradeBadge grade={template.grade} />
                    <span>{template.name}</span>
                    <span className="text-(--color-grade-legend)">
                      {evt.type === "unlock" ? "신규 해금" : "코스트 -1 (레벨업)"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <div className="w-full">
        <BattleLog />
      </div>

      <motion.button
        type="button"
        whileTap={{ scale: 0.97 }}
        onClick={restart}
        className="rounded-lg bg-(--color-player) px-8 py-3 text-sm font-semibold text-black hover:brightness-110"
      >
        다음 런 시작
      </motion.button>
    </div>
  );
}
