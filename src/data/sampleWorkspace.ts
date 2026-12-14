import { WorkspaceData } from '../types/workspace';

function offsetDateIso(daysOffset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysOffset);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function offsetTimestampIso(daysOffset: number, hour = 14): string {
  const date = new Date();
  date.setDate(date.getDate() + daysOffset);
  date.setHours(hour, 15, 0, 0);
  return date.toISOString();
}

export function createSampleWorkspaceData(): WorkspaceData {
  const now = new Date();
  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
  const yesterday = offsetTimestampIso(-1, 16);
  const twoDaysAgo = offsetTimestampIso(-2, 11);
  const threeDaysAgo = offsetTimestampIso(-3, 15);
  const fourDaysAgo = offsetTimestampIso(-4, 10);
  const nowIso = now.toISOString();

  const pEditorialId = 'proj_editorial_issue';
  const pResearchId = 'proj_design_systems';

  return {
    version: 1,
    settings: {
      dailyFocusGoalMinutes: 120,
      defaultTimerMinutes: 25,
    },
    projects: [
      {
        id: pEditorialId,
        name: 'Winter Monograph',
        summary: 'Quarterly print and web essay series covering craft, architecture, and independent publishing.',
        archived: false,
        createdAt: fourDaysAgo,
        updatedAt: nowIso,
      },
      {
        id: pResearchId,
        name: 'Studio Operations',
        summary: 'Workflow refinements, client handoff templates, and annual archiving checklist.',
        archived: false,
        createdAt: fourDaysAgo,
        updatedAt: yesterday,
      },
    ],
    tasks: [
      {
        id: 'task_outline_essay',
        projectId: pEditorialId,
        title: 'Finalize lead essay structure and section transitions',
        notes: 'Keep the opening argument crisp under 450 words before introducing the three case studies.',
        status: 'in_progress',
        priority: 'high',
        dueDate: offsetDateIso(0),
        estimateMinutes: 45,
        isToday: true,
        subtasks: [
          { id: 'sub_1', title: 'Trim introduction to three paragraphs', done: true },
          { id: 'sub_2', title: 'Verify pull-quote attributions', done: false },
          { id: 'sub_3', title: 'Add closing synthesis note', done: false },
        ],
        completedAt: null,
        createdAt: threeDaysAgo,
        updatedAt: nowIso,
      },
      {
        id: 'task_fact_check',
        projectId: pEditorialId,
        title: 'Fact-check publication dates and studio citations',
        notes: 'Cross-reference primary interviews and confirm spelling of all contributor names.',
        status: 'todo',
        priority: 'medium',
        dueDate: offsetDateIso(2),
        estimateMinutes: 30,
        isToday: true,
        subtasks: [],
        completedAt: null,
        createdAt: twoDaysAgo,
        updatedAt: yesterday,
      },
      {
        id: 'task_typography_proof',
        projectId: pEditorialId,
        title: 'Review print proof margins and caption line lengths',
        notes: 'Target 58–66 characters per caption column on spread pages.',
        status: 'done',
        priority: 'medium',
        dueDate: offsetDateIso(-1),
        estimateMinutes: 25,
        isToday: false,
        subtasks: [
          { id: 'sub_4', title: 'Check footnote baseline alignment', done: true },
        ],
        completedAt: yesterday,
        createdAt: threeDaysAgo,
        updatedAt: yesterday,
      },
      {
        id: 'task_interview_transcripts',
        projectId: pEditorialId,
        title: 'Clean up architect interview transcripts for print pull-quotes',
        notes: 'Verify technical terms and preserve conversational cadence.',
        status: 'done',
        priority: 'medium',
        dueDate: offsetDateIso(-2),
        estimateMinutes: 50,
        isToday: false,
        subtasks: [],
        completedAt: twoDaysAgo,
        createdAt: fourDaysAgo,
        updatedAt: twoDaysAgo,
      },
      {
        id: 'task_handoff_template',
        projectId: pResearchId,
        title: 'Update client onboarding brief and timeline table',
        notes: 'Simplify milestone dates into weekly checkpoints instead of daily deliverables.',
        status: 'todo',
        priority: 'high',
        dueDate: offsetDateIso(1),
        estimateMinutes: 40,
        isToday: true,
        subtasks: [],
        completedAt: null,
        createdAt: yesterday,
        updatedAt: yesterday,
      },
      {
        id: 'task_archive_assets',
        projectId: pResearchId,
        title: 'Organize Q4 photography exports into dated archive folders',
        notes: 'Keep high-resolution masters separate from web deliverables.',
        status: 'todo',
        priority: 'low',
        dueDate: offsetDateIso(5),
        estimateMinutes: 20,
        isToday: false,
        subtasks: [],
        completedAt: null,
        createdAt: yesterday,
        updatedAt: yesterday,
      },
    ],
    notes: [
      {
        id: 'note_editorial_voice',
        projectId: pEditorialId,
        title: 'Editorial Style & Tone Reference',
        content:
          'Write with restraint and precision. Prefer active verbs, concrete measurements, and clear structural transitions over ornamental adjectives.\n\nChecklist before publication:\n- Does every section open with a clear thesis?\n- Are dates, names, and figures verified against primary sources?\n- Can any paragraph be cut by twenty percent without losing meaning?',
        pinned: true,
        createdAt: yesterday,
        updatedAt: nowIso,
      },
      {
        id: 'note_weekly_review',
        projectId: pResearchId,
        title: 'Friday Studio Review Prompts',
        content:
          '1. Which unfinished task created the most friction this week?\n2. What commitments can be deferred cleanly to next month?\n3. Confirm next Monday morning focus block is scheduled.',
        pinned: false,
        createdAt: yesterday,
        updatedAt: yesterday,
      },
    ],
    focusSessions: [
      {
        id: 'sess_1',
        projectId: pEditorialId,
        taskId: 'task_outline_essay',
        label: 'Lead essay structural edit',
        durationMinutes: 25,
        completedAt: twoHoursAgo,
      },
      {
        id: 'sess_2',
        projectId: pEditorialId,
        taskId: 'task_typography_proof',
        label: 'Spread margin & footnote review',
        durationMinutes: 50,
        completedAt: yesterday,
      },
      {
        id: 'sess_3',
        projectId: pEditorialId,
        taskId: 'task_interview_transcripts',
        label: 'Transcript editing & quote selection',
        durationMinutes: 50,
        completedAt: twoDaysAgo,
      },
      {
        id: 'sess_4',
        projectId: pResearchId,
        taskId: null,
        label: 'Quarterly workflow planning',
        durationMinutes: 25,
        completedAt: fourDaysAgo,
      },
    ],
  };
}
