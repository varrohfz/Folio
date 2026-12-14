import React, { useState } from 'react';
import { CheckSquare, FileText, Loader2, Search, X } from 'lucide-react';
import { useWorkspace } from '../store/workspaceStore';

interface SemanticMatch {
  id: string;
  kind: 'task' | 'note';
  title: string;
  score: number;
}

interface SemanticSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectMatch: (match: { id: string; kind: 'task' | 'note' }) => void;
}

export function SemanticSearchModal({
  open,
  onClose,
  onSelectMatch,
}: SemanticSearchModalProps) {
  const { data } = useWorkspace();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<SemanticMatch[] | null>(null);

  if (!open) return null;

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    const items = [
      ...data.tasks.map((t) => ({
        id: t.id,
        kind: 'task' as const,
        title: t.title,
        text: t.notes,
      })),
      ...data.notes.map((n) => ({
        id: n.id,
        kind: 'note' as const,
        title: n.title,
        text: n.content,
      })),
    ];

    if (items.length === 0) {
      setMatches([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/ai/semantic-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed, items }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Semantic search failed.');
      }
      setMatches(payload.matches ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete semantic search.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/30 p-4 pt-16 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="semantic-search-title"
    >
      <div className="w-full max-w-xl rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 id="semantic-search-title" className="font-editorial text-lg font-medium text-slate-900">
              Smart Search & Match
            </h2>
            <p className="text-xs text-slate-500">
              Find related tasks and notes by meaning rather than exact keywords.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close smart search"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSearch} className="border-b border-slate-200 p-4">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Describe what you are looking for..."
                maxLength={300}
                className="h-10 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-700"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="inline-flex h-10 items-center gap-1.5 rounded-md bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 whitespace-nowrap"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{loading ? 'Matching...' : 'Match'}</span>
            </button>
          </div>
        </form>

        <div className="max-h-96 overflow-y-auto p-4">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}

          {matches === null && !error && (
            <p className="py-6 text-center text-xs text-slate-500">
              Enter a concept or question to rank matching tasks and notes across your workspace.
            </p>
          )}

          {matches && matches.length === 0 && !error && (
            <p className="py-6 text-center text-xs text-slate-500">
              No tasks or notes available to match yet.
            </p>
          )}

          {matches && matches.length > 0 && (
            <ul className="divide-y divide-slate-200/80 rounded-md border border-slate-200 bg-white">
              {matches.map((match) => (
                <li key={`${match.kind}-${match.id}`}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMatch({ id: match.id, kind: match.kind });
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {match.kind === 'task' ? (
                        <CheckSquare className="h-4 w-4 shrink-0 text-blue-700" />
                      ) : (
                        <FileText className="h-4 w-4 shrink-0 text-slate-500" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">{match.title}</p>
                        <p className="text-xs capitalize text-slate-500">{match.kind}</p>
                      </div>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-slate-500 shrink-0">
                      {Math.max(0, Math.round(match.score * 100))}% match
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
