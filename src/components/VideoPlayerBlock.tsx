import { useEffect, useMemo, useRef, useState } from 'react';
import { Captions, Loader2, Play, RotateCw } from 'lucide-react';
import type { ReaderBlock, SubtitleCue, SubtitlesResponse } from '../../shared/types.ts';
import {
  FONT_SIZE_CONFIG,
  type FontFamilyPreset,
  type FontSizePreset,
  type ReadingTheme,
} from '../constants/bookmarks.ts';
import { fetchApiJson } from '../utils/api.ts';

type VideoBlockData = Extract<ReaderBlock, { type: 'video' }>;

interface VideoPlayerBlockProps {
  block: VideoBlockData;
  fontSize: FontSizePreset;
  fontFamily: FontFamilyPreset;
  theme: ReadingTheme;
  autoSubtitles?: boolean;
}

function formatCueTime(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function VideoPlayerBlock({
  block,
  fontSize,
  fontFamily,
  theme,
  autoSubtitles = true,
}: VideoPlayerBlockProps) {
  const [subtitles, setSubtitles] = useState<SubtitlesResponse | null>(null);
  const [loadingSubs, setLoadingSubs] = useState<boolean>(false);
  const [subsError, setSubsError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [showTranscript, setShowTranscript] = useState<boolean>(true);
  const [embedStartSec, setEmbedStartSec] = useState<number | null>(null);
  const [manualLoadRequested, setManualLoadRequested] = useState<boolean>(false);
  const [retryCount, setRetryCount] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement>(null);

  const isDarkLike = theme === 'dark' || theme === 'high-contrast';
  const isHighContrast = theme === 'high-contrast';
  const size = FONT_SIZE_CONFIG[fontSize];
  const fontClass = fontFamily === 'serif' ? 'font-reader-serif' : 'font-reader-sans';

  useEffect(() => {
    let cancelled = false;
    if (!block.subtitleTracks || block.subtitleTracks.length === 0) {
      setSubtitles(null);
      return;
    }
    if (!autoSubtitles && !manualLoadRequested) {
      return;
    }

    setLoadingSubs(true);
    setSubsError(null);

    fetchApiJson<SubtitlesResponse>('/api/subtitles', { tracks: block.subtitleTracks })
      .then((data) => {
        if (!cancelled) {
          setSubtitles(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSubsError(
            err instanceof Error ? err.message : 'No se pudieron traducir los subtítulos.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSubs(false);
      });

    return () => {
      cancelled = true;
    };
  }, [autoSubtitles, block.subtitleTracks, manualLoadRequested, retryCount]);

  const vttBlobUrl = useMemo(() => {
    if (!subtitles?.vttContent) return undefined;
    const blob = new Blob([subtitles.vttContent], { type: 'text/vtt;charset=utf-8' });
    return URL.createObjectURL(blob);
  }, [subtitles?.vttContent]);

  useEffect(() => {
    return () => {
      if (vttBlobUrl) {
        URL.revokeObjectURL(vttBlobUrl);
      }
    };
  }, [vttBlobUrl]);

  const activeCue: SubtitleCue | undefined = useMemo(() => {
    if (!subtitles?.cues?.length) return undefined;
    return subtitles.cues.find(
      (c) => currentTime >= c.startSec && currentTime <= c.endSec,
    );
  }, [currentTime, subtitles]);

  const computedEmbedUrl = useMemo(() => {
    if (!block.embedUrl) return undefined;
    if (embedStartSec === null) return block.embedUrl;
    if (block.provider === 'YouTube') {
      const sep = block.embedUrl.includes('?') ? '&' : '?';
      return `${block.embedUrl}${sep}start=${Math.floor(embedStartSec)}&autoplay=1`;
    }
    if (block.provider === 'Vimeo') {
      return `${block.embedUrl}#t=${Math.floor(embedStartSec)}s`;
    }
    return block.embedUrl;
  }, [block.embedUrl, block.provider, embedStartSec]);

  const containerClass = isHighContrast
    ? 'bg-neutral-950 border border-neutral-600 text-white'
    : isDarkLike
    ? 'bg-slate-900 border border-slate-800 text-slate-100'
    : theme === 'warm'
    ? 'bg-[#F2ECE0] border border-stone-300/80 text-stone-900'
    : 'bg-slate-50 border border-slate-200 text-slate-900';

  const mutedClass = isHighContrast
    ? 'text-neutral-300'
    : isDarkLike
    ? 'text-slate-400'
    : theme === 'warm'
    ? 'text-stone-600'
    : 'text-slate-600';

  const subtitleStageClass = isHighContrast
    ? 'bg-black border border-neutral-500 text-white'
    : 'bg-slate-950 border border-slate-800 text-white';

  const jumpToCue = (cue: SubtitleCue) => {
    if (block.mode === 'native' && videoRef.current) {
      videoRef.current.currentTime = cue.startSec;
      void videoRef.current.play();
    } else if (block.mode === 'embed') {
      setEmbedStartSec(cue.startSec);
    }
  };

  return (
    <div className={`rounded-2xl overflow-hidden ${containerClass}`}>
      <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-black/10 dark:border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <Play className="w-4 h-4 shrink-0 text-blue-600 dark:text-sky-400" aria-hidden="true" />
          <span className="text-sm font-bold truncate">
            {block.provider} · Reproductor sin publicidad
          </span>
        </div>
        <span className={`text-xs font-semibold whitespace-nowrap shrink-0 ${mutedClass}`}>
          Subtítulos ES
        </span>
      </div>

      {block.mode === 'native' && block.videoSrc ? (
        <div className="bg-black">
          <video
            ref={videoRef}
            src={block.videoSrc}
            poster={block.poster}
            controls
            playsInline
            preload="metadata"
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            className="w-full max-h-[460px] bg-black"
          >
            {vttBlobUrl && (
              <track
                kind="subtitles"
                src={vttBlobUrl}
                srcLang="es"
                label="Español"
                default
              />
            )}
          </video>

          {/* Live synced large-letter Spanish subtitle bar */}
          {subtitles && (
            <div className={`px-4 py-4 text-center min-h-[72px] flex items-center justify-center ${subtitleStageClass}`}>
              <p className={`${size.bodyClass} ${fontClass} font-semibold leading-snug`}>
                {activeCue ? activeCue.text : 'Escuchando video en español...'}
              </p>
            </div>
          )}
        </div>
      ) : computedEmbedUrl ? (
        <div className="aspect-video w-full bg-black">
          <iframe
            src={computedEmbedUrl}
            title={block.title || `Video en ${block.provider}`}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      ) : null}

      {/* Large-print Spanish Subtitles Panel */}
      <div className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Captions className="w-5 h-5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
            <span className="text-[16px] font-bold">Subtítulos en español (letra grande)</span>
          </div>

          {subtitles && subtitles.cues.length > 0 && (
            <button
              type="button"
              onClick={() => setShowTranscript((prev) => !prev)}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-sm font-semibold cursor-pointer ${
                isDarkLike
                  ? 'border-slate-700 bg-slate-800 text-slate-100'
                  : 'border-slate-300 bg-white text-slate-900'
              }`}
            >
              {showTranscript ? 'Ocultar lista' : 'Ver subtítulos'}
            </button>
          )}
        </div>

        {loadingSubs ? (
          <div className="flex items-center gap-2 text-[16px] font-medium py-2">
            <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
            <span>Descargando y traduciendo subtítulos al español...</span>
          </div>
        ) : subsError ? (
          <div className="space-y-2.5">
            <p className={`text-[15px] ${mutedClass}`}>{subsError}</p>
            <button
              type="button"
              onClick={() => setRetryCount((c) => c + 1)}
              className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-semibold inline-flex items-center gap-2 cursor-pointer ${
                isDarkLike
                  ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                  : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
              }`}
            >
              <RotateCw className="w-4 h-4" />
              <span>Reintentar subtítulos</span>
            </button>
          </div>
        ) : subtitles && subtitles.cues.length > 0 ? (
          showTranscript && (
            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {subtitles.cues.map((cue, idx) => {
                const isActive =
                  block.mode === 'native' &&
                  currentTime >= cue.startSec &&
                  currentTime <= cue.endSec;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => jumpToCue(cue)}
                    className={`w-full text-left rounded-xl p-3 transition-colors flex items-start gap-3 cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : isHighContrast
                        ? 'bg-black border border-neutral-700 hover:bg-neutral-900 text-white'
                        : isDarkLike
                        ? 'bg-slate-800/70 hover:bg-slate-800 text-slate-100'
                        : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-900'
                    }`}
                  >
                    <span
                      className={`text-xs font-bold tabular-nums pt-1 shrink-0 ${
                        isActive ? 'text-white' : mutedClass
                      }`}
                    >
                      {formatCueTime(cue.startSec)}
                    </span>
                    <span className={`${size.bodyClass} ${fontClass} leading-snug`}>
                      {cue.text}
                    </span>
                  </button>
                );
              })}
            </div>
          )
        ) : !autoSubtitles && !manualLoadRequested && block.subtitleTracks.length > 0 ? (
          <button
            type="button"
            onClick={() => setManualLoadRequested(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
          >
            Cargar subtítulos en español
          </button>
        ) : (
          <p className={`text-[15px] leading-relaxed ${mutedClass}`}>
            Se activaron automáticamente los subtítulos en español en el reproductor. Si el video
            dispone de pistas cerradas, aparecerán dentro del video con el botón CC.
          </p>
        )}
      </div>
    </div>
  );
}
