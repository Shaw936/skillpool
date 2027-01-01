import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  BarChart3,
  Bomb,
  ChevronsRight,
  Database,
  Eye,
  Flame,
  Ghost,
  Layers,
  Loader2,
  RefreshCw,
  Snowflake,
  Waypoints,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import { TRANSLATIONS, type Locale } from '../i18n/translations';
import {
  OnlineStatsError,
  fetchOnlineCharacterStats,
  fetchOnlineVersions,
  gradeFromAveragePoints,
  mergeCharacterStatsRows,
  type OnlineCharacterStatsRow,
  type OnlineStatsErrorCode,
  type OnlineVersionOption,
} from '../network/onlineStats';
import { isSupabaseConfigured } from '../network/supabaseClient';
import { formatCharacterName } from '../skills/skillManager';
import type { CharacterId, RuleMode } from '../types/game';

const CHARACTER_IDS: CharacterId[] = [
  'lawrence',
  'jebson',
  'yun',
  'rudeus',
  'esdeath',
  'reze',
  'mikasa',
  'celeste',
  'weaver',
];

const CHARACTER_VISUALS: Record<CharacterId, { color: string; Icon: LucideIcon }> = {
  lawrence: { color: '#ff984f', Icon: Flame },
  jebson: { color: '#59cafa', Icon: Eye },
  yun: { color: '#bc9aff', Icon: Ghost },
  rudeus: { color: '#4be3d2', Icon: Layers },
  esdeath: { color: '#92deff', Icon: Snowflake },
  reze: { color: '#ff7692', Icon: Bomb },
  mikasa: { color: '#51e6a8', Icon: Anchor },
  celeste: { color: '#ee91fc', Icon: ChevronsRight },
  weaver: { color: '#f5c451', Icon: Waypoints },
};

interface OnlineStatsPanelProps {
  open: boolean;
  locale: Locale;
  onClose: () => void;
}

type ModeFilter = 'all' | RuleMode;

function formatPercent(rate: number): string {
  return `${(Math.max(0, rate) * 100).toFixed(1)}%`;
}

