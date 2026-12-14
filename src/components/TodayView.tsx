import { useMemo, useState } from 'react';
import { useWorkspace } from '../store/workspaceStore';
import { formatDurationCompact, isIsoTimestampToday } from '../utils/formatters';
import { FocusTimerCard } from './FocusTimerCard';
import { TaskListSection } from './TaskListSection';

interface TodayViewProps {
  searchQuery: string;
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
}

export function TodayView({
  searchQuery,
  selectedTaskId,
  onSelectTask,
}: TodayViewProps) {
  const { data } = useWorkspace();
  const [focusRequest, setFocusRequest] = useState<{ taskId: string; nonce: number } | null>(null);

  const todayTasks = useMemo(
    () => data.tasks.filter((t) => t.isToday),
    [data.tasks]
  );

  const todayFocusMinutes = useMemo(
    () =>
      data.focusSessions
        .filter((s) => isIsoTimestampToday(s.completedAt))
        .reduce((sum, s) => sum + s.durationMinutes, 0),
    [data.focusSessions]
  );

  const todayDateLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const openTodayCount = todayTasks.filter((t) => t.status !== 'done').length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">{todayDateLabel}</p>
          <h1 className="font-editorial mt-1 text-3xl font-medium tracking-tight text-slate-900">
            Today
          </h1>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-500">
          <span>
            Focus:{' '}
            <strong className="font-mono font-medium tabular-nums text-slate-900">
              {formatDurationCompact(todayFocusMinutes)}
            </strong>{' '}
            / {formatDurationCompact(data.settings.dailyFocusGoalMinutes)}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>
            Queue:{' '}
            <strong className="font-mono font-medium tabular-nums text-slate-900">
              {openTodayCount}
            </strong>{' '}
            open
          </span>
        </div>
      </div>

      <FocusTimerCard externalTaskRequest={focusRequest} />

      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-editorial text-lg font-medium text-slate-900">Today&apos;s Queue</h2>
          <span className="font-mono text-xs tabular-nums text-slate-400">
            {todayTasks.length} {todayTasks.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        <TaskListSection
          tasks={todayTasks}
          searchQuery={searchQuery}
          selectedTaskId={selectedTaskId}
          onSelectTask={onSelectTask}
          onStartFocus={(taskId) => setFocusRequest({ taskId, nonce: Date.now() })}
          defaultToday={true}
          emptyHeading="Your Today queue is clear"
          emptyDescription="Add a task above, star any task from All Tasks, or load a sample project to explore Folio."
          showSampleSeedAction={true}
        />
      </div>
    </div>
  );
}
