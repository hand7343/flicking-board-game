import { useCallback, useEffect, useRef, useState } from 'react';
import { AugmentModal } from './components/AugmentModal';
import { AugmentSidebar } from './components/AugmentSidebar';
import {
  ActiveAugmentMeta,
  BoardCanvas,
  BoardCanvasHandle,
} from './components/BoardCanvas';
import { CreditsModal } from './components/CreditsModal';
import { SetupModal } from './components/SetupModal';
import {
  AUGMENT_TIME_LIMIT,
  AUGMENTS_DB,
  STONES_PER_TEAM,
  TURN_TIME_LIMIT,
  WINS_NEEDED,
} from './data/augments';
import {
  Augment,
  AugmentTier,
  Difficulty,
  GameMode,
  GamePhase,
  Team,
} from './types/game';
import { playSound, setBgmEnabled, startBgm } from './utils/sound';

function rollRoundTierPattern(roundNum: number): AugmentTier[] {
  const r = Math.random();
  let pattern: AugmentTier[];

  if (roundNum <= 1) {
    if (r < 0.15) {
      pattern = ['prismatic', 'prismatic', 'prismatic'];
    } else if (r < 0.45) {
      pattern = ['prismatic', 'gold', Math.random() < 0.5 ? 'gold' : 'silver'];
    } else if (r < 0.75) {
      pattern = ['gold', 'gold', 'silver'];
    } else {
      pattern = ['silver', 'silver', 'gold'];
    }
  } else {
    if (r < 0.22) {
      pattern = ['prismatic', 'prismatic', 'prismatic'];
    } else if (r < 0.62) {
      pattern = ['prismatic', 'gold', Math.random() < 0.6 ? 'gold' : 'silver'];
    } else if (r < 0.9) {
      pattern = ['gold', 'gold', Math.random() < 0.5 ? 'gold' : 'silver'];
    } else {
      pattern = ['silver', 'gold', 'silver'];
    }
  }

  return [...pattern].sort(() => Math.random() - 0.5);
}

function rollAugmentsByTiers(
  owned: Augment[],
  tiers: AugmentTier[],
  excludeIds?: Set<string>
): Augment[] {
  const ownedIds = new Set(owned.map((a) => a.id));
  const pickedIds = new Set<string>();
  const result: Augment[] = [];

  for (const tier of tiers) {
    let candidates = AUGMENTS_DB.filter(
      (a) =>
        a.tier === tier &&
        !ownedIds.has(a.id) &&
        !pickedIds.has(a.id) &&
        !(excludeIds && excludeIds.has(a.id))
    );

    if (candidates.length === 0) {
      candidates = AUGMENTS_DB.filter(
        (a) => a.tier === tier && !ownedIds.has(a.id) && !pickedIds.has(a.id)
      );
    }

    if (candidates.length === 0) {
      candidates = AUGMENTS_DB.filter(
        (a) => !ownedIds.has(a.id) && !pickedIds.has(a.id)
      );
    }

    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    if (chosen) {
      pickedIds.add(chosen.id);
      result.push(chosen);
    }
  }

  return result;
}

