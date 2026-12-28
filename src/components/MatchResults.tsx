import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Anchor, ArrowLeft, Bomb, ChevronsRight, Clock3, Crown, Eye, Flame, Ghost, Layers, RotateCcw, Snowflake, Sparkles, Zap } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { TRANSLATIONS, type Locale } from '../i18n/translations';
import { getGrade, getSideRecap } from '../matchRecap';
import { formatCharacterName } from '../skills/skillManager';
import type { CharacterId, MatchState, PlayerId } from '../types/game';
import './matchResults.css';

const identity = {
  lawrence: ['#ff984f', Flame], jebson: ['#59cafa', Eye], yun: ['#bc9aff', Ghost],
  rudeus: ['#4be3d2', Layers], esdeath: ['#92deff', Snowflake], reze: ['#ff7692', Bomb],
  mikasa: ['#51e6a8', Anchor], celeste: ['#ee91fc', ChevronsRight],
} as const;

type Member = { name: string; characterId: CharacterId; isMe?: boolean };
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

function accolade(match: MatchState, id: PlayerId, zh: boolean) {
  const r = getSideRecap(match, id);
  const { shotsTaken, foulsCommitted } = match.players[id];
  const choices: [number, string, string][] = [
    [match.snooker && r.bestBreak >= 15 ? r.bestBreak / 5 : 0, '得分指挥家', 'In Rhythm'],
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

export function MatchResults({ match, characters, teams, locale, seconds, online, me, ready, invited, back, replay }: Props) {
  const zh = locale === 'zh';
  const { modal, online: room } = TRANSLATIONS[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const [skip, setSkip] = useState(false);
  const winner = match.winner!;
  const sides: PlayerId[] = me === 2 ? [2,1] : [1,2];
  const snooker = match.snooker;
  const title = !me ? 'MATCH COMPLETE' : me === winner ? 'VICTORY!' : 'GOOD GAME';
  const roster = (id: PlayerId) => teams[id] ?? [{ name: match.players[id].name, characterId: characters[id] }];
  const name = (id: PlayerId) => roster(id).map(m => m.name).join(' / ');
  const grades = (me ? [me] : sides).map(id => getGrade(match,id));
  const grade = grades.includes('S+') ? 'S+' : grades.includes('S') ? 'S' : grades[0];
  const kind = !me ? 'local' : me === winner ? 'win' : 'good';
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector('h2')?.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  useEffect(() => {
    if (skip) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const entry = reduced ? undefined : window.setTimeout(() => soundEngine.playResultEntry(kind), 60);
    const stamp = window.setTimeout(() => soundEngine.playGradeReveal(grade), reduced ? 0 : 500);
    return () => {
      window.clearTimeout(entry);
      window.clearTimeout(stamp);
    };
  }, [skip, kind, grade]);
  const duration = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2,'0')).join(':');
  return (
    <dialog ref={dialog} className={'results' + (skip ? ' instant' : '')} aria-labelledby="result-title"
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
        <div className="rs-grid">
          {sides.map(id => {
            const r = getSideRecap(match, id);
            const p = match.players[id];
            const members = roster(id).slice().sort((a,b) => Number(!!b.isMe) - Number(!!a.isMe));
            const [accent, Icon] = identity[members[0].characterId];
            const grade = getGrade(match,id);
            const award = accolade(match,id,zh);
            const shot = match.bestShots?.[id];
            const moment = shot && [
              shot.bank && (zh ? '翻袋' : 'Bank'),
              shot.pots > 1 && (zh ? '一杆' + shot.pots + '球' : shot.pots + ' pots'),
              shot.combo > 1 && (zh ? '连击 ×' : 'Combo ×') + shot.combo,
              shot.skill && (zh ? '技能进球' : 'Skill pot'),
              shot.finish && (zh ? '收官' : 'Finish'),
            ].filter(Boolean).slice(0, 3).join(' · ');
            const stats = [
              [zh ? '合法进球' : 'Pots', r.pots], [zh ? '最高连击' : 'Best combo', '×' + r.bestCombo],
              [zh ? '单杆最多' : 'Most in one', r.maxPots], [zh ? '高光杆数' : 'Highlights', r.highlights],
            ];
            return <article key={id} style={{ '--accent': accent } as CSSProperties}>
              <div className="rs-top">
                <Icon className="rs-water" strokeWidth={1.25}/>
                <div className="rs-id">
                  <div className="rs-tag">{me === id ? members.length > 1 ? zh ? '我方' : 'MY TEAM' : zh ? '我' : 'YOU' : 'P' + id}
                    {winner === id && <b><Crown/>{zh ? '胜者' : 'WINNER'}</b>}</div>
                  <h3 title={name(id)}>{members.map(m => m.name).join(' / ')}</h3>
                  <div className="rs-hero">{members.map(({characterId: c},i) => {
                    const [color, Mark] = identity[c];
                    return <span key={i} style={{color}}><Mark/>{formatCharacterName(c,locale)}</span>;
                  })}</div>
                </div>
                <div className={'rs-grade' + (grade.startsWith('S') ? ' rare' : '')} aria-label={(zh ? '评级 ' : 'Grade ') + grade}>
                  <strong>{grade}</strong>
                </div>
              </div>
              <div className="rs-stats">{stats.map(([label,value]) => <div key={label}><b>{value}</b>{label}</div>)}</div>
              <div className="rs-detail">
                {snooker && <span>{zh ? '最高单杆' : 'Break'} <b>{r.bestBreak}</b></span>}
                <span>{zh ? '翻袋' : 'Banks'} <b>{r.banks}</b></span>
                <span>{zh ? '技能进球' : 'Skill pots'} <b>{r.skillPots}</b></span>
                <span>{zh ? '出杆' : 'Shots'} <b>{p.shotsTaken}</b></span>
                <span>{zh ? '犯规' : 'Fouls'} <b>{p.foulsCommitted}</b></span>
              </div>
              {shot && <div className="rs-moment"><Zap/>{zh ? '第 ' + shot.number + ' 杆' : 'Shot ' + shot.number}　{moment}</div>}
              <div className="rs-award"><strong><Sparkles/>{award}</strong></div>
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
