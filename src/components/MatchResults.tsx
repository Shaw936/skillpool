import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Anchor, ArrowLeft, Bomb, ChevronsRight, Clock3, Crown, Eye, Flame, Ghost, Layers, RotateCcw, Snowflake, Waypoints, Zap } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { TRANSLATIONS, type Locale } from '../i18n/translations';
import { getGrade, getSeatGrade, getSeatRecap, getSideRecap, type BestShot, type SideRecap } from '../matchRecap';
import type { TeamSeatId } from '../network/types';
import { formatCharacterName } from '../skills/skillManager';
import type { CharacterId, MatchState, PlayerId } from '../types/game';
import './matchResults.css';

const identity = {
  lawrence: ['#ff984f', Flame], jebson: ['#59cafa', Eye], yun: ['#bc9aff', Ghost],
  rudeus: ['#4be3d2', Layers], esdeath: ['#92deff', Snowflake], reze: ['#ff7692', Bomb],
  mikasa: ['#51e6a8', Anchor], celeste: ['#ee91fc', ChevronsRight],
  weaver: ['#f5c451', Waypoints],
} as const;

type Member = { seatId?: TeamSeatId; name: string; characterId: CharacterId; isMe?: boolean };
interface Props {
  match: MatchState;
  characters: Record<PlayerId, CharacterId>;
  teams: Record<PlayerId, Member[] | undefined>;
  locale: Locale;
  seconds: number;
  online: boolean;
  me: PlayerId | null;
  ready: boolean;
  invited: boolean;
  back: () => void;
  replay: () => void;
}

function accolade(r: SideRecap, shotsTaken: number, foulsCommitted: number, snooker: boolean, zh: boolean) {
  const choices: [number, string, string][] = [
    [snooker && r.bestBreak >= 15 ? r.bestBreak / 5 : 0, '得分指挥家', 'In Rhythm'],
    [r.maxPots >= 2 ? r.maxPots * 1.7 : 0, '一杆多响', 'Pocket Party'],
    [r.banks * 2.6, '借墙高手', 'Rail Whisperer'],
    [r.skillPots * 2.4, '绝招入袋', 'Signature Touch'],
    [r.bestCombo >= 2 ? r.bestCombo : 0, '连击引擎', 'On a Roll'],
    [r.pots >= 1 && shotsTaken >= 3 && !foulsCommitted ? 1.8 : 0, '干净利落', 'Clean Lines'],
    [r.pots ? 1 : 0, '破局好手', 'Line Finder'],
    [shotsTaken && !foulsCommitted ? .8 : 0, '稳稳出杆', 'Steady Hand'],
    [shotsTaken ? .5 : 0, '再战派', 'Challenger'],
    [0.1, '蓄势待发', 'On Deck'],
  ];
  const best = choices.reduce((a,b) => a[0] >= b[0] ? a : b);
  return best[zh ? 1 : 2];
}

function Laurel() {
  return <svg className="rs-laurel" viewBox="0 0 27 32" fill="currentColor" aria-hidden="true">
    <path d="M24 30Q3 23 8 5Q4 23 24 29Z"/>
    <path d="M8 9Q6 4 12 0Q12 5 8 9M7 16Q1 13 2 6Q7 9 7 16M8 17Q8 10 14 8Q13 14 8 17M11 23Q3 22 0 15Q7 17 11 23M12 23Q9 17 16 14Q16 19 12 23M19 29Q10 31 5 24Q14 24 19 29M19 28Q13 24 19 19Q21 23 19 28"/>
  </svg>;
}

// Keep frame updates local to the two rows of primary numbers.
function ResultStats({ stats, instant }: { stats: [string, number, string?][]; instant: boolean }) {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (instant) return;
    const start = performance.now() + 430;
    let frame: number;
    function update(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / 320));
      setProgress(1 - (1 - t) ** 2);
      if (t < 1) frame = requestAnimationFrame(update);
    }
    const timer = window.setTimeout(() => { frame = requestAnimationFrame(update); }, 420);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [instant]);
  return <div className="rs-stats">{stats.map(([label, value, prefix = '']) =>
    <div key={label}>
      <b aria-hidden="true">{prefix}{instant ? value : Math.round(value * progress)}</b>
      <span className="sr-only">{prefix}{value} </span>{label}
    </div>
  )}</div>;
}

