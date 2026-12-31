import React, { useState, useRef, useEffect } from 'react';
import {
  FileText,
  Upload,
  CheckCircle2,
  Eye,
  Trash2,
  Settings2,
  Cloud,
  RefreshCw,
  AlertCircle,
  Link as LinkIcon,
  Save,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useCatalogPdf } from '../../hooks/useCatalogPdf';
import { formatFileSize, DEFAULT_CATALOG_MESSAGE } from '../../services/catalogService';
import { formatDateTime } from '../../lib/formatters';

interface CatalogPdfManagerBoxProps {
  compact?: boolean;
  onUploaded?: () => void;
}

export const CatalogPdfManagerBox: React.FC<CatalogPdfManagerBoxProps> = ({
  compact = false,
  onUploaded,
}) => {
  const {
    catalog,
    hasCatalog,
    isLoading,
    isUploading,
    uploadCatalog,
    updateSettings,
    removeCatalog,
    previewCatalog,
  } = useCatalogPdf();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showUploader, setShowUploader] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [customMessage, setCustomMessage] = useState(DEFAULT_CATALOG_MESSAGE);
  const [cloudUrl, setCloudUrl] = useState('');
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  useEffect(() => {
    if (catalog) {
      setCustomMessage(catalog.customMessage || DEFAULT_CATALOG_MESSAGE);
      setCloudUrl(catalog.cloudUrl || '');
    }
  }, [catalog]);

  const handleFilePicked = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await uploadCatalog(file);
      setShowUploader(false);
      setSuccessMsg(`Catalog "${file.name}" saved! Now click "Send Catalog" on any doctor.`);
      setTimeout(() => setSuccessMsg(null), 5000);
      if (onUploaded) onUploaded();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save catalog PDF.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFilePicked(file);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    setErrorMsg(null);
    try {
      await updateSettings({
        customMessage,
        cloudUrl,
      });
      setSuccessMsg('WhatsApp catalog message & cloud link updated!');
      setShowSettings(false);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save settings.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  if (isLoading) {
    return (
      <div className="h-20 rounded-2xl bg-slate-100 animate-pulse border border-slate-200" />
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
      {/* Hidden input shared by both states */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => handleFilePicked(e.target.files?.[0])}
      />

      {/* Active Ready Summary Bar (when PDF is uploaded and user isn't actively replacing it) */}
      {hasCatalog && catalog && !showUploader ? (
        <div className={compact ? 'p-3.5' : 'p-4 sm:p-5'}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200">
                <FileText className="h-5 w-5" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-slate-900 text-sm truncate max-w-[240px] sm:max-w-sm">
                    {catalog.fileName}
                  </h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 border border-emerald-200">
                    <CheckCircle2 className="h-3 w-3" />
                    Ready to Send
                  </span>
                  {catalog.cloudUrl && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 border border-indigo-200">
                      <Cloud className="h-3 w-3" />
                      Cloud Link Active
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 mt-0.5">
                  Size: <strong>{formatFileSize(catalog.fileSize)}</strong> • Saved one time (
                  {formatDateTime(catalog.uploadedAt)}) — click <strong>Send Catalog</strong> on any
                  doctor below to share via WhatsApp.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <button
                type="button"
                onClick={previewCatalog}
                className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <Eye className="h-3.5 w-3.5 text-slate-500" />
                <span>Preview</span>
              </button>

              <button
                type="button"
                onClick={() => setShowUploader(true)}
                className="flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-colors"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Change PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSettings((prev) => !prev)}
                className={`flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  showSettings
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span>Message & Link</span>
                {showSettings ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Remove the saved Product Catalog PDF?')) {
                    removeCatalog();
                  }
                }}
                className="flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50/60 p-1.5 text-rose-600 hover:bg-rose-100 transition-colors"
                title="Remove saved catalog PDF"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* PDF Uploader Dropzone Box */
        <div className={compact ? 'p-4' : 'p-5'}>
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200">
                <Upload className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                  Product Catalog PDF (Set Once & Send on WhatsApp)
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500">
                  Upload your catalog PDF one time here — then send it to any doctor in 1 click.
                </p>
              </div>
            </div>

            {hasCatalog && (
              <button
                type="button"
                onClick={() => setShowUploader(false)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
            )}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => !isUploading && fileInputRef.current?.click()}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-5 text-center transition-all ${
              isDragging
                ? 'border-emerald-500 bg-emerald-50/70'
                : 'border-slate-300 bg-slate-50/70 hover:border-emerald-400 hover:bg-emerald-50/40'
            }`}
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-emerald-600 shadow-xs border border-slate-200/80 mb-2.5">
              {isUploading ? (
                <RefreshCw className="h-5 w-5 animate-spin" />
              ) : (
                <FileText className="h-5 w-5" />
              )}
            </div>
            <p className="text-xs sm:text-sm font-bold text-slate-800">
              {isUploading
                ? 'Saving Catalog PDF...'
                : 'Click to Select Catalog PDF or Drag & Drop here'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Supports `.pdf` files up to 50 MB • Saved permanently until you replace it
            </p>
          </div>
        </div>
      )}

      {/* Collapsible WhatsApp Message & Optional Cloud Link Settings */}
      {showSettings && hasCatalog && (
        <form
          onSubmit={handleSaveSettings}
          className="border-t border-slate-100 bg-slate-50/70 p-4 sm:p-5 space-y-3 text-xs"
        >
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              WhatsApp Greeting Message Template
            </label>
            <textarea
              rows={3}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
              placeholder={DEFAULT_CATALOG_MESSAGE}
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Placeholders: <code>{'{doctor_name}'}</code> and <code>{'{company_name}'}</code> are
              filled automatically for each doctor.
            </p>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1.5">
              <LinkIcon className="h-3.5 w-3.5 text-indigo-600" />
              <span>Optional Direct Cloud / Google Drive PDF Link (For Instant Desktop WhatsApp Web)</span>
            </label>
            <input
              type="url"
              value={cloudUrl}
              onChange={(e) => setCloudUrl(e.target.value)}
              placeholder="https://drive.google.com/... or public PDF URL"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              On mobile, the actual PDF file is attached directly via WhatsApp share. On desktop,
              saving a Cloud/Drive link includes a 1-click download link directly inside the doctor&apos;s WhatsApp chat.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingSettings}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 shadow-2xs"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{isSavingSettings ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Feedback Alerts */}
      {errorMsg && (
        <div className="border-t border-rose-200 bg-rose-50 px-4 py-2.5 flex items-center gap-2 text-xs font-semibold text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="border-t border-emerald-200 bg-emerald-50 px-4 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
    </div>
  );
};
