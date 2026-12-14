import React from 'react';
import { BookMarked, CheckCircle2, Sparkles } from 'lucide-react';
import type { SummaryResponse } from '@/types';

interface SummaryPanelProps {
  summary: SummaryResponse;
}

export const SummaryPanel: React.FC<SummaryPanelProps> = ({ summary }) => (
  <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
      <div>
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium capitalize text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
          <BookMarked className="h-3.5 w-3.5" /> {summary.mode.replace('_', ' ')} summary
        </span>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Sources: {summary.document_names.join(', ')} • Provider: {summary.provider_used}
        </p>
      </div>
    </div>

    <div>
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Executive Overview</h3>
      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {summary.overview}
      </p>
    </div>

    {summary.sections.length > 0 && (
      <div className="space-y-3">
        {summary.sections.map((sec, idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
          >
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{sec.title}</h4>
            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {sec.content}
            </p>
            {sec.citations.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {sec.citations.map((c, cIdx) => (
                  <span
                    key={cIdx}
                    className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-brand-700 dark:bg-slate-900 dark:text-brand-300"
                  >
                    {c.document_name} • p. {c.page_number}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    )}

    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" /> Source-Grounded Key Points
        </p>
        <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-slate-700 dark:text-slate-300">
          {summary.source_grounded_points.map((pt, idx) => (
            <li key={idx}>{pt}</li>
          ))}
        </ul>
      </div>

      {summary.ai_enriched_takeaways.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            <Sparkles className="h-3.5 w-3.5" /> AI-Generated Study Takeaways
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-slate-700 dark:text-slate-300">
            {summary.ai_enriched_takeaways.map((pt, idx) => (
              <li key={idx}>{pt}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  </div>
);
