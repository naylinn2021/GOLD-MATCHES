import crypto from 'crypto';
import type {
  ConfigResponse,
  ConfiguredSourceInfo,
  LoginResponse,
  MatchesResponse,
  MatchItem,
  MatchStatus,
  SourceFieldKey,
  StreamFormat,
  StreamSource,
  UserAccount,
} from '../src/types/match.ts';

type RawObj = Record<string, unknown>;

export const APPS_SCRIPT_BASE_URL =
  'https://script.google.com/macros/s/AKfycbyKDBwJZh2mRQ019-S4jRVFEVJgqWOChYwbo3eEJb5m-bBQJD9d3PrFmCp3anzjKep6BQ/exec';

export const APPS_SCRIPT_CONFIG_URL = `${APPS_SCRIPT_BASE_URL}?action=getConfig`;

export function validateExternalUrl(
  rawUrl: string,
  allowHttp = false
): { valid: boolean; reason?: string; parsed?: URL } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, reason: 'URL is empty.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Invalid URL format.' };
  }

  const allowedProtocols = allowHttp ? new Set(['https:', 'http:']) : new Set(['https:']);
  if (!allowedProtocols.has(parsed.protocol)) {
    return {
      valid: false,
      reason: allowHttp ? 'URL must use HTTP or HTTPS.' : 'URL must use HTTPS.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return { valid: false, reason: 'Private or loopback hostnames are not allowed.' };
  }

  return { valid: true, parsed };
}

function asString(val: unknown, fallback = ''): string {
  if (val === undefined || val === null) return fallback;
  const s = String(val).trim();
  return s === '' ? fallback : s;
}

function pickString(obj: RawObj, keys: string[], fallback = ''): string {
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null) {
      const s = String(obj[key]).trim();
      if (s !== '') return s;
    }
  }
  return fallback;
}

function pickNumber(obj: RawObj, keys: string[]): number | null {
  for (const key of keys) {
    const val = obj[key];
    if (val === undefined || val === null) continue;
    if (Array.isArray(val) && val.length > 0) {
      const first = Number(val[0]);
      if (Number.isFinite(first)) return first;
    } else if (String(val).trim() !== '') {
      const n = Number(val);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function safeLogoUrl(raw: unknown): string | undefined {
  const s = asString(raw);
  if (!s) return undefined;
  const check = validateExternalUrl(s, true);
  return check.valid ? check.parsed?.toString() : undefined;
}

function detectStreamFormat(url: string, explicitFormat?: string): StreamFormat {
  const fmt = (explicitFormat || '').toLowerCase();
  if (fmt === 'm3u8' || fmt === 'hls' || /\.m3u8(\?|$)/i.test(url)) return 'm3u8';
  if (fmt === 'mpd' || fmt === 'dash' || /\.mpd(\?|$)/i.test(url)) return 'mpd';
  if (fmt === 'ts' || /\.ts(\?|$)/i.test(url)) return 'ts';
  if (fmt === 'flv' || /\.flv(\?|$)/i.test(url)) return 'flv';
  if (fmt === 'mp4' || /\.mp4(\?|$)/i.test(url)) return 'mp4';
  if (fmt === 'iframe' || fmt === 'embed' || /embed|player\./i.test(url)) return 'iframe';
  return 'external';
}

function normalizeMatchStatus(raw: unknown): { status: MatchStatus; hasExplicit: boolean } {
  const s = asString(raw).toLowerCase();
  if (!s) return { status: 'upcoming', hasExplicit: false };
  if (s === 'live' || s === 'playing' || s === 'in_progress' || s === 'ongoing' || s === '1') {
    return { status: 'live', hasExplicit: true };
  }
  if (
    s === 'finished' ||
    s === 'ended' ||
    s === 'ft' ||
    s === 'final' ||
    s === 'completed' ||
    s === 'closed'
  ) {
    return { status: 'finished', hasExplicit: true };
  }
  if (s === 'upcoming' || s === 'scheduled' || s === 'not_started' || s === 'pending' || s === '0') {
    return { status: 'upcoming', hasExplicit: true };
  }
  return { status: 'upcoming', hasExplicit: false };
}

function parseMatchTimestamp(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw > 1e12 ? Math.floor(raw / 1000) : Math.floor(raw);
  }
  const str = String(raw).trim();
  if (/^\d+$/.test(str)) {
    const num = Number(str);
    return num > 1e12 ? Math.floor(num / 1000) : Math.floor(num);
  }
  const parsedMs = Date.parse(str);
  if (!Number.isNaN(parsedMs)) {
    return Math.floor(parsedMs / 1000);
  }
  return undefined;
}

function formatDateAndTime(
  unixSeconds: number | undefined,
  status: MatchStatus,
  normalizedTimeStr: string,
  normalizedDateStr: string
): { dateLabel: string; minuteOrTime: string } {
  if (status === 'live') {
    return {
      dateLabel: 'LIVE NOW',
      minuteOrTime: normalizedTimeStr || 'LIVE',
    };
  }
  if (status === 'finished') {
    return {
      dateLabel: normalizedDateStr || 'FINAL',
      minuteOrTime: 'FT',
    };
  }
  if (!unixSeconds) {
    return {
      dateLabel: normalizedDateStr || 'UPCOMING',
      minuteOrTime: normalizedTimeStr || '--:--',
    };
  }

  const date = new Date(unixSeconds * 1000);
  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 86400000);
  const tomorrowKey = tomorrow.toISOString().slice(0, 10);
  const matchKey = date.toISOString().slice(0, 10);

  let dateLabel: string;
  if (matchKey === todayKey) dateLabel = 'TODAY';
  else if (matchKey === tomorrowKey) dateLabel = 'TOMORROW';
  else {
    dateLabel = new Intl.DateTimeFormat('en-US', {
      day: '2-digit',
      month: 'short',
    })
      .format(date)
      .toUpperCase();
  }

  const minuteOrTime = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);

  return { dateLabel, minuteOrTime };
}

