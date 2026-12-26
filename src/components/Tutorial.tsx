import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, GraduationCap, PartyPopper } from 'lucide-react';
import type { LadderRung, PLCSnapshot } from '../engine/PLCScanEngine';
import { TUTORIAL_FINISH, TUTORIAL_STEPS, TUTORIAL_TEXT, tutorialView } from '../data/tutorial';
import type { Locale } from '../i18n/translations';

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface TutorialProps {
  /** 0 = welcome, 1..n = steps, TUTORIAL_FINISH = finish card. */
  step: number;
  snapshot: PLCSnapshot;
  rungs: LadderRung[];
  locale: Locale;
  /** The learner's own program waits in the background and comes back at the end. */
  hasOwnProgram: boolean;
  onBegin: () => void;
  onNext: () => void;
  onStepDone: () => void;
  onExit: () => void;
  onPlayMission: () => void;
  onToggleLocale: () => void;
}

const GAP = 12;
const HAND = 58;
const PAD = 6;
const EDGE = 8;

/** Puts the card on the side of the target with enough room, clear of the hand. */
export function placeCard(
  target: Box | null,
  card: { width: number; height: number },
  view: { width: number; height: number },
  handSide: 'below' | 'above' | null
): { left: number; top: number } {
  const clampX = (x: number) => Math.max(EDGE, Math.min(view.width - card.width - EDGE, x));
  const clampY = (y: number) => Math.max(EDGE, Math.min(view.height - card.height - EDGE, y));
  if (!target) return { left: clampX((view.width - card.width) / 2), top: clampY((view.height - card.height) / 2) };

  const centerX = clampX(target.left + target.width / 2 - card.width / 2);
  const centerY = clampY(target.top + target.height / 2 - card.height / 2);
  const right = target.left + target.width;
  const bottom = target.top + target.height;
  const below = GAP + (handSide === 'below' ? HAND : 0);
  const above = GAP + (handSide === 'above' ? HAND : 0);
  const side = GAP + HAND / 2;
  const options = [
    { room: view.height - EDGE - bottom - below - card.height, left: centerX, top: bottom + below },
    { room: target.top - above - card.height - EDGE, left: centerX, top: target.top - above - card.height },
    { room: view.width - EDGE - right - side - card.width, left: right + side, top: centerY },
    { room: target.left - side - card.width - EDGE, left: target.left - side - card.width, top: centerY },
  ];
  const best = options.find((o) => o.room >= 0) ?? options.reduce((a, b) => (b.room > a.room ? b : a));
  return { left: clampX(best.left), top: clampY(best.top) };
}

