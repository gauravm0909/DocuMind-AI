import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Search, Sparkles, X } from 'lucide-react';
import { documentService } from '@/services/documentService';
import { ApiError } from '@/services/apiClient';
import type { DocumentItem, DocumentSearchResult } from '@/types';
import { DropzoneUpload } from '@/components/documents/DropzoneUpload';
import { DocumentTable } from '@/components/documents/DocumentTable';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { ErrorBanner } from '@/components/common/ErrorBanner';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { PdfViewer } from '@/components/pdf/PdfViewer';

export const DocumentsPage: React.FC = () => {
  const navigate = useNavigate();

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [filterQuery, setFilterQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Semantic search across document contents
  const [semanticQuery, setSemanticQuery] = useState('');
  const [searchingSemantic, setSearchingSemantic] = useState(false);
  const [semanticResults, setSemanticResults] = useState<DocumentSearchResult[] | null>(null);

  // Delete & Preview modals
  const [docToDelete, setDocToDelete] = useState<DocumentItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ id: string; name: string; page: number; highlight?: string } | null>(
    null
  );

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await documentService.listDocuments(filterQuery, statusFilter);
      setDocuments(items);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to load documents.');
    } finally {
      setLoading(false);
    }
  }, [filterQuery, statusFilter]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  const handleUpload = async (files: File[]) => {
    setUploading(true);
    setError(null);
    try {
      await documentService.uploadDocuments(files);
      await loadDocuments();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Document upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleRename = async (docId: string, nextName: string) => {
    try {
      const updated = await documentService.renameDocument(docId, nextName);
      setDocuments((prev) => prev.map((d) => (d.id === docId ? updated : d)));
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to rename document.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!docToDelete) return;
    setDeleting(true);
    try {
      await documentService.deleteDocument(docToDelete.id);
      setDocuments((prev) => prev.filter((d) => d.id !== docToDelete.id));
      setDocToDelete(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to delete document.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!semanticQuery.trim()) {
      setSemanticResults(null);
      return;
    }
    setSearchingSemantic(true);
    setError(null);
    try {
      const results = await documentService.searchDocuments(semanticQuery.trim());
      setSemanticResults(results);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Semantic search failed.');
    } finally {
      setSearchingSemantic(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 lg:p-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          My Documents
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Upload PDFs, inspect ingestion status, search across document contents, and manage your library.
        </p>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <DropzoneUpload onUpload={handleUpload} isUploading={uploading} />

      {/* Semantic search across all indexed documents */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <form onSubmit={handleSemanticSearch} className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Sparkles className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-brand-500" />
            <input
              type="text"
              value={semanticQuery}
              onChange={(e) => setSemanticQuery(e.target.value)}
              placeholder="Semantic search inside all uploaded PDFs (e.g., attention mechanism, gradient descent)..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={searchingSemantic}
            className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {searchingSemantic ? 'Searching...' : 'Search Content'}
          </button>
          {semanticResults && (
            <button
              type="button"
              onClick={() => {
                setSemanticResults(null);
                setSemanticQuery('');
              }}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Clear
            </button>
          )}
        </form>

        {semanticResults && (
          <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {semanticResults.length} Semantic Match(es)
            </p>
            {semanticResults.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No matching passages met the relevance threshold.
              </p>
            ) : (
              <div className="grid gap-2.5 md:grid-cols-2">
                {semanticResults.map((hit, idx) => (
                  <button
                    key={`${hit.document_id}-${hit.chunk_index}-${idx}`}
                    type="button"
                    onClick={() =>
                      setPreviewDoc({
                        id: hit.document_id,
                        name: hit.document_name,
                        page: hit.page_number,
                        highlight: hit.excerpt,
                      })
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition hover:border-brand-400 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-brand-700 dark:text-brand-300">
                      <span className="truncate">{hit.document_name}</span>
                      <span className="shrink-0">
                        p. {hit.page_number} • {Math.round(hit.relevance_score * 100)}%
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-3 text-xs text-slate-600 dark:text-slate-300">
                      {hit.excerpt}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter documents by filename..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex items-center gap-2">
          {['all', 'ready', 'processing', 'failed'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium capitalize transition ${
                statusFilter === st
                  ? 'bg-brand-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <LoadingSkeleton lines={5} />
      ) : documents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No documents found"
          description="Upload PDFs above or adjust your filename/status filters."
        />
      ) : (
        <DocumentTable
          documents={documents}
          onRename={handleRename}
          onDelete={(doc) => setDocToDelete(doc)}
          onOpenChat={(docId) => navigate(`/chat?doc=${docId}`)}
          onPreview={(doc) => setPreviewDoc({ id: doc.id, name: doc.filename, page: 1 })}
        />
      )}

      <ConfirmModal
        isOpen={Boolean(docToDelete)}
        title="Delete document"
        description={`Are you sure you want to permanently delete "${docToDelete?.filename}" and remove all its vector embeddings?`}
        confirmLabel="Delete PDF"
        isDestructive
        isLoading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDocToDelete(null)}
      />

      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {previewDoc.name}
              </span>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Close PDF preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <PdfViewer
                documentId={previewDoc.id}
                documentName={previewDoc.name}
                initialPage={previewDoc.page}
                highlightText={previewDoc.highlight}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
