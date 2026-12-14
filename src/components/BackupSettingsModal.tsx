import React, { useState } from 'react';
import { Download, RotateCcw, Upload, X } from 'lucide-react';
import {
  useWorkspace,
  validateAndSanitizeWorkspaceData,
} from '../store/workspaceStore';
import { WorkspaceData } from '../types/workspace';
import { getLocalDateKey } from '../utils/formatters';

interface BackupSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function BackupSettingsModal({ open, onClose }: BackupSettingsModalProps) {
  const {
    data,
    updateSettings,
    loadSampleWorkspace,
    importWorkspaceData,
    resetWorkspaceData,
  } = useWorkspace();

  const [pendingImport, setPendingImport] = useState<WorkspaceData | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  if (!open) return null;

  function handleExport() {
    const payload = JSON.stringify(data, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `folio-backup-${getLocalDateKey()}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setStatusNote('Backup file downloaded.');
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setImportError(null);
    setPendingImport(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed: unknown = JSON.parse(String(reader.result));
        const validated = validateAndSanitizeWorkspaceData(parsed);
        if (!validated) {
          setImportError('The selected file does not match the Folio backup format.');
          return;
        }
        setPendingImport(validated);
      } catch {
        setImportError('Could not read JSON from the selected file.');
      }
    };
    reader.readAsText(file);
  }

  function confirmImport() {
    if (!pendingImport) return;
    importWorkspaceData(pendingImport);
    setPendingImport(null);
    setStatusNote('Workspace restored from backup.');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="backup-modal-title" className="font-editorial text-lg font-medium text-slate-900">
            Backup & Workspace Settings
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

        <div className="space-y-6 px-6 py-5">
          {statusNote && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
              {statusNote}
            </div>
          )}

          <div>
            <h3 className="text-xs font-medium text-slate-500">Focus Preferences</h3>
            <div className="mt-2.5 grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="daily-goal-input"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Daily Focus Goal (min)
                </label>
                <input
                  id="daily-goal-input"
                  type="number"
                  min={15}
                  max={600}
                  step={15}
                  value={data.settings.dailyFocusGoalMinutes}
                  onChange={(e) => {
                    const next = Math.max(15, Math.min(600, Number(e.target.value) || 120));
                    updateSettings({ dailyFocusGoalMinutes: next });
                  }}
                  className="h-9 w-full rounded-md border border-slate-200 px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="default-timer-input"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Default Timer (min)
                </label>
                <input
                  id="default-timer-input"
                  type="number"
                  min={5}
                  max={180}
                  step={5}
                  value={data.settings.defaultTimerMinutes}
                  onChange={(e) => {
                    const next = Math.max(5, Math.min(180, Number(e.target.value) || 25));
                    updateSettings({ defaultTimerMinutes: next });
                  }}
                  className="h-9 w-full rounded-md border border-slate-200 px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5">
            <h3 className="text-xs font-medium text-slate-500">Portable JSON Backup</h3>
            <p className="mt-1 text-xs text-slate-500">
              All changes save automatically in this browser. Export a snapshot anytime to move or archive your workspace.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export JSON</span>
              </button>

              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap">
                <Upload className="h-3.5 w-3.5" />
                <span>Import JSON</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            {importError && (
              <p className="mt-2.5 text-xs text-red-700">{importError}</p>
            )}

            {pendingImport && (
              <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-700">
                  Ready to restore{' '}
                  <span className="font-mono tabular-nums font-medium">
                    {pendingImport.projects.length}
                  </span>{' '}
                  projects,{' '}
                  <span className="font-mono tabular-nums font-medium">
                    {pendingImport.tasks.length}
                  </span>{' '}
                  tasks, and{' '}
                  <span className="font-mono tabular-nums font-medium">
                    {pendingImport.notes.length}
                  </span>{' '}
                  notes. This replaces current data.
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={confirmImport}
                    className="rounded bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                  >
                    Confirm Restore
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingImport(null)}
                    className="rounded px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-200/70"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 pt-5">
            <h3 className="text-xs font-medium text-slate-500">Workspace Reset</h3>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  loadSampleWorkspace();
                  setStatusNote('Sample editorial workspace loaded.');
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Load Sample Project</span>
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="h-9 rounded-md px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  Clear All Data
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="h-8 rounded px-2.5 text-xs text-slate-600 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetWorkspaceData();
                      setConfirmReset(false);
                      setStatusNote('Workspace cleared.');
                    }}
                    className="h-8 rounded bg-red-700 px-3 text-xs font-medium text-white hover:bg-red-800"
                  >
                    Confirm Clear
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
