import React, { useState, useMemo } from 'react';
import {
  X,
  Send,
  Search,
  Download,
  FileText,
  ExternalLink,
  Link as LinkIcon,
  CheckCircle2,
  UserCheck,
  Phone,
  Share2,
} from 'lucide-react';
import { Doctor } from '../../types/doctor';
import { useCatalogPdf } from '../../hooks/useCatalogPdf';
import { CatalogPdfManagerBox } from './CatalogPdfManagerBox';
import {
  buildCatalogMessage,
  formatDoctorSalutation,
  formatFileSize,
} from '../../services/catalogService';

export type SendCatalogModalMode = 'pick_doctor' | 'upload_first' | 'desktop_attach';

interface SendCatalogModalProps {
  isOpen: boolean;
  mode: SendCatalogModalMode;
  targetDoctor?: Doctor | null;
  doctors?: Doctor[];
  companyName?: string | null;
  whatsappUrl?: string;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export const SendCatalogModal: React.FC<SendCatalogModalProps> = ({
  isOpen,
  mode,
  targetDoctor,
  doctors = [],
  companyName,
  whatsappUrl,
  onClose,
  onNotify,
}) => {
  const {
    catalog,
    hasCatalog,
    canNativeShareFiles,
    downloadCatalog,
    updateSettings,
    sendToDoctor,
  } = useCatalogPdf();

  const [doctorSearch, setDoctorSearch] = useState('');
  const [quickCloudUrl, setQuickCloudUrl] = useState(catalog?.cloudUrl || '');
  const [isSavingLink, setIsSavingLink] = useState(false);
  const [activeDesktopDoc, setActiveDesktopDoc] = useState<Doctor | null>(targetDoctor || null);
  const [activeWhatsappUrl, setActiveWhatsappUrl] = useState<string | undefined>(whatsappUrl);
  const [currentMode, setCurrentMode] = useState<SendCatalogModalMode>(mode);

  React.useEffect(() => {
    setCurrentMode(mode);
    setActiveDesktopDoc(targetDoctor || null);
    setActiveWhatsappUrl(whatsappUrl);
    setQuickCloudUrl(catalog?.cloudUrl || '');
  }, [mode, targetDoctor, whatsappUrl, catalog?.cloudUrl, isOpen]);

  const filteredDoctors = useMemo(() => {
    const q = doctorSearch.toLowerCase().trim();
    if (!q) return doctors;
    return doctors.filter(
      (d) =>
        d.doctor_name.toLowerCase().includes(q) ||
        (d.clinic_name || '').toLowerCase().includes(q) ||
        (d.phone || '').includes(q) ||
        (d.area || '').toLowerCase().includes(q)
    );
  }, [doctors, doctorSearch]);

  if (!isOpen) return null;

  const handleSendForDoctor = async (doc?: Doctor | null) => {
    const res = await sendToDoctor(doc, companyName);
    if (res.status === 'no_catalog') {
      setCurrentMode('upload_first');
      return;
    }
    if (res.status === 'needs_desktop_attach') {
      setActiveDesktopDoc(doc || null);
      setActiveWhatsappUrl(res.whatsappUrl);
      setCurrentMode('desktop_attach');
      return;
    }
    if (res.status === 'shared_file' || res.status === 'opened_whatsapp_link') {
      if (onNotify) onNotify(res.message);
      onClose();
    }
  };

  const handleDownloadAndOpenWhatsApp = () => {
    if (catalog) {
      downloadCatalog();
    }
    const url = activeWhatsappUrl || 'https://wa.me/';
    window.open(url, '_blank');
    if (onNotify) {
      const name = activeDesktopDoc
        ? formatDoctorSalutation(activeDesktopDoc.doctor_name)
        : 'WhatsApp';
      onNotify(`Catalog PDF downloaded & ${name}'s WhatsApp opened — drag/attach the file into the chat!`);
    }
    onClose();
  };

  const handleSaveCloudLinkAndSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCloudUrl.trim()) return;
    setIsSavingLink(true);
    try {
      await updateSettings({ cloudUrl: quickCloudUrl.trim() });
      const res = await sendToDoctor(activeDesktopDoc, companyName, {
        forceWhatsAppWeb: true,
      });
      if (onNotify && res.message) onNotify(res.message);
      onClose();
    } finally {
      setIsSavingLink(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
      <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-green-600 text-white shadow-xs">
              <Send className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900 text-sm sm:text-base">
                {currentMode === 'upload_first'
                  ? 'Upload Catalog PDF Once'
                  : currentMode === 'desktop_attach'
                  ? `Send Catalog to ${formatDoctorSalutation(activeDesktopDoc?.doctor_name)}`
                  : 'Send Product Catalog PDF via WhatsApp'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {currentMode === 'upload_first'
                  ? 'Set your PDF once, then share directly to doctors with 1 click'
                  : currentMode === 'desktop_attach'
                  ? activeDesktopDoc?.phone || 'Direct WhatsApp dispatch'
                  : 'Pick a doctor to send your saved catalog PDF directly on WhatsApp'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Case 1: Upload First Mode */}
          {currentMode === 'upload_first' && (
            <div className="space-y-4">
              <CatalogPdfManagerBox
                compact
                onUploaded={() => {
                  if (activeDesktopDoc) {
                    // Automatically trigger next step after upload!
                    handleSendForDoctor(activeDesktopDoc);
                  } else {
                    setCurrentMode('pick_doctor');
                  }
                }}
              />

              {hasCatalog && activeDesktopDoc && (
                <button
                  onClick={() => handleSendForDoctor(activeDesktopDoc)}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-green-600 py-3 text-xs sm:text-sm font-bold text-white hover:bg-green-700 shadow-md transition-all"
                >
                  <Send className="h-4 w-4" />
                  <span>
                    Send Catalog to {formatDoctorSalutation(activeDesktopDoc.doctor_name)} Now
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Case 2: Desktop Attach Helper Mode */}
          {currentMode === 'desktop_attach' && catalog && (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-600 border border-emerald-200">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                    {catalog.fileName}
                  </div>
                  <div className="text-[11px] text-emerald-800">
                    {formatFileSize(catalog.fileSize)} • Ready to send to{' '}
                    <strong>{formatDoctorSalutation(activeDesktopDoc?.doctor_name)}</strong>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 space-y-1">
                <p className="font-bold text-slate-800">
                  1-Click Send on Desktop WhatsApp Web:
                </p>
                <p className="text-[11px] leading-relaxed">
                  Desktop browsers do not allow web links (`wa.me`) to auto-attach local PDF files directly. Clicking below will <strong>download the PDF</strong> and open <strong>{formatDoctorSalutation(activeDesktopDoc?.doctor_name)}&apos;s WhatsApp chat</strong> with the greeting pre-filled — just drop the PDF into the chat!
                </p>
                <div className="mt-2 rounded-lg bg-white border border-slate-200/80 p-2 text-[11px] text-slate-500 italic whitespace-pre-line">
                  {buildCatalogMessage(catalog.customMessage, activeDesktopDoc, companyName)}
                </div>
              </div>

              <button
                onClick={handleDownloadAndOpenWhatsApp}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-green-600 py-3 px-4 text-xs sm:text-sm font-bold text-white hover:bg-green-700 shadow-md transition-all"
              >
                <Download className="h-4 w-4" />
                <span>Download PDF &amp; Open WhatsApp Chat</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-80" />
              </button>

              {/* Optional Cloud Link Shortcut */}
              <form
                onSubmit={handleSaveCloudLinkAndSend}
                className="pt-3 border-t border-slate-100 space-y-2"
              >
                <label className="block text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                  <LinkIcon className="h-3.5 w-3.5 text-indigo-600" />
                  <span>Or paste Google Drive / Public PDF Link once (sends link inside WhatsApp with no download needed):</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={quickCloudUrl}
                    onChange={(e) => setQuickCloudUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!quickCloudUrl.trim() || isSavingLink}
                    className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 shrink-0"
                  >
                    {isSavingLink ? 'Sending...' : 'Save & Send'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Case 3: Pick Doctor Mode (from Medicines Page or general share) */}
          {currentMode === 'pick_doctor' && (
            <div className="space-y-4">
              <CatalogPdfManagerBox compact />

              {hasCatalog && (
                <>
                  {/* Quick Direct Native File Share Option */}
                  {canNativeShareFiles && (
                    <button
                      onClick={() => handleSendForDoctor(null)}
                      className="w-full flex items-center justify-center gap-2 rounded-xl bg-green-600 py-2.5 px-4 text-xs sm:text-sm font-bold text-white hover:bg-green-700 shadow-sm transition-all"
                    >
                      <Share2 className="h-4 w-4" />
                      <span>Share PDF Directly via WhatsApp (Pick Contact in WhatsApp)</span>
                    </button>
                  )}

                  {/* Doctor Picker List */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Select Doctor to Send Catalog ({filteredDoctors.length})
                      </h4>
                    </div>

                    <div className="relative">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={doctorSearch}
                        onChange={(e) => setDoctorSearch(e.target.value)}
                        placeholder="Search doctor name, clinic, or phone..."
                        className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-xs focus:border-green-500 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {filteredDoctors.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                          <UserCheck className="h-6 w-6 mx-auto mb-1.5 text-slate-300" />
                          No matching doctors found.
                        </div>
                      ) : (
                        filteredDoctors.map((doc) => (
                          <div
                            key={doc.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3 hover:border-green-300 hover:bg-green-50/30 transition-all"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                                {doc.doctor_name}
                              </div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-2 truncate mt-0.5">
                                {doc.clinic_name && <span className="truncate">{doc.clinic_name}</span>}
                                {doc.phone && (
                                  <span className="inline-flex items-center gap-0.5 text-slate-600 font-medium shrink-0">
                                    <Phone className="h-3 w-3 text-slate-400" />
                                    {doc.phone}
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              onClick={() => handleSendForDoctor(doc)}
                              className="flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-green-700 shadow-2xs shrink-0 transition-colors"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>Send</span>
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3 flex items-center justify-between text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            <span>PDF stays saved for instant reuse</span>
          </span>
          <button
            onClick={onClose}
            className="font-semibold text-slate-600 hover:text-slate-900"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
