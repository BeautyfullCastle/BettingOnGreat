import { useEffect, useRef } from "react";
import clsx from "clsx";
import { useGameStore } from "../game/store";
import type { LogEntry } from "../game/types";

const KIND_STYLE: Record<LogEntry["kind"], string> = {
  info: "text-white/60",
  attack: "text-white/70",
  death: "text-(--color-hp)",
  reward: "text-(--color-grade-legend)",
  system: "text-(--color-shield)",
};

export function BattleLog() {
  const log = useGameStore((s) => s.log);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: "smooth" });
  }, [log]);

  return (
    <div
      ref={ref}
      className="h-40 w-full overflow-y-auto rounded-lg border border-(--color-border) bg-black/20 p-2 text-left text-[11px] leading-relaxed"
    >
      {log.map((entry) => (
        <div key={entry.id} className={clsx(KIND_STYLE[entry.kind])}>
          {entry.text}
        </div>
      ))}
    </div>
  );
}
