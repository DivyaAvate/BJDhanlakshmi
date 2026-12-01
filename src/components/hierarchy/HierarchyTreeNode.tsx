import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Phone, MapPin, Ticket, CreditCard } from 'lucide-react';
import { HierarchyTreeNode as TreeNodeType } from '../../services/hierarchyService';
import { StatusBadge, Badge } from '../ui/Badge';
import { getHierarchyRoleLabel, getHierarchyShortLabel } from '../../config/hierarchyRoles';
import { cn } from '../../lib/utils';

export interface HierarchyTreeNodeProps {
  node: TreeNodeType;
  level?: number;
  onSelectNode?: (node: TreeNodeType) => void;
  selectedNodeId?: number | string | null;
  expandedIds?: Set<number | string>;
  onToggleExpand?: (id: number | string) => void;
  searchTerm?: string;
}

const roleBadgeVariants: Record<string, 'gold' | 'navy' | 'info' | 'primary' | 'neutral'> = {
  ZSM: 'gold',
  RSM: 'navy',
  ASM: 'info',
  BSM: 'primary',
  SHOP: 'neutral',
  CUSTOMER: 'neutral',
};

const getRoleDisplayLabel = (role: string): string => {
  if (role === 'SHOP') return 'Shop';
  if (role === 'CUSTOMER') return 'Customer';
  return getHierarchyShortLabel(role);
};

const getChildCountLabel = (role: string, count: number): string => {
  switch (role) {
    case 'ZSM':
      return `${count} ${count === 1 ? 'Platinum Manager' : 'Platinum Managers'}`;
    case 'RSM':
      return `${count} ${count === 1 ? 'Gold Manager' : 'Gold Managers'}`;
    case 'ASM':
      return `${count} ${count === 1 ? 'Silver Manager' : 'Silver Managers'}`;
    case 'BSM':
      return `${count} ${count === 1 ? 'Shop' : 'Shops'}`;
    case 'SHOP':
      return `${count} ${count === 1 ? 'Customer' : 'Customers'}`;
    default:
      return `${count} reports`;
  }
};

function doesNodeMatch(node: TreeNodeType, term: string): boolean {
  if (!term.trim()) return false;
  const lower = term.toLowerCase().trim();
  return (
    Boolean(node.name && node.name.toLowerCase().includes(lower)) ||
    Boolean(node.full_name && node.full_name.toLowerCase().includes(lower)) ||
    Boolean(node.phone && node.phone.toLowerCase().includes(lower)) ||
    Boolean(node.location_name && node.location_name.toLowerCase().includes(lower)) ||
    Boolean(node.loan_numbers && node.loan_numbers.toLowerCase().includes(lower))
  );
}

function hasMatchingDescendant(node: TreeNodeType, term: string): boolean {
  if (!term.trim() || !node.children) return false;
  return node.children.some((child) => doesNodeMatch(child, term) || hasMatchingDescendant(child, term));
}

