import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { hierarchyService, HierarchyUserItem } from '../services/hierarchyService';

export const DIAMOND_SCOPE_STORAGE_KEY = 'dhanlakshmi_admin_diamond_scope';

export interface DiamondScopeContextType {
  /**
   * The raw selected value: 'ALL' or the stringified numeric ID (e.g. '472').
   */
  selectedDiamond: string;
  /**
   * The numeric ID of the selected Diamond manager, or null when 'ALL' is selected.
   */
  selectedDiamondId: number | null;
  /**
   * True if 'ALL' Diamonds are selected (global scope).
   */
  isAllDiamonds: boolean;
  /**
   * The active Diamond user object corresponding to selectedDiamondId, or null if 'ALL'.
   */
  selectedDiamondUser: HierarchyUserItem | null;
  /**
   * List of all active Diamond (ZSM) managers loaded dynamically from the backend hierarchy API.
   */
  diamonds: HierarchyUserItem[];
  /**
   * Loading state for the active Diamond managers list.
   */
  loading: boolean;
  /**
   * Error message if fetching active Diamonds failed.
   */
  error: string | null;
  /**
   * Set the selected Diamond scope by ID or 'ALL'.
   */
  setSelectedDiamond: (value: string | number) => void;
  /**
   * Re-fetch active Diamonds from the server.
   */
  refreshDiamonds: () => Promise<void>;
  /**
   * Convenience query parameters for subsequent API requests in later phases.
   * Returns `{ zsm_id: string }` if a specific Diamond is selected, or `{}` if 'ALL'.
   */
  scopeQueryParams: { zsm_id?: string };
  /**
   * Convenience request headers for subsequent API requests in later phases.
   * Returns `{ 'X-Diamond-Scope': string }` if a specific Diamond is selected, or `{}` if 'ALL'.
   */
  scopeHeader: Record<string, string>;
}

const DiamondScopeContext = createContext<DiamondScopeContextType | undefined>(undefined);

function getInitialScope(): string {
  try {
    const saved = localStorage.getItem(DIAMOND_SCOPE_STORAGE_KEY);
    if (saved && saved.trim() !== '') {
      return saved.trim();
    }
  } catch {
    // LocalStorage may be unavailable in private browsing mode or SSR
  }
  return 'ALL';
}

export const DiamondScopeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedDiamond, setSelectedDiamondState] = useState<string>(getInitialScope);
  const [diamonds, setDiamonds] = useState<HierarchyUserItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDiamonds = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await hierarchyService.getHierarchyUsers(
        {
          role: 'ZSM',
          status: 'Active',
          limit: 100,
          zsm_id: 'ALL',
        },
        {
          headers: {
            'X-Diamond-Scope': 'ALL',
          },
        }
      );

      if (res.success && res.data?.users) {
        // Sort stably by ID ascending
        const sorted = [...res.data.users].sort((a, b) => a.id - b.id);
        setDiamonds(sorted);

        // Validate currently selected Diamond against loaded active Diamonds
        setSelectedDiamondState((current) => {
          if (current !== 'ALL') {
            const exists = sorted.some((d) => String(d.id) === current);
            if (!exists) {
              // Stale, deleted, or deactivated Diamond: safely fall back to ALL
              try {
                localStorage.setItem(DIAMOND_SCOPE_STORAGE_KEY, 'ALL');
              } catch {
                // Ignore storage write error
              }
              return 'ALL';
            }
          }
          return current;
        });
      } else {
        setError(res.message || 'Failed to load Diamond managers');
      }
    } catch (err: any) {
      console.error('Failed to load active Diamonds for global scope:', err);
      setError(err?.message || 'Network error loading Diamond managers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDiamonds();
  }, [fetchDiamonds]);

  const setSelectedDiamond = useCallback(
    (value: string | number) => {
      const normalized = String(value).trim();
      if (!normalized || normalized.toUpperCase() === 'ALL') {
        setSelectedDiamondState('ALL');
        try {
          localStorage.setItem(DIAMOND_SCOPE_STORAGE_KEY, 'ALL');
        } catch {
          // Ignore storage write error
        }
        return;
      }

      // Check if the value corresponds to a valid loaded Diamond
      const matched = diamonds.find((d) => String(d.id) === normalized);
      if (matched) {
        setSelectedDiamondState(String(matched.id));
        try {
          localStorage.setItem(DIAMOND_SCOPE_STORAGE_KEY, String(matched.id));
        } catch {
          // Ignore storage write error
        }
      } else {
        // If not in currently loaded diamonds (e.g. invalid), fall back safely to ALL
        console.warn(`Attempted to select unknown or inactive Diamond ID: ${normalized}. Defaulting to ALL.`);
        setSelectedDiamondState('ALL');
        try {
          localStorage.setItem(DIAMOND_SCOPE_STORAGE_KEY, 'ALL');
        } catch {
          // Ignore storage write error
        }
      }
    },
    [diamonds]
  );

  const isAllDiamonds = selectedDiamond === 'ALL';
  const selectedDiamondId = useMemo(() => {
    if (isAllDiamonds) return null;
    const parsed = Number(selectedDiamond);
    return Number.isFinite(parsed) ? parsed : null;
  }, [isAllDiamonds, selectedDiamond]);

  const selectedDiamondUser = useMemo(() => {
    if (isAllDiamonds || selectedDiamondId === null) return null;
    return diamonds.find((d) => d.id === selectedDiamondId) || null;
  }, [isAllDiamonds, selectedDiamondId, diamonds]);

  const scopeQueryParams = useMemo<{ zsm_id?: string }>(() => {
    const params: { zsm_id?: string } = {};
    if (!isAllDiamonds && selectedDiamondId !== null) {
      params.zsm_id = String(selectedDiamondId);
    }
    return params;
  }, [isAllDiamonds, selectedDiamondId]);

  const scopeHeader = useMemo<Record<string, string>>(() => {
    const headers: Record<string, string> = {};
    if (!isAllDiamonds && selectedDiamondId !== null) {
      headers['X-Diamond-Scope'] = String(selectedDiamondId);
    }
    return headers;
  }, [isAllDiamonds, selectedDiamondId]);

  const contextValue = useMemo<DiamondScopeContextType>(
    () => ({
      selectedDiamond,
      selectedDiamondId,
      isAllDiamonds,
      selectedDiamondUser,
      diamonds,
      loading,
      error,
      setSelectedDiamond,
      refreshDiamonds: fetchDiamonds,
      scopeQueryParams,
      scopeHeader,
    }),
    [
      selectedDiamond,
      selectedDiamondId,
      isAllDiamonds,
      selectedDiamondUser,
      diamonds,
      loading,
      error,
      setSelectedDiamond,
      fetchDiamonds,
      scopeQueryParams,
      scopeHeader,
    ]
  );

  return (
    <DiamondScopeContext.Provider value={contextValue}>
      {children}
    </DiamondScopeContext.Provider>
  );
};

export function useAdminDiamondScope(): DiamondScopeContextType {
  const context = useContext(DiamondScopeContext);
  if (!context) {
    throw new Error('useAdminDiamondScope must be used within a DiamondScopeProvider');
  }
  return context;
}