function extractStreamsFromMatch(row: RawObj): StreamSource[] {
  const streams: StreamSource[] = [];
  const seenUrls = new Set<string>();

  const pushStream = (urlCandidate: unknown, label: string, quality?: string, explicitFmt?: string) => {
    const url = asString(urlCandidate);
    if (!url || seenUrls.has(url)) return;
    const check = validateExternalUrl(url, true);
    if (!check.valid || !check.parsed) return;
    seenUrls.add(url);
    streams.push({
      label,
      url: check.parsed.toString(),
      format: detectStreamFormat(url, explicitFmt),
      quality,
    });
  };

  if (Array.isArray(row.anchorAppointmentVoList)) {
    for (const anchorRaw of row.anchorAppointmentVoList) {
      if (!anchorRaw || typeof anchorRaw !== 'object') continue;
      const anchor = anchorRaw as RawObj;
      const anchorName = pickString(anchor, ['nickName', 'name', 'label'], 'Live Feed');
      const urls = Array.isArray(anchor.streamUrls) ? anchor.streamUrls : [];
      urls.forEach((item, idx) => {
        if (typeof item === 'string') {
          const fmt = detectStreamFormat(item).toUpperCase();
          pushStream(item, `${anchorName} (${fmt})`, fmt);
        } else if (item && typeof item === 'object') {
          const obj = item as RawObj;
          const u = pickString(obj, ['url', 'playUrl', 'streamUrl', 'link']);
          const q = pickString(obj, ['quality', 'resolution'], `Feed ${idx + 1}`);
          const lbl = pickString(obj, ['label', 'name'], `${anchorName} · ${q}`);
          pushStream(u, lbl, q, pickString(obj, ['format']));
        }
      });
    }
  }

  const directArrays = [row.streams, row.streamUrls, row.links];
  for (const arr of directArrays) {
    if (!Array.isArray(arr)) continue;
    arr.forEach((item, idx) => {
      if (typeof item === 'string') {
        const fmt = detectStreamFormat(item).toUpperCase();
        pushStream(item, `Stream ${idx + 1} (${fmt})`, fmt);
      } else if (item && typeof item === 'object') {
        const obj = item as RawObj;
        const u = pickString(obj, ['url', 'playUrl', 'streamUrl', 'src', 'link']);
        const q = pickString(obj, ['quality', 'resolution']);
        const lbl = pickString(obj, ['label', 'name', 'title'], `Server ${idx + 1}`);
        pushStream(u, lbl, q || undefined, pickString(obj, ['format', 'type']));
      }
    });
  }

  pushStream(row.streamUrl ?? row.stream_url ?? row.playUrl ?? row.m3u8 ?? row.url, 'Primary Feed');
  pushStream(row.backupUrl ?? row.backup_url, 'Backup Feed');
  pushStream(row.defaultLink, 'Default Stream');

  return streams;
}

