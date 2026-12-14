import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { createSampleWorkspaceData } from '../data/sampleWorkspace';
import {
  FocusSession,
  Note,
  Project,
  Subtask,
  Task,
  TaskPriority,
  TaskStatus,
  WorkspaceData,
  WorkspaceSettings,
} from '../types/workspace';

const STORAGE_KEY = 'folio.v1';

export const DEFAULT_WORKSPACE_DATA: WorkspaceData = {
  version: 1,
  projects: [],
  tasks: [],
  notes: [],
  focusSessions: [],
  settings: {
    dailyFocusGoalMinutes: 120,
    defaultTimerMinutes: 25,
  },
};

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateAndSanitizeWorkspaceData(raw: unknown): WorkspaceData | null {
  if (!isRecord(raw)) return null;

  const projectsRaw = Array.isArray(raw.projects) ? raw.projects : [];
  const tasksRaw = Array.isArray(raw.tasks) ? raw.tasks : [];
  const notesRaw = Array.isArray(raw.notes) ? raw.notes : [];
  const sessionsRaw = Array.isArray(raw.focusSessions) ? raw.focusSessions : [];
  const settingsRaw = isRecord(raw.settings) ? raw.settings : {};

  const nowIso = new Date().toISOString();

  const projects: Project[] = projectsRaw
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.id === 'string' && typeof item.name === 'string')
    .map((item) => ({
      id: String(item.id),
      name: String(item.name).trim().slice(0, 120) || 'Untitled Project',
      summary: typeof item.summary === 'string' ? item.summary.slice(0, 400) : '',
      archived: Boolean(item.archived),
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : nowIso,
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : nowIso,
    }));

  const projectIds = new Set(projects.map((p) => p.id));

  const tasks: Task[] = tasksRaw
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.id === 'string' && typeof item.title === 'string')
    .map((item) => {
      const status: TaskStatus =
        item.status === 'done' || item.status === 'in_progress' || item.status === 'todo'
          ? item.status
          : 'todo';
      const priority: TaskPriority =
        item.priority === 'low' || item.priority === 'medium' || item.priority === 'high'
          ? item.priority
          : 'medium';
      const subtasksRaw = Array.isArray(item.subtasks) ? item.subtasks : [];
      const subtasks: Subtask[] = subtasksRaw
        .filter((s): s is Record<string, unknown> => isRecord(s) && typeof s.id === 'string' && typeof s.title === 'string')
        .slice(0, 20)
        .map((s) => ({
          id: String(s.id),
          title: String(s.title).trim().slice(0, 160),
          done: Boolean(s.done),
        }))
        .filter((s) => s.title.length > 0);

      const rawProjectId = typeof item.projectId === 'string' && projectIds.has(item.projectId) ? item.projectId : null;

      return {
        id: String(item.id),
        projectId: rawProjectId,
        title: String(item.title).trim().slice(0, 200) || 'Untitled Task',
        notes: typeof item.notes === 'string' ? item.notes.slice(0, 5000) : '',
        status,
        priority,
        dueDate: typeof item.dueDate === 'string' && item.dueDate.length > 0 ? item.dueDate.slice(0, 20) : null,
        estimateMinutes:
          typeof item.estimateMinutes === 'number' && Number.isFinite(item.estimateMinutes) && item.estimateMinutes > 0
            ? Math.min(480, Math.round(item.estimateMinutes))
            : null,
        isToday: Boolean(item.isToday),
        subtasks,
        completedAt:
          typeof item.completedAt === 'string'
            ? item.completedAt
            : status === 'done' && typeof item.updatedAt === 'string'
            ? item.updatedAt
            : null,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : nowIso,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : nowIso,
      };
    });

  const taskIds = new Set(tasks.map((t) => t.id));

  const notes: Note[] = notesRaw
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.id === 'string')
    .map((item) => ({
      id: String(item.id),
      projectId: typeof item.projectId === 'string' && projectIds.has(item.projectId) ? item.projectId : null,
      title: typeof item.title === 'string' ? item.title.slice(0, 200) : 'Untitled Note',
      content: typeof item.content === 'string' ? item.content.slice(0, 30000) : '',
      pinned: Boolean(item.pinned),
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : nowIso,
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : nowIso,
    }));

  const focusSessions: FocusSession[] = sessionsRaw
    .filter((item): item is Record<string, unknown> => isRecord(item) && typeof item.id === 'string')
    .map((item) => ({
      id: String(item.id),
      projectId: typeof item.projectId === 'string' && projectIds.has(item.projectId) ? item.projectId : null,
      taskId: typeof item.taskId === 'string' && taskIds.has(item.taskId) ? item.taskId : null,
      label: typeof item.label === 'string' && item.label.trim() ? item.label.trim().slice(0, 200) : 'Focus Session',
      durationMinutes:
        typeof item.durationMinutes === 'number' && Number.isFinite(item.durationMinutes) && item.durationMinutes > 0
          ? Math.min(240, Math.round(item.durationMinutes))
          : 25,
      completedAt: typeof item.completedAt === 'string' ? item.completedAt : nowIso,
    }));

  const dailyFocusGoalMinutes =
    typeof settingsRaw.dailyFocusGoalMinutes === 'number' &&
    Number.isFinite(settingsRaw.dailyFocusGoalMinutes) &&
    settingsRaw.dailyFocusGoalMinutes >= 15 &&
    settingsRaw.dailyFocusGoalMinutes <= 600
      ? Math.round(settingsRaw.dailyFocusGoalMinutes)
      : 120;

  const defaultTimerMinutes =
    typeof settingsRaw.defaultTimerMinutes === 'number' &&
    Number.isFinite(settingsRaw.defaultTimerMinutes) &&
    settingsRaw.defaultTimerMinutes >= 5 &&
    settingsRaw.defaultTimerMinutes <= 180
      ? Math.round(settingsRaw.defaultTimerMinutes)
      : 25;

  return {
    version: 1,
    projects,
    tasks,
    notes,
    focusSessions,
    settings: {
      dailyFocusGoalMinutes,
      defaultTimerMinutes,
    },
  };
}

