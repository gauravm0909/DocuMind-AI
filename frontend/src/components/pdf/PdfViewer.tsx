import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ChevronLeft, ChevronRight, FileWarning, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { documentService } from '@/services/documentService';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerProps {
  documentId: string;
  documentName: string;
  initialPage?: number;
  highlightText?: string;
}

interface HighlightBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

function extractMatchTokens(excerpt?: string): string[] {
  if (!excerpt) return [];
  const cleaned = excerpt
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4);
  return Array.from(new Set(cleaned)).slice(0, 14);
}

export const PdfViewer: React.FC<PdfViewerProps> = ({
  documentId,
  documentName,
  initialPage = 1,
  highlightText,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(initialPage);
  const [scale, setScale] = useState(1.1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [highlightBoxes, setHighlightBoxes] = useState<HighlightBox[]>([]);
  const [canvasDims, setCanvasDims] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const matchTokens = useMemo(() => extractMatchTokens(highlightText), [highlightText]);

  useEffect(() => {
    setPageNumber(Math.max(1, initialPage));
  }, [initialPage, documentId]);

  useEffect(() => {
    let cancelled = false;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const buffer = await documentService.fetchDocumentPdfBytes(documentId);
        if (cancelled) return;
        const task = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        loadedDoc = await task.promise;
        if (cancelled) {
          await loadedDoc.destroy();
          return;
        }
        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages);
        setPageNumber((prev) => Math.min(Math.max(1, prev), loadedDoc!.numPages));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to render PDF.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
      if (loadedDoc) {
        void loadedDoc.destroy();
      }
    };
  }, [documentId]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderPage = async () => {
      try {
        const safePage = Math.min(Math.max(1, pageNumber), pdfDoc.numPages);
        const page = await pdfDoc.getPage(safePage);
        if (cancelled || !canvasRef.current) return;

        const viewport = page.getViewport({ scale });
        const outputScale = window.devicePixelRatio || 1;
        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        if (!context) return;

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        setCanvasDims({ width: Math.floor(viewport.width), height: Math.floor(viewport.height) });

        const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;
        renderTask = page.render({
          canvasContext: context,
          transform,
          viewport,
        });
        await renderTask.promise;
        if (cancelled) return;

        // Compute citation excerpt bounding boxes on this page
        if (matchTokens.length > 0) {
          const textContent = await page.getTextContent();
          if (cancelled) return;
          const boxes: HighlightBox[] = [];
          for (const item of textContent.items) {
            if (!('str' in item) || !item.str.trim()) continue;
            const lower = item.str.toLowerCase();
            const hitsToken = matchTokens.some((tok) => lower.includes(tok));
            if (!hitsToken) continue;

            const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
            const itemHeight = Math.hypot(tx[2], tx[3]) || item.height * scale || 12;
            const itemWidth = Math.max(12, item.width * scale);
            boxes.push({
              left: tx[4],
              top: tx[5] - itemHeight,
              width: itemWidth,
              height: itemHeight * 1.18,
            });
          }
          setHighlightBoxes(boxes);
        } else {
          setHighlightBoxes([]);
        }
      } catch {
        // Ignore cancelled render task exceptions during rapid page/zoom changes
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, scale, matchTokens]);

  return (
    <div className="flex h-full flex-col bg-slate-100 dark:bg-slate-950">
      {/* Viewer toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        <span className="max-w-[180px] truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
          {documentName}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={pageNumber <= 1}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
            className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-xs text-slate-600 dark:text-slate-300">
            Page{' '}
            <input
              type="number"
              min={1}
              max={Math.max(1, numPages)}
              value={pageNumber}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (!Number.isNaN(next) && next >= 1 && next <= numPages) {
                  setPageNumber(next);
                }
              }}
              className="w-11 rounded border border-slate-300 bg-white px-1 py-0.5 text-center text-xs dark:border-slate-700 dark:bg-slate-800"
            />{' '}
            / {numPages || '-'}
          </span>
          <button
            type="button"
            disabled={numPages === 0 || pageNumber >= numPages}
            onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
            aria-label="Next page"
            className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))}
            aria-label="Zoom out"
            className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="w-11 text-center text-xs font-medium text-slate-600 dark:text-slate-300">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
            aria-label="Zoom in"
            className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setScale(1.1)}
            aria-label="Reset zoom"
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Canvas area */}
      <div className="flex-1 overflow-auto p-4">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
          </div>
        ) : error ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-rose-600 dark:text-rose-400">
            <FileWarning className="h-7 w-7" />
            <span>{error}</span>
          </div>
        ) : (
          <div className="mx-auto flex justify-center">
            <div
              className="relative rounded-lg bg-white shadow-md"
              style={{ width: canvasDims.width || 'auto', height: canvasDims.height || 'auto' }}
            >
              <canvas ref={canvasRef} className="block rounded-lg" />
              {highlightBoxes.map((box, idx) => (
                <div
                  key={idx}
                  className="pdf-citation-highlight pointer-events-none absolute"
                  style={{
                    left: `${box.left}px`,
                    top: `${box.top}px`,
                    width: `${box.width}px`,
                    height: `${box.height}px`,
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
