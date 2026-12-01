import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Phone, 
  Mail, 
  User, 
  MapPin, 
  Save, 
  RotateCcw, 
  CheckCircle2, 
  AlertCircle,
  KeyRound,
  Lock,
  Eye,
  EyeOff
} from 'lucide-react';

import { PageHeader } from '../../components/layout/PageHeader';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '../../components/ui/Card';
import Badge, { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import Skeleton from '../../components/ui/Skeleton';
import Alert from '../../components/ui/Alert';

import HierarchyDashboardLayout from '../../components/hierarchy/dashboard/HierarchyDashboardLayout';
import {
  getHierarchyManagerLabel
} from '../../config/hierarchyRoles';

import {
  HierarchyCurrentUser,
  getHierarchyMe,
  updateHierarchyProfile,
  changeHierarchyPin,
  hierarchyLogout
} from '../../services/hierarchyPortalService';
import { getOperatorLoginRoute } from '../../utils/authSession';

interface ProfileFormData {
  full_name: string;
  phone: string;
  email: string;
  pin_code: string;
  address: string;
}

interface FormErrors {
  full_name?: string;
  phone?: string;
  email?: string;
  pin_code?: string;
  address?: string;
}

export default function HierarchyProfilePage() {
  const navigate = useNavigate();

  const [user, setUser] = useState<HierarchyCurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [serverError, setServerError] = useState('');

  const [formData, setFormData] = useState<ProfileFormData>({
    full_name: '',
    phone: '',
    email: '',
    pin_code: '',
    address: ''
  });

  const [initialData, setInitialData] = useState<ProfileFormData>({
    full_name: '',
    phone: '',
    email: '',
    pin_code: '',
    address: ''
  });

  const [errors, setErrors] = useState<FormErrors>({});

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    setLoading(true);
    setFetchError('');
    try {
      const res = await getHierarchyMe();
      if (res.success && res.data?.user) {
        const u = res.data.user;
        setUser(u);
        const initial: ProfileFormData = {
          full_name: u.full_name || '',
          phone: u.phone || u.mobile || '',
          email: u.email || '',
          pin_code: u.pin_code || '',
          address: u.address || ''
        };
        setFormData(initial);
        setInitialData(initial);
      } else {
        navigate(getOperatorLoginRoute());
      }
    } catch {
      setFetchError('Failed to load profile details. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = () => {
    const route = getOperatorLoginRoute();
    hierarchyLogout();
    navigate(route);
  };

  const isDirty = 
    formData.full_name !== initialData.full_name ||
    formData.email !== initialData.email ||
    formData.pin_code !== initialData.pin_code ||
    formData.address !== initialData.address;

  const validate = (): boolean => {
    const errs: FormErrors = {};

    // Full name validation: min 2, max 255
    const cleanName = formData.full_name.trim();
    if (!cleanName) {
      errs.full_name = 'Full name is required';
    } else if (cleanName.length < 2) {
      errs.full_name = 'Full name must be at least 2 characters';
    } else if (cleanName.length > 255) {
      errs.full_name = 'Full name cannot exceed 255 characters';
    }

    // Email validation: optional, but must be valid format if provided
    const cleanEmail = formData.email.trim();
    if (cleanEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(cleanEmail)) {
        errs.email = 'Please enter a valid email address';
      }
    }

    // PIN code validation: optional, max 10 chars
    const cleanPin = formData.pin_code.trim();
    if (cleanPin && cleanPin.length > 10) {
      errs.pin_code = 'PIN code cannot exceed 10 characters';
    }

    // Address validation: optional, max 500 chars
    const cleanAddress = formData.address.trim();
    if (cleanAddress && cleanAddress.length > 500) {
      errs.address = 'Address cannot exceed 500 characters';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage('');
    setServerError('');

    if (!validate()) {
      return;
    }

    setSaving(true);
    try {
      const payload = {
        full_name: formData.full_name.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim() ? formData.email.trim() : null,
        pin_code: formData.pin_code.trim() ? formData.pin_code.trim() : null,
        address: formData.address.trim() ? formData.address.trim() : null
      };

      const res = await updateHierarchyProfile(payload);
      if (res.success && res.data?.user) {
        const updated = res.data.user;
        setUser(updated);
        const newInitial: ProfileFormData = {
          full_name: updated.full_name || '',
          phone: updated.phone || updated.mobile || '',
          email: updated.email || '',
          pin_code: updated.pin_code || '',
          address: updated.address || ''
        };
        setFormData(newInitial);
        setInitialData(newInitial);
        setErrors({});
        setSuccessMessage('Your profile changes have been saved successfully.');
      } else {
        setServerError(res.message || 'Failed to update profile.');
      }
    } catch (err: any) {
      setServerError(err?.message || 'A network error occurred while updating profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setFormData({ ...initialData });
    setErrors({});
    setServerError('');
    setSuccessMessage('');
  };

  // ── Change Login PIN State & Handlers ──
  const [pinFormData, setPinFormData] = useState({
    current_pin: '',
    new_pin: '',
    confirm_pin: '',
  });
  const [showCurrentPin, setShowCurrentPin] = useState(false);
  const [showNewPin, setShowNewPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [pinSuccessMessage, setPinSuccessMessage] = useState('');
  const [pinServerError, setPinServerError] = useState('');
  const [pinErrors, setPinErrors] = useState<{
    current_pin?: string;
    new_pin?: string;
    confirm_pin?: string;
  }>({});

  const validatePinForm = (): boolean => {
    const errs: { current_pin?: string; new_pin?: string; confirm_pin?: string } = {};

    const cleanCurrent = pinFormData.current_pin.trim();
    if (!cleanCurrent) {
      errs.current_pin = 'Current PIN is required';
    }

    const cleanNew = pinFormData.new_pin.trim();
    if (!cleanNew) {
      errs.new_pin = 'New PIN is required';
    } else if (!/^\d{4}$/.test(cleanNew)) {
      errs.new_pin = 'New PIN must be exactly 4 numeric digits';
    } else if (cleanNew === cleanCurrent) {
      errs.new_pin = 'New PIN must be different from current PIN';
    }

    const cleanConfirm = pinFormData.confirm_pin.trim();
    if (!cleanConfirm) {
      errs.confirm_pin = 'Please confirm your new PIN';
    } else if (cleanNew !== cleanConfirm) {
      errs.confirm_pin = 'New PIN and Confirm New PIN do not match';
    }

    setPinErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinSuccessMessage('');
    setPinServerError('');

    if (!validatePinForm()) {
      return;
    }

    setSavingPin(true);
    try {
      const res = await changeHierarchyPin({
        current_pin: pinFormData.current_pin.trim(),
        new_pin: pinFormData.new_pin.trim(),
        confirm_pin: pinFormData.confirm_pin.trim(),
      });

      if (res.success) {
        setPinSuccessMessage(res.message || 'Login PIN updated successfully.');
        setPinFormData({
          current_pin: '',
          new_pin: '',
          confirm_pin: '',
        });
        setPinErrors({});
      } else {
        setPinServerError(res.message || 'Failed to update PIN. Please verify your current PIN.');
      }
    } catch (err: any) {
      setPinServerError(err?.message || 'A network error occurred while updating PIN.');
    } finally {
      setSavingPin(false);
    }
  };

  const handlePinReset = () => {
    setPinFormData({
      current_pin: '',
      new_pin: '',
      confirm_pin: '',
    });
    setPinErrors({});
    setPinServerError('');
    setPinSuccessMessage('');
  };

  const getRoleBadgeVariant = (role?: string) => {
    switch (role) {
      case 'ZSM':
        return 'danger';
      case 'RSM':
        return 'accent';
      case 'ASM':
        return 'primary';
      case 'BSM':
        return 'success';
      default:
        return 'default';
    }
  };

  return (
    <HierarchyDashboardLayout user={user}>
      <div className="space-y-6 max-w-4xl pb-12">
        <PageHeader
          title="Profile Settings"
          subtitle="View and update your personal contact details and security credentials"
          actions={
            <Button variant="danger" size="sm" onClick={handleSignOut} className="text-xs">
              Sign Out
            </Button>
          }
        />

        {fetchError && (
          <Alert type="error" title="Profile Load Error">
            {fetchError}
          </Alert>
        )}

        {successMessage && (
          <Alert type="success" title="Changes Saved">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
          </Alert>
        )}

        {serverError && (
          <Alert type="error" title="Update Failed">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{serverError}</span>
            </div>
          </Alert>
        )}

        {loading ? (
          <Card className="p-6 space-y-4">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-64" />
            <div className="grid grid-cols-2 gap-4 pt-4">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          </Card>
        ) : (
          <div className="space-y-6">
            {/* ── Profile Summary Banner ── */}
            <Card>
              <CardHeader className="pb-4 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-xl bg-[#1557B0]/15 text-[#1557B0] border border-[#1557B0]/30 flex items-center justify-center font-bold text-xl shadow-xs">
                    {user?.full_name 
                      ? user.full_name.charAt(0).toUpperCase() 
                      : user?.name 
                      ? user.name.charAt(0).toUpperCase() 
                      : 'M'}
                  </div>
                  <div>
                    <CardTitle className="text-lg font-bold text-neutral-900">
                      {user?.full_name || user?.name}
                    </CardTitle>
                    <CardDescription className="text-xs text-neutral-600 mt-0.5">
                      System Identifier: <span className="font-semibold text-neutral-800">{user?.name}</span> • Manager ID #{user?.id}
                    </CardDescription>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={getRoleBadgeVariant(user?.role)} size="md" className="font-bold">
                    {getHierarchyManagerLabel(user?.role)}
                  </Badge>
                  <StatusBadge status={user?.status || 'Active'} />
                </div>
              </CardHeader>
            </Card>

            {/* ── Self-Service Profile Edit Form ── */}
            <Card>
              <CardHeader className="pb-4 border-b border-neutral-100">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-bold text-neutral-900 flex items-center gap-2">
                      <User className="w-5 h-5 text-[#1557B0]" />
                      Personal Information & Contact Details
                    </CardTitle>
                    <CardDescription className="text-xs text-neutral-500 mt-1">
                      Edit your full name, mobile number, email, address, and postal code. Changes are validated and saved securely.
                    </CardDescription>
                  </div>
                  {isDirty && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                      Unsaved Changes
                    </span>
                  )}
                </div>
              </CardHeader>

              <CardContent className="pt-6">
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {/* Full Name */}
                    <div className="sm:col-span-2">
                      <Input
                        id="full_name"
                        label="Full Name *"
                        required
                        value={formData.full_name}
                        onChange={(e) => {
                          setFormData({ ...formData, full_name: e.target.value });
                          if (errors.full_name) setErrors({ ...errors, full_name: undefined });
                        }}
                        placeholder="Enter your full name (e.g. Ramesh Kumar Sharma)"
                        leftIcon={<User className="w-4 h-4 text-neutral-500" />}
                        error={errors.full_name}
                        helperText="Your official real name as shown in hierarchy records"
                        disabled={saving}
                      />
                    </div>

                    {/* Phone / Mobile (Permanent Login ID - Read-Only) */}
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1.5 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-[#1557B0]" />
                          Registered Mobile Number
                        </span>
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-neutral-500 bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200">
                          <Lock className="w-3 h-3 text-neutral-500" />
                          Read-Only
                        </span>
                      </label>
                      <div className="w-full px-3.5 py-2.5 bg-neutral-100/90 border border-neutral-200 rounded-lg text-neutral-800 font-mono font-medium text-sm flex items-center justify-between cursor-not-allowed select-none">
                        <span>{formData.phone || initialData.phone || '—'}</span>
                        <Lock className="w-4 h-4 text-neutral-400" />
                      </div>
                      <p className="text-[11px] text-neutral-500 mt-1">
                        Mandatory login identifier. Phone number modifications are strictly locked.
                      </p>
                    </div>

                    {/* Email */}
                    <div>
                      <Input
                        id="email"
                        label="Email Address"
                        type="email"
                        value={formData.email}
                        onChange={(e) => {
                          setFormData({ ...formData, email: e.target.value });
                          if (errors.email) setErrors({ ...errors, email: undefined });
                        }}
                        placeholder="e.g. manager@dhanlakshmi.com"
                        leftIcon={<Mail className="w-4 h-4 text-neutral-500" />}
                        error={errors.email}
                        helperText="Used for system notifications and reports"
                        disabled={saving}
                      />
                    </div>

                    {/* PIN Code */}
                    <div>
                      <Input
                        id="pin_code"
                        label="PIN Code"
                        maxLength={10}
                        value={formData.pin_code}
                        onChange={(e) => {
                          setFormData({ ...formData, pin_code: e.target.value });
                          if (errors.pin_code) setErrors({ ...errors, pin_code: undefined });
                        }}
                        placeholder="e.g. 400001"
                        leftIcon={<MapPin className="w-4 h-4 text-neutral-500" />}
                        error={errors.pin_code}
                        helperText="Postal PIN code for your jurisdiction"
                        disabled={saving}
                      />
                    </div>

                    {/* Address */}
                    <div className="sm:col-span-2">
                      <Textarea
                        id="address"
                        label="Physical Address"
                        rows={3}
                        value={formData.address}
                        onChange={(e) => {
                          setFormData({ ...formData, address: e.target.value });
                          if (errors.address) setErrors({ ...errors, address: undefined });
                        }}
                        placeholder="Enter your operating office or residential address"
                        error={errors.address}
                        helperText="Maximum 500 characters"
                        disabled={saving}
                      />
                    </div>
                  </div>

                  {/* Form Action Buttons */}
                  <div className="pt-4 border-t border-neutral-100 flex flex-col sm:flex-row items-center justify-end gap-3">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleCancel}
                      disabled={saving || !isDirty}
                      leftIcon={<RotateCcw className="w-4 h-4" />}
                      className="w-full sm:w-auto"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      isLoading={saving}
                      disabled={saving || !isDirty}
                      leftIcon={<Save className="w-4 h-4" />}
                      className="w-full sm:w-auto min-w-[140px]"
                    >
                      Save Changes
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* ── Security & Change Login PIN ── */}
            <Card>
              <CardHeader className="pb-4 border-b border-neutral-100">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-bold text-neutral-900 flex items-center gap-2">
                      <KeyRound className="w-5 h-5 text-[#1557B0]" />
                      Security & Change Login PIN
                    </CardTitle>
                    <CardDescription className="text-xs text-neutral-500 mt-1">
                      Update your 4-digit personal sign-in PIN. Your current PIN is verified securely before the change takes effect.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pt-6">
                {pinSuccessMessage && (
                  <Alert type="success" title="PIN Updated Successfully" className="mb-5">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{pinSuccessMessage}</span>
                    </div>
                  </Alert>
                )}

                {pinServerError && (
                  <Alert type="error" title="PIN Update Failed" className="mb-5">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                      <span>{pinServerError}</span>
                    </div>
                  </Alert>
                )}

                <form onSubmit={handlePinSubmit} className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    {/* Current PIN */}
                    <div>
                      <Input
                        id="current_pin"
                        label="Current PIN *"
                        required
                        type={showCurrentPin ? 'text' : 'password'}
                        inputMode="numeric"
                        maxLength={4}
                        autoComplete="current-password"
                        value={pinFormData.current_pin}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                          setPinFormData({ ...pinFormData, current_pin: val });
                          if (pinErrors.current_pin) setPinErrors({ ...pinErrors, current_pin: undefined });
                        }}
                        placeholder="Current 4-digit PIN"
                        leftIcon={<Lock className="w-4 h-4 text-neutral-500" />}
                        rightIcon={
                          <button
                            type="button"
                            onClick={() => setShowCurrentPin(!showCurrentPin)}
                            className="text-neutral-400 hover:text-neutral-600 focus:outline-none p-1 transition-colors"
                            aria-label={showCurrentPin ? 'Hide Current PIN' : 'Show Current PIN'}
                            tabIndex={-1}
                          >
                            {showCurrentPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        }
                        error={pinErrors.current_pin}
                        helperText="Your existing 4-digit login PIN"
                        disabled={savingPin}
                      />
                    </div>

                    {/* New PIN */}
                    <div>
                      <Input
                        id="new_pin"
                        label="New PIN *"
                        required
                        type={showNewPin ? 'text' : 'password'}
                        inputMode="numeric"
                        maxLength={4}
                        autoComplete="new-password"
                        value={pinFormData.new_pin}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                          setPinFormData({ ...pinFormData, new_pin: val });
                          if (pinErrors.new_pin) setPinErrors({ ...pinErrors, new_pin: undefined });
                        }}
                        placeholder="New 4-digit PIN"
                        leftIcon={<KeyRound className="w-4 h-4 text-neutral-500" />}
                        rightIcon={
                          <button
                            type="button"
                            onClick={() => setShowNewPin(!showNewPin)}
                            className="text-neutral-400 hover:text-neutral-600 focus:outline-none p-1 transition-colors"
                            aria-label={showNewPin ? 'Hide New PIN' : 'Show New PIN'}
                            tabIndex={-1}
                          >
                            {showNewPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        }
                        error={pinErrors.new_pin}
                        helperText="Must be exactly 4 numeric digits"
                        disabled={savingPin}
                      />
                    </div>

                    {/* Confirm New PIN */}
                    <div>
                      <Input
                        id="confirm_pin"
                        label="Confirm New PIN *"
                        required
                        type={showConfirmPin ? 'text' : 'password'}
                        inputMode="numeric"
                        maxLength={4}
                        autoComplete="new-password"
                        value={pinFormData.confirm_pin}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                          setPinFormData({ ...pinFormData, confirm_pin: val });
                          if (pinErrors.confirm_pin) setPinErrors({ ...pinErrors, confirm_pin: undefined });
                        }}
                        placeholder="Re-enter new PIN"
                        leftIcon={<KeyRound className="w-4 h-4 text-neutral-500" />}
                        rightIcon={
                          <button
                            type="button"
                            onClick={() => setShowConfirmPin(!showConfirmPin)}
                            className="text-neutral-400 hover:text-neutral-600 focus:outline-none p-1 transition-colors"
                            aria-label={showConfirmPin ? 'Hide Confirm PIN' : 'Show Confirm PIN'}
                            tabIndex={-1}
                          >
                            {showConfirmPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        }
                        error={pinErrors.confirm_pin}
                        helperText="Must match new PIN"
                        disabled={savingPin}
                      />
                    </div>
                  </div>

                  {/* Form Action Buttons */}
                  <div className="pt-4 border-t border-neutral-100 flex flex-col sm:flex-row items-center justify-end gap-3">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handlePinReset}
                      disabled={savingPin || (!pinFormData.current_pin && !pinFormData.new_pin && !pinFormData.confirm_pin)}
                      leftIcon={<RotateCcw className="w-4 h-4" />}
                      className="w-full sm:w-auto"
                    >
                      Clear
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      isLoading={savingPin}
                      disabled={savingPin || !pinFormData.current_pin || !pinFormData.new_pin || !pinFormData.confirm_pin}
                      leftIcon={<Lock className="w-4 h-4" />}
                      className="w-full sm:w-auto min-w-[140px]"
                    >
                      Change PIN
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </HierarchyDashboardLayout>
  );
}
