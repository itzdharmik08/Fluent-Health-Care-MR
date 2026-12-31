import { useState, useEffect, useCallback } from 'react';
import { catalogService } from '../services/catalogService';
import { CatalogPdfRecord, CatalogSendResult } from '../types/catalog';
import { Doctor } from '../types/doctor';

export function useCatalogPdf() {
  const [catalog, setCatalog] = useState<CatalogPdfRecord | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isSending, setIsSending] = useState<boolean>(false);

  const loadCatalog = useCallback(async () => {
    setIsLoading(true);
    try {
      const rec = await catalogService.getCatalogPdf();
      setCatalog(rec);
    } catch (err) {
      console.error('Failed to load catalog PDF:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();

    const handleChange = (e: Event) => {
      const custom = e as CustomEvent<CatalogPdfRecord | null>;
      setCatalog(custom.detail ?? null);
    };

    window.addEventListener('mr_catalog_pdf_changed', handleChange);
    return () => window.removeEventListener('mr_catalog_pdf_changed', handleChange);
  }, [loadCatalog]);

  const uploadCatalog = useCallback(
    async (file: File, options?: { customMessage?: string; cloudUrl?: string }) => {
      setIsUploading(true);
      try {
        const saved = await catalogService.saveCatalogPdf(file, options);
        setCatalog(saved);
        return saved;
      } finally {
        setIsUploading(false);
      }
    },
    []
  );

  const updateSettings = useCallback(
    async (partial: { customMessage?: string; cloudUrl?: string }) => {
      const updated = await catalogService.updateCatalogSettings(partial);
      setCatalog(updated);
      return updated;
    },
    []
  );

  const removeCatalog = useCallback(async () => {
    await catalogService.deleteCatalogPdf();
    setCatalog(null);
  }, []);

  const previewCatalog = useCallback(() => {
    if (catalog) catalogService.previewCatalogPdf(catalog);
  }, [catalog]);

  const downloadCatalog = useCallback(() => {
    if (catalog) catalogService.downloadCatalogPdf(catalog);
  }, [catalog]);

  const sendToDoctor = useCallback(
    async (
      doctor?: Doctor | null,
      companyName?: string | null,
      options?: { forceWhatsAppWeb?: boolean }
    ): Promise<CatalogSendResult> => {
      setIsSending(true);
      try {
        return await catalogService.sendCatalogToDoctor(doctor, companyName, options);
      } finally {
        setIsSending(false);
      }
    },
    []
  );

  return {
    catalog,
    hasCatalog: !!catalog,
    canNativeShareFiles: catalogService.supportsNativeFileShare(catalog),
    isLoading,
    isUploading,
    isSending,
    uploadCatalog,
    updateSettings,
    removeCatalog,
    previewCatalog,
    downloadCatalog,
    sendToDoctor,
    refreshCatalog: loadCatalog,
  };
}
