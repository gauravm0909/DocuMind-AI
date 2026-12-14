import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Save } from 'lucide-react';
import { settingsService } from '@/services/settingsService';
import { useTheme } from '@/context/ThemeContext';
import { ApiError } from '@/services/apiClient';
import type { LLMProvider, ThemeMode, UserSettings } from '@/types';
import { ErrorBanner } from '@/components/common/ErrorBanner';

export const SettingsPage: React.FC = () => {
  const { setTheme } = useTheme();

  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await settingsService.getSettings();
        setSettings(data);
        setTheme(data.theme);
      } catch (err) {
        setError(err instanceof ApiError ? err.detail : 'Failed to load user settings.');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [setTheme]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSavedNotice(false);
    setError(null);
    try {
      const updated = await settingsService.updateSettings(settings);
      setSettings(updated);
      setTheme(updated.theme);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to update settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !settings) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-brand-600" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 lg:p-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          RAG &amp; Workspace Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Configure your LLM provider, semantic retrieval parameters, ingestion defaults, and appearance.
        </p>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <form
        onSubmit={handleSave}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Primary LLM Provider
            </label>
            <select
              value={settings.llm_provider}
              onChange={(e) =>
                setSettings({ ...settings, llm_provider: e.target.value as LLMProvider })
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="gemini">Google Gemini (Primary)</option>
              <option value="claude">Anthropic Claude (Optional)</option>
              <option value="mock">Safe Grounded Mock Mode</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Model Identifier
            </label>
            <input
              type="text"
              value={settings.llm_model}
              onChange={(e) => setSettings({ ...settings, llm_model: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Top-K Retrieved Chunks ({settings.top_k})
            </label>
            <input
              type="range"
              min={1}
              max={15}
              value={settings.top_k}
              onChange={(e) => setSettings({ ...settings, top_k: Number(e.target.value) })}
              className="w-full accent-brand-600"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Minimum Relevance Score ({settings.min_relevance_score.toFixed(2)})
            </label>
            <input
              type="range"
              min={0}
              max={0.8}
              step={0.05}
              value={settings.min_relevance_score}
              onChange={(e) =>
                setSettings({ ...settings, min_relevance_score: Number(e.target.value) })
              }
              className="w-full accent-brand-600"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Chunk Size (characters)
            </label>
            <input
              type="number"
              min={200}
              max={3000}
              step={50}
              value={settings.chunk_size}
              onChange={(e) => setSettings({ ...settings, chunk_size: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Chunk Overlap (characters)
            </label>
            <input
              type="number"
              min={0}
              max={600}
              step={25}
              value={settings.chunk_overlap}
              onChange={(e) =>
                setSettings({ ...settings, chunk_overlap: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Interface Theme
            </label>
            <select
              value={settings.theme}
              onChange={(e) => setSettings({ ...settings, theme: e.target.value as ThemeMode })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>

          <div className="flex items-center gap-3 pt-5">
            <input
              id="ocr-toggle"
              type="checkbox"
              checked={settings.ocr_enabled}
              onChange={(e) => setSettings({ ...settings, ocr_enabled: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <label htmlFor="ocr-toggle" className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Enable OCR fallback for scanned PDF pages
            </label>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
          {savedNotice ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" /> Settings saved
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
