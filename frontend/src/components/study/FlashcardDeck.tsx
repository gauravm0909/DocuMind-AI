import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCw, Sparkles } from 'lucide-react';
import type { FlashcardResponse } from '@/types';

interface FlashcardDeckProps {
  data: FlashcardResponse;
}

export const FlashcardDeck: React.FC<FlashcardDeckProps> = ({ data }) => {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  if (data.flashcards.length === 0) return null;
  const card = data.flashcards[index];

  const goTo = (nextIdx: number) => {
    setFlipped(false);
    setIndex(nextIdx);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
        <span>
          Card {index + 1} of {data.flashcards.length}
        </span>
        <span>
          {card.citation.document_name} • p. {card.citation.page_number}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        className="flex min-h-[240px] w-full flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-brand-400 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
            {flipped ? 'Answer (Source-Grounded)' : 'Question / Prompt'}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
            <RotateCw className="h-3.5 w-3.5" /> Click to flip
          </span>
        </div>

        <div className="my-4">
          <p className="text-base font-medium leading-relaxed text-slate-900 dark:text-white">
            {flipped ? card.back : card.front}
          </p>
          {!flipped && card.hint && (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Hint: {card.hint}</p>
          )}
          {flipped && card.ai_enriched_tip && (
            <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-amber-50/70 p-2.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                <strong>AI-Generated Memory Tip:</strong> {card.ai_enriched_tip}
              </span>
            </p>
          )}
        </div>

        <p className="text-[11px] text-slate-400">
          Reference excerpt: &ldquo;{card.citation.excerpt.slice(0, 120)}...&rdquo;
        </p>
      </button>

      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => goTo(index - 1)}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <ChevronLeft className="h-4 w-4" /> Previous
        </button>
        <button
          type="button"
          disabled={index >= data.flashcards.length - 1}
          onClick={() => goTo(index + 1)}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          Next <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
