

import { useTranslation } from 'react-i18next';

export function AdminPayments() {
  const { t } = useTranslation();

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      <h2 className="text-2xl font-bold">
        {t('adminPayments.title')}
      </h2>

      <p className="mt-4 text-gray-600">
        {t('adminPayments.subtitle')}
      </p>
    </div>
  );
}