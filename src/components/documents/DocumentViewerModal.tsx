import { useEffect, useRef } from 'react';
import { X, ExternalLink, FileText, CheckCircle2 } from 'lucide-react';
import { Button } from '../ui/Button';

export interface DocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentUrl: string | null;
  title: string;
  documentType?: string;
  badge?: string;
}

export function DocumentViewerModal({
  isOpen,
  onClose,
  documentUrl,
  title,
  documentType = 'Official Verification Document',
  badge = 'Verified Credential',
}: DocumentViewerModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Lock body scroll and focus close button on open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      // Set initial focus to close button for keyboard accessibility
      setTimeout(() => {
        closeButtonRef.current?.focus();
      }, 50);

      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  if (!isOpen || !documentUrl) return null;

  const isPdf = documentUrl.toLowerCase().endsWith('.pdf');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 lg:p-6 overflow-hidden animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-modal-title"
    >
      {/* Full-screen Backdrop: rgba(11, 31, 58, 0.75) with blur */}
      <div
        className="fixed inset-0 bg-[#0B1F3A]/75 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Viewer Container */}
      <div
        className="relative z-10 w-full max-w-4xl max-h-[92vh] sm:max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-neutral-200 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 sm:px-6 sm:py-4.5 border-b border-neutral-200 bg-white shrink-0">
          <div className="flex items-center gap-3 min-w-0 pr-3">
            <div className="w-10 h-10 rounded-xl bg-[#0B1F3A]/5 text-[#1557B0] flex items-center justify-center shrink-0 border border-neutral-200/60">
              <FileText className="w-5 h-5 text-[#1557B0]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3
                  id="document-modal-title"
                  className="text-base sm:text-lg font-bold text-[#0B1F3A] truncate"
                >
                  {title}
                </h3>
                {badge && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/60 shrink-0">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    {badge}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#5F6878] truncate mt-0.5">
                {documentType}
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="text-neutral-400 hover:text-[#0B1F3A] hover:bg-neutral-100 p-2 rounded-xl transition-colors cursor-pointer shrink-0"
            aria-label={`Close ${title} viewer`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content - Internal scrolling, preserves complete original document */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#F7F8FA] p-4 sm:p-6 lg:p-8 flex items-start justify-center">
          {isPdf ? (
            <div className="w-full h-[70vh] rounded-xl overflow-hidden shadow-xs border border-neutral-200 bg-white">
              <iframe
                src={documentUrl}
                title={title}
                className="w-full h-full border-0"
              />
            </div>
          ) : (
            <div className="w-full flex justify-center">
              <img
                src={documentUrl}
                alt={`Official Certificate: ${title}`}
                className="w-auto h-auto max-w-full rounded-xl shadow-lg border border-neutral-200/80 object-contain transition-opacity duration-300"
                loading="lazy"
              />
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-5 py-3.5 sm:px-6 bg-white border-t border-neutral-200 shrink-0 gap-3">
          <a
            href={documentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1557B0] hover:text-[#0B1F3A] transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Open in New Tab</span>
          </a>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="text-xs font-semibold px-4 py-2 border-neutral-300 text-neutral-700 hover:bg-neutral-50"
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

export default DocumentViewerModal;
