/**
 * Centralized Hierarchy Role Display Mapping
 * 
 * Maps internal technical role identifiers (ZSM, RSM, ASM, BSM)
 * to user-facing business display names (Diamond, Platinum, Gold, Silver).
 * 
 * CRITICAL:
 * - Internal database roles, API parameters, JWT claims, and SQL scoping
 *   MUST ALWAYS remain 'ZSM' | 'RSM' | 'ASM' | 'BSM'.
 * - Use these helpers ONLY for UI display, labels, badges, headers, and friendly messages.
 */

export type InternalHierarchyRole = 'ZSM' | 'RSM' | 'ASM' | 'BSM';

import { LEVEL_LABELS, levelLabel, levelManagerLabel, levelPluralLabel } from '../utils/levelLabels';

export const HIERARCHY_ROLE_LABELS: Record<InternalHierarchyRole, string> = {
  ZSM: LEVEL_LABELS.ZSM,
  RSM: LEVEL_LABELS.RSM,
  ASM: LEVEL_LABELS.ASM,
  BSM: LEVEL_LABELS.BSM,
};

export const HIERARCHY_ROLE_PLURALS: Record<InternalHierarchyRole, string> = {
  ZSM: 'Diamond Managers',
  RSM: 'Platinum Managers',
  ASM: 'Gold Managers',
  BSM: 'Silver Managers',
};

export const HIERARCHY_ROLE_DESCRIPTIONS: Record<InternalHierarchyRole, string> = {
  ZSM: 'Diamond (Top Tier Zone Sales Leadership)',
  RSM: 'Platinum (Regional Operations Head)',
  ASM: 'Gold (Area Operations Manager)',
  BSM: 'Silver (Branch Direct Merchant Assignee)',
};

export interface HierarchyRoleDisplayConfig {
  name: string;
  managerLabel: string;
  portalLabel: string;
  dashboardLabel: string;
  teamLabel: string;
  pluralLabel: string;
  description: string;
  shortLabel: string;
}

/**
 * Authoritative business display mapping for operator portals and user-facing UI.
 * Never leaks internal technical identifiers (ZSM, RSM, ASM, BSM).
 */
export const HIERARCHY_ROLE_DISPLAY: Record<InternalHierarchyRole, HierarchyRoleDisplayConfig> = {
  ZSM: {
    name: 'Diamond',
    managerLabel: 'Diamond Manager',
    portalLabel: 'Diamond Portal',
    dashboardLabel: 'Diamond Dashboard',
    teamLabel: 'Diamond Team',
    pluralLabel: 'Diamond Managers',
    description: 'Diamond (Top Tier Zone Sales Leadership)',
    shortLabel: 'D',
  },
  RSM: {
    name: 'Platinum',
    managerLabel: 'Platinum Manager',
    portalLabel: 'Platinum Portal',
    dashboardLabel: 'Platinum Dashboard',
    teamLabel: 'Platinum Team',
    pluralLabel: 'Platinum Managers',
    description: 'Platinum (Regional Operations Head)',
    shortLabel: 'P',
  },
  ASM: {
    name: 'Gold',
    managerLabel: 'Gold Manager',
    portalLabel: 'Gold Portal',
    dashboardLabel: 'Gold Dashboard',
    teamLabel: 'Gold Team',
    pluralLabel: 'Gold Managers',
    description: 'Gold (Area Operations Manager)',
    shortLabel: 'G',
  },
  BSM: {
    name: 'Silver',
    managerLabel: 'Silver Manager',
    portalLabel: 'Silver Portal',
    dashboardLabel: 'Silver Dashboard',
    teamLabel: 'Silver Team',
    pluralLabel: 'Silver Managers',
    description: 'Silver (Branch Direct Merchant Assignee)',
    shortLabel: 'S',
  },
};

/**
 * Returns the full display configuration for a hierarchy role.
 */
export function getHierarchyRoleDisplay(role?: string | null): HierarchyRoleDisplayConfig | null {
  if (!role) return null;
  const upper = role.toUpperCase() as InternalHierarchyRole;
  return HIERARCHY_ROLE_DISPLAY[upper] || null;
}

