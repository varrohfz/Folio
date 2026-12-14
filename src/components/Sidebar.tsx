import React, { useState } from 'react';
import {
  CheckSquare,
  Clock,
  Download,
  FileSearch,
  FileText,
  Folder,
  MessageSquare,
  Plus,
  Sun,
  X,
} from 'lucide-react';
import { useWorkspace } from '../store/workspaceStore';
import { ActiveRoute } from '../types/workspace';

interface SidebarProps {
  route: ActiveRoute;
  onNavigate: (route: ActiveRoute) => void;
  onOpenBackup: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  route,
  onNavigate,
  onOpenBackup,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { data, createProject } = useWorkspace();
  const [addingProject, setAddingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');

  const activeProjects = data.projects.filter((p) => !p.archived);
  const todayCount = data.tasks.filter((t) => t.isToday && t.status !== 'done').length;
  const openTasksCount = data.tasks.filter((t) => t.status !== 'done').length;
  const notesCount = data.notes.length;
  const sessionsCount = data.focusSessions.length;

  function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newProjectName.trim();
    if (!trimmed) return;
    const created = createProject(trimmed);
    setNewProjectName('');
    setAddingProject(false);
    onNavigate({ kind: 'project', projectId: created.id });
    onCloseMobile();
  }

  function selectRoute(next: ActiveRoute) {
    onNavigate(next);
    onCloseMobile();
  }

  const navItems: Array<{
    key: ActiveRoute['kind'];
    label: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    { key: 'today', label: 'Today', icon: <Sun className="h-4 w-4" />, count: todayCount },
    { key: 'tasks', label: 'All Tasks', icon: <CheckSquare className="h-4 w-4" />, count: openTasksCount },
    { key: 'notes', label: 'Notes', icon: <FileText className="h-4 w-4" />, count: notesCount },
    { key: 'focus', label: 'Focus Log', icon: <Clock className="h-4 w-4" />, count: sessionsCount },
  ];

  const toolItems: Array<{
    key: ActiveRoute['kind'];
    label: string;
    icon: React.ReactNode;
  }> = [
    { key: 'documents', label: 'Documents', icon: <FileSearch className="h-4 w-4" /> },
    { key: 'assistant', label: 'Assistant', icon: <MessageSquare className="h-4 w-4" /> },
  ];

  const sidebarContent = (
    <div className="flex h-full w-64 flex-col border-r border-slate-200 bg-slate-50/90 text-slate-900">
      <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
        <button
          type="button"
          onClick={() => selectRoute({ kind: 'today' })}
          className="font-editorial text-xl font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded-sm"
        >
          Folio
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/60 hover:text-slate-900 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <nav aria-label="Workspace views" className="space-y-0.5">
          {navItems.map((item) => {
            const active = route.kind === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => selectRoute({ kind: item.key } as ActiveRoute)}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                  active
                    ? 'bg-white font-medium text-blue-700 shadow-xs ring-1 ring-slate-200/80'
                    : 'text-slate-600 hover:bg-slate-200/50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <span className={active ? 'text-blue-700' : 'text-slate-400'}>{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className="font-mono text-xs tabular-nums text-slate-400">{item.count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-6">
          <p className="mb-1.5 px-3 text-xs font-medium text-slate-500">Tools</p>
          <nav aria-label="Workspace tools" className="space-y-0.5">
            {toolItems.map((item) => {
              const active = route.kind === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => selectRoute({ kind: item.key } as ActiveRoute)}
                  className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                    active
                      ? 'bg-white font-medium text-blue-700 shadow-xs ring-1 ring-slate-200/80'
                      : 'text-slate-600 hover:bg-slate-200/50 hover:text-slate-900'
                  }`}
                >
                  <span className={active ? 'text-blue-700' : 'text-slate-400'}>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between px-3">
            <span className="text-xs font-medium text-slate-500">Projects</span>
            <button
              type="button"
              onClick={() => setAddingProject((v) => !v)}
              aria-label="New project"
              className="flex h-7 items-center gap-1 rounded px-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New</span>
            </button>
          </div>

          {addingProject && (
            <form onSubmit={handleCreateProject} className="mb-2 px-1">
              <div className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 focus-within:border-blue-700 focus-within:ring-1 focus-within:ring-blue-700">
                <input
                  type="text"
                  autoFocus
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="Project title..."
                  maxLength={120}
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded bg-blue-700 px-2 py-1 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          {activeProjects.length === 0 ? (
            <p className="px-3 py-2 text-xs text-slate-400">No projects yet.</p>
          ) : (
            <ul className="space-y-0.5">
              {activeProjects.map((project) => {
                const active = route.kind === 'project' && route.projectId === project.id;
                const openCount = data.tasks.filter(
                  (t) => t.projectId === project.id && t.status !== 'done'
                ).length;
                return (
                  <li key={project.id}>
                    <button
                      type="button"
                      onClick={() => selectRoute({ kind: 'project', projectId: project.id })}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${
                        active
                          ? 'bg-white font-medium text-blue-700 shadow-xs ring-1 ring-slate-200/80'
                          : 'text-slate-600 hover:bg-slate-200/50 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Folder
                          className={`h-4 w-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-400'}`}
                        />
                        <span className="truncate">{project.name}</span>
                      </span>
                      <span className="font-mono text-xs tabular-nums text-slate-400 shrink-0">
                        {openCount}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="border-t border-slate-200 p-3">
        <button
          type="button"
          onClick={() => {
            onOpenBackup();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-between rounded-md px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700"
        >
          <span className="flex items-center gap-2">
            <Download className="h-3.5 w-3.5 text-slate-400" />
            <span>Backup & Settings</span>
          </span>
          <span className="font-mono text-[11px] text-slate-400">Local</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:shrink-0">{sidebarContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/25 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
