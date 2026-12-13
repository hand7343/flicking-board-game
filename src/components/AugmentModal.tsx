import React from 'react';
import { AUGMENT_TIME_LIMIT } from '../data/augments';
import { Augment, Team } from '../types/game';

interface AugmentModalProps {
  isOpen: boolean;
  round: number;
  pickerTeam: Team;
  choices: Augment[];
  slotRerolls: boolean[];
  timeLeft: number;
  onRerollSlot: (index: number) => void;
  onPick: (augment: Augment) => void;
}

export const AugmentModal: React.FC<AugmentModalProps> = ({
  isOpen,
  round,
  pickerTeam,
  choices,
  slotRerolls,
  timeLeft,
  onRerollSlot,
  onPick,
}) => {
  if (!isOpen) return null;

  const hasPrismatic = choices.some((c) => c.tier === 'prismatic');
  const timeRatio = Math.max(0, Math.min(1, timeLeft / AUGMENT_TIME_LIMIT));
  const isUrgent = timeLeft <= 10;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-40 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="max-w-4xl w-full bg-[#181424] border border-purple-500/40 rounded-3xl p-5 sm:p-7 shadow-[0_0_60px_rgba(139,92,246,0.3)] my-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-purple-800/40 pb-4 mb-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold flex-wrap">
              <span
                className={
                  pickerTeam === 'blue' ? 'text-sky-300' : 'text-rose-300'
                }
              >
                {pickerTeam === 'blue'
                  ? '청팀 (1P) 선택 차례'
                  : '홍팀 (2P) 선택 차례'}
              </span>
              <span className="text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="text-amber-300 tabular-nums">
                ROUND {round} 증강 선택
              </span>
              {hasPrismatic && (
                <>
                  <span className="text-slate-500" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-fuchsia-300">
                    양 팀 프리즘 동시 출현
                  </span>
                </>
              )}
            </div>
            <h2 className="font-display text-xl sm:text-2xl text-white mt-1.5 text-balance">
              초능력 증강을 하나 선택하세요
            </h2>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0 min-w-[160px]">
            <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
              <span className="text-slate-300">선택 제한 시간</span>
              <span
                className={`text-base font-black ${
                  isUrgent ? 'text-rose-400' : 'text-amber-300'
                }`}
              >
                {timeLeft}초
              </span>
            </div>
            <div className="w-full sm:w-44 h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  isUrgent
                    ? 'bg-gradient-to-r from-rose-500 to-orange-400'
                    : 'bg-gradient-to-r from-amber-400 to-cyan-400'
                }`}
                style={{ width: `${timeRatio * 100}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-400">
              시간 초과 시 무작위 자동 선택
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {choices.map((aug, idx) => {
            const tierClass =
              aug.tier === 'silver'
                ? 'tier-silver'
                : aug.tier === 'gold'
                  ? 'tier-gold'
                  : 'tier-prismatic';

            const tierTextColor =
              aug.tier === 'silver'
                ? 'text-slate-200'
                : aug.tier === 'gold'
                  ? 'text-amber-300'
                  : 'text-fuchsia-200';

            const canReroll = slotRerolls[idx] ?? false;

            return (
              <div
                key={`${idx}-${aug.id}`}
                style={{ animationDelay: `${idx * 60}ms` }}
                className={`${tierClass} animate-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-transform duration-150 hover:-translate-y-1`}
              >
                <button
                  type="button"
                  onClick={() => onPick(aug)}
                  className="text-left flex-1 flex flex-col justify-between cursor-pointer group focus-visible:outline-none"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3 text-xs font-bold gap-2">
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        <span className={tierTextColor}>
                          {aug.tierName} 등급
                        </span>
                        <span className="text-white/30" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={
                            aug.kind === 'active'
                              ? 'text-cyan-300'
                              : 'text-slate-300/80'
                          }
                        >
                          {aug.kind === 'active' ? '액티브' : '패시브'}
                        </span>
                      </div>
                      <span className="text-white/50 group-hover:text-white transition whitespace-nowrap">
                        선택하기 ➔
                      </span>
                    </div>
                    <div className="w-14 h-14 rounded-2xl bg-black/35 border border-white/10 flex items-center justify-center text-3xl mb-3 shadow-inner group-hover:scale-105 transition-transform">
                      {aug.icon}
                    </div>
                    <h3 className="font-display text-xl text-white mb-2">
                      {aug.name}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed break-keep">
                      {aug.desc}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-white/10 text-[11px] font-semibold text-amber-200/80">
                    {aug.kind === 'active'
                      ? '내 턴에 직접 버튼으로 발동'
                      : '이번 경기 동안 상시 적용'}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!canReroll}
                  onClick={() => onRerollSlot(idx)}
                  className="w-full py-2 px-3 rounded-xl bg-black/40 hover:bg-black/60 disabled:opacity-35 disabled:pointer-events-none border border-white/15 text-xs font-bold text-slate-100 flex items-center justify-center gap-1.5 transition whitespace-nowrap cursor-pointer"
                >
                  <span>🎲 이 증강 다시 뽑기</span>
                  <span className="text-amber-300 tabular-nums">
                    ({canReroll ? '1/1' : '0/1'})
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