/**
 * Returns the friendly business display name for a hierarchy role.
 * e.g., 'ZSM' -> 'Diamond', 'RSM' -> 'Platinum', 'ASM' -> 'Gold', 'BSM' -> 'Silver'
 */
export function getHierarchyRoleLabel(role?: string | null): string {
  if (!role) return '';
  return levelLabel(role);
}

/**
 * Returns the visible Manager label for a hierarchy role.
 * e.g., 'ZSM' -> 'Diamond Manager', 'RSM' -> 'Platinum Manager', 'ASM' -> 'Gold Manager', 'BSM' -> 'Silver Manager'
 */
export function getHierarchyManagerLabel(role?: string | null): string {
  if (!role) return '';
  const upper = role.toUpperCase() as InternalHierarchyRole;
  return HIERARCHY_ROLE_DISPLAY[upper]?.managerLabel || levelManagerLabel(role);
}

/**
 * Returns the visible Portal label for a hierarchy role.
 * e.g., 'ZSM' -> 'Diamond Portal', 'RSM' -> 'Platinum Portal', 'ASM' -> 'Gold Portal', 'BSM' -> 'Silver Portal'
 */
export function getHierarchyPortalLabel(role?: string | null): string {
  if (!role) return '';
  const upper = role.toUpperCase() as InternalHierarchyRole;
  return HIERARCHY_ROLE_DISPLAY[upper]?.portalLabel || `${role} Portal`;
}

/**
 * Returns the visible Dashboard label for a hierarchy role.
 * e.g., 'ZSM' -> 'Diamond Dashboard', 'RSM' -> 'Platinum Dashboard', 'ASM' -> 'Gold Dashboard', 'BSM' -> 'Silver Dashboard'
 */
export function getHierarchyDashboardLabel(role?: string | null): string {
  if (!role) return '';
  const upper = role.toUpperCase() as InternalHierarchyRole;
  return HIERARCHY_ROLE_DISPLAY[upper]?.dashboardLabel || `${role} Dashboard`;
}

/**
 * Returns the visible Team label for a hierarchy role.
 * e.g., 'ZSM' -> 'Diamond Team', 'RSM' -> 'Platinum Team', 'ASM' -> 'Gold Team', 'BSM' -> 'Silver Team'
 */
export function getHierarchyTeamLabel(role?: string | null): string {
  if (!role) return '';
  const upper = role.toUpperCase() as InternalHierarchyRole;
  return HIERARCHY_ROLE_DISPLAY[upper]?.teamLabel || `${role} Team`;
}

export const HIERARCHY_ROLE_INITIALS: Record<string, string> = {
  ZSM: 'D',
  DIAMOND: 'D',
  RSM: 'P',
  PLATINUM: 'P',
  ASM: 'G',
  GOLD: 'G',
  BSM: 'S',
  SILVER: 'S',
};

/**
 * Returns the single-letter role marker (D, P, G, S).
 */
export function getHierarchyShortLabel(role?: string | null): string {
  if (!role) return '';
  const upper = role.toUpperCase().trim();
  return (
    HIERARCHY_ROLE_INITIALS[upper] ||
    HIERARCHY_ROLE_DISPLAY[upper as InternalHierarchyRole]?.shortLabel ||
    role.charAt(0).toUpperCase()
  );
}

/**
 * Returns the natural plural/team title for a hierarchy role.
 * e.g., 'ZSM' -> 'Diamond Managers', 'RSM' -> 'Platinum Managers', 'ASM' -> 'Gold Managers', 'BSM' -> 'Silver Managers'
 */
export function getHierarchyRolePlural(role?: string | null): string {
  if (!role) return '';
  const upper = role.toUpperCase() as InternalHierarchyRole;
  return HIERARCHY_ROLE_PLURALS[upper] || levelPluralLabel(role, 'Managers');
}

/**
 * Returns the operational description for a hierarchy role.
 */
export function getHierarchyRoleDescription(role?: string | null): string {
  if (!role) return '';
  const upper = role.toUpperCase() as InternalHierarchyRole;
  return HIERARCHY_ROLE_DESCRIPTIONS[upper] || role;
}

