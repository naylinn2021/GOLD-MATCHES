import { LogIn, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type { UserAccount } from '../types/match';

interface LoginViewProps {
  deviceId: string;
  onLoginSuccess: (token: string, user: UserAccount) => void;
}

export function LoginView({ deviceId, onLoginSuccess }: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
          deviceId,
        }),
      });

      const data = (await response.json()) as {
        success: boolean;
        token?: string;
        user?: UserAccount;
        message?: string;
      };

      if (!response.ok || data.success !== true || !data.token || !data.user) {
        setErrorMessage(data.message || 'Sign-in failed. Please verify your credentials.');
        setSubmitting(false);
        return;
      }

      onLoginSuccess(data.token, data.user);
    } catch {
      setErrorMessage('Network error while connecting to the login service.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#12151C] p-6 sm:p-8">
      <div className="space-y-2 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#F5C451]">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#F8FAFC]">
          GOLD MATCHES
        </h1>
        <p className="text-sm text-[#94A3B8]">
          Sign in with your account credentials to access live matches and streams.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="login-username" className="block text-xs font-medium text-[#CBD5E1]">
            Username
          </label>
          <input
            id="login-username"
            type="text"
            required
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter username"
            data-tv-focusable="true"
            className="w-full min-h-[44px] rounded-lg border border-white/[0.12] bg-[#0A0C10] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#F5C451] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="login-password" className="block text-xs font-medium text-[#CBD5E1]">
            Password
          </label>
          <input
            id="login-password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            data-tv-focusable="true"
            className="w-full min-h-[44px] rounded-lg border border-white/[0.12] bg-[#0A0C10] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#F5C451] focus:outline-none"
          />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-[#FCA5A5]"
          >
            {errorMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          data-tv-focusable="true"
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-3 text-sm font-semibold text-[#0A0C10] transition-colors hover:bg-[#F5C451] active:scale-[0.99] disabled:opacity-60"
        >
          <LogIn className="h-4 w-4" aria-hidden="true" />
          <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
        </button>
      </form>

      <div className="mt-5 border-t border-white/[0.07] pt-3 text-center font-mono text-[11px] text-[#64748B]">
        Device ID: {deviceId}
      </div>
    </div>
  );
}