function sourceLabelForField(field: SourceFieldKey): string {
  if (field === 'Build_in') return 'Source 1';
  if (field === 'Build_in_2') return 'Source 2';
  return 'Source 3';
}

function sanitizeErrorMessage(raw: string): string {
  return raw.replace(/https?:\/\/\S+/gi, 'the configured source');
}

function normalizeSingleMatch(
  row: RawObj,
  index: number,
  sourceField: SourceFieldKey
): MatchItem {
  const homeObj = row.homeTeam && typeof row.homeTeam === 'object' ? (row.homeTeam as RawObj) : null;
  const awayObj = row.awayTeam && typeof row.awayTeam === 'object' ? (row.awayTeam as RawObj) : null;
  const compObj =
    row.competition && typeof row.competition === 'object' ? (row.competition as RawObj) : null;

  const homeTeam = homeObj
    ? pickString(homeObj, ['name', 'teamName', 'title'], 'Home Team')
    : pickString(row, ['homeTeam', 'home_team', 'home', 'team1'], 'Home Team');

  const awayTeam = awayObj
    ? pickString(awayObj, ['name', 'teamName', 'title'], 'Away Team')
    : pickString(row, ['awayTeam', 'away_team', 'away', 'team2'], 'Away Team');

  const competition = compObj
    ? pickString(compObj, ['name', 'title'], 'Match')
    : pickString(row, ['competition', 'league', 'tournament', 'category'], 'Match');

  const homeLogo = safeLogoUrl(homeObj?.logo ?? homeObj?.image ?? row.homeLogo ?? row.home_logo);
  const awayLogo = safeLogoUrl(awayObj?.logo ?? awayObj?.image ?? row.awayLogo ?? row.away_logo);
  const competitionLogo = safeLogoUrl(
    compObj?.logo ?? compObj?.image ?? row.competitionLogo ?? row.leagueLogo ?? row.league_logo
  );

  const { status, hasExplicit } = normalizeMatchStatus(
    row.matchStatus ?? row.status ?? row.state ?? row.matchType
  );

  const matchTimeUnix = parseMatchTimestamp(
    row.matchTime ?? row.startTime ?? row.kickoff ?? row.timestamp ?? row.time
  );

  const normalizedTimeStr = pickString(row, ['matchNormalizedTime', 'minute', 'elapsed']);
  const normalizedDateStr = pickString(row, ['matchNormalizedDate', 'dateLabel', 'date_label']);

  const { dateLabel, minuteOrTime } = formatDateAndTime(
    matchTimeUnix,
    status,
    normalizedTimeStr,
    normalizedDateStr
  );

  let homeScore = pickNumber(row, ['homeScore', 'home_score', 'homeScores', 'score1']);
  let awayScore = pickNumber(row, ['awayScore', 'away_score', 'awayScores', 'score2']);

  if (status === 'upcoming' && homeScore === 0 && awayScore === 0 && Array.isArray(row.homeScores)) {
    homeScore = null;
    awayScore = null;
  }

  const id = pickString(row, ['matchId', 'id', 'canonicalMatchId', 'slug'], `${sourceField}-${index}`);

  return {
    id,
    homeTeam,
    awayTeam,
    homeLogo,
    awayLogo,
    homeScore,
    awayScore,
    competition,
    competitionLogo,
    status,
    hasExplicitStatus: hasExplicit,
    minuteOrTime,
    dateLabel,
    matchTimeUnix,
    sourceField,
    sourceLabel: sourceLabelForField(sourceField),
    streams: extractStreamsFromMatch(row),
  };
}

