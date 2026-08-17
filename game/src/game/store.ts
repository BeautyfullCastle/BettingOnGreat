import { create } from "zustand";
import {
  BOSS_ESCORT_COUNT,
  BOSS_EXTRA_MULTIPLIER,
  BOSS_STAGE_INDEX,
  BOSS_TEMPLATE,
  CHARACTER_POOL,
  DICE_CAP_PER_CHARACTER,
  DICE_COUNT,
  ENEMY_POWER_BASE,
  MAX_TEAM_SIZE,
  NORMAL_BATTLE_COUNT,
  STAGE_SCALING_STEP,
  STARTING_COST_BUDGET,
  STARTING_TEAM_SIZE,
  VICTORY_GROWTH_RATIO,
  VICTORY_HEAL_RATIO,
  effectDef,
  enemyDiceLoadoutForStage,
  gradesAllowedForStage,
  randomCharacterTemplate,
  randomSpecialDie,
  specialDieDef,
} from "./data";
import {
  canAssignGroup,
  createInstance,
  enemyAutoAssign,
  groupUnassignedDice,
  prepareForBattle,
  resolveTurn,
  rollDice,
  uid,
} from "./engine";
import {
  applyRunResult,
  applyXpGain,
  defaultMeta,
  effectiveCost,
  isUnlocked,
  loadMeta,
  saveMeta,
} from "./meta";
import type {
  AttackEvent,
  BattleStep,
  CharacterInstance,
  CharacterTemplate,
  DiceFace,
  Die,
  GamePhase,
  LogEntry,
  MetaGainEvent,
  MetaState,
  PackType,
  Side,
  SpecialDieKind,
} from "./types";

interface RewardOffer {
  type: PackType;
  characterTemplate?: CharacterTemplate;
  dieKind?: SpecialDieKind;
}

interface GameState {
  phase: GamePhase;
  stageIndex: number;
  playerTeam: CharacterInstance[];
  enemyTeam: CharacterInstance[];
  graveyard: CharacterInstance[];
  diceLoadout: (SpecialDieKind | null)[];
  playerDice: Die[];
  battleStep: BattleStep;
  turnCount: number;
  priority: Side;
  assignedThisTurn: string[];
  activeAttackerId: string | null;
  lastEvent: AttackEvent | null;
  isResolving: boolean;
  log: LogEntry[];
  pendingReward: RewardOffer | null;
  pendingSwapTemplate: CharacterTemplate | null;
  rewardChosen: boolean;
  meta: MetaState;
  lastMetaGain: { xpGained: number; events: MetaGainEvent[] } | null;
  fastForward: boolean;

  startRun: (templateIds: string[]) => void;
  assignGroup: (face: DiceFace, characterId: string) => void;
  confirmTurn: () => Promise<void>;
  choosePack: (type: PackType) => void;
  confirmSwap: (removeInstanceId: string) => void;
  skipCharacterOffer: () => void;
  confirmDiceSlot: (slotIndex: number) => void;
  skipDiceOffer: () => void;
  restart: () => void;

  // 밸런싱 테스트용 치트. CheatPanel에서만 사용한다.
  setFastForward: (on: boolean) => void;
  cheatSetStage: (stageIndex: number) => void;
  cheatWinBattle: () => void;
  cheatLoseBattle: () => void;
  cheatHealTeam: () => void;
  cheatGrantXp: (amount: number) => void;
  cheatUnlockAll: () => void;
  cheatResetMeta: () => void;
}

function pushLog(state: GameState, text: string, kind: LogEntry["kind"] = "info"): LogEntry[] {
  return [...state.log, { id: uid("log"), text, kind }].slice(-60);
}

function isBossStage(stageIndex: number): boolean {
  return stageIndex >= BOSS_STAGE_INDEX;
}

