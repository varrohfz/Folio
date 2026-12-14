import { Menu, Plus, Search, Sparkles, X } from 'lucide-react';
import { formatSavedTime } from '../utils/formatters';

interface TopBarProps {
  breadcrumb: string[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenSmartSearch: () => void;
  onOpenNewTask: () => void;
  onOpenMobileMenu: () => void;
  lastSavedAt: string | null;
}

export function TopBar({
  breadcrumb,
  searchQuery,
  onSearchChange,
  onOpenSmartSearch,
  onOpenNewTask,
  onOpenMobileMenu,
  lastSavedAt,
}: TopBarProps) {
  const savedLabel = formatSavedTime(lastSavedAt);

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex h-10 w-10 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden shrink-0"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
          {breadcrumb.map((segment, index) => {
            const isLast = index === breadcrumb.length - 1;
            return (
              <span key={`${segment}-${index}`} className="flex min-w-0 items-center gap-2">
                {index > 0 && (
                  <span aria-hidden="true" className="text-slate-300">
                    /
                  </span>
                )}
                <span
                  className={`truncate ${
                    isLast ? 'font-medium text-slate-900' : 'text-slate-500'
                  }`}
                >
                  {segment}
                </span>
              </span>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {savedLabel && (
          <span className="hidden xl:inline-block font-mono text-xs tabular-nums text-slate-400 whitespace-nowrap">
            Saved {savedLabel}
          </span>
        )}

        <div className="relative hidden sm:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter tasks & notes..."
            aria-label="Filter tasks and notes"
            className="h-9 w-48 md:w-56 rounded-md border border-slate-200 bg-slate-50/70 pl-8 pr-8 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-700"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenSmartSearch}
          className="inline-flex h-10 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Sparkles className="h-3.5 w-3.5 text-blue-700" />
          <span className="hidden md:inline">Smart Search</span>
        </button>

        <button
          type="button"
          onClick={onOpenNewTask}
          className="inline-flex h-10 items-center gap-1.5 rounded-md bg-blue-700 px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
        >
          <Plus className="h-4 w-4" />
          <span>New Task</span>
        </button>
      </div>
    </header>
  );
}