/**
 * Authoritative hierarchy ordering from root to leaf:
 * Diamond (ZSM) -> Platinum (RSM) -> Gold (ASM) -> Silver (BSM)
 */
export const HIERARCHY_ORDER: InternalHierarchyRole[] = ['ZSM', 'RSM', 'ASM', 'BSM'];

/**
 * Returns only roles strictly below the given role.
 * ZSM -> ['RSM', 'ASM', 'BSM']
 * RSM -> ['ASM', 'BSM']
 * ASM -> ['BSM']
 * BSM -> []
 */
export function getSubordinateRoles(role?: string | null): InternalHierarchyRole[] {
  if (!role) return [];
  const upper = role.toUpperCase();
  if (upper === 'ADMIN') {
    return ['ZSM', 'RSM', 'ASM', 'BSM'];
  }
  const index = HIERARCHY_ORDER.indexOf(upper as InternalHierarchyRole);
  if (index === -1) return [];
  return HIERARCHY_ORDER.slice(index + 1);
}

export type HierarchyDetailTabId = 'overview' | 'zsm' | 'rsm' | 'asm' | 'bsm' | 'shops' | 'customers';

export interface HierarchyDetailTab {
  id: HierarchyDetailTabId;
  label: string;
  role?: InternalHierarchyRole;
  count?: number;
}

export interface HierarchyTabCounts {
  zsm?: number;
  rsm?: number;
  asm?: number;
  bsm?: number;
  shops?: number;
  customers?: number;
}

/**
 * Authoritative role-to-visible-tabs generator for Hierarchy Detail views.
 * Strictly guarantees:
 * - Never shows self-role tab
 * - Never shows parent/superior role tabs
 * - Never shows peer roles
 * - Never produces duplicate tabs
 * - Correct hierarchy ordering: Overview -> Subordinates (top down) -> Shops -> Customers
 */
export function getHierarchyDetailTabs(
  role: string | null | undefined,
  counts: HierarchyTabCounts = {}
): HierarchyDetailTab[] {
  const tabs: HierarchyDetailTab[] = [
    { id: 'overview', label: 'Overview' }
  ];

  if (!role) return tabs;

  const subRoles = getSubordinateRoles(role);
  for (const subRole of subRoles) {
    const roleKey = subRole.toLowerCase() as 'zsm' | 'rsm' | 'asm' | 'bsm';
    const count = counts[roleKey] ?? 0;
    tabs.push({
      id: roleKey,
      label: `${HIERARCHY_ROLE_PLURALS[subRole]} (${count})`,
      role: subRole,
      count,
    });
  }

  const shopsCount = counts.shops ?? 0;
  tabs.push({
    id: 'shops',
    label: `Shops (${shopsCount})`,
    count: shopsCount,
  });

  const customersCount = counts.customers ?? 0;
  tabs.push({
    id: 'customers',
    label: `Customers (${customersCount})`,
    count: customersCount,
  });

  return tabs;
}

/**
 * Authoritative route generator for tier management list and detail views.
 * e.g., 'ZSM' -> '/admin/hierarchy/zsms' (or '/admin/hierarchy/zsms/12')
 *       'RSM' -> '/admin/hierarchy/rsms' (or '/admin/hierarchy/rsms/12')
 *       'ASM' -> '/admin/hierarchy/asms' (or '/admin/hierarchy/asms/12')
 *       'BSM' -> '/admin/hierarchy/bsms' (or '/admin/hierarchy/bsms/12')
 */
export function getHierarchyManagementRoute(role?: string | null, id?: number | string): string {
  if (!role) return '/admin/hierarchy/zsms';
  const upper = role.toUpperCase();
  let base = '/admin/hierarchy/zsms';
  if (upper === 'RSM' || upper === 'PLATINUM') base = '/admin/hierarchy/rsms';
  else if (upper === 'ASM' || upper === 'GOLD') base = '/admin/hierarchy/asms';
  else if (upper === 'BSM' || upper === 'SILVER') base = '/admin/hierarchy/bsms';
  else if (upper === 'ZSM' || upper === 'DIAMOND') base = '/admin/hierarchy/zsms';

  return id ? `${base}/${id}` : base;
}
