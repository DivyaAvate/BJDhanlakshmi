import React, { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Store,
  User,
  Phone,
  Mail,
  MapPin,
  Building,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  FileText,
  Lock
} from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Input from '../ui/Input';
import Alert from '../ui/Alert';
import Badge from '../ui/Badge';
import SearchableSelect from '../SearchableSelect';
import { sanitizeMobileInput, isValidIndianMobile } from '../../utils/mobileValidation';
import { updateHierarchyShop, UpdateShopPayload } from '../../services/hierarchyPortalService';

export interface EditRetailerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updatedData?: any) => void;
  shop: any;
  mode: 'retailer' | 'bsm' | 'admin';
}

const CATEGORY_OPTIONS = [
  'Gold Shop',
  'Mobile Shop',
  'Clothes & Apparel',
  'Furniture Shop',
  'Kirana Shop',
  'Petrol Pump',
  'Two Wheeler Showroom',
  'Restaurant',
  'Others',
].map((c) => ({ value: c, label: c }));

export default function EditRetailerModal({
  isOpen,
  onClose,
  onSuccess,
  shop,
  mode,
}: EditRetailerModalProps) {
  const { t } = useTranslation();

  // Primary fields state
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [contactNo, setContactNo] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [address, setAddress] = useState('');
  const [pin, setPin] = useState('');
  const [country, setCountry] = useState('India');

  // Address fields state (text inputs)
  const [state, setState] = useState('');
  const [district, setDistrict] = useState('');
  const [taluka, setTaluka] = useState('');
  const [city, setCity] = useState('');

  // UI status
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Populate data when modal opens or shop changes
  useEffect(() => {
    if (isOpen && shop) {
      setError(null);
      setSuccessMessage(null);

      const sName = shop.shop_name || shop.shopName || '';
      const oName = shop.owner_name || shop.ownerName || '';
      const cNo = shop.contact_no || shop.mobile || '';
      const em = shop.email || '';
      const cat = shop.category || '';
      const gst = shop.gst_number || shop.gstNumber || '';
      const addr = shop.address || '';
      const pCode = shop.pin || shop.pin_code || '';
      const ctry = shop.country || 'India';

      setShopName(sName);
      setOwnerName(oName);
      setContactNo(cNo);
      setEmail(em);
      setCategory(cat);
      setGstNumber(gst);
      setAddress(addr);
      setPin(pCode);
      setCountry(ctry);

      setState(shop.state || '');
      setDistrict(shop.district || '');
      setTaluka(shop.taluka || '');
      setCity(shop.city || '');
    }
  }, [isOpen, shop]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    // 1. Validation
    const cleanShopName = shopName.trim();
    if (!cleanShopName || cleanShopName.length < 2) {
      setError(t('validation.shopNameRequired', 'Shop name is required and must be at least 2 characters.'));
      return;
    }

    const cleanOwnerName = ownerName.trim();
    if (!cleanOwnerName || cleanOwnerName.length < 2) {
      setError(t('validation.ownerNameRequired', 'Owner name is required and must be at least 2 characters.'));
      return;
    }

    const cleanContact = sanitizeMobileInput(contactNo);
    if (!cleanContact) {
      setError(t('validation.mobileRequired', 'Mobile number is required.'));
      return;
    }

    if (!isValidIndianMobile(cleanContact)) {
      setError(t('validation.mobileInvalid', 'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.'));
      return;
    }

    const cleanEmail = email.trim();
    if (cleanEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(cleanEmail)) {
        setError(t('validation.emailInvalid', 'Invalid email address format.'));
        return;
      }
    }

    const cleanPin = pin.trim();
    if (cleanPin && !/^[0-9]{4,6}$/.test(cleanPin)) {
      setError(t('validation.pinInvalid', 'PIN / Postal Code must be 4 to 6 numeric digits.'));
      return;
    }

    setSubmitting(true);

    let finalAddress = address.trim();
    if (cleanPin && !finalAddress.includes(cleanPin)) {
      finalAddress = finalAddress ? `${finalAddress}, PIN: ${cleanPin}` : `PIN: ${cleanPin}`;
    }

    const payload: UpdateShopPayload = {
      shop_name: cleanShopName,
      owner_name: cleanOwnerName,
      contact_no: cleanContact,
      address: finalAddress || null,
      state: state.trim() || null,
      district: district.trim() || null,
      taluka: taluka.trim() || null,
      city: city.trim() || null,
      country: country.trim() || 'India',
      category: category.trim() || null,
      gst_number: gstNumber.trim().toUpperCase() || null,
      email: cleanEmail || null,
    };

    try {
      if (mode === 'retailer') {
        // Retailer Panel: calls PUT /api/retailer/profile
        const retailerToken = localStorage.getItem('retailerToken');
        const storedRetailer = JSON.parse(localStorage.getItem('retailer') || '{}');

        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };

        if (retailerToken) {
          headers['Authorization'] = `Bearer ${retailerToken}`;
        }
        if (storedRetailer?.id) {
          headers['x-retailer-id'] = String(storedRetailer.id);
        }
        if (storedRetailer?.contact_no) {
          headers['x-retailer-contact'] = String(storedRetailer.contact_no);
        }
        if (storedRetailer?.pin) {
          headers['x-retailer-pin'] = String(storedRetailer.pin);
        }

        const res = await fetch('/api/retailer/profile', {
          method: 'PUT',
          headers,
          body: JSON.stringify({
            id: storedRetailer?.id || shop?.id,
            ...payload,
          }),
        });

        const data = await res.json();
        if (!res.ok || data.error || !data.success) {
          setError(data.error || data.message || 'Failed to update retailer profile');
          setSubmitting(false);
          return;
        }

        // Update local session data so header and UI reflect changes
        if (data.retailer) {
          localStorage.setItem('retailer', JSON.stringify({
            ...storedRetailer,
            ...data.retailer,
          }));
        }
        if (data.token) {
          localStorage.setItem('retailerToken', data.token);
        }

        setSuccessMessage('Your profile has been updated successfully!');
        setTimeout(() => {
          onSuccess(data.retailer);
          onClose();
        }, 1200);
      } else {
        // BSM & Admin Panels: calls PUT /api/hierarchy/shops/:id
        const shopId = Number(shop.id);
        const res = await updateHierarchyShop(shopId, payload);

        if (!res.success || !res.data?.shop) {
          setError(res.message || 'Failed to update retailer profile');
          setSubmitting(false);
          return;
        }

        setSuccessMessage(`Retailer "${cleanShopName}" updated successfully!`);
        setTimeout(() => {
          onSuccess(res.data?.shop);
          onClose();
        }, 1200);
      }
    } catch (err: any) {
      console.error('Edit Retailer submission error:', err);
      setError(err.message || 'Network error while updating profile. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const modalTitle =
    mode === 'retailer'
      ? t('profile.editProfile', 'Edit Retailer Profile')
      : `Edit Retailer — ${shop?.shop_name || 'Merchant Shop'}`;

  const assignedLocationName =
    shop?.location_name || shop?.locationName || (shop?.location_id ? `Territory #${shop.location_id}` : 'Unassigned (Historical)');

  const assignedSilverName =
    shop?.silver_name || shop?.bsm_name || (shop?.bsm_id ? `Silver Manager #${shop.bsm_id}` : 'Unassigned');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2 text-[#0B1F3A]">
          <Store className="w-5 h-5 text-[#1557B0]" />
          <span className="font-bold text-lg">{modalTitle}</span>
        </div>
      }
      description={
        mode === 'retailer'
          ? 'Update your store details and official communication address.'
          : 'Modify verified business and address details for this authorized retailer.'
      }
      size="xl"
      closeOnOutsideClick={!submitting}
    >
      <form onSubmit={handleSubmit} className="space-y-6 pt-2 pb-1">
        {/* Error / Success Feedback */}
        {error && (
          <Alert type="error" title="Update Failed">
            {error}
          </Alert>
        )}

        {successMessage && (
          <Alert type="success" title="Success">
            {successMessage}
          </Alert>
        )}

        {/* ── Territory & Assignment Safety Context (Read-Only) ── */}
        <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl p-4 space-y-2">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 leading-relaxed">
              <strong className="font-semibold block text-amber-950">
                Territory & Silver Hierarchy Isolation
              </strong>
              <span>
                Address details below are strictly for customer contact and invoicing. Assigned operational
                territory and Silver Manager cannot be modified here.
                {mode === 'admin' && ' Reassignment is handled via the dedicated "Reassign Silver" workflow.'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-amber-200/60 text-xs">
            <div>
              <span className="text-amber-800 font-medium">Assigned Territory Location:</span>
              <p className="font-bold text-[#0B1F3A] mt-0.5">{assignedLocationName}</p>
            </div>
            <div>
              <span className="text-amber-800 font-medium">Assigned Silver Manager:</span>
              <p className="font-bold text-[#0B1F3A] mt-0.5">{assignedSilverName}</p>
            </div>
          </div>
        </div>

        {/* ── Section 1: Business Information ── */}
        <div className="space-y-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5 border-b border-gray-100 pb-2">
            <Store className="w-3.5 h-3.5 text-[#1557B0]" />
            <span>Store & Ownership</span>
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Input
                label="Shop / Business Name *"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="e.g. Laxmi Jewellers"
                disabled={submitting}
              />
            </div>

            <div>
              <Input
                label="Owner / Contact Person Name *"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g. Ramesh Patil"
                disabled={submitting}
              />
            </div>

            <div>
              <SearchableSelect
                label="Store Category"
                value={category}
                onChange={(val) => setCategory(val)}
                placeholder="Select category"
                options={CATEGORY_OPTIONS}
                disabled={submitting}
              />
            </div>

            <div>
              <Input
                label="GSTIN (Optional)"
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                placeholder="22AAAAA0000A1Z5"
                className="uppercase tracking-wider font-mono text-xs"
                disabled={submitting}
              />
            </div>
          </div>
        </div>

        {/* ── Section 2: Contact Details ── */}
        <div className="space-y-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5 border-b border-gray-100 pb-2">
            <Phone className="w-3.5 h-3.5 text-[#1557B0]" />
            <span>Contact & Login Credentials</span>
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-600 mb-1.5 flex items-center justify-between">
                <span>Mobile Number (Login Identifier)</span>
                <span className="flex items-center gap-1 text-[11px] font-semibold text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200">
                  <Lock className="w-3 h-3 text-neutral-500" />
                  Read-Only
                </span>
              </label>
              <div className="w-full px-3.5 py-2.5 bg-neutral-100/90 border border-neutral-200 rounded-lg text-neutral-700 font-mono font-medium text-sm flex items-center justify-between cursor-not-allowed select-none">
                <span>{contactNo || '—'}</span>
                <Lock className="w-4 h-4 text-neutral-400" />
              </div>
              <p className="text-[11px] text-neutral-500 mt-1">
                Permanent login identifier. Phone numbers cannot be edited.
              </p>
            </div>

            <div>
              <Input
                label="Email Address (Optional)"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="shop@example.com"
                helperText="Used for receipts and billing notifications."
                disabled={submitting}
              />
            </div>
          </div>
        </div>

        {/* ── Section 3: Address Details ── */}
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#1557B0]" />
              <span>Address Details</span>
            </h4>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <Input
                label="Street Address / Building / Landmark"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop No. 4, Main Bazaar Road"
                disabled={submitting}
              />
            </div>

            <div>
              <Input
                label="State"
                placeholder="Enter State"
                value={state}
                onChange={(e) => setState(e.target.value)}
                disabled={submitting}
              />
            </div>

            <div>
              <Input
                label="District"
                placeholder="Enter District"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                disabled={submitting}
              />
            </div>

            <div>
              <Input
                label="Taluka / Tehsil"
                placeholder="Enter Taluka / Tehsil"
                value={taluka}
                onChange={(e) => setTaluka(e.target.value)}
                disabled={submitting}
              />
            </div>

            <div>
              <Input
                label="Village / City"
                placeholder="Enter Village / City"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                disabled={submitting}
              />
            </div>

            <div>
              <Input
                label="PIN / Postal Code"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                placeholder="416001"
                maxLength={6}
                disabled={submitting}
              />
            </div>

            <div>
              <Input
                label="Country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="India"
                disabled={submitting}
              />
            </div>
          </div>
        </div>

        {/* ── Form Actions ── */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={submitting}
            className="px-6 font-semibold shadow-xs"
          >
            Save Changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}
