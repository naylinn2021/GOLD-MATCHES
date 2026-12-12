export type MatchStatus = 'live' | 'upcoming' | 'finished';

export type StreamFormat = 'm3u8' | 'mpd' | 'ts' | 'flv' | 'mp4' | 'iframe' | 'external';

export type SourceFieldKey = 'Build_in' | 'Build_in_2' | 'Build_in_3';

export interface StreamSource {
  label: string;
  url: string;
  format: StreamFormat;
  quality?: string;
}

export interface MatchItem {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string;
  awayLogo?: string;
  homeScore: number | null;
  awayScore: number | null;
  competition: string;
  competitionLogo?: string;
  status: MatchStatus;
  hasExplicitStatus: boolean;
  minuteOrTime: string;
  dateLabel: string;
  matchTimeUnix?: number;
  sourceField: SourceFieldKey;
  sourceLabel: string;
  streams: StreamSource[];
}

export interface ConfiguredSourceInfo {
  field: SourceFieldKey;
  label: string;
  ok: boolean;
  matchCount: number;
  error?: string;
}

export interface ConfigResponse {
  success: boolean;
  app?: string;
  configuredCount: number;
  allEmpty: boolean;
  error?: string;
}

export interface MatchesResponse {
  success: boolean;
  allSourcesEmpty: boolean;
  message?: string;
  sources: ConfiguredSourceInfo[];
  matches: MatchItem[];
  lastSyncedAt: string;
}

export interface UserAccount {
  username: string;
  role: string;
  status: string;
  startDate?: string;
  expiryDate?: string;
  deviceLimit?: number;
  activeDevices?: number;
  deviceId: string;
}

export interface LoginResponse {
  success: boolean;
  token?: string;
  user?: UserAccount;
  message?: string;
}
