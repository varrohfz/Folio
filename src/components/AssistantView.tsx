import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Languages, Loader2, Mic, MicOff, Send, Trash2 } from 'lucide-react';
import { useWorkspace } from '../store/workspaceStore';

type AssistantTab = 'chat' | 'translate';
type ChatModel = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  model?: string;
}

interface TranscriptEntry {
  id: string;
  speaker: 'you' | 'translation';
  text: string;
}

const TARGET_LANGUAGES = [
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'ja', label: 'Japanese' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'it', label: 'Italian' },
  { code: 'ko', label: 'Korean' },
  { code: 'zh', label: 'Mandarin Chinese' },
  { code: 'ar', label: 'Arabic' },
  { code: 'hi', label: 'Hindi' },
];

function float32ToBase64Pcm16(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

export function AssistantView() {
  const { data } = useWorkspace();
  const [tab, setTab] = useState<AssistantTab>('chat');

  // Chat state
  const [model, setModel] = useState<ChatModel>('gemini-4-hydrogen');
  const [includeContext, setIncludeContext] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  // Live translation state
  const [targetLanguage, setTargetLanguage] = useState('es');
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'active'>('idle');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const workspaceSummary = useMemo(() => {
    const projectLines = data.projects
      .filter((p) => !p.archived)
      .slice(0, 8)
      .map((p) => `- Project: ${p.name}${p.summary ? ` (${p.summary})` : ''}`);
    const openTasks = data.tasks
      .filter((t) => t.status !== 'done')
      .slice(0, 15)
      .map(
        (t) =>
          `- [${t.isToday ? 'Today' : t.priority}] ${t.title}${
            t.dueDate ? ` (due ${t.dueDate})` : ''
          }`
      );
    return [...projectLines, ...openTasks].join('\n');
  }, [data.projects, data.tasks]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatLoading]);

  useEffect(() => {
    return () => {
      stopLiveTranslation();
    };
  }, []);

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || chatLoading) return;

    const userMessage: ChatMessage = {
      id: `msg_${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    setDraft('');
    setChatLoading(true);
    setChatError(null);

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          workspaceSummary: includeContext ? workspaceSummary : '',
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Chat request failed.');
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `msg_${Date.now()}_model`,
          role: 'model',
          text: payload.reply || '',
          model: payload.model,
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to reach assistant.');
    } finally {
      setChatLoading(false);
    }
  }

  function stopLiveTranslation() {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // Ignore already stopped sources
      }
    });
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;

    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close error
      }
      wsRef.current = null;
    }
    setLiveStatus('idle');
  }

  function schedulePcmAudio(base64Audio: string) {
    const ctx = outputCtxRef.current;
    if (!ctx) return;

    const samples = base64Pcm16ToFloat32(base64Audio);
    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const startTime = Math.max(ctx.currentTime, nextStartTimeRef.current);
    source.start(startTime);
    nextStartTimeRef.current = startTime + buffer.duration;

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
    };
  }

  async function startLiveTranslation() {
    if (liveStatus !== 'idle') return;
    setLiveError(null);
    setLiveStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(
        `${proto}//${window.location.host}/ws/live-translate?targetLanguage=${encodeURIComponent(
          targetLanguage
        )}`
      );
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            error?: string;
          };

          if (msg.error) {
            setLiveError(msg.error);
            stopLiveTranslation();
            return;
          }
          if (msg.ready) {
            setLiveStatus('active');
          }
          if (msg.interrupted) {
            activeSourcesRef.current.forEach((src) => {
              try {
                src.stop();
              } catch {
                // Ignore
              }
            });
            activeSourcesRef.current.clear();
            if (outputCtxRef.current) {
              nextStartTimeRef.current = outputCtxRef.current.currentTime;
            }
          }
          if (msg.audio) {
            schedulePcmAudio(msg.audio);
          }
          if (msg.inputTranscript) {
            const text = msg.inputTranscript;
            setTranscripts((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.speaker === 'you') {
                return [...prev.slice(0, -1), { ...last, text: `${last.text}${text}` }];
              }
              return [...prev, { id: `tr_${Date.now()}_in`, speaker: 'you', text }];
            });
          }
          if (msg.outputTranscript) {
            const text = msg.outputTranscript;
            setTranscripts((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.speaker === 'translation') {
                return [...prev.slice(0, -1), { ...last, text: `${last.text}${text}` }];
              }
              return [...prev, { id: `tr_${Date.now()}_out`, speaker: 'translation', text }];
            });
          }
        } catch {
          // Ignore invalid JSON message
        }
      };

      ws.onerror = () => {
        setLiveError('Live translation connection failed.');
        stopLiveTranslation();
      };

      ws.onclose = () => {
        if (wsRef.current) {
          stopLiveTranslation();
        }
      };

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        const socket = wsRef.current;
        if (!socket || socket.readyState !== WebSocket.OPEN) return;
        const base64 = float32ToBase64Pcm16(e.inputBuffer.getChannelData(0));
        socket.send(JSON.stringify({ audio: base64 }));
      };

      source.connect(processor);
      processor.connect(inputCtx.destination);
    } catch (err) {
      setLiveError(
        err instanceof Error
          ? err.message
          : 'Microphone access is required for live voice translation.'
      );
      stopLiveTranslation();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="font-editorial text-3xl font-medium tracking-tight text-slate-900">
            Workspace Assistant
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Multi-turn planning chat and real-time voice translation.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('chat')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'chat'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Planning Chat
          </button>
          <button
            type="button"
            onClick={() => setTab('translate')}
            className={`inline-flex items-center gap-1.5 rounded px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'translate'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Languages className="h-3.5 w-3.5" />
            <span>Live Translation</span>
          </button>
        </div>
      </div>

      {tab === 'chat' ? (
        <div className="flex h-[560px] flex-col rounded-md border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Select chat model"
                value={model}
                onChange={(e) => setModel(e.target.value as ChatModel)}
                className="h-8 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 focus:border-blue-700 focus:outline-none"
              >
                <option value="gemini-4-hydrogen">Balanced (General Planning)</option>
                <option value="gemini-3.5-flash-lite">Fast (Quick Replies)</option>
              </select>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={includeContext}
                  onChange={(e) => setIncludeContext(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                />
                <span>Share tasks & projects context</span>
              </label>
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="inline-flex h-8 items-center gap-1 rounded px-2 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
            {messages.length === 0 ? (
              <div className="mx-auto max-w-md py-12 text-center">
                <h2 className="font-editorial text-lg font-medium text-slate-900">
                  Start a conversation
                </h2>
                <p className="mt-1.5 text-sm text-slate-500">
                  Ask for help breaking down a project, drafting an editorial outline, or sequencing Today&apos;s priorities.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {[
                    'Suggest how to sequence my Today tasks',
                    'Help me break down my top project into 25m blocks',
                  ].map((promptText) => (
                    <button
                      key={promptText}
                      type="button"
                      onClick={() => setDraft(promptText)}
                      className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-100"
                    >
                      {promptText}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-md px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-blue-700 text-white'
                        : 'border border-slate-200 bg-slate-50/70 text-slate-800'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))
            )}

            {chatLoading && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" />
                  <span>Thinking...</span>
                </div>
              </div>
            )}
            <div ref={threadEndRef} />
          </div>

          {chatError && (
            <div className="border-t border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800">
              {chatError}
            </div>
          )}

          <form
            onSubmit={handleSendChat}
            className="flex items-center gap-2 border-t border-slate-200 p-3"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask about priorities, outlines, or project steps..."
              maxLength={4000}
              className="h-10 flex-1 rounded-md border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={chatLoading || !draft.trim()}
              className="inline-flex h-10 items-center gap-1.5 rounded-md bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 whitespace-nowrap"
            >
              <Send className="h-4 w-4" />
              <span>Send</span>
            </button>
          </form>
        </div>
      ) : (
        <div className="rounded-md border border-slate-200 bg-white p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <h2 className="font-editorial text-xl font-medium text-slate-900">
                Real-Time Speech Translation
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Speak into your microphone for live audio translation and dual-language transcripts.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="target-lang-select" className="text-xs font-medium text-slate-600">
                Translate into
              </label>
              <select
                id="target-lang-select"
                value={targetLanguage}
                disabled={liveStatus !== 'idle'}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-blue-700 focus:outline-none disabled:bg-slate-50"
              >
                {TARGET_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>

              {liveStatus === 'idle' ? (
                <button
                  type="button"
                  onClick={startLiveTranslation}
                  className="inline-flex h-10 items-center gap-2 rounded-md bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  <Mic className="h-4 w-4" />
                  <span>Start Live Translation</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopLiveTranslation}
                  className="inline-flex h-10 items-center gap-2 rounded-md bg-red-700 px-4 text-sm font-medium text-white hover:bg-red-800 whitespace-nowrap"
                >
                  <MicOff className="h-4 w-4" />
                  <span>
                    {liveStatus === 'connecting' ? 'Connecting...' : 'Stop Session'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {liveError && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800"
            >
              {liveError}
            </div>
          )}

          <div className="min-h-[300px] rounded-md border border-slate-200 bg-slate-50/50 p-5">
            {transcripts.length === 0 ? (
              <p className="py-16 text-center text-sm text-slate-500">
                {liveStatus === 'active'
                  ? 'Listening... speak naturally into your microphone.'
                  : 'Select a target language and click Start Live Translation to begin.'}
              </p>
            ) : (
              <div className="space-y-3">
                {transcripts.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-md border border-slate-200 bg-white px-4 py-3"
                  >
                    <p className="text-xs font-medium text-slate-500">
                      {entry.speaker === 'you' ? 'Original Speech' : 'Translated Audio'}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-900">{entry.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