export const HierarchyTreeNodeComponent: React.FC<HierarchyTreeNodeProps> = ({
  node,
  level = 0,
  onSelectNode,
  selectedNodeId,
  expandedIds,
  onToggleExpand,
  searchTerm = '',
}) => {
  const [localExpanded, setLocalExpanded] = useState(level < 2);

  const isLeaf = node.role === 'CUSTOMER';
  const isContainerRole = node.role === 'BSM' || node.role === 'SHOP';
  const hasChildren = Boolean(node.children && node.children.length > 0);
  const canExpand = !isLeaf && (hasChildren || isContainerRole);

  const isControlled = expandedIds !== undefined && onToggleExpand !== undefined;
  
  // Search matching & auto-expansion for deep matching nodes
  const isMatch = doesNodeMatch(node, searchTerm);
  const hasDescendantMatch = Boolean(searchTerm.trim()) && hasMatchingDescendant(node, searchTerm);
  const isExpanded = hasDescendantMatch || (isControlled ? expandedIds.has(node.id) : localExpanded);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isControlled) {
      onToggleExpand(node.id);
    } else {
      setLocalExpanded(!isExpanded);
    }
  };

  const isSelected = selectedNodeId === node.id;

  return (
    <div className="w-full select-none">
      <div
        onClick={() => onSelectNode && onSelectNode(node)}
        className={cn(
          'group flex items-center justify-between gap-3 px-3 py-2.5 my-1 rounded-xl border transition-all duration-150 cursor-pointer',
          isSelected
            ? 'bg-[#1557B0]/10 border-[#1557B0] text-[#0B1F3A] shadow-xs'
            : isMatch
            ? 'bg-[#FEF3C7]/40 border-[#D97706]/40 text-[#172033]'
            : 'bg-white hover:bg-[#F7F8FA] border-[#DDE2E8] text-[#172033]'
        )}
        style={{ marginLeft: `${Math.min(level * 20, 160)}px` }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Expand / Collapse Button */}
          {canExpand ? (
            <button
              type="button"
              onClick={handleToggle}
              className="p-1 rounded-md text-[#5F6878] hover:bg-[#DDE2E8]/60 hover:text-[#172033] transition-colors shrink-0"
              aria-label={isExpanded ? 'Collapse' : 'Expand'}
            >
              {isExpanded ? (
                <ChevronDown className="w-4 h-4 text-[#1557B0]" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
          ) : (
            <div className="w-6 h-6 shrink-0 flex items-center justify-center">
              <span className="w-1.5 h-1.5 rounded-full bg-[#BAC2CB]" />
            </div>
          )}

          {/* Role Badge */}
          <Badge
            variant={roleBadgeVariants[node.role] || 'neutral'}
            size="sm"
            className="shrink-0 font-bold min-w-[22px] justify-center"
          >
            {getRoleDisplayLabel(node.role)}
          </Badge>

          {/* Details */}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={cn('text-sm font-semibold truncate', isMatch && 'text-[#B45309] font-bold')}>
                {node.full_name ? `${node.full_name} (${node.name})` : node.name}
              </span>
              {isMatch && (
                <span className="text-[10px] bg-amber-200 text-amber-900 px-1.5 py-0.2 rounded font-medium">
                  Match
                </span>
              )}
            </div>

            {/* Subtitle / Operational Metadata */}
            <div className="flex items-center gap-3 flex-wrap text-xs text-[#5F6878] mt-0.5">
              {/* Phone */}
              {node.phone && (
                <div className="flex items-center gap-1">
                  <Phone className="w-3 h-3 text-[#8E98A8]" />
                  <span>{node.role === 'CUSTOMER' ? `Mobile: ${node.phone}` : node.phone}</span>
                </div>
              )}

              {/* Shop Specific: Location, Coupons */}
              {node.role === 'SHOP' && (
                <>
                  <div className="flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#8E98A8]" />
                    <span>Location: {node.location_name || '—'}</span>
                  </div>
                  {node.coupons_count !== undefined && (
                    <div className="flex items-center gap-1">
                      <Ticket className="w-3 h-3 text-[#8E98A8]" />
                      <span>Coupons: {node.coupons_count}</span>
                    </div>
                  )}
                </>
              )}

              {/* Customer Specific: Loan Number, Coupons */}
              {node.role === 'CUSTOMER' && (
                <>
                  <div className="flex items-center gap-1 font-mono text-[#1557B0] font-medium">
                    <CreditCard className="w-3 h-3 text-[#1557B0]" />
                    <span>{node.loan_numbers ? (node.loan_numbers.includes(',') ? `Loans: ${node.loan_numbers}` : `Loan: ${node.loan_numbers}`) : 'Loan: —'}</span>
                  </div>
                  {node.coupons_count !== undefined && (
                    <div className="flex items-center gap-1">
                      <Ticket className="w-3 h-3 text-[#8E98A8]" />
                      <span>Coupons: {node.coupons_count}</span>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right Info: Status & Child Count */}
        <div className="flex items-center gap-2.5 shrink-0">
          {!isLeaf && (
            <span className="text-[11px] font-medium text-[#5F6878] bg-[#F1F3F6] px-2 py-0.5 rounded-full border border-[#DDE2E8]">
              {getChildCountLabel(node.role, node.children ? node.children.length : 0)}
            </span>
          )}

          {node.role !== 'CUSTOMER' ? (
            <StatusBadge status={node.status || 'Active'} className="text-[11px]" />
          ) : null}
        </div>
      </div>

      {/* Render children recursively or empty state if expanded */}
      {canExpand && isExpanded && (
        <div className="relative pl-2 border-l border-[#EEF1F4] ml-4">
          {hasChildren ? (
            node.children.map((child) => (
              <HierarchyTreeNodeComponent
                key={`${child.role}-${child.id}`}
                node={child}
                level={level + 1}
                onSelectNode={onSelectNode}
                selectedNodeId={selectedNodeId}
                expandedIds={expandedIds}
                onToggleExpand={onToggleExpand}
                searchTerm={searchTerm}
              />
            ))
          ) : node.role === 'BSM' ? (
            <div
              className="flex items-center gap-2 px-3 py-2 my-1 text-xs text-neutral-400 italic bg-neutral-50/50 rounded-xl border border-dashed border-neutral-200"
              style={{ marginLeft: `${Math.min((level + 1) * 20, 160)}px` }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-300 shrink-0" />
              <span>No shops assigned</span>
            </div>
          ) : node.role === 'SHOP' ? (
            <div
              className="flex items-center gap-2 px-3 py-2 my-1 text-xs text-neutral-400 italic bg-neutral-50/50 rounded-xl border border-dashed border-neutral-200"
              style={{ marginLeft: `${Math.min((level + 1) * 20, 160)}px` }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-neutral-300 shrink-0" />
              <span>No customers registered</span>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};

export default HierarchyTreeNodeComponent;

