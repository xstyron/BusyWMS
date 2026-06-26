import React, { useEffect, useState } from 'react';
import { 
  Box, Typography, Button, Card, Table, TableBody, TableCell, 
  TableContainer, TableHead, TableRow, CircularProgress, Alert, 
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, 
  Chip, List, ListItem, ListItemText, Divider, FormControl, InputLabel, Select, MenuItem
} from '@mui/material';
import { Play, Clipboard, CheckSquare, ListPlus } from 'lucide-react';
import api from '../../services/api';
import TransactionLink from '../../components/TransactionLink';

export default function Picking() {
  const [pickLists, setPickLists] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Dialog states
  const [openGenDialog, setOpenGenDialog] = useState(false);
  const [soList, setSoList] = useState<any[]>([]);
  const [selectedSOId, setSelectedSOId] = useState<number | string>('');
  
  const [activePickList, setActivePickList] = useState<any>(null);
  const [pickLines, setPickLines] = useState<any[]>([]);
  const [linesLoading, setLinesLoading] = useState(false);
  
  // Pick confirmation quantities
  const [pickedQtys, setPickedQtys] = useState<Record<number, number>>({});
  const [scannedBarcodes, setScannedBarcodes] = useState<Record<number, string>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/outbound/pick-lists');
      setPickLists(res.data);
      setLoading(false);
    } catch (err) {
      setError('Failed to fetch pick lists');
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openGenModal = async () => {
    setSelectedSOId('');
    try {
      const res = await api.get('/outbound/sales-orders');
      // Show orders that are RESERVED and don't have pick lists generated
      setSoList(res.data.filter((so: any) => so.Status === 'RESERVED' || so.Status === 'PARTIAL_RESERVED'));
      setOpenGenDialog(true);
    } catch (err) {
      alert('Failed to load reserved orders');
    }
  };

  const handleCreatePickList = async () => {
    if (!selectedSOId) return;
    try {
      await api.post('/outbound/pick-list', { soId: selectedSOId });
      setSuccess('Pick list generated successfully');
      setOpenGenDialog(false);
      loadData();
    } catch (err) {
      alert('Failed to generate pick list');
    }
  };

  const openPickConfirmModal = async (list: any) => {
    setActivePickList(list);
    setLinesLoading(true);
    try {
      const res = await api.get(`/outbound/pick-list/${list.PickListId}`);
      setPickLines(res.data);
      
      const pQtys: Record<number, number> = {};
      const scans: Record<number, string> = {};
      res.data.forEach((line: any) => {
        pQtys[line.PickDetailId] = line.Quantity - line.PickedQty;
        scans[line.PickDetailId] = '';
      });
      setPickedQtys(pQtys);
      setScannedBarcodes(scans);
      setLinesLoading(false);
    } catch (err) {
      alert('Failed to fetch picking details');
      setLinesLoading(false);
    }
  };

  const handleQtyChange = (detailId: number, val: number, max: number) => {
    setPickedQtys(prev => ({ ...prev, [detailId]: Math.min(val, max) }));
  };

  const handleBarcodeScanChange = (detailId: number, val: string) => {
    setScannedBarcodes(prev => ({ ...prev, [detailId]: val }));
  };

  const handleSubmitPicking = async () => {
    if (!activePickList) return;

    // Verify barcode scan for all lines with picked Qty > 0
    for (const line of pickLines) {
      const picked = pickedQtys[line.PickDetailId] || 0;
      if (picked > 0) {
        const scanVal = (scannedBarcodes[line.PickDetailId] || '').trim().toLowerCase();
        if (!scanVal) {
          alert(`Verification required: Please scan the Bin Barcode for item "${line.ItemName}" in bin "${line.BinCode}".`);
          return;
        }

        const matchBarcode = line.BinBarcode ? line.BinBarcode.toString().trim().toLowerCase() : '';
        const matchCode = line.BinCode ? line.BinCode.toString().trim().toLowerCase() : '';

        if (scanVal !== matchBarcode && scanVal !== matchCode) {
          alert(`Verification Failed for "${line.ItemName}"! Scanned value "${scannedBarcodes[line.PickDetailId]}" does not match Bin Barcode ("${line.BinBarcode || ''}") or Bin Code ("${line.BinCode || ''}").`);
          return;
        }
      }
    }

    const payloadLines = pickLines.map(line => ({
      pickDetailId: line.PickDetailId,
      pickedQty: pickedQtys[line.PickDetailId] || 0
    }));

    try {
      await api.post('/outbound/pick-confirm', {
        pickListId: activePickList.PickListId,
        items: payloadLines
      });
      setSuccess('Picking confirmation recorded.');
      setActivePickList(null);
      loadData();
    } catch (err) {
      alert('Failed to submit picking report');
    }
  };

  return (
    <Box sx={{ flexGrow: 1 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h2" sx={{ fontWeight: 700 }}>Order Picking (Pick Lists)</Typography>
          <Typography variant="body2" color="text.secondary">
            Generate pick waves for reserved Sales Orders, verify storage locations, and execute pick scans.
          </Typography>
        </Box>
        <Button 
          variant="contained" 
          startIcon={<ListPlus size={16} />}
          onClick={openGenModal}
        >
          Generate Pick List
        </Button>
      </Box>

      {success && <Alert severity="success" sx={{ mb: 3 }} onClose={() => setSuccess('')}>{success}</Alert>}
      {error && <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError('')}>{error}</Alert>}

      <Card sx={{ p: 2 }}>
        <TableContainer>
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}><CircularProgress /></Box>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>Pick Code</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Sales Order</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Generated By</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Date</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pickLists.map((list) => (
                  <TableRow key={list.PickListId} hover>
                    <TableCell><TransactionLink type="Pick" id={list.PickCode} /></TableCell>
                    <TableCell><TransactionLink type="SO" id={list.SOCode} /></TableCell>
                    <TableCell>{list.CreatorName}</TableCell>
                    <TableCell>
                      <Chip 
                        label={list.Status} 
                        color={list.Status === 'COMPLETED' ? 'success' : 'warning'} 
                        size="small" 
                        sx={{ fontWeight: 600 }} 
                      />
                    </TableCell>
                    <TableCell>{new Date(list.CreatedAt).toLocaleDateString()}</TableCell>
                    <TableCell>
                      {list.Status !== 'COMPLETED' && (
                        <Button 
                          variant="outlined" 
                          size="small" 
                          startIcon={<Play size={14} />}
                          onClick={() => openPickConfirmModal(list)}
                        >
                          Execute Pick
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {pickLists.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 3 }}>No pick lists generated yet.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </TableContainer>
      </Card>

      {/* Generate Pick List Dialog */}
      <Dialog open={openGenDialog} onClose={() => setOpenGenDialog(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 700 }}>Generate Order Pick List</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
          <FormControl fullWidth size="small" sx={{ mt: 1 }}>
            <InputLabel>Reserved Sales Order</InputLabel>
            <Select
              value={selectedSOId}
              label="Reserved Sales Order"
              onChange={(e) => setSelectedSOId(e.target.value)}
            >
              <MenuItem value="">-- Select Order --</MenuItem>
              {soList.map(so => (
                <MenuItem key={so.SOId} value={so.SOId}>{so.SOCode} - {so.CustomerName}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenGenDialog(false)}>Cancel</Button>
          <Button variant="contained" disabled={!selectedSOId} onClick={handleCreatePickList}>Generate</Button>
        </DialogActions>
      </Dialog>

      {/* Picking Execution Dialog */}
      <Dialog open={!!activePickList} onClose={() => setActivePickList(null)} fullWidth maxWidth="lg">
        <DialogTitle sx={{ fontWeight: 700 }}>Picking Verification: {activePickList?.PickCode}</DialogTitle>
        <DialogContent>
          {linesLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}><CircularProgress /></Box>
          ) : (
            <Box sx={{ mt: 1 }}>
              <Typography variant="body2" sx={{ mb: 2 }}>Retrieve items from the designated bins. FIFO rules apply.</Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 600 }}>Bin Location</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Zone / Rack</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Item Description</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Batch</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Allocated Qty</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Picked Qty</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Scan Bin Barcode</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Pick Quantity</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pickLines.map((line) => {
                      const max = line.Quantity - line.PickedQty;
                      return (
                        <TableRow key={line.PickDetailId} hover>
                          <TableCell sx={{ fontWeight: 700, color: 'primary.main' }}><code>{line.BinCode}</code></TableCell>
                          <TableCell>
                            <Typography variant="body2" sx={{ fontWeight: 500 }}>{line.ZoneCode || 'N/A'}</Typography>
                            <Typography variant="caption" color="text.secondary">{line.RackName || line.RackCode || 'N/A'}</Typography>
                          </TableCell>
                          <TableCell>{line.ItemName} ({line.ItemCode})</TableCell>
                          <TableCell>{line.BatchNumber ? <Chip size="small" label={line.BatchNumber} color="primary" variant="outlined" /> : 'N/A'}</TableCell>
                          <TableCell>{line.Quantity} PCS</TableCell>
                          <TableCell>{line.PickedQty} PCS</TableCell>
                          <TableCell>
                            <TextField
                              placeholder="Scan bin..."
                              size="small"
                              sx={{ width: 145 }}
                              value={scannedBarcodes[line.PickDetailId] ?? ''}
                              onChange={(e) => handleBarcodeScanChange(line.PickDetailId, e.target.value)}
                              disabled={max === 0}
                            />
                          </TableCell>
                          <TableCell>
                            <TextField
                              type="number"
                              size="small"
                              sx={{ width: 90 }}
                              value={pickedQtys[line.PickDetailId] ?? ''}
                              onChange={(e) => handleQtyChange(line.PickDetailId, parseFloat(e.target.value || '0'), max)}
                              disabled={max === 0}
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setActivePickList(null)}>Cancel</Button>
          <Button variant="contained" onClick={handleSubmitPicking}>Confirm Pick Completion</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
