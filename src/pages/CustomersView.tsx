


import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Users, Store, Ticket, Calendar } from 'lucide-react';
import { formatISTDate } from '../utils/timezone';
import { getRetailerBearerToken } from '../components/retailer/RetailerListSearch';

interface Customer {
  id: number;
  name: string;
  mobile: string;
  loan_number?: string | null;
  shop_name: string;
  serial_no: string;
  assigned_at: string;
  location_id?: number | null;
  location_name?: string | null;
}

export default function CustomersView() {
  const { t } = useTranslation();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchCustomers();
  }, []);

  const fetchCustomers = async () => {
    try {
      setLoading(true);
      setError(null);

      const retailerData = localStorage.getItem('retailer');
      if (!retailerData) {
        setCustomers([]);
        return;
      }

      let retailer: any;
      try {
        retailer = JSON.parse(retailerData);
      } catch {
        setCustomers([]);
        return;
      }

      if (!retailer?.id) {
        setCustomers([]);
        return;
      }

      // Login required: the server only returns this retailer's own customers for their own token
      const token = getRetailerBearerToken();
      const res = await fetch(`/api/retailers/${retailer.id}/customers`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error || `Failed to fetch customers (HTTP ${res.status})`);
      }

      const data = await res.json();
      setCustomers(Array.isArray(data) ? data : []);
    } catch (err: any) {
      console.error('Failed to fetch customers:', err);
      setError(err.message || 'Failed to load customer records');
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-r from-saffron to-deep-red flex items-center justify-center">
            <Users className="w-7 h-7 text-white" />
          </div>

          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              {t('customers.title')}
            </h2>
            <p className="text-gray-500 mt-1">
              {t('customers.subtitle')}
            </p>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && !loading && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-5 py-4 rounded-xl text-sm flex items-center justify-between">
          <span className="font-medium">{error}</span>
          <button
            onClick={fetchCustomers}
            className="text-xs font-bold underline hover:no-underline ml-4 bg-red-100 hover:bg-red-200 px-3 py-1.5 rounded-lg transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* Customers Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">

        <div className="px-6 py-4 border-b border-gray-100 bg-gray-50">
          <h3 className="font-bold text-gray-800">
            Customer Coupon Records
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">

            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="p-4 font-bold text-gray-700 whitespace-nowrap">
                  {t('customers.customerName')}
                </th>

                <th className="p-4 font-bold text-gray-700 whitespace-nowrap">
                  {t('customers.mobileNo')}
                </th>

                <th className="p-4 font-bold text-gray-700 whitespace-nowrap">
                  Loan Number
                </th>

                <th className="p-4 font-bold text-gray-700 whitespace-nowrap">
                  Retailer
                </th>

                <th className="p-4 font-bold text-gray-700 whitespace-nowrap">
                  Coupon
                </th>

                <th className="p-4 font-bold text-gray-700 whitespace-nowrap">
                  Territory Location
                </th>

                <th className="p-4 font-bold text-gray-700 whitespace-nowrap">
                  Assigned Date
                </th>
              </tr>
            </thead>

            <tbody>

              {loading && (
                <tr>
                  <td
                    colSpan={7}
                    className="text-center py-12 text-gray-500"
                  >
                    Loading customers...
                  </td>
                </tr>
              )}

              {!loading &&
                customers.map((customer, idx) => (
                  <tr
                    key={customer.serial_no || `${customer.id}-${idx}`}
                    className="border-b border-gray-100 hover:bg-neutral-50 transition-colors"
                  >
                    <td className="p-4">
                      <div className="font-semibold text-gray-900">
                        {customer.name}
                      </div>
                    </td>

                    <td className="p-4">
                      <div className="text-gray-600 font-mono">
                        {customer.mobile}
                      </div>
                    </td>

                    <td className="p-4">
                      <span className="font-mono text-xs font-semibold text-[#1557B0]">
                        {customer.loan_number || '—'}
                      </span>
                    </td>

                    <td className="p-4">
                      <div className="inline-flex items-center gap-2 text-gray-700">
                        <Store className="w-4 h-4 text-saffron" />
                        {customer.shop_name}
                      </div>
                    </td>

                    <td className="p-4">
                      <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 font-mono font-semibold text-sm">
                        <Ticket className="w-4 h-4" />
                        {customer.serial_no}
                      </span>
                    </td>

                    <td className="p-4">
                      {customer.location_name ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-[#1557B0] border border-blue-100">
                          {customer.location_name}
                        </span>
                      ) : (
                        <span className="text-gray-400 text-xs">—</span>
                      )}
                    </td>

                    <td className="p-4">
                      <div className="inline-flex items-center gap-2 text-gray-600">
                        <Calendar className="w-4 h-4" />
                        {formatISTDate(customer.assigned_at)}
                      </div>
                    </td>
                  </tr>
                ))}

              {!loading && customers.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="p-12 text-center text-gray-500"
                  >
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center">
                        <Users className="w-8 h-8 text-gray-400" />
                      </div>

                      <div>
                        <p className="font-medium">
                          {t('customers.noCustomers')}
                        </p>
                        <p className="text-sm text-gray-400 mt-1">
                          Customer records will appear after coupon assignment.
                        </p>
                      </div>
                    </div>
                  </td>
                </tr>
              )}

            </tbody>

          </table>
        </div>
      </div>
    </div>
  );
}