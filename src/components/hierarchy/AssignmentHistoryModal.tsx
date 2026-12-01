import React, { useState, useEffect } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Spinner } from '../ui/Spinner';
import { EmptyState } from '../ui/EmptyState';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../ui/Table';
import { ShopAssignmentAuditItem, hierarchyService } from '../../services/hierarchyService';
import { History, Clock } from 'lucide-react';

interface AssignmentHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  shopId: number | null;
  shopName: string;
}

const actionVariants: Record<string, 'info' | 'success' | 'warning' | 'error' | 'neutral'> = {
  REGISTER: 'info',
  ASSIGN: 'success',
  REASSIGN: 'warning',
  UNASSIGN: 'error',
};

export const AssignmentHistoryModal: React.FC<AssignmentHistoryModalProps> = ({
  isOpen,
  onClose,
  shopId,
  shopName,
}) => {
  const [history, setHistory] = useState<ShopAssignmentAuditItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && shopId) {
      setLoading(true);
      setError(null);

      hierarchyService
        .getShopAssignmentHistory(shopId)
        .then((res) => {
          if (res.success && res.data?.history) {
            setHistory(res.data.history);
          } else {
            setError(res.message || 'Failed to load assignment history');
          }
        })
        .catch((err) => {
          setError(err.message || 'Error loading history');
        })
        .finally(() => {
          setLoading(false);
        });
    }
  }, [isOpen, shopId]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-[#1557B0]" />
          <span>Shop Assignment History</span>
        </div>
      }
      description={`Chronological audit trail of Silver assignments for ${shopName} (Shop ID: ${shopId})`}
      size="xl"
      footer={
        <Button variant="outline" type="button" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-4">
        {loading ? (
          <div className="py-12 text-center">
            <Spinner size="md" />
            <p className="text-xs text-[#5F6878] mt-3">Loading assignment audit logs...</p>
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl bg-red-50 text-red-800 border border-red-200 text-xs">
            {error}
          </div>
        ) : history.length === 0 ? (
          <EmptyState
            icon={<Clock className="w-8 h-8 text-[#8E98A8]" />}
            title="No Assignment History"
            description="This shop has no recorded Silver assignment or transfer events yet."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date & Time</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Previous Silver</TableHead>
                <TableHead>New Silver</TableHead>
                <TableHead>Performed By</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="text-xs text-[#5F6878] whitespace-nowrap">
                    {log.created_at ? new Date(log.created_at).toLocaleString('en-IN') : 'N/A'}
                  </TableCell>
                  <TableCell>
                    <Badge variant={actionVariants[log.action] || 'neutral'} size="sm">
                      {log.action}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    {log.previous_bsm_name ? (
                      <div>
                        <span className="font-semibold text-[#172033] block">
                          {log.previous_bsm_name}
                        </span>
                        <span className="text-[#8E98A8] text-[11px]">
                          {log.previous_bsm_phone}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[#8E98A8] italic">None</span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    {log.new_bsm_name ? (
                      <div>
                        <span className="font-semibold text-[#172033] block">
                          {log.new_bsm_name}
                        </span>
                        <span className="text-[#8E98A8] text-[11px]">
                          {log.new_bsm_phone}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[#8E98A8] italic">Unassigned</span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    <span className="font-medium text-[#172033]">{log.performed_by_type}</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </Modal>
  );
};

export default AssignmentHistoryModal;
