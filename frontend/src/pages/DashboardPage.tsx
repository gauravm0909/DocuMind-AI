import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  MessageSquare,
  Plus,
  Upload,
} from 'lucide-react';
import { settingsService } from '@/services/settingsService';
import { ApiError } from '@/services/apiClient';
import type { DashboardStats, DocumentStatus } from '@/types';
import { ActivityChart } from '@/components/dashboard/ActivityChart';
import { CardSkeleton, LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { ErrorBanner } from '@/components/common/ErrorBanner';
import { EmptyState } from '@/components/common/EmptyState';

function statusPill(status: DocumentStatus): string {
  switch (status) {
    case 'ready':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300';
    case 'processing':
    case 'pending':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300';
    case 'failed':
      return 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300';
  }
}

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await settingsService.getDashboardStats();
      setStats(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Knowledge Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Overview of your indexed PDFs, vector pipeline status, and recent AI conversations.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/documents"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Upload className="h-4 w-4" />
            <span>Upload PDF</span>
          </Link>
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            <span>New Chat</span>
          </Link>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadStats} />}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : stats ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span className="text-xs font-medium uppercase tracking-wider">Uploaded PDFs</span>
                <FileText className="h-4 w-4 text-brand-500" />
              </div>
              <div className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {stats.total_documents}
              </div>
              <div className="mt-2 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {stats.ready_documents} ready
                </span>
                {stats.processing_documents > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                    <Clock className="h-3.5 w-3.5" /> {stats.processing_documents} processing
                  </span>
                )}
                {stats.failed_documents > 0 && (
                  <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                    <AlertTriangle className="h-3.5 w-3.5" /> {stats.failed_documents} failed
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span className="text-xs font-medium uppercase tracking-wider">Conversations</span>
                <MessageSquare className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {stats.total_conversations}
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {stats.total_messages} total messages exchanged
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span className="text-xs font-medium uppercase tracking-wider">Pages Indexed</span>
                <Layers className="h-4 w-4 text-indigo-500" />
              </div>
              <div className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {stats.total_pages_indexed}
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Page-anchored semantic chunks
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span className="text-xs font-medium uppercase tracking-wider">Pipeline Health</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              </div>
              <div className="mt-3 text-2xl font-bold text-slate-900 dark:text-white">
                {stats.failed_documents === 0 ? 'Healthy' : `${stats.failed_documents} Attention`}
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {stats.processing_documents > 0
                  ? `${stats.processing_documents} document(s) currently indexing`
                  : 'All ingestion jobs settled'}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    7-Day Upload &amp; Chat Activity
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Daily PDF ingestion and grounded Q&amp;A volume
                  </p>
                </div>
              </div>
              <ActivityChart data={stats.activity_series} />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Processing Status
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Current document pipeline breakdown
              </p>
              <div className="mt-5 space-y-3">
                {[
                  { label: 'Ready for RAG', value: stats.ready_documents, color: 'bg-emerald-500' },
                  { label: 'Queued / Processing', value: stats.processing_documents, color: 'bg-amber-500' },
                  { label: 'Failed Extraction', value: stats.failed_documents, color: 'bg-rose-500' },
                ].map((item) => {
                  const pct =
                    stats.total_documents > 0
                      ? Math.round((item.value / stats.total_documents) * 100)
                      : 0;
                  return (
                    <div key={item.label}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">{item.label}</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {item.value} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className={`h-full rounded-full ${item.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Recently Uploaded PDFs
                </h2>
                <Link
                  to="/documents"
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-500 dark:text-brand-400"
                >
                  View all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {stats.recent_documents.length === 0 ? (
                <EmptyState
                  icon={FileText}
                  title="No PDFs uploaded yet"
                  description="Upload your textbooks, research papers, or reports to start asking grounded questions."
                  action={
                    <Link
                      to="/documents"
                      className="rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                    >
                      Upload first PDF
                    </Link>
                  }
                />
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {stats.recent_documents.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {doc.filename}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {doc.page_count} pages • {new Date(doc.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${statusPill(
                            doc.status
                          )}`}
                        >
                          {doc.status}
                        </span>
                        {doc.status === 'ready' && (
                          <button
                            type="button"
                            onClick={() => navigate(`/chat?doc=${doc.id}`)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            Ask AI
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Recent Chat Activity
                </h2>
                <Link
                  to="/history"
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-500 dark:text-brand-400"
                >
                  All history <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              {stats.recent_conversations.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No conversations yet"
                  description="Select one or more processed PDFs and start a multi-turn Q&A session."
                  action={
                    <Link
                      to="/chat"
                      className="rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                    >
                      Start a conversation
                    </Link>
                  }
                />
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {stats.recent_conversations.map((conv) => (
                    <li key={conv.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => navigate(`/chat/${conv.id}`)}
                          className="truncate text-left text-sm font-medium text-slate-900 hover:text-brand-600 dark:text-slate-100 dark:hover:text-brand-400"
                        >
                          {conv.title}
                        </button>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {conv.message_count} messages • {conv.document_ids.length} PDF(s) •{' '}
                          {new Date(conv.updated_at).toLocaleDateString()}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(`/chat/${conv.id}`)}
                        className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Resume
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      ) : (
        <LoadingSkeleton lines={5} />
      )}
    </div>
  );
};
