import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { 
  Box, Typography, Button, Card, Tabs, Tab, Table, TableBody, 
  TableCell, TableContainer, TableHead, TableRow, TextField, 
  Select, MenuItem, FormControl, InputLabel, CircularProgress, 
  Alert, Grid, InputAdornment, Chip, Dialog, DialogTitle, 
  DialogContent, DialogActions, FormControlLabel, Checkbox, 
  Paper, IconButton, Tooltip, Slider
} from '@mui/material';
import { FileDown, Search, Filter, RefreshCw, Calendar, Printer, History, Eye, Sliders, Settings } from 'lucide-react';
import api from '../../services/api';
import TransactionLink from '../../components/TransactionLink';
import Barcode from '../../components/Barcode';
import BarcodePrintDialog from '../../components/BarcodePrintDialog';

// Compact Code128 B pattern representation (width of alternate bars & spaces)
const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", // 0-9
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", // 10-19
  "221231", "213212", "223112", "312131", "311222", "311123", "311321", "321122", "321221", "312212", // 20-29
  "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", // 30-39
  "132311", "211313", "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", // 40-49
  "313121", "211331", "231131", "213113", "213311", "213131", "311132", "311312", "112214", "112412", // 50-59
  "142212", "114212", "124112", "124211", "411212", "421112", "421211", "212141", "214121", "242111", // 60-69
  "212114", "212411", "251111", "211142", "211412", "221113", "221311", "221113", "234111", "111242", // 70-79
  "111421", "121142", "121421", "141122", "141221", "112213", "121113", "121311", "302011", "301120", // 80-89
  "301210", "312010", "311200", "321100", "312200", "322100", "212021", "212120", "212210", "211022", // 90-99
  "220012", "200212", "200221", // 100-102
  "211412", "211214", "211232", "2331112" // 103 (Start A), 104 (Start B), 105 (Start C), 106 (Stop)
];

// SVG formatting function for labels
function renderNativeCode128SvgHtml(text: string, width: number, height: number, includeText: boolean): string {
  try {
    let sum = 104;
    const chars = [104];
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      const value = code - 32;
      if (value < 0 || value > 95) continue;
      sum += value * (i + 1);
      chars.push(value);
    }
    const checksum = sum % 103;
    chars.push(checksum);
    chars.push(106);
    
    const widthString = chars.map(c => CODE128_PATTERNS[c]).join('');
    let currentX = 0;
    let rectsHtml = '';
    for (let i = 0; i < widthString.length; i++) {
      const w = parseInt(widthString[i], 10);
      if (i % 2 === 0) {
        rectsHtml += `<rect x="${currentX * width}" y="0" width="${w * width}" height="${height}" fill="#000" />`;
      }
      currentX += w;
    }
    const totalWidth = currentX * width;
    return `
      <svg width="${totalWidth}" height="${height}" viewBox="0 0 ${totalWidth} ${height}">
        ${rectsHtml}
      </svg>
      ${includeText ? `<span>${text}</span>` : ''}
    `;
  } catch (err) {
    return `<span>${text}</span>`;
  }
}

