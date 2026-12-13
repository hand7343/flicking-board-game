import React from 'react';
import { Difficulty, GameMode } from '../types/game';
import { STONES_PER_TEAM, WINS_NEEDED } from '../data/augments';

interface SetupModalProps {
  isOpen: boolean;
  mode: GameMode;
  difficulty: Difficulty;
  onSelectMode: (mode: GameMode) => void;
  onSelectDifficulty: (diff: Difficulty) => void;
  onStartMatch: () => void;
  onClose?: () => void;
  onOpenCredits?: () => void;
  canClose: boolean;
}

export const SetupModal: React.FC<SetupModalProps> = ({
  isOpen,
  mode,
  difficulty,
  onSelectMode,
  onSelectDifficulty,
  onStartMatch,
  onClose,
  onOpenCredits,
  canClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-[#1b1629] border-2 border-purple-500/50 rounded-3xl p-6 shadow-2xl animate-card relative">
        {canClose && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="설정 닫기"
            className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center text-sm font-bold transition cursor-pointer"
          >
            ✕
          </button>
        )}

        <div className="text-center mb-5">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 via-fuchsia-500 to-cyan-400 text-3xl mb-3 shadow-lg">
            🔮
          </div>
          <h2 className="font-display text-2xl sm:text-3xl text-white">
            초능력 증강 알까기
          </h2>
          <p className="text-xs sm:text-sm text-purple-200/80 mt-1 break-keep">
            매 라운드 증강을 조합해 상대 알을 보드 밖으로 날려버리세요!
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-purple-300 mb-2">
              대전 방식 선택
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onSelectMode('cpu')}
                className={`py-3 px-3 rounded-xl border-2 text-sm font-bold transition whitespace-nowrap cursor-pointer ${
                  mode === 'cpu'
                    ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                    : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:border-slate-500'
                }`}
              >
                🤖 1P vs AI 봇
              </button>
              <button
                type="button"
                onClick={() => onSelectMode('pvp')}
                className={`py-3 px-3 rounded-xl border-2 text-sm font-bold transition whitespace-nowrap cursor-pointer ${
                  mode === 'pvp'
                    ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                    : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:border-slate-500'
                }`}
              >
                👥 1대1 로컬 대전
              </button>
            </div>
          </div>

          {mode === 'cpu' && (
            <div>
              <label className="block text-xs font-bold text-purple-300 mb-2">
                AI 봇 난이도
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'easy', label: '쉬움' },
                    { id: 'medium', label: '보통' },
                    { id: 'hard', label: '어려움' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectDifficulty(item.id)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                      difficulty === item.id
                        ? 'border-2 border-cyan-400 bg-cyan-500/15 text-cyan-200'
                        : 'border border-slate-700 bg-slate-800/60 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="bg-slate-900/70 border border-slate-700/70 rounded-xl p-3.5 text-xs text-slate-300 space-y-1.5">
            <div className="font-bold text-amber-300">
              경기 규칙 (팀당 {STONES_PER_TEAM}알 · 5판 {WINS_NEEDED}선승제)
            </div>
            <p className="break-keep">
              • 매 라운드 시작 시 <strong>실버 / 골드 / 프리즘</strong> 등급의
              증강 1개를 선택합니다.
            </p>
            <p className="break-keep">
              • 선택한 증강은 다음 라운드에도 계속 누적되어 강력한 시너지를
              만듭니다.
            </p>
          </div>

          <button
            type="button"
            onClick={onStartMatch}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 hover:brightness-110 text-slate-950 font-black text-base shadow-xl transition whitespace-nowrap cursor-pointer"
          >
            대국 시작하기 🚀
          </button>

          {onOpenCredits && (
            <button
              type="button"
              onClick={onOpenCredits}
              className="w-full py-2 px-3 rounded-xl bg-slate-900/70 hover:bg-slate-800 border border-purple-700/35 text-xs font-semibold text-purple-200/90 transition whitespace-nowrap cursor-pointer"
            >
              ℹ️ Credits · 제작 기여 및 출처 보기
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
