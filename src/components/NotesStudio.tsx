import { useEffect, useMemo, useState } from 'react';
import { Pin, Plus, Trash2 } from 'lucide-react';
import { useWorkspace } from '../store/workspaceStore';
import { countWords, formatDateTimeShort, formatSavedTime } from '../utils/formatters';

interface NotesStudioProps {
  projectId?: string | null;
  searchQuery: string;
  requestedNoteId?: string | null;
}

export function NotesStudio({
  projectId = null,
  searchQuery,
  requestedNoteId = null,
}: NotesStudioProps) {
  const { data, createNote, updateNote, deleteNote, loadSampleWorkspace } = useWorkspace();

  const scopedNotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = data.notes.filter((note) => {
      if (projectId && note.projectId !== projectId) return false;
      if (query) {
        const haystack = `${note.title} ${note.content}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [data.notes, projectId, searchQuery]);

  const [activeNoteId, setActiveNoteId] = useState<string | null>(
    requestedNoteId ?? scopedNotes[0]?.id ?? null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (requestedNoteId && scopedNotes.some((n) => n.id === requestedNoteId)) {
      setActiveNoteId(requestedNoteId);
    }
  }, [requestedNoteId, scopedNotes]);

  useEffect(() => {
    if (scopedNotes.length === 0) {
      setActiveNoteId(null);
      return;
    }
    if (!activeNoteId || !scopedNotes.some((n) => n.id === activeNoteId)) {
      setActiveNoteId(scopedNotes[0].id);
    }
  }, [scopedNotes, activeNoteId]);

  const activeNote = scopedNotes.find((n) => n.id === activeNoteId) ?? null;
  const projectMap = useMemo(
    () => new Map(data.projects.map((p) => [p.id, p])),
    [data.projects]
  );

  function handleCreateNote() {
    const created = createNote({
      title: 'Untitled Note',
      content: '',
      projectId,
    });
    setActiveNoteId(created.id);
    setConfirmDeleteId(null);
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="lg:col-span-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">
            {scopedNotes.length} {scopedNotes.length === 1 ? 'Note' : 'Notes'}
          </span>
          <button
            type="button"
            onClick={handleCreateNote}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Note</span>
          </button>
        </div>

        {scopedNotes.length === 0 ? (
          <div className="rounded-md border border-slate-200 bg-slate-50/50 p-6 text-center">
            <p className="font-editorial text-base font-medium text-slate-900">No notes yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Draft outlines, meeting notes, or reference checklists.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleCreateNote}
                className="h-9 rounded-md bg-blue-700 px-3.5 text-xs font-medium text-white hover:bg-blue-800"
              >
                Create Note
              </button>
              {data.projects.length === 0 && !projectId && (
                <button
                  type="button"
                  onClick={loadSampleWorkspace}
                  className="h-9 rounded-md border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Load Sample Project
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-md border border-slate-200 bg-white divide-y divide-slate-200/80">
            {scopedNotes.map((note) => {
              const selected = note.id === activeNote?.id;
              const proj = note.projectId ? projectMap.get(note.projectId) : undefined;
              const preview = note.content.trim().slice(0, 88) || 'Empty note';
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => {
                    setActiveNoteId(note.id);
                    setConfirmDeleteId(null);
                  }}
                  className={`block w-full px-4 py-3 text-left transition-colors ${
                    selected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium text-slate-900">
                      {note.title || 'Untitled Note'}
                    </span>
                    {note.pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-blue-700" />}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                    {preview}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-400">
                    {proj && (
                      <>
                        <span className="truncate max-w-[120px] text-slate-500">{proj.name}</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className="font-mono tabular-nums">
                      {formatDateTimeShort(note.updatedAt)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="lg:col-span-8">
        {activeNote ? (
          <div className="flex min-h-[480px] flex-col rounded-md border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
              <div className="flex items-center gap-3">
                {!projectId && (
                  <select
                    aria-label="Note project"
                    value={activeNote.projectId ?? ''}
                    onChange={(e) =>
                      updateNote(activeNote.id, { projectId: e.target.value || null })
                    }
                    className="h-8 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-700 focus:border-blue-700 focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {data.projects
                      .filter((p) => !p.archived || p.id === activeNote.projectId)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                )}

                <span className="font-mono text-xs tabular-nums text-slate-400">
                  {countWords(activeNote.content)} words · Saved {formatSavedTime(activeNote.updatedAt)}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateNote(activeNote.id, { pinned: !activeNote.pinned })}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeNote.pinned
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Pin className="h-3.5 w-3.5" />
                  <span>{activeNote.pinned ? 'Pinned' : 'Pin'}</span>
                </button>

                {confirmDeleteId === activeNote.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteNote(activeNote.id);
                        setConfirmDeleteId(null);
                      }}
                      className="rounded bg-red-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-800"
                    >
                      Delete
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeNote.id)}
                    aria-label="Delete note"
                    className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-1 flex-col px-6 py-6">
              <input
                type="text"
                value={activeNote.title}
                onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
                placeholder="Note title"
                maxLength={200}
                className="font-editorial w-full border-0 bg-transparent p-0 text-2xl font-medium text-slate-900 placeholder:text-slate-300 focus:outline-none"
              />
              <textarea
                value={activeNote.content}
                onChange={(e) => updateNote(activeNote.id, { content: e.target.value })}
                placeholder="Begin writing..."
                maxLength={30000}
                className="mt-4 min-h-[360px] w-full flex-1 resize-none border-0 bg-transparent p-0 text-[15px] leading-relaxed text-slate-700 placeholder:text-slate-300 focus:outline-none"
              />
            </div>
          </div>
        ) : (
          <div className="flex min-h-[360px] items-center justify-center rounded-md border border-slate-200 bg-slate-50/40 p-8 text-center">
            <p className="text-sm text-slate-500">
              Select a note on the left or create a new note to start writing.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
