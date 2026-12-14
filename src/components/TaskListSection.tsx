import React, { useMemo, useState } from 'react';
import { Check, ListChecks, Loader2, Plus } from 'lucide-react';
import { useWorkspace } from '../store/workspaceStore';
import { Task, TaskDecisionResult, TaskPriority } from '../types/workspace';
import { TaskRow } from './TaskRow';

type StatusFilter = 'all' | 'active' | 'done';
type PriorityFilter = 'all' | TaskPriority;
type SortMode = 'recent' | 'due' | 'priority';

interface TaskListSectionProps {
  tasks: Task[];
  searchQuery: string;
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
  onStartFocus?: (taskId: string) => void;
  defaultProjectId?: string | null;
  defaultToday?: boolean;
  emptyHeading: string;
  emptyDescription: string;
  showSampleSeedAction?: boolean;
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function TaskListSection({
  tasks,
  searchQuery,
  selectedTaskId,
  onSelectTask,
  onStartFocus,
  defaultProjectId = null,
  defaultToday = false,
  emptyHeading,
  emptyDescription,
  showSampleSeedAction = false,
}: TaskListSectionProps) {
  const { data, createTask, toggleTaskDone, updateTask, loadSampleWorkspace } = useWorkspace();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [quickTitle, setQuickTitle] = useState('');

  const [triageLoading, setTriageLoading] = useState(false);
  const [triageError, setTriageError] = useState<string | null>(null);
  const [triageMap, setTriageMap] = useState<Record<string, TaskDecisionResult>>({});

  const projectMap = useMemo(
    () => new Map(data.projects.map((p) => [p.id, p])),
    [data.projects]
  );

  const filteredTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = tasks.filter((task) => {
      if (statusFilter === 'active' && task.status === 'done') return false;
      if (statusFilter === 'done' && task.status !== 'done') return false;
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
      if (query) {
        const projName = task.projectId ? projectMap.get(task.projectId)?.name.toLowerCase() ?? '' : '';
        const haystack = `${task.title} ${task.notes} ${projName}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (a.status === 'done' && b.status !== 'done') return 1;
      if (a.status !== 'done' && b.status === 'done') return -1;

      if (sortMode === 'priority') {
        const diff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (diff !== 0) return diff;
      }

      if (sortMode === 'due') {
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
      }

      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [tasks, statusFilter, priorityFilter, sortMode, searchQuery, projectMap]);

  function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    const created = createTask({
      title: trimmed,
      projectId: defaultProjectId,
      isToday: defaultToday,
    });
    setQuickTitle('');
    setStatusFilter((prev) => (prev === 'done' ? 'active' : prev));
    onSelectTask(created.id);
  }

  async function handleRunTriage() {
    const openCandidates = filteredTasks.filter((t) => t.status !== 'done').slice(0, 15);
    if (openCandidates.length === 0) return;

    setTriageLoading(true);
    setTriageError(null);
    try {
      const response = await fetch('/api/ai/triage-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tasks: openCandidates.map((t) => ({
            id: t.id,
            title: t.title,
            notes: t.notes,
            dueDate: t.dueDate,
          })),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Unable to score tasks.');
      }
      const nextMap: Record<string, TaskDecisionResult> = { ...triageMap };
      for (const item of payload.results as TaskDecisionResult[]) {
        nextMap[item.taskId] = item;
      }
      setTriageMap(nextMap);
    } catch (err) {
      setTriageError(err instanceof Error ? err.message : 'Unable to evaluate tasks.');
    } finally {
      setTriageLoading(false);
    }
  }

  function applyDecision(res: TaskDecisionResult) {
    updateTask(res.taskId, {
      priority: res.priority,
      isToday: res.suggestToday,
    });
    setTriageMap((prev) => {
      const copy = { ...prev };
      delete copy[res.taskId];
      return copy;
    });
  }

  const activeCount = tasks.filter((t) => t.status !== 'done').length;
  const doneCount = tasks.filter((t) => t.status === 'done').length;
  const triageEntries = Object.values(triageMap).filter((item) =>
    filteredTasks.some((t) => t.id === item.taskId)
  );

  return (
    <div>
      <form
        onSubmit={handleQuickAdd}
        className="mb-4 flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 focus-within:border-blue-700 focus-within:ring-1 focus-within:ring-blue-700"
      >
        <Plus className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder={
            defaultToday ? 'Add a task to Today...' : 'Add a task and press Enter...'
          }
          maxLength={200}
          className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!quickTitle.trim()}
          className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 whitespace-nowrap shrink-0"
        >
          Add Task
        </button>
      </form>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
          {(
            [
              { id: 'active', label: `Active (${activeCount})` },
              { id: 'done', label: `Completed (${doneCount})` },
              { id: 'all', label: `All (${tasks.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunTriage}
            disabled={triageLoading || filteredTasks.filter((t) => t.status !== 'done').length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {triageLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" />
            ) : (
              <ListChecks className="h-3.5 w-3.5 text-blue-700" />
            )}
            <span>{triageLoading ? 'Scoring...' : 'Sort & Score'}</span>
          </button>

          <label className="sr-only" htmlFor="priority-filter">
            Priority filter
          </label>
          <select
            id="priority-filter"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as PriorityFilter)}
            className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
          >
            <option value="all">All Priorities</option>
            <option value="high">High Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="low">Low Priority</option>
          </select>

          <label className="sr-only" htmlFor="sort-mode">
            Sort tasks
          </label>
          <select
            id="sort-mode"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
          >
            <option value="recent">Sort: Recent</option>
            <option value="due">Sort: Due Date</option>
            <option value="priority">Sort: Priority</option>
          </select>
        </div>
      </div>

      {triageError && (
        <div
          role="alert"
          className="mb-3 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
        >
          {triageError}
        </div>
      )}

      {triageEntries.length > 0 && (
        <div className="mb-4 rounded-md border border-slate-200 bg-slate-50/70 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">
                Task Triage & Clarity Scores
              </h3>
              <p className="text-xs text-slate-500">
                Calibrated priority, Today fit, and clarity rubric evaluations.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => triageEntries.forEach(applyDecision)}
                className="inline-flex h-8 items-center gap-1 rounded bg-blue-700 px-3 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Apply All</span>
              </button>
              <button
                type="button"
                onClick={() => setTriageMap({})}
                className="h-8 rounded px-2.5 text-xs text-slate-600 hover:bg-slate-200/70"
              >
                Dismiss
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-200/80 rounded border border-slate-200 bg-white">
            {triageEntries.map((item) => {
              const task = tasks.find((t) => t.id === item.taskId);
              if (!task) return null;
              return (
                <div
                  key={item.taskId}
                  className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900">{task.title}</p>
                    <p className="mt-0.5 text-slate-500">
                      Suggested:{' '}
                      <span className="font-medium capitalize text-slate-800">{item.priority}</span>{' '}
                      <span className="font-mono tabular-nums">
                        ({Math.round(item.priorityConfidence * 100)}%)
                      </span>
                      {' · '}
                      Today fit:{' '}
                      <span className="font-mono tabular-nums text-slate-800">
                        {Math.round(item.todayProbability * 100)}%
                      </span>
                      {' · '}
                      Clarity:{' '}
                      <span className="font-mono tabular-nums text-slate-800">
                        {item.clarityScore.toFixed(1)}/{item.clarityMax}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyDecision(item)}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                  >
                    Apply
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {filteredTasks.length === 0 ? (
        <div className="rounded-md border border-slate-200 bg-slate-50/50 px-6 py-12 text-center">
          <h3 className="font-editorial text-lg font-medium text-slate-900">
            {tasks.length === 0 ? emptyHeading : 'No matching tasks'}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            {tasks.length === 0
              ? emptyDescription
              : 'Adjust your status filter, priority filter, or search text to view other tasks.'}
          </p>
          {tasks.length === 0 && showSampleSeedAction && data.projects.length === 0 && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={loadSampleWorkspace}
                className="inline-flex h-10 items-center rounded-md border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
              >
                Load Sample Project
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
          {filteredTasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              project={task.projectId ? projectMap.get(task.projectId) : undefined}
              selected={selectedTaskId === task.id}
              onSelect={onSelectTask}
              onToggleDone={toggleTaskDone}
              onToggleToday={(id, next) => updateTask(id, { isToday: next })}
              onStartFocus={onStartFocus}
            />
          ))}
        </div>
      )}
    </div>
  );
}
