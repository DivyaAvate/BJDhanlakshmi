import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FileText, ArrowLeft } from 'lucide-react';
import { Card } from '../components/ui/Card';

export default function TermsPage() {
  const { t } = useTranslation();

  return (
    <div className="pt-28 pb-24 bg-neutral-50 min-h-screen">
      <div className="container mx-auto px-4 sm:px-6 max-w-4xl">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-neutral-600 hover:text-primary-700 mb-8 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> {t('terms.backToHome', 'Back to Home')}
        </Link>

        <Card variant="prestige" className="p-8 sm:p-12">
          {/* Header */}
          <div className="flex items-center gap-4 mb-8 pb-8 border-b border-neutral-200">
            <div className="w-14 h-14 rounded-2xl bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
              <FileText className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A] mb-1">
                {t('terms.title', 'Terms and Conditions')}
              </h1>
              <p className="text-xs sm:text-sm text-[#5F6878]">
                {t('terms.lastUpdated', 'Official Campaign Policy')}
              </p>
            </div>
          </div>

          {/* Legal Content */}
          <div className="space-y-8 text-neutral-700 text-sm sm:text-base leading-relaxed">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3A] mb-2">
                {t('terms.section1Title', '1. Platform Participation')}
              </h2>
              <p className="text-[#5F6878]">
                {t('terms.section1Text')}
              </p>
            </div>

            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3A] mb-2">
                {t('terms.section2Title', '2. Retailer Responsibilities')}
              </h2>
              <p className="text-[#5F6878]">
                {t('terms.section2Text')}
              </p>
            </div>

            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3A] mb-2">
                {t('terms.section3Title', '3. Coupon Issuance & Validation')}
              </h2>
              <p className="text-[#5F6878]">
                {t('terms.section3Text')}
              </p>
            </div>

            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3A] mb-2">
                {t('terms.section4Title', '4. Draw Execution & Winner Selection')}
              </h2>
              <p className="text-[#5F6878]">
                {t('terms.section4Text')}
              </p>
            </div>

            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3A] mb-2">
                {t('terms.section5Title', '5. Prize Handover & Claim Procedure')}
              </h2>
              <p className="text-[#5F6878]">
                {t('terms.section5Text')}
              </p>
            </div>

            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3A] mb-2">
                {t('terms.section6Title', '6. General Governance')}
              </h2>
              <p className="text-[#5F6878]">
                {t('terms.section6Text')}
              </p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}