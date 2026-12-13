import React, { useEffect } from 'react';

interface CreditsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreditsModal: React.FC<CreditsModalProps> = ({
  isOpen,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="max-w-2xl w-full bg-[#181424] border-2 border-purple-500/45 rounded-3xl p-5 sm:p-7 shadow-[0_0_50px_rgba(139,92,246,0.28)] animate-card relative my-auto max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Credits 닫기"
          className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center text-sm font-bold transition cursor-pointer"
        >
          ✕
        </button>

        <div className="border-b border-purple-800/40 pb-4 mb-5 pr-10">
          <div className="text-xs font-bold text-amber-300">
            CREDITS & ATTRIBUTION
          </div>
          <h2 className="font-display text-2xl sm:text-3xl text-white mt-1">
            제작 크레딧 및 출처 표기
          </h2>
          <p className="text-xs text-slate-300/85 mt-1 break-keep">
            초능력 증강 알까기 프로젝트의 역할 분담, 참고 출처 및 AI 생성물 표기입니다.
          </p>
        </div>

        <div className="space-y-4 text-xs sm:text-sm text-slate-200 leading-relaxed">
          {/* 1. 내가 한 일 */}
          <section className="bg-[#211c33] border border-sky-500/30 rounded-2xl p-4">
            <h3 className="font-bold text-sky-300 text-sm mb-2 flex items-center gap-1.5">
              <span>👤</span>
              <span>내가 한 일 (기획 · 디렉팅 · 밸런스 설계)</span>
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-200/90 list-disc pl-4 break-keep">
              <li>
                한국 전통 알까기와 전략 증강 선택 시스템을 결합한 게임 콘셉트 및 규칙 기획
              </li>
              <li>
                팀당 바둑알 수(9알), 보드 크기 확대, 마찰력·미끄러짐 물리 밸런스 피드백 및 조정
              </li>
              <li>
                게임 밸런스 설계: 분열탄 3턴 쿨타임 제한, 프리즘 증강 양 팀 동시 출현 규칙, 신규 패시브·액티브 증강 추가 기획
              </li>
              <li>
                개별 증강 리롤, 증강 선택 40초 제한·턴당 20초 제한 시간, 은은한 배경음악(BGM) UX 요구사항 설계 및 검수
              </li>
              <li>
                플레이 테스트, 오류 제보 및 GitHub Pages 웹 게시 구성 관리
              </li>
            </ul>
          </section>

          {/* 2. AI가 한 일 */}
          <section className="bg-[#211c33] border border-fuchsia-500/30 rounded-2xl p-4">
            <h3 className="font-bold text-fuchsia-300 text-sm mb-2 flex items-center gap-1.5">
              <span>🤖</span>
              <span>AI가 한 일 (코드 구현 · 시스템 개발)</span>
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-200/90 list-disc pl-4 break-keep">
              <li>
                생성형 AI 코딩 어시스턴트를 활용하여 React · TypeScript · Tailwind CSS 기반 전체 웹 애플리케이션 코드 작성
              </li>
              <li>
                HTML5 Canvas 2D 기반 강체 충돌·탄성·마찰 물리 시뮬레이션 및 특수 시각 효과 렌더링 구현
              </li>
              <li>
                총 34종의 초능력 증강(패시브 29종, 액티브 5종) 로직과 AI 봇 조준·스킬 판단 알고리즘 구현
              </li>
              <li>
                Web Audio API를 이용한 효과음 및 로우패스 필터링 배경음악(BGM) 실시간 합성 코드 작성
              </li>
              <li>
                GitHub Actions 자동 빌드·배포 워크플로우 및 상대 경로 빌드 설정 지원
              </li>
            </ul>
          </section>

          {/* 3. AI로 만든 이미지 표시 */}
          <section className="bg-[#211c33] border border-emerald-500/30 rounded-2xl p-4">
            <h3 className="font-bold text-emerald-300 text-sm mb-2 flex items-center gap-1.5">
              <span>🖼️</span>
              <span>AI로 만든 이미지 사용 여부 및 표시</span>
            </h3>
            <div className="space-y-1.5 text-xs text-slate-200/90 break-keep">
              <p>
                <strong className="text-emerald-200">
                  AI 생성 이미지 사용 여부: 사용하지 않음 (0건)
                </strong>
              </p>
              <p>
                본 웹페이지에 표시되는 바둑판, 청/홍 바둑알, 충격파·블랙홀·번개·레이저·시한 폭탄 등의 모든 그래픽 요소는 AI 이미지 생성 도구로 만든 비트맵 이미지(`.png`, `.jpg` 등)가 아니며,{' '}
                <strong className="text-white">
                  HTML5 Canvas 2D 도형·그라데이션 코드, CSS 스타일, 표준 유니코드 이모지(Emoji)
                </strong>
                로 브라우저에서 직접 그려집니다.
              </p>
            </div>
          </section>

          {/* 4. 출처 */}
          <section className="bg-[#211c33] border border-amber-500/30 rounded-2xl p-4">
            <h3 className="font-bold text-amber-300 text-sm mb-2 flex items-center gap-1.5">
              <span>📚</span>
              <span>출처 및 사용 오픈소스 (Sources)</span>
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-200/90 list-disc pl-4 break-keep">
              <li>
                <strong>게임 시스템 영감</strong>: 전략 증강 카드 선택 메커니즘은 Riot Games{' '}
                <em>Teamfight Tactics (TFT)</em>의 증강 시스템에서 영감을 받았으며, 초기 HTML 프로토타입(`tft.html`)을 바탕으로 React 프로젝트로 확장·재구축함
              </li>
              <li>
                <strong>웹 폰트</strong>: Google Fonts — <em>Black Han Sans</em>,{' '}
                <em>Noto Sans KR</em> (SIL Open Font License 1.1)
              </li>
              <li>
                <strong>오픈소스 라이브러리</strong>: React (MIT), TypeScript (Apache-2.0), Vite (MIT), Tailwind CSS (MIT)
              </li>
              <li>
                <strong>그래픽 및 사운드</strong>: HTML5 Canvas 2D API · Web Audio API 브라우저 표준 기술 사용 (외부 이미지·음원 파일 미사용)
              </li>
            </ul>
          </section>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs sm:text-sm transition whitespace-nowrap cursor-pointer"
          >
            확인하고 닫기
          </button>
        </div>
      </div>
    </div>
  );
};
