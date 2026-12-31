import { supabase } from '../lib/supabase';
import { catalogDb } from '../lib/catalogDb';
import { copyTextToClipboard } from '../lib/utils';
import { CatalogPdfRecord, CatalogSendResult } from '../types/catalog';
import { Doctor } from '../types/doctor';

const PRIMARY_CATALOG_ID = 'primary_catalog';
const CATALOG_META_STORAGE_KEY = 'apex_mr_catalog_pdf_meta';
const MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export const DEFAULT_CATALOG_MESSAGE =
  'Hello {doctor_name},\nPlease find our latest Product Catalog PDF from {company_name}.\nFeel free to reply here for orders or queries. Thank you!';

interface StoredCatalogMeta {
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  uploadedAt?: string;
  cloudUrl?: string;
  cloudStoragePath?: string;
  customMessage?: string;
}

function readMeta(): StoredCatalogMeta {
  try {
    const raw = localStorage.getItem(CATALOG_META_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as StoredCatalogMeta;
  } catch {
    return {};
  }
}

function writeMeta(meta: StoredCatalogMeta) {
  try {
    localStorage.setItem(CATALOG_META_STORAGE_KEY, JSON.stringify(meta));
  } catch (err) {
    console.warn('Could not write catalog metadata to localStorage:', err);
  }
}

function dispatchCatalogChanged(record: CatalogPdfRecord | null) {
  window.dispatchEvent(new CustomEvent('mr_catalog_pdf_changed', { detail: record }));
}

export function isSafeHttpUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatWhatsAppPhone(phone?: string | null): string {
  const digits = (phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  return digits.length === 10 ? `91${digits}` : digits;
}

export function formatDoctorSalutation(doctorName?: string | null): string {
  const clean = (doctorName || '').trim();
  if (!clean) return 'Doctor';
  if (/^dr\.?\s/i.test(clean)) return clean;
  return `Dr. ${clean}`;
}

export function buildCatalogMessage(
  template: string | undefined,
  doctor?: Doctor | null,
  companyName?: string | null
): string {
  const base = (template || DEFAULT_CATALOG_MESSAGE).trim() || DEFAULT_CATALOG_MESSAGE;
  const docTitle = formatDoctorSalutation(doctor?.doctor_name);
  const compTitle = (companyName || 'Fluent Health Care').trim() || 'Fluent Health Care';

  return base
    .replace(/\{doctor_name\}/gi, docTitle)
    .replace(/\{company_name\}/gi, compTitle);
}

export const catalogService = {
  /**
   * Retrieve the saved catalog PDF (IndexedDB binary + localStorage metadata)
   */
  async getCatalogPdf(): Promise<CatalogPdfRecord | null> {
    const dbRecord = await catalogDb.getCatalog(PRIMARY_CATALOG_ID);
    const meta = readMeta();

    if (dbRecord) {
      return {
        ...dbRecord,
        cloudUrl: meta.cloudUrl ?? dbRecord.cloudUrl,
        cloudStoragePath: meta.cloudStoragePath ?? dbRecord.cloudStoragePath,
        customMessage: meta.customMessage || dbRecord.customMessage || DEFAULT_CATALOG_MESSAGE,
      };
    }

    // Allow cloud-link-only fallback if user saved a link without local file
    if (meta.cloudUrl && meta.fileName) {
      return {
        id: PRIMARY_CATALOG_ID,
        fileName: meta.fileName,
        fileSize: meta.fileSize || 0,
        mimeType: meta.mimeType || 'application/pdf',
        uploadedAt: meta.uploadedAt || new Date().toISOString(),
        cloudUrl: meta.cloudUrl,
        cloudStoragePath: meta.cloudStoragePath,
        customMessage: meta.customMessage || DEFAULT_CATALOG_MESSAGE,
      };
    }

    return null;
  },

  /**
   * Upload & persist a catalog PDF once for 1-click WhatsApp sending
   */
  async saveCatalogPdf(
    file: File,
    options?: { customMessage?: string; cloudUrl?: string }
  ): Promise<CatalogPdfRecord> {
    const isPdf =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf');

    if (!isPdf) {
      throw new Error('Please upload a valid PDF (.pdf) catalog file.');
    }

    if (file.size > MAX_PDF_SIZE_BYTES) {
      throw new Error('PDF file exceeds 50 MB limit. Please upload a compressed PDF under 50 MB.');
    }

    const existingMeta = readMeta();
    const uploadedAt = new Date().toISOString();
    const customMessage =
      options?.customMessage ?? existingMeta.customMessage ?? DEFAULT_CATALOG_MESSAGE;

    const rawCloudUrl = options?.cloudUrl?.trim();
    if (rawCloudUrl && !isSafeHttpUrl(rawCloudUrl)) {
      throw new Error('Cloud PDF link must be a valid http:// or https:// URL.');
    }
    let cloudUrl = rawCloudUrl || (isSafeHttpUrl(existingMeta.cloudUrl) ? existingMeta.cloudUrl || '' : '');
    let cloudStoragePath = existingMeta.cloudStoragePath || '';

    // Best-effort upload to Supabase Storage ('catalogs' bucket) if configured
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storagePath = `${user.id}/catalog_${Date.now()}_${safeName}`;

        const { error: uploadErr } = await supabase.storage
          .from('catalogs')
          .upload(storagePath, file, {
            cacheControl: '3600',
            contentType: 'application/pdf',
            upsert: true,
          });

        if (!uploadErr) {
          const { data: urlData } = supabase.storage
            .from('catalogs')
            .getPublicUrl(storagePath);

          if (urlData?.publicUrl) {
            cloudUrl = urlData.publicUrl;
            cloudStoragePath = storagePath;
          }
        }
      }
    } catch {
      // Optional cloud bucket not created yet; local IndexedDB storage works seamlessly
    }

    const record: CatalogPdfRecord = {
      id: PRIMARY_CATALOG_ID,
      fileName: file.name,
      fileSize: file.size,
      mimeType: 'application/pdf',
      uploadedAt,
      blob: file,
      cloudUrl: cloudUrl || undefined,
      cloudStoragePath: cloudStoragePath || undefined,
      customMessage,
    };

    await catalogDb.saveCatalog(record);

    writeMeta({
      fileName: record.fileName,
      fileSize: record.fileSize,
      mimeType: record.mimeType,
      uploadedAt: record.uploadedAt,
      cloudUrl: record.cloudUrl,
      cloudStoragePath: record.cloudStoragePath,
      customMessage: record.customMessage,
    });

    dispatchCatalogChanged(record);
    return record;
  },

  /**
   * Update WhatsApp greeting message or optional Cloud PDF URL without re-uploading the PDF
   */
  async updateCatalogSettings(partial: {
    customMessage?: string;
    cloudUrl?: string;
  }): Promise<CatalogPdfRecord | null> {
    const current = await this.getCatalogPdf();
    const meta = readMeta();

    const nextMessage =
      partial.customMessage !== undefined
        ? partial.customMessage
        : current?.customMessage || meta.customMessage || DEFAULT_CATALOG_MESSAGE;

    let nextCloudUrl: string | undefined;
    if (partial.cloudUrl !== undefined) {
      const trimmed = partial.cloudUrl.trim();
      if (trimmed && !isSafeHttpUrl(trimmed)) {
        throw new Error('Cloud PDF link must be a valid http:// or https:// URL.');
      }
      nextCloudUrl = trimmed || undefined;
    } else {
      const fallbackUrl = current?.cloudUrl || meta.cloudUrl;
      nextCloudUrl = isSafeHttpUrl(fallbackUrl) ? fallbackUrl : undefined;
    }

    writeMeta({
      ...meta,
      customMessage: nextMessage,
      cloudUrl: nextCloudUrl,
    });

    if (current) {
      const updated: CatalogPdfRecord = {
        ...current,
        customMessage: nextMessage,
        cloudUrl: nextCloudUrl,
      };
      if (updated.blob) {
        await catalogDb.saveCatalog(updated);
      }
      dispatchCatalogChanged(updated);
      return updated;
    }

    return null;
  },

  /**
   * Remove saved catalog PDF from device & optional cloud path
   */
  async deleteCatalogPdf(): Promise<void> {
    const meta = readMeta();
    if (meta.cloudStoragePath) {
      try {
        await supabase.storage.from('catalogs').remove([meta.cloudStoragePath]);
      } catch {
        // Ignore storage cleanup errors
      }
    }

    await catalogDb.deleteCatalog(PRIMARY_CATALOG_ID);
    try {
      localStorage.removeItem(CATALOG_META_STORAGE_KEY);
    } catch {
      // ignore
    }
    dispatchCatalogChanged(null);
  },

  /**
   * Open catalog PDF in a new browser tab for previewing
   */
  previewCatalogPdf(record: CatalogPdfRecord) {
    if (record.blob) {
      const url = URL.createObjectURL(record.blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return;
    }
    if (record.cloudUrl && isSafeHttpUrl(record.cloudUrl)) {
      window.open(record.cloudUrl, '_blank', 'noopener,noreferrer');
    }
  },

  /**
   * Trigger local download of the saved catalog PDF (used as desktop WhatsApp Web helper)
   */
  downloadCatalogPdf(record: CatalogPdfRecord) {
    if (record.blob) {
      const url = URL.createObjectURL(record.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = record.fileName || 'Product_Catalog.pdf';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5_000);
      return;
    }
    if (record.cloudUrl && isSafeHttpUrl(record.cloudUrl)) {
      window.open(record.cloudUrl, '_blank', 'noopener,noreferrer');
    }
  },

  /**
   * Check whether current browser/device supports native OS file sharing via navigator.share
   */
  supportsNativeFileShare(record: CatalogPdfRecord | null): boolean {
    if (
      !record?.blob ||
      typeof navigator === 'undefined' ||
      typeof navigator.share !== 'function' ||
      typeof navigator.canShare !== 'function'
    ) {
      return false;
    }
    try {
      const testFile = new File([record.blob], record.fileName || 'Catalog.pdf', {
        type: 'application/pdf',
      });
      return navigator.canShare({ files: [testFile] });
    } catch {
      return false;
    }
  },

  /**
   * Build the direct WhatsApp wa.me URL for a doctor with personalized greeting (+ cloud link if available)
   */
  buildWhatsAppUrl(
    record: CatalogPdfRecord,
    doctor?: Doctor | null,
    companyName?: string | null
  ): { whatsappUrl: string; personalizedText: string } {
    const personalizedText = buildCatalogMessage(record.customMessage, doctor, companyName);
    const fullText = record.cloudUrl
      ? `${personalizedText}\n\n📄 *View / Download Product Catalog PDF:*\n${record.cloudUrl}`
      : personalizedText;

    const targetPhone = formatWhatsAppPhone(doctor?.phone);
    const whatsappUrl = targetPhone
      ? `https://wa.me/${targetPhone}?text=${encodeURIComponent(fullText)}`
      : `https://wa.me/?text=${encodeURIComponent(fullText)}`;

    return { whatsappUrl, personalizedText };
  },

  /**
   * Send the saved Catalog PDF to a Doctor via WhatsApp:
   * 1. Mobile/PWA/Android: Native OS Share with actual PDF File attached (straight to WhatsApp).
   * 2. Direct Link Mode / Desktop with Cloud URL: Opens wa.me/<doctor_phone> with personalized message + PDF link.
   * 3. Desktop Local-Only Fallback: Returns `needs_desktop_attach` so UI lets user open doctor's WhatsApp + grab file in 1 click.
   */
  async sendCatalogToDoctor(
    doctor?: Doctor | null,
    companyName?: string | null,
    options?: { forceWhatsAppWeb?: boolean }
  ): Promise<CatalogSendResult> {
    const record = await this.getCatalogPdf();
    if (!record) {
      return {
        status: 'no_catalog',
        message: 'Please upload your Product Catalog PDF once before sending.',
      };
    }

    const { whatsappUrl, personalizedText } = this.buildWhatsAppUrl(record, doctor, companyName);

    // Copy greeting text silently so MR can paste if an app drops text during file sharing
    await copyTextToClipboard(personalizedText).catch(() => false);

    // 1. Native File Share (sends actual PDF file attachment on Mobile Android/iOS/supported browsers)
    if (!options?.forceWhatsAppWeb && this.supportsNativeFileShare(record) && record.blob) {
      try {
        const pdfFile = new File([record.blob], record.fileName || 'Product_Catalog.pdf', {
          type: 'application/pdf',
        });
        await navigator.share({
          files: [pdfFile],
          title: record.fileName,
          text: personalizedText,
        });
        return {
          status: 'shared_file',
          message: doctor
            ? `Catalog PDF shared for ${formatDoctorSalutation(doctor.doctor_name)}!`
            : 'Catalog PDF shared via WhatsApp!',
          whatsappUrl,
          personalizedText,
        };
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return {
            status: 'cancelled',
            message: 'Share cancelled.',
            whatsappUrl,
            personalizedText,
          };
        }
        // Fall through to WhatsApp URL / desktop fallback if native share threw NotAllowedError
      }
    }

    // 2. Direct WhatsApp Link (when a public Cloud PDF URL is available)
    if (record.cloudUrl && isSafeHttpUrl(record.cloudUrl)) {
      window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
      return {
        status: 'opened_whatsapp_link',
        message: doctor
          ? `Opened WhatsApp for ${formatDoctorSalutation(doctor.doctor_name)} with catalog link!`
          : 'Opened WhatsApp with catalog PDF link!',
        whatsappUrl,
        personalizedText,
      };
    }

    // 3. Desktop Browser with Local-Only PDF (no cloud link) -> Trigger 1-step attach helper modal
    return {
      status: 'needs_desktop_attach',
      message: 'Ready to open WhatsApp and attach your PDF file.',
      whatsappUrl,
      personalizedText,
    };
  },
};
