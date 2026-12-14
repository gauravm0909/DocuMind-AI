import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Check,
  FileText,
  GraduationCap,
  HelpCircle,
  Layers,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { documentService } from '@/services/documentService';
import { aiStudyService } from '@/services/aiStudyService';
import { ApiError } from '@/services/apiClient';
import type {
  DocumentItem,
  FlashcardResponse,
  McqResponse,
  StudyMaterialResponse,
  StudyMaterialType,
  SummaryMode,
  SummaryResponse,
} from '@/types';
import { SummaryPanel } from '@/components/study/SummaryPanel';
import { McqQuiz } from '@/components/study/McqQuiz';
import { FlashcardDeck } from '@/components/study/FlashcardDeck';
import { StudyMaterialsPanel } from '@/components/study/StudyMaterialsPanel';
import { ErrorBanner } from '@/components/common/ErrorBanner';
import { EmptyState } from '@/components/common/EmptyState';

type StudyTab = 'summary' | 'mcq' | 'flashcards' | 'materials';

export const StudyModePage: React.FC = () => {
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<StudyTab>('summary');
  const [topic, setTopic] = useState('');
  const [count, setCount] = useState(5);
  const [summaryMode, setSummaryMode] = useState<SummaryMode>('short');
  const [materialType, setMaterialType] = useState<StudyMaterialType>('important_notes');

  const [loadingDocs, setLoadingDocs] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [summaryResult, setSummaryResult] = useState<SummaryResponse | null>(null);
  const [mcqResult, setMcqResult] = useState<McqResponse | null>(null);
  const [flashcardResult, setFlashcardResult] = useState<FlashcardResponse | null>(null);
  const [materialsResult, setMaterialsResult] = useState<StudyMaterialResponse | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const ready = await documentService.listDocuments(undefined, 'ready');
        setDocs(ready);
        if (ready.length > 0) setSelectedDocIds([ready[0].id]);
      } catch (err) {
        setError(err instanceof ApiError ? err.detail : 'Failed to load ready documents.');
      } finally {
        setLoadingDocs(false);
      }
    };
    void load();
  }, []);

  const toggleDoc = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleGenerate = async () => {
    if (selectedDocIds.length === 0) return;
    setGenerating(true);
    setError(null);
    try {
      if (activeTab === 'summary') {
        const res = await aiStudyService.summarize({
          document_ids: selectedDocIds,
          mode: summaryMode,
          chapter_or_topic: topic.trim() || undefined,
        });
        setSummaryResult(res);
      } else if (activeTab === 'mcq') {
        const res = await aiStudyService.generateMcq({
          document_ids: selectedDocIds,
          count,
          topic: topic.trim() || undefined,
        });
        setMcqResult(res);
      } else if (activeTab === 'flashcards') {
        const res = await aiStudyService.generateFlashcards({
          document_ids: selectedDocIds,
          count,
          topic: topic.trim() || undefined,
        });
        setFlashcardResult(res);
      } else {
        const res = await aiStudyService.generateStudyMaterials({
          document_ids: selectedDocIds,
          material_type: materialType,
          topic: topic.trim() || undefined,
          count,
        });
        setMaterialsResult(res);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to generate study material.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 lg:p-8">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          <GraduationCap className="h-7 w-7 text-brand-600" /> Study Mode
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Generate grounded summaries, exam MCQs, flashcards, key definitions, revision notes, and simple concept explanations. Source-supported facts are clearly separated from AI-enriched study aids.
        </p>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {loadingDocs ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
        </div>
      ) : docs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Upload a PDF to unlock Study Mode"
          description="Once your PDFs finish indexing, generate quizzes, flashcards, summaries, and revision notes directly from them."
          action={
            <Link
              to="/documents"
              className="rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              Upload PDFs
            </Link>
          }
        />
      ) : (
        <>
          {/* Controls card */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                1. Select Study Sources
              </p>
              <div className="flex flex-wrap gap-2">
                {docs.map((doc) => {
                  const active = selectedDocIds.includes(doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => toggleDoc(doc.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                        active
                          ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                          : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {active ? <Check className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
                      <span className="max-w-[180px] truncate">{doc.filename}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              {[
                { id: 'summary', label: 'Summarization', icon: BookOpen },
                { id: 'mcq', label: 'MCQ Quiz', icon: HelpCircle },
                { id: 'flashcards', label: 'Flashcards', icon: Layers },
                { id: 'materials', label: 'Q&A, Notes & Definitions', icon: Sparkles },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id as StudyTab)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    activeTab === id
                      ? 'bg-brand-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" /> {label}
                </button>
              ))}
            </div>

            <div className="grid gap-3 md:grid-cols-4">
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Chapter or Topic Focus (optional)
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Chapter 3, Self-Attention, Memory Management..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              {activeTab === 'summary' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Summary Style
                  </label>
                  <select
                    value={summaryMode}
                    onChange={(e) => setSummaryMode(e.target.value as SummaryMode)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="short">Short Summary</option>
                    <option value="detailed">Detailed Summary</option>
                    <option value="chapter_wise">Chapter-wise Summary</option>
                    <option value="important_points">Important Points</option>
                  </select>
                </div>
              )}

              {activeTab === 'materials' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Material Type
                  </label>
                  <select
                    value={materialType}
                    onChange={(e) => setMaterialType(e.target.value as StudyMaterialType)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="important_notes">Important Revision Notes</option>
                    <option value="key_definitions">Key Definitions</option>
                    <option value="short_answer">Short-Answer Questions</option>
                    <option value="long_answer">Long-Answer Exam Questions</option>
                    <option value="simple_explanation">Explain Difficult Concepts Simply</option>
                  </select>
                </div>
              )}

              {activeTab !== 'summary' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Item Count
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={count}
                    onChange={(e) => setCount(Math.min(15, Math.max(1, Number(e.target.value) || 5)))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              )}

              <div className="flex items-end">
                <button
                  type="button"
                  disabled={generating || selectedDocIds.length === 0}
                  onClick={() => void handleGenerate()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Generating...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" /> Generate
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Results area */}
          {activeTab === 'summary' && summaryResult && <SummaryPanel summary={summaryResult} />}
          {activeTab === 'mcq' && mcqResult && <McqQuiz data={mcqResult} />}
          {activeTab === 'flashcards' && flashcardResult && <FlashcardDeck data={flashcardResult} />}
          {activeTab === 'materials' && materialsResult && (
            <StudyMaterialsPanel data={materialsResult} />
          )}
        </>
      )}
    </div>
  );
};
