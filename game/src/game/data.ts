import type {
  CharacterTemplate,
  EffectId,
  Grade,
  SpecialDieDef,
  SpecialDieKind,
  SpecialEffectDef,
} from "./types";

export const DICE_COUNT = 8;
export const MAX_TEAM_SIZE = 5;
export const DICE_CAP_PER_CHARACTER = 6;
export const STARTING_COST_BUDGET = 10;
export const STARTING_TEAM_SIZE = 3;
export const NORMAL_BATTLE_COUNT = 10;
export const BOSS_STAGE_INDEX = NORMAL_BATTLE_COUNT;

// 적 스탯 배율 = ENEMY_POWER_BASE × (1 + stageIndex × STAGE_SCALING_STEP).
// ENEMY_POWER_BASE가 1 미만인 이유: 플레이어는 매 전투 손상을 누적한 채로 다음 전투에 들어가는데
// 적은 항상 풀피로 새로 생성된다. 스테이지1을 동등한 힘으로 맞추면 그 비대칭 때문에 초반부터
// 승산이 사라진다. 시뮬레이션에서 0.8이 11전 클리어율 약 30% 구간이었다.
export const ENEMY_POWER_BASE = 0.8;
export const STAGE_SCALING_STEP = 0.1;
export const BOSS_EXTRA_MULTIPLIER = 1.3;

// 보스는 단독으로 두면 마주보기 규칙상 내 5명 중 0번 자리 1명만 공격할 수 있어 사실상 1v1이
// 된다. 그러면 보스 배율을 조금만 올려도 사망률이 절벽처럼 튀어서(1.3→2.5에서 12%→99%)
// 난이도를 잡을 수가 없다. 호위를 붙여 팀 전체가 참여하게 만든다.
export const BOSS_ESCORT_COUNT = 4;

// 일반 전투 승리 시 생존 아군이 회복하는 최대 체력 비율.
export const VICTORY_HEAL_RATIO = 0.25;

// 일반 전투 승리 시 생존 아군의 체력/공격력 상승률. 적은 스테이지마다 강해지는데 플레이어는
// 인원수 말고 강해질 수단이 없어서 후반이 수학적으로 불가능했다. 이 값이 없으면 클리어율 0%.
export const VICTORY_GROWTH_RATIO = 0.18;

// 빛의 사제가 전투 시작 시 아군 전원에게 주는 회복량.
export const PRIEST_HEAL_AMOUNT = 25;

// Docs/01-전투-시스템.md 1.1, Docs/04-캐릭터-주사위-예시.md 4.1 기반.
// 어빌리티는 "주사위 1개 소모" 대신 전투당 자동 발동으로 단순화했다(프로토타입 스코프 결정).
export const CHARACTER_POOL: CharacterTemplate[] = [
  {
    id: "shield_recruit",
    name: "견습 방패병",
    grade: "일반",
    cost: 1,
    maxHp: 120,
    atk: 8,
    abilityId: "none",
    abilityName: "-",
    abilityDesc: "특수능력 없음",
  },
  {
    id: "archer_recruit",
    name: "궁수 견습생",
    grade: "일반",
    cost: 1,
    maxHp: 80,
    atk: 12,
    abilityId: "none",
    abilityName: "-",
    abilityDesc: "특수능력 없음",
  },
  {
    id: "flame_thrower",
    name: "화염 투척병",
    grade: "희귀",
    cost: 2,
    maxHp: 90,
    atk: 15,
    abilityId: "flame_bonus_damage",
    abilityName: "선제 화염",
    abilityDesc: "전투 시작 후 첫 공격의 피해량이 100% 증가한다",
  },
  // 능력이 없는 대신 같은 등급/코스트의 화염 투척병보다 순수 스탯이 확실히 높아야
  // 선택지로 성립한다. 예전엔 양쪽 다 낮아서 고를 이유가 전혀 없었음.
  {
    id: "frost_mage",
    name: "냉기 마법사",
    grade: "희귀",
    cost: 2,
    maxHp: 100,
    atk: 16,
    abilityId: "none",
    abilityName: "-",
    abilityDesc: "특수능력 없음. 대신 같은 코스트에서 순수 스탯이 가장 높다",
  },
  {
    id: "paladin",
    name: "수호 성기사",
    grade: "영웅",
    cost: 3,
    maxHp: 200,
    atk: 10,
    abilityId: "guardian_self_shield",
    abilityName: "수호 결계",
    abilityDesc: "전투 시작 시 자신에게 방어막 30을 생성한다",
  },
  {
    id: "shadow_assassin",
    name: "그림자 자객",
    grade: "영웅",
    cost: 3,
    maxHp: 80,
    atk: 20,
    abilityId: "assassin_pierce",
    abilityName: "방어 무시",
    abilityDesc: "공격 시 상대의 방어막을 무시하고 체력에 피해를 준다",
  },
  {
    id: "light_priest",
    name: "빛의 사제",
    grade: "영웅",
    cost: 3,
    maxHp: 150,
    atk: 9,
    abilityId: "priest_heal",
    abilityName: "치유의 빛",
    abilityDesc: `전투 시작 시 아군 전원의 체력을 ${PRIEST_HEAL_AMOUNT} 회복한다`,
  },
  {
    id: "ancient_dragon",
    name: "태고의 용",
    grade: "전설",
    cost: 5,
    maxHp: 300,
    atk: 25,
    abilityId: "dragon_cleave",
    abilityName: "광역 브레스",
    abilityDesc: "공격 시 인접한 적에게도 50%의 피해를 준다",
  },
];

