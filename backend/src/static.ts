import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

/** Sirve el build de frontend en el mismo origen que la API (simplifica QR y OAuth). */
export async function registerFrontendStatic(
  app: FastifyInstance,
  distDir: string,
): Promise<void> {
  const root = path.resolve(distDir);
  let available = false;
  try {
    available = (await stat(path.join(root, 'index.html'))).isFile();
  } catch {
    available = false;
  }
  if (!available) {
    app.log.warn(`[static] frontend dist no encontrado en ${root}; solo se sirve la API`);
    return;
  }

  app.get('/*', async (request, reply) => {
    const pathname = decodeURIComponent(request.url.split('?')[0] ?? '/');
    if (
      pathname === '/api' ||
      pathname.startsWith('/api/') ||
      pathname === '/health' ||
      pathname.startsWith('/socket.io')
    ) {
      return reply.code(404).send({ error: 'NOT_FOUND' });
    }

    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const candidate = path.resolve(root, relative);
    if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
      return reply.code(403).send({ error: 'FORBIDDEN' });
    }

    try {
      const file = await stat(candidate);
      if (file.isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        return reply
          .header('content-type', MIME[ext] ?? 'application/octet-stream')
          .header(
            'cache-control',
            pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
          )
          .send(await readFile(candidate));
      }
    } catch {
      // SPA fallback
    }

    return reply
      .header('content-type', 'text/html; charset=utf-8')
      .header('cache-control', 'no-cache')
      .send(await readFile(path.join(root, 'index.html')));
  });
}
