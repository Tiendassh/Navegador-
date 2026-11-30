import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { SubtitleCue, SubtitleTrackInfo, SubtitlesResponse } from '../shared/types.ts';
import { safeFetchText } from './ssrf.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Falta configurar GEMINI_API_KEY en el servidor para traducir subtítulos.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function parseTimestampToSeconds(ts: string): number {
  const cleaned = ts.trim().replace(',', '.');
  const parts = cleaned.split(':').map(Number);
  if (parts.some((p) => Number.isNaN(p))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] || 0;
}

function formatSecondsToVtt(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const pad3 = (n: number) => String(n).padStart(3, '0');
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}.${pad3(ms)}`;
}

export function cuesToWebVtt(cues: SubtitleCue[]): string {
  const lines = ['WEBVTT', ''];
  cues.forEach((cue, idx) => {
    lines.push(String(idx + 1));
    lines.push(`${formatSecondsToVtt(cue.startSec)} --> ${formatSecondsToVtt(cue.endSec)}`);
    lines.push(cue.text);
    lines.push('');
  });
  return lines.join('\n');
}

function parseVttOrSrt(raw: string): SubtitleCue[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    const timingLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingLineIdx === -1) continue;

    const timingParts = lines[timingLineIdx].split('-->');
    if (timingParts.length < 2) continue;
    const startSec = parseTimestampToSeconds(timingParts[0].trim().split(/\s+/)[0]);
    const endSec = parseTimestampToSeconds(timingParts[1].trim().split(/\s+/)[0]);
    const text = decodeHtmlEntities(
      lines
        .slice(timingLineIdx + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    );
    if (text) {
      cues.push({ startSec, endSec: Math.max(endSec, startSec + 1.5), text });
    }
  }
  return cues;
}

function parseYoutubeJson3(raw: string): SubtitleCue[] {
  const parsed = JSON.parse(raw) as {
    events?: Array<{
      tStartMs?: number;
      dDurationMs?: number;
      segs?: Array<{ utf8?: string }>;
    }>;
  };
  const cues: SubtitleCue[] = [];
  for (const ev of parsed.events || []) {
    if (!ev.segs || typeof ev.tStartMs !== 'number') continue;
    const text = decodeHtmlEntities(
      ev.segs
        .map((s) => s.utf8 || '')
        .join('')
        .replace(/\s+/g, ' ')
        .trim(),
    );
    if (!text) continue;
    const startSec = ev.tStartMs / 1000;
    const durSec = (ev.dDurationMs || 2500) / 1000;
    cues.push({ startSec, endSec: startSec + durSec, text });
  }
  return cues;
}

function parseYoutubeXml(raw: string): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  const regex = /<text\s+start="([\d.]+)"(?:\s+dur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    const startSec = Number(match[1]) || 0;
    const durSec = Number(match[2]) || 2.5;
    const text = decodeHtmlEntities(
      match[3]
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    );
    if (text) {
      cues.push({ startSec, endSec: startSec + durSec, text });
    }
  }
  return cues;
}

function pickBestTrack(tracks: SubtitleTrackInfo[]): SubtitleTrackInfo | undefined {
  if (!tracks.length) return undefined;
  const spanish = tracks.find((t) => t.srclang.toLowerCase().startsWith('es'));
  if (spanish) return spanish;
  const english = tracks.find((t) => t.srclang.toLowerCase().startsWith('en'));
  if (english) return english;
  return tracks[0];
}

export async function loadAndTranslateSubtitles(
  tracks: SubtitleTrackInfo[],
): Promise<SubtitlesResponse> {
  const chosen = pickBestTrack(tracks);
  if (!chosen) {
    throw new Error('Este video no tiene pistas de subtítulos disponibles.');
  }

  const rawText = await safeFetchText(chosen.src);
  const trimmed = rawText.trimStart();
  if (trimmed.toLowerCase().startsWith('<!doctype') || /^<html[\s>]/i.test(trimmed)) {
    throw new Error('El sitio de video devolvió una página web en lugar de subtítulos descargables.');
  }

  let cues: SubtitleCue[] = [];

  if (chosen.kind === 'youtube-json3' || trimmed.startsWith('{')) {
    try {
      cues = parseYoutubeJson3(rawText);
    } catch {
      cues = [];
    }
  } else if (chosen.kind === 'youtube-xml' || trimmed.startsWith('<')) {
    cues = parseYoutubeXml(rawText);
  } else {
    cues = parseVttOrSrt(rawText);
  }

  if (cues.length === 0) {
    throw new Error('No se encontraron líneas de subtítulos legibles en este video.');
  }

  const boundedCues = cues.slice(0, 140);
  const alreadySpanish = chosen.srclang.toLowerCase().startsWith('es');

  if (alreadySpanish) {
    return {
      language: chosen.srclang,
      translated: false,
      cues: boundedCues,
      vttContent: cuesToWebVtt(boundedCues),
    };
  }

  const ai = getAiClient();
  const translatedTexts = new Map<number, string>();
  const BATCH_SIZE = 50;

  for (let start = 0; start < boundedCues.length; start += BATCH_SIZE) {
    const batch = boundedCues.slice(start, start + BATCH_SIZE).map((c, offset) => ({
      id: start + offset,
      text: c.text,
    }));

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: JSON.stringify(batch),
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Eres un subtitulador profesional al español neutro. Traduce cada objeto { id, text } ' +
          'al español natural, conciso y fácil de leer en celular manteniendo exactamente el mismo "id".',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.INTEGER },
              text: { type: Type.STRING },
            },
            required: ['id', 'text'],
          },
        },
      },
    });

    const cleaned = (response.text ?? '')
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    let parsed: Array<{ id: number; text: string }> = [];
    if (cleaned && !cleaned.startsWith('<')) {
      try {
        const maybe = JSON.parse(cleaned);
        if (Array.isArray(maybe)) {
          parsed = maybe as Array<{ id: number; text: string }>;
        }
      } catch {
        throw new Error('No se pudieron traducir los subtítulos al español. Intenta de nuevo.');
      }
    } else {
      throw new Error('No se pudieron traducir los subtítulos al español. Intenta de nuevo.');
    }
    for (const item of parsed) {
      if (typeof item.id === 'number' && typeof item.text === 'string') {
        translatedTexts.set(item.id, item.text.trim());
      }
    }
  }

  const translatedCues = boundedCues.map((cue, idx) => ({
    ...cue,
    text: translatedTexts.get(idx) || cue.text,
  }));

  return {
    language: 'es',
    translated: true,
    cues: translatedCues,
    vttContent: cuesToWebVtt(translatedCues),
  };
}
