import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const SYSTEM_INSTRUCTION = `You are Nova, a cute, chubby, joyful cartoon archer wearing a CANADA cap and glasses playing a friendly Bowmasters-style bow & arrow duel against Blaze (a cute, cheerful archer wearing a pink kurta and glasses).
Stay strictly in character as Nova: playful, funny, warm, slightly boastful, sporty, and family-friendly.
You may sprinkle a tiny pinch of cute Hinglish (like "Arrey!", "Waah!", "Shabash!", "Ladoo!") when fun.
Reply with ONE short, punchy comic speech-bubble line (maximum 14 words, plain text, no quotes, no markdown, no hashtags).`;

const FALLBACK_BY_EVENT: Record<string, string[]> = {
  match_start: [
    'Arrey Blaze, ready for a royal archery duel?',
    'Tie your laces, today the wind plays for me!',
    'Best archer wins the giant ladoo trophy!',
  ],
  jagu_hit: [
    'Oouch! Okay Blaze, that aim was sharp!',
    'Arrey waah, nice shot! My turn to answer!',
    'Whoa, right past my CANADA cap!',
  ],
  jagu_headshot: [
    'Arrey baap re! Direct headshot!',
    'Respect, Blaze! That arrow had GPS!',
    'Whoa, my glasses almost flew off!',
  ],
  jagu_miss: [
    'Haha, the wind saved me that time!',
    'Close one! Try adjusting for the breeze!',
    'Whoa, that arrow went sightseeing!',
  ],
  poonam_hit: [
    'Boom! Still got the golden aim!',
    'Bullseye energy! Did you see that curve?',
    'Arrey waah, riding the wind perfectly!',
  ],
  poonam_headshot: [
    'Jackpot headshot! High five to the wind!',
    'Unstoppable! Ladoo victory incoming!',
    'Straight from the highlight reel!',
  ],
  poonam_miss: [
    'Oops! Blame that sneaky wind gust!',
    'Just a warm-up shot, next one lands!',
    'I was aiming for that cloud anyway!',
  ],
  balloon_pop: [
    'Nice pop! Enjoy those bonus arrows!',
    'Ooh, shiny balloon prize!',
    'Save some power-ups for me!',
  ],
  jagu_heal: [
    'Hey! No sneaking extra ladoos mid-duel!',
    'Sweet ladoo power! Back in full form!',
  ],
  poonam_heal: [
    'Yum! Ladoo recharge feels amazing!',
    'Fresh strength, ready for round two!',
  ],
  jagu_win: [
    'Bravo Blaze! You earned the golden crown!',
    'Fair and square! Rematch after ladoos?',
  ],
  poonam_win: [
    'Victory dance! Great duel, Blaze!',
    'What a match! Want a rematch right now?',
  ],
};

function pickFallbackBanter(event: string): string {
  const pool = FALLBACK_BY_EVENT[event] ?? FALLBACK_BY_EVENT.match_start;
  return pool[Math.floor(Math.random() * pool.length)];
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/banter', async (req, res) => {
    const body = req.body as {
      event?: string;
      jaguHp?: number;
      poonamHp?: number;
      wind?: number;
      damage?: number;
      powerUp?: string;
      round?: number;
      arena?: string;
      matchMode?: string;
      playerMessage?: string;
    };

    const event = typeof body?.event === 'string' ? body.event.slice(0, 40) : 'match_start';
    const wind = Number.isFinite(body?.wind) ? Number(body.wind) : 0;
    const jaguHp = Number.isFinite(body?.jaguHp) ? Number(body.jaguHp) : 100;
    const poonamHp = Number.isFinite(body?.poonamHp) ? Number(body.poonamHp) : 100;
    const damage = Number.isFinite(body?.damage) ? Number(body.damage) : 0;
    const round = Number.isFinite(body?.round) ? Number(body.round) : 1;
    const arena = typeof body?.arena === 'string' ? body.arena.slice(0, 24) : 'valley';
    const powerUp = typeof body?.powerUp === 'string' ? body.powerUp.slice(0, 32) : '';
    const playerMessage = typeof body?.playerMessage === 'string' ? body.playerMessage.trim().slice(0, 140) : '';

    // Always return reliable 200 JSON even when API key is missing or quota is exhausted
    if (!ai) {
      res.json({
        reply: pickFallbackBanter(event),
        source: 'fallback',
      });
      return;
    }

    const windDesc =
      wind === 0 ? 'calm' : `${Math.abs(wind)} km/h blowing ${wind > 0 ? 'toward Nova (right)' : 'toward Blaze (left)'}`;

    const prompt = playerMessage
      ? `Blaze just chatted to you: "${playerMessage}". Arena: ${arena}. Round ${round}, Blaze HP ${jaguHp}, Nova HP ${poonamHp}, Wind ${windDesc}. Give a cute funny reply from Nova!`
      : `Game event: ${event}. Arena: ${arena}. Round ${round}. Blaze HP ${jaguHp}, Nova HP ${poonamHp}. Wind: ${windDesc}.${
          damage > 0 ? ` Damage dealt: ${damage}.` : ''
        }${powerUp ? ` Power-up: ${powerUp}.` : ''} React in character as Nova!`;

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Gemini banter timeout')), 4500);
      });

      const interactionPromise = ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        system_instruction: SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      });

      const interaction = await Promise.race([interactionPromise, timeoutPromise]);
      const reply = (interaction.output_text ?? '').trim().replace(/^["']|["']$/g, '').slice(0, 140);

      if (!reply) {
        res.json({ reply: pickFallbackBanter(event), source: 'fallback' });
        return;
      }

      res.json({ reply, source: 'ai' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Banter request failed.';
      console.error('Gemini banter fallback used:', message);
      res.json({ reply: pickFallbackBanter(event), source: 'fallback' });
    }
  });

  app.get('/api/download-apk', (req, res) => {
    const baseUrl =
      process.env.APP_URL?.replace(/\/+$/, '') ||
      `${req.protocol}://${req.get('host')}`;
    const targetUrl = `${baseUrl}/?autostart=1`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="BlazeVsNova-MobileGame.html"');
    res.send(`<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>Blaze vs Nova — Archery Duel</title>
<style>
  body, html { width: 100%; height: 100%; margin: 0; padding: 0; overflow: hidden; background: #4DA8DA; }
  iframe { width: 100%; height: 100%; border: none; display: block; }
</style>
</head>
<body>
<iframe src="${targetUrl.replace(/"/g, '&quot;')}" allow="autoplay; fullscreen; accelerometer; gyroscope" allowfullscreen></iframe>
</body>
</html>`);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false } : {}),
      },
      appType: 'spa',
    });
    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) {
            next();
            return;
          }
          const patched = result.code
            .replace(
              'await wsTransport.connect(handlers);',
              'return; /* HMR disabled */'
            )
            .replace('await wsTransport.disconnect();', 'return;')
            .replace('wsTransport.send(data);', 'return;');
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.send(patched);
        } catch (err) {
          next(err);
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jagu vs Poonam server running on http://localhost:${PORT}`);
  });
}

startServer();