export const BOSS_TEMPLATE: CharacterTemplate = {
  id: "boss_overlord",
  name: "타락한 군주",
  grade: "전설",
  cost: 0,
  maxHp: 520,
  atk: 22,
  abilityId: "dragon_cleave",
  abilityName: "파멸의 일격",
  abilityDesc: "공격 시 인접한 적에게도 50%의 피해를 준다",
};

// Docs/04-캐릭터-주사위-예시.md 4.3
export const SPECIAL_DICE_POOL: SpecialDieDef[] = [
  { kind: "explosive", name: "폭발 주사위", desc: "배분받은 캐릭터의 이번 턴 공격력 20% 증가" },
  { kind: "regen", name: "재생 주사위", desc: "배분받은 캐릭터 체력 10 회복" },
  { kind: "steel", name: "강철 주사위", desc: "배분받은 캐릭터에게 방어막 15 생성" },
];

export function randomSpecialDie(): SpecialDieDef {
  return SPECIAL_DICE_POOL[Math.floor(Math.random() * SPECIAL_DICE_POOL.length)];
}

export function specialDieDef(kind: SpecialDieKind): SpecialDieDef {
  return SPECIAL_DICE_POOL.find((d) => d.kind === kind)!;
}

// Docs/04-캐릭터-주사위-예시.md 4.2
export const SPECIAL_EFFECT_POOL: SpecialEffectDef[] = [
  { id: "instant_heal", name: "즉각 회복", desc: "체력이 가장 낮은 아군 캐릭터 체력 30 회복" },
  { id: "revive", name: "재정비", desc: "사망한 캐릭터 1명을 체력 50%로 부활시켜 팀에 포함" },
  { id: "power_training", name: "강화 훈련", desc: "공격력이 가장 높은 아군의 공격력 50% 증가, 대신 최대 체력 25% 감소" },
  { id: "shield_engrave", name: "보호막 각인", desc: "전 캐릭터에게 방어막 20 생성" },
];

export function effectDef(id: EffectId): SpecialEffectDef {
  return SPECIAL_EFFECT_POOL.find((e) => e.id === id)!;
}

export function randomCharacterTemplate(
  excludeIds: string[] = [],
  pool: CharacterTemplate[] = CHARACTER_POOL,
): CharacterTemplate {
  const filtered = pool.filter((c) => !excludeIds.includes(c.id));
  const source = filtered.length > 0 ? filtered : pool;
  return source[Math.floor(Math.random() * source.length)];
}

// 적 등급 게이트: 플레이어는 영웅/전설을 계정 레벨업으로 천천히 언락하는데(Docs/03),
// 초반 스테이지 적이 처음부터 영웅/전설을 뽑으면 시작부터 이길 수 없는 매치업이 나온다.
// 그래서 적 풀도 스테이지에 맞춰 같이 열어준다.
export function gradesAllowedForStage(stageIndex: number): Grade[] {
  if (stageIndex < 3) return ["일반", "희귀"];
  if (stageIndex < 6) return ["일반", "희귀", "영웅"];
  return ["일반", "희귀", "영웅", "전설"];
}

// 적도 스테이지가 오르면 특수 주사위를 갖는다. 플레이어만 주사위 팩으로 특수 주사위를
// 쌓아가면 후반 난이도를 적 스탯 배율로만 맞춰야 해서, 특수 주사위를 얼마나 모았는지에
// 따라 체감 난이도가 심하게 갈리는 문제가 있었다.
export function enemyDiceLoadoutForStage(stageIndex: number): (SpecialDieKind | null)[] {
  const count = Math.min(Math.floor(stageIndex / 3), DICE_COUNT);
  const rotation: SpecialDieKind[] = ["steel", "explosive", "regen"];
  return Array.from({ length: DICE_COUNT }, (_, i) =>
    i < count ? rotation[i % rotation.length] : null,
  );
}
