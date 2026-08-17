import { beforeEach, describe, expect, it, vi } from "vitest";
import { BOSS_STAGE_INDEX, BOSS_TEMPLATE, CHARACTER_POOL, ENEMY_POWER_BASE } from "./data";
import { createInstance, prepareForBattle } from "./engine";
import { proceedAfterReward, useGameStore } from "./store";
import type { CharacterInstance, CharacterTemplate } from "./types";

function unit(over: Partial<CharacterTemplate> = {}, diceCount = 0): CharacterInstance {
  const instance = prepareForBattle([
    createInstance({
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
    }),
  ])[0];
  instance.diceCount = diceCount;
  return instance;
}

/** 전투 중간 상태를 직접 세팅한다. fastForward로 연출 대기를 30ms까지 줄인다. */
function enterBattle(playerTeam: CharacterInstance[], enemyTeam: CharacterInstance[]) {
  useGameStore.setState({
    phase: "battle",
    battleStep: "assigning",
    isResolving: false,
    fastForward: true,
    stageIndex: 0,
    turnCount: 1,
    priority: "player",
    playerTeam,
    enemyTeam,
    assignedThisTurn: [],
    log: [],
  });
}

beforeEach(() => {
  useGameStore.getState().restart();
});

describe("턴 해결 후 상태 보존", () => {
  // 회귀 방지: 예전엔 confirmTurn이 hp/shield만 되돌려 반영해서 hasAttacked가 매 턴 유실됐고,
  // 그 탓에 선제 화염 2배가 매 턴 첫 공격마다 다시 터졌다.
  it("hasAttacked가 상태에 남아 다음 턴에 선제 화염이 재발동하지 않는다", async () => {
    enterBattle([unit({ atk: 15, abilityId: "flame_bonus_damage" }, 1)], [unit({ maxHp: 9999 })]);

    await useGameStore.getState().confirmTurn();

    expect(useGameStore.getState().playerTeam[0].hasAttacked).toBe(true);
  });

  it("폭발 주사위 배율은 다음 턴이 시작되면 1로 돌아간다", async () => {
    const buffed = unit({ atk: 10 }, 1);
    buffed.tempAtkMultiplier = 1.2;
    enterBattle([buffed], [unit({ maxHp: 9999 })]);

    await useGameStore.getState().confirmTurn();

    expect(useGameStore.getState().playerTeam[0].tempAtkMultiplier).toBe(1);
  });

  it("전투가 끝나지 않으면 다음 턴으로 넘어가 주사위를 다시 굴린다", async () => {
    enterBattle([unit({ atk: 1 }, 1)], [unit({ atk: 1, maxHp: 9999 }, 1)]);

    await useGameStore.getState().confirmTurn();

    const state = useGameStore.getState();
    expect(state.phase).toBe("battle");
    expect(state.turnCount).toBe(2);
    expect(state.playerDice).toHaveLength(8);
    expect(state.assignedThisTurn).toEqual([]);
  });
});

describe("전투 종료 처리", () => {
  it("상대를 전멸시키면 보상 단계로 넘어간다", async () => {
    enterBattle([unit({ atk: 999 }, 1)], [unit({ maxHp: 10 })]);

    await useGameStore.getState().confirmTurn();

    expect(useGameStore.getState().phase).toBe("reward");
  });

  it("내 팀이 전멸하면 런이 종료되고 죽은 캐릭터가 무덤에 쌓인다", async () => {
    enterBattle([unit({ maxHp: 10 })], [unit({ atk: 999 }, 1)]);
    useGameStore.setState({ priority: "enemy" });

    await useGameStore.getState().confirmTurn();

    const state = useGameStore.getState();
    expect(state.phase).toBe("run_lost");
    expect(state.graveyard).toHaveLength(1);
  });

  it("일반 전투에서 이기면 생존 아군이 성장하고 회복한다", async () => {
    const hero = unit({ atk: 100, maxHp: 100 }, 1);
    hero.hp = 50;
    enterBattle([hero], [unit({ maxHp: 10 })]);

    await useGameStore.getState().confirmTurn();

    const grown = useGameStore.getState().playerTeam[0];
    // 성장 18%: 체력/공격력 상한이 먼저 오르고, 회복 25%는 오른 상한 기준으로 계산된다.
    expect(grown.maxHp).toBe(118);
    expect(grown.atk).toBe(118);
    expect(grown.hp).toBe(80);
  });

  it("보스전 승리에는 성장이 붙지 않는다(런이 끝나므로)", async () => {
    const hero = unit({ atk: 9999, maxHp: 100 }, 1);
    enterBattle([hero], [unit({ maxHp: 10 })]);
    useGameStore.setState({ stageIndex: BOSS_STAGE_INDEX });

    await useGameStore.getState().confirmTurn();

    const state = useGameStore.getState();
    expect(state.phase).toBe("run_won");
    expect(state.playerTeam[0].maxHp).toBe(100);
  });
});