// 일반 전투 승리 보상(성장 + 회복). 정규 승리와 치트 승리가 같은 경로를 쓰게 하려고 분리했다.
// 치트가 이걸 건너뛰면 밸런싱 중에 실제보다 약한 팀을 보게 되어 판단을 망친다.
function applyVictoryGrowth(team: CharacterInstance[]): CharacterInstance[] {
  return team.map((c) => {
    const maxHp = Math.round(c.maxHp * (1 + VICTORY_GROWTH_RATIO));
    return {
      ...c,
      maxHp,
      atk: Math.round(c.atk * (1 + VICTORY_GROWTH_RATIO)),
      hp: Math.min(maxHp, c.hp + Math.round(maxHp * VICTORY_HEAL_RATIO)),
    };
  });
}

const VICTORY_GROWTH_LOG = `전투 승리! 생존 아군의 체력과 공격력이 ${Math.round(
  VICTORY_GROWTH_RATIO * 100,
)}% 오르고 최대 체력의 ${Math.round(VICTORY_HEAL_RATIO * 100)}%를 회복했다.`;

function scaleTemplate(template: CharacterTemplate, multiplier: number): CharacterTemplate {
  return {
    ...template,
    maxHp: Math.round(template.maxHp * multiplier),
    atk: Math.round(template.atk * multiplier),
  };
}

function buildEnemyTeam(stageIndex: number): CharacterInstance[] {
  const multiplier = ENEMY_POWER_BASE * (1 + stageIndex * STAGE_SCALING_STEP);

  if (isBossStage(stageIndex)) {
    // 보스 본체만 보스 배율을 받고, 호위는 일반 적과 같은 배율을 쓴다.
    const boss = createInstance(
      scaleTemplate(BOSS_TEMPLATE, multiplier * BOSS_EXTRA_MULTIPLIER),
    );
    const escortPool = CHARACTER_POOL.filter((c) => c.grade === "영웅" || c.grade === "전설");
    const usedEscorts: string[] = [];
    const escorts: CharacterInstance[] = [];
    for (let i = 0; i < Math.min(BOSS_ESCORT_COUNT, MAX_TEAM_SIZE - 1); i += 1) {
      const template = randomCharacterTemplate(usedEscorts, escortPool);
      usedEscorts.push(template.id);
      escorts.push(createInstance(scaleTemplate(template, multiplier)));
    }
    return prepareForBattle([boss, ...escorts]);
  }

  const count = Math.min(2 + Math.floor(stageIndex / 2), MAX_TEAM_SIZE);
  const gradePool = CHARACTER_POOL.filter((c) => gradesAllowedForStage(stageIndex).includes(c.grade));
  const used: string[] = [];
  const team: CharacterInstance[] = [];
  for (let i = 0; i < count; i += 1) {
    const template = randomCharacterTemplate(used, gradePool);
    used.push(template.id);
    team.push(createInstance(scaleTemplate(template, multiplier)));
  }
  return prepareForBattle(team);
}

const DICE_ROLL_ANIMATION_MS = 1700;

// 치트 패널의 "연출 스킵"이 켜져 있으면 애니메이션 대기시간을 확 줄여서 밸런싱 반복 플레이를
// 빠르게 돌릴 수 있게 한다.
function getDelay(baseMs: number): number {
  return useGameStore.getState().fastForward ? Math.min(30, baseMs) : baseMs;
}

function startTurn(state: GameState): Partial<GameState> {
  const turnCount = state.turnCount + 1;
  const priority: Side = turnCount % 2 === 1 ? "player" : "enemy";
  const playerDice = rollDice(DICE_COUNT, state.diceLoadout);
  const enemyDiceRolled = rollDice(DICE_COUNT, enemyDiceLoadoutForStage(state.stageIndex));

  // 폭발 주사위 버프와 눈금 보너스는 "이번 턴" 한정이라 새 턴을 열 때 양쪽 다 되돌린다.
  // 적 배분은 초기화한 팀 위에 다시 계산해야 이번 턴 값만 반영됨.
  const playerTeam = state.playerTeam.map((c) => ({ ...c, tempAtkMultiplier: 1, turnPipBonus: 0 }));
  const enemyReset = state.enemyTeam.map((c) => ({ ...c, tempAtkMultiplier: 1, turnPipBonus: 0 }));
  const { team: enemyTeam } = enemyAutoAssign(enemyDiceRolled, enemyReset);

  return {
    battleStep: "rolling",
    turnCount,
    priority,
    playerDice,
    playerTeam,
    enemyTeam,
    assignedThisTurn: [],
    log: pushLog(state, `${turnCount}턴 시작 - ${priority === "player" ? "내가" : "상대가"} 선공`, "system"),
  };
}

