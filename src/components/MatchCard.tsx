import { Radio } from 'lucide-react';
import { useState } from 'react';
import type { MatchItem } from '../types/match';

interface MatchCardProps {
  match: MatchItem;
  onSelect: (match: MatchItem) => void;
}

function TeamBadge({ name, logoUrl }: { name: string; logoUrl?: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = name
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || 'TM';

  if (logoUrl && !imgFailed) {
    return (
      <img
        src={logoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="mx-auto h-9 w-9 object-contain sm:h-10 sm:w-10"
      />
    );
  }

  return (
    <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] font-mono text-xs font-semibold text-[#CBD5E1] sm:h-10 sm:w-10">
      {initials}
    </div>
  );
}

export function MatchCard({ match, onSelect }: MatchCardProps) {
  const [compLogoFailed, setCompLogoFailed] = useState(false);
  const isLive = match.status === 'live';
  const isFinished = match.status === 'finished';
  const hasScores = match.homeScore !== null && match.awayScore !== null;
  const streamCount = match.streams.length;

  return (
    <button
      type="button"
      data-tv-focusable="true"
      onClick={() => onSelect(match)}
      className="group flex w-full flex-col justify-between rounded-xl border border-white/[0.08] bg-[#12151C] p-3 text-left transition-all duration-150 hover:border-[#D4AF37]/55 hover:bg-[#171B24] focus-visible:scale-[1.01] sm:p-3.5"
    >
      {/* Compact Header: Competition Logo + Name · Status */}
      <div className="flex w-full items-center justify-between gap-2 text-xs">
        <div className="flex min-w-0 items-center gap-1.5">
          {match.competitionLogo && !compLogoFailed && (
            <img
              src={match.competitionLogo}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setCompLogoFailed(true)}
              className="h-4 w-4 shrink-0 object-contain"
            />
          )}
          <span className="truncate font-semibold text-[#F5C451]">{match.competition}</span>
        </div>

        {isLive ? (
          <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-bold text-[#F87171]">
            <Radio className="h-3 w-3" aria-hidden="true" />
            <span>LIVE</span>
          </span>
        ) : (
          <span className="shrink-0 font-mono text-[11px] font-medium text-[#94A3B8]">
            {isFinished ? 'FINAL' : 'UPCOMING'}
          </span>
        )}
      </div>

      {/* Compact 3-Column Matchup Grid */}
      <div className="mt-2.5 grid w-full grid-cols-[minmax(0,1fr)_76px_minmax(0,1fr)] items-center gap-1.5 text-center">
        <div className="min-w-0">
          <TeamBadge name={match.homeTeam} logoUrl={match.homeLogo} />
          <div className="mt-1 line-clamp-2 min-h-[26px] text-xs font-medium leading-tight text-[#F8FAFC]">
            {match.homeTeam}
          </div>
        </div>

        <div className="flex flex-col items-center justify-center">
          {hasScores && (isLive || isFinished) ? (
            <div className="font-mono text-base font-bold tabular-nums text-[#F8FAFC] sm:text-lg">
              {match.homeScore} : {match.awayScore}
            </div>
          ) : (
            <div className="font-mono text-sm font-semibold tabular-nums text-[#F8FAFC]">
              {match.minuteOrTime}
            </div>
          )}
          <div
            className={`mt-0.5 font-mono text-[10px] font-semibold sm:text-[11px] ${
              isLive ? 'text-[#F87171]' : 'text-[#34D399]'
            }`}
          >
            {isLive ? match.minuteOrTime : match.dateLabel}
          </div>
        </div>

        <div className="min-w-0">
          <TeamBadge name={match.awayTeam} logoUrl={match.awayLogo} />
          <div className="mt-1 line-clamp-2 min-h-[26px] text-xs font-medium leading-tight text-[#F8FAFC]">
            {match.awayTeam}
          </div>
        </div>
      </div>

      {/* Quiet Unboxed Footer */}
      <div className="mt-2 flex w-full items-center justify-between gap-2 border-t border-white/[0.06] pt-1.5 text-[11px] text-[#94A3B8]">
        <span className="truncate">{match.sourceLabel}</span>
        <span className="font-semibold text-[#F5C451] whitespace-nowrap shrink-0 group-hover:underline">
          {streamCount > 0 ? `${streamCount} ${streamCount === 1 ? 'stream' : 'streams'}` : 'No stream'}
        </span>
      </div>
    </button>
  );
}
