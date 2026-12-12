import {
  CalendarDays,
  Check,
  ChevronDown,
  Filter,
  Link2,
  Menu,
  Monitor,
  Radio,
  RefreshCw,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { MatchStatus } from '../types/match';

export type NavSection = 'matches' | 'live' | 'sources' | 'account';
export type CompactFilterOption = 'all' | 'live' | 'upcoming';

interface TopBarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  statusFilter: 'all' | MatchStatus;
  onSelectFilter: (filter: CompactFilterOption) => void;
  filterCounts: { all: number; live: number; upcoming: number };
  onRefresh: () => void;
  isRefreshing: boolean;
  tvMode: boolean;
  onToggleTvMode: () => void;
  openMenu: 'nav' | 'filter' | null;
  onChangeOpenMenu: (menu: 'nav' | 'filter' | null) => void;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof CalendarDays }> = [
  { id: 'matches', label: 'Matches', icon: CalendarDays },
  { id: 'live', label: 'Live Now', icon: Radio },
  { id: 'sources', label: 'Source', icon: Link2 },
  { id: 'account', label: 'Account', icon: User },
];

const FILTER_OPTIONS: Array<{ id: CompactFilterOption; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'upcoming', label: 'Upcoming' },
];

export function TopBar({
  activeSection,
  onNavigate,
  statusFilter,
  onSelectFilter,
  filterCounts,
  onRefresh,
  isRefreshing,
  tvMode,
  onToggleTvMode,
  openMenu,
  onChangeOpenMenu,
}: TopBarProps) {
  const navMenuRef = useRef<HTMLDivElement | null>(null);
  const filterMenuRef = useRef<HTMLDivElement | null>(null);
  const firstNavItemRef = useRef<HTMLButtonElement | null>(null);
  const firstFilterItemRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (openMenu === 'nav') {
      firstNavItemRef.current?.focus();
    } else if (openMenu === 'filter') {
      firstFilterItemRef.current?.focus();
    }
  }, [openMenu]);

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (openMenu === 'nav' && navMenuRef.current && !navMenuRef.current.contains(target)) {
        onChangeOpenMenu(null);
      }
      if (openMenu === 'filter' && filterMenuRef.current && !filterMenuRef.current.contains(target)) {
        onChangeOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [openMenu, onChangeOpenMenu]);

  const activeFilterLabel =
    activeSection === 'live'
      ? 'Live'
      : FILTER_OPTIONS.find((f) => f.id === statusFilter)?.label || 'All';

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0A0C10]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-3 py-2 sm:gap-4 sm:px-5 sm:py-2.5 lg:px-8">
        {/* Left: Compact Navigation Menu Trigger + Responsive Brand Title */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <div ref={navMenuRef} className="relative shrink-0">
            <button
              type="button"
              data-tv-focusable="true"
              aria-label="Open navigation menu"
              aria-expanded={openMenu === 'nav'}
              onClick={() => onChangeOpenMenu(openMenu === 'nav' ? null : 'nav')}
              className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors sm:min-h-[42px] sm:px-3 ${
                openMenu === 'nav'
                  ? 'border-[#F5C451] bg-[#D4AF37]/15 text-[#F5C451]'
                  : 'border-white/[0.12] bg-[#12151C] text-[#F8FAFC] hover:border-white/[0.25]'
              }`}
            >
              {openMenu === 'nav' ? (
                <X className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline whitespace-nowrap">Menu</span>
            </button>

            {openMenu === 'nav' && (
              <div
                role="menu"
                aria-label="Navigation menu"
                data-tv-scope="menu"
                className="absolute left-0 top-full z-40 mt-2 w-56 overflow-hidden rounded-xl border border-white/[0.12] bg-[#12151C] p-1.5 shadow-2xl"
              >
                {NAV_ITEMS.map((item, idx) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      ref={idx === 0 ? firstNavItemRef : undefined}
                      type="button"
                      role="menuitem"
                      data-tv-focusable="true"
                      onClick={() => {
                        onNavigate(item.id);
                        onChangeOpenMenu(null);
                      }}
                      className={`flex w-full min-h-[44px] items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[#D4AF37] text-[#0A0C10] font-semibold'
                          : 'text-[#CBD5E1] hover:bg-white/[0.06] hover:text-[#F8FAFC]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </span>
                      {isActive && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}

                <div className="my-1 border-t border-white/[0.08]" />

                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={tvMode}
                  data-tv-focusable="true"
                  onClick={() => {
                    onToggleTvMode();
                    onChangeOpenMenu(null);
                  }}
                  className="flex w-full min-h-[44px] items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.06] hover:text-[#F8FAFC]"
                >
                  <span className="flex items-center gap-2.5">
                    <Monitor className="h-4 w-4 shrink-0 text-[#F5C451]" aria-hidden="true" />
                    <span>TV Scale</span>
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#F5C451]">
                    {tvMode ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            )}
          </div>

          <a
            href="#matches"
            data-tv-focusable="true"
            onClick={(e) => {
              e.preventDefault();
              onChangeOpenMenu(null);
              onNavigate('matches');
            }}
            className="font-display text-[clamp(1.125rem,2.4vw,1.625rem)] leading-none font-bold tracking-tight text-[#F5C451] whitespace-nowrap shrink-0 rounded-md px-1 py-1 transition-colors hover:text-[#F8FAFC]"
          >
            GOLD MATCHES
          </a>
        </div>

        {/* Right: Compact Match Filter Dropdown + Refresh Action */}
        <div className="flex items-center gap-2 shrink-0">
          <div ref={filterMenuRef} className="relative">
            <button
              type="button"
              data-tv-focusable="true"
              aria-label="Filter matches"
              aria-expanded={openMenu === 'filter'}
              onClick={() => onChangeOpenMenu(openMenu === 'filter' ? null : 'filter')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors sm:min-h-[42px] sm:px-3 ${
                openMenu === 'filter' || statusFilter !== 'all' || activeSection === 'live'
                  ? 'border-[#F5C451]/70 bg-[#D4AF37]/15 text-[#F5C451]'
                  : 'border-white/[0.12] bg-[#12151C] text-[#F8FAFC] hover:border-white/[0.25]'
              }`}
            >
              <Filter className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{activeFilterLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
            </button>

            {openMenu === 'filter' && (
              <div
                role="menu"
                aria-label="Match status filter"
                data-tv-scope="menu"
                className="absolute right-0 top-full z-40 mt-2 w-48 overflow-hidden rounded-xl border border-white/[0.12] bg-[#12151C] p-1.5 shadow-2xl"
              >
                {FILTER_OPTIONS.map((opt, idx) => {
                  const selected =
                    activeSection === 'live'
                      ? opt.id === 'live'
                      : activeSection === 'matches' && statusFilter === opt.id;
                  const count = filterCounts[opt.id];
                  return (
                    <button
                      key={opt.id}
                      ref={idx === 0 ? firstFilterItemRef : undefined}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      data-tv-focusable="true"
                      onClick={() => {
                        onSelectFilter(opt.id);
                        onChangeOpenMenu(null);
                      }}
                      className={`flex w-full min-h-[44px] items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                        selected
                          ? 'bg-[#D4AF37] text-[#0A0C10] font-semibold'
                          : 'text-[#CBD5E1] hover:bg-white/[0.06] hover:text-[#F8FAFC]'
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          selected ? 'text-[#0A0C10]' : 'text-[#94A3B8]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => {
              onChangeOpenMenu(null);
              onRefresh();
            }}
            disabled={isRefreshing}
            aria-label="Refresh matches"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] px-2.5 py-1.5 text-xs font-semibold text-[#0A0C10] whitespace-nowrap shrink-0 transition-colors hover:bg-[#F5C451] active:scale-[0.98] disabled:opacity-60 sm:min-h-[42px] sm:px-3.5"
          >
            <RefreshCw
              className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">{isRefreshing ? 'Syncing' : 'Refresh'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
