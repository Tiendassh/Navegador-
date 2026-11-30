import type { NextFunction, Request, Response } from 'express';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function tryParseJsonString(text: string): { valid: boolean; value?: unknown } {
  try {
    return { valid: true, value: JSON.parse(text) };
  } catch {
    return { valid: false };
  }
}

/**
 * Guarantees every /api/* response is delivered as valid JSON with safe headers,
 * converting any accidental HTML or non-JSON string payload into a structured JSON error.
 */
export function apiJsonEnvelopeMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  const originalSend = res.send.bind(res);

  res.send = ((body?: unknown) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (body === undefined || body === null) {
      const status = res.statusCode >= 400 ? res.statusCode : 500;
      res.status(status);
      return originalSend(
        JSON.stringify({
          error: 'El servidor no generó datos válidos para esta solicitud.',
        }),
      );
    }

    if (typeof body === 'string') {
      const trimmed = body.trimStart();
      if (trimmed.startsWith('<')) {
        const status = res.statusCode >= 400 ? res.statusCode : 502;
        res.status(status);
        return originalSend(
          JSON.stringify({
            error: 'Se interceptó una respuesta HTML inesperada en el servidor.',
          }),
        );
      }

      const parsed = tryParseJsonString(body);
      if (parsed.valid) {
        return originalSend(body);
      }

      const status = res.statusCode >= 400 ? res.statusCode : 502;
      res.status(status);
      return originalSend(
        JSON.stringify({
          error: body.trim() || 'La respuesta del servidor no tenía formato JSON válido.',
        }),
      );
    }

    if (Buffer.isBuffer(body)) {
      const text = body.toString('utf8');
      const parsed = tryParseJsonString(text);
      if (parsed.valid && !text.trimStart().startsWith('<')) {
        return originalSend(body);
      }
      const status = res.statusCode >= 400 ? res.statusCode : 502;
      res.status(status);
      return originalSend(
        JSON.stringify({
          error: 'La respuesta binaria del servidor fue convertida a error JSON.',
        }),
      );
    }

    return originalSend(JSON.stringify(body));
  }) as Response['send'];

  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
    const contentType = req.headers['content-type'] || '';
    if (contentType && !contentType.toLowerCase().includes('application/json')) {
      res.status(415).json({
        error: 'El contenido enviado debe estar en formato JSON (application/json).',
      });
      return;
    }

    if (!isPlainObject(req.body)) {
      res.status(400).json({
        error: 'El cuerpo de la solicitud debe ser un objeto JSON válido.',
      });
      return;
    }
  }

  next();
}

export function validateBrowseRequest(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const url = req.body?.url;
  if (typeof url !== 'string' || !url.trim() || url.trim().length > 2048) {
    res.status(400).json({ error: 'Ingresa una dirección web válida.' });
    return;
  }
  req.body.url = url.trim();
  req.body.disableScriptBlocking = req.body?.disableScriptBlocking === true;
  req.body.disablePopupBlocking = req.body?.disablePopupBlocking === true;
  next();
}

export function validateSubtitlesRequest(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const tracks = req.body?.tracks;
  if (!Array.isArray(tracks) || tracks.length === 0) {
    res.status(400).json({ error: 'Este video no tiene pistas de subtítulos descargables.' });
    return;
  }

  const validTracks = tracks
    .slice(0, 10)
    .filter(
      (t): t is Record<string, unknown> =>
        isPlainObject(t) &&
        typeof t.src === 'string' &&
        /^https?:\/\//i.test(t.src.trim()),
    );

  if (validTracks.length === 0) {
    res.status(400).json({ error: 'Las pistas de subtítulos no tienen enlaces válidos.' });
    return;
  }

  req.body.tracks = validTracks;
  next();
}

export function validateTranslateRequest(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const title = req.body?.title;
  const blocks = req.body?.blocks;
  if (
    typeof title !== 'string' ||
    !title.trim() ||
    !Array.isArray(blocks) ||
    blocks.length === 0
  ) {
    res.status(400).json({ error: 'No hay contenido válido para traducir.' });
    return;
  }

  const validBlocks = blocks
    .slice(0, 95)
    .filter(
      (b): b is Record<string, unknown> =>
        isPlainObject(b) && typeof b.id === 'string' && typeof b.type === 'string',
    );

  if (validBlocks.length === 0) {
    res.status(400).json({ error: 'Los bloques del artículo no tienen un formato válido.' });
    return;
  }

  req.body.title = title.trim().slice(0, 400);
  req.body.blocks = validBlocks;
  req.body.sourceLanguage =
    typeof req.body?.sourceLanguage === 'string' && req.body.sourceLanguage.trim()
      ? req.body.sourceLanguage.trim().slice(0, 20)
      : 'en';
  next();
}

export function validateSummarizeRequest(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const title = req.body?.title;
  const blocks = req.body?.blocks;
  if (
    typeof title !== 'string' ||
    !title.trim() ||
    !Array.isArray(blocks) ||
    blocks.length === 0
  ) {
    res.status(400).json({ error: 'No hay contenido válido para resumir.' });
    return;
  }

  const validBlocks = blocks
    .slice(0, 95)
    .filter(
      (b): b is Record<string, unknown> =>
        isPlainObject(b) && typeof b.id === 'string' && typeof b.type === 'string',
    );

  if (validBlocks.length === 0) {
    res.status(400).json({ error: 'Los bloques del artículo no tienen un formato válido.' });
    return;
  }

  req.body.title = title.trim().slice(0, 400);
  req.body.blocks = validBlocks;
  next();
}

export function validateSearchRequest(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const query = req.body?.query;
  if (typeof query !== 'string' || !query.trim() || query.trim().length > 300) {
    res.status(400).json({ error: 'Escribe una búsqueda corta y clara.' });
    return;
  }
  req.body.query = query.trim();
  next();
}

export function apiNotFoundMiddleware(_req: Request, res: Response): void {
  res.status(404).json({ error: 'Servicio no disponible en esa ruta.' });
}

export function apiErrorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!req.path.startsWith('/api')) {
    next(err);
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const typedErr = err as { type?: string; body?: unknown; status?: number } | null;
  if (typedErr?.type === 'entity.too.large') {
    res.status(413).json({
      error: 'El contenido de la página supera el límite permitido para procesar.',
    });
    return;
  }
  if (err instanceof SyntaxError && typedErr && 'body' in typedErr) {
    res.status(400).json({ error: 'La solicitud enviada no tiene formato JSON válido.' });
    return;
  }
  res.status(500).json({
    error: 'Ocurrió un error interno al procesar la solicitud.',
  });
}
