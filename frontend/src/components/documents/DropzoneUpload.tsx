import React, { useRef, useState } from 'react';
import { FileUp, Loader2 } from 'lucide-react';

interface DropzoneUploadProps {
  onUpload: (files: File[]) => Promise<void>;
  isUploading: boolean;
}

export const DropzoneUpload: React.FC<DropzoneUploadProps> = ({ onUpload, isUploading }) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setValidationError(null);

    const files = Array.from(fileList);
    const invalid = files.filter(
      (f) => f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')
    );

    if (invalid.length > 0) {
      setValidationError(
        `Only PDF files are supported. Rejected: ${invalid.map((f) => f.name).join(', ')}`
      );
      return;
    }

    await onUpload(files);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        onClick={() => !isUploading && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !isUploading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
          isDragging
            ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/30'
            : 'border-slate-300 bg-white hover:border-brand-400 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-brand-500'
        } ${isUploading ? 'pointer-events-none opacity-70' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-950/70 dark:text-brand-400">
          {isUploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <FileUp className="h-6 w-6" />}
        </div>
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          {isUploading ? 'Uploading and indexing PDFs...' : 'Drag & drop PDF files here, or click to browse'}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Supports multi-PDF upload. Extracts page-indexed text and builds vector embeddings automatically.
        </p>
      </div>
      {validationError && (
        <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">{validationError}</p>
      )}
    </div>
  );
};
