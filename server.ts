import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'node:url';
import next from 'next';
import {
  generateActivityScene,
  generateAutonomousFeedBurst,
  generateCharacterThought,
  generateCustomCharacter,
  generateCustomUniverse,
  generateDmReply,
  generateNextDayPulse,
  generatePostReactions,
  generateThreadReply,
  setRuntimeApiKey,
} from './lib/server/ai-engine';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const dev = process.env.NODE_ENV !== 'production';

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // 1. Register all /api/* routes FIRST
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'status-pulse' });
  });

  app.get('/api/config', (_req: Request, res: Response) => {
    res.json({
      googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    });
  });

  // Tier 1 — High-Speed Social Feed & Public Reactions
  const handlePostReactions = async (req: Request, res: Response) => {
    try {
      setRuntimeApiKey(req.headers['x-gemini-api-key'] as string);
      const data = await generatePostReactions(req.body);
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate post reactions.';
      res.status(500).json({ error: message });
    }
  };
  app.post('/api/ai/post-reactions', handlePostReactions);
  app.post('/api/react-post', handlePostReactions);

  // Tier 2 — Nuanced DMs & Character Creation
  const handleDmReply = async (req: Request, res: Response) => {
    try {
      setRuntimeApiKey(req.headers['x-gemini-api-key'] as string);
      const data = await generateDmReply(req.body);
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate DM reply.';
      res.status(500).json({ error: message });
    }
  };
  app.post('/api/ai/dm', handleDmReply);
  app.post('/api/dm-reply', handleDmReply);

  // Tier 3 — Long-Form Activities & Story Scenes
  const handleActivityScene = async (req: Request, res: Response) => {
    try {
      setRuntimeApiKey(req.headers['x-gemini-api-key'] as string);
      const data = await generateActivityScene(req.body);
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate activity scene.';
      res.status(500).json({ error: message });
    }
  };
  app.post('/api/ai/activity', handleActivityScene);
  app.post('/api/generate-activity', handleActivityScene);
  app.post('/api/alter-activity', handleActivityScene);

  // Tier 1 — Autonomous Daily & Live Feed Simulation
  app.post('/api/ai/next-day', async (req: Request, res: Response) => {
    try {
      setRuntimeApiKey(req.headers['x-gemini-api-key'] as string);
      const data = await generateNextDayPulse(req.body);
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to advance day.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/autonomous-pulse', async (req: Request, res: Response) => {
    try {
      setRuntimeApiKey(req.headers['x-gemini-api-key'] as string);
      const data = await generateAutonomousFeedBurst(req.body);
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to simulate autonomous pulse.';
      res.status(500).json({ error: message });
    }
  });

  // Tier 2 — Character & Universe Creation
  const handleGenerateCharacter = async (req: Request, res: Response) => {
    try {
      setRuntimeApiKey(req.headers['x-gemini-api-key'] as string);
      const data = await generateCustomCharacter(req.body);
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate character.';
      res.status(500).json({ error: message });
    }
  };
  app.post('/api/ai/generate-character', handleGenerateCharacter);
  app.post('/api/generate-character', handleGenerateCharacter);

  app.post('/api/ai/generate-universe', async (req: Request, res: Response) => {
    try {
      setRuntimeApiKey(req.headers['x-gemini-api-key'] as string);
      const data = await generateCustomUniverse(req.body);
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate universe.';
      res.status(500).json({ error: message });
    }
  });

  // Tier 1 — High-Speed Thread Replies & Character Thoughts
  app.post('/api/ai/thread-reply', async (req: Request, res: Response) => {
    try {
      setRuntimeApiKey(req.headers['x-gemini-api-key'] as string);
      const data = await generateThreadReply(req.body);
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate thread reply.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/thought', async (req: Request, res: Response) => {
    try {
      setRuntimeApiKey(req.headers['x-gemini-api-key'] as string);
      const data = await generateCharacterThought(req.body);
      res.json(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate character thought.';
      res.status(500).json({ error: message });
    }
  });

  // Clean JSON error handler for /api/*
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal API error.';
    res.status(500).json({ error: message });
  });

  // 2. Serve dist/ static files if present (production SPA fallback)
  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');
  if (fs.existsSync(distIndex)) {
    app.use(express.static(distDir));
    app.all(/.*/, (_req: Request, res: Response) => {
      res.sendFile(distIndex);
    });
  } else {
    // 3. Otherwise serve Next.js App Router cleanly
    const nextApp = next({ dev, hostname: HOST, port: PORT });
    await nextApp.prepare();
    const handle = nextApp.getRequestHandler();
    app.all(/.*/, (req: Request, res: Response) => {
      const parsedUrl = parse(req.url ?? '/', true);
      handle(req, res, parsedUrl);
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`STATUS: PULSE server listening on http://${HOST}:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start STATUS: PULSE server:', err);
  process.exit(1);
});
