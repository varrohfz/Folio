import { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useWorkspace } from '../store/workspaceStore';

type PomodoroPhase = 'focus' | 'short_break' | 'long_break' | 'deep';

const PHASE_CONFIG: Record<PomodoroPhase, { label: string; minutes: number }> = {
  focus: { label: 'Pomodoro 25m', minutes: 25 },
  short_break: { label: 'Short Break 5m', minutes: 5 },
  long_break: { label: 'Long Break 15m', minutes: 15 },
  deep: { label: 'Deep 50m', minutes: 50 },
};

interface FocusTimerCardProps {
  externalTaskRequest?: { taskId: string; nonce: number } | null;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.5);
    });
  } catch {
    // Ignore audio context errors when autoplay is blocked
  }
}

export function FocusTimerCard({ externalTaskRequest }: FocusTimerCardProps) {
  const { data, logFocusSession, toggleTaskDone } = useWorkspace();
  const [phase, setPhase] = useState<PomodoroPhase>('focus');
  const [durationMinutes, setDurationMinutes] = useState<number>(
    data.settings.defaultTimerMinutes || 25
  );
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    (data.settings.defaultTimerMinutes || 25) * 60
  );
  const [running, setRunning] = useState(false);
  const [pomodoroCycle, setPomodoroCycle] = useState(1);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [customLabel, setCustomLabel] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [justLogged, setJustLogged] = useState<{ message: string; taskId: string | null } | null>(
    null
  );

  const endTimeRef = useRef<number | null>(null);

  const openTasks = data.tasks.filter((t) => t.status !== 'done');
  const selectedTask = data.tasks.find((t) => t.id === selectedTaskId);

  useEffect(() => {
    if (!externalTaskRequest) return;
    setPhase('focus');
    const mins = data.settings.defaultTimerMinutes || 25;
    setDurationMinutes(mins);
    setRemainingSeconds(mins * 60);
    setSelectedTaskId(externalTaskRequest.taskId);
    setRunning(true);
    setJustLogged(null);
  }, [externalTaskRequest, data.settings.defaultTimerMinutes]);

  useEffect(() => {
    if (!running) {
      endTimeRef.current = null;
      return;
    }

    endTimeRef.current = Date.now() + remainingSeconds * 1000;

    const timer = window.setInterval(() => {
      if (endTimeRef.current === null) return;
      const diffSeconds = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
      setRemainingSeconds(diffSeconds);

      if (diffSeconds <= 0) {
        window.clearInterval(timer);
        setRunning(false);
        endTimeRef.current = null;
        if (soundEnabled) playGentleChime();

        if (phase === 'focus' || phase === 'deep') {
          const linkedTask = data.tasks.find((t) => t.id === selectedTaskId);
          const label =
            customLabel.trim() || linkedTask?.title || `${durationMinutes}-minute Pomodoro`;
          logFocusSession({
            label,
            durationMinutes,
            projectId: linkedTask?.projectId ?? null,
            taskId: linkedTask?.id ?? null,
          });
          setJustLogged({
            message: `Logged ${durationMinutes}m focus session`,
            taskId: linkedTask?.id ?? null,
          });
          const nextCycle = pomodoroCycle >= 4 ? 1 : pomodoroCycle + 1;
          const nextBreak: PomodoroPhase = pomodoroCycle >= 4 ? 'long_break' : 'short_break';
          setPomodoroCycle(nextCycle);
          setPhase(nextBreak);
          setDurationMinutes(PHASE_CONFIG[nextBreak].minutes);
          setRemainingSeconds(PHASE_CONFIG[nextBreak].minutes * 60);
        } else {
          setJustLogged({ message: 'Break complete — ready for next Pomodoro', taskId: null });
          setPhase('focus');
          const focusMins = data.settings.defaultTimerMinutes || 25;
          setDurationMinutes(focusMins);
          setRemainingSeconds(focusMins * 60);
        }
      }
    }, 250);

    return () => window.clearInterval(timer);
  }, [
    running,
    phase,
    durationMinutes,
    selectedTaskId,
    customLabel,
    pomodoroCycle,
    soundEnabled,
    data.tasks,
    data.settings.defaultTimerMinutes,
    logFocusSession,
  ]);

  function selectPhase(nextPhase: PomodoroPhase) {
    setRunning(false);
    setPhase(nextPhase);
    const mins =
      nextPhase === 'focus'
        ? data.settings.defaultTimerMinutes || 25
        : PHASE_CONFIG[nextPhase].minutes;
    setDurationMinutes(mins);
    setRemainingSeconds(mins * 60);
  }

  function handleReset() {
    setRunning(false);
    setRemainingSeconds(durationMinutes * 60);
  }

  function handleLogEarly() {
    const elapsedSeconds = durationMinutes * 60 - remainingSeconds;
    const loggedMinutes = Math.max(1, Math.round(elapsedSeconds / 60));
    const linkedTask = data.tasks.find((t) => t.id === selectedTaskId);
    const label = customLabel.trim() || linkedTask?.title || `${loggedMinutes}-minute Pomodoro`;
    logFocusSession({
      label,
      durationMinutes: loggedMinutes,
      projectId: linkedTask?.projectId ?? null,
      taskId: linkedTask?.id ?? null,
    });
    setRunning(false);
    setRemainingSeconds(durationMinutes * 60);
    setJustLogged({
      message: `Logged ${loggedMinutes}m focus session`,
      taskId: linkedTask?.id ?? null,
    });
  }

  const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
  const secs = String(remainingSeconds % 60).padStart(2, '0');
  const elapsedSeconds = durationMinutes * 60 - remainingSeconds;
  const progressPct = Math.min(100, Math.round((elapsedSeconds / (durationMinutes * 60)) * 100));
  const isBreak = phase === 'short_break' || phase === 'long_break';

  return (
    <section
      aria-label="Pomodoro focus timer"
      className="rounded-md border border-slate-200 bg-slate-50/70 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-editorial text-base font-medium text-slate-900">
              Pomodoro Focus Timer
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              · Cycle {pomodoroCycle}/4
            </span>
          </div>
          <p className="text-xs text-slate-500">
            {isBreak
              ? 'Take a brief rest before starting your next focus interval.'
              : 'Connect a task below or start from any Today row to log completed intervals.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-200/70 p-1">
            {(Object.keys(PHASE_CONFIG) as PomodoroPhase[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => selectPhase(key)}
                className={`rounded px-2.5 py-1 text-xs transition-colors whitespace-nowrap ${
                  phase === key
                    ? 'bg-white font-medium text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {PHASE_CONFIG[key].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            aria-label={soundEnabled ? 'Mute completion chime' : 'Enable completion chime'}
            title={soundEnabled ? 'Chime enabled' : 'Chime muted'}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <span
            className={`font-mono text-4xl font-medium tracking-tight tabular-nums ${
              isBreak ? 'text-emerald-700' : 'text-slate-900'
            }`}
          >
            {mins}:{secs}
          </span>
          {selectedTask && !isBreak && (
            <span className="max-w-xs truncate text-xs text-slate-600">
              Linked: <strong className="font-medium text-slate-900">{selectedTask.title}</strong>
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center md:max-w-lg">
          <select
            aria-label="Connect Pomodoro to task"
            value={selectedTaskId}
            onChange={(e) => setSelectedTaskId(e.target.value)}
            className="h-9 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-700 focus:outline-none"
          >
            <option value="">General focus session</option>
            {openTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            placeholder="Session note (optional)"
            maxLength={120}
            className="h-9 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="inline-flex h-10 items-center gap-1.5 rounded-md bg-blue-700 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
          >
            {running ? (
              <>
                <Pause className="h-4 w-4" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                <span>{elapsedSeconds > 0 ? 'Resume' : 'Start'}</span>
              </>
            )}
          </button>

          {!isBreak && elapsedSeconds >= 60 && (
            <button
              type="button"
              onClick={handleLogEarly}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Complete & Log</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset timer"
            className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {justLogged && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Check className="h-3.5 w-3.5 text-emerald-700" />
            {justLogged.message}
          </span>
          {justLogged.taskId && (
            <button
              type="button"
              onClick={() => {
                toggleTaskDone(justLogged.taskId!);
                setJustLogged(null);
              }}
              className="rounded bg-emerald-700 px-2.5 py-1 font-medium text-white hover:bg-emerald-800"
            >
              Mark Linked Task Done
            </button>
          )}
        </div>
      )}

      <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full transition-[width] duration-300 ${
            isBreak ? 'bg-emerald-600' : 'bg-blue-700'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </section>
  );
}
