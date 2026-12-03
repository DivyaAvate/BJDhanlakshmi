import React, { useState, useEffect } from 'react';
import { Wallet, Save, Percent, AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function AdminCommissions() {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<{ level: number; percentage: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetchSettings();
  }, []);

  const getAuthHeaders = (): Record<string, string> => {
    const token = sessionStorage.getItem('admin_token') || localStorage.getItem('admin_token') || localStorage.getItem('token') || '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/admin/commission-settings', {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        // Ensure 4 levels exist in UI even if DB is empty
        const defaultLevels = [
          { level: 1, percentage: 20 },
          { level: 2, percentage: 15 },
          { level: 3, percentage: 10 },
          { level: 4, percentage: 5 },
        ];
        
        if (data && data.length > 0) {
          // Merge fetched data with defaults
          const merged = defaultLevels.map(dl => {
            const found = data.find((d: any) => d.level === dl.level);
            return found ? { ...dl, percentage: Number(found.percentage) } : dl;
          });
          setSettings(merged);
        } else {
          setSettings(defaultLevels);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handlePercentageChange = (level: number, value: string) => {
    const numValue = parseFloat(value);
    setSettings(prev => prev.map(s => s.level === level ? { ...s, percentage: isNaN(numValue) ? 0 : numValue } : s));
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage('');
    try {
      const res = await fetch('/api/admin/commission-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ settings })
      });
      if (res.ok) {
        setMessage(t('adminCommissionSettings.successMsg'));
        setTimeout(() => setMessage(''), 3000);
      } else {
        setMessage('Failed to save settings.');
      }
    } catch (err) {
      console.error(err);
      setMessage('Network error while saving.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex justify-between items-center bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-saffron/10 rounded-xl">
            <Wallet className="w-8 h-8 text-saffron" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">{t('adminCommissionSettings.title')}</h2>
            <p className="text-gray-500 text-sm mt-1">{t('adminCommissionSettings.subtitle')}</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-start gap-3 p-4 bg-blue-50 border border-blue-100 rounded-xl mb-8">
          <AlertCircle className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-blue-900 mb-1">{t('adminCommissionSettings.howItWorks')}</h4>
            <p className="text-sm text-blue-800">
              {t('adminCommissionSettings.howItWorksDesc')}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-gray-500">Loading settings...</div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {settings.map((setting) => (
                <div key={setting.level} className="relative">
                  <label className="block text-sm font-bold text-gray-700 mb-2">
                    {t(`adminCommissionSettings.level${setting.level}`)}
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={setting.percentage}
                      onChange={(e) => handlePercentageChange(setting.level, e.target.value)}
                      className="w-full pl-4 pr-12 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-saffron focus:border-saffron outline-none text-lg font-bold text-gray-900"
                    />
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400">
                      <Percent className="w-5 h-5" />
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-2">
                    {setting.level === 1 ? t('adminCommissionSettings.directReferrer') : `${t('adminCommissionSettings.uplineLevel')} ${setting.level})`}
                  </p>
                </div>
              ))}
            </div>

            <div className="pt-6 border-t border-gray-100 flex items-center justify-between">
              <div>
                {message && (
                  <p className={`font-bold ${message.includes('success') ? 'text-green-600' : 'text-red-600'}`}>
                    {message}
                  </p>
                )}
              </div>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-2 bg-saffron text-white px-8 py-3 rounded-xl font-bold shadow-lg shadow-saffron/20 hover:bg-saffron/90 transition-all disabled:opacity-50"
              >
                <Save className="w-5 h-5" />
                {saving ? 'Saving...' : t('adminCommissionSettings.btnSave')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
