import React, { useState } from 'react';
import { Check, FileUp, Loader2, Plus } from 'lucide-react';
import { useWorkspace } from '../store/workspaceStore';
import { TaskPriority } from '../types/workspace';

interface ExtractedTask {
  title: string;
  priority: TaskPriority;
  estimateMinutes: number;
}

interface DocumentAnalysisResult {
  fileName: string;
  summary: string;
  answer: string;
  keyPoints: string[];
  extractedTasks: ExtractedTask[];
}

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
};

function resolveMimeType(file: File): string {
  if (file.type && Object.values(MIME_BY_EXTENSION).includes(file.type)) {
    return file.type;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXTENSION[ext] || file.type || '';
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export function DocumentsAnalyzerView() {
  const { data, createTask, createNote } = useWorkspace();
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    mimeType: string;
    base64Data: string;
  } | null>(null);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<DocumentAnalysisResult | null>(null);

  const [targetProjectId, setTargetProjectId] = useState<string>('');
  const [selectedTaskIndices, setSelectedTaskIndices] = useState<number[]>([]);
  const [importedFeedback, setImportedFeedback] = useState<string | null>(null);

  const activeProjects = data.projects.filter((p) => !p.archived);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    setImportedFeedback(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const mimeType = resolveMimeType(file);
    if (!Object.values(MIME_BY_EXTENSION).includes(mimeType)) {
      setError(
        'Please select a PDF (.pdf), Word (.docx), Excel (.xlsx), PowerPoint (.pptx), or plain text file.'
      );
      return;
    }
    if (file.size > 18 * 1024 * 1024) {
      setError('File exceeds the 18 MB upload limit.');
      return;
    }

    try {
      const base64Data = await readFileAsBase64(file);
      setSelectedFile({ name: file.name, mimeType, base64Data });
      setAnalysis(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read file.');
    }
  }

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) return;

    setLoading(true);
    setError(null);
    setImportedFeedback(null);

    try {
      const response = await fetch('/api/ai/analyze-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: selectedFile.name,
          mimeType: selectedFile.mimeType,
          base64Data: selectedFile.base64Data,
          question: question.trim(),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Document analysis failed.');
      }
      setAnalysis(payload);
      setSelectedTaskIndices(
        Array.isArray(payload.extractedTasks)
          ? payload.extractedTasks.map((_: unknown, idx: number) => idx)
          : []
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze document.');
    } finally {
      setLoading(false);
    }
  }

  function toggleTaskIndex(idx: number) {
    setSelectedTaskIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  }

  function handleImportTasks() {
    if (!analysis) return;
    const chosen = analysis.extractedTasks.filter((_, idx) => selectedTaskIndices.includes(idx));
    if (chosen.length === 0) return;

    for (const item of chosen) {
      createTask({
        title: item.title,
        priority: item.priority,
        estimateMinutes: item.estimateMinutes,
        projectId: targetProjectId || null,
        notes: `Extracted from ${analysis.fileName}`,
      });
    }
    setImportedFeedback(`Added ${chosen.length} tasks to your workspace.`);
  }

  function handleSaveSummaryToNotes() {
    if (!analysis) return;
    const bullets = analysis.keyPoints.map((pt) => `- ${pt}`).join('\n');
    const content = `${analysis.summary}\n\n${
      analysis.answer ? `Question Focus:\n${analysis.answer}\n\n` : ''
    }Key Points:\n${bullets}`;

    createNote({
      title: `Brief: ${analysis.fileName}`,
      content,
      projectId: targetProjectId || null,
    });
    setImportedFeedback('Saved summary to Notes.');
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-6">
        <h1 className="font-editorial text-3xl font-medium tracking-tight text-slate-900">
          Document Analysis
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Upload a PDF, Word, Excel, or PowerPoint file to extract summaries, grounded answers, and actionable tasks.
        </p>
      </div>

      <form
        onSubmit={handleAnalyze}
        className="space-y-4 rounded-md border border-slate-200 bg-slate-50/60 p-5"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-slate-900">
              {selectedFile ? selectedFile.name : 'Choose a file to analyze'}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Supports .pdf, .docx, .xlsx, .pptx, .txt, .md, and .csv up to 18 MB
            </p>
          </div>

          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0">
            <FileUp className="h-4 w-4 text-slate-500" />
            <span>{selectedFile ? 'Change File' : 'Upload File'}</span>
            <input
              type="file"
              accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv"
              onChange={handleFileSelect}
              className="sr-only"
            />
          </label>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Optional question (e.g., Extract deliverable deadlines and action owners)"
            maxLength={1000}
            className="h-10 flex-1 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!selectedFile || loading}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-blue-700 px-5 text-sm font-medium text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 whitespace-nowrap"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{loading ? 'Analyzing...' : 'Analyze File'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
        >
          {error}
        </div>
      )}

      {importedFeedback && (
        <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <Check className="h-4 w-4" />
          <span>{importedFeedback}</span>
        </div>
      )}

      {analysis && (
        <div className="space-y-6 rounded-md border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="font-editorial text-xl font-medium text-slate-900">
                {analysis.fileName}
              </h2>
              <p className="text-xs text-slate-500">Grounded analysis output</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Target project for imported items"
                value={targetProjectId}
                onChange={(e) => setTargetProjectId(e.target.value)}
                className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-700 focus:outline-none"
              >
                <option value="">No Project</option>
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleSaveSummaryToNotes}
                className="inline-flex h-9 items-center rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Save to Notes
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-slate-500">Summary</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                  {analysis.summary}
                </p>
              </div>

              {analysis.answer && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500">Answer</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                    {analysis.answer}
                  </p>
                </div>
              )}

              {analysis.keyPoints.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500">Key Points</h3>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
                    {analysis.keyPoints.map((pt, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-500">
                  Extracted Action Items ({analysis.extractedTasks.length})
                </h3>
                {analysis.extractedTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={handleImportTasks}
                    disabled={selectedTaskIndices.length === 0}
                    className="inline-flex h-8 items-center gap-1 rounded bg-blue-700 px-3 text-xs font-medium text-white hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-400 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Selected ({selectedTaskIndices.length})</span>
                  </button>
                )}
              </div>

              {analysis.extractedTasks.length === 0 ? (
                <p className="rounded-md border border-slate-200 bg-slate-50/50 p-4 text-xs text-slate-500">
                  No specific action items were identified in this document.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 rounded-md border border-slate-200">
                  {analysis.extractedTasks.map((item, idx) => {
                    const checked = selectedTaskIndices.includes(idx);
                    return (
                      <li key={idx} className="p-3">
                        <label className="flex cursor-pointer items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleTaskIndex(idx)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-slate-900">{item.title}</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              <span className="capitalize">{item.priority}</span> ·{' '}
                              <span className="font-mono tabular-nums">
                                {item.estimateMinutes}m
                              </span>
                            </p>
                          </div>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
