import { useMemo, useState } from 'react';
import { AlertCircle, Search, X } from 'lucide-react';
import { AssistantView } from './components/AssistantView';
import { BackupSettingsModal } from './components/BackupSettingsModal';
import { DocumentsAnalyzerView } from './components/DocumentsAnalyzerView';
import { FocusLogView } from './components/FocusLogView';
import { NewTaskModal } from './components/NewTaskModal';
import { NotesStudio } from './components/NotesStudio';
import { ProjectDetailView } from './components/ProjectDetailView';
import { SemanticSearchModal } from './components/SemanticSearchModal';
import { Sidebar } from './components/Sidebar';
import { TaskInspectorDrawer } from './components/TaskInspectorDrawer';
import { TaskListSection } from './components/TaskListSection';
import { TodayView } from './components/TodayView';
import { TopBar } from './components/TopBar';
import { WorkspaceProvider, useWorkspace } from './store/workspaceStore';
import { ActiveRoute } from './types/workspace';

function WorkspaceShell() {
  const { data, storageError, clearStorageError, lastSavedAt } = useWorkspace();
  const [route, setRoute] = useState<ActiveRoute>({ kind: 'today' });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [smartSearchOpen, setSmartSearchOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeProject = useMemo(() => {
    if (route.kind !== 'project') return null;
    return data.projects.find((p) => p.id === route.projectId) ?? null;
  }, [route, data.projects]);

  const selectedTask = useMemo(
    () => (selectedTaskId ? data.tasks.find((t) => t.id === selectedTaskId) ?? null : null),
    [selectedTaskId, data.tasks]
  );

  const breadcrumb = useMemo(() => {
    if (route.kind === 'today') return ['Workspace', 'Today'];
    if (route.kind === 'tasks') return ['Workspace', 'All Tasks'];
    if (route.kind === 'notes') return ['Workspace', 'Notes'];
    if (route.kind === 'focus') return ['Workspace', 'Focus Log'];
    if (route.kind === 'documents') return ['Workspace', 'Documents'];
    if (route.kind === 'assistant') return ['Workspace', 'Assistant'];
    if (route.kind === 'project') {
      return ['Workspace', 'Projects', activeProject?.name ?? 'Project'];
    }
    return ['Workspace'];
  }, [route, activeProject]);

  function handleNavigate(next: ActiveRoute) {
    setRoute(next);
    if (
      next.kind === 'notes' ||
      next.kind === 'focus' ||
      next.kind === 'documents' ||
      next.kind === 'assistant'
    ) {
      setSelectedTaskId(null);
    }
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-white text-slate-900">
      <Sidebar
        route={route}
        onNavigate={handleNavigate}
        onOpenBackup={() => setBackupOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          breadcrumb={breadcrumb}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenSmartSearch={() => setSmartSearchOpen(true)}
          onOpenNewTask={() => setNewTaskOpen(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          lastSavedAt={lastSavedAt}
        />

        {storageError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 border-b border-red-200 bg-red-50 px-6 py-2.5 text-xs text-red-800"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{storageError}</span>
            </div>
            <button
              type="button"
              onClick={clearStorageError}
              aria-label="Dismiss storage notice"
              className="rounded p-1 hover:bg-red-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
            <div className="mx-auto max-w-[1040px]">
              <div className="relative mb-5 sm:hidden">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter tasks & notes..."
                  aria-label="Filter tasks and notes"
                  className="h-10 w-full rounded-md border border-slate-200 bg-slate-50/70 pl-8 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:bg-white focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear filter"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {route.kind === 'today' && (
                <TodayView
                  searchQuery={searchQuery}
                  selectedTaskId={selectedTaskId}
                  onSelectTask={(id) => setSelectedTaskId(id)}
                />
              )}

              {route.kind === 'tasks' && (
                <div className="space-y-6">
                  <div className="border-b border-slate-200 pb-6">
                    <h1 className="font-editorial text-3xl font-medium tracking-tight text-slate-900">
                      All Tasks
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                      Every task across projects and unassigned inbox items.
                    </p>
                  </div>

                  <TaskListSection
                    tasks={data.tasks}
                    searchQuery={searchQuery}
                    selectedTaskId={selectedTaskId}
                    onSelectTask={(id) => setSelectedTaskId(id)}
                    emptyHeading="No tasks in your workspace"
                    emptyDescription="Create your first task above or load a sample project to get started."
                    showSampleSeedAction={true}
                  />
                </div>
              )}

              {route.kind === 'notes' && (
                <div className="space-y-6">
                  <div className="border-b border-slate-200 pb-6">
                    <h1 className="font-editorial text-3xl font-medium tracking-tight text-slate-900">
                      Notes
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                      Long-form project briefs, outlines, and reference notes saved locally.
                    </p>
                  </div>

                  <NotesStudio searchQuery={searchQuery} requestedNoteId={selectedNoteId} />
                </div>
              )}

              {route.kind === 'focus' && <FocusLogView searchQuery={searchQuery} />}

              {route.kind === 'documents' && <DocumentsAnalyzerView />}

              {route.kind === 'assistant' && <AssistantView />}

              {route.kind === 'project' &&
                (activeProject ? (
                  <ProjectDetailView
                    project={activeProject}
                    searchQuery={searchQuery}
                    selectedTaskId={selectedTaskId}
                    onSelectTask={(id) => setSelectedTaskId(id)}
                    onDeleted={() => setRoute({ kind: 'today' })}
                  />
                ) : (
                  <div className="rounded-md border border-slate-200 bg-slate-50/50 p-8 text-center">
                    <h1 className="font-editorial text-xl font-medium text-slate-900">
                      Project not found
                    </h1>
                    <p className="mt-1.5 text-sm text-slate-500">
                      This project may have been deleted or moved.
                    </p>
                    <button
                      type="button"
                      onClick={() => setRoute({ kind: 'today' })}
                      className="mt-4 h-9 rounded-md bg-blue-700 px-4 text-xs font-medium text-white hover:bg-blue-800"
                    >
                      Return to Today
                    </button>
                  </div>
                ))}
            </div>
          </main>

          <TaskInspectorDrawer
            task={selectedTask}
            onClose={() => setSelectedTaskId(null)}
          />
        </div>
      </div>

      <NewTaskModal
        open={newTaskOpen}
        onClose={() => setNewTaskOpen(false)}
        defaultProjectId={route.kind === 'project' ? route.projectId : null}
        defaultToday={route.kind === 'today'}
        onCreated={(taskId) => setSelectedTaskId(taskId)}
      />

      <SemanticSearchModal
        open={smartSearchOpen}
        onClose={() => setSmartSearchOpen(false)}
        onSelectMatch={(match) => {
          if (match.kind === 'task') {
            setRoute({ kind: 'tasks' });
            setSelectedTaskId(match.id);
          } else {
            setRoute({ kind: 'notes' });
            setSelectedTaskId(null);
            setSelectedNoteId(match.id);
          }
        }}
      />

      <BackupSettingsModal
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <WorkspaceProvider>
      <WorkspaceShell />
    </WorkspaceProvider>
  );
}
