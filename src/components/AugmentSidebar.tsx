import React from 'react';
import { Augment, Team } from '../types/game';
import { STONES_PER_TEAM } from '../data/augments';

interface AugmentSidebarProps {
  team: Team;
  title: string;
  aliveCount: number;
  augments: Augment[];
  augmentStatus?: Record<string, string>;
  emptyText: string;
  className?: string;
}

export const AugmentSidebar: React.FC<AugmentSidebarProps> = ({
  team,
  title,
  aliveCount,
  augments,
  augmentStatus,
  emptyText,
  className = '',
}) => {
  const isBlue = team === 'blue';

  return (
    <aside
      className={`bg-[#1b1729]/90 border rounded-2xl p-4 shadow-lg ${
        isBlue ? 'border-blue-500/30' : 'border-rose-500/30'
      } ${className}`}
    >
      <div
        className={`flex items-center justify-between border-b pb-2.5 mb-3 ${
          isBlue ? 'border-blue-900/40' : 'border-rose-900/40'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-3.5 h-3.5 rounded-full shrink-0 shadow ${
              isBlue
                ? 'bg-gradient-to-br from-sky-300 to-blue-600'
                : 'bg-gradient-to-br from-rose-300 to-red-600'
            }`}
          />
          <h2
            className={`font-bold text-sm truncate ${
              isBlue ? 'text-blue-200' : 'text-rose-200'
            }`}
          >
            {title}
          </h2>
        </div>
        <span
          className={`text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${
            isBlue ? 'text-sky-300' : 'text-rose-300'
          }`}
        >
          생존 {aliveCount}/{STONES_PER_TEAM}알
        </span>
      </div>

      <div className="space-y-2 max-h-48 lg:max-h-[580px] overflow-y-auto pr-1">
        {augments.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-6 bg-slate-900/40 rounded-xl border border-dashed border-slate-700 break-keep px-2">
            {emptyText}
          </div>
        ) : (
          augments.map((aug) => {
            const borderCol =
              aug.tier === 'silver'
                ? 'border-slate-400/50'
                : aug.tier === 'gold'
                  ? 'border-amber-400/60'
                  : 'border-fuchsia-400/70';
            const tierCol =
              aug.tier === 'silver'
                ? 'text-slate-300'
                : aug.tier === 'gold'
                  ? 'text-amber-300'
                  : 'text-fuchsia-300';
            const statusText = augmentStatus?.[aug.id];

            return (
              <div
                key={aug.id}
                className={`p-2.5 rounded-xl bg-slate-900/80 border ${borderCol} flex items-start gap-2.5`}
              >
                <div className="text-xl shrink-0 mt-0.5">{aug.icon}</div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs flex-wrap">
                    <span className="font-bold text-white truncate">
                      {aug.name}
                    </span>
                    <span
                      className={`text-[11px] font-bold shrink-0 ${tierCol}`}
                    >
                      · {aug.tierName}
                    </span>
                    {aug.kind === 'active' && (
                      <span className="text-[11px] font-bold text-amber-300 shrink-0">
                        · 액티브
                      </span>
                    )}
                    {statusText && (
                      <span className="text-[11px] font-semibold text-cyan-300 tabular-nums shrink-0">
                        · {statusText}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-300/85 leading-snug mt-0.5 break-keep">
                    {aug.desc}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
