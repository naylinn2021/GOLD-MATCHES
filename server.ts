import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  authenticateWithAppsScript,
  fetchAllDynamicMatches,
  fetchAppsScriptConfig,
  maskLoginResponse,
  revokeSessionToken,
  signSessionToken,
  verifySessionToken,
} from './server/appsScriptClient.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function extractBearerToken(req: express.Request): string {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const token = extractBearerToken(req);
  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({ success: false, message: 'Authentication required.' });
    return;
  }
  next();
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      app: 'GOLD MATCHES',
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const body = (req.body || {}) as {
      username?: string;
      password?: string;
      deviceId?: string;
    };

    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const deviceId =
      typeof body.deviceId === 'string' && body.deviceId.trim()
        ? body.deviceId.trim().slice(0, 80)
        : 'web-browser';

    if (!username || !password) {
      res.status(400).json({ success: false, message: 'Username and password are required.' });
      return;
    }

    const result = await authenticateWithAppsScript(username, password, deviceId);

    if (!result.ok || !result.user) {
      res.status(401).json({
        success: false,
        message: result.message || 'Authentication failed.',
      });
      return;
    }

    const token = signSessionToken(result.user);
    res.json(maskLoginResponse(result.user, token));
  });

  app.get('/api/auth/session', (req, res) => {
    const token = extractBearerToken(req);
    const user = verifySessionToken(token);
    if (!user) {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.json({ authenticated: true, user });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      revokeSessionToken(token);
    }
    res.json({ success: true });
  });

  // Protected: Dynamic Build_in, Build_in_2, Build_in_3 config and match sources load after login
  app.get('/api/config', requireAuth, async (_req, res) => {
    const cfg = await fetchAppsScriptConfig();
    res.status(cfg.success ? 200 : 502).json(cfg);
  });

  app.get('/api/matches', requireAuth, async (_req, res) => {
    const payload = await fetchAllDynamicMatches();
    res.status(payload.success ? 200 : 502).json(payload);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req, res, next) => {
      if (fs.existsSync(path.join(distPath, 'index.html'))) {
        res.sendFile(path.join(distPath, 'index.html'));
        return;
      }
      next();
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GOLD MATCHES web server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer();
