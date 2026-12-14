import { useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useWorkspace } from '../store/workspaceStore';
import { Project } from '../types/workspace';
import { NotesStudio } from './NotesStudio';
import { TaskListSection } from './TaskListSection';

interface ProjectDetailViewProps {
  project: Project;
  searchQuery: string;
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
  onDeleted: () => void;
}

export function ProjectDetailView({
  project,
  searchQuery,
  selectedTaskId,
  onSelectTask,
  onDeleted,
}: ProjectDetailViewProps) {
  const { data, updateProject, deleteProject } = useWorkspace();
  const [tab, setTab] = useState<'tasks' | 'notes'>('tasks');
  const [nameDraft, setNameDraft] = useState(project.name);
  const [summaryDraft, setSummaryDraft] = useState(project.summary);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    setNameDraft(project.name);
    setSummaryDraft(project.summary);
    setConfirmingDelete(false);
  }, [project.id, project.name, project.summary]);

  const projectTasks = useMemo(
    () => data.tasks.filter((t) => t.projectId === project.id),
    [data.tasks, project.id]
  );

  const projectNotesCount = useMemo(
    () => data.notes.filter((n) => n.projectId === project.id).length,
    [data.notes, project.id]
  );

  function commitName() {
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameDraft(project.name);
      return;
    }
    if (trimmed !== project.name) {
      updateProject(project.id, { name: trimmed });
    }
  }

  function commitSummary() {
    const trimmed = summaryDraft.trim();
    if (trimmed !== project.summary) {
      updateProject(project.id, { summary: trimmed });
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <input
              type="text"
              aria-label="Project name"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              maxLength={120}
              className="font-editorial w-full border-0 bg-transparent p-0 text-3xl font-medium tracking-tight text-slate-900 placeholder:text-slate-300 focus:outline-none"
            />
            <input
              type="text"
              aria-label="Project summary"
              value={summaryDraft}
              onChange={(e) => setSummaryDraft(e.target.value)}
              onBlur={commitSummary}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
              maxLength={400}
              placeholder="Add a brief project description..."
              className="mt-1.5 w-full border-0 bg-transparent p-0 text-sm text-slate-500 placeholder:text-slate-300 focus:outline-none"
            />
          </div>

          <div className="shrink-0">
            {!confirmingDelete ? (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                aria-label="Delete project"
                className="flex h-9 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Delete Project</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-red-200 bg-red-50/70 px-3 py-2">
                <span className="text-xs text-red-900">Remove project?</span>
                <button
                  type="button"
                  onClick={() => {
                    deleteProject(project.id, 'unassign');
                    onDeleted();
                  }}
                  className="rounded bg-white px-2.5 py-1 text-xs font-medium text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50"
                >
                  Keep Tasks
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteProject(project.id, 'delete_items');
                    onDeleted();
                  }}
                  className="rounded bg-red-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-800"
                >
                  Delete All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-white"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 flex items-center gap-1 rounded-md bg-slate-100 p-1 w-fit">
          <button
            type="button"
            onClick={() => setTab('tasks')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'tasks' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tasks ({projectTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('notes')}
            className={`rounded px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'notes' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Notes ({projectNotesCount})
          </button>
        </div>
      </div>

      {tab === 'tasks' ? (
        <TaskListSection
          tasks={projectTasks}
          searchQuery={searchQuery}
          selectedTaskId={selectedTaskId}
          onSelectTask={onSelectTask}
          defaultProjectId={project.id}
          emptyHeading={`No tasks in ${project.name}`}
          emptyDescription="Capture the first milestone or action item for this project above."
        />
      ) : (
        <NotesStudio projectId={project.id} searchQuery={searchQuery} />
      )}
    </div>
  );
}
