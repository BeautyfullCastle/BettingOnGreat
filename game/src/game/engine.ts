import { DICE_CAP_PER_CHARACTER, DICE_COUNT, PRIEST_HEAL_AMOUNT } from "./data";
import type {
  AttackEvent,
  CharacterInstance,
  CharacterTemplate,
  Die,
  DiceFace,
  Side,
  SpecialDieKind,
} from "./types";

let uidCounter = 0;
export function uid(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}_${Date.now().toString(36)}`;
}

export function createInstance(template: CharacterTemplate): CharacterInstance {
  return {
    instanceId: uid("char"),
    templateId: template.id,
    name: template.name,
    grade: template.grade,
    cost: template.cost,
    maxHp: template.maxHp,
    hp: template.maxHp,
    atk: template.atk,
    shield: 0,
    diceCount: 0,
    hasAttacked: false,
    tempAtkMultiplier: 1,
    turnPipBonus: 0,
    abilityId: template.abilityId,
    abilityName: template.abilityName,
    abilityDesc: template.abilityDesc,
    alive: true,
  };
}

// Docs/01-전투-시스템.md 1.3 - 매 전투 시작 시 전투 한정 상태를 초기화한다.
// HP는 런 내내 유지되므로 회복 능력이 없는 한 여기서 건드리지 않는다.
export function prepareForBattle(team: CharacterInstance[]): CharacterInstance[] {
  // 치유의 빛은 팀 전체가 대상이라 개별 map 안에서는 계산할 수 없어 먼저 합산한다.
  const healPerPriest = team.filter((c) => c.abilityId === "priest_heal").length * PRIEST_HEAL_AMOUNT;

  return team.map((c) => {
    const shield = c.abilityId === "guardian_self_shield" ? 30 : 0;
    return {
      ...c,
      hp: Math.min(c.maxHp, c.hp + healPerPriest),
      shield,
      diceCount: 0,
      hasAttacked: false,
      tempAtkMultiplier: 1,
      turnPipBonus: 0,
    };
  });
}

export function rollDice(
  count: number = DICE_COUNT,
  specialSlots: (SpecialDieKind | null)[] = [],
): Die[] {
  const dice: Die[] = [];
  for (let i = 0; i < count; i += 1) {
    const face = (Math.floor(Math.random() * 6) + 1) as DiceFace;
    dice.push({ id: uid("die"), face, special: specialSlots[i] ?? undefined, assignedTo: null });
  }
  return dice;
}

export interface DiceGroup {
  face: DiceFace;
  dice: Die[];
}

export function groupUnassignedDice(dice: Die[]): DiceGroup[] {
  const map = new Map<DiceFace, Die[]>();
  for (const die of dice) {
    if (die.assignedTo) continue;
    const arr = map.get(die.face) ?? [];
    arr.push(die);
    map.set(die.face, arr);
  }
  return Array.from(map.entries())
    .map(([face, group]) => ({ face, dice: group }))
    .sort((a, b) => a.face - b.face);
}

// Docs/01-전투-시스템.md 1.3.1
// group 값 자체는 안 쓰지만, 호출부에서 "이 그룹을 줄 수 있는가"라는 의도를
// 드러내려고 시그니처에는 유지함.
export function canAssignGroup(
  character: CharacterInstance,
  _group: DiceGroup,
  assignedThisTurn: Set<string>,
): boolean {
  if (!character.alive) return false;
  if (assignedThisTurn.has(character.instanceId)) return false;
  return true;
}

// 매우 단순한 적 AI: 남은 그룹을 큰 순서로, 아직 배분받지 않은 캐릭터 중
// 누적 주사위가 가장 적은 캐릭터부터 순서대로 배분한다.
export function enemyAutoAssign(
  dice: Die[],
  team: CharacterInstance[],
): { dice: Die[]; team: CharacterInstance[] } {
  const groups = groupUnassignedDice(dice).sort((a, b) => b.dice.length - a.dice.length);
  const assignedThisTurn = new Set<string>();
  const nextDice = [...dice];
  const nextTeam = team.map((c) => ({ ...c }));

  for (const group of groups) {
    const candidates = nextTeam
      .filter((c) => canAssignGroup(c, group, assignedThisTurn))
      .sort((a, b) => a.diceCount - b.diceCount);
    const target = candidates[0];
    if (!target) continue;

    assignedThisTurn.add(target.instanceId);
    // 공격 횟수(diceCount)는 상한(6)에서 클램프되지만, 그룹은 항상 소모되고
    // 특수 주사위의 즉시 효과(방어막/회복/공격력 버프)는 상한과 무관하게 적용된다.
    target.diceCount = Math.min(DICE_CAP_PER_CHARACTER, target.diceCount + group.dice.length);
    target.turnPipBonus = group.face;
    if (group.dice.some((d) => d.special === "explosive")) target.tempAtkMultiplier = 1.2;
    if (group.dice.some((d) => d.special === "regen")) {
      target.hp = Math.min(target.maxHp, target.hp + 10);
    }
    if (group.dice.some((d) => d.special === "steel")) target.shield += 15;

    for (const die of group.dice) {
      const idx = nextDice.findIndex((d) => d.id === die.id);
      if (idx >= 0) nextDice[idx] = { ...nextDice[idx], assignedTo: target.instanceId };
    }
  }

  return { dice: nextDice, team: nextTeam };
}

function applyDamage(
  target: CharacterInstance,
  rawDamage: number,
  ignoreShield: boolean,
): { shieldDamage: number; hpDamage: number } {
  if (ignoreShield || target.shield <= 0) {
    const hpDamage = Math.min(target.hp, rawDamage);
    target.hp -= hpDamage;
    return { shieldDamage: 0, hpDamage };
  }
  const shieldDamage = Math.min(target.shield, rawDamage);
  target.shield -= shieldDamage;
  const remaining = rawDamage - shieldDamage;
  const hpDamage = Math.min(target.hp, remaining);
  target.hp -= hpDamage;
  return { shieldDamage, hpDamage };
}

export interface BattlePhaseResult {
  events: AttackEvent[];
  playerTeam: CharacterInstance[];
  enemyTeam: CharacterInstance[];
  winner: Side | null;
}

// Docs/01-전투-시스템.md 1.4 - 좌측부터 전원 소진 후 다음 캐릭터로 넘어가는 방식.
export function resolveTurn(
  playerTeamIn: CharacterInstance[],
  enemyTeamIn: CharacterInstance[],
  priority: Side,
): BattlePhaseResult {
  const events: AttackEvent[] = [];
  let playerArr = playerTeamIn.map((c) => ({ ...c }));
  let enemyArr = enemyTeamIn.map((c) => ({ ...c }));

  const order: Side[] = priority === "player" ? ["player", "enemy"] : ["enemy", "player"];

  for (const attackingSide of order) {
    const attackers = attackingSide === "player" ? playerArr : enemyArr;
    const getOpponents = () => (attackingSide === "player" ? enemyArr : playerArr);
    const setOpponents = (next: CharacterInstance[]) => {
      if (attackingSide === "player") enemyArr = next;
      else playerArr = next;
    };

    const snapshot = attackers.filter((c) => c.alive);

    for (let i = 0; i < snapshot.length; i += 1) {
      const attacker = attackers.find((c) => c.instanceId === snapshot[i].instanceId)!;
      if (!attacker.alive) continue;

      for (let hit = 0; hit < attacker.diceCount; hit += 1) {
        const opponents = getOpponents();
        const targetIndex = i;
        const target = opponents[targetIndex];

        if (!target) {
          events.push({
            id: uid("evt"),
            attackerSide: attackingSide,
            attackerId: attacker.instanceId,
            attackerName: attacker.name,
            targetId: null,
            targetName: null,
            skipped: true,
            shieldDamage: 0,
            hpDamage: 0,
            targetHpAfter: 0,
            targetShieldAfter: 0,
            targetDied: false,
            cleaveHits: [],
          });
          continue;
        }

        // 눈금 보너스는 공격력에 더해진 뒤 배율을 받는다. 광역 피해는 아래에서 기본
        // 공격력만 쓰므로 보너스가 인접 타격까지 번지지는 않는다.
        let damage = (attacker.atk + attacker.turnPipBonus) * attacker.tempAtkMultiplier;
        if (attacker.abilityId === "flame_bonus_damage" && !attacker.hasAttacked) {
          damage *= 2;
        }
        attacker.hasAttacked = true;

        const ignoreShield = attacker.abilityId === "assassin_pierce";
        const { shieldDamage, hpDamage } = applyDamage(target, Math.round(damage), ignoreShield);
        const targetDied = target.hp <= 0;
        if (targetDied) target.alive = false;

        const cleaveHits: AttackEvent["cleaveHits"] = [];
        if (attacker.abilityId === "dragon_cleave") {
          const cleaveDamage = Math.round(attacker.atk * 0.5);
          for (const adjIndex of [targetIndex - 1, targetIndex + 1]) {
            const adj = opponents[adjIndex];
            if (!adj || adj.instanceId === target.instanceId || !adj.alive) continue;
            const res = applyDamage(adj, cleaveDamage, false);
            const adjDied = adj.hp <= 0;
            if (adjDied) adj.alive = false;
            cleaveHits.push({
              targetId: adj.instanceId,
              targetName: adj.name,
              shieldDamage: res.shieldDamage,
              hpDamage: res.hpDamage,
              targetHpAfter: adj.hp,
              targetShieldAfter: adj.shield,
              targetDied: adjDied,
            });
          }
        }

        events.push({
          id: uid("evt"),
          attackerSide: attackingSide,
          attackerId: attacker.instanceId,
          attackerName: attacker.name,
          targetId: target.instanceId,
          targetName: target.name,
          skipped: false,
          shieldDamage,
          hpDamage,
          targetHpAfter: target.hp,
          targetShieldAfter: target.shield,
          targetDied,
          cleaveHits,
        });

        setOpponents(opponents.filter((c) => c.alive));
      }
    }
  }

  playerArr = playerArr.filter((c) => c.alive);
  enemyArr = enemyArr.filter((c) => c.alive);

  // "내 팀이 비면 무조건 패배"를 먼저 판정한다. 순차 해결이라 양쪽이 동시에 비는 경우는
  // 현재 도달 불가능하지만, 빈 팀으로 다음 스테이지에 진입하는 상태를 원천 차단하려는 방어적 순서임.
  let winner: Side | null = null;
  if (playerArr.length === 0) winner = "enemy";
  else if (enemyArr.length === 0) winner = "player";

  return { events, playerTeam: playerArr, enemyTeam: enemyArr, winner };
}