interface InternalConfigResult {
  success: boolean;
  app?: string;
  configuredSources: Array<{ field: SourceFieldKey; label: string; url: string }>;
  allEmpty: boolean;
  error?: string;
}

async function fetchAppsScriptConfigInternal(): Promise<InternalConfigResult> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(APPS_SCRIPT_CONFIG_URL, {
      method: 'GET',
      redirect: 'follow',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        success: false,
        configuredSources: [],
        allEmpty: true,
        error: `Configuration service returned HTTP ${res.status}.`,
      };
    }

    const payload = (await res.json()) as RawObj;
    const cfg = (payload.config && typeof payload.config === 'object' ? payload.config : {}) as RawObj;
    const urls = (payload.urls && typeof payload.urls === 'object' ? payload.urls : {}) as RawObj;

    const rawSources: Array<{ field: SourceFieldKey; raw: unknown }> = [
      { field: 'Build_in', raw: cfg.Build_in ?? urls.Build_in ?? payload.build_in_url ?? payload.Build_in },
      { field: 'Build_in_2', raw: cfg.Build_in_2 ?? urls.Build_in_2 ?? payload.build_in_2_url ?? payload.Build_in_2 },
      { field: 'Build_in_3', raw: cfg.Build_in_3 ?? urls.Build_in_3 ?? payload.build_in_3_url ?? payload.Build_in_3 },
    ];

    const configuredSources: Array<{ field: SourceFieldKey; label: string; url: string }> = [];
    for (const entry of rawSources) {
      const value = asString(entry.raw);
      if (value !== '') {
        configuredSources.push({
          field: entry.field,
          label: sourceLabelForField(entry.field),
          url: value,
        });
      }
    }

    return {
      success: true,
      app: asString(payload.app, 'GOLD MATCHES API'),
      configuredSources,
      allEmpty: configuredSources.length === 0,
    };
  } catch (err) {
    return {
      success: false,
      configuredSources: [],
      allEmpty: true,
      error: err instanceof Error ? sanitizeErrorMessage(err.message) : 'Failed to load configuration.',
    };
  }
}

export async function fetchAppsScriptConfig(): Promise<ConfigResponse> {
  const internal = await fetchAppsScriptConfigInternal();
  return {
    success: internal.success,
    app: internal.app,
    configuredCount: internal.configuredSources.length,
    allEmpty: internal.allEmpty,
    error: internal.error,
  };
}

