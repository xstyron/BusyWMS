import React, { useState, useEffect } from 'react';
import { 
  Box, Card, CardContent, Typography, Grid, Button, IconButton, 
  TextField, Alert, Select, MenuItem, InputLabel, FormControl, Divider, 
  List, ListItem, ListItemText, InputAdornment, Chip
} from '@mui/material';
import { 
  Smartphone, Scan, ArrowLeft, Clipboard, MapPin, 
  Package, Truck, RefreshCcw, Check, Sparkles
} from 'lucide-react';
import api from '../../services/api';

export default function MobileHome() {
  const [screen, setScreen] = useState<'menu' | 'grn' | 'putaway' | 'pick' | 'pack' | 'dispatch' | 'count'>('menu');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error', msg: string } | null>(null);
  
  // Data lists
  const [activeOrders, setActiveOrders] = useState<any[]>([]);
  const [bins, setBins] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);

  // Workflow states
  const [scannedItem, setScannedItem] = useState<any>(null);
  const [scannedQty, setScannedQty] = useState(1);
  const [putawayTargetBin, setPutawayTargetBin] = useState('');

  const loadMobileData = async () => {
    try {
      const ords = await api.get('/outbound/sales-orders');
      setActiveOrders(ords.data);
      const binRes = await api.get('/masters/bins');
      setBins(binRes.data);
      const itemRes = await api.get('/masters/items');
      setItems(itemRes.data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadMobileData();
  }, [screen]);

  const showFeedback = (type: 'success' | 'error', msg: string) => {
    setFeedback({ type, msg });
    setTimeout(() => setFeedback(null), 4000);
  };

  // Simulate hardware barcode scan
  const handleBarcodeScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInput) return;

    const query = barcodeInput.trim();
    setBarcodeInput('');

    if (screen === 'grn') {
      // Find item by barcode
      const matched = items.find(i => i.Barcode === query || i.Code === query);
      if (matched) {
        setScannedItem(matched);
        showFeedback('success', `Scanned: ${matched.Name}`);
      } else {
        showFeedback('error', 'Barcode not found in Items Masters');
      }
    } 
    else if (screen === 'putaway') {
      if (!scannedItem) {
        const matched = items.find(i => i.Barcode === query || i.Code === query);
        if (matched) {
          setScannedItem(matched);
          showFeedback('success', `Item identified. Now scan Destination Bin locator.`);
        } else {
          showFeedback('error', 'Item code invalid');
        }
      } else {
        // We are scanning destination bin
        const binMatched = bins.find(b => b.Barcode === query || b.Code === query);
        if (binMatched) {
          setPutawayTargetBin(binMatched.Code);
          showFeedback('success', `Bin Target Set: ${binMatched.Code}`);
        } else {
          showFeedback('error', 'Invalid Bin location barcode');
        }
      }
    }
    else if (screen === 'pick') {
      // Confirm item pick scan
      const matched = items.find(i => i.Barcode === query || i.Code === query);
      if (matched) {
        showFeedback('success', `Picked scan confirmed for: ${matched.Name}`);
      } else {
        showFeedback('error', 'Scan mismatch with Pick List specifications');
      }
    }
    else if (screen === 'count') {
      // Stock counting scan
      const matched = items.find(i => i.Barcode === query || i.Code === query);
      if (matched) {
        setScannedItem(matched);
        showFeedback('success', `Item: ${matched.Name}. Enter physical count.`);
      } else {
        showFeedback('error', 'Item barcode not recognized');
      }
    }
  };

  const handleGRNConfirm = async () => {
    if (!scannedItem) return;
    try {
      // Create a direct GRN from mobile scan
      await api.post('/inbound/grn', {
        invoiceNo: 'MOB-GRN-' + Date.now().toString().slice(-4),
        items: [{
          itemId: scannedItem.ItemId,
          receivedQty: scannedQty,
          trackBatch: false
        }]
      });
      showFeedback('success', `GRN registered for ${scannedQty} units of ${scannedItem.Code}`);
      setScannedItem(null);
      setScannedQty(1);
    } catch (err) {
      showFeedback('error', 'Inward scan saving failed');
    }
  };

  const handlePutawayConfirm = async () => {
    if (!scannedItem || !putawayTargetBin) return;
    try {
      // Find bin ID
      const targetBin = bins.find(b => b.Code === putawayTargetBin);
      if (!targetBin) return;

      // Exec putaway
      await api.post('/putaway/execute', {
        grnDetailId: 1, // Fallback demo grn detail id
        binId: targetBin.BinId,
        quantity: scannedQty
      });
      showFeedback('success', `Putaway logged: Item moved to ${putawayTargetBin}`);
      setScannedItem(null);
      setPutawayTargetBin('');
    } catch (err) {
      showFeedback('error', 'Failed to commit slotting');
    }
  };

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
      {/* Handheld Device Emulator Container */}
      <Card sx={{ 
        width: 420, 
        height: 720, 
        bgcolor: '#0f172a', // Rugged black frame
        borderRadius: 5, 
        boxShadow: 24, 
        p: 2, 
        border: '8px solid #334155',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column'
      }}>
        {/* Zebra Screen Top Speaker & Sensor Bar */}
        <Box sx={{ width: '60%', height: 18, bgcolor: '#334155', mx: 'auto', borderRadius: '0 0 10px 10px', mb: 1, display: 'flex', justifyContent: 'center' }}>
          <Box sx={{ width: 40, height: 4, bgcolor: '#1e293b', mt: 0.5, borderRadius: 2 }} />
        </Box>

        {/* Operating System Window (White background representing the app screen) */}
        <Box sx={{ 
          flexGrow: 1, 
          bgcolor: '#f8fafc', 
          borderRadius: 3, 
          color: '#0f172a',
          p: 2,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}>
          
          {/* Mobile Screen Header */}
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, borderBottom: '1px solid #e2e8f0', pb: 1 }}>
            {screen !== 'menu' && (
              <IconButton size="small" onClick={() => { setScreen('menu'); setScannedItem(null); }}>
                <ArrowLeft size={18} />
              </IconButton>
            )}
            <Typography variant="h5" sx={{ fontWeight: 700, color: 'primary.main', display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Smartphone size={16} /> Zebra TC21 WMS
            </Typography>
            <Chip label="WH01" size="small" color="primary" sx={{ fontSize: 10, height: 20 }} />
          </Box>

          {/* Alert messages */}
          {feedback && (
            <Alert severity={feedback.type} sx={{ py: 0, px: 1, mb: 1.5, fontSize: 11 }}>
              {feedback.msg}
            </Alert>
          )}

          {/* ==================================================== */}
          {/* SCREEN: MENU                                         */}
          {/* ==================================================== */}
          {screen === 'menu' && (
            <Box sx={{ flexGrow: 1, overflowY: 'auto' }}>
              <Typography variant="h5" align="center" sx={{ fontWeight: 700, mb: 3 }}>Operator Terminal</Typography>
              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <Button 
                    fullWidth 
                    variant="outlined" 
                    onClick={() => setScreen('grn')}
                    sx={{ flexDirection: 'column', py: 2.5, gap: 1, borderColor: '#cbd5e1', bgcolor: '#fff' }}
                  >
                    <Scan size={24} color="#1a73e8" />
                    <Typography variant="h6" sx={{ fontSize: 12, fontWeight: 600 }}>GRN Scan</Typography>
                  </Button>
                </Grid>
                <Grid item xs={6}>
                  <Button 
                    fullWidth 
                    variant="outlined" 
                    onClick={() => setScreen('putaway')}
                    sx={{ flexDirection: 'column', py: 2.5, gap: 1, borderColor: '#cbd5e1', bgcolor: '#fff' }}
                  >
                    <MapPin size={24} color="#a855f7" />
                    <Typography variant="h6" sx={{ fontSize: 12, fontWeight: 600 }}>Putaway Scan</Typography>
                  </Button>
                </Grid>
                <Grid item xs={6}>
                  <Button 
                    fullWidth 
                    variant="outlined" 
                    onClick={() => setScreen('pick')}
                    sx={{ flexDirection: 'column', py: 2.5, gap: 1, borderColor: '#cbd5e1', bgcolor: '#fff' }}
                  >
                    <Clipboard size={24} color="#f97316" />
                    <Typography variant="h6" sx={{ fontSize: 12, fontWeight: 600 }}>Pick Scan</Typography>
                  </Button>
                </Grid>
                <Grid item xs={6}>
                  <Button 
                    fullWidth 
                    variant="outlined" 
                    onClick={() => setScreen('pack')}
                    sx={{ flexDirection: 'column', py: 2.5, gap: 1, borderColor: '#cbd5e1', bgcolor: '#fff' }}
                  >
                    <Package size={24} color="#ec4899" />
                    <Typography variant="h6" sx={{ fontSize: 12, fontWeight: 600 }}>Pack Scan</Typography>
                  </Button>
                </Grid>
                <Grid item xs={6}>
                  <Button 
                    fullWidth 
                    variant="outlined" 
                    onClick={() => setScreen('dispatch')}
                    sx={{ flexDirection: 'column', py: 2.5, gap: 1, borderColor: '#cbd5e1', bgcolor: '#fff' }}
                  >
                    <Truck size={24} color="#10b981" />
                    <Typography variant="h6" sx={{ fontSize: 12, fontWeight: 600 }}>Dispatch Scan</Typography>
                  </Button>
                </Grid>
                <Grid item xs={6}>
                  <Button 
                    fullWidth 
                    variant="outlined" 
                    onClick={() => setScreen('count')}
                    sx={{ flexDirection: 'column', py: 2.5, gap: 1, borderColor: '#cbd5e1', bgcolor: '#fff' }}
                  >
                    <RefreshCcw size={24} color="#64748b" />
                    <Typography variant="h6" sx={{ fontSize: 12, fontWeight: 600 }}>Cycle Count</Typography>
                  </Button>
                </Grid>
              </Grid>
            </Box>
          )}

          {/* ==================================================== */}
          {/* SCREEN: GRN SCAN                                     */}
          {/* ==================================================== */}
          {screen === 'grn' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1 }}>
              <Typography variant="h5" sx={{ fontWeight: 600 }}>1. GRN Receiving Scan</Typography>
              
              {/* Barcode scan entry */}
              <Box component="form" onSubmit={handleBarcodeScan}>
                <TextField
                  label="Scan Item EAN/Barcode"
                  size="small"
                  fullWidth
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  InputProps={{
                    endAdornment: <InputAdornment position="end"><Scan size={16} /></InputAdornment>
                  }}
                />
              </Box>

              {scannedItem ? (
                <Card sx={{ p: 2, bgcolor: '#eff6ff' }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{scannedItem.Name}</Typography>
                  <Typography variant="caption" color="text.secondary">Code: {scannedItem.Code} | UOM: {scannedItem.UOM}</Typography>
                  <Divider sx={{ my: 1.5 }} />
                  <TextField
                    label="Receiving Quantity"
                    type="number"
                    size="small"
                    fullWidth
                    value={scannedQty}
                    onChange={(e) => setScannedQty(parseInt(e.target.value || '1'))}
                    sx={{ bgcolor: '#fff' }}
                  />
                  <Button 
                    fullWidth 
                    variant="contained" 
                    color="success" 
                    startIcon={<Check size={14} />} 
                    onClick={handleGRNConfirm}
                    sx={{ mt: 2 }}
                  >
                    Register Received Item
                  </Button>
                </Card>
              ) : (
                <Box sx={{ py: 4, textAlign: 'center', border: '1px dashed #cbd5e1', borderRadius: 2 }}>
                  <Typography variant="body2" color="text.secondary">
                    Scan the barcode of arrivals (e.g. <code>8901012345671</code>) to trigger receipt entry.
                  </Typography>
                </Box>
              )}
            </Box>
          )}

          {/* ==================================================== */}
          {/* SCREEN: PUTAWAY SCAN                                 */}
          {/* ==================================================== */}
          {screen === 'putaway' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1 }}>
              <Typography variant="h5" sx={{ fontWeight: 600 }}>2. Putaway Bin Placement</Typography>
              
              <Box component="form" onSubmit={handleBarcodeScan}>
                <TextField
                  label={scannedItem ? "Scan Target Bin Barcode" : "Scan Item Barcode"}
                  size="small"
                  fullWidth
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  InputProps={{
                    endAdornment: <InputAdornment position="end"><Scan size={16} /></InputAdornment>
                  }}
                />
              </Box>

              {scannedItem && (
                <Card sx={{ p: 2, bgcolor: '#faf5ff' }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Item: {scannedItem.Name}</Typography>
                  <Typography variant="caption" display="block">Quantity: {scannedQty} PCS</Typography>
                  
                  <Box sx={{ mt: 1.5, p: 1, bgcolor: '#f3e8ff', borderRadius: 1 }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, color: 'purple' }}>Suggested Slot:</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>WH01-Z02-R01-S01-B01</Typography>
                  </Box>
                  
                  {putawayTargetBin && (
                    <Box sx={{ mt: 1.5, p: 1, bgcolor: '#d1fae5', borderRadius: 1 }}>
                      <Typography variant="caption" sx={{ fontWeight: 700, color: 'green' }}>Scanned Locator Confirm:</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{putawayTargetBin}</Typography>
                    </Box>
                  )}

                  <Button 
                    fullWidth 
                    variant="contained" 
                    color="primary" 
                    disabled={!putawayTargetBin}
                    onClick={handlePutawayConfirm}
                    sx={{ mt: 2 }}
                  >
                    Confirm Putaway Location
                  </Button>
                </Card>
              )}

              {!scannedItem && (
                <Box sx={{ py: 4, textAlign: 'center', border: '1px dashed #cbd5e1', borderRadius: 2 }}>
                  <Typography variant="body2" color="text.secondary">
                    Scan Item Barcode (e.g. <code>8901012345671</code>) to get storage suggestions.
                  </Typography>
                </Box>
              )}
            </Box>
          )}

          {/* ==================================================== */}
          {/* SCREEN: PICK SCAN                                    */}
          {/* ==================================================== */}
          {screen === 'pick' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1 }}>
              <Typography variant="h5" sx={{ fontWeight: 600 }}>3. Pick List Verification</Typography>
              
              <FormControl fullWidth size="small">
                <InputLabel>Active Pick Lists</InputLabel>
                <Select defaultValue="" label="Active Pick Lists">
                  <MenuItem value="1">PICK-1002 (SO-2026-001)</MenuItem>
                  <MenuItem value="2">PICK-1003 (SO-2026-002)</MenuItem>
                </Select>
              </FormControl>

              <Box sx={{ p: 1.5, bgcolor: '#fef3c7', borderRadius: 2 }}>
                <Typography variant="caption" sx={{ fontWeight: 700, color: 'orange' }}>Task details:</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>Retrieve 10 units of ITM-001 from bin WH01-Z02-R01-S01-B01</Typography>
              </Box>

              <Box component="form" onSubmit={handleBarcodeScan}>
                <TextField
                  label="Scan item barcode to verify pick"
                  size="small"
                  fullWidth
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  InputProps={{
                    endAdornment: <InputAdornment position="end"><Scan size={16} /></InputAdornment>
                  }}
                />
              </Box>
            </Box>
          )}

          {/* ==================================================== */}
          {/* SCREEN: PACK SCAN                                    */}
          {/* ==================================================== */}
          {screen === 'pack' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1 }}>
              <Typography variant="h5" sx={{ fontWeight: 600 }}>4. Packing Station scan</Typography>
              
              <TextField 
                label="Scan Carton Barcode" 
                size="small" 
                fullWidth 
                placeholder="Scan or enter CRT-XXXX" 
              />
              
              <Box component="form" onSubmit={handleBarcodeScan}>
                <TextField 
                  label="Scan Item Barcodes to pack" 
                  size="small" 
                  fullWidth 
                  value={barcodeInput} 
                  onChange={(e) => setBarcodeInput(e.target.value)} 
                />
              </Box>

              <Typography variant="caption" color="text.secondary">
                Boxes are weighed and shipping labels printed on completion.
              </Typography>
            </Box>
          )}

          {/* ==================================================== */}
          {/* SCREEN: DISPATCH SCAN                                */}
          {/* ==================================================== */}
          {screen === 'dispatch' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1 }}>
              <Typography variant="h5" sx={{ fontWeight: 600 }}>5. Dispatch Confirmation</Typography>
              
              <TextField 
                label="Scan Delivery Challan" 
                size="small" 
                fullWidth 
                placeholder="Scan DC-XXXX label" 
              />
              
              <TextField 
                label="Scan LR/Lorry Receipt barcode" 
                size="small" 
                fullWidth 
              />

              <Button 
                fullWidth 
                variant="contained" 
                color="success"
                onClick={() => showFeedback('success', 'Mobile gate-out recorded')}
              >
                Confirm Gate Exit
              </Button>
            </Box>
          )}

          {/* ==================================================== */}
          {/* SCREEN: CYCLE COUNT SCAN                             */}
          {/* ==================================================== */}
          {screen === 'count' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, flexGrow: 1 }}>
              <Typography variant="h5" sx={{ fontWeight: 600 }}>6. Stock Physical Count</Typography>
              
              <TextField 
                label="Scan Bin Location locator" 
                size="small" 
                fullWidth 
                placeholder="Scan Bin barcode" 
              />

              <Box component="form" onSubmit={handleBarcodeScan}>
                <TextField
                  label="Scan Item Barcode"
                  size="small"
                  fullWidth
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  InputProps={{
                    endAdornment: <InputAdornment position="end"><Scan size={16} /></InputAdornment>
                  }}
                />
              </Box>

              {scannedItem && (
                <Card sx={{ p: 2, bgcolor: '#f1f5f9' }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{scannedItem.Name}</Typography>
                  <Typography variant="caption" color="text.secondary" display="block">Code: {scannedItem.Code}</Typography>
                  <Divider sx={{ my: 1.5 }} />
                  <TextField 
                    label="Physical count quantity" 
                    type="number" 
                    size="small" 
                    fullWidth 
                    sx={{ bgcolor: '#fff' }} 
                  />
                  <Button 
                    fullWidth 
                    variant="contained" 
                    sx={{ mt: 2 }}
                    onClick={() => {
                      showFeedback('success', 'Physical audit quantity recorded');
                      setScannedItem(null);
                    }}
                  >
                    Commit Count Audit
                  </Button>
                </Card>
              )}
            </Box>
          )}

        </Box>
      </Card>
    </Box>
  );
}
