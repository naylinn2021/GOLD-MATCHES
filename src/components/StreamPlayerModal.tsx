import * as dashjs from 'dashjs';
import Hls from 'hls.js';
import {
  AlertCircle,
  ExternalLink,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radio,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import mpegts from 'mpegts.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MatchItem } from '../types/match';

interface StreamPlayerModalProps {
  match: MatchItem | null;
  onClose: () => void;
}

type ExternalPlayerId = 'network' | 'vlc' | 'mx';
type BrowserPlayerMode = 'smart-tv' | 'builtin';

const EXTERNAL_PLAYERS: Array<{ id: ExternalPlayerId; label: string }> = [
  { id: 'network', label: 'Network Streaming Player' },
  { id: 'vlc', label: 'VLC Player' },
  { id: 'mx', label: 'MX Player' },
];

function getDashNamespace() {
  return typeof dashjs.MediaPlayer === 'function'
    ? dashjs
    : ((dashjs as unknown as { default?: typeof dashjs }).default ?? dashjs);
}

interface DeviceCapabilities {
  isAndroid: boolean;
  isSmartTvBrowser: boolean;
  hasHtml5Video: boolean;
  nativeHls: boolean;
  mseHls: boolean;
  mseDash: boolean;
  mseTs: boolean;
  nativeTs: boolean;
  nativeMp4: boolean;
}

function detectDeviceCapabilities(): DeviceCapabilities {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isAndroid = /android/i.test(ua);
  const isSmartTvBrowser =
    !isAndroid &&
    /tizen|web0s|webos|smart-tv|smarttv|hbbtv|netcast|viera|bravia|vidaa|hisense|dtv|tv safari/i.test(
      ua
    );

  if (typeof document === 'undefined') {
    return {
      isAndroid,
      isSmartTvBrowser,
      hasHtml5Video: false,
      nativeHls: false,
      mseHls: false,
      mseDash: false,
      mseTs: false,
      nativeTs: false,
      nativeMp4: false,
    };
  }

  const probeVideo = document.createElement('video');
  const hasHtml5Video = typeof probeVideo.canPlayType === 'function';
  const nativeHls =
    hasHtml5Video &&
    (probeVideo.canPlayType('application/vnd.apple.mpegurl') !== '' ||
      probeVideo.canPlayType('application/x-mpegURL') !== '');
  const nativeTs = hasHtml5Video && probeVideo.canPlayType('video/mp2t') !== '';
  const nativeMp4 = hasHtml5Video && probeVideo.canPlayType('video/mp4') !== '';

  const win =
    typeof window !== 'undefined'
      ? (window as unknown as {
          MediaSource?: typeof MediaSource;
          ManagedMediaSource?: typeof MediaSource;
        })
      : undefined;
  const mediaSourceApi = win?.MediaSource || win?.ManagedMediaSource;
  const hasMse =
    Boolean(mediaSourceApi) && typeof mediaSourceApi?.isTypeSupported === 'function';

  const supportsH264Aac =
    Boolean(hasMse && mediaSourceApi) &&
    (mediaSourceApi!.isTypeSupported('video/mp4; codecs="avc1.42E01E, mp4a.40.2"') ||
      mediaSourceApi!.isTypeSupported('video/mp4; codecs="avc1.4D401E, mp4a.40.2"') ||
      mediaSourceApi!.isTypeSupported('video/mp4; codecs="avc1.64001F, mp4a.40.2"'));

  const dashNs = getDashNamespace();
  const dashSupported =
    typeof dashNs.MediaPlayer === 'function' &&
    (typeof dashNs.supportsMediaSource !== 'function' || dashNs.supportsMediaSource());

  const mseHls = Hls.isSupported() && supportsH264Aac;
  const mseDash = hasMse && supportsH264Aac && dashSupported;
  const mseTs = mpegts.isSupported() && hasMse && supportsH264Aac;

  return {
    isAndroid,
    isSmartTvBrowser,
    hasHtml5Video,
    nativeHls,
    mseHls,
    mseDash,
    mseTs,
    nativeTs,
    nativeMp4,
  };
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function buildAndroidIntentUri(
  playerId: ExternalPlayerId,
  streamUrl: string,
  title: string
): string | null {
  let parsed: URL;
  try {
    parsed = new URL(streamUrl);
  } catch {
    return null;
  }

  const scheme = parsed.protocol.replace(':', '');
  const hostAndPath = `${parsed.host}${parsed.pathname}${parsed.search}`;
  const encodedTitle = encodeURIComponent(title);

  if (playerId === 'network') {
    return `intent://${hostAndPath}#Intent;scheme=${scheme};package=com.genuine.leone;type=video/*;action=android.intent.action.VIEW;S.title=${encodedTitle};end`;
  }
  if (playerId === 'vlc') {
    return `intent://${hostAndPath}#Intent;scheme=${scheme};package=org.videolan.vlc;type=video/*;action=android.intent.action.VIEW;S.title=${encodedTitle};end`;
  }
  return `intent://${hostAndPath}#Intent;scheme=${scheme};package=com.mxtech.videoplayer.ad;type=video/*;action=android.intent.action.VIEW;S.title=${encodedTitle};end`;
}

export function StreamPlayerModal({ match, onClose }: StreamPlayerModalProps) {
  const capabilities = useMemo(() => detectDeviceCapabilities(), []);

  const [playerMode, setPlayerMode] = useState<BrowserPlayerMode>(() =>
    capabilities.isAndroid ? 'builtin' : 'smart-tv'
  );
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [externalLaunchNotice, setExternalLaunchNotice] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const launchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedIndex(0);
    setPlaybackError(null);
    setExternalLaunchNotice(null);
    setIsPlaying(false);
    setPlayerMode(capabilities.isAndroid ? 'builtin' : 'smart-tv');
  }, [match, capabilities.isAndroid]);

  useEffect(() => {
    if (match) {
      const target = playBtnRef.current || closeBtnRef.current;
      target?.focus();
    }
    return () => {
      if (launchTimerRef.current !== null) {
        window.clearTimeout(launchTimerRef.current);
      }
    };
  }, [match]);

  useEffect(() => {
    const handleFsChange = () => {
      const fsDoc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || fsDoc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  const availableStreams =
    match?.streams.filter((s) => Boolean(s?.url && isSafeHttpUrl(s.url))) || [];
  const activeStream = availableStreams[selectedIndex] || availableStreams[0];
  const hasStream = Boolean(activeStream?.url);

  const togglePlayPause = useCallback(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (videoEl.paused) {
      videoEl.play().catch(() => {
        setPlaybackError('Playback was blocked by browser autoplay rules. Press Play again.');
      });
    } else {
      videoEl.pause();
    }
  }, []);

  const toggleMute = useCallback(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    videoEl.muted = !videoEl.muted;
    setIsMuted(videoEl.muted);
  }, []);

  const adjustVolume = useCallback((delta: number) => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    const next = Math.min(1, Math.max(0, Math.round((videoEl.volume + delta) * 10) / 10));
    videoEl.volume = next;
    videoEl.muted = next === 0;
    setVolume(next);
    setIsMuted(next === 0);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const container = stageRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    if (!container) return;

    const fsDoc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };

    try {
      if (document.fullscreenElement || fsDoc.webkitFullscreenElement) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (fsDoc.webkitExitFullscreen) {
          await fsDoc.webkitExitFullscreen();
        }
      } else if (container.requestFullscreen) {
        await container.requestFullscreen();
      } else if (container.webkitRequestFullscreen) {
        await container.webkitRequestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejection on restricted TV frames
    }
  }, []);

  // Smart TV remote hardware media keys (Play/Pause/Stop/Mute including Tizen/webOS keyCodes)
  useEffect(() => {
    if (!match || playerMode !== 'smart-tv') return;
    const onMediaKey = (e: KeyboardEvent) => {
      const code = e.keyCode;
      if (e.key === 'MediaPlayPause' || code === 10252) {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === 'MediaPlay' || code === 415) {
        e.preventDefault();
        videoRef.current?.play().catch(() => {});
      } else if (e.key === 'MediaPause' || e.key === 'MediaStop' || code === 19 || code === 413) {
        e.preventDefault();
        videoRef.current?.pause();
      } else if (e.key === 'AudioVolumeMute' || e.key === 'VolumeMute') {
        e.preventDefault();
        toggleMute();
      }
    };
    window.addEventListener('keydown', onMediaKey);
    return () => window.removeEventListener('keydown', onMediaKey);
  }, [match, playerMode, togglePlayPause, toggleMute]);

  useEffect(() => {
    if (!match || !hasStream || !activeStream) return;
    if (activeStream.format === 'iframe' || activeStream.format === 'external') return;

    const videoEl = videoRef.current;
    if (!videoEl) return;

    setPlaybackError(null);
    setIsPlaying(false);

    if (!capabilities.hasHtml5Video) {
      setPlaybackError('HTML5 video playback is not supported in this browser.');
      return;
    }

    let hls: Hls | null = null;
    let dashPlayer: dashjs.MediaPlayerClass | null = null;
    let tsPlayer: mpegts.Player | null = null;
    let nativeErrorHandler: (() => void) | null = null;
    let hlsFallbackAttempted = false;
    let hlsMediaRecovered = false;
    let disposed = false;

    const url = activeStream.url;
    const fmt = activeStream.format;
    const serverLabel = `Server ${selectedIndex + 1}`;
    const androidHint = capabilities.isAndroid
      ? ' Select another server or use an external player below.'
      : ' Select another server below if available.';

    const clearNativeErrorHandler = () => {
      if (nativeErrorHandler) {
        videoEl.removeEventListener('error', nativeErrorHandler);
        nativeErrorHandler = null;
      }
    };

    const startHlsJs = () => {
      clearNativeErrorHandler();
      hls = new Hls({ enableWorker: true });
      hls.loadSource(url);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (!disposed) {
          videoEl.play().catch(() => {});
        }
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (disposed || !data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !hlsMediaRecovered && hls) {
          hlsMediaRecovered = true;
          hls.recoverMediaError();
          return;
        }
        setPlaybackError(`${serverLabel} failed to load.${androidHint}`);
      });
    };

    const attachNativeErrorHandler = (allowHlsFallback: boolean) => {
      clearNativeErrorHandler();
      nativeErrorHandler = () => {
        if (disposed) return;
        if (allowHlsFallback && !hlsFallbackAttempted && capabilities.mseHls) {
          hlsFallbackAttempted = true;
          videoEl.removeAttribute('src');
          videoEl.load();
          startHlsJs();
          return;
        }
        const mediaErr = videoEl.error;
        let reason = `${serverLabel} failed to load.`;
        if (mediaErr?.code === MediaError.MEDIA_ERR_NETWORK) {
          reason = `${serverLabel} failed due to a network error.`;
        } else if (mediaErr?.code === MediaError.MEDIA_ERR_DECODE) {
          reason = `${serverLabel} stream could not be decoded by this browser.`;
        } else if (mediaErr?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
          reason = `${serverLabel} stream format or codec is not supported by this browser.`;
        }
        setPlaybackError(`${reason}${androidHint}`);
      };
      videoEl.addEventListener('error', nativeErrorHandler);
    };

    try {
      if (fmt === 'm3u8' || /\.m3u8(\?|$)/i.test(url)) {
        // Prefer native HLS on Smart TVs (Samsung Tizen / LG webOS) when available, with automatic Hls.js fallback
        if (capabilities.nativeHls && (playerMode === 'smart-tv' || !capabilities.mseHls)) {
          attachNativeErrorHandler(capabilities.mseHls);
          videoEl.src = url;
          videoEl.play().catch(() => {});
        } else if (capabilities.mseHls) {
          startHlsJs();
        } else if (capabilities.nativeHls) {
          attachNativeErrorHandler(false);
          videoEl.src = url;
          videoEl.play().catch(() => {});
        } else {
          setPlaybackError(
            `This browser does not support HLS (.m3u8) stream playback or required codecs.${androidHint}`
          );
        }
      } else if (fmt === 'mpd' || /\.mpd(\?|$)/i.test(url)) {
        if (!capabilities.mseDash) {
          setPlaybackError(
            `This browser does not support MPEG-DASH (.mpd) playback or required codecs.${androidHint}`
          );
        } else {
          const dashNs = getDashNamespace();
          dashPlayer = dashNs.MediaPlayer().create();
          dashPlayer.initialize(videoEl, url, true);
          dashPlayer.on(dashNs.MediaPlayer.events.ERROR, () => {
            if (!disposed) {
              setPlaybackError(`${serverLabel} failed to load.${androidHint}`);
            }
          });
        }
      } else if (fmt === 'ts' || fmt === 'flv' || /\.(ts|flv)(\?|$)/i.test(url)) {
        const isFlv = fmt === 'flv' || /\.flv(\?|$)/i.test(url);
        if (!isFlv && capabilities.nativeTs && playerMode === 'smart-tv') {
          attachNativeErrorHandler(false);
          videoEl.src = url;
          videoEl.play().catch(() => {});
        } else if (capabilities.mseTs) {
          const mediaType = isFlv ? 'flv' : 'mpegts';
          tsPlayer = mpegts.createPlayer({
            type: mediaType,
            isLive: true,
            url,
          });
          tsPlayer.attachMediaElement(videoEl);
          tsPlayer.load();
          Promise.resolve(tsPlayer.play()).catch(() => {});
          tsPlayer.on(mpegts.Events.ERROR, () => {
            if (!disposed) {
              setPlaybackError(
                `${serverLabel} stream could not be played in this browser.${androidHint}`
              );
            }
          });
        } else if (!isFlv && capabilities.nativeTs) {
          attachNativeErrorHandler(false);
          videoEl.src = url;
          videoEl.play().catch(() => {});
        } else {
          setPlaybackError(
            `TS stream playback is not supported in this browser.${androidHint}`
          );
        }
      } else {
        if (!capabilities.nativeMp4 && fmt === 'mp4') {
          setPlaybackError(`This browser does not support MP4 playback.${androidHint}`);
        } else {
          attachNativeErrorHandler(false);
          videoEl.src = url;
          videoEl.play().catch(() => {});
        }
      }
    } catch {
      setPlaybackError(`${serverLabel} failed to load.${androidHint}`);
    }

    return () => {
      disposed = true;
      clearNativeErrorHandler();
      if (hls) {
        hls.destroy();
      }
      if (dashPlayer) {
        dashPlayer.reset();
      }
      if (tsPlayer) {
        tsPlayer.destroy();
      }
      videoEl.removeAttribute('src');
      videoEl.load();
    };
  }, [match, activeStream, hasStream, selectedIndex, playerMode, capabilities]);

  if (!match) return null;

  const isLive = match.status === 'live';
  const hasScores = match.homeScore !== null && match.awayScore !== null;
  const matchTitle = `${match.homeTeam} vs ${match.awayTeam}`;

  const handleLaunchExternalPlayer = (playerId: ExternalPlayerId, playerLabel: string) => {
    if (!activeStream?.url || !isSafeHttpUrl(activeStream.url)) {
      setExternalLaunchNotice('No valid stream is selected.');
      return;
    }

    if (launchTimerRef.current !== null) {
      window.clearTimeout(launchTimerRef.current);
      launchTimerRef.current = null;
    }

    setExternalLaunchNotice(null);

    const uri = buildAndroidIntentUri(playerId, activeStream.url, matchTitle);
    if (!uri) {
      setExternalLaunchNotice(`${playerLabel} could not be opened on this device.`);
      return;
    }

    let appOpened = false;
    const markOpened = () => {
      appOpened = true;
      if (launchTimerRef.current !== null) {
        window.clearTimeout(launchTimerRef.current);
        launchTimerRef.current = null;
      }
      window.removeEventListener('blur', markOpened);
      document.removeEventListener('visibilitychange', onVisChange);
    };
    const onVisChange = () => {
      if (document.hidden) markOpened();
    };

    window.addEventListener('blur', markOpened);
    document.addEventListener('visibilitychange', onVisChange);

    try {
      const launcher = document.createElement('a');
      launcher.href = uri;
      launcher.style.display = 'none';
      document.body.appendChild(launcher);
      launcher.click();
      document.body.removeChild(launcher);
    } catch {
      markOpened();
      setExternalLaunchNotice(
        `${playerLabel} could not be opened. Ensure ${playerLabel} is installed on this device.`
      );
      return;
    }

    launchTimerRef.current = window.setTimeout(() => {
      window.removeEventListener('blur', markOpened);
      document.removeEventListener('visibilitychange', onVisChange);
      if (!appOpened && !document.hidden) {
        setExternalLaunchNotice(
          `${playerLabel} is not installed or could not be opened on this device.`
        );
      }
    }, 1300);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={matchTitle}
      data-tv-scope="modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-2 backdrop-blur-sm sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={
          isFullscreen
            ? 'flex h-full w-full flex-col overflow-hidden bg-[#12151C]'
            : 'flex max-h-[95vh] w-full max-w-5xl flex-col overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#12151C] shadow-2xl'
        }
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
              {isLive && (
                <span className="inline-flex items-center gap-1 font-mono font-bold text-[#F87171]">
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>LIVE {match.minuteOrTime}</span>
                </span>
              )}
              {!isLive && (
                <span>
                  {match.dateLabel} · {match.minuteOrTime}
                </span>
              )}
              <span aria-hidden="true">·</span>
              <span className="truncate">{match.competition}</span>
              {hasScores && (isLive || match.status === 'finished') && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold tabular-nums text-[#F8FAFC]">
                    {match.homeScore} : {match.awayScore}
                  </span>
                </>
              )}
            </div>
            <h2 className="mt-0.5 font-display text-xl font-bold tracking-tight text-[#F8FAFC] truncate sm:text-2xl">
              {matchTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!capabilities.isAndroid && (
              <div
                role="group"
                aria-label="Browser player mode"
                className="hidden sm:flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#0A0C10] p-0.5"
              >
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => {
                    setPlaybackError(null);
                    setPlayerMode('smart-tv');
                  }}
                  className={`min-h-[36px] rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                    playerMode === 'smart-tv'
                      ? 'bg-[#D4AF37] text-[#0A0C10]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Smart TV Browser Player
                </button>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => {
                    setPlaybackError(null);
                    setPlayerMode('builtin');
                  }}
                  className={`min-h-[36px] rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                    playerMode === 'builtin'
                      ? 'bg-white/[0.15] text-[#F8FAFC]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  Built-in Player
                </button>
              </div>
            )}

            <button
              ref={closeBtnRef}
              type="button"
              data-tv-focusable="true"
              onClick={onClose}
              aria-label="Close player"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-[#F8FAFC] hover:bg-white/[0.1]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 16:9 Broadcast Stage */}
        <div
          ref={stageRef}
          className={
            isFullscreen
              ? 'relative flex h-full w-full flex-col bg-[#0A0C10]'
              : 'relative flex flex-col bg-[#0A0C10]'
          }
        >
          <div
            className={
              isFullscreen
                ? 'relative flex-1 min-h-0 w-full bg-[#0A0C10]'
                : 'relative aspect-video max-h-[58vh] w-full bg-[#0A0C10]'
            }
          >
            {hasStream && activeStream ? (
              activeStream.format === 'iframe' ? (
                <iframe
                  src={activeStream.url}
                  title={matchTitle}
                  allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              ) : activeStream.format === 'external' ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <Tv className="h-10 w-10 text-[#F5C451]" aria-hidden="true" />
                  <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                    Unsupported Format in Browser
                  </h3>
                  <p className="max-w-md text-sm text-[#94A3B8]">
                    {capabilities.isAndroid
                      ? 'This stream format is not directly playable in the browser. Choose an external player below or try another server.'
                      : 'This stream format is not supported by your Smart TV web browser. Please select another server below.'}
                  </p>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    controls={playerMode === 'builtin'}
                    playsInline
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onVolumeChange={() => {
                      if (videoRef.current) {
                        setVolume(videoRef.current.volume);
                        setIsMuted(videoRef.current.muted);
                      }
                    }}
                    className="h-full w-full object-contain"
                  />
                  {playbackError && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0A0C10]/92 p-6 text-center">
                      <Tv className="h-9 w-9 text-[#F5C451]" aria-hidden="true" />
                      <p className="max-w-lg text-sm text-[#F8FAFC]">{playbackError}</p>
                    </div>
                  )}
                </>
              )
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                <Tv className="h-10 w-10 text-[#94A3B8]" aria-hidden="true" />
                <h3 className="font-display text-2xl font-bold text-[#F8FAFC]">
                  No Stream Available
                </h3>
                <p className="max-w-md text-sm text-[#94A3B8]">
                  A live stream is not currently available for this match.
                </p>
              </div>
            )}
          </div>

          {/* TV-Friendly Smart TV Browser Player Control Bar */}
          {!capabilities.isAndroid &&
            playerMode === 'smart-tv' &&
            hasStream &&
            activeStream &&
            activeStream.format !== 'iframe' &&
            activeStream.format !== 'external' && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#0F131A] px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    ref={playBtnRef}
                    type="button"
                    data-tv-focusable="true"
                    onClick={togglePlayPause}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0A0C10] hover:bg-[#F5C451]"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                        <span>Play</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={toggleMute}
                    aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs font-semibold text-[#F8FAFC] hover:bg-white/[0.08]"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="h-4 w-4 text-[#F87171]" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-[#F5C451]" aria-hidden="true" />
                    )}
                    <span>{isMuted || volume === 0 ? 'Muted' : 'Mute'}</span>
                  </button>

                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => adjustVolume(-0.1)}
                    aria-label="Decrease volume"
                    className="min-h-[44px] min-w-[44px] rounded-lg border border-white/[0.12] bg-white/[0.04] px-2.5 py-2 text-xs font-semibold text-[#CBD5E1] hover:bg-white/[0.08]"
                  >
                    Vol -
                  </button>

                  <span className="font-mono text-xs tabular-nums text-[#94A3B8] px-1">
                    {Math.round((isMuted ? 0 : volume) * 100)}%
                  </span>

                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => adjustVolume(0.1)}
                    aria-label="Increase volume"
                    className="min-h-[44px] min-w-[44px] rounded-lg border border-white/[0.12] bg-white/[0.04] px-2.5 py-2 text-xs font-semibold text-[#CBD5E1] hover:bg-white/[0.08]"
                  >
                    Vol +
                  </button>
                </div>

                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={toggleFullscreen}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] hover:bg-white/[0.08]"
                >
                  {isFullscreen ? (
                    <>
                      <Minimize2 className="h-4 w-4 text-[#F5C451]" aria-hidden="true" />
                      <span>Exit Fullscreen</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-4 w-4 text-[#F5C451]" aria-hidden="true" />
                      <span>Fullscreen</span>
                    </>
                  )}
                </button>
              </div>
            )}
        </div>

        {/* Server Buttons & Device-Appropriate Player Options */}
        <div className="space-y-2.5 border-t border-white/[0.08] px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {availableStreams.length > 0 &&
                availableStreams.map((_stream, index) => {
                  const selected = index === selectedIndex;
                  return (
                    <button
                      key={`server-${index + 1}`}
                      type="button"
                      data-tv-focusable="true"
                      aria-pressed={selected}
                      onClick={() => {
                        setPlaybackError(null);
                        setExternalLaunchNotice(null);
                        setSelectedIndex(index);
                      }}
                      className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        selected
                          ? 'bg-[#D4AF37] text-[#0A0C10] ring-2 ring-[#F5C451]/60'
                          : 'border border-white/[0.12] bg-white/[0.04] text-[#CBD5E1] hover:border-white/[0.25] hover:bg-white/[0.08]'
                      }`}
                    >
                      Server {index + 1}
                    </button>
                  );
                })}
            </div>

            {capabilities.isAndroid && hasStream && activeStream && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-xs font-medium text-[#94A3B8]">External Player:</span>
                {EXTERNAL_PLAYERS.map((player) => (
                  <button
                    key={player.id}
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => handleLaunchExternalPlayer(player.id, player.label)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] whitespace-nowrap transition-colors hover:border-[#D4AF37]/50 hover:bg-white/[0.08]"
                  >
                    <span>{player.label}</span>
                    <ExternalLink className="h-3.5 w-3.5 text-[#F5C451]" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}

            {!capabilities.isAndroid && (
              <div className="flex sm:hidden items-center gap-1.5">
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => {
                    setPlaybackError(null);
                    setPlayerMode(playerMode === 'smart-tv' ? 'builtin' : 'smart-tv');
                  }}
                  className="min-h-[40px] rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-[#F5C451]"
                >
                  {playerMode === 'smart-tv' ? 'Smart TV Browser Player' : 'Built-in Player'}
                </button>
              </div>
            )}
          </div>

          {externalLaunchNotice && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span>{externalLaunchNotice}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
