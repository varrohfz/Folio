export type TaskStatus = 'todo' | 'in_progress' | 'done';

export type TaskPriority = 'low' | 'medium' | 'high';

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Project {
  id: string;
  name: string;
  summary: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  projectId: string | null;
  title: string;
  notes: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  estimateMinutes: number | null;
  isToday: boolean;
  subtasks: Subtask[];
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Note {
  id: string;
  projectId: string | null;
  title: string;
  content: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FocusSession {
  id: string;
  projectId: string | null;
  taskId: string | null;
  label: string;
  durationMinutes: number;
  completedAt: string;
}

export interface WorkspaceSettings {
  dailyFocusGoalMinutes: number;
  defaultTimerMinutes: number;
}

export interface WorkspaceData {
  version: 1;
  projects: Project[];
  tasks: Task[];
  notes: Note[];
  focusSessions: FocusSession[];
  settings: WorkspaceSettings;
}

export type ActiveRoute =
  | { kind: 'today' }
  | { kind: 'tasks' }
  | { kind: 'notes' }
  | { kind: 'focus' }
  | { kind: 'documents' }
  | { kind: 'assistant' }
  | { kind: 'project'; projectId: string };

export interface TaskDecisionResult {
  taskId: string;
  priority: TaskPriority;
  priorityConfidence: number;
  suggestToday: boolean;
  todayProbability: number;
  clarityScore: number;
  clarityMax: number;
  clarityLabel: string;
}
