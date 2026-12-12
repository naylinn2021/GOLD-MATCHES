import { AlertCircle, CheckCircle2, Link2, RefreshCw } from 'lucide-react';
import type { ConfiguredSourceInfo } from '../types/match';

interface SourcesPanelProps {
  sources: ConfiguredSourceInfo[];
  allSourcesEmpty: boolean;
  lastSyncedAt: string;
  configError?: string;
  isRefreshing: boolean;
  onRefresh: () => Promise<void>;
}

export function SourcesPanel({
  sources,
  allSourcesEmpty,
  lastSyncedAt,
  configError,
  isRefreshing,
  onRefresh,
}: SourcesPanelProps) {
  return (
    <section aria-label="Match sources status" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl space-y-1.5">
          <h2 className="font-display text-3xl font-bold tracking-tight text-[#F8FAFC]">
            Match Sources
          </h2>
          <p className="text-sm text-[#94A3B8]">
            Active match feeds are synced automatically. Status and available fixture counts are
            shown below.
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-left sm:text-right">
            <div className="text-xs text-[#94A3B8]">Last Sync</div>
            <div className="mt-0.5 font-mono text-sm font-medium tabular-nums text-[#F8FAFC]">
              {new Date(lastSyncedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </div>
          </div>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-semibold text-[#0A0C10] whitespace-nowrap shrink-0 hover:bg-[#F5C451] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {configError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-[#FCA5A5]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{configError}</span>
        </div>
      )}

      {allSourcesEmpty ? (
        <div className="rounded-xl border border-[#D4AF37]/30 bg-[#12151C] p-8 text-center">
          <Link2 className="mx-auto mb-3 h-8 w-8 text-[#F5C451]" aria-hidden="true" />
          <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
            No Match Sources Configured
          </h3>
          <p className="mx-auto mt-2 max-w-lg text-sm text-[#94A3B8]">
            No match feed sources are currently active. Please configure a match source and refresh.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#12151C] divide-y divide-white/[0.07]">
          {sources.map((src) => (
            <div
              key={src.field}
              className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-3">
                  <span className="font-display text-lg font-bold text-[#F8FAFC]">
                    {src.label}
                  </span>
                  {src.ok ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Active</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#F87171]">
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Unavailable</span>
                    </span>
                  )}
                </div>
                {src.error && <p className="text-xs text-[#FCA5A5]">{src.error}</p>}
              </div>

              <div className="font-mono text-sm font-semibold tabular-nums text-[#F5C451] shrink-0">
                {src.matchCount} {src.matchCount === 1 ? 'match' : 'matches'}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
