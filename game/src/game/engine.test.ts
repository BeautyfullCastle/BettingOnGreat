import { describe, expect, it } from "vitest";
import {
  canAssignGroup,
  createInstance,
  enemyAutoAssign,
  groupUnassignedDice,
  prepareForBattle,
  resolveTurn,
  type BattlePhaseResult,
  type DiceGroup,
} from "./engine";
import { DICE_CAP_PER_CHARACTER, PRIEST_HEAL_AMOUNT, enemyDiceLoadoutForStage } from "./data";
import type { CharacterInstance, CharacterTemplate, DiceFace, Die, SpecialDieKind } from "./types";

function template(over: Partial<CharacterTemplate> = {}): CharacterTemplate {
  return {
    id: "t",
    name: "테스트",
    grade: "일반",
    cost: 1,
    maxHp: 100,
    atk: 10,
    abilityId: "none",
    abilityName: "-",
    abilityDesc: "",
    ...over,
  };
}

function unit(over: Partial<CharacterTemplate> = {}, diceCount = 0): CharacterInstance {
  const instance = prepareForBattle([createInstance(template(over))])[0];
  instance.diceCount = diceCount;
  return instance;
}

let dieSeq = 0;
function die(face: DiceFace, special?: SpecialDieKind): Die {
  dieSeq += 1;
  return { id: `die_${dieSeq}`, face, special, assignedTo: null };
}

function group(face: DiceFace, count: number): DiceGroup {
  return { face, dice: Array.from({ length: count }, () => die(face)) };
}

/** 스킵되지 않은 공격들의 실제 피해량(방어막+체력)만 순서대로 뽑는다. */
function damages(result: BattlePhaseResult): number[] {
  return result.events.filter((e) => !e.skipped).map((e) => e.shieldDamage + e.hpDamage);
}

describe("피해 계산", () => {
  it("방어막을 먼저 깎고 남은 만큼만 체력에 들어간다", () => {
    const attacker = unit({ atk: 50 }, 1);
    const target = unit({ maxHp: 100, abilityId: "guardian_self_shield" });

    const [event] = resolveTurn([attacker], [target], "player").events;

    expect(event.shieldDamage).toBe(30);
    expect(event.hpDamage).toBe(20);
    expect(event.targetHpAfter).toBe(80);
    expect(event.targetShieldAfter).toBe(0);
  });

  it("방어 무시는 방어막을 남겨둔 채 체력에 전부 넣는다", () => {
    const attacker = unit({ atk: 50, abilityId: "assassin_pierce" }, 1);
    const target = unit({ maxHp: 100, abilityId: "guardian_self_shield" });

    const [event] = resolveTurn([attacker], [target], "player").events;

    expect(event.shieldDamage).toBe(0);
    expect(event.hpDamage).toBe(50);
    expect(event.targetShieldAfter).toBe(30);
  });

  it("폭발 주사위 배율이 피해에 반영된다", () => {
    const attacker = unit({ atk: 10 }, 1);
    attacker.tempAtkMultiplier = 1.2;

    const [event] = resolveTurn([attacker], [unit({ maxHp: 500 })], "player").events;

    expect(event.hpDamage).toBe(12);
  });

  it("눈금 보너스가 공격력에 더해진다", () => {
    const attacker = unit({ atk: 10 }, 1);
    attacker.turnPipBonus = 6;

    const [event] = resolveTurn([attacker], [unit({ maxHp: 500 })], "player").events;

    expect(event.hpDamage).toBe(16);
  });

  it("눈금 보너스는 폭발 배율보다 먼저 더해진다", () => {
    const attacker = unit({ atk: 10 }, 1);
    attacker.turnPipBonus = 10;
    attacker.tempAtkMultiplier = 1.2;

    const [event] = resolveTurn([attacker], [unit({ maxHp: 500 })], "player").events;

    expect(event.hpDamage).toBe(24);
  });

  it("광역 피해에는 눈금 보너스가 붙지 않는다", () => {
    const attacker = unit({ atk: 20, abilityId: "dragon_cleave" }, 1);
    attacker.turnPipBonus = 6;

    const [event] = resolveTurn(
      [attacker],
      [unit({ maxHp: 500 }), unit({ maxHp: 500 })],
      "player",
    ).events;

    expect(event.hpDamage).toBe(26);
    expect(event.cleaveHits[0].hpDamage).toBe(10);
  });
});

