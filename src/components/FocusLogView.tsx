import { useMemo } from 'react';
import { Trash2 } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../store/workspaceStore';
import {
  formatDateTimeShort,
  formatDurationCompact,
  getLocalDateKey,
  isIsoTimestampToday,
} from '../utils/formatters';

interface FocusLogViewProps {
  searchQuery: string;
}

interface DailyProductivityPoint {
  dateKey: string;
  dayLabel: string;
  dateLabel: string;
  focusMinutes: number;
  completedTasks: number;
}

function WeeklyTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: DailyProductivityPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-medium text-slate-900">
        {point.dayLabel} · {point.dateLabel}
      </p>
      <div className="mt-1 space-y-0.5 font-mono tabular-nums">
        <p className="text-blue-700">Focus: {point.focusMinutes}m</p>
        <p className="text-emerald-700">Tasks Done: {point.completedTasks}</p>
      </div>
    </div>
  );
}

export function FocusLogView({ searchQuery }: FocusLogViewProps) {
  const { data, deleteFocusSession } = useWorkspace();

  const projectMap = useMemo(
    () => new Map(data.projects.map((p) => [p.id, p])),
    [data.projects]
  );

  const filteredSessions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return data.focusSessions.filter((session) => {
      if (!query) return true;
      const proj = session.projectId ? projectMap.get(session.projectId)?.name.toLowerCase() ?? '' : '';
      return `${session.label} ${proj}`.toLowerCase().includes(query);
    });
  }, [data.focusSessions, searchQuery, projectMap]);

  const weeklyChartData = useMemo<DailyProductivityPoint[]>(() => {
    const days: DailyProductivityPoint[] = [];
    const byKey = new Map<string, DailyProductivityPoint>();

    for (let offset = -6; offset <= 0; offset++) {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      const dateKey = getLocalDateKey(date);
      const point: DailyProductivityPoint = {
        dateKey,
        dayLabel: date.toLocaleDateString('en-US', { weekday: 'short' }),
        dateLabel: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        focusMinutes: 0,
        completedTasks: 0,
      };
      days.push(point);
      byKey.set(dateKey, point);
    }

    for (const session of data.focusSessions) {
      const parsed = new Date(session.completedAt);
      if (Number.isNaN(parsed.getTime())) continue;
      const key = getLocalDateKey(parsed);
      const bucket = byKey.get(key);
      if (bucket) {
        bucket.focusMinutes += session.durationMinutes;
      }
    }

    for (const task of data.tasks) {
      if (task.status !== 'done') continue;
      const timestamp = task.completedAt || task.updatedAt;
      const parsed = new Date(timestamp);
      if (Number.isNaN(parsed.getTime())) continue;
      const key = getLocalDateKey(parsed);
      const bucket = byKey.get(key);
      if (bucket) {
        bucket.completedTasks += 1;
      }
    }

    return days;
  }, [data.focusSessions, data.tasks]);

  const weeklyFocusMinutes = useMemo(
    () => weeklyChartData.reduce((sum, d) => sum + d.focusMinutes, 0),
    [weeklyChartData]
  );

  const weeklyCompletedTasks = useMemo(
    () => weeklyChartData.reduce((sum, d) => sum + d.completedTasks, 0),
    [weeklyChartData]
  );

  const todayMinutes = useMemo(
    () =>
      data.focusSessions
        .filter((s) => isIsoTimestampToday(s.completedAt))
        .reduce((sum, s) => sum + s.durationMinutes, 0),
    [data.focusSessions]
  );

  const totalMinutes = useMemo(
    () => data.focusSessions.reduce((sum, s) => sum + s.durationMinutes, 0),
    [data.focusSessions]
  );

  const completedTasksCount = useMemo(
    () => data.tasks.filter((t) => t.status === 'done').length,
    [data.tasks]
  );

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="font-editorial text-3xl font-medium tracking-tight text-slate-900">
          Focus Log
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Weekly output summary and chronological record of timed work sessions.
        </p>
      </div>

      <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-md border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <p className="text-xs text-slate-500">Today&apos;s Focus</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-slate-900">
            {formatDurationCompact(todayMinutes)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Total Logged</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-slate-900">
            {formatDurationCompact(totalMinutes)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Sessions</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-slate-900">
            {data.focusSessions.length}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Tasks Completed</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-slate-900">
            {completedTasksCount}
          </p>
        </div>
      </div>

      <section
        aria-label="Weekly productivity summary"
        className="rounded-md border border-slate-200 bg-white p-5"
      >
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 className="font-editorial text-lg font-medium text-slate-900">
              Weekly Productivity Summary
            </h2>
            <p className="text-xs text-slate-500">
              Trailing 7 days · Focus minutes and completed tasks per day
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-blue-700" aria-hidden="true" />
              <span>Focus Minutes</span>
              <span className="font-mono tabular-nums text-slate-900">
                ({formatDurationCompact(weeklyFocusMinutes)})
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" aria-hidden="true" />
              <span>Completed Tasks</span>
              <span className="font-mono tabular-nums text-slate-900">
                ({weeklyCompletedTasks})
              </span>
            </span>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={weeklyChartData}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            >
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="dayLabel"
                tick={{ fontSize: 12, fill: '#64748B', fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
              />
              <YAxis
                yAxisId="minutes"
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={false}
                tickLine={false}
                unit="m"
              />
              <YAxis
                yAxisId="tasks"
                orientation="right"
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#16A34A', fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<WeeklyTooltip />} cursor={{ fill: '#F8FAFC' }} />
              <Bar
                yAxisId="minutes"
                dataKey="focusMinutes"
                name="Focus Minutes"
                fill="#1D4ED8"
                radius={[3, 3, 0, 0]}
                maxBarSize={36}
              />
              <Line
                yAxisId="tasks"
                type="monotone"
                dataKey="completedTasks"
                name="Completed Tasks"
                stroke="#16A34A"
                strokeWidth={2}
                dot={{ r: 4, fill: '#16A34A', strokeWidth: 2, stroke: '#FFFFFF' }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {filteredSessions.length === 0 ? (
        <div className="rounded-md border border-slate-200 bg-slate-50/50 px-6 py-12 text-center">
          <h2 className="font-editorial text-lg font-medium text-slate-900">
            {data.focusSessions.length === 0 ? 'No focus sessions recorded yet' : 'No matching sessions'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            {data.focusSessions.length === 0
              ? 'Start the Pomodoro Focus Timer in the Today view to build a persistent record of deep work blocks.'
              : 'Try clearing your search filter to view all logged sessions.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-4 py-2.5">Session</th>
                <th className="px-4 py-2.5">Project</th>
                <th className="px-4 py-2.5 text-right">Duration</th>
                <th className="px-4 py-2.5 text-right">Completed</th>
                <th className="w-12 px-3 py-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {filteredSessions.map((session) => {
                const proj = session.projectId ? projectMap.get(session.projectId) : undefined;
                return (
                  <tr key={session.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-medium text-slate-900">{session.label}</td>
                    <td className="px-4 py-3 text-slate-500">{proj?.name ?? '—'}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-700">
                      {formatDurationCompact(session.durationMinutes)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDateTimeShort(session.completedAt)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => deleteFocusSession(session.id)}
                        aria-label={`Remove session ${session.label}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
