import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import {
  BASE_DAMPING,
  BASE_RESTITUTION,
  BASE_STONE_RADIUS,
  BOARD_RECT,
  FEATHERWEIGHT_DAMPING,
  FROZEN_DAMPING,
  FROZEN_LINEAR_FRICTION,
  LINEAR_FRICTION,
  MAX_LAUNCH_SPEED,
  MAX_PULL_DIST,
  STOP_SPEED_THRESHOLD,
  WORLD_SIZE,
} from '../data/augments';
import {
  Augment,
  BlackHole,
  ClusterOrb,
  Difficulty,
  FallingPiece,
  GameMode,
  GamePhase,
  LaserBeam,
  LightningBolt,
  MeteorStrike,
  Particle,
  Piece,
  Shockwave,
  Team,
  TimeBomb,
} from '../types/game';
import { playSound } from '../utils/sound';

export interface ActiveAugmentMeta {
  usable: boolean;
  status: string;
  activeNow?: boolean;
}

export interface BoardCanvasHandle {
  triggerActiveAugment: (augId: string) => void;
  forceSkipTurn: () => void;
  cancelTargeting: () => void;
}

interface BoardCanvasProps {
  mode: GameMode;
  difficulty: Difficulty;
  soundOn: boolean;
  round: number;
  turn: Team;
  phase: GamePhase;
  augments: Record<Team, Augment[]>;
  combatKey: number;
  resetKey: number;
  onAliveCountsChange: (blue: number, red: number) => void;
  onAugmentStatusChange: (status: Record<Team, Record<string, string>>) => void;
  onActiveMetaChange: (
    meta: Record<Team, Record<string, ActiveAugmentMeta>>
  ) => void;
  onTargetingChange: (hint: string | null) => void;
  onTurnChange: (team: Team) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onRoundFinish: (winner: Team) => void;
  onBattleToast: (msg: string) => void;
  onLog: (msg: string) => void;
  onUserInteract?: () => void;
}

type TargetingMode =
  | 'teleport_pick_stone'
  | 'teleport_pick_dest'
  | 'place_bomb'
  | null;

interface SimState {
  pieces: Piece[];
  fallingPieces: FallingPiece[];
  particles: Particle[];
  shockwaves: Shockwave[];
  blackHoles: BlackHole[];
  meteors: MeteorStrike[];
  lightnings: LightningBolt[];
  clusterOrbs: ClusterOrb[];
  laserBeams: LaserBeam[];
  timeBombs: TimeBomb[];
  shieldUsedThisRound: Record<Team, boolean>;
  ricochetCharges: Record<Team, number>;
  splitterCooldown: Record<Team, number>;
  meteorCooldown: Record<Team, number>;
  railCooldown: Record<Team, number>;
  gravityCooldown: Record<Team, number>;
  overchargeCharges: Record<Team, number>;
  overchargeArmedThisTurn: boolean;
  overchargeBoostedPiece: { piece: Piece; origMass: number } | null;
  teleportUsedThisRound: Record<Team, boolean>;
  iceFieldUsedThisRound: Record<Team, boolean>;
  iceBoostThisTurn: boolean;
  summonUsedThisRound: Record<Team, boolean>;
  bombCooldown: Record<Team, number>;
  lostStonesCount: Record<Team, number>;
  activeShooterPiece: Piece | null;
  flightTime: number;
  hitEnemyThisTurn: boolean;
  enemyHitsThisTurn: number;
  splitterTriggeredThisTurn: boolean;
  vortexTriggeredThisTurn: boolean;
  lightningTriggeredThisTurn: boolean;
  clusterTriggeredThisTurn: boolean;
  windStepTriggeredThisTurn: boolean;
  gravityTriggeredThisTurn: boolean;
  isDragging: boolean;
  selectedPiece: Piece | null;
  dragCurrent: { x: number; y: number };
  targetingMode: TargetingMode;
  teleportSourcePiece: Piece | null;
  shakeTime: number;
  shakeIntensity: number;
  aiTimeout: number | null;
}

function createPiece(
  team: Team,
  x: number,
  y: number,
  radius: number,
  mass: number,
  isClone = false
): Piece {
  return {
    id: Math.random().toString(36).slice(2),
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    radius,
    mass,
    frozenTurns: 0,
    phantomTimer: 0,
    isClone,
  };
}