const HandPointer: React.FC<{ flipped: boolean }> = ({ flipped }) => (
  <svg viewBox="0 0 48 56" width="48" height="56" className={flipped ? 'rotate-180' : ''}>
    <path
      d="M15 6a5 5 0 0 1 10 0v17l12 2.6a7 7 0 0 1 5.5 7.6l-1.1 9A9 9 0 0 1 32.500 50H20.500a9 9 0 0 1-7.200-3.600L4.300 34.300a4.300 4.300 0 0 1 6.500-5.600L15 32.500z"
      fill="#fff"
      stroke="#0f172a"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <path d="M31 25.500v7M25 24v8" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const Tutorial: React.FC<TutorialProps> = ({
  step,
  snapshot,
  rungs,
  locale,
  hasOwnProgram,
  onBegin,
  onNext,
  onStepDone,
  onExit,
  onPlayMission,
  onToggleLocale,
}) => {
  const current = TUTORIAL_STEPS[step - 1];
  const text = (key: keyof typeof TUTORIAL_TEXT) => TUTORIAL_TEXT[key][locale];
  const cardRef = useRef<HTMLDivElement>(null);
  const [praising, setPraising] = useState(false);
  const reachedRef = useRef(false);
  const [host, setHost] = useState<HTMLElement>(document.body);
  const [dialogHasTarget, setDialogHasTarget] = useState(false);
  const [box, setBox] = useState<Box | null>(null);
  const [screen, setScreen] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  const dialogOpen = host !== document.body;
  const view = current ? tutorialView(current, snapshot, rungs, { open: dialogOpen, hasTarget: dialogHasTarget }) : null;
  const selector = view?.selector ?? null;
  const dialogTarget = current?.dialogTarget;

  // A step counts once its goal was reached and the buttons are let go again, so
  // the spotlight never moves away under a finger that is still pressing.
  const holding = snapshot.manualInputs.some(Boolean);
  if (current?.done?.(snapshot, rungs)) reachedRef.current = true;
  const reached = Boolean(current?.done) && reachedRef.current && !holding;

  useEffect(() => {
    if (!reached || praising) return;
    setPraising(true);
    onStepDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reached, praising]);

  // Its own effect: another key press while praising must not cancel the timer
  useEffect(() => {
    if (!praising || !current) return;
    const timer = window.setTimeout(() => {
      reachedRef.current = false;
      setPraising(false);
      onNext();
    }, current.praiseMs);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [praising]);

  // The page scrolls, resizes and opens dialogs on its own, so follow the target
  useLayoutEffect(() => {
    let scrolledTo: Element | null = null;
    const follow = () => {
      const { innerWidth: width, innerHeight: height } = window;
      setScreen((old) => (old.width === width && old.height === height ? old : { width, height }));
      // A modal dialog makes everything outside it inert: the guide has to live inside
      const dialog = document.querySelector<HTMLElement>('dialog[open]');
      setHost(dialog ?? document.body);
      setDialogHasTarget(Boolean(dialogTarget && dialog?.querySelector(dialogTarget)));
      const el = selector ? (dialog ?? document).querySelector(selector) : null;
      if (el && el !== scrolledTo) {
        scrolledTo = el;
        el.scrollIntoView({ block: 'center', inline: 'center' });
      }
      const r = el?.getBoundingClientRect();
      const next = r && r.width > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
      setBox((old) =>
        old && next && Object.keys(next).every((k) => Math.abs(old[k as keyof Box] - next[k as keyof Box]) < 0.5)
          ? old
          : next
      );
    };
    follow();
    const timer = window.setInterval(follow, 120);
    const onResize = () => {
      scrolledTo = null;
      follow();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [selector, dialogTarget]);

  const readOnly = Boolean(current && !current.done);
  const target = current && !praising ? box : null;
  const handSide =
    target && !readOnly
      ? target.top + target.height + HAND < screen.height
        ? ('below' as const)
        : ('above' as const)
      : null;

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const size = { width: card.offsetWidth, height: card.offsetHeight };
    const next = praising
      ? { left: (screen.width - size.width) / 2, top: screen.height - size.height - 16 }
      : placeCard(target, size, screen, handSide);
    setPos((old) => (old && old.left === next.left && old.top === next.top ? old : next));
  }, [target, handSide, praising, locale, step, host, view?.title, screen]);

  const hole = target && {
    left: target.left - PAD,
    top: target.top - PAD,
    right: target.left + target.width + PAD,
    bottom: target.top + target.height + PAD,
  };

  const primary =
    'rounded-lg bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400';
  const secondary =
    'rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:border-sky-400';

  const header = (
    <div className="mb-1.5 flex items-center justify-between gap-3">
      {current ? (
        <div className="flex items-center gap-1" aria-label={`${step} / ${TUTORIAL_STEPS.length}`}>
          {TUTORIAL_STEPS.map((s, i) => (
            <span
              key={s.id}
              className={`h-1.5 rounded-full transition-all ${
                i < step - 1 ? 'w-1.5 bg-emerald-400' : i === step - 1 ? 'w-4 bg-sky-400' : 'w-1.5 bg-slate-600'
              }`}
            />
          ))}
        </div>
      ) : (
        <GraduationCap className="h-6 w-6 text-sky-400" />
      )}
      <div className="flex items-center gap-1">
        <button
          type="button"
          lang={locale === 'en' ? 'hi' : 'en'}
          onClick={onToggleLocale}
          className="rounded-md px-2 py-1 text-[11px] font-bold text-amber-300 hover:bg-slate-800"
        >
          {locale === 'en' ? 'हिंदी' : 'English'}
        </button>
        {step < TUTORIAL_FINISH && (
          <button
            type="button"
            onClick={onExit}
            className="rounded-md px-2 py-1 text-[11px] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            {text('skip')}
          </button>
        )}
      </div>
    </div>
  );

  let content: React.ReactNode;
  if (praising && current) {
    content = (
      <p className="flex items-center gap-2 text-sm font-bold text-emerald-300">
        <Check className="h-5 w-5 shrink-0" /> {current.praise[locale]}
      </p>
    );
  } else if (current && view) {
    content = (
      <>
        {header}
        <h2 className="text-sm font-bold text-white">{view.title[locale]}</h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">{view.body[locale]}</p>
        {readOnly && (
          <div className="mt-2.5 flex justify-end">
            <button type="button" onClick={onNext} className={primary}>
              {text('next')}
            </button>
          </div>
        )}
      </>
    );
  } else if (step === 0) {
    content = (
      <>
        {header}
        <h2 className="text-base font-bold text-white">{text('welcomeTitle')}</h2>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{text('welcomeBody')}</p>
        <div className="mt-3 flex justify-end">
          <button type="button" autoFocus onClick={onBegin} className={primary}>
            {text('begin')}
          </button>
        </div>
      </>
    );
  } else {
    content = (
      <>
        <PartyPopper className="mb-1.5 h-6 w-6 text-amber-300" />
        <h2 className="text-base font-bold text-white">{text('finishTitle')}</h2>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{text('finishBody')}</p>
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {hasOwnProgram ? (
            <button type="button" onClick={onExit} className={primary}>
              {text('backToProgram')}
            </button>
          ) : (
            <>
              <button type="button" onClick={onExit} className={secondary}>
                {text('explore')}
              </button>
              <button type="button" onClick={onPlayMission} className={primary}>
                {text('playMission')}
              </button>
            </>
          )}
        </div>
      </>
    );
  }

  // Four panels leave a hole over the target: only the right control can be pressed
  const shade = 'pointer-events-auto absolute bg-slate-950/60';

  return createPortal(
    <div data-testid="tutorial" className="pointer-events-none fixed inset-0 z-[60] text-slate-100">
      {hole ? (
        <>
          <div className={`${shade} inset-x-0 top-0`} style={{ height: Math.max(0, hole.top) }} />
          <div className={`${shade} inset-x-0 bottom-0`} style={{ top: hole.bottom }} />
          <div
            className={`${shade} left-0`}
            style={{ top: hole.top, height: hole.bottom - hole.top, width: Math.max(0, hole.left) }}
          />
          <div
            className={`${shade} right-0`}
            style={{ top: hole.top, height: hole.bottom - hole.top, left: hole.right }}
          />
          <div
            className={`tutorial-ring absolute rounded-xl ${readOnly ? 'pointer-events-auto' : ''}`}
            style={{
              left: hole.left,
              top: hole.top,
              width: hole.right - hole.left,
              height: hole.bottom - hole.top,
            }}
          />
        </>
      ) : (
        <div className={`pointer-events-auto absolute inset-0 ${praising ? '' : 'bg-slate-950/70'}`} />
      )}

      <div
        ref={cardRef}
        role="dialog"
        aria-live="polite"
        aria-label={view ? view.title[locale] : text(step === 0 ? 'welcomeTitle' : 'finishTitle')}
        className="pointer-events-auto absolute w-max max-w-[min(calc(100vw-16px),330px)] rounded-2xl border border-sky-400/70 bg-slate-900 p-3 shadow-2xl"
        style={pos ? { left: pos.left, top: pos.top } : { visibility: 'hidden' }}
      >
        {content}
      </div>

      {target && handSide && (
        <div
          data-testid="tutorial-hand"
          aria-hidden="true"
          className="absolute"
          style={{
            left: target.left + target.width / 2 - (handSide === 'below' ? 20 : 28),
            top: handSide === 'below' ? target.top + target.height * 0.6 : target.top + target.height * 0.4 - 56,
          }}
        >
          <div className={handSide === 'below' ? 'tutorial-hand' : 'tutorial-hand-above'}>
            <HandPointer flipped={handSide === 'above'} />
          </div>
        </div>
      )}
    </div>,
    host
  );
};
