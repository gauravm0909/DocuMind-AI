import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Check,
  FileText,
  Loader2,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  Send,
} from 'lucide-react';
import { documentService } from '@/services/documentService';
import { chatService } from '@/services/chatService';
import { ApiError } from '@/services/apiClient';
import type { ChatMessage, Citation, DocumentItem } from '@/types';
import { MessageBubble } from '@/components/chat/MessageBubble';
import { SuggestedQuestions } from '@/components/chat/SuggestedQuestions';
import { PdfViewer } from '@/components/pdf/PdfViewer';
import { ErrorBanner } from '@/components/common/ErrorBanner';
import { EmptyState } from '@/components/common/EmptyState';

const STARTER_PROMPTS = [
  'Summarize the main concepts covered in these documents.',
  'List the key definitions and formulas with page references.',
  'What are the core conclusions or takeaways?',
];

export const ChatWorkspacePage: React.FC = () => {
  const { conversationId: routeConvId } = useParams<{ conversationId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [readyDocs, setReadyDocs] = useState<DocumentItem[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(routeConvId || null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loadingInit, setLoadingInit] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Split PDF viewer state
  const [showViewer, setShowViewer] = useState(false);
  const [activePdf, setActivePdf] = useState<{
    documentId: string;
    documentName: string;
    page: number;
    highlight?: string;
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoadingInit(true);
    setError(null);
    try {
      const docs = await documentService.listDocuments(undefined, 'ready');
      setReadyDocs(docs);

      if (routeConvId) {
        const detail = await chatService.getConversation(routeConvId);
        setConversationId(detail.id);
        setMessages(detail.messages);
        setSelectedDocIds(
          detail.document_ids.filter((id) => docs.some((d) => d.id === id))
        );
      } else {
        setConversationId(null);
        setMessages([]);
        const preselect = searchParams.get('doc');
        if (preselect && docs.some((d) => d.id === preselect)) {
          setSelectedDocIds([preselect]);
        } else if (docs.length > 0) {
          setSelectedDocIds([docs[0].id]);
        } else {
          setSelectedDocIds([]);
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load chat workspace.');
    } finally {
      setLoadingInit(false);
    }
  }, [routeConvId, searchParams]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const toggleDoc = (docId: string) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleOpenCitation = (citation: Citation) => {
    setActivePdf({
      documentId: citation.document_id,
      documentName: citation.document_name,
      page: citation.page_number,
      highlight: citation.excerpt,
    });
    setShowViewer(true);
  };

  const handleToggleViewer = () => {
    if (!showViewer && !activePdf && selectedDocIds.length > 0) {
      const firstDoc = readyDocs.find((d) => d.id === selectedDocIds[0]);
      if (firstDoc) {
        setActivePdf({ documentId: firstDoc.id, documentName: firstDoc.filename, page: 1 });
      }
    }
    setShowViewer((v) => !v);
  };

  const sendQuestion = async (questionText: string, regenerateMessageId?: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || selectedDocIds.length === 0 || sending) return;

    setError(null);
    setSending(true);
    if (!regenerateMessageId) {
      setInput('');
    }

    try {
      const res = await chatService.sendMessage({
        message: trimmed,
        conversation_id: conversationId,
        document_ids: selectedDocIds,
        regenerate_from_message_id: regenerateMessageId || null,
      });

      if (!conversationId) {
        setConversationId(res.conversation_id);
        navigate(`/chat/${res.conversation_id}`, { replace: true });
      }

      if (regenerateMessageId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === regenerateMessageId ? res.assistant_message : m))
        );
      } else {
        setMessages((prev) => [...prev, res.user_message, res.assistant_message]);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to generate RAG response.');
    } finally {
      setSending(false);
    }
  };

  const handleRegenerate = (assistantMsgId: string) => {
    const idx = messages.findIndex((m) => m.id === assistantMsgId);
    if (idx <= 0) return;
    // Find preceding user question
    for (let i = idx - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') {
        void sendQuestion(messages[i].content, assistantMsgId);
        break;
      }
    }
  };

  const handleFeedback = async (messageId: string, rating: 'up' | 'down') => {
    try {
      await chatService.submitFeedback(messageId, rating);
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, user_feedback: rating } : m))
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Could not save feedback.');
    }
  };

  const latestSuggestions = useMemo(() => {
    const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
    if (lastAssistant?.suggested_questions?.length) {
      return lastAssistant.suggested_questions;
    }
    return messages.length === 0 ? STARTER_PROMPTS : [];
  }, [messages]);

  if (loadingInit) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Top document scope bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Active PDFs ({selectedDocIds.length}):
          </span>
          {readyDocs.length === 0 ? (
            <Link
              to="/documents"
              className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400"
            >
              Upload a PDF to begin chatting
            </Link>
          ) : (
            readyDocs.map((doc) => {
              const active = selectedDocIds.includes(doc.id);
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => toggleDoc(doc.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active
                      ? 'border-brand-500 bg-brand-50 text-brand-700 dark:border-brand-500/70 dark:bg-brand-950/60 dark:text-brand-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {active ? <Check className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
                  <span className="max-w-[160px] truncate">{doc.filename}</span>
                </button>
              );
            })
          )}
        </div>

        <button
          type="button"
          disabled={readyDocs.length === 0}
          onClick={handleToggleViewer}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          {showViewer ? (
            <>
              <PanelRightClose className="h-4 w-4" /> Hide PDF
            </>
          ) : (
            <>
              <PanelRightOpen className="h-4 w-4" /> View PDF
            </>
          )}
        </button>
      </div>

      {/* Main split container */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Chat pane */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto p-5 lg:px-8">
            {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

            {readyDocs.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No ready PDFs available"
                description="Upload and process at least one PDF document before starting a grounded conversation."
                action={
                  <Link
                    to="/documents"
                    className="rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    Go to My Documents
                  </Link>
                }
              />
            ) : messages.length === 0 ? (
              <EmptyState
                icon={MessageSquare}
                title="Ask anything about your selected PDFs"
                description="DocuMind retrieves relevant passages across one or multiple selected PDFs and answers with page-level citations."
              />
            ) : (
              messages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  onSelectCitation={handleOpenCitation}
                  onRegenerate={msg.role === 'assistant' ? handleRegenerate : undefined}
                  onFeedback={msg.role === 'assistant' ? handleFeedback : undefined}
                />
              ))
            )}

            {sending && (
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
                <span>Searching vector embeddings and synthesizing cited response...</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input composer */}
          <div className="space-y-3 border-t border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
            <SuggestedQuestions
              questions={latestSuggestions}
              onPick={(q) => void sendQuestion(q)}
              disabled={sending || selectedDocIds.length === 0}
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQuestion(input);
              }}
              className="flex items-end gap-3"
            >
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendQuestion(input);
                  }
                }}
                disabled={selectedDocIds.length === 0 || sending}
                placeholder={
                  selectedDocIds.length === 0
                    ? 'Select at least one PDF above to ask questions...'
                    : 'Ask a question grounded in your selected PDFs (Enter to send, Shift+Enter for newline)...'
                }
                className="flex-1 resize-none rounded-2xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
              />
              <button
                type="submit"
                disabled={!input.trim() || selectedDocIds.length === 0 || sending}
                aria-label="Send message"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white transition hover:bg-brand-700 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>

        {/* Right PDF Viewer pane */}
        {showViewer && activePdf && (
          <div className="hidden w-[44%] min-w-[360px] border-l border-slate-200 md:block dark:border-slate-800">
            <PdfViewer
              documentId={activePdf.documentId}
              documentName={activePdf.documentName}
              initialPage={activePdf.page}
              highlightText={activePdf.highlight}
            />
          </div>
        )}
      </div>
    </div>
  );
};