export const BoardCanvas = forwardRef<BoardCanvasHandle, BoardCanvasProps>(
  (
    {
      mode,
      difficulty,
      soundOn,
      round,
      turn,
      phase,
      augments,
      combatKey,
      resetKey,
      onAliveCountsChange,
      onAugmentStatusChange,
      onActiveMetaChange,
      onTargetingChange,
      onTurnChange,
      onPhaseChange,
      onRoundFinish,
      onBattleToast,
      onLog,
      onUserInteract,
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    const propsRef = useRef({
      mode,
      difficulty,
      soundOn,
      round,
      turn,
      phase,
      augments,
      onAliveCountsChange,
      onAugmentStatusChange,
      onActiveMetaChange,
      onTargetingChange,
      onTurnChange,
      onPhaseChange,
      onRoundFinish,
      onBattleToast,
      onLog,
      onUserInteract,
    });

    propsRef.current = {
      mode,
      difficulty,
      soundOn,
      round,
      turn,
      phase,
      augments,
      onAliveCountsChange,
      onAugmentStatusChange,
      onActiveMetaChange,
      onTargetingChange,
      onTurnChange,
      onPhaseChange,
      onRoundFinish,
      onBattleToast,
      onLog,
      onUserInteract,
    };

    const simRef = useRef<SimState>({
      pieces: [],
      fallingPieces: [],
      particles: [],
      shockwaves: [],
      blackHoles: [],
      meteors: [],
      lightnings: [],
      clusterOrbs: [],
      laserBeams: [],
      timeBombs: [],
      shieldUsedThisRound: { blue: false, red: false },
      ricochetCharges: { blue: 2, red: 2 },
      splitterCooldown: { blue: 0, red: 0 },
      meteorCooldown: { blue: 0, red: 0 },
      railCooldown: { blue: 0, red: 0 },
      gravityCooldown: { blue: 0, red: 0 },
      overchargeCharges: { blue: 2, red: 2 },
      overchargeArmedThisTurn: false,
      overchargeBoostedPiece: null,
      teleportUsedThisRound: { blue: false, red: false },
      iceFieldUsedThisRound: { blue: false, red: false },
      iceBoostThisTurn: false,
      summonUsedThisRound: { blue: false, red: false },
      bombCooldown: { blue: 0, red: 0 },
      lostStonesCount: { blue: 0, red: 0 },
      activeShooterPiece: null,
      flightTime: 0,
      hitEnemyThisTurn: false,
      enemyHitsThisTurn: 0,
      splitterTriggeredThisTurn: false,
      vortexTriggeredThisTurn: false,
      lightningTriggeredThisTurn: false,
      clusterTriggeredThisTurn: false,
      windStepTriggeredThisTurn: false,
      gravityTriggeredThisTurn: false,
      isDragging: false,
      selectedPiece: null,
      dragCurrent: { x: 0, y: 0 },
      targetingMode: null,
      teleportSourcePiece: null,
      shakeTime: 0,
      shakeIntensity: 0,
      aiTimeout: null,
    });

    const hasAugment = (team: Team, augId: string) =>
      propsRef.current.augments[team].some((a) => a.id === augId);

    const clearTargeting = () => {
      const sim = simRef.current;
      sim.targetingMode = null;
      sim.teleportSourcePiece = null;
      propsRef.current.onTargetingChange(null);
    };

    const syncAugmentStatus = () => {
      const sim = simRef.current;
      const bluePieces = sim.pieces.filter((p) => p.team === 'blue').length;
      const redPieces = sim.pieces.filter((p) => p.team === 'red').length;

      const buildTeamStatus = (team: Team): Record<string, string> => {
        const map: Record<string, string> = {};
        if (hasAugment(team, 'splitter')) {
          const cd = sim.splitterCooldown[team];
          map.splitter = cd === 0 ? '준비 완료' : `${cd}턴 후 준비`;
        }
        if (hasAugment(team, 'meteor_strike')) {
          const cd = sim.meteorCooldown[team];
          map.meteor_strike = cd === 0 ? '준비 완료' : `${cd}턴 후 준비`;
        }
        if (hasAugment(team, 'plasma_rail')) {
          const cd = sim.railCooldown[team];
          map.plasma_rail = cd === 0 ? '준비 완료' : `${cd}턴 후 준비`;
        }
        if (hasAugment(team, 'gravity_pulse')) {
          const cd = sim.gravityCooldown[team];
          map.gravity_pulse = cd === 0 ? '준비 완료' : `${cd}턴 후 준비`;
        }
        if (hasAugment(team, 'ricochet')) {
          const left = sim.ricochetCharges[team];
          map.ricochet = left > 0 ? `${left}회 남음` : '소진됨';
        }
        if (hasAugment(team, 'aegis_shield')) {
          map.aegis_shield = sim.shieldUsedThisRound[team]
            ? '사용 완료'
            : '1회 남음';
        }
        if (hasAugment(team, 'double_edge')) {
          const myCnt = team === 'blue' ? bluePieces : redPieces;
          const enemyCnt = team === 'blue' ? redPieces : bluePieces;
          map.double_edge =
            myCnt < enemyCnt || myCnt <= 4 ? '발동 중 (+25%)' : '대기 중';
        }
        if (hasAugment(team, 'berserk_aura')) {
          const stack = Math.min(6, sim.lostStonesCount[team]);
          map.berserk_aura = stack > 0 ? `발동 중 (+${stack * 6}%)` : '대기 중';
        }
        if (hasAugment(team, 'active_overcharge')) {
          const left = sim.overchargeCharges[team];
          map.active_overcharge =
            propsRef.current.turn === team && sim.overchargeArmedThisTurn
              ? '장전됨'
              : left > 0
                ? `${left}회 남음`
                : '소진됨';
        }
        if (hasAugment(team, 'active_teleport')) {
          map.active_teleport = sim.teleportUsedThisRound[team]
            ? '사용 완료'
            : '준비 완료';
        }
        if (hasAugment(team, 'active_ice_field')) {
          map.active_ice_field = sim.iceFieldUsedThisRound[team]
            ? '사용 완료'
            : '준비 완료';
        }
        if (hasAugment(team, 'active_time_bomb')) {
          const cd = sim.bombCooldown[team];
          map.active_time_bomb = cd === 0 ? '준비 완료' : `${cd}턴 후 준비`;
        }
        if (hasAugment(team, 'active_summon_guard')) {
          map.active_summon_guard = sim.summonUsedThisRound[team]
            ? '사용 완료'
            : '준비 완료';
        }
        return map;
      };

      const buildActiveMeta = (
        team: Team
      ): Record<string, ActiveAugmentMeta> => {
        const meta: Record<string, ActiveAugmentMeta> = {};
        const isTurn =
          propsRef.current.turn === team && propsRef.current.phase === 'aiming';

        if (hasAugment(team, 'active_overcharge')) {
          const left = sim.overchargeCharges[team];
          const armed = isTurn && sim.overchargeArmedThisTurn;
          meta.active_overcharge = {
            usable: isTurn && left > 0 && !armed,
            status: armed ? '장전됨' : `${left}/2회`,
            activeNow: armed,
          };
        }
        if (hasAugment(team, 'active_teleport')) {
          const used = sim.teleportUsedThisRound[team];
          const targeting =
            isTurn &&
            (sim.targetingMode === 'teleport_pick_stone' ||
              sim.targetingMode === 'teleport_pick_dest');
          meta.active_teleport = {
            usable: isTurn && !used,
            status: targeting ? '위치 선택 중' : used ? '사용 완료' : '1/1회',
            activeNow: targeting,
          };
        }
        if (hasAugment(team, 'active_ice_field')) {
          const used = sim.iceFieldUsedThisRound[team];
          meta.active_ice_field = {
            usable: isTurn && !used,
            status: used ? '사용 완료' : '1/1회',
            activeNow: isTurn && sim.iceBoostThisTurn,
          };
        }
        if (hasAugment(team, 'active_time_bomb')) {
          const cd = sim.bombCooldown[team];
          const targeting = isTurn && sim.targetingMode === 'place_bomb';
          const hasUnarmed =
            isTurn && sim.timeBombs.some((b) => !b.armed && b.team === team);
          meta.active_time_bomb = {
            usable: isTurn && cd === 0 && !hasUnarmed,
            status: targeting
              ? '설치 위치 클릭'
              : hasUnarmed
                ? '설치됨'
                : cd === 0
                  ? '사용 가능'
                  : `${cd}턴 쿨타임`,
            activeNow: targeting || hasUnarmed,
          };
        }
        if (hasAugment(team, 'active_summon_guard')) {
          const used = sim.summonUsedThisRound[team];
          meta.active_summon_guard = {
            usable: isTurn && !used,
            status: used ? '사용 완료' : '1/1회',
          };
        }
        return meta;
      };

      propsRef.current.onAugmentStatusChange({
        blue: buildTeamStatus('blue'),
        red: buildTeamStatus('red'),
      });
      propsRef.current.onActiveMetaChange({
        blue: buildActiveMeta('blue'),
        red: buildActiveMeta('red'),
      });
    };

    const syncAliveCounts = () => {
      const pieces = simRef.current.pieces;
      const blue = pieces.filter((p) => p.team === 'blue').length;
      const red = pieces.filter((p) => p.team === 'red').length;
      propsRef.current.onAliveCountsChange(blue, red);
      syncAugmentStatus();
    };

    const spawnSparks = (x: number, y: number, color: string, count = 10) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 60 + Math.random() * 220;
        simRef.current.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color,
          size: 2 + Math.random() * 3,
          life: 0.25 + Math.random() * 0.25,
        });
      }
    };

    const triggerScreenShake = (intensity = 7, duration = 0.22) => {
      simRef.current.shakeIntensity = Math.max(
        simRef.current.shakeIntensity,
        intensity
      );
      simRef.current.shakeTime = Math.max(simRef.current.shakeTime, duration);
    };

    const findClearSpot = (
      targetX: number,
      targetY: number,
      radius: number
    ): { x: number; y: number } => {
      const sim = simRef.current;
      const minX = BOARD_RECT.x + radius + 12;
      const maxX = BOARD_RECT.x + BOARD_RECT.w - radius - 12;
      const minY = BOARD_RECT.y + radius + 12;
      const maxY = BOARD_RECT.y + BOARD_RECT.h - radius - 12;

      for (let r = 0; r <= 240; r += 26) {
        const steps = r === 0 ? 1 : 12;
        for (let s = 0; s < steps; s++) {
          const ang = (Math.PI * 2 * s) / steps;
          const cx = Math.min(maxX, Math.max(minX, targetX + Math.cos(ang) * r));
          const cy = Math.min(maxY, Math.max(minY, targetY + Math.sin(ang) * r));
          const overlaps = sim.pieces.some(
            (p) => Math.hypot(p.x - cx, p.y - cy) < p.radius + radius + 6
          );
          if (!overlaps) return { x: cx, y: cy };
        }
      }
      return {
        x: Math.min(maxX, Math.max(minX, targetX)),
        y: Math.min(maxY, Math.max(minY, targetY)),
      };
    };

    const setupBoardPieces = () => {
      const sim = simRef.current;
      if (sim.aiTimeout !== null) {
        window.clearTimeout(sim.aiTimeout);
        sim.aiTimeout = null;
      }
      sim.pieces = [];
      sim.fallingPieces = [];
      sim.particles = [];
      sim.shockwaves = [];
      sim.blackHoles = [];
      sim.meteors = [];
      sim.lightnings = [];
      sim.clusterOrbs = [];
      sim.laserBeams = [];
      sim.timeBombs = [];
      sim.shieldUsedThisRound = { blue: false, red: false };
      sim.ricochetCharges = { blue: 2, red: 2 };
      sim.splitterCooldown = { blue: 0, red: 0 };
      sim.meteorCooldown = { blue: 0, red: 0 };
      sim.railCooldown = { blue: 0, red: 0 };
      sim.gravityCooldown = { blue: 0, red: 0 };
      sim.overchargeCharges = { blue: 2, red: 2 };
      sim.overchargeArmedThisTurn = false;
      sim.overchargeBoostedPiece = null;
      sim.teleportUsedThisRound = { blue: false, red: false };
      sim.iceFieldUsedThisRound = { blue: false, red: false };
      sim.iceBoostThisTurn = false;
      sim.summonUsedThisRound = { blue: false, red: false };
      sim.bombCooldown = { blue: 0, red: 0 };
      sim.lostStonesCount = { blue: 0, red: 0 };
      sim.activeShooterPiece = null;
      sim.flightTime = 0;
      sim.hitEnemyThisTurn = false;
      sim.enemyHitsThisTurn = 0;
      sim.splitterTriggeredThisTurn = false;
      sim.vortexTriggeredThisTurn = false;
      sim.lightningTriggeredThisTurn = false;
      sim.clusterTriggeredThisTurn = false;
      sim.windStepTriggeredThisTurn = false;
      sim.gravityTriggeredThisTurn = false;
      sim.isDragging = false;
      sim.selectedPiece = null;
      clearTargeting();

      const blueScale = hasAugment('blue', 'giant') ? 1.3 : 1.0;
      const redScale = hasAugment('red', 'giant') ? 1.3 : 1.0;
      const blueMassMult = hasAugment('blue', 'anchor_weight') ? 1.25 : 1.0;
      const redMassMult = hasAugment('red', 'anchor_weight') ? 1.25 : 1.0;

      // 9 stones per team: 5 in back row + 4 staggered in front row
      const xOffsetsBack = [-220, -110, 0, 110, 220];
      const xOffsetsFront = [-165, -55, 55, 165];
      const centerX = WORLD_SIZE / 2;

      const redBackY = BOARD_RECT.y + 82;
      const redFrontY = BOARD_RECT.y + 152;
      const blueBackY = BOARD_RECT.y + BOARD_RECT.h - 82;
      const blueFrontY = BOARD_RECT.y + BOARD_RECT.h - 152;

      xOffsetsBack.forEach((dx) => {
        sim.pieces.push(
          createPiece(
            'red',
            centerX + dx,
            redBackY,
            BASE_STONE_RADIUS * redScale,
            redScale * redScale * redMassMult
          )
        );
        sim.pieces.push(
          createPiece(
            'blue',
            centerX + dx,
            blueBackY,
            BASE_STONE_RADIUS * blueScale,
            blueScale * blueScale * blueMassMult
          )
        );
      });

      xOffsetsFront.forEach((dx) => {
        sim.pieces.push(
          createPiece(
            'red',
            centerX + dx,
            redFrontY,
            BASE_STONE_RADIUS * redScale,
            redScale * redScale * redMassMult
          )
        );
        sim.pieces.push(
          createPiece(
            'blue',
            centerX + dx,
            blueFrontY,
            BASE_STONE_RADIUS * blueScale,
            blueScale * blueScale * blueMassMult
          )
        );
      });

      syncAliveCounts();
    };

    const activateInstantOrTargeting = (team: Team, augId: string) => {
      const sim = simRef.current;
      const { soundOn: sOn } = propsRef.current;
      if (!hasAugment(team, augId)) return;

      if (augId === 'active_overcharge') {
        if (sim.overchargeCharges[team] <= 0 || sim.overchargeArmedThisTurn) {
          return;
        }
        clearTargeting();
        sim.overchargeCharges[team] -= 1;
        sim.overchargeArmedThisTurn = true;
        playSound('shield', sOn, 1.05);
        propsRef.current.onBattleToast(
          `🔋 과충전 스매시 장전! 다음 발사의 속도와 질량이 +45% 증가합니다!`
        );
        propsRef.current.onLog(
          `🔋 ${team === 'blue' ? '청팀' : '홍팀'}이 [과충전 스매시]를 장전했습니다!`
        );
        syncAugmentStatus();
      } else if (augId === 'active_ice_field') {
        if (sim.iceFieldUsedThisRound[team]) return;
        clearTargeting();
        sim.iceFieldUsedThisRound[team] = true;
        sim.iceBoostThisTurn = true;

        const enemies = sim.pieces
          .filter((p) => p.team !== team)
          .sort((a, b) => a.frozenTurns - b.frozenTurns)
          .slice(0, 2);

        for (const e of enemies) {
          e.frozenTurns = 1;
          spawnSparks(e.x, e.y, '#38bdf8', 16);
        }
        playSound('freeze', sOn, 1.1);
        propsRef.current.onBattleToast(
          `🧊 혹한의 빙판 발동! 적 알 ${enemies.length}기를 얼리고 마찰을 줄입니다!`
        );
        propsRef.current.onLog(
          `🧊 ${team === 'blue' ? '청팀' : '홍팀'}이 [혹한의 빙판]을 사용했습니다!`
        );
        syncAugmentStatus();
      } else if (augId === 'active_summon_guard') {
        if (sim.summonUsedThisRound[team]) return;
        clearTargeting();
        sim.summonUsedThisRound[team] = true;

        const teamScale = hasAugment(team, 'giant') ? 1.3 : 1.0;
        const massMult = hasAugment(team, 'anchor_weight') ? 1.25 : 1.0;
        const radius = BASE_STONE_RADIUS * teamScale * 1.12;
        const mass = teamScale * teamScale * massMult * 1.3;
        const spot = findClearSpot(
          WORLD_SIZE / 2,
          WORLD_SIZE / 2 + (team === 'blue' ? 40 : -40),
          radius
        );

        const guardian = createPiece(team, spot.x, spot.y, radius, mass, false);
        sim.pieces.push(guardian);
        playSound('shield', sOn, 1.15);
        spawnSparks(spot.x, spot.y, '#c084fc', 24);
        syncAliveCounts();
        propsRef.current.onBattleToast(
          '🔮 수호령 소환! 보드 중앙에 정예 아군 알이 합류했습니다!'
        );
        propsRef.current.onLog(
          `🔮 ${team === 'blue' ? '청팀' : '홍팀'}이 [수호령 소환]을 발동했습니다!`
        );
      } else if (augId === 'active_teleport') {
        if (sim.teleportUsedThisRound[team]) return;
        if (
          sim.targetingMode === 'teleport_pick_stone' ||
          sim.targetingMode === 'teleport_pick_dest'
        ) {
          clearTargeting();
          syncAugmentStatus();
          return;
        }
        sim.isDragging = false;
        sim.selectedPiece = null;
        sim.teleportSourcePiece = null;
        sim.targetingMode = 'teleport_pick_stone';
        propsRef.current.onTargetingChange(
          '✨ 순간이동할 내 알을 클릭하세요. (스킬 버튼을 다시 누르면 취소)'
        );
        syncAugmentStatus();
      } else if (augId === 'active_time_bomb') {
        const hasUnarmed = sim.timeBombs.some(
          (b) => !b.armed && b.team === team
        );
        if (sim.bombCooldown[team] > 0 || hasUnarmed) return;
        if (sim.targetingMode === 'place_bomb') {
          clearTargeting();
          syncAugmentStatus();
          return;
        }
        sim.isDragging = false;
        sim.selectedPiece = null;
        sim.teleportSourcePiece = null;
        sim.targetingMode = 'place_bomb';
        propsRef.current.onTargetingChange(
          '🧨 시한 폭탄을 설치할 보드 위 지점을 클릭하세요. (스킬 버튼을 다시 누르면 취소)'
        );
        syncAugmentStatus();
      }
    };

    const launchPiece = (
      piece: Piece,
      dirX: number,
      dirY: number,
      powerRatio: number
    ) => {
      const sim = simRef.current;
      const { soundOn: sOn } = propsRef.current;
      clearTargeting();

      let speedBonus = hasAugment(piece.team, 'featherweight') ? 1.3 : 1.0;

      if (hasAugment(piece.team, 'double_edge')) {
        const myCount = sim.pieces.filter((p) => p.team === piece.team).length;
        const enemyCount = sim.pieces.filter(
          (p) => p.team !== piece.team
        ).length;
        if (myCount < enemyCount || myCount <= 4) {
          speedBonus *= 1.25;
          spawnSparks(piece.x, piece.y, '#f97316', 12);
          propsRef.current.onBattleToast(
            '💢 광폭화 발동! 발사 속도가 +25% 증가합니다!'
          );
        }
      }

      if (
        hasAugment(piece.team, 'berserk_aura') &&
        sim.lostStonesCount[piece.team] > 0
      ) {
        const stack = Math.min(6, sim.lostStonesCount[piece.team]);
        speedBonus *= 1 + stack * 0.06;
      }

      if (sim.overchargeArmedThisTurn) {
        speedBonus *= 1.45;
        sim.overchargeBoostedPiece = { piece, origMass: piece.mass };
        piece.mass *= 1.45;
        sim.overchargeArmedThisTurn = false;
        spawnSparks(piece.x, piece.y, '#facc15', 18);
        propsRef.current.onBattleToast(
          '🔋 과충전 스매시 발사! 초고속·고질량 돌진!'
        );
      }

      // Arm any placed time bombs on launch
      let armedAnyBomb = false;
      for (const b of sim.timeBombs) {
        if (!b.armed && b.team === piece.team) {
          b.armed = true;
          armedAnyBomb = true;
        }
      }
      if (armedAnyBomb) {
        propsRef.current.onBattleToast(
          '🧨 시한 폭탄 작동 시작! 곧 대폭발이 일어납니다!'
        );
      }

      const maxLaunchSpeed = MAX_LAUNCH_SPEED * speedBonus;
      const speed = Math.max(190, powerRatio * maxLaunchSpeed);

      piece.vx = dirX * speed;
      piece.vy = dirY * speed;

      if (hasAugment(piece.team, 'phantom_dash')) {
        piece.phantomTimer = 0.32;
        piece.vx *= 1.25;
        piece.vy *= 1.25;
        propsRef.current.onBattleToast(
          '👻 유령 돌진 발동! (0.32초간 관통 돌진)'
        );
      }

      // [프리즘] 플라즈마 레일건: 3턴마다 발사 직전 전방 직선 관통 레이저 발사
      if (
        hasAugment(piece.team, 'plasma_rail') &&
        sim.railCooldown[piece.team] === 0
      ) {
        sim.railCooldown[piece.team] = 3;
        syncAugmentStatus();
        const beamLen = 700;
        const x2 = piece.x + dirX * beamLen;
        const y2 = piece.y + dirY * beamLen;
        sim.laserBeams.push({
          x1: piece.x,
          y1: piece.y,
          x2,
          y2,
          life: 0.35,
          maxLife: 0.35,
        });

        let hitCount = 0;
        for (const other of sim.pieces) {
          if (other.team === piece.team) continue;
          const ox = other.x - piece.x;
          const oy = other.y - piece.y;
          const proj = ox * dirX + oy * dirY;
          if (proj > 0 && proj < beamLen) {
            const perp = Math.abs(ox * -dirY + oy * dirX);
            if (perp <= other.radius + 22) {
              other.vx += dirX * 540;
              other.vy += dirY * 540;
              spawnSparks(other.x, other.y, '#67e8f9', 14);
              hitCount++;
            }
          }
        }
        playSound('explosion', sOn, 0.9);
        triggerScreenShake(7, 0.16);
        propsRef.current.onBattleToast(
          hitCount > 0
            ? `🔦 플라즈마 레일건 명중! (${hitCount}기 강타)`
            : '🔦 플라즈마 레일건 발사! (3턴 쿨타임 적용)'
        );
      }

      sim.activeShooterPiece = piece;
      sim.flightTime = 0;
      sim.hitEnemyThisTurn = false;
      sim.enemyHitsThisTurn = 0;
      sim.splitterTriggeredThisTurn = false;
      sim.vortexTriggeredThisTurn = false;
      sim.lightningTriggeredThisTurn = false;
      sim.clusterTriggeredThisTurn = false;
      sim.windStepTriggeredThisTurn = false;
      sim.gravityTriggeredThisTurn = false;
      propsRef.current.phase = 'simulating';
      propsRef.current.onPhaseChange('simulating');
      syncAugmentStatus();
      playSound('launch', sOn, powerRatio);
    };

    const executeAiTurn = () => {
      const sim = simRef.current;
      const { phase: curPhase, difficulty: diff } = propsRef.current;
      if (curPhase !== 'ai_wait') return;

      // AI smart active augment usage before aiming
      if (hasAugment('red', 'active_summon_guard') && !sim.summonUsedThisRound.red) {
        activateInstantOrTargeting('red', 'active_summon_guard');
      } else if (
        hasAugment('red', 'active_ice_field') &&
        !sim.iceFieldUsedThisRound.red &&
        sim.pieces.filter((p) => p.team === 'blue' && p.frozenTurns === 0).length >= 2
      ) {
        activateInstantOrTargeting('red', 'active_ice_field');
      } else if (
        hasAugment('red', 'active_time_bomb') &&
        sim.bombCooldown.red === 0 &&
        !sim.timeBombs.some((b) => !b.armed && b.team === 'red')
      ) {
        const blueTargets = sim.pieces.filter((p) => p.team === 'blue');
        if (blueTargets.length > 0) {
          const target =
            blueTargets[Math.floor(Math.random() * blueTargets.length)];
          sim.bombCooldown.red = 3;
          sim.timeBombs.push({
            x: target.x + (Math.random() - 0.5) * 32,
            y: target.y + (Math.random() - 0.5) * 32,
            team: 'red',
            armed: false,
            timer: 0.7,
            maxTimer: 0.7,
          });
          propsRef.current.onLog('🧨 AI 봇이 [시한 폭탄 투하]를 설치했습니다!');
        }
      } else if (
        hasAugment('red', 'active_overcharge') &&
        sim.overchargeCharges.red > 0 &&
        !sim.overchargeArmedThisTurn &&
        (diff === 'hard' || Math.random() < 0.55)
      ) {
        activateInstantOrTargeting('red', 'active_overcharge');
      }

      const aiPieces = sim.pieces.filter(
        (p) => p.team === 'red' && p.frozenTurns <= 0
      );
      const targetPieces = sim.pieces.filter((p) => p.team === 'blue');

      if (aiPieces.length === 0 || targetPieces.length === 0) return;

      // AI teleport: rescue edge-danger stone if available
      if (
        hasAugment('red', 'active_teleport') &&
        !sim.teleportUsedThisRound.red &&
        diff !== 'easy'
      ) {
        const edgeDanger = aiPieces.find(
          (p) =>
            p.x < BOARD_RECT.x + 65 ||
            p.x > BOARD_RECT.x + BOARD_RECT.w - 65 ||
            p.y < BOARD_RECT.y + 65 ||
            p.y > BOARD_RECT.y + BOARD_RECT.h - 65
        );
        if (edgeDanger) {
          const spot = findClearSpot(
            WORLD_SIZE / 2,
            BOARD_RECT.y + 210,
            edgeDanger.radius
          );
          sim.teleportUsedThisRound.red = true;
          edgeDanger.x = spot.x;
          edgeDanger.y = spot.y;
          spawnSparks(spot.x, spot.y, '#a78bfa', 18);
          playSound('shield', propsRef.current.soundOn);
          propsRef.current.onBattleToast(
            '✨ AI 봇이 전술 순간이동으로 위기 알을 재배치했습니다!'
          );
          syncAugmentStatus();
        }
      }

      let bestShot: {
        shooter: Piece;
        dirX: number;
        dirY: number;
        dist: number;
      } | null = null;
      let bestScore = -Infinity;

      for (const shooter of aiPieces) {
        for (const target of targetPieces) {
          const dx = target.x - shooter.x;
          const dy = target.y - shooter.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 1) continue;

          const dirX = dx / dist;
          const dirY = dy / dist;

          const pushEndX = target.x + dirX * 210;
          const pushEndY = target.y + dirY * 210;
          const edgeProximity = Math.max(
            Math.abs(pushEndX - WORLD_SIZE / 2),
            Math.abs(pushEndY - WORLD_SIZE / 2)
          );

          let friendlyBlock = 0;
          for (const ally of aiPieces) {
            if (ally === shooter) continue;
            const toAllyX = ally.x - shooter.x;
            const toAllyY = ally.y - shooter.y;
            const proj = toAllyX * dirX + toAllyY * dirY;
            if (proj > 0 && proj < dist) {
              const perpDist = Math.abs(toAllyX * -dirY + toAllyY * dirX);
              if (perpDist < shooter.radius + ally.radius + 4) {
                friendlyBlock += 260;
              }
            }
          }

          const score =
            edgeProximity * 1.4 -
            dist * 0.22 -
            friendlyBlock +
            Math.random() * 45;
          if (score > bestScore) {
            bestScore = score;
            bestShot = { shooter, dirX, dirY, dist };
          }
        }
      }

      if (!bestShot) {
        const s = aiPieces[0];
        bestShot = { shooter: s, dirX: 0, dirY: 1, dist: 200 };
      }

      let angleNoise = 0;
      let powerRatio = 0.85;

      if (diff === 'easy') {
        angleNoise = (Math.random() - 0.5) * 0.42;
        powerRatio = 0.55 + Math.random() * 0.3;
      } else if (diff === 'medium') {
        angleNoise = (Math.random() - 0.5) * 0.16;
        powerRatio = 0.72 + Math.random() * 0.22;
      } else {
        angleNoise = (Math.random() - 0.5) * 0.04;
        powerRatio = Math.min(1.0, Math.max(0.66, bestShot.dist / 460));
      }

      const baseAngle = Math.atan2(bestShot.dirY, bestShot.dirX) + angleNoise;
      launchPiece(
        bestShot.shooter,
        Math.cos(baseAngle),
        Math.sin(baseAngle),
        powerRatio
      );
    };

    const beginTurn = (nextTeam: Team) => {
      const sim = simRef.current;

      if (sim.overchargeBoostedPiece) {
        sim.overchargeBoostedPiece.piece.mass =
          sim.overchargeBoostedPiece.origMass;
        sim.overchargeBoostedPiece = null;
      }

      sim.isDragging = false;
      sim.selectedPiece = null;
      sim.activeShooterPiece = null;
      sim.flightTime = 0;
      sim.hitEnemyThisTurn = false;
      sim.enemyHitsThisTurn = 0;
      sim.splitterTriggeredThisTurn = false;
      sim.vortexTriggeredThisTurn = false;
      sim.lightningTriggeredThisTurn = false;
      sim.clusterTriggeredThisTurn = false;
      sim.windStepTriggeredThisTurn = false;
      sim.gravityTriggeredThisTurn = false;
      sim.overchargeArmedThisTurn = false;
      sim.iceBoostThisTurn = false;
      clearTargeting();

      // Tick down 3-turn cooldowns when the team's turn starts
      if (sim.splitterCooldown[nextTeam] > 0) {
        sim.splitterCooldown[nextTeam] = Math.max(
          0,
          sim.splitterCooldown[nextTeam] - 1
        );
      }
      if (sim.meteorCooldown[nextTeam] > 0) {
        sim.meteorCooldown[nextTeam] = Math.max(
          0,
          sim.meteorCooldown[nextTeam] - 1
        );
      }
      if (sim.railCooldown[nextTeam] > 0) {
        sim.railCooldown[nextTeam] = Math.max(
          0,
          sim.railCooldown[nextTeam] - 1
        );
      }
      if (sim.gravityCooldown[nextTeam] > 0) {
        sim.gravityCooldown[nextTeam] = Math.max(
          0,
          sim.gravityCooldown[nextTeam] - 1
        );
      }
      if (sim.bombCooldown[nextTeam] > 0) {
        sim.bombCooldown[nextTeam] = Math.max(
          0,
          sim.bombCooldown[nextTeam] - 1
        );
      }

      const teamPieces = sim.pieces.filter((p) => p.team === nextTeam);
      if (teamPieces.length > 0 && teamPieces.every((p) => p.frozenTurns > 0)) {
        teamPieces.forEach((p) => {
          p.frozenTurns = 0;
        });
        propsRef.current.onBattleToast(
          '❄️ 모든 알이 얼어있어 빙결이 즉시 해제됩니다!'
        );
      }

      propsRef.current.turn = nextTeam;
      propsRef.current.onTurnChange(nextTeam);

      if (propsRef.current.mode === 'cpu' && nextTeam === 'red') {
        propsRef.current.phase = 'ai_wait';
        propsRef.current.onPhaseChange('ai_wait');
        syncAugmentStatus();
        if (sim.aiTimeout !== null) window.clearTimeout(sim.aiTimeout);
        sim.aiTimeout = window.setTimeout(executeAiTurn, 720);
      } else {
        propsRef.current.phase = 'aiming';
        propsRef.current.onPhaseChange('aiming');
        syncAugmentStatus();
      }
    };

    const forceSkipTurn = () => {
      const sim = simRef.current;
      const { phase: curPhase, turn: curTurn } = propsRef.current;
      if (curPhase !== 'aiming') return;

      sim.isDragging = false;
      sim.selectedPiece = null;
      clearTargeting();

      // Refund unused armed overcharge or unarmed bomb if turn timed out
      if (sim.overchargeArmedThisTurn) {
        sim.overchargeArmedThisTurn = false;
        sim.overchargeCharges[curTurn] += 1;
      }
      if (sim.timeBombs.some((b) => !b.armed && b.team === curTurn)) {
        sim.timeBombs = sim.timeBombs.filter(
          (b) => b.armed || b.team !== curTurn
        );
        sim.bombCooldown[curTurn] = 0;
      }

      for (const p of sim.pieces) {
        if (p.team === curTurn && p.frozenTurns > 0) {
          p.frozenTurns = Math.max(0, p.frozenTurns - 1);
        }
      }

      const teamLabel = curTurn === 'blue' ? '청팀 (1P)' : '홍팀 (2P)';
      propsRef.current.onBattleToast(
        `⏱️ ${teamLabel} 턴 시간(20초) 초과! 상대에게 턴이 넘어갑니다.`
      );
      propsRef.current.onLog(
        `⏱️ ${teamLabel}이 제한 시간(20초) 내에 발사하지 않아 턴이 넘어갔습니다.`
      );

      const nextTeam: Team = curTurn === 'blue' ? 'red' : 'blue';
      beginTurn(nextTeam);
    };

    useImperativeHandle(ref, () => ({
      triggerActiveAugment: (augId: string) => {
        const { phase: curPhase, turn: curTurn } = propsRef.current;
        if (curPhase !== 'aiming') return;
        activateInstantOrTargeting(curTurn, augId);
      },
      forceSkipTurn,
      cancelTargeting: () => {
        clearTargeting();
        syncAugmentStatus();
      },
    }));

    // Start round combat whenever combatKey increments
    useEffect(() => {
      if (combatKey === 0) return;
      setupBoardPieces();
      const firstTurn: Team = propsRef.current.round % 2 === 1 ? 'blue' : 'red';
      beginTurn(firstTurn);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [combatKey]);

    // Reset idle preview pieces when resetKey increments
    useEffect(() => {
      setupBoardPieces();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resetKey]);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = WORLD_SIZE;
      canvas.height = WORLD_SIZE;

      let rafId = 0;
      let lastTimestamp = 0;

      const handleCollisionAugments = (
        a: Piece,
        b: Piece,
        nx: number,
        ny: number,
        impactSpeed: number,
        hitX: number,
        hitY: number
      ) => {
        const sim = simRef.current;
        const shooter = sim.activeShooterPiece;
        const { soundOn: sOn } = propsRef.current;

        if (
          shooter &&
          !sim.splitterTriggeredThisTurn &&
          (a === shooter || b === shooter)
        ) {
          if (
            hasAugment(shooter.team, 'splitter') &&
            sim.splitterCooldown[shooter.team] === 0
          ) {
            sim.splitterTriggeredThisTurn = true;
            sim.splitterCooldown[shooter.team] = 3;
            const perpX = -ny;
            const perpY = nx;
            const clone = createPiece(
              shooter.team,
              shooter.x + perpX * (shooter.radius + 14),
              shooter.y + perpY * (shooter.radius + 14),
              12,
              0.55,
              true
            );
            clone.vx = shooter.vx * 0.75 + perpX * 320;
            clone.vy = shooter.vy * 0.75 + perpY * 320;
            sim.pieces.push(clone);
            syncAliveCounts();
            spawnSparks(clone.x, clone.y, '#e879f9', 14);
            propsRef.current.onBattleToast(
              '🧬 분열탄 발동! 분신 알 사출! (3턴 쿨타임 적용)'
            );
          }
        }

        if (a.team !== b.team) {
          if (shooter && (a === shooter || b === shooter)) {
            if (
              hasAugment(shooter.team, 'chain_push') &&
              sim.enemyHitsThisTurn >= 1
            ) {
              propsRef.current.onBattleToast(
                `🎳 연쇄 강타 ${sim.enemyHitsThisTurn + 1}연타! 반발력이 급증합니다!`
              );
            }
            sim.hitEnemyThisTurn = true;
            sim.enemyHitsThisTurn += 1;
          }

          const pairs: [Piece, Piece][] = [
            [a, b],
            [b, a],
          ];
          for (const [attacker, victim] of pairs) {
            if (
              hasAugment(attacker.team, 'frost_nova') &&
              victim.frozenTurns === 0
            ) {
              victim.frozenTurns = 1;
              playSound('freeze', sOn);
              spawnSparks(victim.x, victim.y, '#38bdf8', 14);
              propsRef.current.onBattleToast(
                '❄️ 빙결 파동! 상대 알이 1턴 동안 얼어붙었습니다!'
              );
            }

            if (
              hasAugment(attacker.team, 'chain_explosion') &&
              impactSpeed > 320
            ) {
              playSound('explosion', sOn);
              triggerScreenShake(11, 0.28);
              sim.shockwaves.push({
                x: hitX,
                y: hitY,
                radius: 15,
                maxRadius: 170,
                speed: 540,
                life: 0.32,
                color: '#fb7185',
              });
              spawnSparks(hitX, hitY, '#fb923c', 22);

              for (const p of sim.pieces) {
                if (p === attacker) continue;
                const ex = p.x - hitX;
                const ey = p.y - hitY;
                const edist = Math.hypot(ex, ey);
                if (edist > 1 && edist < 170) {
                  const blast = (1 - edist / 170) * 600;
                  p.vx += (ex / edist) * blast;
                  p.vy += (ey / edist) * blast;
                }
              }
              propsRef.current.onBattleToast(
                '🔥 연쇄 폭발 발동! 주변 알들이 튕겨 나갑니다!'
              );
            }

            // [골드] 회오리 강타
            if (
              attacker === shooter &&
              !sim.vortexTriggeredThisTurn &&
              hasAugment(attacker.team, 'vortex_hit')
            ) {
              sim.vortexTriggeredThisTurn = true;
              sim.shockwaves.push({
                x: hitX,
                y: hitY,
                radius: 12,
                maxRadius: 150,
                speed: 450,
                life: 0.3,
                color: '#2dd4bf',
              });
              for (const p of sim.pieces) {
                if (p === attacker || p === victim) continue;
                const vx = p.x - hitX;
                const vy = p.y - hitY;
                const vdist = Math.hypot(vx, vy);
                if (vdist > 1 && vdist < 150) {
                  const falloff = 1 - vdist / 150;
                  const tangX = -vy / vdist;
                  const tangY = vx / vdist;
                  const radX = vx / vdist;
                  const radY = vy / vdist;
                  p.vx += (tangX * 320 + radX * 220) * falloff;
                  p.vy += (tangY * 320 + radY * 220) * falloff;
                }
              }
              spawnSparks(hitX, hitY, '#5eead4', 16);
              propsRef.current.onBattleToast(
                '🌪️ 회오리 강타! 주변 알들이 소용돌이에 휘말립니다!'
              );
            }

            // [프리즘] 중력 역전: 3턴마다 적과 충돌 시 모든 적 알을 가장자리로 밀어냄
            if (
              attacker === shooter &&
              !sim.gravityTriggeredThisTurn &&
              hasAugment(attacker.team, 'gravity_pulse') &&
              sim.gravityCooldown[attacker.team] === 0
            ) {
              sim.gravityTriggeredThisTurn = true;
              sim.gravityCooldown[attacker.team] = 3;
              syncAugmentStatus();
              const cx = WORLD_SIZE / 2;
              const cy = WORLD_SIZE / 2;
              sim.shockwaves.push({
                x: cx,
                y: cy,
                radius: 30,
                maxRadius: 340,
                speed: 780,
                life: 0.38,
                color: '#c084fc',
              });
              for (const p of sim.pieces) {
                if (p.team === attacker.team) continue;
                const ox = p.x - cx;
                const oy = p.y - cy;
                const od = Math.hypot(ox, oy);
                const pushX = od > 1 ? ox / od : nx;
                const pushY = od > 1 ? oy / od : ny;
                p.vx += pushX * 245;
                p.vy += pushY * 245;
                spawnSparks(p.x, p.y, '#c084fc', 10);
              }
              playSound('shield', sOn, 0.9);
              triggerScreenShake(9, 0.2);
              propsRef.current.onBattleToast(
                '🪐 중력 역전! 모든 적 알이 보드 가장자리로 밀려납니다! (3턴 쿨타임)'
              );
            }

            // [프리즘] 연쇄 번개
            if (
              attacker === shooter &&
              !sim.lightningTriggeredThisTurn &&
              hasAugment(attacker.team, 'lightning_chain')
            ) {
              const nearbyEnemies = sim.pieces
                .filter((p) => p.team === victim.team && p !== victim)
                .map((p) => ({
                  piece: p,
                  dist: Math.hypot(p.x - victim.x, p.y - victim.y),
                }))
                .filter((item) => item.dist < 260)
                .sort((u, v) => u.dist - v.dist)
                .slice(0, 2);

              if (nearbyEnemies.length > 0) {
                sim.lightningTriggeredThisTurn = true;
                playSound('freeze', sOn, 1.1);
                let prevX = victim.x;
                let prevY = victim.y;

                for (const target of nearbyEnemies) {
                  const tp = target.piece;
                  const dxL = tp.x - prevX;
                  const dyL = tp.y - prevY;
                  const dL = Math.max(1, Math.hypot(dxL, dyL));
                  const midX = (prevX + tp.x) / 2 + (Math.random() - 0.5) * 34;
                  const midY = (prevY + tp.y) / 2 + (Math.random() - 0.5) * 34;

                  sim.lightnings.push({
                    points: [
                      { x: prevX, y: prevY },
                      { x: midX, y: midY },
                      { x: tp.x, y: tp.y },
                    ],
                    life: 0.28,
                    maxLife: 0.28,
                  });

                  tp.vx += (dxL / dL) * 410;
                  tp.vy += (dyL / dL) * 410;
                  spawnSparks(tp.x, tp.y, '#38bdf8', 12);
                  prevX = tp.x;
                  prevY = tp.y;
                }
                propsRef.current.onBattleToast(
                  `⚡ 연쇄 번개! 적 알 ${nearbyEnemies.length}기에게 전격이 전이되었습니다!`
                );
              }
            }

            // [골드] 파편 탄환
            if (
              attacker === shooter &&
              !sim.clusterTriggeredThisTurn &&
              impactSpeed > 260 &&
              hasAugment(attacker.team, 'cluster_bomb')
            ) {
              sim.clusterTriggeredThisTurn = true;
              const baseAngle = Math.atan2(ny, nx);
              for (let k = 0; k < 3; k++) {
                const angle = baseAngle + ((k - 1) * Math.PI * 2) / 3 + 0.35;
                sim.clusterOrbs.push({
                  x: hitX,
                  y: hitY,
                  vx: Math.cos(angle) * 440,
                  vy: Math.sin(angle) * 440,
                  team: attacker.team,
                  life: 0.32,
                  hitIds: [victim.id],
                });
              }
              spawnSparks(hitX, hitY, '#fbbf24', 14);
              propsRef.current.onBattleToast(
                '💣 파편 탄환 발동! 3갈래 에너지 파편이 사방으로 퍼집니다!'
              );
            }
          }
        }
      };

      const checkBoardFallOff = () => {
        const sim = simRef.current;
        const { soundOn: sOn } = propsRef.current;
        const left = BOARD_RECT.x;
        const right = BOARD_RECT.x + BOARD_RECT.w;
        const top = BOARD_RECT.y;
        const bottom = BOARD_RECT.y + BOARD_RECT.h;

        for (let i = sim.pieces.length - 1; i >= 0; i--) {
          const p = sim.pieces[i];
          if (p.x < left || p.x > right || p.y < top || p.y > bottom) {
            // [실버] 아슬아슬 생존: 느린 속도(220 이하)로 벗어날 때 경계선 안에서 멈춤
            const speed = Math.hypot(p.vx, p.vy);
            if (
              hasAugment(p.team, 'edge_guard') &&
              !p.isClone &&
              speed <= 220
            ) {
              p.x = Math.min(
                right - p.radius * 0.45,
                Math.max(left + p.radius * 0.45, p.x)
              );
              p.y = Math.min(
                bottom - p.radius * 0.45,
                Math.max(top + p.radius * 0.45, p.y)
              );
              p.vx = 0;
              p.vy = 0;
              playSound('clack', sOn, 0.65);
              spawnSparks(p.x, p.y, '#34d399', 12);
              propsRef.current.onBattleToast(
                '🛟 아슬아슬 생존! 경계선 안쪽에서 극적으로 멈췄습니다!'
              );
              continue;
            }

            // [골드] 도탄 벽
            if (
              hasAugment(p.team, 'ricochet') &&
              sim.ricochetCharges[p.team] > 0 &&
              !p.isClone
            ) {
              sim.ricochetCharges[p.team] -= 1;
              if (p.x < left) {
                p.x = left + 4;
                p.vx = Math.abs(p.vx) * 0.85 + 90;
              } else if (p.x > right) {
                p.x = right - 4;
                p.vx = -Math.abs(p.vx) * 0.85 - 90;
              }
              if (p.y < top) {
                p.y = top + 4;
                p.vy = Math.abs(p.vy) * 0.85 + 90;
              } else if (p.y > bottom) {
                p.y = bottom - 4;
                p.vy = -Math.abs(p.vy) * 0.85 - 90;
              }
              playSound('clack', sOn, 1.1);
              spawnSparks(p.x, p.y, '#22d3ee', 14);
              syncAugmentStatus();
              propsRef.current.onBattleToast(
                `🧱 도탄 벽 발동! (남은 횟수 ${sim.ricochetCharges[p.team]}회)`
              );
              continue;
            }

            if (
              hasAugment(p.team, 'aegis_shield') &&
              !sim.shieldUsedThisRound[p.team] &&
              !p.isClone
            ) {
              sim.shieldUsedThisRound[p.team] = true;
              p.x = WORLD_SIZE / 2 + (Math.random() - 0.5) * 44;
              p.y = WORLD_SIZE / 2 + (Math.random() - 0.5) * 44;
              p.vx = 0;
              p.vy = 0;
              playSound('shield', sOn);
              spawnSparks(p.x, p.y, '#fbbf24', 20);
              syncAugmentStatus();
              propsRef.current.onBattleToast(
                '🛡️ 수호 방패 발동! 장외 위기에서 중앙으로 귀환했습니다!'
              );
              propsRef.current.onLog(
                `🛡️ ${
                  p.team === 'blue' ? '청팀' : '홍팀'
                }의 수호 방패가 장외를 방어했습니다!`
              );
              continue;
            }

            // [프리즘] 초신성 폭발
            if (hasAugment(p.team, 'supernova') && !p.isClone) {
              const bx = Math.min(right, Math.max(left, p.x));
              const by = Math.min(bottom, Math.max(top, p.y));
              playSound('explosion', sOn, 1.2);
              triggerScreenShake(12, 0.28);
              sim.shockwaves.push({
                x: bx,
                y: by,
                radius: 16,
                maxRadius: 200,
                speed: 580,
                life: 0.34,
                color: '#f472b6',
              });
              spawnSparks(bx, by, '#fbbf24', 26);

              for (const other of sim.pieces) {
                if (other === p || other.team === p.team) continue;
                const dx = other.x - bx;
                const dy = other.y - by;
                const dist = Math.hypot(dx, dy);
                if (dist > 1 && dist < 200) {
                  const force = (1 - dist / 200) * 720;
                  other.vx += (dx / dist) * force;
                  other.vy += (dy / dist) * force;
                }
              }
              propsRef.current.onBattleToast(
                '🌟 초신성 폭발! 탈락한 알이 주변 적을 함께 날려버립니다!'
              );
            }

            if (!p.isClone) {
              sim.lostStonesCount[p.team] += 1;
            }

            sim.pieces.splice(i, 1);
            sim.fallingPieces.push({
              x: p.x,
              y: p.y,
              vx: p.vx,
              vy: p.vy,
              radius: p.radius,
              team: p.team,
              scale: 1.0,
              alpha: 1.0,
            });
            playSound('fall', sOn);
            syncAliveCounts();
          }
        }
      };

      const onAllPiecesStopped = () => {
        const sim = simRef.current;
        const { soundOn: sOn } = propsRef.current;
        const shooter = sim.activeShooterPiece;

        if (shooter && sim.pieces.includes(shooter)) {
          // [골드] 질풍 가속
          if (
            !sim.hitEnemyThisTurn &&
            !sim.windStepTriggeredThisTurn &&
            hasAugment(shooter.team, 'wind_step')
          ) {
            let closestEnemy: Piece | null = null;
            let minDist = 250;
            for (const other of sim.pieces) {
              if (other.team === shooter.team) continue;
              const d = Math.hypot(other.x - shooter.x, other.y - shooter.y);
              if (d < minDist) {
                minDist = d;
                closestEnemy = other;
              }
            }
            if (closestEnemy) {
              sim.windStepTriggeredThisTurn = true;
              const dx = closestEnemy.x - shooter.x;
              const dy = closestEnemy.y - shooter.y;
              const d = Math.max(1, Math.hypot(dx, dy));
              shooter.vx = (dx / d) * 520;
              shooter.vy = (dy / d) * 520;
              playSound('launch', sOn, 0.7);
              spawnSparks(shooter.x, shooter.y, '#a7f3d0', 14);
              propsRef.current.onBattleToast(
                '💨 질풍 가속! 가까운 적을 향해 2차 돌진합니다!'
              );
              return;
            }
          }

          sim.activeShooterPiece = null;

          if (hasAugment(shooter.team, 'shockwave')) {
            playSound('explosion', sOn);
            triggerScreenShake(8, 0.2);
            sim.shockwaves.push({
              x: shooter.x,
              y: shooter.y,
              radius: shooter.radius,
              maxRadius: 175,
              speed: 480,
              life: 0.34,
              color: '#fbbf24',
            });
            let pushedAny = false;
            for (const other of sim.pieces) {
              if (other.team === shooter.team) continue;
              const dx = other.x - shooter.x;
              const dy = other.y - shooter.y;
              const dist = Math.hypot(dx, dy);
              if (dist > 1 && dist < 175) {
                const force = (1 - dist / 175) * 530;
                other.vx += (dx / dist) * force;
                other.vy += (dy / dist) * force;
                pushedAny = true;
              }
            }
            if (pushedAny) {
              propsRef.current.onBattleToast(
                '💥 충격파 방출! 주변 적 알을 밀어냅니다!'
              );
              return;
            }
          }

          if (hasAugment(shooter.team, 'black_hole')) {
            sim.blackHoles.push({
              x: shooter.x,
              y: shooter.y,
              ownerPiece: shooter,
              life: 1.45,
              angle: 0,
            });
            playSound('shield', sOn);
            propsRef.current.onBattleToast(
              '🌀 블랙홀 생성! 주변 알들을 끌어당깁니다!'
            );
            return;
          }

          if (
            hasAugment(shooter.team, 'meteor_strike') &&
            sim.meteorCooldown[shooter.team] === 0
          ) {
            sim.meteorCooldown[shooter.team] = 3;
            syncAugmentStatus();
            sim.meteors.push({
              x: shooter.x,
              y: shooter.y,
              team: shooter.team,
              timer: 0.45,
              maxTimer: 0.45,
            });
            propsRef.current.onBattleToast(
              '☄️ 메테오 강하 예고! 곧 강력한 운석이 떨어집니다!'
            );
            return;
          }
        }

        const blueCount = sim.pieces.filter((p) => p.team === 'blue').length;
        const redCount = sim.pieces.filter((p) => p.team === 'red').length;

        if (blueCount === 0 || redCount === 0) {
          propsRef.current.onRoundFinish(blueCount > 0 ? 'blue' : 'red');
          return;
        }

        for (const p of sim.pieces) {
          if (p.team === propsRef.current.turn && p.frozenTurns > 0) {
            p.frozenTurns = Math.max(0, p.frozenTurns - 1);
          }
        }

        const nextTeam: Team =
          propsRef.current.turn === 'blue' ? 'red' : 'blue';
        beginTurn(nextTeam);
      };

      const updatePhysics = (dt: number) => {
        const sim = simRef.current;
        const { soundOn: sOn } = propsRef.current;

        if (sim.shakeTime > 0) {
          sim.shakeTime = Math.max(0, sim.shakeTime - dt);
          if (sim.shakeTime === 0) sim.shakeIntensity = 0;
        }

        for (let i = sim.particles.length - 1; i >= 0; i--) {
          const pt = sim.particles[i];
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vx *= 0.94;
          pt.vy *= 0.94;
          pt.life -= dt;
          if (pt.life <= 0) sim.particles.splice(i, 1);
        }

        for (let i = sim.shockwaves.length - 1; i >= 0; i--) {
          const sw = sim.shockwaves[i];
          sw.radius += sw.speed * dt;
          sw.life -= dt;
          if (sw.life <= 0) sim.shockwaves.splice(i, 1);
        }

        for (let i = sim.fallingPieces.length - 1; i >= 0; i--) {
          const fp = sim.fallingPieces[i];
          fp.x += fp.vx * dt * 0.45;
          fp.y += fp.vy * dt * 0.45;
          fp.scale -= dt * 1.8;
          fp.alpha -= dt * 1.8;
          if (fp.scale <= 0.1 || fp.alpha <= 0) {
            sim.fallingPieces.splice(i, 1);
          }
        }

        for (let i = sim.lightnings.length - 1; i >= 0; i--) {
          sim.lightnings[i].life -= dt;
          if (sim.lightnings[i].life <= 0) {
            sim.lightnings.splice(i, 1);
          }
        }

        for (let i = sim.laserBeams.length - 1; i >= 0; i--) {
          sim.laserBeams[i].life -= dt;
          if (sim.laserBeams[i].life <= 0) {
            sim.laserBeams.splice(i, 1);
          }
        }

        if (propsRef.current.phase !== 'simulating') return;

        if (sim.activeShooterPiece) {
          sim.flightTime += dt;
        }

        // Active Time Bombs countdown & detonation
        for (let i = sim.timeBombs.length - 1; i >= 0; i--) {
          const b = sim.timeBombs[i];
          if (!b.armed) continue;
          b.timer -= dt;
          if (b.timer <= 0) {
            playSound('explosion', sOn, 1.35);
            triggerScreenShake(15, 0.35);
            sim.shockwaves.push({
              x: b.x,
              y: b.y,
              radius: 16,
              maxRadius: 215,
              speed: 650,
              life: 0.36,
              color: '#ef4444',
            });
            spawnSparks(b.x, b.y, '#fca5a5', 32);

            for (const p of sim.pieces) {
              if (p.team === b.team) continue;
              const dx = p.x - b.x;
              const dy = p.y - b.y;
              const dist = Math.hypot(dx, dy);
              if (dist > 1 && dist < 215) {
                const force = (1 - dist / 215) * 820;
                p.vx += (dx / dist) * force;
                p.vy += (dy / dist) * force;
              }
            }
            sim.timeBombs.splice(i, 1);
            propsRef.current.onBattleToast('🧨 시한 폭탄 대폭발!');
          }
        }

        // Cluster bomb fragments update & enemy knockback
        for (let i = sim.clusterOrbs.length - 1; i >= 0; i--) {
          const orb = sim.clusterOrbs[i];
          orb.x += orb.vx * dt;
          orb.y += orb.vy * dt;
          orb.life -= dt;

          for (const p of sim.pieces) {
            if (p.team === orb.team || orb.hitIds.includes(p.id)) continue;
            const dist = Math.hypot(p.x - orb.x, p.y - orb.y);
            if (dist < p.radius + 9) {
              orb.hitIds.push(p.id);
              const speed = Math.max(1, Math.hypot(orb.vx, orb.vy));
              p.vx += (orb.vx / speed) * 330;
              p.vy += (orb.vy / speed) * 330;
              playSound('clack', sOn, 0.7);
              spawnSparks(p.x, p.y, '#fbbf24', 10);
            }
          }

          if (orb.life <= 0) {
            sim.clusterOrbs.splice(i, 1);
          }
        }

        // Meteor strike countdown & detonation
        for (let i = sim.meteors.length - 1; i >= 0; i--) {
          const m = sim.meteors[i];
          m.timer -= dt;
          if (m.timer <= 0) {
            playSound('explosion', sOn, 1.3);
            triggerScreenShake(14, 0.34);
            sim.shockwaves.push({
              x: m.x,
              y: m.y,
              radius: 18,
              maxRadius: 215,
              speed: 620,
              life: 0.36,
              color: '#f97316',
            });
            spawnSparks(m.x, m.y, '#fb923c', 30);

            for (const p of sim.pieces) {
              if (p.team === m.team) continue;
              const dx = p.x - m.x;
              const dy = p.y - m.y;
              const dist = Math.hypot(dx, dy);
              if (dist > 1 && dist < 215) {
                const force = (1 - dist / 215) * 760;
                p.vx += (dx / dist) * force;
                p.vy += (dy / dist) * force;
              }
            }
            sim.meteors.splice(i, 1);
          }
        }

        const subSteps = 4;
        const subDt = dt / subSteps;

        for (let step = 0; step < subSteps; step++) {
          // 1. Black holes
          for (let b = sim.blackHoles.length - 1; b >= 0; b--) {
            const bh = sim.blackHoles[b];
            bh.life -= subDt;
            bh.angle += subDt * 6;

            for (const p of sim.pieces) {
              if (p === bh.ownerPiece) continue;
              const dx = bh.x - p.x;
              const dy = bh.y - p.y;
              const dist = Math.hypot(dx, dy);
              if (dist > 8 && dist < 230) {
                const pull = (1 - dist / 230) * 1450;
                p.vx += (dx / dist) * pull * subDt;
                p.vy += (dy / dist) * pull * subDt;
              }
            }

            if (bh.life <= 0) {
              sim.blackHoles.splice(b, 1);
            }
          }

          // 2. Movement, magnetism & wood friction
          for (const p of sim.pieces) {
            if (p.phantomTimer > 0) {
              p.phantomTimer = Math.max(0, p.phantomTimer - subDt);
            }

            const speed = Math.hypot(p.vx, p.vy);

            if (speed > 140 && hasAugment(p.team, 'magnetism')) {
              for (const other of sim.pieces) {
                if (other.team === p.team) continue;
                const dx = p.x - other.x;
                const dy = p.y - other.y;
                const dist = Math.hypot(dx, dy);
                if (dist > p.radius + other.radius && dist < 145) {
                  const pullForce = 680 * (1 - dist / 145);
                  other.vx += (dx / dist) * pullForce * subDt;
                  other.vy += (dy / dist) * pullForce * subDt;
                }
              }
            }

            p.x += p.vx * subDt;
            p.y += p.vy * subDt;

            let damping = BASE_DAMPING;
            if (hasAugment(p.team, 'featherweight')) {
              damping = FEATHERWEIGHT_DAMPING;
            }
            if (sim.iceBoostThisTurn && p === sim.activeShooterPiece) {
              damping = FEATHERWEIGHT_DAMPING;
            }
            if (p.frozenTurns > 0) damping = FROZEN_DAMPING;

            const frameDamping = Math.pow(damping, subDt * 60);
            p.vx *= frameDamping;
            p.vy *= frameDamping;

            const currentSpeed = Math.hypot(p.vx, p.vy);
            let linearFrictionRate =
              p.frozenTurns > 0 ? FROZEN_LINEAR_FRICTION : LINEAR_FRICTION;

            if (
              hasAugment(p.team, 'anchor_weight') &&
              p !== sim.activeShooterPiece
            ) {
              linearFrictionRate *= 1.35;
            }
            if (sim.iceBoostThisTurn && p === sim.activeShooterPiece) {
              linearFrictionRate *= 0.55;
            }

            const linearDecel = linearFrictionRate * subDt;

            if (
              currentSpeed <= linearDecel ||
              currentSpeed < STOP_SPEED_THRESHOLD
            ) {
              p.vx = 0;
              p.vy = 0;
            } else {
              const scale = (currentSpeed - linearDecel) / currentSpeed;
              p.vx *= scale;
              p.vy *= scale;
            }
          }

          // 3. Circle rigid-body collisions
          for (let i = 0; i < sim.pieces.length; i++) {
            for (let j = i + 1; j < sim.pieces.length; j++) {
              const a = sim.pieces[i];
              const b = sim.pieces[j];

              if (a.phantomTimer > 0 || b.phantomTimer > 0) continue;

              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const dist = Math.hypot(dx, dy);
              const minDist = a.radius + b.radius;

              if (dist < minDist && dist > 0.0001) {
                const nx = dx / dist;
                const ny = dy / dist;

                const overlap = minDist - dist;
                const totalMass = a.mass + b.mass;
                a.x -= nx * overlap * (b.mass / totalMass);
                a.y -= ny * overlap * (b.mass / totalMass);
                b.x += nx * overlap * (a.mass / totalMass);
                b.y += ny * overlap * (a.mass / totalMass);

                const rvx = b.vx - a.vx;
                const rvy = b.vy - a.vy;
                const velAlongNormal = rvx * nx + rvy * ny;

                if (velAlongNormal < 0) {
                  let restitution = BASE_RESTITUTION;
                  if (
                    hasAugment(a.team, 'super_bounce') ||
                    hasAugment(b.team, 'super_bounce')
                  ) {
                    restitution = Math.min(1.14, restitution * 1.35);
                  }
                  if (
                    a.team !== b.team &&
                    sim.activeShooterPiece &&
                    (a === sim.activeShooterPiece ||
                      b === sim.activeShooterPiece) &&
                    sim.flightTime >= 0.18 &&
                    hasAugment(sim.activeShooterPiece.team, 'long_shot')
                  ) {
                    restitution = Math.min(1.22, restitution * 1.35);
                  }
                  // [골드] 연쇄 강타: 한 턴에 적과 2회 이상 연속 충돌 시 반발력 +25%씩 추가 상승
                  if (
                    a.team !== b.team &&
                    sim.activeShooterPiece &&
                    (a === sim.activeShooterPiece ||
                      b === sim.activeShooterPiece) &&
                    hasAugment(sim.activeShooterPiece.team, 'chain_push') &&
                    sim.enemyHitsThisTurn >= 1
                  ) {
                    const stacks = Math.min(3, sim.enemyHitsThisTurn);
                    restitution = Math.min(
                      1.45,
                      restitution * (1 + stacks * 0.25)
                    );
                  }

                  let effMassA = a.mass;
                  let effMassB = b.mass;
                  if (a.team !== b.team) {
                    if (
                      hasAugment(a.team, 'heavy_armor') &&
                      a !== sim.activeShooterPiece
                    ) {
                      effMassA *= 1.45;
                    }
                    if (
                      hasAugment(b.team, 'heavy_armor') &&
                      b !== sim.activeShooterPiece
                    ) {
                      effMassB *= 1.45;
                    }
                    if (hasAugment(a.team, 'twin_guard')) {
                      const hasAllyNear = sim.pieces.some(
                        (p) =>
                          p !== a &&
                          p.team === a.team &&
                          Math.hypot(p.x - a.x, p.y - a.y) < 75
                      );
                      if (hasAllyNear) effMassA *= 1.28;
                    }
                    if (hasAugment(b.team, 'twin_guard')) {
                      const hasAllyNear = sim.pieces.some(
                        (p) =>
                          p !== b &&
                          p.team === b.team &&
                          Math.hypot(p.x - b.x, p.y - b.y) < 75
                      );
                      if (hasAllyNear) effMassB *= 1.28;
                    }
                  }

                  const impulse =
                    (-(1 + restitution) * velAlongNormal) /
                    (1 / effMassA + 1 / effMassB);
                  a.vx -= (impulse / effMassA) * nx;
                  a.vy -= (impulse / effMassA) * ny;
                  b.vx += (impulse / effMassB) * nx;
                  b.vy += (impulse / effMassB) * ny;

                  const impactSpeed = Math.abs(velAlongNormal);
                  const hitX = (a.x + b.x) / 2;
                  const hitY = (a.y + b.y) / 2;

                  playSound(
                    'clack',
                    sOn,
                    Math.min(1.5, impactSpeed / 500)
                  );
                  spawnSparks(
                    hitX,
                    hitY,
                    '#fde047',
                    Math.min(14, Math.floor(impactSpeed / 65) + 4)
                  );

                  if (impactSpeed > 420) {
                    triggerScreenShake(Math.min(10, impactSpeed / 90), 0.16);
                  }

                  handleCollisionAugments(
                    a,
                    b,
                    nx,
                    ny,
                    impactSpeed,
                    hitX,
                    hitY
                  );
                }
              }
            }
          }

          // 4. Out-of-bounds fall off
          checkBoardFallOff();
        }

        // 5. Turn completion check
        const anyMoving = sim.pieces.some(
          (p) => Math.hypot(p.vx, p.vy) > 0.5
        );
        const anyArmedBombs = sim.timeBombs.some((b) => b.armed);
        if (
          !anyMoving &&
          !anyArmedBombs &&
          sim.blackHoles.length === 0 &&
          sim.meteors.length === 0 &&
          sim.clusterOrbs.length === 0
        ) {
          onAllPiecesStopped();
        }
      };

      const drawAlkkagiPiece = (
        x: number,
        y: number,
        radius: number,
        team: Team,
        alpha: number,
        hasShield: boolean,
        isFrozen: boolean,
        isClone: boolean
      ) => {
        ctx.save();
        ctx.globalAlpha = alpha;

        ctx.fillStyle = 'rgba(20, 10, 2, 0.42)';
        ctx.beginPath();
        ctx.arc(x + 2, y + 4, radius, 0, Math.PI * 2);
        ctx.fill();

        const grad = ctx.createRadialGradient(
          x - radius * 0.32,
          y - radius * 0.32,
          radius * 0.1,
          x,
          y,
          radius
        );

        if (team === 'blue') {
          grad.addColorStop(0, '#93c5fd');
          grad.addColorStop(0.35, '#2563eb');
          grad.addColorStop(1, '#1e3a8a');
        } else {
          grad.addColorStop(0, '#fda4af');
          grad.addColorStop(0.35, '#e11d48');
          grad.addColorStop(1, '#881337');
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isClone ? '#e879f9' : 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = isClone ? 2 : 1.2;
        ctx.stroke();

        if (hasShield) {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(x, y, radius + 3.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        if (isFrozen) {
          ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
          ctx.beginPath();
          ctx.arc(x, y, radius + 1, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        ctx.restore();
      };

      const drawAimingGuide = (
        piece: Piece,
        dragPos: { x: number; y: number }
      ) => {
        const pullX = piece.x - dragPos.x;
        const pullY = piece.y - dragPos.y;
        const pullDist = Math.hypot(pullX, pullY);
        if (pullDist < 8) return;

        const powerRatio = Math.min(1, pullDist / MAX_PULL_DIST);
        const dirX = pullX / pullDist;
        const dirY = pullY / pullDist;

        const hasSniper = hasAugment(piece.team, 'sniper_sight');
        const guideLen = (140 + powerRatio * 180) * (hasSniper ? 2.0 : 1.0);

        ctx.save();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(piece.x, piece.y);
        ctx.lineTo(
          piece.x - dirX * Math.min(pullDist, MAX_PULL_DIST),
          piece.y - dirY * Math.min(pullDist, MAX_PULL_DIST)
        );
        ctx.stroke();

        let endX = piece.x + dirX * guideLen;
        let endY = piece.y + dirY * guideLen;
        let hitTarget: Piece | null = null;
        let hitDist = guideLen;

        if (hasSniper) {
          for (const other of simRef.current.pieces) {
            if (other === piece) continue;
            const ox = other.x - piece.x;
            const oy = other.y - piece.y;
            const proj = ox * dirX + oy * dirY;
            if (proj <= 0) continue;
            const perpSq = ox * ox + oy * oy - proj * proj;
            const combinedR = piece.radius + other.radius;
            if (perpSq < combinedR * combinedR) {
              const hitT = proj - Math.sqrt(combinedR * combinedR - perpSq);
              if (hitT > 0 && hitT < hitDist) {
                hitDist = hitT;
                hitTarget = other;
              }
            }
          }
          if (hitTarget) {
            endX = piece.x + dirX * hitDist;
            endY = piece.y + dirY * hitDist;
          }
        }

        const lineGrad = ctx.createLinearGradient(piece.x, piece.y, endX, endY);
        lineGrad.addColorStop(0, powerRatio > 0.8 ? '#f43f5e' : '#fbbf24');
        lineGrad.addColorStop(1, 'rgba(255, 255, 255, 0.1)');

        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = hasSniper ? 3.5 : 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(piece.x, piece.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        ctx.setLineDash([]);

        if (hasSniper && hitTarget) {
          const nx = hitTarget.x - endX;
          const ny = hitTarget.y - endY;
          const nLen = Math.hypot(nx, ny);
          if (nLen > 0.001) {
            const unx = nx / nLen;
            const uny = ny / nLen;

            ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(endX, endY, piece.radius, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.moveTo(hitTarget.x, hitTarget.y);
            ctx.lineTo(hitTarget.x + unx * 130, hitTarget.y + uny * 130);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }

        ctx.strokeStyle = powerRatio > 0.8 ? '#f43f5e' : '#34d399';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(
          piece.x,
          piece.y,
          piece.radius + 7,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * powerRatio
        );
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          `${Math.round(powerRatio * 100)}%`,
          piece.x,
          piece.y - piece.radius - 14
        );

        ctx.restore();
      };

      const renderScene = () => {
        const sim = simRef.current;
        const { phase: curPhase, turn: curTurn } = propsRef.current;

        ctx.save();

        if (sim.shakeTime > 0) {
          const sx = (Math.random() - 0.5) * sim.shakeIntensity * 2;
          const sy = (Math.random() - 0.5) * sim.shakeIntensity * 2;
          ctx.translate(sx, sy);
        }

        // 1. Abyss background
        ctx.fillStyle = '#0c0914';
        ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

        ctx.strokeStyle = 'rgba(244, 63, 94, 0.25)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.strokeRect(
          BOARD_RECT.x - 10,
          BOARD_RECT.y - 10,
          BOARD_RECT.w + 20,
          BOARD_RECT.h + 20
        );
        ctx.setLineDash([]);

        // 2. Wooden Go board with 3D edge thickness
        ctx.fillStyle = '#5c3a18';
        ctx.beginPath();
        ctx.roundRect(
          BOARD_RECT.x,
          BOARD_RECT.y + 10,
          BOARD_RECT.w,
          BOARD_RECT.h,
          16
        );
        ctx.fill();

        const woodGrad = ctx.createLinearGradient(
          BOARD_RECT.x,
          BOARD_RECT.y,
          BOARD_RECT.x + BOARD_RECT.w,
          BOARD_RECT.y + BOARD_RECT.h
        );
        woodGrad.addColorStop(0, '#dda85e');
        woodGrad.addColorStop(0.5, '#cb9043');
        woodGrad.addColorStop(1, '#b5782d');
        ctx.fillStyle = woodGrad;
        ctx.beginPath();
        ctx.roundRect(
          BOARD_RECT.x,
          BOARD_RECT.y,
          BOARD_RECT.w,
          BOARD_RECT.h,
          16
        );
        ctx.fill();

        // Ice field subtle frost overlay when active this turn
        if (sim.iceBoostThisTurn) {
          ctx.fillStyle = 'rgba(125, 211, 252, 0.14)';
          ctx.beginPath();
          ctx.roundRect(
            BOARD_RECT.x,
            BOARD_RECT.y,
            BOARD_RECT.w,
            BOARD_RECT.h,
            16
          );
          ctx.fill();
        }

        // 13x13 Go board lines (12 cells)
        ctx.strokeStyle = 'rgba(56, 33, 10, 0.35)';
        ctx.lineWidth = 1.25;
        const gridPad = 42;
        const gridSpan = BOARD_RECT.w - gridPad * 2;
        const cells = 12;
        for (let i = 0; i <= cells; i++) {
          const offset = gridPad + (gridSpan / cells) * i;
          ctx.beginPath();
          ctx.moveTo(BOARD_RECT.x + offset, BOARD_RECT.y + gridPad);
          ctx.lineTo(
            BOARD_RECT.x + offset,
            BOARD_RECT.y + BOARD_RECT.h - gridPad
          );
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(BOARD_RECT.x + gridPad, BOARD_RECT.y + offset);
          ctx.lineTo(
            BOARD_RECT.x + BOARD_RECT.w - gridPad,
            BOARD_RECT.y + offset
          );
          ctx.stroke();
        }

        const starCoords = [
          [3, 3],
          [9, 3],
          [6, 6],
          [3, 9],
          [9, 9],
        ];
        ctx.fillStyle = 'rgba(56, 33, 10, 0.58)';
        for (const [gx, gy] of starCoords) {
          const sx = BOARD_RECT.x + gridPad + (gridSpan / cells) * gx;
          const sy = BOARD_RECT.y + gridPad + (gridSpan / cells) * gy;
          ctx.beginPath();
          ctx.arc(sx, sy, gx === 6 && gy === 6 ? 5.5 : 4.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // 2b. Targeting overlay highlight
        if (
          curPhase === 'aiming' &&
          (sim.targetingMode === 'teleport_pick_dest' ||
            sim.targetingMode === 'place_bomb')
        ) {
          ctx.save();
          ctx.strokeStyle =
            sim.targetingMode === 'place_bomb'
              ? 'rgba(239, 68, 68, 0.7)'
              : 'rgba(167, 139, 250, 0.75)';
          ctx.lineWidth = 4;
          ctx.setLineDash([10, 8]);
          ctx.strokeRect(
            BOARD_RECT.x + 8,
            BOARD_RECT.y + 8,
            BOARD_RECT.w - 16,
            BOARD_RECT.h - 16
          );
          ctx.setLineDash([]);
          ctx.restore();
        }

        // 3. Black holes
        for (const bh of sim.blackHoles) {
          ctx.save();
          ctx.translate(bh.x, bh.y);
          ctx.rotate(bh.angle);

          const bhGrad = ctx.createRadialGradient(0, 0, 5, 0, 0, 105);
          bhGrad.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
          bhGrad.addColorStop(0.4, 'rgba(147, 51, 234, 0.45)');
          bhGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = bhGrad;
          ctx.beginPath();
          ctx.arc(0, 0, 105, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#e879f9';
          ctx.lineWidth = 2.5;
          for (let k = 0; k < 3; k++) {
            ctx.rotate((Math.PI * 2) / 3);
            ctx.beginPath();
            ctx.arc(0, 0, 28, 0, Math.PI * 1.1);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 3b. Time Bombs
        for (const b of sim.timeBombs) {
          const pulse = 0.5 + 0.5 * Math.sin(performance.now() / (b.armed ? 60 : 180));
          ctx.save();
          ctx.fillStyle = `rgba(239, 68, 68, ${b.armed ? 0.18 + pulse * 0.14 : 0.1})`;
          ctx.beginPath();
          ctx.arc(b.x, b.y, 190, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = b.armed ? '#ef4444' : 'rgba(248, 113, 113, 0.7)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.arc(b.x, b.y, 190, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#18181b';
          ctx.beginPath();
          ctx.arc(b.x, b.y, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = b.armed ? '#f87171' : '#fbbf24';
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 14px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🧨', b.x, b.y + 1);
          ctx.restore();
        }

        // 4. Shockwaves
        for (const sw of sim.shockwaves) {
          ctx.save();
          ctx.strokeStyle = sw.color;
          ctx.globalAlpha = Math.max(0, sw.life * 2.5);
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // 4b. Meteor Strike targeting reticles
        for (const m of sim.meteors) {
          const progress = 1 - m.timer / m.maxTimer;
          ctx.save();
          ctx.fillStyle = `rgba(249, 115, 22, ${0.12 + progress * 0.25})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, 180, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.arc(m.x, m.y, 180 * (1 - progress * 0.7), 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        // 4c. Lightning chain bolts
        for (const bolt of sim.lightnings) {
          ctx.save();
          ctx.strokeStyle = '#7dd3fc';
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 12;
          ctx.globalAlpha = Math.max(0, bolt.life / bolt.maxLife);
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          bolt.points.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();
          ctx.restore();
        }

        // 4d. Plasma Railgun laser beams
        for (const beam of sim.laserBeams) {
          const alpha = Math.max(0, beam.life / beam.maxLife);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
          ctx.lineWidth = 24 * alpha;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(beam.x1, beam.y1);
          ctx.lineTo(beam.x2, beam.y2);
          ctx.stroke();

          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 6 * alpha;
          ctx.beginPath();
          ctx.moveTo(beam.x1, beam.y1);
          ctx.lineTo(beam.x2, beam.y2);
          ctx.stroke();
          ctx.restore();
        }

        // 4e. Cluster bomb orbs
        for (const orb of sim.clusterOrbs) {
          ctx.save();
          ctx.fillStyle = '#fbbf24';
          ctx.shadowColor = '#f59e0b';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(orb.x, orb.y, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 5. Falling stones
        for (const fp of sim.fallingPieces) {
          drawAlkkagiPiece(
            fp.x,
            fp.y,
            fp.radius * fp.scale,
            fp.team,
            fp.alpha,
            false,
            false,
            false
          );
        }

        // 6. Active aiming / teleport selection rings
        if (curPhase === 'aiming' && !sim.isDragging) {
          const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 220);
          for (const p of sim.pieces) {
            if (p.team === curTurn && p.frozenTurns <= 0) {
              const isTeleportPicked = sim.teleportSourcePiece === p;
              ctx.save();
              ctx.strokeStyle = isTeleportPicked
                ? '#c084fc'
                : sim.targetingMode === 'teleport_pick_stone'
                  ? `rgba(192, 132, 252, ${0.5 + pulse * 0.45})`
                  : p.team === 'blue'
                    ? `rgba(96, 165, 250, ${0.4 + pulse * 0.45})`
                    : `rgba(251, 113, 133, ${0.4 + pulse * 0.45})`;
              ctx.lineWidth = isTeleportPicked ? 3.5 : 2.5;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.radius + 5 + pulse * 2, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }
        }

        // 7. Board stones
        for (const p of sim.pieces) {
          const hasShield =
            hasAugment(p.team, 'aegis_shield') &&
            !sim.shieldUsedThisRound[p.team] &&
            !p.isClone;
          const isFrozen = p.frozenTurns > 0;
          const isPhantom = p.phantomTimer > 0;
          drawAlkkagiPiece(
            p.x,
            p.y,
            p.radius,
            p.team,
            isPhantom ? 0.45 : 1.0,
            hasShield,
            isFrozen,
            p.isClone
          );

          if (hasAugment(p.team, 'heavy_armor') && !p.isClone) {
            ctx.save();
            ctx.strokeStyle = 'rgba(203, 213, 225, 0.75)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius - 2.5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          if (
            sim.overchargeArmedThisTurn &&
            curPhase === 'aiming' &&
            p.team === curTurn &&
            p.frozenTurns <= 0
          ) {
            ctx.save();
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius + 9, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }

        // 8. Aiming guide
        if (sim.isDragging && sim.selectedPiece) {
          drawAimingGuide(sim.selectedPiece, sim.dragCurrent);
        }

        // 9. Sparks
        for (const pt of sim.particles) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, pt.life * 2.5);
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.restore();
      };

      const loop = (timestamp: number) => {
        if (!lastTimestamp) lastTimestamp = timestamp;
        const rawDt = (timestamp - lastTimestamp) / 1000;
        lastTimestamp = timestamp;
        const dt = Math.min(rawDt, 0.033);

        updatePhysics(dt);
        renderScene();
        rafId = window.requestAnimationFrame(loop);
      };

      rafId = window.requestAnimationFrame(loop);

      const getWorldCoords = (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect();
        return {
          x: ((clientX - rect.left) * WORLD_SIZE) / rect.width,
          y: ((clientY - rect.top) * WORLD_SIZE) / rect.height,
        };
      };

      const handlePointerDown = (clientX: number, clientY: number) => {
        propsRef.current.onUserInteract?.();
        const { phase: curPhase, turn: curTurn, soundOn: sOn } =
          propsRef.current;
        if (curPhase !== 'aiming') return;

        const sim = simRef.current;
        const pos = getWorldCoords(clientX, clientY);

        // Handle Active Augment targeting clicks
        if (sim.targetingMode === 'teleport_pick_stone') {
          let closest: Piece | null = null;
          let minDist = Infinity;
          for (const p of sim.pieces) {
            if (p.team !== curTurn) continue;
            const d = Math.hypot(pos.x - p.x, pos.y - p.y);
            if (d <= p.radius + 16 && d < minDist) {
              minDist = d;
              closest = p;
            }
          }
          if (closest) {
            sim.teleportSourcePiece = closest;
            sim.targetingMode = 'teleport_pick_dest';
            playSound('clack', sOn, 0.7);
            propsRef.current.onTargetingChange(
              '✨ 순간이동할 보드 위 빈 위치를 클릭하세요.'
            );
            syncAugmentStatus();
          } else {
            propsRef.current.onBattleToast('내 알을 클릭해 선택하세요.');
          }
          return;
        }

        if (sim.targetingMode === 'teleport_pick_dest') {
          const piece = sim.teleportSourcePiece;
          if (!piece || !sim.pieces.includes(piece)) {
            clearTargeting();
            syncAugmentStatus();
            return;
          }
          const pad = piece.radius + 6;
          const insideBoard =
            pos.x >= BOARD_RECT.x + pad &&
            pos.x <= BOARD_RECT.x + BOARD_RECT.w - pad &&
            pos.y >= BOARD_RECT.y + pad &&
            pos.y <= BOARD_RECT.y + BOARD_RECT.h - pad;

          if (!insideBoard) {
            propsRef.current.onBattleToast(
              '보드 안쪽의 안전한 위치를 클릭하세요!'
            );
            return;
          }
          const overlaps = sim.pieces.some(
            (other) =>
              other !== piece &&
              Math.hypot(pos.x - other.x, pos.y - other.y) <
                piece.radius + other.radius + 4
          );
          if (overlaps) {
            propsRef.current.onBattleToast(
              '다른 알과 겹치지 않는 빈 위치를 클릭하세요!'
            );
            return;
          }

          spawnSparks(piece.x, piece.y, '#c084fc', 12);
          piece.x = pos.x;
          piece.y = pos.y;
          piece.vx = 0;
          piece.vy = 0;
          spawnSparks(piece.x, piece.y, '#c084fc', 18);
          playSound('shield', sOn, 1.1);
          sim.teleportUsedThisRound[curTurn] = true;
          clearTargeting();
          syncAugmentStatus();
          propsRef.current.onBattleToast(
            '✨ 전술 순간이동 완료! 이제 알을 당겨 발사하세요.'
          );
          propsRef.current.onLog(
            `✨ ${curTurn === 'blue' ? '청팀' : '홍팀'}이 [전술 순간이동]으로 위치를 재배치했습니다!`
          );
          return;
        }

        if (sim.targetingMode === 'place_bomb') {
          const insideBoard =
            pos.x >= BOARD_RECT.x + 20 &&
            pos.x <= BOARD_RECT.x + BOARD_RECT.w - 20 &&
            pos.y >= BOARD_RECT.y + 20 &&
            pos.y <= BOARD_RECT.y + BOARD_RECT.h - 20;
          if (!insideBoard) {
            propsRef.current.onBattleToast(
              '보드 안쪽 원하는 위치를 클릭하세요!'
            );
            return;
          }
          sim.bombCooldown[curTurn] = 3;
          sim.timeBombs.push({
            x: pos.x,
            y: pos.y,
            team: curTurn,
            armed: false,
            timer: 0.7,
            maxTimer: 0.7,
          });
          playSound('clack', sOn, 0.9);
          spawnSparks(pos.x, pos.y, '#f87171', 12);
          clearTargeting();
          syncAugmentStatus();
          propsRef.current.onBattleToast(
            '🧨 폭탄 설치 완료! 알을 발사하면 카운트다운이 시작됩니다.'
          );
          propsRef.current.onLog(
            `🧨 ${curTurn === 'blue' ? '청팀' : '홍팀'}이 보드에 시한 폭탄을 설치했습니다!`
          );
          return;
        }

        // Standard stone pull
        let closest: Piece | null = null;
        let minDist = Infinity;

        for (const p of sim.pieces) {
          if (p.team !== curTurn) continue;
          const d = Math.hypot(pos.x - p.x, pos.y - p.y);
          if (d <= p.radius + 16 && d < minDist) {
            minDist = d;
            closest = p;
          }
        }

        if (closest) {
          if (closest.frozenTurns > 0) {
            playSound('clack', sOn, 0.4);
            propsRef.current.onBattleToast(
              '❄️ 얼어붙은 알은 이번 턴에 발사할 수 없습니다!'
            );
            return;
          }
          sim.isDragging = true;
          sim.selectedPiece = closest;
          sim.dragCurrent = pos;
        }
      };

      const handlePointerMove = (clientX: number, clientY: number) => {
        if (!simRef.current.isDragging || !simRef.current.selectedPiece) return;
        simRef.current.dragCurrent = getWorldCoords(clientX, clientY);
      };

      const handlePointerUp = () => {
        const sim = simRef.current;
        if (!sim.isDragging || !sim.selectedPiece) return;

        const piece = sim.selectedPiece;
        const pullX = piece.x - sim.dragCurrent.x;
        const pullY = piece.y - sim.dragCurrent.y;
        const pullDist = Math.hypot(pullX, pullY);

        sim.isDragging = false;
        sim.selectedPiece = null;

        if (pullDist >= 10) {
          const powerRatio = Math.min(1, pullDist / MAX_PULL_DIST);
          launchPiece(piece, pullX / pullDist, pullY / pullDist, powerRatio);
        }
      };

      const onMouseDown = (e: MouseEvent) =>
        handlePointerDown(e.clientX, e.clientY);
      const onMouseMove = (e: MouseEvent) =>
        handlePointerMove(e.clientX, e.clientY);
      const onMouseUp = () => handlePointerUp();

      const onTouchStart = (e: TouchEvent) => {
        if (e.touches.length === 1) {
          e.preventDefault();
          handlePointerDown(e.touches[0].clientX, e.touches[0].clientY);
        }
      };
      const onTouchMove = (e: TouchEvent) => {
        if (simRef.current.isDragging && e.touches.length === 1) {
          e.preventDefault();
          handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
        }
      };
      const onTouchEnd = () => {
        if (simRef.current.isDragging) handlePointerUp();
      };

      canvas.addEventListener('mousedown', onMouseDown);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      canvas.addEventListener('touchstart', onTouchStart, { passive: false });
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('touchend', onTouchEnd);

      return () => {
        window.cancelAnimationFrame(rafId);
        if (simRef.current.aiTimeout !== null) {
          window.clearTimeout(simRef.current.aiTimeout);
        }
        canvas.removeEventListener('mousedown', onMouseDown);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        canvas.removeEventListener('touchstart', onTouchStart);
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', onTouchEnd);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
      <canvas
        ref={canvasRef}
        className="block w-full h-full cursor-grab active:cursor-grabbing"
      />
    );
  }
);
