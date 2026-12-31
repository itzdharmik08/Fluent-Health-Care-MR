export interface CatalogPdfRecord {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
  blob?: Blob;
  cloudUrl?: string;
  cloudStoragePath?: string;
  customMessage: string;
}

export interface CatalogSendResult {
  status:
    | 'shared_file'
    | 'opened_whatsapp_link'
    | 'needs_desktop_attach'
    | 'cancelled'
    | 'no_catalog';
  message: string;
  whatsappUrl?: string;
  personalizedText?: string;
}
