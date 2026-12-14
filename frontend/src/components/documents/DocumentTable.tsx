import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  MessageSquare,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type { DocumentItem } from '@/types';

interface DocumentTableProps {
  documents: DocumentItem[];
  onRename: (documentId: string, nextName: string) => Promise<void>;
  onDelete: (doc: DocumentItem) => void;
  onOpenChat: (documentId: string) => void;
  onPreview: (doc: DocumentItem) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const DocumentTable: React.FC<DocumentTableProps> = ({
  documents,
  onRename,
  onDelete,
  onOpenChat,
  onPreview,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const startRename = (doc: DocumentItem) => {
    setEditingId(doc.id);
    setDraftName(doc.filename);
  };

  const commitRename = async (docId: string) => {
    if (!draftName.trim()) return;
    setSavingId(docId);
    try {
      await onRename(docId, draftName.trim());
      setEditingId(null);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
            <tr>
              <th className="px-5 py-3.5">Document</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5">Pages</th>
              <th className="px-4 py-3.5">Size</th>
              <th className="px-4 py-3.5">Uploaded</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {documents.map((doc) => (
              <tr key={doc.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                <td className="px-5 py-3.5">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      {editingId === doc.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void commitRename(doc.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            className="rounded-lg border border-brand-400 bg-white px-2.5 py-1 text-sm text-slate-900 outline-none dark:bg-slate-800 dark:text-white"
                            autoFocus
                          />
                          <button
                            type="button"
                            disabled={savingId === doc.id}
                            onClick={() => void commitRename(doc.id)}
                            aria-label="Save name"
                            className="rounded-md bg-emerald-600 p-1 text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancel rename"
                            className="rounded-md border border-slate-300 p-1 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <p className="font-medium text-slate-900 dark:text-slate-100">{doc.filename}</p>
                      )}
                      {doc.error_message && (
                        <p className="mt-1 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{doc.error_message}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  {doc.status === 'ready' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                    </span>
                  )}
                  {(doc.status === 'pending' || doc.status === 'processing') && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                      <Clock className="h-3.5 w-3.5" /> {doc.latest_job?.stage || doc.status}
                    </span>
                  )}
                  {doc.status === 'failed' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                      <AlertCircle className="h-3.5 w-3.5" /> Failed
                    </span>
                  )}
                </td>
                <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">{doc.page_count}</td>
                <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                  {formatBytes(doc.file_size_bytes)}
                </td>
                <td className="px-4 py-3.5 text-slate-500 dark:text-slate-400">
                  {new Date(doc.created_at).toLocaleDateString()}
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center justify-end gap-1.5">
                    {doc.status === 'ready' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenChat(doc.id)}
                          title="Chat with this PDF"
                          className="inline-flex items-center gap-1 rounded-lg bg-brand-50 px-2.5 py-1.5 text-xs font-medium text-brand-700 hover:bg-brand-100 dark:bg-brand-950/60 dark:text-brand-300 dark:hover:bg-brand-900/60"
                        >
                          <MessageSquare className="h-3.5 w-3.5" /> Chat
                        </button>
                        <button
                          type="button"
                          onClick={() => onPreview(doc)}
                          title="Preview PDF"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => startRename(doc)}
                      title="Rename document"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(doc)}
                      title="Delete document"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
