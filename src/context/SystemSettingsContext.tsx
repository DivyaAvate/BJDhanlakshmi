import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { Info } from 'lucide-react';

export interface SystemSettings {
  apply_revenue_adjustment: boolean;
  revenue_adjustment_percentage?: number;
  revenue_adjustment_factor?: number;
  pause_operations: boolean;
  updated_at?: string;
}

interface SystemSettingsContextType {
  settings: SystemSettings;
  applyRevenueAdjustment: boolean;
  pauseOperations: boolean;
  loading: boolean;
  error: string | null;
  updateSettings: (updates: Partial<SystemSettings>) => Promise<{ success: boolean; error?: string }>;
  refreshSettings: () => Promise<void>;
  formatAdjustedRevenue: (amount: number | string | null | undefined, alreadyAdjusted?: boolean) => string;
  getRevenueLabel: (baseLabel: string) => string;
  revenueTooltip: string;
}

const SystemSettingsContext = createContext<SystemSettingsContextType | undefined>(undefined);

export const REVENUE_TOOLTIP_TEXT = "Displayed revenue: Administrative display adjustment is active. Underlying ledger, payment records, and invoice amounts remain unaltered.";

export const RevenueTooltip: React.FC<{ className?: string; tooltipText?: string }> = ({ className = '', tooltipText = REVENUE_TOOLTIP_TEXT }) => {
  return (
    <span
      className={`inline-flex items-center text-amber-600 hover:text-amber-800 cursor-help transition-colors ${className}`}
      title={tooltipText}
      aria-label={tooltipText}
    >
      <Info className="w-3.5 h-3.5 shrink-0" />
    </span>
  );
};

export const SystemSettingsProvider: React.FC<{ children: ReactNode; initialSettings?: Partial<SystemSettings> }> = ({ children, initialSettings }) => {
  const [settings, setSettings] = useState<SystemSettings>({
    apply_revenue_adjustment: Boolean(initialSettings?.apply_revenue_adjustment),
    revenue_adjustment_percentage: initialSettings?.revenue_adjustment_percentage ?? 10,
    revenue_adjustment_factor: initialSettings?.revenue_adjustment_factor ?? 0.9,
    pause_operations: Boolean(initialSettings?.pause_operations),
    updated_at: initialSettings?.updated_at
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSettings = useCallback(async () => {
    try {
      const token =
        sessionStorage.getItem('admin_token') ||
        localStorage.getItem('token') ||
        localStorage.getItem('adminToken') ||
        '';

      // If admin token is available, query admin endpoint for authoritative full settings
      if (token) {
        try {
          const res = await fetch('/api/admin/system-settings', {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.ok) {
            const data = await res.json();
            if (data.success && data.settings) {
              setSettings({
                apply_revenue_adjustment: Boolean(data.settings.apply_revenue_adjustment),
                revenue_adjustment_percentage: Number(data.settings.revenue_adjustment_percentage ?? 10),
                revenue_adjustment_factor: Number(data.settings.revenue_adjustment_factor ?? 0.9),
                pause_operations: Boolean(data.settings.pause_operations),
                updated_at: data.settings.updated_at
              });
              setError(null);
              setLoading(false);
              return;
            }
          }
        } catch {
          // Fall back to public status endpoint
        }
      }

      // Public status endpoint fallback
      const statusRes = await fetch('/api/system-status');
      if (statusRes.ok) {
        const statusData = await statusRes.json();
        if (statusData.success) {
          setSettings({
            apply_revenue_adjustment: Boolean(statusData.apply_revenue_adjustment),
            revenue_adjustment_percentage: Number(statusData.revenue_adjustment_percentage ?? 10),
            revenue_adjustment_factor: Number(statusData.revenue_adjustment_factor ?? 0.9),
            pause_operations: Boolean(statusData.pause_operations),
            updated_at: statusData.updated_at
          });
          setError(null);
        }
      }
    } catch (err: any) {
      console.error('[SystemSettings] Failed to fetch system status:', err);
      setError(err.message || 'Failed to fetch settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();

    // Poll status periodically (every 15 seconds) so any change applies dynamically across browser tabs
    const interval = setInterval(fetchSettings, 15000);
    return () => clearInterval(interval);
  }, [fetchSettings]);

  const updateSettings = async (updates: Partial<SystemSettings>): Promise<{ success: boolean; error?: string }> => {
    try {
      const token =
        sessionStorage.getItem('admin_token') ||
        localStorage.getItem('token') ||
        localStorage.getItem('adminToken') ||
        '';

      if (!token) {
        return { success: false, error: 'Unauthorized: Admin authentication token required' };
      }

      const res = await fetch('/api/admin/system-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(updates)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || 'Failed to update settings');
      }

      setSettings({
        apply_revenue_adjustment: Boolean(data.settings.apply_revenue_adjustment),
        revenue_adjustment_percentage: Number(data.settings.revenue_adjustment_percentage ?? 10),
        revenue_adjustment_factor: Number(data.settings.revenue_adjustment_factor ?? 0.9),
        pause_operations: Boolean(data.settings.pause_operations),
        updated_at: data.settings.updated_at
      });

      return { success: true };
    } catch (err: any) {
      console.error('[SystemSettings] Update failed:', err);
      return { success: false, error: err.message || 'Network error' };
    }
  };

  /**
   * Formats revenue for display.
   * If alreadyAdjusted is true (e.g. from backend API that already applied reduction factor),
   * it formats without multiplying again, strictly preventing double reduction!
   * If alreadyAdjusted is false and apply_revenue_adjustment is ON, applies configured factor once.
   */
  const formatAdjustedRevenue = useCallback((
    amount: number | string | null | undefined,
    alreadyAdjusted: boolean = false
  ): string => {
    const num = Number(amount || 0);
    if (isNaN(num)) return '₹0.00';

    let finalAmount = num;
    if (!alreadyAdjusted && settings.apply_revenue_adjustment) {
      const factor = settings.revenue_adjustment_factor ?? 0.9;
      finalAmount = Math.round(num * factor * 100) / 100;
    }

    return `₹${finalAmount.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
  }, [settings.apply_revenue_adjustment, settings.revenue_adjustment_factor]);

  /**
   * Generates display label for revenue metrics.
   */
  const getRevenueLabel = useCallback((baseLabel: string): string => {
    return baseLabel.trim();
  }, []);

  return (
    <SystemSettingsContext.Provider
      value={{
        settings,
        applyRevenueAdjustment: settings.apply_revenue_adjustment,
        pauseOperations: settings.pause_operations,
        loading,
        error,
        updateSettings,
        refreshSettings: fetchSettings,
        formatAdjustedRevenue,
        getRevenueLabel,
        revenueTooltip: REVENUE_TOOLTIP_TEXT
      }}
    >
      {children}
    </SystemSettingsContext.Provider>
  );
};

export const useSystemSettings = (): SystemSettingsContextType => {
  const context = useContext(SystemSettingsContext);
  if (!context) {
    throw new Error('useSystemSettings must be used within a SystemSettingsProvider');
  }
  return context;
};
