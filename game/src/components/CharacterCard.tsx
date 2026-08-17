import { AnimatePresence, motion } from "motion/react";
import clsx from "clsx";
import { useGameStore } from "../game/store";
import type { CharacterInstance, Side } from "../game/types";
import { GradeBadge } from "./GradeBadge";
import { Tooltip } from "./Tooltip";
import { DICE_CAP_PER_CHARACTER } from "../game/data";

interface Props {
  instance: CharacterInstance;
  side: Side;
  selectable?: boolean;
  onSelect?: () => void;
}

const SHIELD_SCALE_REF = 60;

export function CharacterCard({ instance, side, selectable, onSelect }: Props) {
  const activeAttackerId = useGameStore((s) => s.activeAttackerId);
  const lastEvent = useGameStore((s) => s.lastEvent);

  const isAttacking = activeAttackerId === instance.instanceId;
  const hpPct = Math.max(0, Math.min(100, (instance.hp / instance.maxHp) * 100));
  const shieldPct = Math.max(0, Math.min(100, (instance.shield / SHIELD_SCALE_REF) * 100));

  const primaryHit = lastEvent && lastEvent.targetId === instance.instanceId ? lastEvent : null;
  const cleaveHit = lastEvent?.cleaveHits.find((h) => h.targetId === instance.instanceId);
  const hitAmount = primaryHit
    ? primaryHit.shieldDamage + primaryHit.hpDamage
    : cleaveHit
      ? cleaveHit.shieldDamage + cleaveHit.hpDamage
      : 0;
  const wasHit = Boolean(primaryHit || cleaveHit);

  // 이번 턴 실제로 나갈 공격력. 눈금 보너스가 더해진 뒤 폭발 배율을 받는다(engine과 동일 순서).
  const effectiveAtk = Math.round(
    (instance.atk + instance.turnPipBonus) * instance.tempAtkMultiplier,
  );
  const buffed = effectiveAtk !== instance.atk;
  const atkTooltip = [
    "공격 1회당 적에게 주는 피해량입니다.",
    instance.turnPipBonus > 0 &&
      `눈금 ${instance.turnPipBonus} 그룹을 받아 이번 턴 +${instance.turnPipBonus}.`,
    instance.tempAtkMultiplier > 1 &&
      `폭발 주사위로 이번 턴 ${Math.round((instance.tempAtkMultiplier - 1) * 100)}% 증가.`,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <motion.div
      layout
      layoutId={instance.instanceId}
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{
        opacity: 1,
        scale: isAttacking ? 1.06 : 1,
        y: isAttacking ? (side === "player" ? -6 : 6) : 0,
      }}
      exit={{ opacity: 0, scale: 0.6, y: side === "player" ? 20 : -20 }}
      transition={{ type: "spring", stiffness: 420, damping: 30 }}
      onClick={selectable ? onSelect : undefined}
      role={selectable ? "button" : undefined}
      tabIndex={selectable ? 0 : undefined}
      onKeyDown={
        selectable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect?.();
              }
            }
          : undefined
      }
      aria-label={selectable ? `${instance.name}에게 주사위 배분` : undefined}
      className={clsx(
        "relative w-28 shrink-0 rounded-xl border p-2 text-left sm:w-32",
        side === "player" ? "bg-(--color-bg-panel)" : "bg-(--color-bg-panel)",
        isAttacking
          ? side === "player"
            ? "border-(--color-player) shadow-[0_0_0_2px_rgba(79,209,139,0.4)]"
            : "border-(--color-enemy) shadow-[0_0_0_2px_rgba(232,73,90,0.4)]"
          : "border-(--color-border)",
        selectable &&
          "cursor-pointer ring-2 ring-(--color-grade-legend) hover:brightness-110 focus-visible:outline-none focus-visible:ring-white",
      )}
    >
      <AnimatePresence>
        {wasHit && (
          <motion.div
            key={lastEvent!.id + instance.instanceId}
            initial={{ opacity: 0, y: 0, scale: 0.8 }}
            animate={{ opacity: 1, y: -18, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6 }}
            className="pointer-events-none absolute -top-2 right-1 z-10 text-sm font-bold text-(--color-hp)"
          >
            -{hitAmount}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mb-1 flex items-center justify-between gap-1">
        <span className="truncate text-[11px] font-semibold text-white/90">{instance.name}</span>
        <GradeBadge grade={instance.grade} />
      </div>

      <div className="mb-1 h-2 w-full overflow-hidden rounded-full bg-(--color-hp-dim)">
        <motion.div
          className="h-full bg-(--color-hp)"
          animate={{ width: `${hpPct}%` }}
          transition={{ duration: 0.35 }}
        />
      </div>
      <div className="mb-1.5 flex items-center justify-between text-[10px] text-white/60">
        <span>{Math.max(0, Math.round(instance.hp))} / {instance.maxHp}</span>
        {instance.shield > 0 && <span className="text-(--color-shield)">방어 {Math.round(instance.shield)}</span>}
      </div>

      {instance.shield > 0 && (
        <div className="mb-1.5 h-1 w-full overflow-hidden rounded-full bg-(--color-shield-dim)">
          <motion.div
            className="h-full bg-(--color-shield)"
            animate={{ width: `${shieldPct}%` }}
            transition={{ duration: 0.35 }}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-0.5 text-[10px] text-white/70">
        <Tooltip label={atkTooltip}>
          <span
            tabIndex={0}
            className={clsx(
              "cursor-default underline decoration-dotted decoration-white/30",
              buffed && "text-(--color-grade-legend)",
            )}
          >
            ATK {instance.atk}
            {buffed && ` → ${effectiveAtk}`}
          </span>
        </Tooltip>
        <Tooltip label="누적된 공격 횟수입니다. 최대 6까지만 공격 횟수에 반영되며, 이미 6이어도 주사위는 계속 배분받을 수 있습니다(특수 주사위 효과는 그대로 적용)">
          <span
            tabIndex={0}
            className={clsx(
              "cursor-default rounded border px-1",
              instance.diceCount >= DICE_CAP_PER_CHARACTER
                ? "border-(--color-grade-legend) text-(--color-grade-legend)"
                : "border-white/20 text-white/60",
            )}
          >
            주사위 {instance.diceCount}
          </span>
        </Tooltip>
      </div>

      {instance.abilityId !== "none" && (
        <Tooltip label={instance.abilityDesc}>
          <div
            tabIndex={0}
            className="mt-1 cursor-default truncate text-[9px] text-(--color-grade-rare) underline decoration-dotted"
          >
            {instance.abilityName}
          </div>
        </Tooltip>
      )}
    </motion.div>
  );
}
