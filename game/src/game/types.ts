export type Grade = "일반" | "희귀" | "영웅" | "전설";

export type AbilityId =
  | "none"
  | "flame_bonus_damage"
  | "guardian_self_shield"
  | "assassin_pierce"
  | "dragon_cleave"
  | "priest_heal";

export interface CharacterTemplate {
  id: string;
  name: string;
  grade: Grade;
  cost: number;
  maxHp: number;
  atk: number;
  abilityId: AbilityId;
  abilityName: string;
  abilityDesc: string;
}

export interface CharacterInstance {
  instanceId: string;
  templateId: string;
  name: string;
  grade: Grade;
  cost: number;
  maxHp: number;
  hp: number;
  atk: number;
  shield: number;
  diceCount: number;
  hasAttacked: boolean;
  tempAtkMultiplier: number;
  /** 이번 턴에 배분받은 그룹의 눈금 값. 그 턴 공격력에 그대로 더해지고 턴이 바뀌면 0으로 돌아간다. */
  turnPipBonus: number;
  abilityId: AbilityId;
  abilityName: string;
  abilityDesc: string;
  alive: boolean;
}

export type SpecialDieKind = "explosive" | "regen" | "steel";

export interface SpecialDieDef {
  kind: SpecialDieKind;
  name: string;
  desc: string;
}

export type DiceFace = 1 | 2 | 3 | 4 | 5 | 6;

export interface Die {
  id: string;
  face: DiceFace;
  special?: SpecialDieKind;
  assignedTo: string | null;
}

export type Side = "player" | "enemy";

export type BattleStep = "rolling" | "assigning" | "resolving";

export type GamePhase =
  | "setup"
  | "battle"
  | "reward"
  | "run_won"
  | "run_lost";

export interface LogEntry {
  id: string;
  text: string;
  kind: "info" | "attack" | "death" | "reward" | "system";
}

export type PackType = "character" | "dice" | "effect";

export type EffectId =
  | "instant_heal"
  | "revive"
  | "power_training"
  | "shield_engrave";

export interface SpecialEffectDef {
  id: EffectId;
  name: string;
  desc: string;
}

export interface CleaveHit {
  targetId: string;
  targetName: string;
  shieldDamage: number;
  hpDamage: number;
  targetHpAfter: number;
  targetShieldAfter: number;
  targetDied: boolean;
}

export interface AttackEvent {
  id: string;
  attackerSide: Side;
  attackerId: string;
  attackerName: string;
  targetId: string | null;
  targetName: string | null;
  skipped: boolean;
  shieldDamage: number;
  hpDamage: number;
  targetHpAfter: number;
  targetShieldAfter: number;
  targetDied: boolean;
  cleaveHits: CleaveHit[];
}

// Docs/03-아웃게임-메타.md - 런이 끝나도 유지되는 계정 진행도(localStorage 저장).
export interface MetaState {
  xp: number;
  level: number;
  unlockedIds: string[];
  characterLevels: Record<string, number>;
}

export interface MetaGainEvent {
  type: "unlock" | "levelup";
  templateId: string;
}

export interface MetaGainResult {
  meta: MetaState;
  xpGained: number;
  levelsGained: number;
  events: MetaGainEvent[];
}