// 주사위 굴림 연출(각 주사위가 흩어져 등장)이 보일 시간을 준 뒤 배분 단계로 넘어간다.
async function beginTurn(state: GameState) {
  useGameStore.setState(startTurn(state));
  await new Promise((r) => setTimeout(r, getDelay(DICE_ROLL_ANIMATION_MS)));
  useGameStore.setState((s) => (s.battleStep === "rolling" ? { battleStep: "assigning" } : {}));
}

export const useGameStore = create<GameState>((set, get) => ({
  phase: "setup",
  stageIndex: 0,
  playerTeam: [],
  enemyTeam: [],
  graveyard: [],
  diceLoadout: Array(DICE_COUNT).fill(null),
  playerDice: [],
  battleStep: "rolling",
  turnCount: 0,
  priority: "player",
  assignedThisTurn: [],
  activeAttackerId: null,
  lastEvent: null,
  isResolving: false,
  log: [],
  pendingReward: null,
  pendingSwapTemplate: null,
  rewardChosen: false,
  meta: loadMeta(),
  lastMetaGain: null,
  fastForward: false,

  startRun: (templateIds) => {
    const state = get();
    const templates = templateIds.map((id) => CHARACTER_POOL.find((c) => c.id === id)!);
    const allUnlocked = templates.every((t) => isUnlocked(t, state.meta));
    const costTotal = templates.reduce((sum, t) => sum + effectiveCost(t, state.meta), 0);
    if (templates.length !== STARTING_TEAM_SIZE || !allUnlocked || costTotal > STARTING_COST_BUDGET) {
      return;
    }
    const startingTemplates = templates.map((t) => ({
      ...t,
      cost: effectiveCost(t, state.meta),
    }));
    const playerTeam = prepareForBattle(startingTemplates.map(createInstance));
    const enemyTeam = buildEnemyTeam(0);
    set({
      phase: "battle",
      stageIndex: 0,
      playerTeam,
      enemyTeam,
      graveyard: [],
      diceLoadout: Array(DICE_COUNT).fill(null),
      turnCount: 0,
      log: [{ id: uid("log"), text: "런 시작", kind: "system" }],
      pendingReward: null,
      pendingSwapTemplate: null,
    });
    beginTurn(get());
  },

  assignGroup: (face, characterId) => {
    const state = get();
    if (state.battleStep !== "assigning") return;
    const group = groupUnassignedDice(state.playerDice).find((g) => g.face === face);
    const character = state.playerTeam.find((c) => c.instanceId === characterId);
    if (!group || !character) return;
    const assignedSet = new Set(state.assignedThisTurn);
    if (!canAssignGroup(character, group, assignedSet)) return;

    const dieIds = new Set(group.dice.map((d) => d.id));
    const playerDice = state.playerDice.map((d) =>
      dieIds.has(d.id) ? { ...d, assignedTo: characterId } : d,
    );

    let logExtra = "";
    const playerTeam = state.playerTeam.map((c) => {
      if (c.instanceId !== characterId) return c;
      let next = {
        ...c,
        diceCount: Math.min(DICE_CAP_PER_CHARACTER, c.diceCount + group.dice.length),
        turnPipBonus: group.face,
      };
      if (group.dice.some((d) => d.special === "explosive")) {
        next = { ...next, tempAtkMultiplier: 1.2 };
        logExtra = " (폭발 주사위: 공격력 20% 증가)";
      }
      if (group.dice.some((d) => d.special === "regen")) {
        next = { ...next, hp: Math.min(next.maxHp, next.hp + 10) };
        logExtra = " (재생 주사위: 체력 10 회복)";
      }
      if (group.dice.some((d) => d.special === "steel")) {
        next = { ...next, shield: next.shield + 15 };
        logExtra = " (강철 주사위: 방어막 15 생성)";
      }
      return next;
    });

    set({
      playerDice,
      playerTeam,
      assignedThisTurn: [...state.assignedThisTurn, characterId],
      log: pushLog(
        state,
        `${character.name}에게 눈금 ${face} 주사위 ${group.dice.length}개 배분 (공격 +${group.dice.length}회, 공격력 +${face})${logExtra}`,
      ),
    });
  },

  confirmTurn: async () => {
    const state = get();
    if (state.battleStep !== "assigning" || state.isResolving) return;
    set({ battleStep: "resolving", isResolving: true, activeAttackerId: null });

    const sim = resolveTurn(state.playerTeam, state.enemyTeam, state.priority);

    let workingPlayer = state.playerTeam.map((c) => ({ ...c }));
    let workingEnemy = state.enemyTeam.map((c) => ({ ...c }));

    for (const evt of sim.events) {
      set({ activeAttackerId: evt.attackerId, lastEvent: evt });
      await new Promise((r) => setTimeout(r, getDelay(evt.skipped ? 120 : 480)));

      if (!evt.skipped && evt.targetId) {
        const applyTo = (arr: CharacterInstance[]) =>
          arr.map((c) =>
            c.instanceId === evt.targetId
              ? { ...c, hp: evt.targetHpAfter, shield: evt.targetShieldAfter }
              : c,
          );
        if (evt.attackerSide === "player") workingEnemy = applyTo(workingEnemy);
        else workingPlayer = applyTo(workingPlayer);

        for (const hit of evt.cleaveHits) {
          const applyCleave = (arr: CharacterInstance[]) =>
            arr.map((c) =>
              c.instanceId === hit.targetId
                ? { ...c, hp: hit.targetHpAfter, shield: hit.targetShieldAfter }
                : c,
            );
          if (evt.attackerSide === "player") workingEnemy = applyCleave(workingEnemy);
          else workingPlayer = applyCleave(workingPlayer);
        }

        const attackerLabel = evt.attackerSide === "player" ? "[내 편]" : "[상대]";
        const targetLabel = evt.attackerSide === "player" ? "[상대]" : "[내 편]";
        let logText = `${attackerLabel} ${evt.attackerName} → ${targetLabel} ${evt.targetName} : 피해 ${evt.shieldDamage + evt.hpDamage}`;
        if (evt.shieldDamage > 0) logText += ` (방어막 ${evt.shieldDamage})`;
        if (evt.targetDied) logText += ` - ${targetLabel} ${evt.targetName} 사망`;
        set((s) => ({ log: pushLog(s, logText, evt.targetDied ? "death" : "attack") }));

        for (const hit of evt.cleaveHits) {
          let cleaveText = `${attackerLabel} ${evt.attackerName}의 광역 피해 → ${targetLabel} ${hit.targetName} : 피해 ${hit.shieldDamage + hit.hpDamage}`;
          if (hit.targetDied) cleaveText += ` - ${targetLabel} ${hit.targetName} 사망`;
          set((s) => ({ log: pushLog(s, cleaveText, hit.targetDied ? "death" : "attack") }));
        }

        workingPlayer = workingPlayer.filter((c) => c.hp > 0);
        workingEnemy = workingEnemy.filter((c) => c.hp > 0);
        set({ playerTeam: workingPlayer, enemyTeam: workingEnemy });
      }
    }

    // 애니메이션 루프는 hp/shield만 중간 반영하므로, hasAttacked 같은 전투 지속 플래그는
    // resolveTurn이 계산한 최종 상태를 여기서 확정해야 유실되지 않는다.
    // (예전엔 이게 빠져서 선제 화염 2배 보너스가 매 턴 재발동했음)
    set({
      playerTeam: sim.playerTeam,
      enemyTeam: sim.enemyTeam,
      activeAttackerId: null,
      lastEvent: null,
      isResolving: false,
    });

    const currentPlayerDead = state.playerTeam
      .filter((c) => !sim.playerTeam.some((w) => w.instanceId === c.instanceId))
      .map((c) => ({ ...c, hp: 0 }));

    if (sim.winner === "enemy") {
      const gain = applyRunResult(state.meta, state.stageIndex, false);
      saveMeta(gain.meta);
      set((s) => ({
        phase: "run_lost",
        graveyard: [...s.graveyard, ...currentPlayerDead],
        meta: gain.meta,
        lastMetaGain: { xpGained: gain.xpGained, events: gain.events },
        log: pushLog(s, "전멸했다. 런이 종료된다.", "system"),
      }));
      return;
    }

    if (sim.winner === "player") {
      const boss = isBossStage(state.stageIndex);
      if (boss) {
        const gain = applyRunResult(state.meta, state.stageIndex + 1, true);
        saveMeta(gain.meta);
        set((s) => ({
          phase: "run_won",
          graveyard: [...s.graveyard, ...currentPlayerDead],
          meta: gain.meta,
          lastMetaGain: { xpGained: gain.xpGained, events: gain.events },
          log: pushLog(s, "보스를 처치했다. 런 클리어!", "system"),
        }));
      } else {
        // 적은 스테이지마다 강해지는데 플레이어가 강해질 수단이 인원수뿐이면 후반이 수학적으로
        // 불가능해진다(시뮬레이션 클리어율 0%). 승리 성장이 그 곡선을 메운다.
        set((s) => ({
          phase: "reward",
          graveyard: [...s.graveyard, ...currentPlayerDead],
          playerTeam: applyVictoryGrowth(s.playerTeam),
          log: pushLog(s, VICTORY_GROWTH_LOG, "system"),
        }));
      }
      return;
    }

    set((s) => ({
      graveyard: [...s.graveyard, ...currentPlayerDead],
    }));
    await beginTurn(get());
  },

  choosePack: (type) => {
    const state = get();
    if (type === "character") {
      const template = randomCharacterTemplate(state.playerTeam.map((c) => c.templateId));
      if (state.playerTeam.length < MAX_TEAM_SIZE) {
        const instance = createInstance(template);
        set((s) => ({
          playerTeam: [...s.playerTeam, prepareForBattle([instance])[0]],
          pendingReward: null,
          rewardChosen: true,
          log: pushLog(s, `${template.name}(이)가 팀에 합류했다`, "reward"),
        }));
      } else {
        set({ pendingReward: { type, characterTemplate: template }, pendingSwapTemplate: template });
      }
      return;
    }

    if (type === "dice") {
      const die = randomSpecialDie();
      set((s) => ({
        pendingReward: { type, dieKind: die.kind },
        log: pushLog(s, `${die.name} 획득: ${die.desc} - 교체할 주사위 슬롯을 선택하라`, "reward"),
      }));
      return;
    }

    // effect pack
    const def = effectDef(
      (["instant_heal", "revive", "power_training", "shield_engrave"] as const)[
        Math.floor(Math.random() * 4)
      ],
    );
    set((s) => {
      let playerTeam = [...s.playerTeam];
      let graveyard = [...s.graveyard];
      let text = `${def.name}: ${def.desc}`;

      if (def.id === "instant_heal") {
        if (playerTeam.length > 0) {
          const lowest = [...playerTeam].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
          playerTeam = playerTeam.map((c) =>
            c.instanceId === lowest.instanceId
              ? { ...c, hp: Math.min(c.maxHp, c.hp + 30) }
              : c,
          );
        }
      } else if (def.id === "revive") {
        if (graveyard.length > 0 && playerTeam.length < MAX_TEAM_SIZE) {
          const revived = graveyard[graveyard.length - 1];
          graveyard = graveyard.slice(0, -1);
          playerTeam = [
            ...playerTeam,
            { ...revived, hp: Math.round(revived.maxHp * 0.5), shield: 0, diceCount: 0, alive: true },
          ];
        } else {
          text += " (부활 대상 없음, 효과 소실)";
        }
      } else if (def.id === "power_training") {
        // 대가(최대 체력 감소)가 붙었으므로 대상은 무작위가 아니라 확정적이어야 한다.
        // 무작위로 탱커의 체력을 깎아버리면 통제 불가능한 손해가 된다.
        if (playerTeam.length > 0) {
          const carry = [...playerTeam].sort((a, b) => b.atk - a.atk)[0];
          playerTeam = playerTeam.map((c) => {
            if (c.instanceId !== carry.instanceId) return c;
            const maxHp = Math.max(1, Math.round(c.maxHp * 0.75));
            return { ...c, atk: Math.round(c.atk * 1.5), maxHp, hp: Math.min(c.hp, maxHp) };
          });
          text = `${def.name}: ${carry.name}의 공격력 50% 증가, 최대 체력 25% 감소`;
        }
      } else if (def.id === "shield_engrave") {
        playerTeam = playerTeam.map((c) => ({ ...c, shield: c.shield + 20 }));
      }

      return {
        playerTeam,
        graveyard,
        pendingReward: null,
        rewardChosen: true,
        log: pushLog(s, text, "reward"),
      };
    });
  },

  confirmSwap: (removeInstanceId) => {
    const state = get();
    const template = state.pendingSwapTemplate;
    if (!template) return;
    const instance = prepareForBattle([createInstance(template)])[0];
    set((s) => ({
      playerTeam: s.playerTeam.map((c) => (c.instanceId === removeInstanceId ? instance : c)),
      pendingReward: null,
      pendingSwapTemplate: null,
      rewardChosen: true,
      log: pushLog(s, `${template.name}(으)로 교체했다`, "reward"),
    }));
  },

  skipCharacterOffer: () => {
    set({ pendingReward: null, pendingSwapTemplate: null, rewardChosen: true });
  },

  confirmDiceSlot: (slotIndex) => {
    const state = get();
    const kind = state.pendingReward?.dieKind;
    if (!kind) return;
    const prevKind = state.diceLoadout[slotIndex];
    const newDie = specialDieDef(kind);
    const text = prevKind
      ? `${slotIndex + 1}번 슬롯의 ${specialDieDef(prevKind).name}을(를) ${newDie.name}(으)로 교체했다`
      : `${slotIndex + 1}번 슬롯에 ${newDie.name}을(를) 장착했다`;
    set((s) => {
      const diceLoadout = [...s.diceLoadout];
      diceLoadout[slotIndex] = kind;
      return {
        diceLoadout,
        pendingReward: null,
        rewardChosen: true,
        log: pushLog(s, text, "reward"),
      };
    });
  },

  skipDiceOffer: () => {
    set((s) => ({
      pendingReward: null,
      rewardChosen: true,
      log: pushLog(s, "주사위 교체를 포기했다", "reward"),
    }));
  },

  restart: () => {
    set({
      phase: "setup",
      stageIndex: 0,
      playerTeam: [],
      enemyTeam: [],
      graveyard: [],
      diceLoadout: Array(DICE_COUNT).fill(null),
      playerDice: [],
      battleStep: "rolling",
      turnCount: 0,
      priority: "player",
      assignedThisTurn: [],
      activeAttackerId: null,
      lastEvent: null,
      isResolving: false,
      log: [],
      pendingReward: null,
      pendingSwapTemplate: null,
      rewardChosen: false,
      lastMetaGain: null,
    });
  },

  setFastForward: (on) => set({ fastForward: on }),

  cheatSetStage: (stageIndex) => {
    const state = get();
    if (state.playerTeam.length === 0) return;
    const clamped = Math.max(0, Math.min(stageIndex, BOSS_STAGE_INDEX));
    const healedTeam = state.playerTeam.map((c) => ({ ...c, hp: c.maxHp }));
    const playerTeam = prepareForBattle(healedTeam);
    const enemyTeam = buildEnemyTeam(clamped);
    set((s) => ({
      stageIndex: clamped,
      playerTeam,
      enemyTeam,
      phase: "battle",
      turnCount: 0,
      log: pushLog(s, `[치트] 스테이지 ${clamped + 1}로 이동`, "system"),
    }));
    beginTurn(get());
  },

  cheatWinBattle: () => {
    const state = get();
    if (state.phase !== "battle") return;
    if (isBossStage(state.stageIndex)) {
      const gain = applyRunResult(state.meta, state.stageIndex + 1, true);
      saveMeta(gain.meta);
      set((s) => ({
        phase: "run_won",
        enemyTeam: [],
        meta: gain.meta,
        lastMetaGain: { xpGained: gain.xpGained, events: gain.events },
        log: pushLog(s, "[치트] 즉시 승리 (보스)", "system"),
      }));
    } else {
      set((s) => ({
        phase: "reward",
        enemyTeam: [],
        playerTeam: applyVictoryGrowth(s.playerTeam),
        log: pushLog(s, "[치트] 즉시 승리 · " + VICTORY_GROWTH_LOG, "system"),
      }));
    }
  },

  cheatLoseBattle: () => {
    const state = get();
    if (state.phase !== "battle") return;
    const gain = applyRunResult(state.meta, state.stageIndex, false);
    saveMeta(gain.meta);
    set((s) => ({
      phase: "run_lost",
      playerTeam: [],
      meta: gain.meta,
      lastMetaGain: { xpGained: gain.xpGained, events: gain.events },
      log: pushLog(s, "[치트] 즉시 패배", "system"),
    }));
  },

  cheatHealTeam: () => {
    set((s) => ({
      playerTeam: s.playerTeam.map((c) => ({ ...c, hp: c.maxHp })),
      log: pushLog(s, "[치트] 팀 전체 회복", "system"),
    }));
  },

  cheatGrantXp: (amount) => {
    const state = get();
    const gain = applyXpGain(state.meta, amount);
    saveMeta(gain.meta);
    set((s) => ({
      meta: gain.meta,
      log: pushLog(s, `[치트] XP +${amount} (레벨업 ${gain.levelsGained}회)`, "system"),
    }));
  },

  cheatUnlockAll: () => {
    const state = get();
    const meta: MetaState = { ...state.meta, unlockedIds: CHARACTER_POOL.map((c) => c.id) };
    saveMeta(meta);
    set((s) => ({ meta, log: pushLog(s, "[치트] 전체 캐릭터 언락", "system") }));
  },

  cheatResetMeta: () => {
    const meta = defaultMeta();
    saveMeta(meta);
    set((s) => ({ meta, log: pushLog(s, "[치트] 계정 진행도 초기화", "system") }));
  },
}));

function advanceStage() {
  const state = useGameStore.getState();
  const stageIndex = state.stageIndex + 1;
  const enemyTeam = buildEnemyTeam(stageIndex);
  const playerTeam = prepareForBattle(state.playerTeam);
  useGameStore.setState({
    stageIndex,
    enemyTeam,
    playerTeam,
    phase: "battle",
    turnCount: 0,
    rewardChosen: false,
    log: pushLog(state, isBossStage(stageIndex) ? "보스가 나타났다" : `${stageIndex + 1}번째 전투 시작`, "system"),
  });
  beginTurn(useGameStore.getState());
}

export function proceedAfterReward() {
  advanceStage();
}

export { NORMAL_BATTLE_COUNT, isBossStage };
