import React from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import type { StudyMaterialResponse } from '@/types';

interface StudyMaterialsPanelProps {
  data: StudyMaterialResponse;
}

export const StudyMaterialsPanel: React.FC<StudyMaterialsPanelProps> = ({ data }) => (
  <div className="space-y-4">
    {data.items.map((item, idx) => (
      <div
        key={idx}
        className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          {idx + 1}. {item.title}
        </h3>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          {item.answer_or_notes}
        </p>

        {item.source_grounded_facts.length > 0 && (
          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" /> Source-Supported Facts
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-slate-700 dark:text-slate-300">
              {item.source_grounded_facts.map((fact, fIdx) => (
                <li key={fIdx}>{fact}</li>
              ))}
            </ul>
          </div>
        )}

        {item.ai_enriched_elaboration && (
          <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
            <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              <Sparkles className="h-3.5 w-3.5" /> AI-Generated Study Elaboration
            </p>
            <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
              {item.ai_enriched_elaboration}
            </p>
          </div>
        )}

        {item.citations.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {item.citations.map((c, cIdx) => (
              <span
                key={cIdx}
                className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              >
                {c.document_name} • p. {c.page_number}
              </span>
            ))}
          </div>
        )}
      </div>
    ))}
  </div>
);