export default function App() {
  const boardRef = useRef<BoardCanvasHandle | null>(null);

  const [mode, setMode] = useState<GameMode>('cpu');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [bgmOn, setBgmOn] = useState<boolean>(true);
  const [setupOpen, setSetupOpen] = useState<boolean>(true);
  const [creditsOpen, setCreditsOpen] = useState<boolean>(false);
  const [hasStartedOnce, setHasStartedOnce] = useState<boolean>(false);

  const [round, setRound] = useState<number>(1);
  const [scores, setScores] = useState<Record<Team, number>>({
    blue: 0,
    red: 0,
  });
  const [turn, setTurn] = useState<Team>('blue');
  const [phase, setPhase] = useState<GamePhase>('setup');
  const [augments, setAugments] = useState<Record<Team, Augment[]>>({
    blue: [],
    red: [],
  });

  const [aliveCounts, setAliveCounts] = useState<Record<Team, number>>({
    blue: STONES_PER_TEAM,
    red: STONES_PER_TEAM,
  });
  const [augmentStatus, setAugmentStatus] = useState<
    Record<Team, Record<string, string>>
  >({
    blue: {},
    red: {},
  });
  const [activeMeta, setActiveMeta] = useState<
    Record<Team, Record<string, ActiveAugmentMeta>>
  >({
    blue: {},
    red: {},
  });
  const [targetingHint, setTargetingHint] = useState<string | null>(null);

  const [augmentModalOpen, setAugmentModalOpen] = useState<boolean>(false);
  const [augmentPickerTeam, setAugmentPickerTeam] = useState<Team>('blue');
  const [roundTierPattern, setRoundTierPattern] = useState<AugmentTier[]>([
    'silver',
    'gold',
    'prismatic',
  ]);
  const [augmentChoices, setAugmentChoices] = useState<Augment[]>([]);
  const [slotRerolls, setSlotRerolls] = useState<[boolean, boolean, boolean]>([
    true,
    true,
    true,
  ]);
  const [augmentTimeLeft, setAugmentTimeLeft] =
    useState<number>(AUGMENT_TIME_LIMIT);
  const [turnTimeLeft, setTurnTimeLeft] = useState<number>(TURN_TIME_LIMIT);

  const [roundWinner, setRoundWinner] = useState<Team | null>(null);
  const [latestLog, setLatestLog] = useState<string>(
    '게임 시작! 증강을 선택하여 전투를 준비하세요.'
  );
  const [battleToast, setBattleToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [combatKey, setCombatKey] = useState<number>(0);
  const [resetKey, setResetKey] = useState<number>(0);

  const ensureBgmStarted = useCallback(() => {
    if (soundOn && bgmOn) {
      startBgm(true);
    }
  }, [soundOn, bgmOn]);

  const showBattleToast = useCallback((msg: string) => {
    setBattleToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setBattleToast(null);
    }, 1800);
  }, []);

  const openAugmentForTeam = useCallback(
    (
      team: Team,
      currentAugs: Record<Team, Augment[]>,
      tiersToUse: AugmentTier[]
    ) => {
      setAugmentPickerTeam(team);
      setSlotRerolls([true, true, true]);
      setAugmentTimeLeft(AUGMENT_TIME_LIMIT);
      setAugmentChoices(rollAugmentsByTiers(currentAugs[team], tiersToUse));
      setAugmentModalOpen(true);
    },
    []
  );

  const startFreshMatch = useCallback(() => {
    const emptyAugs: Record<Team, Augment[]> = { blue: [], red: [] };
    const tiers = rollRoundTierPattern(1);
    setRound(1);
    setScores({ blue: 0, red: 0 });
    setAugments(emptyAugs);
    setAugmentStatus({ blue: {}, red: {} });
    setActiveMeta({ blue: {}, red: {} });
    setTargetingHint(null);
    setRoundWinner(null);
    setAliveCounts({ blue: STONES_PER_TEAM, red: STONES_PER_TEAM });
    setPhase('augment');
    setResetKey((k) => k + 1);
    setRoundTierPattern(tiers);
    setLatestLog('새 경기가 시작되었습니다! 첫 번째 증강을 선택하세요.');
    openAugmentForTeam('blue', emptyAugs, tiers);
  }, [openAugmentForTeam]);

  const handleStartMatchFromSetup = () => {
    setSetupOpen(false);
    setHasStartedOnce(true);
    if (soundOn && bgmOn) {
      startBgm(true);
    }
    startFreshMatch();
  };

  const handleToggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      if (next) {
        playSound('clack', true, 0.8);
        if (bgmOn) setBgmEnabled(true);
      } else {
        setBgmEnabled(false);
      }
      return next;
    });
  };

  const handleToggleBgm = () => {
    setBgmOn((prev) => {
      const next = !prev;
      setBgmEnabled(next && soundOn);
      return next;
    });
  };

  const handleRerollSlot = (slotIndex: number) => {
    if (!slotRerolls[slotIndex]) return;
    ensureBgmStarted();
    const targetTier =
      roundTierPattern[slotIndex] ?? augmentChoices[slotIndex]?.tier ?? 'silver';
    const ownedIds = new Set(augments[augmentPickerTeam].map((a) => a.id));
    const currentOfferedIds = new Set(augmentChoices.map((a) => a.id));

    let candidates = AUGMENTS_DB.filter(
      (a) =>
        a.tier === targetTier &&
        !ownedIds.has(a.id) &&
        !currentOfferedIds.has(a.id)
    );
    if (candidates.length === 0) {
      candidates = AUGMENTS_DB.filter(
        (a) => !ownedIds.has(a.id) && !currentOfferedIds.has(a.id)
      );
    }
    if (candidates.length === 0) {
      candidates = AUGMENTS_DB.filter(
        (a) => a.id !== augmentChoices[slotIndex]?.id
      );
    }

    const replacement =
      candidates[Math.floor(Math.random() * candidates.length)];
    if (!replacement) return;

    setAugmentChoices((prev) =>
      prev.map((item, idx) => (idx === slotIndex ? replacement : item))
    );
    setSlotRerolls((prev) => {
      const next: [boolean, boolean, boolean] = [...prev] as [
        boolean,
        boolean,
        boolean,
      ];
      next[slotIndex] = false;
      return next;
    });
    playSound('clack', soundOn, 0.9);
  };

  const handlePickAugment = useCallback(
    (aug: Augment, isAuto = false) => {
      ensureBgmStarted();
      playSound('shield', soundOn, 1.0);
      const updatedAugs: Record<Team, Augment[]> = {
        ...augments,
        [augmentPickerTeam]: [...augments[augmentPickerTeam], aug],
      };

      if (isAuto) {
        showBattleToast(
          `⏱️ 선택 시간 초과! '${aug.name}' 증강이 자동 선택되었습니다.`
        );
      }

      if (augmentPickerTeam === 'blue') {
        if (mode === 'pvp') {
          setAugments(updatedAugs);
          openAugmentForTeam('red', updatedAugs, roundTierPattern);
        } else {
          const aiChoices = rollAugmentsByTiers(
            updatedAugs.red,
            roundTierPattern
          );
          const tierRank = { prismatic: 3, gold: 2, silver: 1 };
          aiChoices.sort((a, b) => tierRank[b.tier] - tierRank[a.tier]);
          const aiPicked = aiChoices[0];
          const finalAugs: Record<Team, Augment[]> = aiPicked
            ? { ...updatedAugs, red: [...updatedAugs.red, aiPicked] }
            : updatedAugs;
          setAugments(finalAugs);
          setAugmentModalOpen(false);
          if (aiPicked) {
            setLatestLog(
              `🤖 AI 봇이 [${aiPicked.tierName}] '${aiPicked.name}' 증강을 선택했습니다!`
            );
          }
          setCombatKey((k) => k + 1);
        }
      } else {
        setAugments(updatedAugs);
        setAugmentModalOpen(false);
        setCombatKey((k) => k + 1);
      }
    },
    [
      augments,
      augmentPickerTeam,
      ensureBgmStarted,
      mode,
      openAugmentForTeam,
      roundTierPattern,
      showBattleToast,
      soundOn,
    ]
  );

  // Augment 40-second countdown timer
  useEffect(() => {
    if (!augmentModalOpen || setupOpen || creditsOpen) return;
    const id = window.setInterval(() => {
      setAugmentTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [augmentModalOpen, setupOpen, creditsOpen]);

  // Auto-pick random augment when 40s expires
  useEffect(() => {
    if (!augmentModalOpen || augmentTimeLeft > 0 || augmentChoices.length === 0)
      return;
    const randomPick =
      augmentChoices[Math.floor(Math.random() * augmentChoices.length)];
    if (randomPick) {
      setLatestLog(
        `⏱️ 증강 선택 시간(40초) 초과! [${randomPick.tierName}] '${randomPick.name}' 증강이 무작위 선택되었습니다.`
      );
      handlePickAugment(randomPick, true);
    }
  }, [augmentModalOpen, augmentTimeLeft, augmentChoices, handlePickAugment]);

  // Reset turn timer whenever a human aiming turn starts
  useEffect(() => {
    if (phase === 'aiming') {
      setTurnTimeLeft(TURN_TIME_LIMIT);
    }
  }, [phase, turn, combatKey]);

  // Turn 20-second countdown timer
  useEffect(() => {
    if (phase !== 'aiming' || setupOpen || augmentModalOpen || creditsOpen)
      return;
    const id = window.setInterval(() => {
      setTurnTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, setupOpen, augmentModalOpen, creditsOpen, turn]);

  // Pass turn to opponent when 20s expires without launching
  useEffect(() => {
    if (
      phase === 'aiming' &&
      !setupOpen &&
      !augmentModalOpen &&
      !creditsOpen &&
      turnTimeLeft === 0
    ) {
      setTurnTimeLeft(TURN_TIME_LIMIT);
      boardRef.current?.forceSkipTurn();
    }
  }, [phase, setupOpen, augmentModalOpen, creditsOpen, turnTimeLeft]);

  const handleRoundFinish = useCallback(
    (winner: Team) => {
      playSound('win', soundOn);
      setRoundWinner(winner);
      setScores((prev) => {
        const next = {
          ...prev,
          [winner]: prev[winner] + 1,
        };
        if (next.blue >= WINS_NEEDED || next.red >= WINS_NEEDED) {
          setPhase('match_over');
        } else {
          setPhase('round_over');
        }
        return next;
      });
    },
    [soundOn]
  );

  const handleNextRoundClick = () => {
    setRoundWinner(null);
    if (phase === 'match_over') {
      startFreshMatch();
    } else {
      const nextRound = round + 1;
      const nextTiers = rollRoundTierPattern(nextRound);
      setRound(nextRound);
      setRoundTierPattern(nextTiers);
      setPhase('augment');
      openAugmentForTeam('blue', augments, nextTiers);
    }
  };

  const diffKo =
    difficulty === 'easy'
      ? '쉬움'
      : difficulty === 'medium'
        ? '보통'
        : '어려움';
  const redTeamName = mode === 'cpu' ? `AI (${diffKo})` : '홍팀 (2P)';
  const redPanelTitle =
    mode === 'cpu' ? `AI 봇 (${diffKo}) 보유 증강` : '홍팀 (2P) 보유 증강';

  const actionHintText =
    phase === 'ai_wait'
      ? '🤖 AI 봇이 각도와 증강 시너지를 계산 중입니다...'
      : phase === 'simulating'
        ? '⚡ 물리 연산 진행 중...'
        : phase === 'aiming'
          ? targetingHint
            ? targetingHint
            : `${
                turn === 'blue' ? '청팀 (1P)' : '홍팀 (2P)'
              } 차례: 내 알을 당겨 발사하세요!`
          : '증강을 선택하여 대국을 시작하세요.';

  const winnerDisplayName =
    roundWinner === 'blue'
      ? '청팀 (1P)'
      : mode === 'cpu'
        ? 'AI 봇'
        : '홍팀 (2P)';

  const currentTeamActives =
    phase === 'aiming'
      ? augments[turn].filter((a) => a.kind === 'active')
      : [];
  const isTurnUrgent = phase === 'aiming' && turnTimeLeft <= 5;

  return (
    <div className="min-h-screen flex flex-col justify-between arena-bg overflow-x-hidden">
      {/* Top Header & Scoreboard */}
      <header className="w-full bg-[#191526]/90 backdrop-blur-md border-b border-purple-900/40 px-3 sm:px-6 py-2.5 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Zone 1: Brand Title */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 via-fuchsia-500 to-cyan-400 p-[2px] shadow-lg">
              <div className="w-full h-full bg-[#191526] rounded-[10px] flex items-center justify-center text-lg">
                🔮
              </div>
            </div>
            <h1 className="font-display text-lg sm:text-xl text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-white to-cyan-200 whitespace-nowrap">
              초능력 증강 알까기
            </h1>
          </div>

          {/* Zone 2: Center Match Scoreboard */}
          <div className="flex items-center gap-3 sm:gap-5 bg-[#231d36] border border-purple-700/40 px-4 py-1.5 rounded-2xl shadow-inner">
            <div className="flex items-center gap-2 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-400" />
              <span className="text-xs sm:text-sm font-bold text-blue-200">
                청팀
              </span>
              <span className="text-sm font-black text-sky-300 tabular-nums ml-0.5">
                {scores.blue}
              </span>
              <div className="hidden sm:flex gap-1 ml-1">
                {Array.from({ length: WINS_NEEDED }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2.5 h-2.5 rounded-full ${
                      idx < scores.blue
                        ? 'bg-blue-400 shadow-[0_0_8px_#60a5fa]'
                        : 'bg-slate-700 border border-slate-500'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 px-3 border-x border-purple-800/50 text-xs whitespace-nowrap">
              <span className="font-black text-amber-300 tabular-nums">
                ROUND {round}
              </span>
              <span className="text-purple-400/60" aria-hidden="true">
                ·
              </span>
              <span
                className={`font-bold ${
                  turn === 'blue' ? 'text-sky-300' : 'text-rose-300'
                }`}
              >
                {turn === 'blue'
                  ? '청팀 차례'
                  : mode === 'cpu'
                    ? 'AI 봇 차례'
                    : '홍팀 차례'}
              </span>
              {phase === 'aiming' && (
                <>
                  <span className="text-purple-400/60" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className={`font-black tabular-nums ${
                      isTurnUrgent
                        ? 'text-rose-400 animate-pulse'
                        : 'text-emerald-300'
                    }`}
                  >
                    ⏱️ {turnTimeLeft}초
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 whitespace-nowrap">
              <div className="hidden sm:flex gap-1 mr-1">
                {Array.from({ length: WINS_NEEDED }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2.5 h-2.5 rounded-full ${
                      idx < scores.red
                        ? 'bg-rose-500 shadow-[0_0_8px_#f43f5e]'
                        : 'bg-slate-700 border border-slate-500'
                    }`}
                  />
                ))}
              </div>
              <span className="text-sm font-black text-rose-300 tabular-nums mr-0.5">
                {scores.red}
              </span>
              <span className="text-xs sm:text-sm font-bold text-rose-200">
                {redTeamName}
              </span>
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
            </div>
          </div>

          {/* Zone 3: Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCreditsOpen(true)}
              className="px-3 py-2 rounded-xl bg-[#2a2340] hover:bg-[#372e52] border border-purple-700/40 text-xs font-semibold text-purple-100 transition whitespace-nowrap cursor-pointer"
            >
              ℹ️ Credits
            </button>
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-[#2a2340] hover:bg-[#372e52] border border-purple-700/40 text-xs font-semibold text-purple-100 transition whitespace-nowrap cursor-pointer"
            >
              ⚙️ 모드/난이도
            </button>
            <button
              type="button"
              onClick={handleToggleBgm}
              aria-label="배경음악 켜기/끄기"
              className={`px-2.5 h-9 rounded-xl border text-xs font-bold flex items-center gap-1 transition whitespace-nowrap cursor-pointer ${
                bgmOn && soundOn
                  ? 'bg-[#2a2340] hover:bg-[#372e52] border-purple-700/40 text-amber-200'
                  : 'bg-[#1c172b] border-slate-700/50 text-slate-400'
              }`}
            >
              <span>🎵</span>
              <span className="hidden sm:inline">
                {bgmOn && soundOn ? 'BGM' : 'BGM 끔'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label="전체 사운드 켜기/끄기"
              className="w-9 h-9 rounded-xl bg-[#2a2340] hover:bg-[#372e52] border border-purple-700/40 text-purple-100 flex items-center justify-center transition cursor-pointer"
            >
              {soundOn ? '🔊' : '🔇'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Arena Layout */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_260px] xl:grid-cols-[290px_minmax(0,1fr)_290px] gap-4 sm:gap-5 items-start">
        {/* Left Panel: Blue Team Augments */}
        <AugmentSidebar
          team="blue"
          title="청팀 (1P) 보유 증강"
          aliveCount={aliveCounts.blue}
          augments={augments.blue}
          augmentStatus={augmentStatus.blue}
          emptyText="선택한 증강이 여기에 표시됩니다."
          className="order-2 lg:order-1"
        />

        {/* Center Panel: Enlarged Alkkagi Board Canvas */}
        <section className="order-1 lg:order-2 flex flex-col items-center w-full">
          <div className="relative w-full max-w-[740px] aspect-square rounded-3xl p-2 sm:p-3 bg-gradient-to-b from-[#2b2342] to-[#191426] border border-purple-700/40 shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
            <div className="relative w-full h-full rounded-2xl overflow-hidden bg-[#0e0b16]">
              <BoardCanvas
                ref={boardRef}
                mode={mode}
                difficulty={difficulty}
                soundOn={soundOn}
                round={round}
                turn={turn}
                phase={phase}
                augments={augments}
                combatKey={combatKey}
                resetKey={resetKey}
                onAliveCountsChange={(blue, red) =>
                  setAliveCounts({ blue, red })
                }
                onAugmentStatusChange={setAugmentStatus}
                onActiveMetaChange={setActiveMeta}
                onTargetingChange={setTargetingHint}
                onTurnChange={setTurn}
                onPhaseChange={setPhase}
                onRoundFinish={handleRoundFinish}
                onBattleToast={showBattleToast}
                onLog={setLatestLog}
                onUserInteract={ensureBgmStarted}
              />

              {/* Action Hint Banner + Turn Timer */}
              <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-black/75 backdrop-blur-xs border border-white/15 px-3.5 py-1 rounded-full text-[11px] sm:text-xs text-amber-100 pointer-events-none whitespace-nowrap shadow-md">
                <span>{actionHintText}</span>
                {phase === 'aiming' && (
                  <>
                    <span className="text-white/30" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`font-black tabular-nums ${
                        isTurnUrgent ? 'text-rose-400' : 'text-emerald-300'
                      }`}
                    >
                      {turnTimeLeft}초
                    </span>
                  </>
                )}
              </div>

              {/* Battle Toast */}
              {battleToast && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-purple-950/90 border border-fuchsia-400/50 text-fuchsia-100 px-4 py-1.5 rounded-full text-xs font-bold shadow-xl pointer-events-none whitespace-nowrap">
                  {battleToast}
                </div>
              )}

              {/* Round / Match End Overlay */}
              {(phase === 'round_over' || phase === 'match_over') &&
                roundWinner && (
                  <div className="absolute inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-20">
                    <div className="bg-[#1f1930] border-2 border-amber-400/70 rounded-3xl p-6 max-w-xs w-full text-center shadow-2xl animate-card">
                      <div className="text-4xl mb-2">
                        {phase === 'match_over' ? '👑' : '🏆'}
                      </div>
                      <h3 className="font-display text-2xl text-amber-300 mb-1">
                        {phase === 'match_over'
                          ? `${winnerDisplayName} 최종 우승!`
                          : `${winnerDisplayName} ROUND ${round} 승리!`}
                      </h3>
                      <p className="text-xs text-slate-300 mb-5 tabular-nums break-keep">
                        {phase === 'match_over'
                          ? `최종 스코어 ${scores.blue} : ${scores.red} 로 아레나 챔피언에 등극했습니다!`
                          : `현재 스코어 ${scores.blue} : ${scores.red} (먼저 ${WINS_NEEDED}승 시 최종 우승)`}
                      </p>
                      <button
                        type="button"
                        onClick={handleNextRoundClick}
                        className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm shadow-lg transition whitespace-nowrap cursor-pointer"
                      >
                        {phase === 'match_over'
                          ? '새로운 대전 시작하기 🔄'
                          : `ROUND ${round + 1} 증강 선택 ➔`}
                      </button>
                    </div>
                  </div>
                )}
            </div>
          </div>

          {/* Active Augment Skill Bar (for current human player's turn) */}
          {currentTeamActives.length > 0 && (
            <div className="w-full max-w-[740px] mt-3 bg-[#1d1730]/95 border border-cyan-500/35 rounded-2xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-lg">
              <div className="text-xs font-bold text-cyan-200 whitespace-nowrap">
                ⚡ {turn === 'blue' ? '청팀' : '홍팀'} 액티브 증강
              </div>
              <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
                {currentTeamActives.map((aug) => {
                  const meta = activeMeta[turn]?.[aug.id] ?? {
                    usable: false,
                    status: '대기',
                  };
                  return (
                    <button
                      key={aug.id}
                      type="button"
                      disabled={!meta.usable && !meta.activeNow}
                      onClick={() => {
                        ensureBgmStarted();
                        boardRef.current?.triggerActiveAugment(aug.id);
                      }}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer ${
                        meta.activeNow
                          ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.35)]'
                          : meta.usable
                            ? 'bg-[#2a2244] hover:bg-[#372d59] border-amber-400/50 text-amber-100'
                            : 'bg-slate-900/60 border-slate-700/50 text-slate-500 opacity-55 pointer-events-none'
                      }`}
                    >
                      <span>{aug.icon}</span>
                      <span>{aug.name}</span>
                      <span className="text-[11px] text-amber-300 tabular-nums">
                        ({meta.status})
                      </span>
                    </button>
                  );
                })}
                {targetingHint && (
                  <button
                    type="button"
                    onClick={() => boardRef.current?.cancelTargeting()}
                    className="px-2.5 py-1.5 rounded-xl bg-rose-950/70 hover:bg-rose-900 border border-rose-500/50 text-xs font-bold text-rose-200 whitespace-nowrap cursor-pointer"
                  >
                    대상 지정 취소
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Bottom Battle Log & Quick Restart */}
          <div className="w-full max-w-[740px] mt-3 flex items-center justify-between gap-2 bg-[#1b1729]/90 border border-purple-900/40 rounded-2xl px-4 py-2.5">
            <div className="text-xs text-purple-200 truncate flex-1">
              {latestLog}
            </div>
            <button
              type="button"
              onClick={startFreshMatch}
              className="text-xs font-bold px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600/50 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              새 게임
            </button>
          </div>
        </section>

        {/* Right Panel: Red Team Augments */}
        <AugmentSidebar
          team="red"
          title={redPanelTitle}
          aliveCount={aliveCounts.red}
          augments={augments.red}
          augmentStatus={augmentStatus.red}
          emptyText="상대방의 증강이 여기에 표시됩니다."
          className="order-3"
        />
      </main>

      <AugmentModal
        isOpen={augmentModalOpen}
        round={round}
        pickerTeam={augmentPickerTeam}
        choices={augmentChoices}
        slotRerolls={slotRerolls}
        timeLeft={augmentTimeLeft}
        onRerollSlot={handleRerollSlot}
        onPick={(aug) => handlePickAugment(aug, false)}
      />

      <SetupModal
        isOpen={setupOpen}
        mode={mode}
        difficulty={difficulty}
        onSelectMode={setMode}
        onSelectDifficulty={setDifficulty}
        onStartMatch={handleStartMatchFromSetup}
        onClose={() => setSetupOpen(false)}
        onOpenCredits={() => setCreditsOpen(true)}
        canClose={hasStartedOnce}
      />

      <CreditsModal
        isOpen={creditsOpen}
        onClose={() => setCreditsOpen(false)}
      />
    </div>
  );
}