describe("어빌리티", () => {
  // 이 테스트가 없어서 "매 턴 첫 공격마다 2배"로 새던 버그를 수동 플레이로도 여러 번 놓쳤다.
  it("선제 화염은 전투 전체에서 첫 공격 한 번만 2배로 적용된다", () => {
    const attacker = unit({ atk: 15, abilityId: "flame_bonus_damage" }, 2);
    const target = unit({ maxHp: 9999 });

    const turn1 = resolveTurn([attacker], [target], "player");
    expect(damages(turn1)).toEqual([30, 15]);

    // store와 동일하게 resolveTurn이 돌려준 팀 상태를 다음 턴으로 이어받는다.
    const carried = turn1.playerTeam.map((c) => ({ ...c, diceCount: 2 }));
    const turn2 = resolveTurn(carried, turn1.enemyTeam, "player");

    expect(damages(turn2)).toEqual([15, 15]);
  });

  it("광역 브레스는 인접한 적에게만 공격력의 50%를 추가로 준다", () => {
    const attacker = unit({ atk: 20, abilityId: "dragon_cleave" }, 1);
    const front = unit({ maxHp: 500 });
    const adjacent = unit({ maxHp: 500 });
    const far = unit({ maxHp: 500 });

    const [event] = resolveTurn([attacker], [front, adjacent, far], "player").events;

    expect(event.hpDamage).toBe(20);
    expect(event.cleaveHits).toHaveLength(1);
    expect(event.cleaveHits[0].targetId).toBe(adjacent.instanceId);
    expect(event.cleaveHits[0].hpDamage).toBe(10);
  });
});

describe("공격 순서와 대상", () => {
  it("선공권이 상대면 상대 공격이 먼저 해결된다", () => {
    const result = resolveTurn([unit({ atk: 10 }, 1)], [unit({ atk: 10 }, 1)], "enemy");

    expect(result.events[0].attackerSide).toBe("enemy");
    expect(result.events[1].attackerSide).toBe("player");
  });

  it("마주보는 자리가 비어 있으면 그 공격은 건너뛴다", () => {
    const result = resolveTurn(
      [unit({ atk: 10 }, 1), unit({ atk: 10 }, 1)],
      [unit({ maxHp: 500 })],
      "player",
    );

    expect(result.events[0].skipped).toBe(false);
    expect(result.events[1].skipped).toBe(true);
  });

  it("적이 죽으면 뒤 캐릭터가 당겨져 바로 다음 공격의 대상이 된다", () => {
    const attacker = unit({ atk: 100 }, 2);
    const front = unit({ maxHp: 50 });
    const behind = unit({ maxHp: 500 });

    const result = resolveTurn([attacker], [front, behind], "player");

    expect(result.events[0].targetId).toBe(front.instanceId);
    expect(result.events[0].targetDied).toBe(true);
    expect(result.events[1].targetId).toBe(behind.instanceId);
  });
});

describe("승패 판정", () => {
  it("상대가 전멸하면 승리", () => {
    const result = resolveTurn([unit({ atk: 999 }, 1)], [unit({ maxHp: 10 })], "player");
    expect(result.winner).toBe("player");
  });

  it("내 팀이 전멸하면 패배", () => {
    const result = resolveTurn([unit({ maxHp: 10 })], [unit({ atk: 999 }, 1)], "enemy");
    expect(result.winner).toBe("enemy");
  });

  it("양쪽 다 살아 있으면 승부가 나지 않는다", () => {
    const result = resolveTurn([unit({ atk: 1 }, 1)], [unit({ atk: 1 }, 1)], "player");
    expect(result.winner).toBeNull();
  });
});

