import 'dotenv/config';
import express, { Request, Response } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const decisionsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function requireApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.'
    );
  }
  return key;
}

function getErrorStatusAndMessage(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('GEMINI_API_KEY is not configured')) {
    return { status: 500, message };
  }
  if (message.includes('403') || message.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'API permission denied. Please verify your API key in Settings > Secrets.',
    };
  }
  if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'API rate limit or quota reached. Please try again shortly or check Settings > Secrets.',
    };
  }
  if (message.includes('400') || message.includes('INVALID_ARGUMENT')) {
    return { status: 400, message };
  }
  return { status: 500, message };
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/markdown',
  'text/csv',
]);

const ALLOWED_CHAT_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);

const CLARITY_RUBRIC = [
  'Vague: missing concrete action or unclear goal.',
  'Broad: general direction that would benefit from breakdown.',
  'Clear: understandable deliverable and scope.',
  'Actionable: specific next step ready for immediate execution.',
];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // 1. Sort, Score & Decide (gemini-decision-1 via Decisions API)
  app.post('/api/ai/triage-tasks', async (req: Request, res: Response) => {
    try {
      requireApiKey();
      const rawTasks = req.body?.tasks;
      if (!Array.isArray(rawTasks) || rawTasks.length === 0) {
        return res.status(400).json({ error: 'Provide at least one task to evaluate.' });
      }
      if (rawTasks.length > 25) {
        return res.status(400).json({ error: 'Maximum 25 tasks can be evaluated per request.' });
      }

      const tasks = rawTasks
        .filter(
          (t): t is { id: string; title: string; notes?: string; dueDate?: string | null } =>
            typeof t === 'object' &&
            t !== null &&
            typeof t.id === 'string' &&
            typeof t.title === 'string' &&
            t.title.trim().length > 0
        )
        .map((t) => ({
          id: t.id.slice(0, 100),
          title: t.title.trim().slice(0, 200),
          notes: typeof t.notes === 'string' ? t.notes.slice(0, 1500) : '',
          dueDate: typeof t.dueDate === 'string' ? t.dueDate.slice(0, 20) : null,
        }));

      if (tasks.length === 0) {
        return res.status(400).json({ error: 'No valid tasks provided.' });
      }

      const results = [];
      const batchSize = 4;
      for (let i = 0; i < tasks.length; i += batchSize) {
        const chunk = tasks.slice(i, i + batchSize);
        const settled = await Promise.all(
          chunk.map(async (task) => {
            const payloadText = JSON.stringify({
              title: task.title,
              notes: task.notes,
              dueDate: task.dueDate,
              currentDate: new Date().toISOString().slice(0, 10),
            });

            const decisionRes = await decisionsAi.decisions.create({
              model: 'gemini-decision-1',
              input: [{ type: 'text', text: payloadText }],
              questions: {
                priority: {
                  type: 'choice',
                  instructions:
                    'Which priority level best fits this task based on urgency, deadline, and impact?',
                  criteria: {
                    high: 'Urgent deadline, critical deliverable, or blocks other work.',
                    medium: 'Important standard work with moderate timeline.',
                    low: 'Low urgency, optional cleanup, or distant backlog item.',
                  },
                },
                focus_today: {
                  type: 'noul',
                  instructions:
                    'Should this task be prioritized in the user Today focus queue?',
                  criteria: {
                    true_description:
                      'Due today/soon, high impact, or clearly ready for immediate work.',
                    false_description: 'Can safely be scheduled for a later day.',
                  },
                },
                clarity_score: {
                  type: 'score',
                  instructions:
                    'Rate how clearly defined and actionable this task is.',
                  criteria: CLARITY_RUBRIC,
                },
              },
            });

            if (!decisionRes.answers) {
              throw new Error(
                `Evaluation unavailable for "${task.title}": ${
                  decisionRes.prompt_feedback?.block_reason ?? 'No decision returned.'
                }`
              );
            }

            const pAns = decisionRes.answers.priority;
            const tAns = decisionRes.answers.focus_today;
            const cAns = decisionRes.answers.clarity_score;

            const priority =
              pAns?.type === 'choice' &&
              (pAns.choice === 'high' || pAns.choice === 'medium' || pAns.choice === 'low')
                ? pAns.choice
                : 'medium';
            const priorityConfidence = pAns?.type === 'choice' ? pAns.confidence : 0;

            const todayProbability = tAns?.type === 'noul' ? tAns.noul : 0.5;
            const suggestToday = todayProbability >= 0.6;

            const clarityScore = cAns?.type === 'score' ? cAns.score : 0;
            const topClarityIdx =
              cAns?.type === 'score'
                ? Object.entries(cAns.probabilities).sort(([, a], [, b]) => b - a)[0]?.[0]
                : undefined;
            const clarityLabel =
              cAns?.type === 'score' && topClarityIdx
                ? cAns.legend[topClarityIdx]
                : CLARITY_RUBRIC[Math.round(clarityScore)] ?? CLARITY_RUBRIC[0];

            return {
              taskId: task.id,
              priority,
              priorityConfidence,
              suggestToday,
              todayProbability,
              clarityScore,
              clarityMax: CLARITY_RUBRIC.length - 1,
              clarityLabel,
            };
          })
        );
        results.push(...settled);
      }

      return res.json({ results });
    } catch (err) {
      const { status, message } = getErrorStatusAndMessage(err);
      return res.status(status).json({ error: message });
    }
  });

  // 2. Analyze Docs & Files (gemini-4-hydrogen via inlineData)
  app.post('/api/ai/analyze-doc', async (req: Request, res: Response) => {
    try {
      requireApiKey();
      const { fileName, mimeType, base64Data, question } = req.body ?? {};

      if (typeof mimeType !== 'string' || !ALLOWED_DOC_MIMES.has(mimeType)) {
        return res.status(400).json({
          error:
            'Unsupported file type. Upload a PDF (.pdf), Word (.docx), Excel (.xlsx), PowerPoint (.pptx), or plain text file.',
        });
      }
      if (typeof base64Data !== 'string' || base64Data.length === 0) {
        return res.status(400).json({ error: 'Uploaded file is empty.' });
      }
      if (base64Data.length > 26_000_000) {
        return res.status(400).json({ error: 'File exceeds the 18MB upload limit.' });
      }

      const safeName = typeof fileName === 'string' ? fileName.slice(0, 200) : 'document';
      const userQuestion =
        typeof question === 'string' && question.trim().length > 0
          ? question.trim().slice(0, 1000)
          : 'Provide a concise executive summary, key takeaways, and concrete action items.';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            {
              text: `Analyze the attached file "${safeName}" and answer this request grounded strictly in its contents: ${userQuestion}`,
            },
          ],
        },
        config: {
          systemInstruction:
            'You are an editorial research analyst. Extract factual summaries, key points, and concrete tasks strictly grounded in the uploaded file. Do not invent facts not present in the document.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'Concise 2-4 sentence summary grounded in the file.',
              },
              answer: {
                type: Type.STRING,
                description: 'Direct answer to the user question grounded in the file.',
              },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 to 6 concrete factual takeaways from the file.',
              },
              extractedTasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    priority: { type: Type.STRING },
                    estimateMinutes: { type: Type.INTEGER },
                  },
                },
                description: 'Up to 6 actionable follow-up tasks derived from the document.',
              },
            },
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        parsed = {
          summary: response.text ?? 'Analysis complete.',
          answer: response.text ?? '',
          keyPoints: [],
          extractedTasks: [],
        };
      }

      const extractedTasks = Array.isArray(parsed.extractedTasks)
        ? parsed.extractedTasks
            .filter(
              (t): t is { title: string; priority?: string; estimateMinutes?: number } =>
                typeof t === 'object' && t !== null && typeof (t as { title?: unknown }).title === 'string'
            )
            .slice(0, 8)
            .map((t) => ({
              title: String(t.title).trim().slice(0, 180),
              priority:
                t.priority === 'high' || t.priority === 'medium' || t.priority === 'low'
                  ? t.priority
                  : 'medium',
              estimateMinutes:
                typeof t.estimateMinutes === 'number' && Number.isFinite(t.estimateMinutes)
                  ? Math.max(5, Math.min(240, Math.round(t.estimateMinutes)))
                  : 30,
            }))
        : [];

      return res.json({
        fileName: safeName,
        summary: typeof parsed.summary === 'string' ? parsed.summary : '',
        answer: typeof parsed.answer === 'string' ? parsed.answer : '',
        keyPoints: Array.isArray(parsed.keyPoints)
          ? parsed.keyPoints.filter((k): k is string => typeof k === 'string').slice(0, 8)
          : [],
        extractedTasks,
      });
    } catch (err) {
      const { status, message } = getErrorStatusAndMessage(err);
      return res.status(status).json({ error: message });
    }
  });

  // 3. Multi-turn Gemini Chatbot (gemini-4-hydrogen & gemini-3.5-flash-lite)
  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    try {
      requireApiKey();
      const { model, messages, workspaceSummary } = req.body ?? {};
      const selectedModel =
        typeof model === 'string' && ALLOWED_CHAT_MODELS.has(model)
          ? model
          : 'gemini-4-hydrogen';

      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: 'Provide at least one chat message.' });
      }

      const sanitizedMessages = messages
        .filter(
          (m): m is { role: 'user' | 'model'; text: string } =>
            typeof m === 'object' &&
            m !== null &&
            (m.role === 'user' || m.role === 'model') &&
            typeof m.text === 'string' &&
            m.text.trim().length > 0
        )
        .slice(-30)
        .map((m) => ({
          role: m.role,
          text: m.text.trim().slice(0, 6000),
        }));

      const lastMsg = sanitizedMessages[sanitizedMessages.length - 1];
      if (!lastMsg || lastMsg.role !== 'user') {
        return res.status(400).json({ error: 'The latest message must come from the user.' });
      }

      const history = sanitizedMessages.slice(0, -1).map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      }));

      const contextNote =
        typeof workspaceSummary === 'string' && workspaceSummary.trim().length > 0
          ? `\n\nCurrent user workspace snapshot:\n${workspaceSummary.slice(0, 4000)}`
          : '';

      const chat = ai.chats.create({
        model: selectedModel,
        history,
        config: {
          systemInstruction:
            'You are a thoughtful editorial productivity partner inside Folio. Help the user plan priorities, refine writing outlines, break down complex projects into clear next steps, and review workload calmly and concisely.' +
            contextNote,
        },
      });

      const response = await chat.sendMessage({ message: lastMsg.text });
      return res.json({
        reply: response.text ?? '',
        model: selectedModel,
      });
    } catch (err) {
      const { status, message } = getErrorStatusAndMessage(err);
      return res.status(status).json({ error: message });
    }
  });

  // 4. Smart Search & Match (gemini-embedding-2)
  app.post('/api/ai/semantic-search', async (req: Request, res: Response) => {
    try {
      requireApiKey();
      const { query, items } = req.body ?? {};
      if (typeof query !== 'string' || query.trim().length === 0) {
        return res.status(400).json({ error: 'Provide a search query.' });
      }
      if (!Array.isArray(items) || items.length === 0) {
        return res.json({ matches: [] });
      }

      const validItems = items
        .filter(
          (item): item is { id: string; kind: string; title: string; text?: string } =>
            typeof item === 'object' &&
            item !== null &&
            typeof item.id === 'string' &&
            typeof item.title === 'string'
        )
        .slice(0, 80);

      if (validItems.length === 0) {
        return res.json({ matches: [] });
      }

      const contents = [
        query.trim().slice(0, 500),
        ...validItems.map((item) =>
          `${item.title}\n${typeof item.text === 'string' ? item.text : ''}`.trim().slice(0, 1500)
        ),
      ];

      const embedResult = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents,
      });

      const embeddings = embedResult.embeddings ?? [];
      const queryVec = embeddings[0]?.values ?? [];
      if (queryVec.length === 0) {
        return res.status(500).json({ error: 'Embedding vector was empty.' });
      }

      const matches = validItems
        .map((item, idx) => {
          const itemVec = embeddings[idx + 1]?.values ?? [];
          const score = cosineSimilarity(queryVec, itemVec);
          return {
            id: item.id,
            kind: item.kind === 'note' ? 'note' : 'task',
            title: item.title,
            score,
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 12);

      return res.json({ matches });
    } catch (err) {
      const { status, message } = getErrorStatusAndMessage(err);
      return res.status(status).json({ error: message });
    }
  });

  const server = http.createServer(app);

  // 5. Live Speech-to-Speech Translation WebSocket Bridge (gemini-4-live-translate)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', 'http://localhost');
    if (reqUrl.pathname === '/ws/live-translate') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
    // Let Vite HMR or other upgrade paths pass without forcibly killing non-matching dev upgrades unless unhandled
  });

  wss.on('connection', async (clientWs: WebSocket, request) => {
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    try {
      requireApiKey();
      const reqUrl = new URL(request.url || '/', 'http://localhost');
      const rawLang = reqUrl.searchParams.get('targetLanguage') || 'es';
      const targetLanguageCode = /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,4})?$/.test(rawLang)
        ? rawLang
        : 'es';

      session = await liveAi.live.connect({
        model: 'gemini-4-live-translate',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode,
            echoTargetLanguage: false,
          },
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ inputTranscript: content.inputTranscription.text })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({ outputTranscript: content.outputTranscription.text })
              );
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
          },
          onerror: (err) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  error: err instanceof Error ? err.message : 'Live translation error.',
                })
              );
            }
          },
          onclose: () => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });

      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ ready: true, targetLanguageCode }));
      }
    } catch (err) {
      const { message } = getErrorStatusAndMessage(err);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ error: message }));
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session) return;
      try {
        const parsed = JSON.parse(raw.toString()) as { audio?: string };
        if (typeof parsed.audio === 'string' && parsed.audio.length > 0) {
          session.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch {
        // Ignore malformed audio frame
      }
    });

    clientWs.on('close', () => {
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
      session = null;
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true' ? { server } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Folio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Folio server:', err);
  process.exit(1);
});