export function MatchResults({ match, characters, teams, locale, seconds, online, me, ready, invited, back, replay }: Props) {
  const zh = locale === 'zh';
  const { modal, online: room } = TRANSLATIONS[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [skip, setSkip] = useState(false);
  const winner = match.winner!;
  const sides: PlayerId[] = me === 2 ? [2,1] : [1,2];
  const snooker = match.snooker;
  const title = !me ? 'MATCH COMPLETE' : me === winner ? 'VICTORY!' : 'GOOD GAME';
  const roster = (id: PlayerId): Member[] => teams[id] ?? [{ name: match.players[id].name, characterId: characters[id] }];
  const name = (id: PlayerId) => roster(id).map(m => m.name).join(' / ');
  const paired = (id: PlayerId) => (teams[id]?.length ?? 0) > 1;
  // 2v2 (and 2v1): one card per person, with that seat's own totals. 1v1 keeps exactly two team cards.
  const cards = sides.flatMap(teamId =>
    roster(teamId)
      .slice()
      .sort((a, b) => Number(!!b.isMe) - Number(!!a.isMe))
      .map((member, index) => {
        const p = match.players[teamId];
        const seat = paired(teamId) && member.seatId ? member.seatId : null;
        const seatRecap = seat ? getSeatRecap(match, seat, teamId) : null;
        const r: SideRecap = seatRecap ?? getSideRecap(match, teamId);
        const shotsTaken = seatRecap ? seatRecap.shotsTaken : p.shotsTaken;
        const foulsCommitted = seatRecap ? seatRecap.foulsCommitted : p.foulsCommitted;
        const shot: BestShot | undefined = seatRecap ? seatRecap.bestShot : match.bestShots?.[teamId];
        return {
          key: seat ?? `${teamId}-${index}`,
          teamId,
          member,
          paired: paired(teamId),
          won: winner === teamId,
          recap: r,
          shotsTaken,
          foulsCommitted,
          shot,
          grade: seat ? getSeatGrade(match, seat, teamId) : getGrade(match, teamId),
          award: accolade(r, shotsTaken, foulsCommitted, Boolean(snooker), zh),
        };
      })
  );
  const multiple = cards.length > 2;
  const mine = cards.filter(c => c.member.isMe || (!c.paired && c.teamId === me));
  const gradePool = (mine.length ? mine : cards).map(c => c.grade);
  const grade = gradePool.includes('S+') ? 'S+' : gradePool.includes('S') ? 'S' : gradePool[0];
  const kind = !me ? 'local' : me === winner ? 'win' : 'good';
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector('h2')?.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  useEffect(() => {
    if (skip) return;
    const entry = reduced ? undefined : window.setTimeout(() => soundEngine.playResultEntry(kind), 110);
    const stamp = window.setTimeout(() => soundEngine.playGradeReveal(grade), reduced ? 0 : 515);
    const honor = reduced ? undefined : window.setTimeout(() => soundEngine.playHonorReveal(kind === 'good'), 840);
    return () => {
      window.clearTimeout(entry);
      window.clearTimeout(stamp);
      window.clearTimeout(honor);
    };
  }, [skip, kind, grade, reduced]);
  const duration = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2,'0')).join(':');
  return (
    <dialog ref={dialog} style={{ '--winner-side': sides[0] === winner ? -1 : 1 } as CSSProperties} className={'results' + (multiple ? ' results-many' : '') + (skip ? ' instant' : '')} aria-labelledby="result-title"
      onCancel={e => { e.preventDefault(); setSkip(true); }}
      onClick={() => setSkip(true)} onKeyDown={() => setSkip(true)}>
      <div className="rs-wrap">
        <header>
          <div className="rs-meta">
            <b>SKILL POOL</b><span>{snooker ? zh ? '斯诺克' : 'Snooker' : zh ? '美式八球' : '8-Ball'}</span>
            <span>{online ? zh ? '联机' : 'Online' : zh ? '本地' : 'Local'}</span>
            <span><Clock3/>{duration}</span>
          </div>
          <h2 id="result-title" className={!me ? "silver" : me === winner ? "gold" : "blue"} tabIndex={-1}>{title}</h2>
          <div className="rs-win"><Crown/>{zh ? name(winner) + ' 获胜' : name(winner) + ' wins'}{snooker && '  ·  ' + snooker.scores[winner] + ' – ' + snooker.scores[winner === 1 ? 2 : 1]}</div>
        </header>
        <div className={'rs-grid' + (multiple ? ' rs-grid-many' : '')} style={{ '--cols': cards.length } as CSSProperties}>
          {cards.map(card => {
            const { teamId, member, paired, recap: r, grade, award, shot } = card;
            const [accent, Icon] = identity[member.characterId];
            const moment = shot && [
              shot.bank && (zh ? '翻袋' : 'Bank'),
              shot.pots > 1 && (zh ? '一杆' + shot.pots + '球' : shot.pots + ' pots'),
              shot.combo > 1 && (zh ? '连击 ×' : 'Combo ×') + shot.combo,
              shot.skill && (zh ? '技能进球' : 'Skill pot'),
              shot.finish && (zh ? '收官' : 'Finish'),
            ].filter(Boolean).slice(0, 3).join(' · ');
            const stats: [string, number, string?][] = [
              [zh ? '合法进球' : 'Pots', r.pots], [zh ? '最高连击' : 'Best combo', r.bestCombo, '×'],
              [zh ? '单杆最多' : 'Most in one', r.maxPots], [zh ? '高光杆数' : 'Highlights', r.highlights],
            ];
            const tag = member.isMe
              ? zh ? '我' : 'YOU'
              : paired
                ? me === teamId
                  ? zh ? '队友' : 'ALLY'
                  : me ? zh ? '对手' : 'RIVAL' : 'P' + teamId
                : me === teamId ? zh ? '我' : 'YOU' : 'P' + teamId;
            return <article key={card.key} className={card.won ? 'rs-winner' : undefined} style={{ '--accent': accent } as CSSProperties}>
              <div className="rs-top">
                <Icon className="rs-water" strokeWidth={1.25}/>
                <div className="rs-id">
                  <div className="rs-tag">{tag}
                    {card.won && <b><Crown/>{zh ? '胜者' : 'WINNER'}</b>}</div>
                  <h3 title={member.name}>{member.name}</h3>
                  <div className="rs-hero">
                    <span style={{color: accent}}><Icon/>{formatCharacterName(member.characterId, locale)}</span>
                  </div>
                </div>
                <div className={'rs-grade' + (grade.startsWith('S') ? ' rare' : '')} aria-label={(zh ? '评级 ' : 'Grade ') + grade}>
                  <strong>{grade[0]}{grade === 'S+' && <sup>+</sup>}</strong>
                </div>
              </div>
              <ResultStats stats={stats} instant={skip || reduced} />
              <div className="rs-detail">
                {snooker && <span>{zh ? '最高单杆' : 'Break'} <b>{r.bestBreak}</b></span>}
                <span>{zh ? '翻袋' : 'Banks'} <b>{r.banks}</b></span>
                <span>{zh ? '技能进球' : 'Skill pots'} <b>{r.skillPots}</b></span>
                <span>{zh ? '出杆' : 'Shots'} <b>{card.shotsTaken}</b></span>
                <span>{zh ? '犯规' : 'Fouls'} <b>{card.foulsCommitted}</b></span>
              </div>
              <div className="rs-honors">
                <div className="rs-award"><strong><Laurel/>{award}<Laurel/></strong></div>
                {shot && <div className="rs-moment"><Zap/><span>{zh ? '第 ' + shot.number + ' 杆' : 'Shot ' + shot.number}</span>　{moment}</div>}
              </div>
            </article>;
          })}
        </div>
        <footer>
          {online && me && (ready || invited) && <p role="status">{ready ? room.rematchRequested : room.opponentWantsRematch}</p>}
          <button onClick={back}><ArrowLeft/>{online ? room.returnToRoom : modal.changeRoster}</button>
          {(!online || me) && <button disabled={ready} onClick={replay}>{ready ? <RotateCcw/> : <Zap/>}
            {ready ? room.waitingRematchConfirm : invited ? room.acceptRematch : modal.rematch}</button>}
        </footer>
      </div>
    </dialog>
  );
}