async function fetchJsonFromDynamicSource(sourceUrl: string): Promise<unknown> {
  const check = validateExternalUrl(sourceUrl, true);
  if (!check.valid || !check.parsed) {
    throw new Error(check.reason || 'Invalid source URL.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  const response = await fetch(check.parsed.toString(), {
    method: 'GET',
    redirect: 'follow',
    headers: { Accept: 'application/json, text/plain, */*' },
    signal: controller.signal,
  });
  clearTimeout(timer);

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from source`);
  }

  const text = await response.text();
  const trimmed = text.trim();

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return JSON.parse(trimmed);
  }

  if (trimmed.startsWith('<')) {
    const apiMatch = trimmed.match(/(?:const|let|var)\s+(?:API|API_URL|MATCH_API)\s*=\s*["'](https?:\/\/[^"']+)["']/i);
    if (apiMatch && apiMatch[1]) {
      const nestedCheck = validateExternalUrl(apiMatch[1], true);
      if (!nestedCheck.valid || !nestedCheck.parsed) {
        throw new Error('Discovered API URL inside source failed safety validation.');
      }
      const nestedController = new AbortController();
      const nestedTimer = setTimeout(() => nestedController.abort(), 14000);
      const nestedRes = await fetch(nestedCheck.parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        headers: { Accept: 'application/json' },
        signal: nestedController.signal,
      });
      clearTimeout(nestedTimer);
      if (!nestedRes.ok) {
        throw new Error(`HTTP ${nestedRes.status} from source API`);
      }
      return await nestedRes.json();
    }
    throw new Error('Configured source returned HTML instead of JSON match data.');
  }

  throw new Error('Configured source did not return valid JSON.');
}

function extractRawMatchRows(payload: unknown): RawObj[] {
  if (Array.isArray(payload)) {
    return payload.filter((item): item is RawObj => Boolean(item && typeof item === 'object'));
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as RawObj;
    const candidate = obj.data ?? obj.matches ?? obj.items ?? obj.rows ?? obj.result;
    if (Array.isArray(candidate)) {
      return candidate.filter((item): item is RawObj => Boolean(item && typeof item === 'object'));
    }
    if (candidate && typeof candidate === 'object') {
      return Object.values(candidate as RawObj).filter((item): item is RawObj =>
        Boolean(item && typeof item === 'object')
      );
    }
  }
  return [];
}

export async function fetchAllDynamicMatches(): Promise<MatchesResponse> {
  const nowIso = new Date().toISOString();
  const config = await fetchAppsScriptConfigInternal();

  if (!config.success) {
    return {
      success: false,
      allSourcesEmpty: true,
      message: config.error || 'Failed to retrieve match configuration.',
      sources: [],
      matches: [],
      lastSyncedAt: nowIso,
    };
  }

  if (config.allEmpty) {
    return {
      success: true,
      allSourcesEmpty: true,
      message: 'No match sources are currently configured.',
      sources: [],
      matches: [],
      lastSyncedAt: nowIso,
    };
  }

  const settled = await Promise.all(
    config.configuredSources.map(async (src) => {
      try {
        const json = await fetchJsonFromDynamicSource(src.url);
        const rawRows = extractRawMatchRows(json);
        const matches = rawRows.map((row, idx) => normalizeSingleMatch(row, idx, src.field));
        const info: ConfiguredSourceInfo = {
          field: src.field,
          label: src.label,
          ok: true,
          matchCount: matches.length,
        };
        return { info, matches };
      } catch (err) {
        const info: ConfiguredSourceInfo = {
          field: src.field,
          label: src.label,
          ok: false,
          matchCount: 0,
          error: err instanceof Error ? sanitizeErrorMessage(err.message) : 'Unable to fetch source.',
        };
        return { info, matches: [] as MatchItem[] };
      }
    })
  );

  const sources = settled.map((s) => s.info);
  const allMatches = settled.flatMap((s) => s.matches);

  const statusRank: Record<MatchStatus, number> = { live: 0, upcoming: 1, finished: 2 };
  allMatches.sort((a, b) => {
    const rankDiff = statusRank[a.status] - statusRank[b.status];
    if (rankDiff !== 0) return rankDiff;
    return (a.matchTimeUnix ?? Number.MAX_SAFE_INTEGER) - (b.matchTimeUnix ?? Number.MAX_SAFE_INTEGER);
  });

  const anySourceOk = sources.some((s) => s.ok);

  return {
    success: anySourceOk,
    allSourcesEmpty: false,
    message: anySourceOk
      ? undefined
      : sources.map((s) => `${s.label}: ${s.error || 'Unavailable'}`).join(' | '),
    sources,
    matches: allMatches,
    lastSyncedAt: nowIso,
  };
}

function parseDateValue(raw: unknown): number | null {
  const s = asString(raw);
  if (!s) return null;
  const ms = Date.parse(s);
  return Number.isNaN(ms) ? null : ms;
}

export async function authenticateWithAppsScript(
  username: string,
  password: string,
  deviceId: string
): Promise<{ ok: boolean; user?: UserAccount; message?: string }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);

    // Send POST JSON request to the Apps Script endpoint as required by doPost(e).
    // Node fetch follows the 302 redirect from script.google.com to script.googleusercontent.com with GET automatically.
    const res = await fetch(APPS_SCRIPT_BASE_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        action: 'login',
        username,
        password,
        deviceId,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return { ok: false, message: `Login API returned HTTP ${res.status}.` };
    }

    const rawText = await res.text();
    let payload: RawObj;
    try {
      payload = JSON.parse(rawText) as RawObj;
    } catch {
      return {
        ok: false,
        message: 'Login API returned an unexpected non-JSON response.',
      };
    }

    // Never accept the GET online health payload as a login success
    if (
      payload.status === 'online' &&
      !payload.user &&
      !payload.data &&
      !payload.role &&
      !payload.username &&
      payload.authenticated === undefined
    ) {
      return {
        ok: false,
        message: 'Received API online status instead of a login response.',
      };
    }

    if (payload.success !== true) {
      return {
        ok: false,
        message: pickString(
          payload,
          ['message', 'error', 'reason'],
          'Authentication failed. Please check your credentials.'
        ),
      };
    }

    const userRecord = (
      payload.user && typeof payload.user === 'object'
        ? payload.user
        : payload.data && typeof payload.data === 'object'
          ? payload.data
          : payload
    ) as RawObj;

    const resolvedUsername = pickString(userRecord, ['username', 'user', 'name'], username);
    const accountStatus = pickString(
      userRecord,
      ['status', 'accountStatus', 'account_status', 'Status'],
      'active'
    );

    const normalizedStatus = accountStatus.toLowerCase();
    if (
      normalizedStatus === 'inactive' ||
      normalizedStatus === 'disabled' ||
      normalizedStatus === 'suspended' ||
      normalizedStatus === 'blocked' ||
      normalizedStatus === 'banned' ||
      normalizedStatus === 'expired'
    ) {
      return { ok: false, message: `Account is ${accountStatus}.` };
    }

    const now = Date.now();
    const startRaw = pickString(userRecord, ['startDate', 'start_date', 'StartDate', 'start']);
    const startMs = parseDateValue(startRaw);
    if (startMs !== null && now < startMs) {
      return { ok: false, message: `Account starts on ${startRaw}.` };
    }

    const expiryRaw = pickString(
      userRecord,
      ['expiryDate', 'expiry_date', 'endDate', 'end_date', 'ExpiryDate', 'expiry']
    );
    const expiryMs = parseDateValue(expiryRaw);
    if (expiryMs !== null && now > expiryMs + 86399000) {
      return { ok: false, message: `Account expired on ${expiryRaw}.` };
    }

    const deviceLimit = pickNumber(userRecord, ['deviceLimit', 'device_limit', 'maxDevices', 'DeviceLimit']);
    const activeDevices = pickNumber(userRecord, ['activeDevices', 'active_devices', 'deviceCount']);
    if (
      deviceLimit !== null &&
      activeDevices !== null &&
      deviceLimit > 0 &&
      activeDevices > deviceLimit
    ) {
      return {
        ok: false,
        message: `Device limit reached (${activeDevices}/${deviceLimit}).`,
      };
    }

    const role = pickString(userRecord, ['role', 'Role', 'userRole'], 'member');

    return {
      ok: true,
      user: {
        username: resolvedUsername,
        role,
        status: accountStatus,
        startDate: startRaw || undefined,
        expiryDate: expiryRaw || undefined,
        deviceLimit: deviceLimit ?? undefined,
        activeDevices: activeDevices ?? undefined,
        deviceId,
      },
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Unable to reach Google Apps Script Login API.',
    };
  }
}

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const REVOKED_TOKENS = new Set<string>();

export function signSessionToken(user: UserAccount): string {
  const payload = {
    user,
    iat: Date.now(),
    exp: Date.now() + 12 * 60 * 60 * 1000,
    jti: crypto.randomUUID(),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): UserAccount | null {
  if (!token || REVOKED_TOKENS.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      user: UserAccount;
      exp: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed.user;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): void {
  if (token) REVOKED_TOKENS.add(token);
}

export function maskLoginResponse(user: UserAccount, token: string): LoginResponse {
  return {
    success: true,
    token,
    user,
  };
}
