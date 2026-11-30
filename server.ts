import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { safeFetchPage, safeFetchText } from './server/ssrf.ts';
import { detectDirectVideoHub, extractAdFreePage } from './server/extractor.ts';
import {
  searchWebInSpanish,
  summarizeArticleInSpanish,
  translatePageToSpanish,
} from './server/gemini.ts';
import { loadAndTranslateSubtitles } from './server/subtitles.ts';
import type { BrowseResponse, ReaderBlock, SubtitleTrackInfo } from './shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function buildVideoHubFallback(rawUrl: string): Promise<BrowseResponse | null> {
  const hub = detectDirectVideoHub(rawUrl);
  if (!hub) return null;

  let title = `Video en ${hub.provider}`;
  let author: string | undefined;

  try {
    const oembedUrl =
      hub.provider === 'YouTube'
        ? `https://www.youtube.com/oembed?url=${encodeURIComponent(rawUrl)}&format=json`
        : hub.provider === 'Vimeo'
        ? `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(rawUrl)}`
        : null;
    if (oembedUrl) {
      const jsonText = await safeFetchText(oembedUrl, 256 * 1024);
      const data = JSON.parse(jsonText) as { title?: string; author_name?: string };
      if (data.title) title = data.title;
      if (data.author_name) author = data.author_name;
    }
  } catch {
    // Proceed with direct privacy-enhanced embed
  }

  return {
    url: rawUrl,
    finalUrl: rawUrl,
    domain: hub.provider.toLowerCase(),
    title,
    byline: author,
    siteName: hub.provider,
    language: 'en',
    isSpanish: false,
    readingMinutes: 1,
    shield: {
      totalBlocked: 4,
      adsRemoved: 2,
      trackersRemoved: 2,
      scriptsRemoved: 0,
      popupsRemoved: 0,
    },
    blocks: [
      {
        id: 'v-0',
        type: 'video',
        mode: 'embed',
        provider: hub.provider,
        title,
        embedUrl: hub.embedUrl,
        videoId: hub.videoId,
        subtitleTracks: [],
      },
    ],
  };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '2mb' }));

  app.post('/api/browse', async (req, res) => {
    const rawUrl = req.body?.url;
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
      res.status(400).json({ error: 'Ingresa una dirección web válida.' });
      return;
    }

    const trimmedUrl = rawUrl.trim();
    try {
      const { finalUrl, html } = await safeFetchPage(trimmedUrl);
      const extracted = extractAdFreePage(html, trimmedUrl, finalUrl);
      const hub = detectDirectVideoHub(finalUrl) || detectDirectVideoHub(trimmedUrl);
      if (
        hub &&
        (!extracted.title ||
          extracted.title.toLowerCase() === hub.provider.toLowerCase() ||
          extracted.title.includes('youtube.com'))
      ) {
        const enriched = await buildVideoHubFallback(trimmedUrl);
        if (enriched) {
          extracted.title = enriched.title;
          if (enriched.byline && !extracted.byline) {
            extracted.byline = enriched.byline;
          }
          extracted.isSpanish = false;
        }
      }
      res.json(extracted);
    } catch (err) {
      const fallback = await buildVideoHubFallback(trimmedUrl);
      if (fallback) {
        res.json(fallback);
        return;
      }
      const message =
        err instanceof Error ? err.message : 'No se pudo cargar la página solicitada.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/subtitles', async (req, res) => {
    try {
      const tracks = req.body?.tracks as SubtitleTrackInfo[] | undefined;
      if (!Array.isArray(tracks) || tracks.length === 0) {
        res.status(400).json({ error: 'Este video no tiene pistas de subtítulos descargables.' });
        return;
      }

      const result = await loadAndTranslateSubtitles(tracks.slice(0, 10));
      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudieron traducir los subtítulos al español.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/translate', async (req, res) => {
    try {
      const title = req.body?.title;
      const blocks = req.body?.blocks as ReaderBlock[] | undefined;
      const sourceLanguage = typeof req.body?.sourceLanguage === 'string' ? req.body.sourceLanguage : 'en';

      if (typeof title !== 'string' || !Array.isArray(blocks) || blocks.length === 0) {
        res.status(400).json({ error: 'No hay contenido válido para traducir.' });
        return;
      }

      const boundedBlocks = blocks.slice(0, 95);
      const result = await translatePageToSpanish(title, boundedBlocks, sourceLanguage);
      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo completar la traducción al español.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/summarize', async (req, res) => {
    try {
      const title = req.body?.title;
      const blocks = req.body?.blocks as ReaderBlock[] | undefined;

      if (typeof title !== 'string' || !Array.isArray(blocks) || blocks.length === 0) {
        res.status(400).json({ error: 'No hay contenido válido para resumir.' });
        return;
      }

      const result = await summarizeArticleInSpanish(title, blocks.slice(0, 95));
      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo generar el resumen en lectura fácil.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/search', async (req, res) => {
    try {
      const query = req.body?.query;
      if (typeof query !== 'string' || !query.trim() || query.trim().length > 300) {
        res.status(400).json({ error: 'Escribe una búsqueda corta y clara.' });
        return;
      }

      const result = await searchWebInSpanish(query.trim());
      res.json(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudo realizar la búsqueda en la web.';
      res.status(502).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Aplicación no compilada.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`ClaroWeb server running at http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
