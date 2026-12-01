import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, ArrowLeft } from 'lucide-react';
import { Card } from '../components/ui/Card';

export default function PrivacyPage() {
  const { t } = useTranslation();

  return (
    <div className="pt-28 pb-24 bg-neutral-50 min-h-screen">
      <div className="container mx-auto px-4 sm:px-6 max-w-4xl">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-neutral-600 hover:text-primary-700 mb-8 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> {t('privacy.backToHome', 'Back to Home')}
        </Link>

        <Card variant="prestige" className="p-8 sm:p-12">
          {/* Header */}
          <div className="flex items-center gap-4 mb-8 pb-8 border-b border-neutral-200">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A] mb-1">
                {t('privacy.title', 'Privacy Policy')}
              </h1>
              <p className="text-xs sm:text-sm text-[#5F6878]">
                {t('privacy.lastUpdated', 'Data Protection & Governance')}
              </p>
            </div>
          </div>

          {/* Legal Content */}
          <div className="space-y-8 text-neutral-700 text-sm sm:text-base leading-relaxed">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3A] mb-2">
                {t('privacy.section1Title', '1. Information We Collect')}
              </h2>
              <p className="text-[#5F6878]">
                {t('privacy.section1Text')}
              </p>
            </div>

            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3A] mb-2">
                {t('privacy.section2Title', '2. How Information is Used')}
              </h2>
              <p className="text-[#5F6878]">
                {t('privacy.section2Text')}
              </p>
            </div>

            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3A] mb-2">
                {t('privacy.section3Title', '3. Data Security & Storage')}
              </h2>
              <p className="text-[#5F6878]">
                {t('privacy.section3Text')}
              </p>
            </div>

            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3A] mb-2">
                {t('privacy.section4Title', '4. Information Sharing & Third Parties')}
              </h2>
              <p className="text-[#5F6878]">
                {t('privacy.section4Text')}
              </p>
            </div>

            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#0B1F3A] mb-2">
                {t('privacy.section5Title', '5. Contact and Inquiries')}
              </h2>
              <p className="text-[#5F6878]">
                {t('privacy.section5Text')}
              </p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}