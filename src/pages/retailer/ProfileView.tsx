import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Store, Phone, MapPin, Mail, ShieldCheck, Edit3 } from 'lucide-react';
import EditRetailerModal from '../../components/retailer/EditRetailerModal';

export default function ProfileView() {
  const { t } = useTranslation();
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [profileData, setProfileData] = useState<any>({
    shopName: t('adminCommon.loading', 'Loading...'),
    ownerName: '',
    category: '',
    gstNumber: '',
    mobile: '',
    email: '',
    address: '',
    taluka: '',
    city: '',
    district: '',
    state: '',
    pin: '',
    country: '',
    eventFees: '',
    locationName: '',
    silverName: '',
  });

  const loadProfile = () => {
    const retailer = JSON.parse(localStorage.getItem('retailer') || '{}');
    if (retailer?.id) {
      fetch(`/api/retailer/profile?id=${retailer.id}`)
        .then((res) => res.json())
        .then((data) => {
          if (data && !data.error) {
            setProfileData({
              id: data.id,
              shop_name: data.shop_name || '',
              shopName: data.shop_name || '',
              owner_name: data.owner_name || '',
              ownerName: data.owner_name || '',
              contact_no: data.contact_no || '',
              mobile: data.contact_no || '',
              address: data.address || '',
              category: data.category || '',
              gst_number: data.gst_number || '',
              gstNumber: data.gst_number || '',
              email: data.email || '',
              city: data.city || '',
              taluka: data.taluka || '',
              district: data.district || '',
              state: data.state || '',
              pin: data.pin || '',
              country: data.country || 'India',
              eventFees: data.event_fees || '',
              location_name: data.location_name || '',
              locationName: data.location_name || '',
              silver_name: data.silver_name || data.bsm_name || '',
              silverName: data.silver_name || data.bsm_name || '',
            });
          }
        })
        .catch((err) => console.error('Error fetching retailer profile:', err));
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex justify-between items-center bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div>
          <h2 className="text-2xl font-bold text-[#0B1F3A]">{t('profile.title', 'My Profile')}</h2>
          <p className="text-neutral-500 text-sm mt-1">
            {t('profile.subtitle', 'Manage your shop information and business credentials')}
          </p>
        </div>
        <button
          onClick={() => setIsEditModalOpen(true)}
          className="px-4 py-2.5 bg-[#1557B0] hover:bg-[#1557B0]/90 text-white rounded-xl font-bold transition-colors shadow-sm flex items-center gap-2 cursor-pointer"
        >
          <Edit3 className="w-4 h-4" />
          <span>{t('profile.editProfile', 'Edit Profile')}</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 space-y-6">
        <h4 className="text-lg font-bold text-[#0B1F3A] flex items-center gap-2 border-b border-gray-100 pb-3">
          <Store className="w-5 h-5 text-[#1557B0]" /> {t('profile.keyInfo', 'Store Information')}
        </h4>
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">{t('profile.shopName', 'Shop Name')}</label>
            <input
              className="w-full px-4 py-2.5 bg-[#F7F8FA] border border-gray-200 rounded-xl text-neutral-900 font-medium outline-none"
              value={profileData.shopName}
              readOnly
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">{t('profile.ownerName', 'Owner Name')}</label>
            <input
              className="w-full px-4 py-2.5 bg-[#F7F8FA] border border-gray-200 rounded-xl text-neutral-900 font-medium outline-none"
              value={profileData.ownerName}
              readOnly
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">{t('profile.category', 'Category')}</label>
            <input
              className="w-full px-4 py-2.5 bg-[#F7F8FA] border border-gray-200 rounded-xl text-neutral-900 font-medium outline-none"
              value={profileData.category || 'General'}
              readOnly
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">{t('profile.gstNumber', 'GSTIN')}</label>
            <input
              className="w-full px-4 py-2.5 bg-[#F7F8FA] border border-gray-200 rounded-xl text-neutral-900 font-medium outline-none uppercase font-mono"
              value={profileData.gstNumber || 'Not Provided'}
              readOnly
            />
          </div>
        </div>

        <h4 className="text-lg font-bold text-[#0B1F3A] flex items-center gap-2 border-b border-gray-100 pb-3">
          <Phone className="w-5 h-5 text-[#1557B0]" /> {t('profile.contactDetails', 'Contact Details')}
        </h4>
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">{t('profile.mobileNumber', 'Mobile Number')}</label>
            <input
              className="w-full px-4 py-2.5 bg-[#F7F8FA] border border-gray-200 rounded-xl text-neutral-900 font-medium outline-none font-mono"
              value={profileData.mobile}
              readOnly
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">{t('profile.emailAddress', 'Email Address')}</label>
            <input
              className="w-full px-4 py-2.5 bg-[#F7F8FA] border border-gray-200 rounded-xl text-neutral-900 font-medium outline-none"
              value={profileData.email || 'Not Provided'}
              readOnly
            />
          </div>
        </div>

        <h4 className="text-lg font-bold text-[#0B1F3A] flex items-center gap-2 border-b border-gray-100 pb-3">
          <MapPin className="w-5 h-5 text-[#1557B0]" /> {t('profile.location', 'Location & Address')}
        </h4>
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">Assigned Territory Location</label>
            <input
              className="w-full px-4 py-2.5 bg-blue-50/50 border border-blue-200 rounded-xl text-[#1557B0] font-bold outline-none"
              value={profileData.locationName || 'Unassigned (Historical Merchant)'}
              readOnly
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">Assigned Silver Manager</label>
            <input
              className="w-full px-4 py-2.5 bg-emerald-50/50 border border-emerald-200 rounded-xl text-emerald-800 font-bold outline-none"
              value={profileData.silverName || 'Unassigned'}
              readOnly
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-semibold text-neutral-700 mb-1">{t('profile.streetAddress', 'Street Address')}</label>
            <input
              className="w-full px-4 py-2.5 bg-[#F7F8FA] border border-gray-200 rounded-xl text-neutral-900 font-medium outline-none"
              value={profileData.address || 'Not Provided'}
              readOnly
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">Taluka / Tehsil</label>
            <input
              className="w-full px-4 py-2.5 bg-[#F7F8FA] border border-gray-200 rounded-xl text-neutral-900 font-medium outline-none"
              value={profileData.taluka || '—'}
              readOnly
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">{t('profile.city', 'Village / City')}</label>
            <input
              className="w-full px-4 py-2.5 bg-[#F7F8FA] border border-gray-200 rounded-xl text-neutral-900 font-medium outline-none"
              value={profileData.city || '—'}
              readOnly
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">District</label>
            <input
              className="w-full px-4 py-2.5 bg-[#F7F8FA] border border-gray-200 rounded-xl text-neutral-900 font-medium outline-none"
              value={profileData.district || '—'}
              readOnly
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">{t('profile.state', 'State')}</label>
            <input
              className="w-full px-4 py-2.5 bg-[#F7F8FA] border border-gray-200 rounded-xl text-neutral-900 font-medium outline-none"
              value={profileData.state || '—'}
              readOnly
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">PIN / Postal Code</label>
            <input
              className="w-full px-4 py-2.5 bg-[#F7F8FA] border border-gray-200 rounded-xl text-neutral-900 font-medium outline-none font-mono"
              value={profileData.pin || '—'}
              readOnly
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-neutral-700 mb-1">Country</label>
            <input
              className="w-full px-4 py-2.5 bg-[#F7F8FA] border border-gray-200 rounded-xl text-neutral-900 font-medium outline-none"
              value={profileData.country || 'India'}
              readOnly
            />
          </div>
        </div>

        <div className="bg-[#F7F8FA] p-5 rounded-xl border border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <ShieldCheck className="w-6 h-6 text-emerald-600" />
            <div>
              <h4 className="font-bold text-[#0B1F3A]">{t('profile.accountSecurity', 'Account Security')}</h4>
              <p className="text-sm text-neutral-500">
                {t('profile.accountSecuritySubtitle', 'Your 4-6 digit secret PIN used for logging into the retailer portal.')}
              </p>
            </div>
          </div>
          <Link
            to="/dashboard/settings"
            className="px-4 py-2 bg-white border border-gray-200 hover:border-[#1557B0] shadow-xs rounded-lg text-sm font-semibold text-[#0B1F3A] transition-colors"
          >
            {t('profile.changePIN', 'Change Access PIN')}
          </Link>
        </div>
      </div>

      {/* ── Edit Retailer Profile Modal ── */}
      {isEditModalOpen && (
        <EditRetailerModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          onSuccess={() => {
            loadProfile();
          }}
          shop={profileData}
          mode="retailer"
        />
      )}
    </div>
  );
}