describe("주사위 배분 규칙", () => {
  it("같은 눈금끼리 묶이고 이미 배분된 주사위는 그룹에서 빠진다", () => {
    const assigned: Die = { ...die(1), assignedTo: "someone" };
    const groups = groupUnassignedDice([die(3), die(5), die(3), assigned]);

    expect(groups.map((g) => [g.face, g.dice.length])).toEqual([
      [3, 2],
      [5, 1],
    ]);
  });

  it("한 캐릭터는 한 턴에 그룹을 하나만 받는다", () => {
    const character = unit();

    expect(canAssignGroup(character, group(3, 1), new Set())).toBe(true);
    expect(canAssignGroup(character, group(3, 1), new Set([character.instanceId]))).toBe(false);
  });

  it("공격 횟수 상한에 도달해도 그룹 배분 자체는 계속 받을 수 있다", () => {
    const capped = unit({}, DICE_CAP_PER_CHARACTER);
    expect(canAssignGroup(capped, group(3, 1), new Set())).toBe(true);
  });

  it("상한을 넘겨 배분하면 공격 횟수는 잘리지만 특수 주사위 효과는 그대로 들어간다", () => {
    const character = unit({ maxHp: 100 }, DICE_CAP_PER_CHARACTER - 1);

    const { team } = enemyAutoAssign([die(4, "steel"), die(4, "steel"), die(4, "steel")], [character]);

    expect(team[0].diceCount).toBe(DICE_CAP_PER_CHARACTER);
    expect(team[0].shield).toBe(15);
  });
});

describe("전투 시작 초기화", () => {
  it("HP는 런 내내 유지하되 전투 한정 상태만 되돌린다", () => {
    const character = unit({ maxHp: 100 }, 4);
    character.hp = 40;
    character.shield = 25;
    character.hasAttacked = true;
    character.tempAtkMultiplier = 1.2;

    const [ready] = prepareForBattle([character]);

    expect(ready.hp).toBe(40);
    expect(ready.diceCount).toBe(0);
    expect(ready.shield).toBe(0);
    expect(ready.hasAttacked).toBe(false);
    expect(ready.tempAtkMultiplier).toBe(1);
  });

  it("수호 결계는 전투 시작 시 방어막 30을 들고 시작한다", () => {
    const [ready] = prepareForBattle([unit({ abilityId: "guardian_self_shield" })]);
    expect(ready.shield).toBe(30);
  });

  it("치유의 빛은 전투 시작 시 아군 전원을 회복시킨다", () => {
    const priest = unit({ abilityId: "priest_heal", maxHp: 150 });
    const ally = unit({ maxHp: 100 });
    priest.hp = 100;
    ally.hp = 50;

    const [healedPriest, healedAlly] = prepareForBattle([priest, ally]);

    expect(healedPriest.hp).toBe(100 + PRIEST_HEAL_AMOUNT);
    expect(healedAlly.hp).toBe(50 + PRIEST_HEAL_AMOUNT);
  });

  it("치유의 빛도 최대 체력을 넘기지는 못한다", () => {
    const priest = unit({ abilityId: "priest_heal", maxHp: 100 });
    priest.hp = 90;

    expect(prepareForBattle([priest])[0].hp).toBe(100);
  });

  it("사제가 없으면 전투 시작 시 회복이 일어나지 않는다", () => {
    const ally = unit({ maxHp: 100 });
    ally.hp = 40;

    expect(prepareForBattle([ally])[0].hp).toBe(40);
  });
});

describe("적 구성", () => {
  it("적 특수 주사위는 스테이지가 오를수록 늘어난다", () => {
    const count = (stage: number) => enemyDiceLoadoutForStage(stage).filter(Boolean).length;

    expect(count(0)).toBe(0);
    expect(count(2)).toBe(0);
    expect(count(3)).toBe(1);
    expect(count(6)).toBe(2);
    expect(count(9)).toBe(3);
  });

  it("적 배분도 눈금 보너스를 받는다", () => {
    const { team } = enemyAutoAssign([die(5), die(5)], [unit()]);

    expect(team[0].turnPipBonus).toBe(5);
    expect(team[0].diceCount).toBe(2);
  });
});
