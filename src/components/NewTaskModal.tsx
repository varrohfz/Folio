import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useWorkspace } from '../store/workspaceStore';
import { TaskPriority } from '../types/workspace';

interface NewTaskModalProps {
  open: boolean;
  onClose: () => void;
  defaultProjectId?: string | null;
  defaultToday?: boolean;
  onCreated: (taskId: string) => void;
}

export function NewTaskModal({
  open,
  onClose,
  defaultProjectId = null,
  defaultToday = false,
  onCreated,
}: NewTaskModalProps) {
  const { data, createTask } = useWorkspace();
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? '');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [estimateMinutes, setEstimateMinutes] = useState('');
  const [isToday, setIsToday] = useState(defaultToday);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (open) {
      setTitle('');
      setProjectId(defaultProjectId ?? '');
      setPriority('medium');
      setDueDate('');
      setEstimateMinutes('');
      setIsToday(defaultToday);
      setNotes('');
    }
  }, [open, defaultProjectId, defaultToday]);

  if (!open) return null;

  const activeProjects = data.projects.filter((p) => !p.archived);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    const est = estimateMinutes ? Number(estimateMinutes) : null;
    const task = createTask({
      title: trimmed,
      projectId: projectId || null,
      priority,
      dueDate: dueDate || null,
      estimateMinutes: est && est > 0 ? Math.min(480, Math.round(est)) : null,
      isToday,
      notes,
    });
    onCreated(task.id);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-task-modal-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="new-task-modal-title" className="font-editorial text-lg font-medium text-slate-900">
            New Task
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          <div>
            <label htmlFor="new-task-title" className="mb-1.5 block text-xs font-medium text-slate-600">
              Task Title
            </label>
            <input
              id="new-task-title"
              type="text"
              autoFocus
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs to be accomplished?"
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-700"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="new-task-project" className="mb-1.5 block text-xs font-medium text-slate-600">
                Project
              </label>
              <select
                id="new-task-project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-blue-700 focus:outline-none"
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
              <label htmlFor="new-task-priority" className="mb-1.5 block text-xs font-medium text-slate-600">
                Priority
              </label>
              <select
                id="new-task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:border-blue-700 focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            <div>
              <label htmlFor="new-task-due" className="mb-1.5 block text-xs font-medium text-slate-600">
                Due Date
              </label>
              <input
                id="new-task-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-xs text-slate-800 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="new-task-estimate" className="mb-1.5 block text-xs font-medium text-slate-600">
                Estimate (minutes)
              </label>
              <input
                id="new-task-estimate"
                type="number"
                min={5}
                max={480}
                step={5}
                value={estimateMinutes}
                onChange={(e) => setEstimateMinutes(e.target.value)}
                placeholder="e.g. 30"
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-xs tabular-nums text-slate-800 focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isToday}
              onChange={(e) => setIsToday(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
            />
            <span>Include in Today&apos;s focus queue</span>
          </label>

          <div>
            <label htmlFor="new-task-notes" className="mb-1.5 block text-xs font-medium text-slate-600">
              Notes (optional)
            </label>
            <textarea
              id="new-task-notes"
              rows={3}
              maxLength={5000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Supporting links, references, or context..."
              className="w-full rounded-md border border-slate-200 bg-slate-50/50 p-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-md px-4 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim()}
              className="h-10 rounded-md bg-blue-700 px-5 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
            >
              Create Task
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
