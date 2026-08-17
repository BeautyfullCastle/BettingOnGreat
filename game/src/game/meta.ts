import { CHARACTER_POOL } from "./data";
import type { CharacterTemplate, MetaGainEvent, MetaGainResult, MetaState } from "./types";

const META_STORAGE_KEY = "betting-on-great:meta";

// Docs/03-아웃게임-메타.md 3.2 - 처음부터 전부 언락돼 있으면 성장 요소가 없으므로,
// 일반/희귀 등급만 시작 상태로 열어두고 영웅/전설은 계정 레벨업으로 언락한다.
export const INITIAL_UNLOCKED_IDS = ["shield_recruit", "archer_recruit", "flame_thrower", "frost_mage"];

export const XP_PER_STAGE_CLEARED = 15;
export const XP_RUN_WIN_BONUS = 80;
export const XP_PER_LEVEL = 100;

function isValidMeta(value: unknown): value is MetaState {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<MetaState>;
  return (
    typeof v.xp === "number" &&
    typeof v.level === "number" &&
    Array.isArray(v.unlockedIds) &&
    typeof v.characterLevels === "object" &&
    v.characterLevels !== null
  );
}

export function loadMeta(): MetaState {
  if (typeof window === "undefined") return defaultMeta();
  try {
    const raw = window.localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return defaultMeta();
    const parsed = JSON.parse(raw);
    return isValidMeta(parsed) ? parsed : defaultMeta();
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta: MetaState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
}

function maxLevelFor(template: CharacterTemplate): number {
  return template.cost;
}

// 레벨업할 때마다 잠긴 캐릭터가 남아있으면 하나 언락하고, 다 언락됐으면 임의 캐릭터를
// 레벨업(코스트 감소)한다. XP를 어디서 얻었는지(런 결과, 치트)와 무관하게 공유하는 핵심 로직.
export function applyXpGain(meta: MetaState, xpGained: number): MetaGainResult {
  const newXp = Math.max(0, meta.xp + xpGained);
  const newLevel = Math.floor(newXp / XP_PER_LEVEL) + 1;
  const levelsGained = Math.max(0, newLevel - meta.level);

  const unlockedIds = [...meta.unlockedIds];
  const characterLevels = { ...meta.characterLevels };
  const events: MetaGainEvent[] = [];

  for (let i = 0; i < levelsGained; i += 1) {
    const locked = CHARACTER_POOL.filter((c) => !unlockedIds.includes(c.id));
    if (locked.length > 0) {
      const pick = locked[Math.floor(Math.random() * locked.length)];
      unlockedIds.push(pick.id);
      events.push({ type: "unlock", templateId: pick.id });
      continue;
    }
    const upgradeable = CHARACTER_POOL.filter(
      (c) => (characterLevels[c.id] ?? 0) < maxLevelFor(c),
    );
    if (upgradeable.length === 0) continue;
    const pick = upgradeable[Math.floor(Math.random() * upgradeable.length)];
    characterLevels[pick.id] = (characterLevels[pick.id] ?? 0) + 1;
    events.push({ type: "levelup", templateId: pick.id });
  }

  return {
    meta: { xp: newXp, level: newLevel, unlockedIds, characterLevels },
    xpGained,
    levelsGained,
    events,
  };
}

// Docs/03-아웃게임-메타.md 3.2, 3.3 - 런 종료 시 스테이지 진행도로 XP를 얻는다.
export function applyRunResult(meta: MetaState, stagesCleared: number, won: boolean): MetaGainResult {
  const xpGained = stagesCleared * XP_PER_STAGE_CLEARED + (won ? XP_RUN_WIN_BONUS : 0);
  return applyXpGain(meta, xpGained);
}

export function defaultMeta(): MetaState {
  return { xp: 0, level: 1, unlockedIds: [...INITIAL_UNLOCKED_IDS], characterLevels: {} };
}

export function effectiveCost(template: CharacterTemplate, meta: MetaState): number {
  const level = meta.characterLevels[template.id] ?? 0;
  return Math.max(0, template.cost - level);
}

export function isUnlocked(template: CharacterTemplate, meta: MetaState): boolean {
  return meta.unlockedIds.includes(template.id);
}
