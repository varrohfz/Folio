import React, { useEffect, useState } from 'react';
import { Check, ListChecks, Loader2, Plus, Star, Trash2, X } from 'lucide-react';
import { useWorkspace } from '../store/workspaceStore';
import { Task, TaskDecisionResult, TaskPriority, TaskStatus } from '../types/workspace';
import { formatDateTimeShort } from '../utils/formatters';

interface TaskInspectorDrawerProps {
  task: Task | null;
  onClose: () => void;
}

export function TaskInspectorDrawer({ task, onClose }: TaskInspectorDrawerProps) {
  const { data, updateTask, deleteTask, addSubtask, toggleSubtask, deleteSubtask } =
    useWorkspace();
  const [titleDraft, setTitleDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [evaluating, setEvaluating] = useState(false);
  const [evalResult, setEvalResult] = useState<TaskDecisionResult | null>(null);
  const [evalError, setEvalError] = useState<string | null>(null);

  useEffect(() => {
    if (task) {
      setTitleDraft(task.title);
      setNotesDraft(task.notes);
      setSubtaskTitle('');
      setConfirmDelete(false);
      setEvalResult(null);
      setEvalError(null);
    }
  }, [task?.id]);

  useEffect(() => {
    if (!task) return;
    if (titleDraft !== task.title) {
      setTitleDraft(task.title);
    }
  }, [task?.title]);

  if (!task) return null;

  const activeProjects = data.projects.filter((p) => !p.archived || p.id === task.projectId);

  function commitTitle() {
    if (!task) return;
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setTitleDraft(task.title);
      return;
    }
    if (trimmed !== task.title) {
      updateTask(task.id, { title: trimmed });
    }
  }

  function commitNotes(value: string) {
    if (!task) return;
    if (value !== task.notes) {
      updateTask(task.id, { notes: value });
    }
  }

  function handleAddSubtask(e: React.FormEvent) {
    e.preventDefault();
    if (!task) return;
    const trimmed = subtaskTitle.trim();
    if (!trimmed) return;
    addSubtask(task.id, trimmed);
    setSubtaskTitle('');
  }

  async function handleEvaluateSingle() {
    if (!task) return;
    setEvaluating(true);
    setEvalError(null);
    try {
      const response = await fetch('/api/ai/triage-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tasks: [
            {
              id: task.id,
              title: titleDraft.trim() || task.title,
              notes: notesDraft,
              dueDate: task.dueDate,
            },
          ],
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Evaluation failed.');
      }
      setEvalResult(payload.results?.[0] ?? null);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Unable to evaluate task.');
    } finally {
      setEvaluating(false);
    }
  }

  return (
    <aside
      aria-label="Task details"
      className="fixed inset-y-0 right-0 z-30 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-lg xl:static xl:z-auto xl:w-[400px] xl:shrink-0 xl:shadow-none"
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-5">
        <span className="text-xs font-medium text-slate-500">Task Details</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => updateTask(task.id, { isToday: !task.isToday })}
            aria-label={task.isToday ? 'Remove from Today' : 'Add to Today'}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
              task.isToday
                ? 'bg-amber-50 text-amber-800'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${task.isToday ? 'fill-current' : ''}`} />
            <span>{task.isToday ? 'In Today' : 'Add to Today'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close task details"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
        <div>
          <label htmlFor="inspector-task-title" className="sr-only">
            Task title
          </label>
          <input
            id="inspector-task-title"
            type="text"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.currentTarget.blur();
              }
            }}
            maxLength={200}
            className="font-editorial w-full border-0 bg-transparent p-0 text-xl font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-0"
            placeholder="Task title"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[11px] tabular-nums text-slate-400">
              Updated {formatDateTimeShort(task.updatedAt)}
            </p>
            <button
              type="button"
              onClick={handleEvaluateSingle}
              disabled={evaluating}
              className="inline-flex h-7 items-center gap-1.5 rounded border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {evaluating ? (
                <Loader2 className="h-3 w-3 animate-spin text-blue-700" />
              ) : (
                <ListChecks className="h-3 w-3 text-blue-700" />
              )}
              <span>{evaluating ? 'Scoring...' : 'Score & Triage'}</span>
            </button>
          </div>

          {evalError && <p className="mt-2 text-xs text-red-700">{evalError}</p>}

          {evalResult && (
            <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-900">Calibrated Assessment</span>
                <button
                  type="button"
                  onClick={() => {
                    updateTask(task.id, {
                      priority: evalResult.priority,
                      isToday: evalResult.suggestToday,
                    });
                    setEvalResult(null);
                  }}
                  className="inline-flex items-center gap-1 rounded bg-blue-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-800"
                >
                  <Check className="h-3 w-3" />
                  <span>Apply</span>
                </button>
              </div>
              <div className="mt-2 space-y-1 text-slate-600">
                <p>
                  Priority:{' '}
                  <strong className="capitalize text-slate-900">{evalResult.priority}</strong>{' '}
                  <span className="font-mono tabular-nums">
                    ({Math.round(evalResult.priorityConfidence * 100)}% conf.)
                  </span>
                </p>
                <p>
                  Today queue fit:{' '}
                  <strong className="font-mono tabular-nums text-slate-900">
                    {Math.round(evalResult.todayProbability * 100)}%
                  </strong>{' '}
                  ({evalResult.suggestToday ? 'Recommended' : 'Deferrable'})
                </p>
                <p>
                  Clarity rubric:{' '}
                  <strong className="font-mono tabular-nums text-slate-900">
                    {evalResult.clarityScore.toFixed(1)}/{evalResult.clarityMax}
                  </strong>{' '}
                  — {evalResult.clarityLabel}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-3 border-t border-slate-200/80 pt-5">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-500">Status</span>
            <div className="grid grid-cols-3 gap-1 rounded-md bg-slate-100 p-1">
              {(
                [
                  { id: 'todo', label: 'To Do' },
                  { id: 'in_progress', label: 'In Progress' },
                  { id: 'done', label: 'Done' },
                ] as Array<{ id: TaskStatus; label: string }>
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => updateTask(task.id, { status: option.id })}
                  className={`rounded py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    task.status === option.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label htmlFor="inspector-project" className="mb-1 block text-xs font-medium text-slate-500">
                Project
              </label>
              <select
                id="inspector-project"
                value={task.projectId ?? ''}
                onChange={(e) => updateTask(task.id, { projectId: e.target.value || null })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-800 focus:border-blue-700 focus:outline-none"
              >
                <option value="">No Project</option>
                {activeProjects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="inspector-priority" className="mb-1 block text-xs font-medium text-slate-500">
                Priority
              </label>
              <select
                id="inspector-priority"
                value={task.priority}
                onChange={(e) => updateTask(task.id, { priority: e.target.value as TaskPriority })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-800 focus:border-blue-700 focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            <div>
              <label htmlFor="inspector-due" className="mb-1 block text-xs font-medium text-slate-500">
                Due Date
              </label>
              <input
                id="inspector-due"
                type="date"
                value={task.dueDate ?? ''}
                onChange={(e) => updateTask(task.id, { dueDate: e.target.value || null })}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 font-mono text-xs text-slate-800 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="inspector-estimate" className="mb-1 block text-xs font-medium text-slate-500">
                Estimate (min)
              </label>
              <input
                id="inspector-estimate"
                type="number"
                min={5}
                max={480}
                step={5}
                value={task.estimateMinutes ?? ''}
                placeholder="e.g. 30"
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : null;
                  updateTask(task.id, {
                    estimateMinutes: val && val > 0 ? Math.min(480, Math.round(val)) : null,
                  });
                }}
                className="h-9 w-full rounded-md border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-800 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200/80 pt-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Subtasks</span>
            <span className="font-mono text-xs tabular-nums text-slate-400">
              {task.subtasks.filter((s) => s.done).length}/{task.subtasks.length}
            </span>
          </div>

          {task.subtasks.length > 0 && (
            <ul className="mb-3 space-y-1.5">
              {task.subtasks.map((sub) => (
                <li
                  key={sub.id}
                  className="group flex items-center justify-between gap-2 rounded-md border border-slate-200/70 px-2.5 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => toggleSubtask(task.id, sub.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        sub.done
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 text-transparent'
                      }`}
                    >
                      {sub.done && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                    <span
                      className={`truncate text-sm ${
                        sub.done ? 'text-slate-400 line-through' : 'text-slate-800'
                      }`}
                    >
                      {sub.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSubtask(task.id, sub.id)}
                    aria-label={`Remove subtask ${sub.title}`}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={handleAddSubtask} className="flex items-center gap-2">
            <input
              type="text"
              value={subtaskTitle}
              onChange={(e) => setSubtaskTitle(e.target.value)}
              placeholder="Add a step..."
              maxLength={160}
              className="h-9 w-full rounded-md border border-slate-200 bg-slate-50/70 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!subtaskTitle.trim() || task.subtasks.length >= 20}
              aria-label="Add step"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>
        </div>

        <div className="border-t border-slate-200/80 pt-5">
          <label htmlFor="inspector-notes" className="mb-1.5 block text-xs font-medium text-slate-500">
            Working Notes
          </label>
          <textarea
            id="inspector-notes"
            rows={5}
            value={notesDraft}
            onChange={(e) => {
              const val = e.target.value;
              setNotesDraft(val);
              commitNotes(val);
            }}
            maxLength={5000}
            placeholder="Capture context, references, or next steps..."
            className="w-full resize-y rounded-md border border-slate-200 bg-slate-50/50 p-3 text-sm leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="border-t border-slate-200 px-5 py-3">
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete Task</span>
          </button>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-600">Delete this task permanently?</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteTask(task.id);
                  onClose();
                }}
                className="rounded-md bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
              >
                Confirm
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
