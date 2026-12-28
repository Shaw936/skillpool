import { useEffect, useId, useState } from 'react';
import { SHOT_HIGHLIGHT_EVENT, type ShotHighlightDetail as Highlight } from '../shotHighlights';
import './shotCallout.css';

export function useShotCallout(active: boolean, version: number) {
  const [shot, setShot] = useState<(Highlight & { id: number }) | null>(null);
  useEffect(() => {
    setShot(null);
    if (!active) return;
    let timer: number;
    let id = 0;
    function show(event: Event) {
      const detail = (event as CustomEvent<Highlight>).detail;
      window.clearTimeout(timer);
      setShot({ ...detail, id: ++id });
      timer = window.setTimeout(() => setShot(null), detail.finish ? 1450 : 1100);
    }
    window.addEventListener(SHOT_HIGHLIGHT_EVENT, show);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(SHOT_HIGHLIGHT_EVENT, show);
    };
  }, [active, version]);
  useEffect(() => {
    if (!shot?.finish) return;
    const skip = () => setShot(null);
    window.addEventListener('pointerdown', skip);
    window.addEventListener('keydown', skip);
    return () => {
      window.removeEventListener('pointerdown', skip);
      window.removeEventListener('keydown', skip);
    };
  }, [shot]);
  return shot;
}

export function ShotCallout({ shot }: { shot: Highlight }) {
  const id = useId();
  const { bank, pots, combo, finish } = shot;
  const multi = pots === 2 ? 'DOUBLE POT!' : pots === 3 ? 'TRIPLE POT!' : pots + ' BALLS!';
  const labels = [
    finish && 'FINISH!',
    pots >= 2 && multi,
    bank && 'BANK SHOT!',
    combo >= 2 && 'COMBO × ' + combo,
  ].filter((label): label is string => Boolean(label));
  const [title, ...extras] = labels;
  if (!title) return null;
  const tone = finish ? 'gold' : pots >= 2 ? 'orange' : bank ? 'cyan' : combo >= 5 ? 'red' : 'violet';
  const level = finish ? 4 : Math.min(4, Math.max(combo - 1, pots - 1, 1));
  return (
    <div className={`shot-callout shot-${tone}`} role="status" aria-label={labels.join(', ')}>
      <svg viewBox="0 0 600 200" aria-hidden="true"
        style={{ width: `min(${84 + 4 * level}%, ${450 + 40 * level}px, ${104 + level * 9}dvh)` }}>
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor="#fff" offset="0.24" />
            <stop stopColor="var(--ink)" offset="1" />
          </linearGradient>
        </defs>
        {!finish && (
          <g className="shot-wake" fill="currentColor">
            <path d="M-390 79 178 59 112 70Z M-195 116 255 88 142 105Z M-350 160 167 122 78 137Z"/>
            <path fill="white" d="M-165 91 152 71 63 82Z M-129 143 196 115 80 130Z"/>
          </g>
        )}
        <g className="shot-streak">
          <path d="M8 134 564 42 593 65 38 156Z" fill="currentColor" opacity=".28" />
          <path d="M0 152 600 52M0 161 600 61" stroke="currentColor" strokeWidth="2" />
          <path d="M28 127 248 88 84 122ZM554 82 411 106 522 92Z" fill="white"/>
        </g>
        {Array.from({ length: 4 + level * 3 }, (_, i) => (
          <g key={i} transform={`translate(300 100) rotate(${(i % 2) * 180 + (i * 13 % 37) - 20})`}>
            <path className="shot-spark" fill={i % 3 ? 'currentColor' : 'white'}
              style={{ animationDelay: (i % 5) * 29 + 'ms' }}
              d={`M${140 + i % 4 * 19} 0 l${20 + i % 3 * 12} -3 -9 6Z`}/>
          </g>
        ))}
        <g transform="translate(300 112) skewX(-12)" textAnchor="middle"
          fontSize={finish ? 94 : title.length > 10 ? 62 : 73} fontWeight="1000" letterSpacing="-2" strokeLinejoin="round">
          <text y="8" stroke="#100f1d" strokeWidth="11" fill="#100f1d">{title}</text>
          <text y="6" stroke="var(--depth)" strokeWidth="6" fill="var(--depth)">{title}</text>
          <text stroke="currentColor" strokeWidth="2" fill={`url(#${id})`}>{title}</text>
          {!finish && <text className="shot-glint" fill="white">{title}</text>}
        </g>
        {extras.length > 0 && (
          <text className="shot-extra" x="300" y="162" textAnchor="middle" fill="white" stroke="#10111f" strokeWidth="7"
            paintOrder="stroke" fontSize={extras.length > 2 ? 21 : 25} fontWeight="900" letterSpacing="1">{extras.join('  /  ')}</text>
        )}
      </svg>
    </div>
  );
}