describe("치트", () => {
  // 치트 승리가 성장/회복을 건너뛰면 밸런싱 중 실제보다 약한 팀을 보게 되어 판단이 틀어진다.
  it("즉시 승리 치트도 정규 승리와 같은 성장/회복을 적용한다", () => {
    const hero = unit({ atk: 100, maxHp: 100 });
    hero.hp = 50;
    enterBattle([hero], [unit()]);

    useGameStore.getState().cheatWinBattle();

    const grown = useGameStore.getState().playerTeam[0];
    expect(useGameStore.getState().phase).toBe("reward");
    expect(grown.maxHp).toBe(118);
    expect(grown.atk).toBe(118);
    expect(grown.hp).toBe(80);
  });
});

describe("적 구성", () => {
  it("보스전은 보스 단독이 아니라 호위를 데리고 나온다", async () => {
    // 보스가 혼자면 마주보기 규칙상 내 5명 중 1명만 공격 가능해 난이도가 절벽이 된다.
    enterBattle([unit({ atk: 9999 }, 1)], [unit({ maxHp: 10 })]);
    useGameStore.setState({ stageIndex: BOSS_STAGE_INDEX - 1, rewardChosen: true });

    await useGameStore.getState().confirmTurn();
    proceedAfterReward();

    const enemies = useGameStore.getState().enemyTeam;
    expect(enemies.length).toBeGreaterThan(1);
    expect(enemies[0].name).toBe(BOSS_TEMPLATE.name);
  });

  it("적 스탯은 ENEMY_POWER_BASE가 곱해져 1스테이지에서 원본보다 약하다", () => {
    useGameStore.getState().restart();
    useGameStore.getState().startRun(["shield_recruit", "archer_recruit", "flame_thrower"]);

    const enemies = useGameStore.getState().enemyTeam;
    for (const foe of enemies) {
      const base = CHARACTER_POOL.find((c) => c.id === foe.templateId)!;
      expect(foe.maxHp).toBe(Math.round(base.maxHp * ENEMY_POWER_BASE));
    }
  });
});

describe("특수효과 팩", () => {
  /** SPECIAL_EFFECT_POOL 순서 기준 인덱스를 골라주는 스텁. */
  function forceEffect(index: number) {
    return vi.spyOn(Math, "random").mockReturnValue((index + 0.5) / 4);
  }

  it("강화 훈련은 최고 공격력 아군만 강화하고 그 대가로 최대 체력을 깎는다", () => {
    const carry = unit({ atk: 20, maxHp: 100 });
    const tank = unit({ atk: 5, maxHp: 200 });
    useGameStore.setState({
      phase: "reward",
      playerTeam: [carry, tank],
      graveyard: [],
      rewardChosen: false,
      log: [],
    });

    const random = forceEffect(2); // power_training
    useGameStore.getState().choosePack("effect");
    random.mockRestore();

    const [buffed, untouched] = useGameStore.getState().playerTeam;
    expect(buffed.atk).toBe(30);
    expect(buffed.maxHp).toBe(75);
    expect(buffed.hp).toBe(75); // 최대 체력이 내려가면 현재 체력도 같이 잘린다
    expect(untouched.atk).toBe(5);
    expect(untouched.maxHp).toBe(200);
  });
});

describe("주사위 배분", () => {
  it("한 캐릭터가 한 턴에 두 번째 그룹을 받지는 못한다", () => {
    const character = unit();
    enterBattle([character], [unit()]);
    useGameStore.setState({
      playerDice: [
        { id: "a", face: 3, assignedTo: null },
        { id: "b", face: 5, assignedTo: null },
      ],
    });

    useGameStore.getState().assignGroup(3, character.instanceId);
    useGameStore.getState().assignGroup(5, character.instanceId);

    const state = useGameStore.getState();
    expect(state.playerTeam[0].diceCount).toBe(1);
    expect(state.playerDice.filter((d) => d.assignedTo !== null)).toHaveLength(1);
  });

  it("그룹을 배분하면 눈금 값이 그 턴 공격력 보너스로 붙는다", () => {
    const character = unit();
    enterBattle([character], [unit()]);
    useGameStore.setState({
      playerDice: [
        { id: "a", face: 6, assignedTo: null },
        { id: "b", face: 6, assignedTo: null },
      ],
    });

    useGameStore.getState().assignGroup(6, character.instanceId);

    const assigned = useGameStore.getState().playerTeam[0];
    expect(assigned.turnPipBonus).toBe(6);
    expect(assigned.diceCount).toBe(2);
  });

  it("눈금 보너스는 다음 턴이 시작되면 사라진다", async () => {
    const character = unit({ atk: 10 }, 1);
    character.turnPipBonus = 6;
    enterBattle([character], [unit({ atk: 1, maxHp: 9999 }, 1)]);

    await useGameStore.getState().confirmTurn();

    expect(useGameStore.getState().playerTeam[0].turnPipBonus).toBe(0);
  });

  it("굴림 연출 중에는 배분이 먹히지 않는다", () => {
    const character = unit();
    enterBattle([character], [unit()]);
    useGameStore.setState({
      battleStep: "rolling",
      playerDice: [{ id: "a", face: 3, assignedTo: null }],
    });

    useGameStore.getState().assignGroup(3, character.instanceId);

    expect(useGameStore.getState().playerTeam[0].diceCount).toBe(0);
  });
});
