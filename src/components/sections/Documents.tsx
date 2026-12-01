import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, ShieldCheck, Award } from 'lucide-react';
import { DocumentCard } from '../documents/DocumentCard';
import { DocumentViewerModal } from '../documents/DocumentViewerModal';

export default function Documents() {
  const { t } = useTranslation();
  const [activeDoc, setActiveDoc] = useState<string | null>(null);

  // Exact documents already exposed by the existing public application
  const docs = [
    {
      id: 'shop_act',
      title: t('documents.shopAct', 'Shop Act Registration'),
      img: '/uploads/shop_act.jpg',
      documentType: t('documents.shopActType', 'Commercial Establishment License'),
      description: t(
        'documents.shopActDesc',
        'Registered under the Maharashtra Shops and Establishments (Regulation of Employment and Conditions of Service) Act.'
      ),
      badge: t('documents.verifiedBadge', 'Official Record'),
      icon: Award,
    },
    {
      id: 'udyam',
      title: t('documents.udyam', 'Udyam MSME Registration'),
      img: '/uploads/udyam.jpg',
      documentType: t('documents.udyamType', 'Government of India MSME Certificate'),
      description: t(
        'documents.udyamDesc',
        'Ministry of Micro, Small and Medium Enterprises national enterprise certification.'
      ),
      badge: t('documents.verifiedBadge', 'Official Record'),
      icon: ShieldCheck,
    },
    {
      id: 'gst',
      title: t('documents.gst', 'GST Registration'),
      img: '/uploads/gst.jpg',
      documentType: t('documents.gstType', 'Goods and Services Tax Identification'),
      description: t(
        'documents.gstDesc',
        'Government of India Goods and Services Tax registration under the Central Goods and Services Tax Act.'
      ),
      badge: t('documents.verifiedBadge', 'Official Record'),
      icon: FileText,
    },
  ];

  const selectedDoc = docs.find((d) => d.img === activeDoc);

  return (
    <section id="documents" className="py-20 lg:py-28 bg-[#F7F8FA] border-b border-neutral-200">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="max-w-3xl mx-auto text-center mb-16 space-y-3">
          <span className="text-xs font-bold tracking-widest text-[#1557B0] uppercase">
            COMPLIANCE & LEGAL
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#0B1F3A] tracking-tight leading-tight">
            {t('documents.title', 'Official Registrations')}
          </h2>
          <p className="text-base sm:text-lg text-[#5F6878] leading-relaxed pt-1">
            {t(
              'documents.subtitle',
              'Public enterprise credentials and business registrations for stakeholder verification.'
            )}
          </p>
        </div>

        {/* Compact Premium Document Cards Grid (No raw document images exposed directly on page) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
          {docs.map((doc) => (
            <DocumentCard
              key={doc.id}
              id={doc.id}
              title={doc.title}
              documentType={doc.documentType}
              description={doc.description}
              badge={doc.badge}
              icon={doc.icon}
              buttonLabel={t('documents.viewDocument', 'View Document')}
              onView={() => setActiveDoc(doc.img)}
            />
          ))}
        </div>

      </div>

      {/* Premium Lightbox Modal Viewer */}
      <DocumentViewerModal
        isOpen={Boolean(activeDoc)}
        onClose={() => setActiveDoc(null)}
        documentUrl={activeDoc}
        title={selectedDoc?.title || t('documents.previewTitle', 'Document Viewer')}
        documentType={selectedDoc?.documentType}
        badge={selectedDoc?.badge}
      />
    </section>
  );
}
