import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Settings, Key } from 'lucide-react';

export default function SettingsView() {
  const { t } = useTranslation();
  const [pinData, setPinData] = useState({ currentPin: '', newPin: '', confirmPin: '' });
  const [successMsg, setSuccessMsg] = useState('');

  const handlePinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setPinData(prev => ({ ...prev, [name]: value }));
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinData.newPin !== pinData.confirmPin) {
      alert(t('settings.pinMismatch'));
      return;
    }
    try {
      const retailer = JSON.parse(localStorage.getItem('retailer') || '{}');
      const res = await fetch('/api/retailer/change-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: retailer.id, old_pin: pinData.currentPin, new_pin: pinData.newPin })
      });
      if (res.ok) {
        setPinData({ currentPin: '', newPin: '', confirmPin: '' });
        setSuccessMsg(t('settings.pinUpdated'));
        setTimeout(() => setSuccessMsg(''), 3000);
      } else {
        alert("Failed to update PIN");
      }
    } catch (err) {
      alert(t('settings.connectionFailed'));
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex justify-between items-center bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F3A] border-b-0 flex items-center gap-2">
            <Settings className="w-6 h-6 text-[#1557B0]" /> {t('settings.title')}
          </h2>
          <p className="text-neutral-500 text-sm mt-1">{t('settings.subtitle')}</p>
        </div>
      </div>

      {successMsg && <div className="bg-emerald-50 text-emerald-700 p-4 rounded-xl border border-emerald-200 font-semibold">{successMsg}</div>}

      <div className="max-w-xl mx-auto bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="bg-[#F7F8FA] border-b border-gray-200 p-6 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1557B0]/10 flex items-center justify-center text-[#1557B0]">
            <Key className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-[#0B1F3A]">{t('settings.changeAccessPIN')}</h3>
            <p className="text-xs text-neutral-500">{t('settings.changePINSubtitle')}</p>
          </div>
        </div>

        <form onSubmit={handlePinSubmit} className="p-6 space-y-5">
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1.5">{t('settings.currentPIN')}</label>
            <input required type="password" name="currentPin" value={pinData.currentPin} onChange={handlePinChange} className="w-full px-4 py-3 bg-[#F7F8FA] border border-gray-200 rounded-xl tracking-widest outline-none focus:border-[#1557B0] focus:ring-2 focus:ring-[#1557B0]/20 transition-all" placeholder="••••" />
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1.5">{t('settings.newPIN')}</label>
            <input required type="password" name="newPin" value={pinData.newPin} onChange={handlePinChange} className="w-full px-4 py-3 bg-[#F7F8FA] border border-gray-200 rounded-xl tracking-widest outline-none focus:border-[#1557B0] focus:ring-2 focus:ring-[#1557B0]/20 transition-all" placeholder="••••" />
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1.5">{t('settings.confirmNewPIN')}</label>
            <input required type="password" name="confirmPin" value={pinData.confirmPin} onChange={handlePinChange} className="w-full px-4 py-3 bg-[#F7F8FA] border border-gray-200 rounded-xl tracking-widest outline-none focus:border-[#1557B0] focus:ring-2 focus:ring-[#1557B0]/20 transition-all" placeholder="••••" />
          </div>
          <button type="submit" className="w-full py-3.5 bg-[#1557B0] hover:bg-[#1557B0]/90 text-white font-bold rounded-xl shadow-md transition-colors">{t('settings.updatePIN')}</button>
        </form>
      </div>
    </div>
  );
}