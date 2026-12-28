import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Dedicated module-scope audio client (v1beta required for Gemini 3.8 TTS)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

// Server-side in-memory WAV cache so repeated Koshur lines replay instantaneously
const wavCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string>>();

async function synthesizeKoshurWav(
  spokenText: string,
  voice: string,
  style: string,
): Promise<string> {
  const safeVoice = ALLOWED_VOICES.has(voice) ? voice : 'Charon';
  const cacheKey = `${safeVoice}|${style}|${spokenText}`;
  const cached = wavCache.get(cacheKey);
  if (cached) return cached;

  const pending = inFlight.get(cacheKey);
  if (pending) return pending;

  const task = (async () => {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-tts',
      input: [
        {
          type: 'text',
          text: spokenText,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'ur-IN',
            voice: safeVoice,
          },
        ],
      },
      store: false,
    });

    const data = interaction.output_audio?.data;
    if (!data) {
      throw new Error('No audio data returned from speech model');
    }
    // Bound cache size to avoid unbounded memory growth
    if (wavCache.size > 260) {
      const firstKey = wavCache.keys().next().value;
      if (firstKey) wavCache.delete(firstKey);
    }
    wavCache.set(cacheKey, data);
    return data;
  })();

  inFlight.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlight.delete(cacheKey);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/npc/speak', async (req, res) => {
    try {
      const { koshur, voice, style } = req.body ?? {};
      if (!koshur || typeof koshur !== 'string' || koshur.length > 360) {
        res.status(400).json({ error: 'Invalid Kashmiri dialogue line' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server' });
        return;
      }

      const safeVoice = typeof voice === 'string' && ALLOWED_VOICES.has(voice) ? voice : 'Charon';
      const safeStyle =
        typeof style === 'string' && style.length <= 420
          ? style
          : 'Authentic native Kashmiri (Koshur) speaker from Srinagar valley. Warm, expressive, natural conversational rhythm.';

      const wasCached = wavCache.has(`${safeVoice}|${safeStyle}|${koshur}`);
      const audioBase64 = await synthesizeKoshurWav(koshur, safeVoice, safeStyle);
      res.json({
        audioBase64,
        mimeType: 'audio/wav',
        cached: wasCached,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Speech synthesis failed';
      const status =
        msg.includes('429') || msg.toLowerCase().includes('quota') || msg.toLowerCase().includes('exhausted')
          ? 429
          : msg.includes('403') || msg.toLowerCase().includes('api key')
            ? 403
            : 500;
      res.status(status).json({ error: msg });
    }
  });

  if (isProd) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GRA Kashmir server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
