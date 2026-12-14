import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { History, MessageSquare, Search, Trash2 } from 'lucide-react';
import { chatService } from '@/services/chatService';
import { ApiError } from '@/services/apiClient';
import type { ConversationSummary } from '@/types';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { ErrorBanner } from '@/components/common/ErrorBanner';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';

export const ChatHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [toDelete, setToDelete] = useState<ConversationSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadConversations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await chatService.listConversations();
      setConversations(items);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load chat history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const handleConfirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await chatService.deleteConversation(toDelete.id);
      setConversations((prev) => prev.filter((c) => c.id !== toDelete.id));
      setToDelete(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to delete conversation.');
    } finally {
      setDeleting(false);
    }
  };

  const filtered = conversations.filter((c) =>
    c.title.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 lg:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Chat History
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Revisit previous multi-turn Q&amp;A threads and jump back into cited PDF pages.
          </p>
        </div>
        <Link
          to="/chat"
          className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          New Chat
        </Link>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search conversation titles..."
          className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      </div>

      {loading ? (
        <LoadingSkeleton lines={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={History}
          title="No conversations yet"
          description="Your multi-turn PDF Q&A sessions will appear here automatically."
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
        <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {filtered.map((conv) => (
            <div
              key={conv.id}
              className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
            >
              <button
                type="button"
                onClick={() => navigate(`/chat/${conv.id}`)}
                className="flex min-w-0 flex-1 items-start gap-3 text-left"
              >
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                  <MessageSquare className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {conv.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {conv.message_count} message(s) • {conv.document_ids.length} PDF(s) • Updated{' '}
                    {new Date(conv.updated_at).toLocaleString()}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setToDelete(conv)}
                aria-label={`Delete ${conv.title}`}
                className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(toDelete)}
        title="Delete conversation"
        description={`Delete "${toDelete?.title}" and all its messages and citations?`}
        confirmLabel="Delete"
        isDestructive
        isLoading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
};
