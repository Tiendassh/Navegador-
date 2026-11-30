import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  ReaderBlock,
  SearchResponse,
  SearchResultItem,
  SummarizeResponse,
  TranslateResponse,
} from '../shared/types.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Falta configurar GEMINI_API_KEY en el servidor para traducir o buscar.');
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

function safeJsonParse<T>(rawText: string | undefined, fallback: T): T {
  if (!rawText) return fallback;
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned || cleaned.startsWith('<')) return fallback;
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

interface TranslatableEntry {
  key: string;
  text: string;
}

export async function translatePageToSpanish(
  title: string,
  blocks: ReaderBlock[],
  sourceLanguage: string,
): Promise<TranslateResponse> {
  const ai = getAiClient();

  // Flatten translatable strings while keeping links, images, and structure intact
  const entries: TranslatableEntry[] = [{ key: 'title', text: title }];

  blocks.forEach((block) => {
    if (block.type === 'heading' || block.type === 'blockquote') {
      entries.push({ key: block.id, text: block.text });
    } else if (block.type === 'paragraph') {
      block.segments.forEach((seg, sIdx) => {
        if (seg.text.trim()) {
          entries.push({ key: `${block.id}:s${sIdx}`, text: seg.text });
        }
      });
    } else if (block.type === 'list') {
      block.items.forEach((item, iIdx) => {
        item.forEach((seg, sIdx) => {
          if (seg.text.trim()) {
            entries.push({ key: `${block.id}:i${iIdx}:s${sIdx}`, text: seg.text });
          }
        });
      });
    } else if (block.type === 'link-card') {
      entries.push({ key: block.id, text: block.title });
    } else if (block.type === 'image' && block.alt.trim()) {
      entries.push({ key: `${block.id}:alt`, text: block.alt });
    }
  });

  // Translate in chunks of up to 45 entries to guarantee fast, accurate structured responses
  const translatedMap = new Map<string, string>();
  const CHUNK_SIZE = 45;

  for (let start = 0; start < entries.length; start += CHUNK_SIZE) {
    const chunk = entries.slice(start, start + CHUNK_SIZE);
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: JSON.stringify(chunk),
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'Eres un traductor editorial profesional al español neutro, claro y natural. ' +
          'Recibirás un arreglo JSON de objetos { key, text }. Traduce cada "text" al español ' +
          'conservando los espacios iniciales o finales si existen para unir enlaces correctamente, ' +
          'y devuelve exactamente las mismas "key" en el JSON de salida. No traduzcas nombres propios ni URLs.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              key: { type: Type.STRING },
              text: { type: Type.STRING },
            },
            required: ['key', 'text'],
          },
        },
      },
    });

    const parsed = safeJsonParse<TranslatableEntry[] | null>(response.text, null);
    if (!Array.isArray(parsed)) {
      throw new Error('El servicio de traducción devolvió una respuesta inválida. Intenta de nuevo.');
    }
    for (const item of parsed) {
      if (item && typeof item.key === 'string' && typeof item.text === 'string') {
        translatedMap.set(item.key, item.text);
      }
    }
  }

  const translatedTitle = translatedMap.get('title') || title;
  const translatedBlocks: ReaderBlock[] = blocks.map((block) => {
    if (block.type === 'heading' || block.type === 'blockquote') {
      return { ...block, text: translatedMap.get(block.id) || block.text };
    }
    if (block.type === 'paragraph') {
      return {
        ...block,
        segments: block.segments.map((seg, sIdx) => ({
          ...seg,
          text: translatedMap.get(`${block.id}:s${sIdx}`) || seg.text,
        })),
      };
    }
    if (block.type === 'list') {
      return {
        ...block,
        items: block.items.map((item, iIdx) =>
          item.map((seg, sIdx) => ({
            ...seg,
            text: translatedMap.get(`${block.id}:i${iIdx}:s${sIdx}`) || seg.text,
          })),
        ),
      };
    }
    if (block.type === 'link-card') {
      return { ...block, title: translatedMap.get(block.id) || block.title };
    }
    if (block.type === 'image') {
      return { ...block, alt: translatedMap.get(`${block.id}:alt`) || block.alt };
    }
    return block;
  });

  return {
    title: translatedTitle,
    blocks: translatedBlocks,
    sourceLanguage,
  };
}

export async function summarizeArticleInSpanish(
  title: string,
  blocks: ReaderBlock[],
): Promise<SummarizeResponse> {
  const ai = getAiClient();
  const plainParts: string[] = [title];
  for (const b of blocks) {
    if (b.type === 'heading' || b.type === 'blockquote') {
      plainParts.push(b.text);
    } else if (b.type === 'paragraph') {
      plainParts.push(b.segments.map((s) => s.text).join(''));
    } else if (b.type === 'list') {
      for (const item of b.items) {
        plainParts.push(item.map((s) => s.text).join(''));
      }
    }
  }

  const combinedText = plainParts.join('\n').slice(0, 14000);
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: combinedText,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction:
        'Eres un especialista en accesibilidad cognitiva y lectura fácil en español. ' +
        'Resume el contenido principal en español muy claro, frases directas y fáciles de leer en pantalla grande. ' +
        'Devuelve un título claro en español, 2 a 4 párrafos breves de resumen y 3 a 5 puntos clave concretos.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          summaryParagraphs: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          keyPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: ['title', 'summaryParagraphs', 'keyPoints'],
      },
    },
  });

  const parsed = safeJsonParse<Partial<SummarizeResponse> | null>(response.text, null);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('El servicio de resumen devolvió una respuesta inválida. Intenta de nuevo.');
  }
  return {
    title: parsed.title?.trim() || title,
    summaryParagraphs: Array.isArray(parsed.summaryParagraphs) ? parsed.summaryParagraphs : [],
    keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
  };
}

export async function searchWebInSpanish(query: string): Promise<SearchResponse> {
  const ai = getAiClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Busca información actualizada sobre: "${query}". Resume los puntos clave en español claro y directo en máximo 3 párrafos cortos, sin viñetas ni markdown complejo.`,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      tools: [{ googleSearch: {} }],
    },
  });

  const summary = (response.text || '').trim();
  const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const results: SearchResultItem[] = [];
  const seenUrls = new Set<string>();

  for (const chunk of rawChunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (!uri || !title) continue;
    if (!uri.startsWith('http://') && !uri.startsWith('https://')) continue;
    if (seenUrls.has(uri)) continue;
    seenUrls.add(uri);

    let domain = '';
    try {
      domain = new URL(uri).hostname.replace(/^www\./, '');
    } catch {
      domain = '';
    }
    results.push({ title, url: uri, domain });
  }

  return {
    query,
    summary,
    results,
  };
}
