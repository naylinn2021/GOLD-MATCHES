import { AlertCircle, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccountPanel } from './components/AccountPanel';
import { LoginView } from './components/LoginView';
import { MatchCard } from './components/MatchCard';
import { SourcesPanel } from './components/SourcesPanel';
import { StreamPlayerModal } from './components/StreamPlayerModal';
import { TopBar, type CompactFilterOption, type NavSection } from './components/TopBar';
import { useSpatialNavigation } from './hooks/useSpatialNavigation';
import type {
  ConfiguredSourceInfo,
  MatchesResponse,
  MatchItem,
  MatchStatus,
  UserAccount,
} from './types/match';

const DEVICE_ID_STORAGE_KEY = 'gold_matches_device_id';
const TV_MODE_STORAGE_KEY = 'gold_matches_tv_mode';

function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing) return existing;
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `gm-${crypto.randomUUID().slice(0, 12)}`
        : `gm-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return 'gm-web-device';
  }
}

export default function App() {
  const [deviceId] = useState<string>(() => getOrCreateDeviceId());
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserAccount | null>(null);

  const [activeSection, setActiveSection] = useState<NavSection>('matches');
  const [openMenu, setOpenMenu] = useState<'nav' | 'filter' | null>(null);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [sources, setSources] = useState<ConfiguredSourceInfo[]>([]);
  const [allSourcesEmpty, setAllSourcesEmpty] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(new Date().toISOString());

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | MatchStatus>('all');
  const [selectedMatch, setSelectedMatch] = useState<MatchItem | null>(null);

  const [tvMode, setTvMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(TV_MODE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('tv-mode', tvMode);
    try {
      localStorage.setItem(TV_MODE_STORAGE_KEY, String(tvMode));
    } catch {
      // Ignore storage errors
    }
  }, [tvMode]);

  const fetchDynamicMatches = useCallback(async (token: string, background = false) => {
    if (!background) {
      setIsRefreshing(true);
    }

    try {
      const response = await fetch('/api/matches', {
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        setAuthToken(null);
        setUser(null);
        setMatches([]);
        setSources([]);
        return;
      }

      const data = (await response.json()) as MatchesResponse;

      setSources(data.sources || []);
      setAllSourcesEmpty(Boolean(data.allSourcesEmpty));
      setLastSyncedAt(data.lastSyncedAt || new Date().toISOString());

      if (!response.ok || (!data.success && !data.allSourcesEmpty)) {
        setErrorMessage(data.message || 'Unable to load match data from configured sources.');
        if (data.matches && data.matches.length > 0) {
          setMatches(data.matches);
        }
      } else {
        setErrorMessage(data.message || null);
        setMatches(data.matches || []);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Network error while fetching dynamic matches.'
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!authToken) return;
    setIsLoading(true);
    fetchDynamicMatches(authToken, false);
    const interval = setInterval(() => {
      fetchDynamicMatches(authToken, true);
    }, 60000);
    return () => clearInterval(interval);
  }, [authToken, fetchDynamicMatches]);

  const handleBack = useCallback(() => {
    const fsDoc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (document.fullscreenElement || fsDoc.webkitFullscreenElement) {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (fsDoc.webkitExitFullscreen) {
        fsDoc.webkitExitFullscreen();
      }
      return;
    }
    if (selectedMatch) {
      setSelectedMatch(null);
      return;
    }
    if (openMenu) {
      setOpenMenu(null);
      return;
    }
    if (activeSection !== 'matches') {
      setActiveSection('matches');
    }
  }, [selectedMatch, openMenu, activeSection]);

  useSpatialNavigation({ enabled: true, onBack: handleBack });

  const handleLoginSuccess = (token: string, loggedInUser: UserAccount) => {
    setAuthToken(token);
    setUser(loggedInUser);
    setActiveSection('matches');
    setErrorMessage(null);
  };

  const handleLogout = async () => {
    if (authToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Ignore logout network errors
      }
    }
    setAuthToken(null);
    setUser(null);
    setMatches([]);
    setSources([]);
    setSelectedMatch(null);
    setOpenMenu(null);
  };

  const handleSelectFilter = (filter: CompactFilterOption) => {
    setStatusFilter(filter);
    if (activeSection !== 'matches') {
      setActiveSection('matches');
    }
  };

  const categoryCounts = useMemo(() => {
    let live = 0;
    let upcoming = 0;
    for (const m of matches) {
      if (m.status === 'live') live += 1;
      else if (m.status === 'upcoming') upcoming += 1;
    }
    return { all: matches.length, live, upcoming };
  }, [matches]);

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (activeSection === 'live') return m.status === 'live';
      if (activeSection === 'matches' && statusFilter !== 'all') {
        return m.status === statusFilter;
      }
      return true;
    });
  }, [matches, activeSection, statusFilter]);

  if (!authToken || !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0A0C10] px-4 py-8 text-[#F8FAFC]">
        <LoginView deviceId={deviceId} onLoginSuccess={handleLoginSuccess} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0C10] text-[#F8FAFC]">
      <TopBar
        activeSection={activeSection}
        onNavigate={(section) => {
          setActiveSection(section);
          if (section === 'live') {
            setStatusFilter('live');
          } else if (section === 'matches' && activeSection === 'live') {
            setStatusFilter('all');
          }
        }}
        statusFilter={statusFilter}
        onSelectFilter={handleSelectFilter}
        filterCounts={categoryCounts}
        onRefresh={() => fetchDynamicMatches(authToken, false)}
        isRefreshing={isRefreshing}
        tvMode={tvMode}
        onToggleTvMode={() => setTvMode((prev) => !prev)}
        openMenu={openMenu}
        onChangeOpenMenu={setOpenMenu}
      />

      <main className="mx-auto max-w-[1600px] space-y-3 px-3 py-3 sm:px-5 sm:py-4 lg:px-8">
        {(activeSection === 'matches' || activeSection === 'live') && (
          <>
            {errorMessage && !allSourcesEmpty && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-[#FCA5A5]"
              >
                <div className="flex items-center gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => fetchDynamicMatches(authToken, false)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] hover:bg-white/20"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            {isLoading ? (
              <div className="grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 sm:gap-3">
                {Array.from({ length: 10 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-[132px] animate-pulse rounded-xl border border-white/[0.06] bg-[#12151C]"
                  />
                ))}
              </div>
            ) : allSourcesEmpty ? (
              <div className="rounded-xl border border-[#D4AF37]/30 bg-[#12151C] p-8 text-center">
                <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
                  No Match Sources Configured
                </h2>
                <p className="mx-auto mt-2 max-w-lg text-sm text-[#94A3B8]">
                  No match feed sources are currently active. Please check back later or refresh.
                </p>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => setActiveSection('sources')}
                  className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#0A0C10] hover:bg-[#F5C451]"
                >
                  View Source Status
                </button>
              </div>
            ) : filteredMatches.length > 0 ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
                  <span className="tabular-nums">
                    {activeSection === 'live' ? 'Live Now' : statusFilter === 'live' ? 'Live' : statusFilter === 'upcoming' ? 'Upcoming' : 'All Matches'} · {filteredMatches.length}{' '}
                    {filteredMatches.length === 1 ? 'match' : 'matches'}
                  </span>
                  <span className="font-mono tabular-nums">
                    Updated{' '}
                    {new Date(lastSyncedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 sm:gap-3">
                  {filteredMatches.map((match) => (
                    <MatchCard key={match.id} match={match} onSelect={setSelectedMatch} />
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-white/[0.08] bg-[#12151C] p-8 text-center">
                <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">
                  No Matching Fixtures
                </h2>
                <p className="mt-2 text-sm text-[#94A3B8]">
                  {activeSection === 'live' || statusFilter === 'live'
                    ? 'There are currently no live matches reported by your active sources.'
                    : 'No matches match your current filter selection.'}
                </p>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => {
                    setStatusFilter('all');
                    setActiveSection('matches');
                  }}
                  className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#D4AF37] px-5 py-2 text-sm font-semibold text-[#0A0C10] hover:bg-[#F5C451]"
                >
                  Show All Matches
                </button>
              </div>
            )}
          </>
        )}

        {activeSection === 'sources' && (
          <SourcesPanel
            sources={sources}
            allSourcesEmpty={allSourcesEmpty}
            lastSyncedAt={lastSyncedAt}
            configError={errorMessage || undefined}
            isRefreshing={isRefreshing}
            onRefresh={() => fetchDynamicMatches(authToken, false)}
          />
        )}

        {activeSection === 'account' && (
          <AccountPanel user={user} onLogout={handleLogout} />
        )}
      </main>

      <footer className="mx-auto max-w-[1600px] border-t border-white/[0.06] px-3 py-3 text-[11px] text-[#64748B] sm:px-5 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>GOLD MATCHES</span>
          <span>Remote: Arrows Navigate · Enter Select · Esc Back</span>
        </div>
      </footer>

      <StreamPlayerModal match={selectedMatch} onClose={() => setSelectedMatch(null)} />
    </div>
  );
}