export default function Reports() {
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const tabParam = queryParams.get('tab');

  const [tabValue, setTabValue] = useState(tabParam ? parseInt(tabParam, 10) : 0);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any[]>([]);
  
  // Filtering States
  const [searchQuery, setSearchQuery] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [vendorFilter, setVendorFilter] = useState('');
  const [itemFilter, setItemFilter] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [orderNoFilter, setOrderNoFilter] = useState('');
  const [excludeCompleted, setExcludeCompleted] = useState(true);
  
  const [error, setError] = useState('');

  // History Dialog States (Drill-down for Pending Quantity)
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState<any[]>([]);
  const [historyType, setHistoryType] = useState<'SO' | 'PO'>('SO');
  const [selectedOrderCode, setSelectedOrderCode] = useState('');

  // Barcode Printing popup states (For Stock status ledger)
  const [barcodePrintOpen, setBarcodePrintOpen] = useState(false);
  const [selectedLedgerRow, setSelectedLedgerRow] = useState<any>(null);

  // Barcode Management Tab States
  const [itemsList, setItemsList] = useState<any[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [customText, setCustomText] = useState<string>('');
  const [customDesc, setCustomDesc] = useState<string>('');
  const [customBatch, setCustomBatch] = useState<string>('');
  const [generatorType, setGeneratorType] = useState<'Code128' | 'EAN13' | 'QRCode'>(() => {
    return (localStorage.getItem('wms_default_barcode_type') as any) || 'Code128';
  });
  const [generatorWidth, setGeneratorWidth] = useState<number>(() => {
    const saved = localStorage.getItem('wms_default_barcode_width');
    return saved ? parseInt(saved, 10) : 2;
  });
  const [generatorHeight, setGeneratorHeight] = useState<number>(() => {
    const saved = localStorage.getItem('wms_default_barcode_height');
    return saved ? parseInt(saved, 10) : 60;
  });
  const [generatorLabelSize, setGeneratorLabelSize] = useState<string>(() => {
    return localStorage.getItem('wms_default_label_size') || '3x2';
  });
  const [generatorQty, setGeneratorQty] = useState<number>(1);
  const [includeTextCustom, setIncludeTextCustom] = useState<boolean>(true);

  const loadReport = async (tabIndex: number) => {
    if (tabIndex === 4) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    let endpoint = '/reports/stock';
    if (tabIndex === 1) endpoint = '/reports/pending-so';
    else if (tabIndex === 2) endpoint = '/reports/pending-po';
    else if (tabIndex === 3) endpoint = '/reports/audit-logs';

    try {
      const res = await api.get(endpoint);
      setData(res.data);
      setLoading(false);
    } catch (err) {
      setError('Failed to fetch report data.');
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tabParam !== null) {
      const parsed = parseInt(tabParam, 10);
      if (!isNaN(parsed) && parsed !== tabValue) {
        setTabValue(parsed);
      }
    }
  }, [tabParam]);

  useEffect(() => {
    loadReport(tabValue);
    // Reset page filters when switching tabs
    setSearchQuery('');
    setStartDate('');
    setEndDate('');
    setCustomerFilter('');
    setVendorFilter('');
    setItemFilter('');
    setWarehouseFilter('');
    setStatusFilter('');
    setOrderNoFilter('');
    setBranchFilter('');
  }, [tabValue]);

  // Load items catalogue on mount for Barcode Management dropdown
  useEffect(() => {
    api.get('/masters/items')
      .then(res => setItemsList(res.data))
      .catch(err => console.error('Failed to load items catalogue', err));
  }, []);

  const handleItemSelect = (itemId: string) => {
    setSelectedItemId(itemId);
    const itm = itemsList.find(i => String(i.ItemId) === String(itemId));
    if (itm) {
      setCustomText(itm.Code);
      setCustomDesc(itm.Name);
    } else {
      setCustomText('');
      setCustomDesc('');
    }
  };

  useEffect(() => {
    if (tabValue === 4) {
      localStorage.setItem('wms_default_barcode_type', generatorType);
      localStorage.setItem('wms_default_barcode_width', generatorWidth.toString());
      localStorage.setItem('wms_default_barcode_height', generatorHeight.toString());
      localStorage.setItem('wms_default_label_size', generatorLabelSize);
    }
  }, [generatorType, generatorWidth, generatorHeight, generatorLabelSize, tabValue]);

  // Extract unique options dynamically from data for filter dropdowns
  const getUniqueOptions = (field: string) => {
    const vals = data.map(row => row[field]).filter(Boolean);
    return Array.from(new Set(vals)).sort() as string[];
  };

  const uniqueCustomers = getUniqueOptions('CustomerName');
  const uniqueVendors = getUniqueOptions('VendorName');
  const uniqueItems = getUniqueOptions('ItemName');
  const uniqueWarehouses = getUniqueOptions('WarehouseCode');

  // Multi-field Filtering logic
  const filteredData = data.filter((row: any) => {
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      const matchText = (
        (row.ItemName && row.ItemName.toLowerCase().includes(query)) ||
        (row.ItemCode && row.ItemCode.toLowerCase().includes(query)) ||
        (row.CustomerName && row.CustomerName.toLowerCase().includes(query)) ||
        (row.VendorName && row.VendorName.toLowerCase().includes(query)) ||
        (row.SOCode && row.SOCode.toLowerCase().includes(query)) ||
        (row.POCode && row.POCode.toLowerCase().includes(query)) ||
        (row.BinCode && row.BinCode.toLowerCase().includes(query)) ||
        (row.BatchNumber && row.BatchNumber.toLowerCase().includes(query)) ||
        (row.Action && row.Action.toLowerCase().includes(query)) ||
        (row.TableName && row.TableName.toLowerCase().includes(query)) ||
        (row.Username && row.Username.toLowerCase().includes(query))
      );
      if (!matchText) return false;
    }

    const rowDateStr = row.OrderDate || row.Timestamp;
    if (rowDateStr) {
      const rowDate = new Date(rowDateStr);
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        if (rowDate < start) return false;
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        if (rowDate > end) return false;
      }
    }

    if (tabValue === 1 && customerFilter && row.CustomerName !== customerFilter) return false;
    if (tabValue === 2 && vendorFilter && row.VendorName !== vendorFilter) return false;
    if (itemFilter && row.ItemName !== itemFilter) return false;
    if (warehouseFilter && row.WarehouseCode !== warehouseFilter) return false;
    if (statusFilter && row.Status !== statusFilter) return false;
    
    if (orderNoFilter) {
      const orderNo = (row.SOCode || row.POCode || '').toLowerCase();
      if (!orderNo.includes(orderNoFilter.toLowerCase())) return false;
    }

    if (branchFilter) {
      if (branchFilter === 'Delhi' && row.WarehouseCode !== 'WH-DEL') return false;
      if (branchFilter === 'Mumbai' && row.WarehouseCode !== 'WH-BOM') return false;
    }

    if (excludeCompleted) {
      if (tabValue === 1 && row.Status === 'Fully Dispatched') return false;
      if (tabValue === 2 && row.Status === 'Fully Received') return false;
    }

    return true;
  });

  // Export headers and keys selectors
  const getHeaderList = () => {
    switch (tabValue) {
      case 0:
        return ['Warehouse', 'Bin Location', 'Item Description', 'Item Code', 'Batch Number', 'Total Qty', 'Reserved Qty', 'Available Qty'];
      case 1:
        return ['Sales Order No', 'Sales Order Date', 'Customer Name', 'Item Code', 'Item Name', 'Ordered Qty', 'Dispatched Qty', 'Pending Qty', 'Dispatch Status', 'Warehouse', 'Ageing Days'];
      case 2:
        return ['Purchase Order No', 'Purchase Order Date', 'Vendor Name', 'Item Code', 'Item Name', 'Ordered Qty', 'Received Qty', 'Pending Qty', 'Receipt Status', 'Warehouse', 'Ageing Days'];
      case 3:
        return ['Log ID', 'User', 'Action', 'Table Affected', 'IP Address', 'Date/Time'];
      default:
        return [];
    }
  };

  const getKeysList = () => {
    switch (tabValue) {
      case 0:
        return ['WarehouseCode', 'BinCode', 'ItemName', 'ItemCode', 'BatchNumber', 'Quantity', 'ReservedQty', 'AvailableQty'];
      case 1:
        return ['SOCode', 'OrderDate', 'CustomerName', 'ItemCode', 'ItemName', 'OrderQty', 'ShippedQty', 'PendingQty', 'Status', 'WarehouseCode', 'AgeingDays'];
      case 2:
        return ['POCode', 'OrderDate', 'VendorName', 'ItemCode', 'ItemName', 'OrderQty', 'ReceivedQty', 'PendingQty', 'Status', 'WarehouseCode', 'AgeingDays'];
      case 3:
        return ['AuditId', 'Username', 'Action', 'TableName', 'IPAddress', 'Timestamp'];
      default:
        return [];
    }
  };

  // CSV Export
  const exportCSV = () => {
    const reportNames = ['Stock_Status_Ledger', 'Pending_Sales_Order_Report', 'Pending_Purchase_Order_Report', 'System_Security_Audit_Trail'];
    const headers = getHeaderList();
    const keys = getKeysList();
    
    let csvContent = "data:text/csv;charset=utf-8,\uFEFF";
    csvContent += headers.join(",") + "\r\n";
    
    filteredData.forEach((row) => {
      const line = keys.map(key => {
        let val = row[key];
        if (typeof val === 'string') {
          val = `"${val.replace(/"/g, '""')}"`;
        }
        return val === undefined || val === null ? '' : val;
      });
      csvContent += line.join(",") + "\r\n";
    });
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `${reportNames[tabValue]}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // PDF & Print Report
  const handlePrint = () => {
    const titles = ['Stock Status Ledger', 'Pending Sales Order Report', 'Pending Purchase Order Report', 'System Security Audit Trail'];
    const headers = getHeaderList();
    const keys = getKeysList();
    
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    
    let html = `
      <html>
        <head>
          <title>BusyWMS - ${titles[tabValue]}</title>
          <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 25px; color: #333; }
            h1 { text-align: left; color: #1e293b; margin-bottom: 5px; font-size: 24px; font-weight: 700; }
            .subtitle { text-align: left; color: #64748b; font-size: 13px; margin-bottom: 25px; border-bottom: 2px solid #e2e8f0; padding-bottom: 15px; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th, td { border: 1px solid #cbd5e1; padding: 10px; text-align: left; font-size: 11px; }
            th { background-color: #f1f5f9; font-weight: 600; color: #1e293b; text-transform: uppercase; letter-spacing: 0.5px; }
            tr:nth-child(even) { background-color: #f8fafc; }
            .footer { margin-top: 30px; text-align: right; font-size: 9px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 10px; }
          </style>
        </head>
        <body>
          <h1>BusyWMS - ${titles[tabValue]}</h1>
          <div class="subtitle">Generated on ${new Date().toLocaleString()} | Filtered Records Count: ${filteredData.length}</div>
          <table>
            <thead>
              <tr>
                ${headers.map(h => `<th>${h}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${filteredData.map(row => `
                <tr>
                  ${keys.map(key => {
                    let val = row[key];
                    if (key === 'Timestamp' && val) return `<td>${new Date(val).toLocaleString()}</td>`;
                    if (key === 'OrderDate' && val) return `<td>${new Date(val).toLocaleDateString()}</td>`;
                    return `<td>${val !== undefined && val !== null ? val : 'N/A'}</td>`;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
          <div class="footer">Confidential | BusyWMS Audit & Analytics Engine</div>
        </body>
      </html>
    `;
    
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 300);
  };

  // Open history log dialog (GRN history for PO, Dispatch history for SO)
  const openHistory = async (row: any, type: 'SO' | 'PO') => {
    setHistoryLoading(true);
    setHistoryType(type);
    setSelectedOrderCode(type === 'SO' ? row.SOCode : row.POCode);
    setHistoryModalOpen(true);
    
    try {
      const id = type === 'SO' ? row.SOId : row.POId;
      const endpoint = type === 'SO' 
        ? `/reports/so-dispatch-history/${id}` 
        : `/reports/po-grn-history/${id}`;
        
      const res = await api.get(endpoint);
      setHistoryData(res.data);
      setHistoryLoading(false);
    } catch (err) {
      console.error(err);
      setHistoryLoading(false);
    }
  };

  const handlePrintBarcodeClick = (row: any) => {
    setSelectedLedgerRow(row);
    setBarcodePrintOpen(true);
  };

  // Custom code print trigger for Barcode management tab
  const handlePrintGeneratorLabels = () => {
    if (!customText) {
      alert('Please enter a barcode text code to print.');
      return;
    }
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    let widthStyle = '3in';
    let heightStyle = '2in';
    if (generatorLabelSize === '2x1') {
      widthStyle = '2in';
      heightStyle = '1in';
    } else if (generatorLabelSize === '4x3') {
      widthStyle = '4in';
      heightStyle = '3in';
    }

    const qrSize = generatorLabelSize === '2x1' ? 70 : 110;
    const isQR = generatorType === 'QRCode';

    let labelHtml = '';
    for (let idx = 0; idx < generatorQty; idx++) {
      labelHtml += `
        <div class="label-sheet">
          <div class="label-content ${isQR ? 'qr-layout' : ''}">
            <div class="label-info">
              <div class="item-name">${customDesc || 'WMS Location Label'}</div>
              <div class="item-code">Code: ${customText}</div>
              ${customBatch ? `<div class="item-batch">Batch: ${customBatch}</div>` : ''}
            </div>
            <div class="barcode-wrapper">
              ${
                isQR 
                ? `<img src="https://api.qrserver.com/v1/create-qr-code/?size=${qrSize}x${qrSize}&data=${encodeURIComponent(customText)}" />`
                : generatorType === 'EAN13' && customText.replace(/\D/g, '').length === 13
                  ? `<img src="https://bwipjs-api.metafloor.com/?bcid=ean13&text=${customText.replace(/\D/g, '')}&scale=2&height=${generatorHeight}&includetext" />`
                  : `<div class="native-code128">${renderNativeCode128SvgHtml(customText, generatorWidth, generatorHeight, includeTextCustom)}</div>`
              }
            </div>
          </div>
        </div>
      `;
    }

    const html = `
      <html>
        <head>
          <title>Print Custom Labels</title>
          <style>
            @page {
              size: ${widthStyle} ${heightStyle};
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
              font-family: Arial, sans-serif;
              -webkit-print-color-adjust: exact;
            }
            .label-sheet {
              width: ${widthStyle};
              height: ${heightStyle};
              page-break-after: always;
              display: flex;
              align-items: center;
              justify-content: center;
              box-sizing: border-box;
              padding: 0.15in;
              overflow: hidden;
            }
            .label-content {
              width: 100%;
              height: 100%;
              display: flex;
              flex-direction: column;
              justify-content: space-between;
              align-items: center;
              text-align: center;
            }
            .label-content.qr-layout {
              flex-direction: row;
              text-align: left;
              justify-content: space-around;
            }
            .label-info {
              width: 100%;
            }
            .qr-layout .label-info {
              width: 50%;
            }
            .item-name {
              font-size: 11px;
              font-weight: bold;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
              margin-bottom: 2px;
            }
            .item-code, .item-batch {
              font-size: 8px;
              color: #555;
            }
            .barcode-wrapper {
              margin-top: 4px;
              display: flex;
              justify-content: center;
              align-items: center;
            }
            .native-code128 {
              display: flex;
              flex-direction: column;
              align-items: center;
            }
            .native-code128 svg {
              display: block;
            }
            .native-code128 span {
              font-size: 8px;
              font-family: monospace;
              margin-top: 2px;
            }
            img {
              max-height: 100%;
              max-width: 100%;
            }
          </style>
        </head>
        <body>
          ${labelHtml}
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
  };

  return (
    <Box sx={{ flexGrow: 1 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h2" sx={{ fontWeight: 700 }}>Analytics & WMS Reports</Typography>
          <Typography variant="body2" color="text.secondary">
            Query stock status ledger, pending orders, partial dispatch tracking, and generate barcode labels.
          </Typography>
        </Box>
        {tabValue < 4 && (
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant="outlined" startIcon={<Printer size={14} />} onClick={handlePrint}>Print / PDF</Button>
            <Button variant="outlined" startIcon={<FileDown size={14} />} onClick={exportCSV}>Export CSV</Button>
            <Button variant="contained" startIcon={<RefreshCw size={14} />} onClick={() => loadReport(tabValue)}>Refresh</Button>
          </Box>
        )}
      </Box>

      {/* Tabs Layout */}
      <Tabs 
        value={tabValue} 
        onChange={(e, val) => setTabValue(val)} 
        sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}
      >
        <Tab label="Stock Status Ledger" />
        <Tab label="Pending Sales Orders" />
        <Tab label="Pending Purchase Orders" />
        <Tab label="Security Audit Trail" />
        <Tab label="Barcode Label Generator" />
      </Tabs>

      {tabValue < 4 ? (
        <>
          {/* Dynamic Filter Panel */}
          <Card sx={{ p: 2, mb: 3, border: '1px solid', borderColor: 'divider', boxShadow: 'none' }}>
            <Grid container spacing={2} alignItems="center">
              {/* General Text Search */}
              <Grid item xs={12} sm={3}>
                <TextField
                  placeholder="Search by keywords..."
                  size="small"
                  fullWidth
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Search size={16} />
                      </InputAdornment>
                    ),
                  }}
                />
              </Grid>

              {/* Date Range filters */}
              <Grid item xs={12} sm={2.2}>
                <TextField
                  label="Start Date"
                  type="date"
                  size="small"
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Calendar size={14} />
                      </InputAdornment>
                    ),
                  }}
                />
              </Grid>
              <Grid item xs={12} sm={2.2}>
                <TextField
                  label="End Date"
                  type="date"
                  size="small"
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Calendar size={14} />
                      </InputAdornment>
                    ),
                  }}
                />
              </Grid>

              {/* Warehouse selection */}
              <Grid item xs={12} sm={2.3}>
                <FormControl fullWidth size="small">
                  <InputLabel>Warehouse</InputLabel>
                  <Select
                    value={warehouseFilter}
                    label="Warehouse"
                    onChange={(e) => setWarehouseFilter(e.target.value)}
                  >
                    <MenuItem value="">All Warehouses</MenuItem>
                    <MenuItem value="WH-DEL">Delhi Main (WH-DEL)</MenuItem>
                    <MenuItem value="WH-BOM">Mumbai Port (WH-BOM)</MenuItem>
                  </Select>
                </FormControl>
              </Grid>

              {/* Branch filter */}
              <Grid item xs={12} sm={2.3}>
                <FormControl fullWidth size="small">
                  <InputLabel>Branch</InputLabel>
                  <Select
                    value={branchFilter}
                    label="Branch"
                    onChange={(e) => setBranchFilter(e.target.value)}
                  >
                    <MenuItem value="">All Branches</MenuItem>
                    <MenuItem value="Delhi">Delhi Branch</MenuItem>
                    <MenuItem value="Mumbai">Mumbai Branch</MenuItem>
                  </Select>
                </FormControl>
              </Grid>

              {/* Conditional filters based on Active Tab */}
              {tabValue === 1 && (
                <Grid item xs={12} sm={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Customer</InputLabel>
                    <Select
                      value={customerFilter}
                      label="Customer"
                      onChange={(e) => setCustomerFilter(e.target.value)}
                    >
                      <MenuItem value="">All Customers</MenuItem>
                      {uniqueCustomers.map(cust => (
                        <MenuItem key={cust} value={cust}>{cust}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
              )}

              {tabValue === 2 && (
                <Grid item xs={12} sm={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Vendor</InputLabel>
                    <Select
                      value={vendorFilter}
                      label="Vendor"
                      onChange={(e) => setVendorFilter(e.target.value)}
                    >
                      <MenuItem value="">All Vendors</MenuItem>
                      {uniqueVendors.map(vend => (
                        <MenuItem key={vend} value={vend}>{vend}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
              )}

              {(tabValue === 1 || tabValue === 2) && (
                <Grid item xs={12} sm={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Item Selection</InputLabel>
                    <Select
                      value={itemFilter}
                      label="Item Selection"
                      onChange={(e) => setItemFilter(e.target.value)}
                    >
                      <MenuItem value="">All Items</MenuItem>
                      {uniqueItems.map(itm => (
                        <MenuItem key={itm} value={itm}>{itm}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
              )}

              {(tabValue === 1 || tabValue === 2) && (
                <Grid item xs={12} sm={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Status</InputLabel>
                    <Select
                      value={statusFilter}
                      label="Status"
                      onChange={(e) => setStatusFilter(e.target.value)}
                    >
                      <MenuItem value="">All Statuses</MenuItem>
                      {tabValue === 1 ? (
                        <>
                          <MenuItem value="Pending">Pending</MenuItem>
                          <MenuItem value="Partially Dispatched">Partially Dispatched</MenuItem>
                          <MenuItem value="Fully Dispatched">Fully Dispatched</MenuItem>
                        </>
                      ) : (
                        <>
                          <MenuItem value="Pending">Pending</MenuItem>
                          <MenuItem value="Partially Received">Partially Received</MenuItem>
                          <MenuItem value="Fully Received">Fully Received</MenuItem>
                        </>
                      )}
                    </Select>
                  </FormControl>
                </Grid>
              )}

              {(tabValue === 1 || tabValue === 2) && (
                <Grid item xs={12} sm={3}>
                  <TextField
                    label="Order Number"
                    placeholder="Search order no..."
                    size="small"
                    fullWidth
                    value={orderNoFilter}
                    onChange={(e) => setOrderNoFilter(e.target.value)}
                  />
                </Grid>
              )}

              {(tabValue === 1 || tabValue === 2) && (
                <Grid item xs={12} sm={3}>
                  <FormControlLabel
                    control={
                      <Checkbox 
                        checked={excludeCompleted} 
                        onChange={(e) => setExcludeCompleted(e.target.checked)} 
                        color="primary"
                      />
                    }
                    label={tabValue === 1 ? "Exclude fully dispatched" : "Exclude fully received"}
                  />
                </Grid>
              )}
            </Grid>
          </Card>

          {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

          {/* Main Table View */}
          <Card sx={{ border: '1px solid', borderColor: 'divider', boxShadow: 'none' }}>
            <TableContainer sx={{ maxHeight: 600 }}>
              {loading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}><CircularProgress /></Box>
              ) : (
                <Table stickyHeader size="small">
                  <TableHead>
                    <TableRow>
                      {tabValue === 0 && (
                        <>
                          <TableCell sx={{ fontWeight: 600 }}>Warehouse</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Bin Location</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Item Description</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Item Code</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Batch Number</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Total Qty</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Reserved</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Available Qty</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Action</TableCell>
                        </>
                      )}
                      {tabValue === 1 && (
                        <>
                          <TableCell sx={{ fontWeight: 600 }}>Sales Order No</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Sales Order Date</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Customer Name</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Item Code</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Item Name</TableCell>
                          <TableCell sx={{ fontWeight: 600 }} align="right">Ordered Qty</TableCell>
                          <TableCell sx={{ fontWeight: 600 }} align="right">Dispatched Qty</TableCell>
                          <TableCell sx={{ fontWeight: 600 }} align="right">Pending Qty</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Dispatch Status</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Warehouse</TableCell>
                          <TableCell sx={{ fontWeight: 600 }} align="right">Ageing Days</TableCell>
                        </>
                      )}
                      {tabValue === 2 && (
                        <>
                          <TableCell sx={{ fontWeight: 600 }}>Purchase Order No</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Purchase Order Date</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Vendor Name</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Item Code</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Item Name</TableCell>
                          <TableCell sx={{ fontWeight: 600 }} align="right">Ordered Qty</TableCell>
                          <TableCell sx={{ fontWeight: 600 }} align="right">Received Qty</TableCell>
                          <TableCell sx={{ fontWeight: 600 }} align="right">Pending Qty</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Receipt Status</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Warehouse</TableCell>
                          <TableCell sx={{ fontWeight: 600 }} align="right">Ageing Days</TableCell>
                        </>
                      )}
                      {tabValue === 3 && (
                        <>
                          <TableCell sx={{ fontWeight: 600 }}>Log ID</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>User</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Action</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Table Affected</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>IP Address</TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>Date/Time</TableCell>
                        </>
                      )}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredData.map((row: any, idx: number) => (
                      <TableRow key={idx} hover>
                        {/* Tab 0: Stock Ledger */}
                        {tabValue === 0 && (
                          <>
                            <TableCell>{row.WarehouseCode}</TableCell>
                            <TableCell sx={{ fontWeight: 700 }}><code>{row.BinCode}</code></TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>{row.ItemName}</TableCell>
                            <TableCell>{row.ItemCode}</TableCell>
                            <TableCell>{row.BatchNumber ? <Chip size="small" label={row.BatchNumber} color="primary" variant="outlined" /> : 'N/A'}</TableCell>
                            <TableCell>{row.Quantity} {row.UOM}</TableCell>
                            <TableCell color="error.main">{row.ReservedQty} {row.UOM}</TableCell>
                            <TableCell sx={{ fontWeight: 700, color: 'success.main' }}>{row.AvailableQty} {row.UOM}</TableCell>
                            <TableCell>
                              <Button 
                                size="small" 
                                variant="outlined" 
                                startIcon={<Printer size={12} />}
                                onClick={() => handlePrintBarcodeClick(row)}
                              >
                                Print
                              </Button>
                            </TableCell>
                          </>
                        )}

                        {/* Tab 1: Pending Sales Orders */}
                        {tabValue === 1 && (
                          <>
                            <TableCell><TransactionLink type="SO" id={row.SOCode} /></TableCell>
                            <TableCell>{new Date(row.OrderDate).toLocaleDateString()}</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>
                              <TransactionLink type="SO" id={row.SOCode} label={row.CustomerName} />
                            </TableCell>
                            <TableCell><code>{row.ItemCode}</code></TableCell>
                            <TableCell>{row.ItemName}</TableCell>
                            <TableCell align="right">{row.OrderQty} {row.UOM}</TableCell>
                            <TableCell align="right">{row.ShippedQty} {row.UOM}</TableCell>
                            <TableCell align="right">
                              <Tooltip title="Click to view dispatch history" arrow>
                                <Typography 
                                  component="span"
                                  onClick={() => openHistory(row, 'SO')}
                                  sx={{
                                    cursor: 'pointer',
                                    color: 'primary.main',
                                    fontWeight: 700,
                                    textDecoration: 'underline',
                                    '&:hover': { color: 'primary.dark' }
                                  }}
                                >
                                  {row.PendingQty} {row.UOM}
                                </Typography>
                              </Tooltip>
                            </TableCell>
                            <TableCell>
                              <Chip 
                                size="small" 
                                label={row.Status} 
                                color={row.Status === 'Fully Dispatched' ? 'success' : row.Status === 'Partially Dispatched' ? 'warning' : 'default'}
                                sx={{ fontWeight: 600 }}
                              />
                            </TableCell>
                            <TableCell>{row.WarehouseCode}</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 600, color: row.AgeingDays > 5 ? 'error.main' : 'text.primary' }}>
                              {row.AgeingDays} days
                            </TableCell>
                          </>
                        )}

                        {/* Tab 2: Pending Purchase Orders */}
                        {tabValue === 2 && (
                          <>
                            <TableCell><TransactionLink type="PO" id={row.POCode} /></TableCell>
                            <TableCell>{new Date(row.OrderDate).toLocaleDateString()}</TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>
                              <TransactionLink type="PO" id={row.POCode} label={row.VendorName} />
                            </TableCell>
                            <TableCell><code>{row.ItemCode}</code></TableCell>
                            <TableCell>{row.ItemName}</TableCell>
                            <TableCell align="right">{row.OrderQty} {row.UOM}</TableCell>
                            <TableCell align="right">{row.ReceivedQty} {row.UOM}</TableCell>
                            <TableCell align="right">
                              <Tooltip title="Click to view GRN history" arrow>
                                <Typography 
                                  component="span"
                                  onClick={() => openHistory(row, 'PO')}
                                  sx={{
                                    cursor: 'pointer',
                                    color: 'primary.main',
                                    fontWeight: 700,
                                    textDecoration: 'underline',
                                    '&:hover': { color: 'primary.dark' }
                                  }}
                                >
                                  {row.PendingQty} {row.UOM}
                                </Typography>
                              </Tooltip>
                            </TableCell>
                            <TableCell>
                              <Chip 
                                size="small" 
                                label={row.Status} 
                                color={row.Status === 'Fully Received' ? 'success' : row.Status === 'Partially Received' ? 'warning' : 'default'}
                                sx={{ fontWeight: 600 }}
                              />
                            </TableCell>
                            <TableCell>{row.WarehouseCode}</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 600, color: row.AgeingDays > 5 ? 'error.main' : 'text.primary' }}>
                              {row.AgeingDays} days
                            </TableCell>
                          </>
                        )}

                        {/* Tab 3: Audit Trails */}
                        {tabValue === 3 && (
                          <>
                            <TableCell>
                              {['tblPurchaseOrder', 'tblGRN', 'tblSalesOrder', 'tblPickList', 'tblStockTransfer', 'tblPutaway', 'tblPacking', 'tblDispatch', 'tblQC', 'tblReservation'].includes(row.TableName) ? (
                                <TransactionLink 
                                  type={
                                    row.TableName === 'tblPurchaseOrder' ? 'PO' :
                                    row.TableName === 'tblGRN' ? 'GRN' :
                                    row.TableName === 'tblSalesOrder' ? 'SO' :
                                    row.TableName === 'tblPickList' ? 'Pick' :
                                    row.TableName === 'tblStockTransfer' ? 'Transfer' :
                                    row.TableName === 'tblPutaway' ? 'Putaway' :
                                    row.TableName === 'tblPacking' ? 'Pack' :
                                    row.TableName === 'tblDispatch' ? 'Dispatch' :
                                    row.TableName === 'tblQC' ? 'QC' : 'Reservation'
                                  } 
                                  id={row.RecordId} 
                                  label={`AUD-${row.AuditId}`}
                                />
                              ) : row.AuditId}
                            </TableCell>
                            <TableCell sx={{ fontWeight: 600 }}>{row.Username || 'SYSTEM'}</TableCell>
                            <TableCell>
                              <Typography variant="caption" sx={{ fontWeight: 700, bgcolor: row.Action.includes('DELETE') ? 'error.light' : 'action.hover', p: 0.5, borderRadius: 1 }}>
                                {row.Action}
                              </Typography>
                            </TableCell>
                            <TableCell>{row.TableName || 'N/A'}</TableCell>
                            <TableCell><code>{row.IPAddress}</code></TableCell>
                            <TableCell>{new Date(row.Timestamp).toLocaleString()}</TableCell>
                          </>
                        )}
                      </TableRow>
                    ))}
                    
                    {filteredData.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={tabValue === 0 ? 9 : (tabValue === 1 || tabValue === 2 ? 11 : 8)} align="center" sx={{ py: 5 }}>
                          <Paper variant="outlined" sx={{ py: 3, px: 2, display: 'inline-block', maxWidth: 400, bgcolor: 'transparent', borderStyle: 'dashed' }}>
                            <Search size={32} style={{ color: '#94a3b8', marginBottom: '8px' }} />
                            <Typography variant="subtitle1" fontWeight={600} color="text.secondary">No matching data found</Typography>
                            <Typography variant="body2" color="text.secondary">Try clearing some filters or searching for keywords.</Typography>
                          </Paper>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </TableContainer>
          </Card>
        </>
      ) : (
        /* Tab 4: Barcode Label Management Screen */
        <Grid container spacing={3}>
          {/* Settings / Selection Form */}
          <Grid item xs={12} md={5}>
            <Card sx={{ p: 3, border: '1px solid', borderColor: 'divider', boxShadow: 'none' }}>
              <Typography variant="h4" fontWeight={700} sx={{ mb: 3, display: 'flex', alignItems: 'center', gap: 1 }}>
                <Settings size={20} color="#1a73e8" /> Barcode Specifications
              </Typography>
              
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                <FormControl fullWidth size="small">
                  <InputLabel>Load Master Item Template</InputLabel>
                  <Select
                    value={selectedItemId}
                    label="Load Master Item Template"
                    onChange={(e) => handleItemSelect(e.target.value)}
                  >
                    <MenuItem value="">-- Custom Text Code (Free Text) --</MenuItem>
                    {itemsList.map(itm => (
                      <MenuItem key={itm.ItemId} value={itm.ItemId}>{itm.Name} ({itm.Code})</MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <TextField
                  label="Barcode String / Value"
                  required
                  placeholder="e.g. ITM-001, WH01-Z02-R01-B05"
                  size="small"
                  fullWidth
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                />

                <TextField
                  label="Label Text Description / Title"
                  placeholder="e.g. Logitech Mouse, Delhi Inbound Bin"
                  size="small"
                  fullWidth
                  value={customDesc}
                  onChange={(e) => setCustomDesc(e.target.value)}
                />

                <TextField
                  label="Batch / Reference Number (Optional)"
                  placeholder="e.g. BAT-SSD-001"
                  size="small"
                  fullWidth
                  value={customBatch}
                  onChange={(e) => setCustomBatch(e.target.value)}
                />

                <FormControl fullWidth size="small">
                  <InputLabel>Symbology Type</InputLabel>
                  <Select
                    value={generatorType}
                    label="Symbology Type"
                    onChange={(e) => setGeneratorType(e.target.value as any)}
                  >
                    <MenuItem value="Code128">Code 128 (General Code)</MenuItem>
                    <MenuItem value="EAN13">EAN 13 (Standard Retail GTIN)</MenuItem>
                    <MenuItem value="QRCode">QR Code (2D Matrix)</MenuItem>
                  </Select>
                </FormControl>

                <FormControl fullWidth size="small">
                  <InputLabel>Label Dimensions (Size)</InputLabel>
                  <Select
                    value={generatorLabelSize}
                    label="Label Dimensions (Size)"
                    onChange={(e) => setGeneratorLabelSize(e.target.value)}
                  >
                    <MenuItem value="2x1">2" x 1" (Small Location / Bin Label)</MenuItem>
                    <MenuItem value="3x2">3" x 2" (Standard Carton Label)</MenuItem>
                    <MenuItem value="4x3">4" x 3" (Large Pallet / Box Label)</MenuItem>
                  </Select>
                </FormControl>

                <TextField
                  label="Print Labels Quantity"
                  type="number"
                  size="small"
                  fullWidth
                  value={generatorQty}
                  onChange={(e) => setGeneratorQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                />

                {generatorType !== 'QRCode' && (
                  <>
                    <Box>
                      <Typography variant="caption" color="text.secondary">Barcode scale width ({generatorWidth}x)</Typography>
                      <Slider
                        value={generatorWidth}
                        min={1}
                        max={4}
                        step={1}
                        marks
                        onChange={(e, val) => setGeneratorWidth(val as number)}
                      />
                    </Box>

                    <Box>
                      <Typography variant="caption" color="text.secondary">Barcode bar height ({generatorHeight}px)</Typography>
                      <Slider
                        value={generatorHeight}
                        min={30}
                        max={120}
                        step={10}
                        onChange={(e, val) => setGeneratorHeight(val as number)}
                      />
                    </Box>
                  </>
                )}

                <FormControlLabel
                  control={
                    <Checkbox
                      checked={includeTextCustom}
                      onChange={(e) => setIncludeTextCustom(e.target.checked)}
                      color="primary"
                    />
                  }
                  label="Include human-readable code text on labels"
                />

                <Button
                  variant="contained"
                  color="primary"
                  startIcon={<Printer />}
                  onClick={handlePrintGeneratorLabels}
                  disabled={!customText}
                  sx={{ mt: 2, fontWeight: 700 }}
                >
                  Print {generatorQty} Labels Now
                </Button>
              </Box>
            </Card>
          </Grid>

          {/* Live Label Preview */}
          <Grid item xs={12} md={7}>
            <Card sx={{ p: 3, border: '1px solid', borderColor: 'divider', boxShadow: 'none', height: '100%', display: 'flex', flexDirection: 'column' }}>
              <Typography variant="h4" fontWeight={700} sx={{ mb: 3, display: 'flex', alignItems: 'center', gap: 1 }}>
                <Eye size={20} color="#10b981" /> Output Preview
              </Typography>
              
              <Box sx={{ flexGrow: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', bgcolor: 'action.hover', p: 4, borderRadius: 2, border: '1px dashed', borderColor: 'divider' }}>
                {customText ? (
                  <Paper
                    variant="outlined"
                    sx={{
                      width: generatorLabelSize === '2x1' ? 240 : generatorLabelSize === '3x2' ? 300 : 340,
                      height: generatorLabelSize === '2x1' ? 120 : generatorLabelSize === '3x2' ? 200 : 255,
                      p: 2.5,
                      bgcolor: '#fff',
                      boxShadow: 3,
                      display: 'flex',
                      flexDirection: generatorType === 'QRCode' ? 'row' : 'column',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      textAlign: generatorType === 'QRCode' ? 'left' : 'center',
                      transition: 'all 0.2s ease-in-out'
                    }}
                  >
                    <Box sx={{ width: generatorType === 'QRCode' ? '55%' : '100%' }}>
                      <Typography variant="subtitle1" fontWeight={700} sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {customDesc || 'WMS Custom Label'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block">
                        Code: <b>{customText}</b>
                      </Typography>
                      {customBatch && (
                        <Typography variant="caption" color="text.secondary" display="block">
                          Batch: <b>{customBatch}</b>
                        </Typography>
                      )}
                    </Box>
                    <Box sx={{ mt: generatorType === 'QRCode' ? 0 : 2, display: 'flex', justifyContent: 'center' }}>
                      <Barcode
                        value={customText}
                        type={generatorType}
                        width={generatorWidth}
                        height={generatorHeight}
                      />
                    </Box>
                  </Paper>
                ) : (
                  <Typography variant="body1" color="text.secondary">
                    Configure specifications on the left to see the output preview here.
                  </Typography>
                )}
              </Box>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* History Dialog */}
      <Dialog 
        open={historyModalOpen} 
        onClose={() => setHistoryModalOpen(false)} 
        fullWidth 
        maxWidth="sm"
      >
        <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
          <History size={20} />
          {historyType === 'SO' ? 'Dispatch History' : 'GRN Received History'} — {selectedOrderCode}
        </DialogTitle>
        <DialogContent dividers>
          {historyLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>
          ) : historyData.length === 0 ? (
            <Alert severity="info">No transactions found against this order code.</Alert>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    {historyType === 'SO' ? (
                      <>
                        <TableCell sx={{ fontWeight: 600 }}>Challan No</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Dispatch Code</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Date</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Transporter</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>LR Number</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell sx={{ fontWeight: 600 }}>GRN Code</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Invoice No</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Received Date</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Received By</TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                      </>
                    )}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {historyData.map((row: any, i: number) => (
                    <TableRow key={i} hover>
                      {historyType === 'SO' ? (
                        <>
                          <TableCell><code>{row.DeliveryChallanNo}</code></TableCell>
                          <TableCell>
                            <TransactionLink type="Dispatch" id={row.DispatchCode} />
                          </TableCell>
                          <TableCell>{new Date(row.DispatchDate).toLocaleDateString()}</TableCell>
                          <TableCell>{row.TransporterName || 'N/A'}</TableCell>
                          <TableCell>{row.LRNumber || 'N/A'}</TableCell>
                          <TableCell>
                            <Chip size="small" label={row.Status} color="success" sx={{ fontWeight: 600 }} />
                          </TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell>
                            <TransactionLink type="GRN" id={row.GRNCode} />
                          </TableCell>
                          <TableCell><code>{row.InvoiceNo || 'N/A'}</code></TableCell>
                          <TableCell>{new Date(row.ReceivedDate).toLocaleDateString()}</TableCell>
                          <TableCell>{row.OperatorName || `User ID: ${row.ReceivedBy}`}</TableCell>
                          <TableCell>
                            <Chip 
                              size="small" 
                              label={row.Status} 
                              color={row.Status === 'QC_COMPLETED' ? 'success' : 'warning'} 
                              sx={{ fontWeight: 600 }} 
                            />
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryModalOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* Reusable Barcode Print dialog for Stock status ledger */}
      {selectedLedgerRow && (
        <BarcodePrintDialog
          open={barcodePrintOpen}
          onClose={() => setBarcodePrintOpen(false)}
          itemCode={selectedLedgerRow.ItemCode}
          itemName={selectedLedgerRow.ItemName}
          batchNumber={selectedLedgerRow.BatchNumber}
          defaultQty={1}
        />
      )}
    </Box>
  );
}