export function OnlineStatsPanel({ open, locale, onClose }: OnlineStatsPanelProps) {
  const t = TRANSLATIONS[locale].online;
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all');
  const [versionFilter, setVersionFilter] = useState('all');
  const [versions, setVersions] = useState<OnlineVersionOption[]>([]);
  const [rows, setRows] = useState<OnlineCharacterStatsRow[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorCode, setErrorCode] = useState<OnlineStatsErrorCode | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const configured = isSupabaseConfigured();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !configured) return;
    let cancelled = false;
    void fetchOnlineVersions()
      .then((options) => {
        if (cancelled) return;
        setVersions(options);
        setVersionFilter((previous) =>
          previous !== 'all' && !options.some((option) => option.version === previous)
            ? 'all'
            : previous
        );
      })
      .catch(() => {
        if (!cancelled) setVersions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, configured, refreshToken]);

  useEffect(() => {
    if (!open) return;
    if (!configured) {
      setRows(mergeCharacterStatsRows([], CHARACTER_IDS));
      setTotalMatches(0);
      setErrorCode('not_configured');
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setErrorCode(null);
    void fetchOnlineCharacterStats({
      mode: modeFilter === 'all' ? null : modeFilter,
      version: versionFilter === 'all' ? null : versionFilter,
    })
      .then((result) => {
        if (cancelled) return;
        setRows(mergeCharacterStatsRows(result.rows, CHARACTER_IDS));
        setTotalMatches(result.totalMatches);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setRows(mergeCharacterStatsRows([], CHARACTER_IDS));
        setTotalMatches(0);
        setErrorCode(error instanceof OnlineStatsError ? error.code : 'unknown');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, configured, modeFilter, versionFilter, refreshToken]);

  if (!open) return null;

  const totalSamples = rows.reduce((sum, row) => sum + row.usageCount, 0);
  const errorMessage =
    errorCode === 'not_configured'
      ? t.statsNotConfigured
      : errorCode === 'not_initialized'
        ? t.statsNotInitialized
        : t.statsLoadError;

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="online-stats-title"
        className="w-full max-w-5xl max-h-[92dvh] bg-slate-900 border border-emerald-400/25 rounded-3xl shadow-[0_24px_90px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-4 sm:px-6 py-4 border-b border-white/10 bg-slate-900/95">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 id="online-stats-title" className="text-base sm:text-lg font-black text-white">
                {t.statsTitle}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed mt-0.5">
                {t.statsSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            autoFocus
            aria-label={t.statsClose}
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-end gap-3 px-4 sm:px-6 py-3 border-b border-white/10 bg-slate-950/35">
          <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {t.statsModeLabel}
            <select
              value={modeFilter}
              onChange={(event) => setModeFilter(event.target.value as ModeFilter)}
              className="min-w-[132px] h-9 rounded-xl border border-white/15 bg-slate-950 px-3 text-xs font-bold text-slate-100 focus:border-emerald-400/70 focus:outline-none cursor-pointer"
            >
              <option value="all">{t.statsModeAll}</option>
              <option value="eight_ball">{t.statsModeEightBall}</option>
              <option value="snooker">{t.statsModeSnooker}</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {t.statsVersionLabel}
            <select
              value={versionFilter}
              onChange={(event) => setVersionFilter(event.target.value)}
              className="min-w-[132px] h-9 rounded-xl border border-white/15 bg-slate-950 px-3 text-xs font-bold text-slate-100 focus:border-emerald-400/70 focus:outline-none cursor-pointer"
            >
              <option value="all">{t.statsVersionAll}</option>
              {versions.map((option) => (
                <option key={option.version} value={option.version}>
                  {option.version} ({option.matchCount})
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => setRefreshToken((token) => token + 1)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {t.statsRefresh}
          </button>
          {errorCode === null && !loading && (
            <div className="ml-auto flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-300 pb-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-400/25 px-2.5 py-1 text-emerald-200">
                {t.statsMatches(totalMatches)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 border border-sky-400/25 px-2.5 py-1 text-sky-200">
                {t.statsSamples(totalSamples)}
              </span>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto">
          {loading ? (
            <div className="min-h-[240px] flex flex-col items-center justify-center gap-3 text-slate-400 text-sm">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-300" />
              {t.statsLoading}
            </div>
          ) : errorCode !== null ? (
            <div className="min-h-[240px] flex flex-col items-center justify-center gap-3 text-center">
              {errorCode === 'not_configured' ? (
                <WifiOff className="w-8 h-8 text-amber-300" />
              ) : errorCode === 'not_initialized' ? (
                <Database className="w-8 h-8 text-sky-300" />
              ) : (
                <AlertTriangle className="w-8 h-8 text-rose-300" />
              )}
              <p className="text-sm text-slate-200 max-w-xl leading-relaxed">{errorMessage}</p>
              {errorCode === 'not_configured' && (
                <ol className="w-full max-w-lg text-left bg-slate-950/70 border border-white/10 rounded-2xl p-4 space-y-2 text-xs text-slate-300">
                  {t.notConfiguredSteps.map((step, index) => (
                    <li key={step} className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-mono font-bold flex items-center justify-center shrink-0 text-[11px]">
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              )}
              {errorCode === 'not_initialized' && (
                <code className="px-3 py-1.5 rounded-xl bg-slate-950 border border-white/15 text-emerald-200 font-mono text-xs">
                  supabase/online_stats.sql
                </code>
              )}
            </div>
          ) : totalMatches === 0 ? (
            <div className="min-h-[240px] flex flex-col items-center justify-center gap-2 text-center">
              <BarChart3 className="w-8 h-8 text-slate-600" />
              <p className="text-sm font-bold text-slate-300">{t.statsNoData}</p>
              <p className="text-xs text-slate-500 max-w-md leading-relaxed">{t.statsEmptyHint}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-950/45">
                <table className="w-full min-w-[720px] text-sm border-collapse">
                  <thead>
                    <tr className="text-[11px] uppercase tracking-wider text-slate-400 border-b border-white/10 bg-slate-900/70">
                      <th scope="col" className="text-left font-bold px-4 py-3">{t.statsCharacter}</th>
                      <th scope="col" className="text-right font-bold px-3 py-3">{t.statsUsage}</th>
                      <th scope="col" className="text-right font-bold px-3 py-3">{t.statsPickRate}</th>
                      <th scope="col" className="text-right font-bold px-3 py-3">{t.statsWinRate}</th>
                      <th scope="col" className="text-right font-bold px-3 py-3">{t.statsTotalPots}</th>
                      <th scope="col" className="text-right font-bold px-3 py-3">{t.statsAvgPots}</th>
                      <th scope="col" className="text-right font-bold px-4 py-3">{t.statsAvgGrade}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const isKnown = CHARACTER_IDS.includes(row.characterId as CharacterId);
                      const characterId = row.characterId as CharacterId;
                      const visuals = isKnown ? CHARACTER_VISUALS[characterId] : null;
                      const Icon = visuals?.Icon ?? Eye;
                      const color = visuals?.color ?? '#94a3b8';
                      const name = isKnown
                        ? formatCharacterName(characterId, locale)
                        : row.characterId;
                      const hasUsage = row.usageCount > 0;
                      const avgGrade = gradeFromAveragePoints(row.avgGradePoints);
                      return (
                        <tr
                          key={row.characterId}
                          className="border-b border-white/5 last:border-b-0 hover:bg-white/[0.025]"
                        >
                          <th scope="row" className="text-left font-bold px-4 py-2.5">
                            <span className="inline-flex items-center gap-2.5" style={{ color }}>
                              <span
                                className="w-7 h-7 rounded-full border flex items-center justify-center shrink-0"
                                style={{ borderColor: `${color}66`, backgroundColor: `${color}18` }}
                              >
                                <Icon className="w-3.5 h-3.5" />
                              </span>
                              <span className="text-slate-100">{name}</span>
                            </span>
                          </th>
                          <td className="text-right px-3 py-2.5 font-mono font-bold tabular-nums text-slate-200">
                            {row.usageCount}
                          </td>
                          <td className="text-right px-3 py-2.5 font-mono tabular-nums text-slate-300">
                            {formatPercent(row.pickRate)}
                          </td>
                          <td className="text-right px-3 py-2.5 font-mono tabular-nums text-slate-300">
                            {hasUsage ? formatPercent(row.winRate) : '—'}
                          </td>
                          <td className="text-right px-3 py-2.5 font-mono tabular-nums text-slate-200">
                            {row.totalPots}
                          </td>
                          <td className="text-right px-3 py-2.5 font-mono tabular-nums text-slate-300">
                            {hasUsage ? row.avgPots.toFixed(2) : '—'}
                          </td>
                          <td className="text-right px-4 py-2.5 font-mono tabular-nums text-slate-200">
                            {hasUsage ? (
                              <span className="inline-flex items-baseline justify-end gap-2">
                                <b className="text-amber-200">{avgGrade}</b>
                                <span className="text-xs text-slate-400">
                                  {row.avgGradePoints.toFixed(2)}
                                </span>
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {t.statsGradeHint} {t.statsEmptyHint}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
