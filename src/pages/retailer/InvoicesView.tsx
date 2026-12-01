import React, { useEffect, useState } from 'react';
import { FileText, Download, CheckCircle, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatISTDate } from '../../utils/timezone';

const getRealCouponCount = (invoice: any) => {
  if (Number(invoice?.qty) >= 999999) return 'Unlimited';
  if (Number(invoice?.qty) > 1) return invoice.qty;
  if (invoice?.invoice_no?.startsWith('INV-REG-') && Number(invoice?.qty) === 1) {
    const fee = Number(invoice.amount);
    if (fee === 11000) return 40;
    if (fee === 21000) return 105;
    if (fee === 51000) return 340;
    if (fee === 100000) return 1000;
    if (fee === 150000) return 2000;
    if (fee >= 200000) return 'Unlimited';
  }
  return Number(invoice?.qty) >= 999999 ? 'Unlimited' : (invoice?.qty || 1);
};

export default function InvoicesView() {
  const { t } = useTranslation();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);

  useEffect(() => {
    const retailer = JSON.parse(localStorage.getItem('retailer') || '{}');
    if (retailer?.id) {
      fetch(`/api/invoices?retailer_id=${retailer.id}`)
        .then((res) => res.json())
        .then((data) => {
          setInvoices(data.invoices || []);
        })
        .catch((err) => console.error("Error fetching invoices:", err));
    }
  }, []);

  const handlePrint = (invoiceId: string) => {
    const printContent = document.getElementById(invoiceId);
    if (!printContent) return;
    const printWindow = window.open('', '_blank', 'width=850,height=900');
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head>
          <title>Tax Invoice</title>
          <link href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css" rel="stylesheet">
          <style>
            body { font-family: system-ui, -apple-system, sans-serif; padding: 20px; color: #000; }
            .border-grid { border: 1.5px solid #000; }
            .border-grid td, .border-grid th { border: 1.5px solid #000; padding: 6px; }
          </style>
        </head>
        <body onload="setTimeout(function(){ window.print(); window.close(); }, 500);">
          <div style="width: 100%; max-width: 800px; margin: 0 auto;">
            ${printContent.innerHTML}
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const buildAddressString = (invoice: any) => {
    const parts = [
      invoice.address,
      invoice.taluka,
      invoice.city,
      invoice.district,
      invoice.state
    ].filter(Boolean);
    let str = parts.join(', ');
    if (invoice.retailer_pin) str += ` - ${invoice.retailer_pin}`;
    return str;
  };

  const exportToCSV = () => {
    const headers = [t('retailerMyInvoices.tableInvoiceId', 'Invoice ID'), t('retailerMyInvoices.tableDate', 'Date'), t('retailerMyInvoices.tableCoupons', 'Coupons Issued'), t('retailerMyInvoices.tableAmount', 'Total Amount'), t('retailerMyInvoices.tableStatus', 'Status')];
    const csvContent = [
      headers.join(','),
      ...invoices.map(invoice => [
        invoice.invoice_no,
        formatISTDate(invoice.date),
        getRealCouponCount(invoice),
        parseFloat(invoice.grand_total).toFixed(2),
        'Paid'
      ].map(v => `"${v}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'my_invoices.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <FileText className="w-8 h-8 text-[#1557B0] shrink-0" />
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#0B1F3A]">{t('retailerMyInvoices.title', 'My Invoices')}</h2>
            <p className="text-gray-500 text-xs sm:text-sm mt-1">{t('retailerMyInvoices.subtitle', 'View and download your purchased coupon invoices.')}</p>
          </div>
        </div>
        <button
          onClick={exportToCSV}
          className="inline-flex items-center justify-center gap-2 bg-[#0B1F3A] text-white px-4 py-2 rounded-xl font-semibold hover:bg-[#162B4D] active:bg-[#08172c] shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer w-full sm:w-auto"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Export CSV</span>
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="py-4 px-4 font-bold text-gray-900">{t('retailerMyInvoices.tableInvoiceId', 'Invoice ID')}</th>
              <th className="py-4 px-4 font-bold text-gray-900">{t('retailerMyInvoices.tableDate', 'Date')}</th>
              <th className="py-4 px-4 font-bold text-gray-900 text-center">{t('retailerMyInvoices.tableCoupons', 'Coupons Issued')}</th>
              <th className="py-4 px-4 font-bold text-gray-900 text-right">{t('retailerMyInvoices.tableAmount', 'Total Amount')}</th>
              <th className="py-4 px-4 font-bold text-gray-900 text-center">{t('retailerMyInvoices.tableStatus', 'Status')}</th>
              <th className="py-4 px-4 font-bold text-gray-900 text-center">{t('retailerMyInvoices.tableAction', 'Action')}</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice, idx) => (
              <tr key={idx} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                <td className="py-4 px-4 font-semibold text-gray-900">{invoice.invoice_no}</td>
                <td className="py-4 px-4 text-gray-600 font-medium">{formatISTDate(invoice.date)}</td>
                <td className="py-4 px-4 text-center text-gray-600 font-medium">{getRealCouponCount(invoice)}</td>
                {/* ✅ Show grand_total (base + GST) in the table */}
                <td className="py-4 px-4 text-right font-bold text-gray-900">₹{parseFloat(invoice.grand_total).toFixed(2)}</td>
                <td className="py-4 px-4 text-center">
                  <span className="bg-green-100 text-green-600 px-3 py-1 rounded-full text-xs font-bold uppercase">
                    Paid
                  </span>
                </td>
                <td className="py-4 px-4 text-center text-gray-400 hover:text-[#1557B0] transition-colors">
                  <button
                    className="inline-flex items-center justify-center gap-1.5 text-[#1557B0] hover:text-[#0F4591] font-semibold text-sm cursor-pointer whitespace-nowrap shrink-0"
                    onClick={() => setSelectedInvoice(invoice)}
                  >
                    <FileText className="w-4 h-4 shrink-0" />
                    <span>{t('retailerMyInvoices.btnView', 'View')}</span>
                  </button>
                </td>
              </tr>
            ))}
            {invoices.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-gray-500">No invoices found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Invoice Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden relative shadow-2xl">
            <div className="flex justify-between items-center p-4 border-b border-gray-100 bg-gray-50">
              <h3 className="font-bold text-lg text-gray-900">Invoice Preview</h3>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="text-gray-400 hover:text-gray-600 p-2 rounded-full hover:bg-gray-200 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto w-full flex flex-col items-center p-2 sm:p-6 bg-gray-100">
              <div
                id="invoice-print-area"
                className="bg-white p-4 sm:p-6 rounded-xl border border-black shadow-sm w-full max-w-3xl mb-6 relative print:shadow-none print:border-none print:p-0 text-black leading-relaxed"
              >
                {/* Top Header Row */}
                <div className="flex flex-row justify-between items-start border-b-2 border-black pb-4 mb-4 gap-2">
                  {/* Logo */}
                  <div className="flex items-start justify-start w-[20%] sm:w-1/4">
                    <div className="flex flex-col items-center text-center">
                      <img src="/logo2.png" alt="Dhanlakshmi Mahaevents Logo" className="w-12 sm:w-20 h-auto object-contain" />
                    </div>
                  </div>

                  {/* Middle Title */}
                  <div className="text-center w-[60%] sm:w-1/2 px-1">
                    <h2 className="text-xs sm:text-xl font-bold text-red-600 tracking-wide uppercase leading-tight mb-1">Dhanlakshmi Mahaevents</h2>
                    <p className="text-[8px] sm:text-[10px] font-bold text-gray-800 leading-tight">Akluj ta.malshiras districts Solapur</p>
                    <p className="text-[8px] sm:text-[10px] font-bold text-gray-800 leading-tight">GSTIN : 27CCWPB4315H1ZI</p>
                    <p className="text-[8px] sm:text-[10px] font-bold text-gray-800 leading-tight break-all">E-MAIL : dhanlkshmimahaevents@gmail.com</p>
                    <p className="text-[8px] sm:text-[10px] font-bold text-gray-800 leading-tight">Mo no : 9604025645</p>
                  </div>

                  {/* Right Tax Invoice Title Box */}
                  <div className="w-[20%] sm:w-1/4 flex justify-end">
                    <div className="border border-black px-1 sm:px-4 py-1 sm:py-2 text-center font-bold text-[8px] sm:text-md uppercase tracking-wider">
                      Tax Invoice
                    </div>
                  </div>
                </div>

                {/* Client & Invoice Info Section */}
                <div className="grid grid-cols-12 border-2 border-black mb-4 text-[8px] sm:text-xs">
                  {/* Client Info */}
                  <div className="col-span-8 min-w-0 border-r border-black p-2 sm:p-3 space-y-1">
                    <div className="break-words"><span className="font-bold text-gray-800">Client Name :-</span> <span className="font-semibold">{selectedInvoice.owner_name || selectedInvoice.retailer} ({selectedInvoice.retailer})</span></div>
                    <div className="break-words"><span className="font-bold text-gray-800">Address :</span> <span className="text-gray-700">{buildAddressString(selectedInvoice)}</span></div>
                    <div className="break-words"><span className="font-bold text-gray-800">GSTIN No :</span> <span className="font-semibold">{selectedInvoice.retailer_gst || selectedInvoice.gst_number || 'N/A'}</span></div>
                  </div>
                  {/* Invoice Info */}
                  <div className="col-span-4 min-w-0 p-2 sm:p-3 space-y-1">
                    <div><span className="font-bold text-gray-800 break-all">Invoice No :</span> <span className="font-semibold break-all">{selectedInvoice.invoice_no}</span></div>
                    <div><span className="font-bold text-gray-800 break-all">Invoice Date :</span> <span className="font-semibold">{formatISTDate(selectedInvoice.date)}</span></div>
                  </div>
                </div>

                {/* Goods/Services Table */}
                <div className="overflow-x-auto w-full">
                  <table className="w-full text-left border-2 border-black mb-4 text-[8px] sm:text-xs">
                    <thead>
                      <tr className="border-b border-black bg-gray-50 font-bold">
                        <th className="border-r border-black p-1 sm:p-2 text-center w-8 sm:w-12">Sr No</th>
                        <th className="border-r border-black p-1 sm:p-2">Description of Goods</th>
                        <th className="border-r border-black p-1 sm:p-2 text-center w-12 sm:w-24">SAC Code</th>
                        <th className="border-r border-black p-1 sm:p-2 text-center w-8 sm:w-16">Qty</th>
                        <th className="border-r border-black p-1 sm:p-2 text-right w-16 sm:w-24">Rate</th>
                        <th className="p-1 sm:p-2 text-right w-16 sm:w-28">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="h-20 sm:h-32 align-top">
                        <td className="border-r border-black p-1 sm:p-2 text-center">1</td>
                        <td className="border-r border-black p-1 sm:p-2 font-semibold text-gray-800">
                          Event Management Marketing, Promotion, Advertising Charges
                        </td>
                        <td className="border-r border-black p-1 sm:p-2 text-center">998396</td>
                        <td className="border-r border-black p-1 sm:p-2 text-center">1</td>
                        <td className="border-r border-black p-1 sm:p-2 text-right">₹{parseFloat(selectedInvoice.amount).toFixed(2)}</td>
                        <td className="p-1 sm:p-2 text-right">₹{parseFloat(selectedInvoice.amount).toFixed(2)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* GST and Calculation Totals Section */}
                <div className="grid grid-cols-1 sm:grid-cols-12 border-2 border-black mb-4 text-[8px] sm:text-xs">
                  {/* Left GST details */}
                  <div className="col-span-1 sm:col-span-7 border-b sm:border-b-0 sm:border-r border-black p-2 sm:p-3 flex flex-col justify-between">
                    <div className="text-[8px] sm:text-[10px] text-gray-500 font-medium">
                      GST Registered Event Management Agency
                    </div>
                    {/* Logo image or stamp placeholder */}
                    <div className="flex items-center gap-2 mt-2 sm:mt-4 opacity-30 select-none">
                      <span className="font-serif font-black text-lg sm:text-2xl tracking-widest text-red-700">GST</span>
                      <span className="text-[8px] sm:text-xs font-bold text-gray-600">APPROVED</span>
                    </div>
                  </div>

                  {/* Right calculation details */}
                  <div className="col-span-1 sm:col-span-5">
                    <div className="overflow-x-auto overflow-y-hidden">
                      <table className="w-full border-collapse">
                        <tbody>
                          <tr className="border-b border-black">
                            <td className="border-r border-black p-1 sm:p-2 font-bold bg-gray-50 w-1/3">CGST (9%)</td>
                            <td className="p-1 sm:p-2 text-right font-semibold">₹{(parseFloat(selectedInvoice.gst) / 2).toFixed(2)}</td>
                          </tr>
                          <tr className="border-b border-black">
                            <td className="border-r border-black p-1 sm:p-2 font-bold bg-gray-50">SGST (9%)</td>
                            <td className="p-1 sm:p-2 text-right font-semibold">₹{(parseFloat(selectedInvoice.gst) / 2).toFixed(2)}</td>
                          </tr>
                          <tr className="border-b border-black">
                            <td className="border-r border-black p-1 sm:p-2 font-bold bg-gray-50">IGST (0%)</td>
                            <td className="p-1 sm:p-2 text-right font-semibold">₹0.00</td>
                          </tr>
                          <tr className="bg-gray-100 font-bold">
                            <td className="border-r border-black p-1 sm:p-2">Total Amt</td>
                            <td className="p-1 sm:p-2 text-right text-indigo-900 text-[10px] sm:text-sm">₹{parseFloat(selectedInvoice.grand_total).toFixed(2)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Bank Details & Signatory Section */}
                <div className="grid grid-cols-1 sm:grid-cols-12 border-2 border-black text-[8px] sm:text-xs">
                  {/* Bank Details */}
                  <div className="col-span-1 sm:col-span-7 border-b sm:border-b-0 sm:border-r border-black p-2 sm:p-3">
                    <h4 className="font-bold text-[8px] sm:text-xs uppercase mb-2 text-gray-800">Bank Details :-</h4>
                    <div className="overflow-x-auto overflow-y-hidden">
                      <table className="w-full border border-gray-400">
                        <tbody>
                          <tr className="border-b border-gray-400">
                            <td className="border-r border-gray-400 p-1 sm:p-1.5 font-bold bg-gray-50 w-1/3">Bank Name</td>
                            <td className="p-1 sm:p-1.5 font-semibold">Axis Bank</td>
                          </tr>
                          <tr className="border-b border-gray-400">
                            <td className="border-r border-gray-400 p-1 sm:p-1.5 font-bold bg-gray-50">Branch Name</td>
                            <td className="p-1 sm:p-1.5 font-semibold">Akluj</td>
                          </tr>
                          <tr className="border-b border-gray-400">
                            <td className="border-r border-gray-400 p-1 sm:p-1.5 font-bold bg-gray-50">Bank Account No</td>
                            <td className="p-1 sm:p-1.5 font-semibold font-mono tracking-wide">926020029028853</td>
                          </tr>
                          <tr>
                            <td className="border-r border-gray-400 p-1 sm:p-1.5 font-bold bg-gray-50">Bank IFSC Code</td>
                            <td className="p-1 sm:p-1.5 font-semibold font-mono">UTIB0001256</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Signatory */}
                  <div className="col-span-1 sm:col-span-5 p-2 sm:p-3 flex flex-col justify-between text-right">
                    <div className="text-[8px] sm:text-[10px] text-gray-500 font-medium">
                      For Dhanlakshmi Mahaevents
                    </div>
                    {/* Signature line */}
                    <div className="mt-6 sm:mt-8">
                      <div className="w-32 sm:w-40 ml-auto border-t border-black pb-1"></div>
                      <span className="font-bold text-[8px] sm:text-xs text-gray-800 pr-2">Auth. Signatory</span>
                    </div>
                  </div>
                </div>

              </div>

              <button
                onClick={() => handlePrint('invoice-print-area')}
                className="w-full max-w-3xl bg-indigo-600 text-white font-semibold py-3 px-6 rounded-xl hover:bg-indigo-700 active:bg-indigo-800 transition-colors inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer whitespace-nowrap"
              >
                <Download className="w-5 h-5 shrink-0" />
                <span>Download / Print Invoice (PDF)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