function loadInitialWorkspace(): WorkspaceData {
  if (typeof window === 'undefined') return DEFAULT_WORKSPACE_DATA;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WORKSPACE_DATA;
    const parsed: unknown = JSON.parse(raw);
    return validateAndSanitizeWorkspaceData(parsed) ?? DEFAULT_WORKSPACE_DATA;
  } catch {
    return DEFAULT_WORKSPACE_DATA;
  }
}

export interface CreateTaskInput {
  title: string;
  projectId?: string | null;
  priority?: TaskPriority;
  status?: TaskStatus;
  dueDate?: string | null;
  estimateMinutes?: number | null;
  isToday?: boolean;
  notes?: string;
}

export interface WorkspaceContextValue {
  data: WorkspaceData;
  storageError: string | null;
  lastSavedAt: string | null;
  clearStorageError: () => void;
  createProject: (name: string, summary?: string) => Project;
  updateProject: (id: string, patch: Partial<Pick<Project, 'name' | 'summary' | 'archived'>>) => void;
  deleteProject: (id: string, mode: 'unassign' | 'delete_items') => void;
  createTask: (input: CreateTaskInput) => Task;
  updateTask: (id: string, patch: Partial<Omit<Task, 'id' | 'createdAt'>>) => void;
  toggleTaskDone: (id: string) => void;
  deleteTask: (id: string) => void;
  addSubtask: (taskId: string, title: string) => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  deleteSubtask: (taskId: string, subtaskId: string) => void;
  createNote: (input?: Partial<Pick<Note, 'title' | 'content' | 'projectId' | 'pinned'>>) => Note;
  updateNote: (id: string, patch: Partial<Pick<Note, 'title' | 'content' | 'projectId' | 'pinned'>>) => void;
  deleteNote: (id: string) => void;
  logFocusSession: (input: {
    label: string;
    durationMinutes: number;
    projectId?: string | null;
    taskId?: string | null;
  }) => FocusSession;
  deleteFocusSession: (id: string) => void;
  updateSettings: (patch: Partial<WorkspaceSettings>) => void;
  loadSampleWorkspace: () => void;
  importWorkspaceData: (data: WorkspaceData) => void;
  resetWorkspaceData: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<WorkspaceData>(() => loadInitialWorkspace());
  const [storageError, setStorageError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      setStorageError(null);
      setLastSavedAt(new Date().toISOString());
    } catch {
      setStorageError(
        'Browser storage is full or unavailable. Export a JSON backup to prevent losing recent changes.'
      );
    }
  }, [data]);

  const clearStorageError = useCallback(() => setStorageError(null), []);

  const createProject = useCallback((name: string, summary = ''): Project => {
    const now = new Date().toISOString();
    const project: Project = {
      id: createId('proj'),
      name: name.trim().slice(0, 120) || 'Untitled Project',
      summary: summary.trim().slice(0, 400),
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    setData((prev) => ({
      ...prev,
      projects: [project, ...prev.projects],
    }));
    return project;
  }, []);

  const updateProject = useCallback(
    (id: string, patch: Partial<Pick<Project, 'name' | 'summary' | 'archived'>>) => {
      const now = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === id
            ? {
                ...p,
                ...patch,
                name: patch.name !== undefined ? patch.name.slice(0, 120) : p.name,
                summary: patch.summary !== undefined ? patch.summary.slice(0, 400) : p.summary,
                updatedAt: now,
              }
            : p
        ),
      }));
    },
    []
  );

  const deleteProject = useCallback((id: string, mode: 'unassign' | 'delete_items') => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => p.id !== id),
      tasks:
        mode === 'delete_items'
          ? prev.tasks.filter((t) => t.projectId !== id)
          : prev.tasks.map((t) => (t.projectId === id ? { ...t, projectId: null, updatedAt: now } : t)),
      notes:
        mode === 'delete_items'
          ? prev.notes.filter((n) => n.projectId !== id)
          : prev.notes.map((n) => (n.projectId === id ? { ...n, projectId: null, updatedAt: now } : n)),
      focusSessions: prev.focusSessions.map((s) => (s.projectId === id ? { ...s, projectId: null } : s)),
    }));
  }, []);

  const createTask = useCallback((input: CreateTaskInput): Task => {
    const now = new Date().toISOString();
    const status = input.status ?? 'todo';
    const task: Task = {
      id: createId('task'),
      projectId: input.projectId ?? null,
      title: input.title.trim().slice(0, 200) || 'Untitled Task',
      notes: input.notes?.slice(0, 5000) ?? '',
      status,
      priority: input.priority ?? 'medium',
      dueDate: input.dueDate ?? null,
      estimateMinutes: input.estimateMinutes ?? null,
      isToday: input.isToday ?? false,
      subtasks: [],
      completedAt: status === 'done' ? now : null,
      createdAt: now,
      updatedAt: now,
    };
    setData((prev) => ({
      ...prev,
      tasks: [task, ...prev.tasks],
    }));
    return task;
  }, []);

  const updateTask = useCallback((id: string, patch: Partial<Omit<Task, 'id' | 'createdAt'>>) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== id) return t;
        const nextStatus = patch.status ?? t.status;
        const nextCompletedAt =
          patch.completedAt !== undefined
            ? patch.completedAt
            : patch.status !== undefined
            ? nextStatus === 'done'
              ? t.completedAt || now
              : null
            : t.completedAt ?? null;
        return {
          ...t,
          ...patch,
          title: patch.title !== undefined ? patch.title.slice(0, 200) : t.title,
          notes: patch.notes !== undefined ? patch.notes.slice(0, 5000) : t.notes,
          completedAt: nextCompletedAt,
          updatedAt: now,
        };
      }),
    }));
  }, []);

  const toggleTaskDone = useCallback((id: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              status: t.status === 'done' ? 'todo' : 'done',
              completedAt: t.status === 'done' ? null : now,
              updatedAt: now,
            }
          : t
      ),
    }));
  }, []);

  const deleteTask = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
      focusSessions: prev.focusSessions.map((s) => (s.taskId === id ? { ...s, taskId: null } : s)),
    }));
  }, []);

  const addSubtask = useCallback((taskId: string, title: string) => {
    const trimmed = title.trim().slice(0, 160);
    if (!trimmed) return;
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId || t.subtasks.length >= 20) return t;
        return {
          ...t,
          subtasks: [...t.subtasks, { id: createId('sub'), title: trimmed, done: false }],
          updatedAt: now,
        };
      }),
    }));
  }, []);

  const toggleSubtask = useCallback((taskId: string, subtaskId: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((s) => (s.id === subtaskId ? { ...s, done: !s.done } : s)),
              updatedAt: now,
            }
          : t
      ),
    }));
  }, []);

  const deleteSubtask = useCallback((taskId: string, subtaskId: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.filter((s) => s.id !== subtaskId),
              updatedAt: now,
            }
          : t
      ),
    }));
  }, []);

  const createNote = useCallback(
    (input?: Partial<Pick<Note, 'title' | 'content' | 'projectId' | 'pinned'>>): Note => {
      const now = new Date().toISOString();
      const note: Note = {
        id: createId('note'),
        projectId: input?.projectId ?? null,
        title: input?.title?.slice(0, 200) || 'Untitled Note',
        content: input?.content?.slice(0, 30000) || '',
        pinned: Boolean(input?.pinned),
        createdAt: now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        notes: [note, ...prev.notes],
      }));
      return note;
    },
    []
  );

  const updateNote = useCallback(
    (id: string, patch: Partial<Pick<Note, 'title' | 'content' | 'projectId' | 'pinned'>>) => {
      const now = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === id
            ? {
                ...n,
                ...patch,
                title: patch.title !== undefined ? patch.title.slice(0, 200) : n.title,
                content: patch.content !== undefined ? patch.content.slice(0, 30000) : n.content,
                updatedAt: now,
              }
            : n
        ),
      }));
    },
    []
  );

  const deleteNote = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== id),
    }));
  }, []);

  const logFocusSession = useCallback(
    (input: {
      label: string;
      durationMinutes: number;
      projectId?: string | null;
      taskId?: string | null;
    }): FocusSession => {
      const session: FocusSession = {
        id: createId('sess'),
        projectId: input.projectId ?? null,
        taskId: input.taskId ?? null,
        label: input.label.trim().slice(0, 200) || 'Focus Session',
        durationMinutes: Math.max(1, Math.min(240, Math.round(input.durationMinutes))),
        completedAt: new Date().toISOString(),
      };
      setData((prev) => ({
        ...prev,
        focusSessions: [session, ...prev.focusSessions],
      }));
      return session;
    },
    []
  );

  const deleteFocusSession = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      focusSessions: prev.focusSessions.filter((s) => s.id !== id),
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<WorkspaceSettings>) => {
    setData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  }, []);

  const loadSampleWorkspace = useCallback(() => {
    setData(createSampleWorkspaceData());
  }, []);

  const importWorkspaceData = useCallback((imported: WorkspaceData) => {
    setData(imported);
  }, []);

  const resetWorkspaceData = useCallback(() => {
    setData(DEFAULT_WORKSPACE_DATA);
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{
        data,
        storageError,
        lastSavedAt,
        clearStorageError,
        createProject,
        updateProject,
        deleteProject,
        createTask,
        updateTask,
        toggleTaskDone,
        deleteTask,
        addSubtask,
        toggleSubtask,
        deleteSubtask,
        createNote,
        updateNote,
        deleteNote,
        logFocusSession,
        deleteFocusSession,
        updateSettings,
        loadSampleWorkspace,
        importWorkspaceData,
        resetWorkspaceData,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
