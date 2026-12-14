import React, { useState } from 'react';
import { CheckCircle2, Sparkles, XCircle } from 'lucide-react';
import type { McqResponse } from '@/types';

interface McqQuizProps {
  data: McqResponse;
}

export const McqQuiz: React.FC<McqQuizProps> = ({ data }) => {
  const [selected, setSelected] = useState<Record<string, number>>({});

  const answeredCount = Object.keys(selected).length;
  const correctCount = data.questions.filter((q) => selected[q.id] === q.correct_index).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 dark:border-slate-800 dark:bg-slate-900">
        <span className="text-sm font-semibold text-slate-900 dark:text-white">
          Practice Quiz ({data.questions.length} MCQs)
        </span>
        <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
          Score: {correctCount} / {answeredCount || data.questions.length}
        </span>
      </div>

      {data.questions.map((q, qIdx) => {
        const picked = selected[q.id];
        const hasPicked = picked !== undefined;

        return (
          <div
            key={q.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {qIdx + 1}. {q.question}
              </p>
              <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {q.citation.document_name} • p. {q.citation.page_number}
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {q.options.map((opt, optIdx) => {
                const isSelected = picked === optIdx;
                const isRight = q.correct_index === optIdx;

                let style =
                  'border-slate-200 bg-white text-slate-700 hover:border-brand-400 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200';
                if (hasPicked) {
                  if (isRight) {
                    style =
                      'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-200';
                  } else if (isSelected) {
                    style =
                      'border-rose-500 bg-rose-50 text-rose-900 dark:border-rose-500 dark:bg-rose-950/50 dark:text-rose-200';
                  }
                }

                return (
                  <button
                    key={optIdx}
                    type="button"
                    onClick={() => setSelected((prev) => ({ ...prev, [q.id]: optIdx }))}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${style}`}
                  >
                    <span>
                      <strong className="mr-2">{String.fromCharCode(65 + optIdx)}.</strong>
                      {opt}
                    </span>
                    {hasPicked && isRight && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                    {hasPicked && isSelected && !isRight && <XCircle className="h-4 w-4 text-rose-600" />}
                  </button>
                );
              })}
            </div>

            {hasPicked && (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <p className="text-emerald-700 dark:text-emerald-300">
                  <strong>Source-Grounded Evidence (p. {q.citation.page_number}):</strong>{' '}
                  {q.source_supported_explanation}
                </p>
                <p className="flex items-start gap-1 text-amber-700 dark:text-amber-300">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    <strong>AI-Generated Study Note (Distractors &amp; Context):</strong>{' '}
                    {q.ai_enriched_note}
                  </span>
                </p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
