import { LogOut, ShieldCheck } from 'lucide-react';
import type { UserAccount } from '../types/match';

interface AccountPanelProps {
  user: UserAccount;
  onLogout: () => Promise<void>;
}

export function AccountPanel({ user, onLogout }: AccountPanelProps) {
  return (
    <section aria-label="Account profile" className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#12151C] p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#F5C451]">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F8FAFC]">{user.username}</h2>
            <p className="text-xs text-[#94A3B8]">
              Role: <span className="font-semibold text-[#F5C451]">{user.role}</span> · Status:{' '}
              <span className="font-semibold text-emerald-400">{user.status}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          data-tv-focusable="true"
          onClick={onLogout}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.04] px-4 py-2 text-sm font-semibold text-[#F8FAFC] hover:bg-white/[0.1]"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-white/[0.08] bg-[#12151C] p-5">
          <div className="text-xs text-[#94A3B8]">Start Date</div>
          <div className="mt-1 font-mono text-base font-semibold text-[#F8FAFC]">
            {user.startDate || 'Not restricted'}
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#12151C] p-5">
          <div className="text-xs text-[#94A3B8]">Expiry Date</div>
          <div className="mt-1 font-mono text-base font-semibold text-[#F8FAFC]">
            {user.expiryDate || 'No expiry set'}
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#12151C] p-5">
          <div className="text-xs text-[#94A3B8]">Device Limit</div>
          <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#F8FAFC]">
            {user.deviceLimit !== undefined
              ? `${user.activeDevices ?? 1} / ${user.deviceLimit} devices`
              : 'Unlimited'}
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#12151C] p-5">
          <div className="text-xs text-[#94A3B8]">Current Device ID</div>
          <div className="mt-1 truncate font-mono text-sm font-medium text-[#CBD5E1]">
            {user.deviceId}
          </div>
        </div>
      </div>
    </section>
  );
}
