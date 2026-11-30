import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { ReaderBlock, TextSegment } from '../../shared/types.ts';
import {
  FONT_SIZE_CONFIG,
  type FontFamilyPreset,
  type FontSizePreset,
  type LineSpacingPreset,
  type ReadingTheme,
} from '../constants/bookmarks.ts';
import { VideoPlayerBlock } from './VideoPlayerBlock.tsx';

interface ReaderContentProps {
  blocks: ReaderBlock[];
  fontSize: FontSizePreset;
  fontFamily: FontFamilyPreset;
  theme: ReadingTheme;
  lineSpacing: LineSpacingPreset;
  autoSubtitles?: boolean;
  onNavigate: (url: string) => void;
}

function isSafeHttpUrl(url: string | undefined): url is string {
  if (!url) return false;
  return url.startsWith('http://') || url.startsWith('https://');
}

function ReaderImage({ src, alt, theme }: { src: string; alt: string; theme: ReadingTheme }) {
  const [failed, setFailed] = useState(false);

  if (failed || !isSafeHttpUrl(src)) {
    return null;
  }

  return (
    <figure className="my-6">
      <img
        src={src}
        alt={alt || 'Imagen del artículo'}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full max-h-[420px] object-cover rounded-2xl border border-black/10 dark:border-white/15"
      />
      {alt && (
        <figcaption
          className={`mt-2.5 text-[15px] leading-snug ${
            theme === 'high-contrast'
              ? 'text-neutral-200'
              : theme === 'dark'
              ? 'text-slate-400'
              : theme === 'warm'
              ? 'text-stone-600'
              : 'text-slate-600'
          }`}
        >
          {alt}
        </figcaption>
      )}
    </figure>
  );
}

export function ReaderContent({
  blocks,
  fontSize,
  fontFamily,
  theme,
  lineSpacing,
  autoSubtitles = true,
  onNavigate,
}: ReaderContentProps) {
  const size = FONT_SIZE_CONFIG[fontSize];
  const bodySizeClass = lineSpacing === 'wide' ? size.bodyWideClass : size.bodyClass;
  const fontClass = fontFamily === 'serif' ? 'font-reader-serif' : 'font-reader-sans';
  const isDarkLike = theme === 'dark' || theme === 'high-contrast';

  const linkClass =
    theme === 'high-contrast'
      ? 'text-sky-300 underline decoration-sky-300 underline-offset-4 hover:text-white font-semibold'
      : theme === 'dark'
      ? 'text-sky-300 underline decoration-sky-400/60 underline-offset-4 hover:text-sky-200 font-medium'
      : 'text-blue-700 underline decoration-blue-600/50 underline-offset-4 hover:text-blue-900 font-medium';

  const renderSegments = (segments: TextSegment[]) =>
    segments.map((seg, idx) => {
      if (isSafeHttpUrl(seg.href)) {
        return (
          <a
            key={idx}
            href={seg.href}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(seg.href!);
            }}
            className={linkClass}
          >
            {seg.bold ? <strong>{seg.text}</strong> : seg.text}
          </a>
        );
      }
      if (seg.bold) {
        return <strong key={idx}>{seg.text}</strong>;
      }
      return <span key={idx}>{seg.text}</span>;
    });

  const surfaceCardClass =
    theme === 'high-contrast'
      ? 'bg-neutral-950 border border-neutral-600 text-white hover:bg-neutral-900'
      : theme === 'dark'
      ? 'bg-slate-800/80 border border-slate-700/80 text-slate-100 hover:bg-slate-800'
      : theme === 'warm'
      ? 'bg-[#EFE8D8] border border-stone-300/80 text-stone-900 hover:bg-[#E7DEC9]'
      : 'bg-slate-50 border border-slate-200 text-slate-900 hover:bg-slate-100';

  const quoteClass =
    theme === 'high-contrast'
      ? 'bg-neutral-950 border border-neutral-600 text-white'
      : theme === 'dark'
      ? 'bg-slate-800/60 border border-slate-700 text-slate-200'
      : theme === 'warm'
      ? 'bg-[#F2ECE0] border border-stone-300 text-stone-800'
      : 'bg-slate-50 border border-slate-200 text-slate-800';

  if (blocks.length === 0) {
    return (
      <div className={`py-10 rounded-2xl p-6 text-center ${quoteClass}`}>
        <p className={bodySizeClass}>
          Esta página no tiene texto legible directo. Prueba abrir otra dirección o usar el buscador.
        </p>
      </div>
    );
  }

  return (
    <div className={`${fontClass} ${isDarkLike ? 'tracking-[0.01em]' : ''} space-y-5 break-words`}>
      {blocks.map((block) => {
        if (block.type === 'heading') {
          if (block.level === 1) {
            return (
              <h2 key={block.id} className={`${size.h1Class} font-bold pt-4 text-balance`}>
                {block.text}
              </h2>
            );
          }
          if (block.level === 2) {
            return (
              <h2 key={block.id} className={`${size.h2Class} font-bold pt-4 text-balance`}>
                {block.text}
              </h2>
            );
          }
          return (
            <h3 key={block.id} className={`${size.h3Class} font-semibold pt-3 text-balance`}>
              {block.text}
            </h3>
          );
        }

        if (block.type === 'paragraph') {
          return (
            <p key={block.id} className={bodySizeClass}>
              {renderSegments(block.segments)}
            </p>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote key={block.id} className={`${bodySizeClass} rounded-2xl p-5 italic ${quoteClass}`}>
              “{block.text}”
            </blockquote>
          );
        }

        if (block.type === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag
              key={block.id}
              className={`${bodySizeClass} pl-6 space-y-3 ${
                block.ordered ? 'list-decimal' : 'list-disc'
              }`}
            >
              {block.items.map((itemSegs, iIdx) => (
                <li key={iIdx}>{renderSegments(itemSegs)}</li>
              ))}
            </ListTag>
          );
        }

        if (block.type === 'image') {
          return <ReaderImage key={block.id} src={block.src} alt={block.alt} theme={theme} />;
        }

        if (block.type === 'link-card') {
          if (!isSafeHttpUrl(block.href)) return null;
          return (
            <a
              key={block.id}
              href={block.href}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(block.href);
              }}
              className={`block rounded-2xl p-4 sm:p-5 transition-colors min-h-[56px] ${surfaceCardClass}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={`${bodySizeClass} font-semibold leading-snug`}>{block.title}</p>
                  <p
                    className={`mt-1.5 text-sm ${
                      theme === 'high-contrast'
                        ? 'text-neutral-300'
                        : theme === 'dark'
                        ? 'text-slate-400'
                        : theme === 'warm'
                        ? 'text-stone-600'
                        : 'text-slate-600'
                    }`}
                  >
                    {block.domain}
                  </p>
                </div>
                <ArrowUpRight className="w-5 h-5 shrink-0 mt-1 opacity-60" aria-hidden="true" />
              </div>
            </a>
          );
        }

        if (block.type === 'video') {
          return (
            <VideoPlayerBlock
              key={block.id}
              block={block}
              fontSize={fontSize}
              fontFamily={fontFamily}
              theme={theme}
              autoSubtitles={autoSubtitles}
            />
          );
        }

        return null;
      })}
    </div>
  );
}
