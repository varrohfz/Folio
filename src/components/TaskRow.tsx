import { Check, Circle, Clock, Play, Star } from 'lucide-react';
import { Project, Task } from '../types/workspace';
import { formatDueDate, isDueDateOverdue } from '../utils/formatters';

interface TaskRowProps {
  task: Task;
  project?: Project;
  selected: boolean;
  onSelect: (taskId: string) => void;
  onToggleDone: (taskId: string) => void;
  onToggleToday: (taskId: string, next: boolean) => void;
  onStartFocus?: (taskId: string) => void;
}

export function TaskRow({
  task,
  project,
  selected,
  onSelect,
  onToggleDone,
  onToggleToday,
  onStartFocus,
}: TaskRowProps) {
  const isDone = task.status === 'done';
  const overdue = isDueDateOverdue(task.dueDate, isDone);
  const dueLabel = formatDueDate(task.dueDate);
  const completedSubtasks = task.subtasks.filter((s) => s.done).length;

  const priorityLabel =
    task.priority === 'high' ? 'High' : task.priority === 'medium' ? 'Medium' : 'Low';
  const statusLabel =
    task.status === 'done' ? 'Done' : task.status === 'in_progress' ? 'In Progress' : null;

  return (
    <div
      className={`group flex items-center justify-between gap-3 border-b border-slate-200/80 px-3 py-2.5 transition-colors duration-150 ${
        selected ? 'bg-blue-50/60' : 'bg-white hover:bg-slate-50/90'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <button
          type="button"
          onClick={() => onToggleDone(task.id)}
          aria-label={isDone ? `Mark "${task.title}" active` : `Mark "${task.title}" complete`}
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
            isDone
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : task.status === 'in_progress'
              ? 'border-amber-600 text-amber-600 hover:bg-amber-50'
              : 'border-slate-300 text-transparent hover:border-blue-700'
          }`}
        >
          {isDone ? (
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
          ) : task.status === 'in_progress' ? (
            <Circle className="h-2 w-2 fill-current" />
          ) : null}
        </button>

        <button
          type="button"
          onClick={() => onSelect(task.id)}
          className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded-sm"
        >
          <p
            className={`truncate text-sm font-medium leading-snug ${
              isDone ? 'text-slate-400 line-through' : 'text-slate-900'
            }`}
          >
            {task.title}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
            {project && <span className="truncate max-w-[160px] text-slate-600">{project.name}</span>}
            {project && <span aria-hidden="true">·</span>}

            {statusLabel && (
              <>
                <span
                  className={
                    task.status === 'done'
                      ? 'font-medium text-emerald-700'
                      : 'font-medium text-amber-700'
                  }
                >
                  {statusLabel}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}

            <span
              className={
                task.priority === 'high' && !isDone
                  ? 'font-medium text-red-700'
                  : 'text-slate-500'
              }
            >
              {priorityLabel}
            </span>

            {task.subtasks.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {completedSubtasks}/{task.subtasks.length} steps
                </span>
              </>
            )}
          </div>
        </button>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {task.estimateMinutes !== null && (
          <span className="hidden sm:inline-flex items-center gap-1 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
            <Clock className="h-3 w-3 text-slate-400" />
            {task.estimateMinutes}m
          </span>
        )}

        {dueLabel && (
          <span
            className={`font-mono text-xs tabular-nums whitespace-nowrap ${
              overdue ? 'font-medium text-red-700' : 'text-slate-500'
            }`}
          >
            {overdue ? `Overdue · ${dueLabel}` : dueLabel}
          </span>
        )}

        {onStartFocus && !isDone && (
          <button
            type="button"
            onClick={() => onStartFocus(task.id)}
            aria-label={`Start Pomodoro for "${task.title}"`}
            title="Start Pomodoro"
            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition-colors hover:border-blue-700 hover:text-blue-700 whitespace-nowrap"
          >
            <Play className="h-3 w-3 fill-current" />
            <span className="hidden sm:inline">Focus</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onToggleToday(task.id, !task.isToday)}
          aria-label={task.isToday ? 'Remove from Today' : 'Add to Today'}
          title={task.isToday ? 'In Today queue' : 'Add to Today'}
          className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
            task.isToday
              ? 'text-amber-600 hover:bg-amber-50'
              : 'text-slate-300 hover:bg-slate-100 hover:text-slate-600'
          }`}
        >
          <Star className={`h-4 w-4 ${task.isToday ? 'fill-current' : ''}`} />
        </button>
      </div>
    </div>
  );
}
