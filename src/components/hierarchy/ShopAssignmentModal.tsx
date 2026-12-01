import React, { useState, useEffect } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import { Alert } from '../ui/Alert';
import { Spinner } from '../ui/Spinner';
import { Badge } from '../ui/Badge';
import { RetailShopItem, HierarchyUserItem, hierarchyService } from '../../services/hierarchyService';
import { Store, AlertTriangle } from 'lucide-react';

interface LocationOption {
  id: number;
  location_name: string;
  base_name: string;
}

interface ShopAssignmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  shop: RetailShopItem | null;
}

export const ShopAssignmentModal: React.FC<ShopAssignmentModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  shop,
}) => {
  const [bsms, setBsms] = useState<HierarchyUserItem[]>([]);
  const [loadingBsms, setLoadingBsms] = useState(false);
  const [selectedBsmId, setSelectedBsmId] = useState<string>('');

  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmStep, setConfirmStep] = useState<boolean>(false);
  const [actionType, setActionType] = useState<'ASSIGN' | 'REASSIGN' | 'UNASSIGN'>('ASSIGN');

  // Load active BSMs and reset initial state when modal opens
  useEffect(() => {
    if (isOpen) {
      setError(null);
      setConfirmStep(false);
      setSelectedLocationId('');
      setLocations([]);

      if (shop?.bsm_id) {
        setSelectedBsmId(String(shop.bsm_id));
      } else {
        setSelectedBsmId('');
      }

      const fetchBsms = async () => {
        setLoadingBsms(true);
        try {
          const res = await hierarchyService.getHierarchyUsers({
            role: 'BSM',
            status: 'Active',
            limit: 100,
          });
          if (res.success && res.data?.users) {
            setBsms(res.data.users);
          }
        } catch (err: any) {
          console.error('Failed to load BSMs:', err);
        } finally {
          setLoadingBsms(false);
        }
      };

      fetchBsms();
    }
  }, [isOpen, shop]);

  // Load locations dynamically whenever selectedBsmId changes
  useEffect(() => {
    if (!isOpen || !selectedBsmId) {
      setLocations([]);
      setSelectedLocationId('');
      setLoadingLocations(false);
      return;
    }

    let isMounted = true;
    setLoadingLocations(true);
    setSelectedLocationId(''); // Reset previously selected territory whenever Silver changes

    fetch(`/api/locations?bsm_id=${selectedBsmId}`)
      .then((res) => res.json())
      .then((data) => {
        if (!isMounted) return;
        if (data.success && Array.isArray(data.locations)) {
          setLocations(data.locations);

          // Preselect territory if current shop is assigned to this Silver and territory is still valid
          if (
            shop?.bsm_id &&
            String(shop.bsm_id) === selectedBsmId &&
            shop.location_id &&
            data.locations.some((l: LocationOption) => l.id === shop.location_id)
          ) {
            setSelectedLocationId(String(shop.location_id));
          } else {
            setSelectedLocationId('');
          }
        } else {
          setLocations([]);
          setSelectedLocationId('');
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Failed to load locations for Silver:', err);
        setLocations([]);
        setSelectedLocationId('');
      })
      .finally(() => {
        if (isMounted) setLoadingLocations(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, selectedBsmId, shop?.bsm_id, shop?.location_id]);

  if (!shop) return null;

  const currentBsmId = shop.bsm_id ? String(shop.bsm_id) : '';
  const currentLocationId = shop.location_id ? String(shop.location_id) : '';
  const hasCurrentBsm = Boolean(shop.bsm_id);

  // Validate territory belongs to selected Silver
  const isValidTerritorySelected = Boolean(
    selectedLocationId &&
    locations.some((l) => String(l.id) === selectedLocationId)
  );

  // Check if both Silver and Territory remain unchanged
  const isAssignmentUnchanged = Boolean(
    hasCurrentBsm &&
    selectedBsmId === currentBsmId &&
    selectedLocationId === currentLocationId
  );

  const isSubmitDisabled = Boolean(
    loading ||
    loadingBsms ||
    loadingLocations ||
    !selectedBsmId ||
    !selectedLocationId ||
    locations.length === 0 ||
    !isValidTerritorySelected ||
    isAssignmentUnchanged
  );

  const handleInitiateAction = (type: 'ASSIGN' | 'REASSIGN' | 'UNASSIGN') => {
    setError(null);

    if (type === 'UNASSIGN') {
      setActionType('UNASSIGN');
      setConfirmStep(true);
      return;
    }

    if (!selectedBsmId) {
      setError('Please select a target Silver Manager to assign this shop to.');
      return;
    }

    if (!selectedLocationId || !isValidTerritorySelected) {
      setError('Please select a valid territory location assigned to this Silver Manager.');
      return;
    }

    if (isAssignmentUnchanged) {
      setError('The shop is already assigned to this Silver Manager and Territory Location.');
      return;
    }

    setActionType(hasCurrentBsm ? 'REASSIGN' : 'ASSIGN');
    setConfirmStep(true);
  };

  const handleExecuteAssignment = async () => {
    setLoading(true);
    setError(null);

    try {
      const targetBsmId = actionType === 'UNASSIGN' ? null : parseInt(selectedBsmId, 10);
      const targetLocationId = actionType === 'UNASSIGN' ? null : parseInt(selectedLocationId, 10);
      const res = await hierarchyService.assignShopBsm(shop.id, targetBsmId, targetLocationId);

      if (res.success) {
        onSuccess();
        onClose();
      } else {
        setError(res.message || 'Failed to update shop assignment');
        setConfirmStep(false);
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred');
      setConfirmStep(false);
    } finally {
      setLoading(false);
    }
  };

  const selectedBsmObj = bsms.find((b) => String(b.id) === selectedBsmId);
  const selectedLocationObj = locations.find((l) => String(l.id) === selectedLocationId);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <Store className="w-5 h-5 text-[#1557B0]" />
          <span>Assign Silver to Shop</span>
        </div>
      }
      description={`Manage territory assignment for ${shop.shop_name} (ID: ${shop.id})`}
      size="md"
      footer={
        <div className="flex items-center justify-between w-full">
          {hasCurrentBsm && !confirmStep && (
            <Button
              variant="outline"
              type="button"
              className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
              onClick={() => handleInitiateAction('UNASSIGN')}
              disabled={loading}
            >
              Unassign Silver
            </Button>
          )}

          <div className="flex items-center gap-3 ml-auto">
            <Button
              variant="outline"
              type="button"
              onClick={() => (confirmStep ? setConfirmStep(false) : onClose())}
              disabled={loading}
            >
              {confirmStep ? 'Back' : 'Cancel'}
            </Button>

            {confirmStep ? (
              <Button
                variant={actionType === 'UNASSIGN' ? 'danger' : 'primary'}
                type="button"
                onClick={handleExecuteAssignment}
                disabled={loading}
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <Spinner size="sm" />
                    <span>Confirming...</span>
                  </span>
                ) : (
                  <span>
                    {actionType === 'UNASSIGN'
                      ? 'Confirm Unassignment'
                      : actionType === 'REASSIGN'
                      ? 'Confirm Reassignment'
                      : 'Confirm Assignment'}
                  </span>
                )}
              </Button>
            ) : (
              <Button
                variant="primary"
                type="button"
                onClick={() => handleInitiateAction(hasCurrentBsm ? 'REASSIGN' : 'ASSIGN')}
                disabled={isSubmitDisabled}
              >
                {hasCurrentBsm ? 'Reassign Silver' : 'Assign Silver'}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {error && (
          <Alert type="error" title="Assignment Error" isDismissible onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        {/* Shop Overview Card */}
        <div className="bg-[#F7F8FA] border border-[#EEF1F4] rounded-xl p-4 space-y-2">
          <div className="flex items-start justify-between">
            <div>
              <h4 className="text-sm font-bold text-[#172033]">{shop.shop_name}</h4>
              <p className="text-xs text-[#5F6878]">Owner: {shop.owner_name} • Phone: {shop.contact_no}</p>
              <p className="text-xs text-[#5F6878]">Location: {shop.city}, {shop.district}</p>
            </div>
            <Badge variant={hasCurrentBsm ? 'info' : 'neutral'} size="sm">
              {hasCurrentBsm ? 'Assigned' : 'Unassigned'}
            </Badge>
          </div>

          <div className="pt-2 border-t border-[#DDE2E8] space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#5F6878]">Current Silver:</span>
              <span className="font-semibold text-[#172033]">
                {shop.bsm_name ? `${shop.bsm_name} (${shop.bsm_phone || ''})` : 'None (Unassigned)'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#5F6878]">Current Territory:</span>
              <span className="font-semibold text-[#172033]">
                {shop.location_name ? shop.location_name : 'None (Unassigned)'}
              </span>
            </div>
          </div>
        </div>

        {/* Step 1: Selector View */}
        {!confirmStep ? (
          <div className="space-y-4 pt-2">
            {/* Silver Manager Selector */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#172033] uppercase tracking-wider">
                Select Silver Manager *
              </label>

              {loadingBsms ? (
                <div className="py-4 text-center">
                  <Spinner size="sm" />
                  <p className="text-xs text-[#5F6878] mt-2">Loading active Silver Managers...</p>
                </div>
              ) : bsms.length === 0 ? (
                <Alert type="warning" title="No Active Silver Managers">
                  No active Silver users are available in the system. Create or activate a Silver Manager first.
                </Alert>
              ) : (
                <Select
                  value={selectedBsmId}
                  onChange={(e) => setSelectedBsmId(e.target.value)}
                  disabled={loading}
                >
                  <option value="">-- Choose an Active Silver Manager --</option>
                  {bsms.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name} ({b.phone})
                    </option>
                  ))}
                </Select>
              )}

              <p className="text-xs text-[#8E98A8]">
                Only Active Silver Managers in the corporate hierarchy can be assigned retail shops.
              </p>
            </div>

            {/* Territory Location Selector */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#172033] uppercase tracking-wider">
                Territory Location *
              </label>

              {!selectedBsmId ? (
                <Select disabled value="">
                  <option value="">Select Territory Location</option>
                </Select>
              ) : loadingLocations ? (
                <div className="py-3 text-center">
                  <Spinner size="sm" />
                  <p className="text-xs text-[#5F6878] mt-1.5">Loading assigned territories...</p>
                </div>
              ) : locations.length === 0 ? (
                <div className="space-y-2">
                  <Select disabled value="">
                    <option value="">Select Territory Location</option>
                  </Select>
                  <Alert type="warning">
                    No territories assigned to this Silver.
                  </Alert>
                </div>
              ) : (
                <Select
                  value={selectedLocationId}
                  onChange={(e) => setSelectedLocationId(e.target.value)}
                  disabled={loading}
                >
                  <option value="">Select Territory Location</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={String(loc.id)}>
                      {loc.location_name}
                    </option>
                  ))}
                </Select>
              )}

              <p className="text-xs text-[#8E98A8]">
                Only locations assigned to the selected Silver Manager can be chosen.
              </p>
            </div>
          </div>
        ) : (
          /* Step 2: Confirmation View */
          <div className="py-3 space-y-3">
            <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 space-y-1">
                <p className="font-bold text-sm">Please confirm this assignment change</p>
                {actionType === 'UNASSIGN' ? (
                  <p>
                    Are you sure you want to unassign <strong>{shop.shop_name}</strong> from{' '}
                    <strong>{shop.bsm_name || 'current Silver Manager'}</strong>? This shop will no longer appear in the Silver Manager’s operational territory reports.
                  </p>
                ) : (
                  <p>
                    Are you sure you want to {hasCurrentBsm ? 'reassign' : 'assign'}{' '}
                    <strong>{shop.shop_name}</strong> to{' '}
                    <strong>{selectedBsmObj ? `${selectedBsmObj.name} (${selectedBsmObj.phone || ''})` : 'the selected Silver Manager'}</strong>
                    {selectedLocationObj ? (
                      <> in territory <strong>"{selectedLocationObj.location_name}"</strong></>
                    ) : null}?
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default ShopAssignmentModal;
