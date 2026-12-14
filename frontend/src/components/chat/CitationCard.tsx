import React from 'react';
import { BookOpenCheck, ExternalLink } from 'lucide-react';
import type { Citation } from '@/types';

interface CitationCardProps {
  citation: Citation;
  index: number;
  onSelect: (citation: Citation) => void;
}

export const CitationCard: React.FC<CitationCardProps> = ({ citation, index, onSelect }) => (
  <button
    type="button"
    onClick={() => onSelect(citation)}
    className="group flex w-full flex-col rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-left transition hover:border-brand-400 hover:bg-brand-50/40 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-brand-500/70 dark:hover:bg-brand-950/30"
  >
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300">
        <BookOpenCheck className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">
          [{index + 1}] {citation.document_name}
        </span>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 shadow-2xs dark:bg-slate-900 dark:text-slate-300">
        p. {citation.page_number}
        <ExternalLink className="h-2.5 w-2.5 opacity-60 group-hover:opacity-100" />
      </span>
    </div>
    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
      &ldquo;{citation.excerpt}&rdquo;
    </p>
  </button>
);
