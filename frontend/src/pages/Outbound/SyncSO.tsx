import React, { useEffect, useState } from 'react';
import { 
  Box, Typography, Button, Card, Table, TableBody, TableCell, 
  TableContainer, TableHead, TableRow, CircularProgress, Alert, 
  Chip, Grid, Dialog, DialogTitle, DialogContent, DialogActions, List, ListItem, 
  ListItemText, Divider
} from '@mui/material';
import { RefreshCw, CheckCircle2, XCircle, Play, ShoppingCart } from 'lucide-react';
import api from '../../services/api';
import TransactionLink from '../../components/TransactionLink';

export default function SyncSO() {
  const [sos, setSos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [reserving, setReserving] = useState<number | null>(null);
  
  const [activeSO, setActiveSO] = useState<any>(null);
  const [soDetails, setSoDetails] = useState<any[]>([]);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadSOs = async () => {
    setLoading(true);
    try {
      const res = await api.get('/outbound/sales-orders');
      setSos(res.data);
      setLoading(false);
    } catch (err) {
      setError('Failed to fetch sales order queue.');
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSOs();
  }, []);

  const triggerSync = async () => {
    setSyncing(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.post('/sync/so');
      setSuccess(res.data.message);
      loadSOs();
    } catch (err) {
      setError('Sales order sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleReserve = async (soId: number) => {
    setReserving(soId);
    setError('');
    setSuccess('');
    try {
      const res = await api.post('/outbound/reserve', { soId });
      setSuccess(res.data.message);
      loadSOs();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Inventory reservation failed. Verify stock availability.');
    } finally {
      setReserving(null);
    }
  };

  const handleRelease = async (soId: number) => {
    setError('');
    setSuccess('');
    try {
      const res = await api.post('/outbound/release', { soId });
      setSuccess(res.data.message);
      loadSOs();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to release reservation.');
    }
  };

  const viewDetails = async (so: any) => {
    setActiveSO(so);
    setDetailsLoading(true);
    try {
      const res = await api.get(`/outbound/so-details/${so.SOId}`);
      setSoDetails(res.data);
      setDetailsLoading(false);
    } catch (err) {
      console.error(err);
      setDetailsLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'RESERVED': return 'success';
      case 'PARTIAL_RESERVED': return 'warning';
      case 'PICKING': return 'info';
      case 'PICKED': return 'secondary';
      case 'PACKED': return 'secondary';
      case 'DISPATCHED': return 'success';
      default: return 'default';
    }
  };

  return (
    <Box sx={{ flexGrow: 1 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h2" sx={{ fontWeight: 700 }}>ERP Sales Order Sync</Typography>
          <Typography variant="body2" color="text.secondary">
            Synchronize external Sales Orders from BUSY ERP web services and perform FEFO/FIFO stock reservations.
          </Typography>
        </Box>
        <Button 
          variant="contained" 
          color="primary" 
          startIcon={<RefreshCw className={syncing ? 'animate-spin' : ''} size={16} />}
          onClick={triggerSync}
          disabled={syncing}
          sx={{ fontWeight: 600 }}
        >
          {syncing ? 'Syncing ERP...' : 'Pull New SOs'}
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
                  <TableCell sx={{ fontWeight: 600 }}>Sales Order</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Customer Name</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Sync Date</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sos.map((so) => (
                  <TableRow key={so.SOId} hover>
                    <TableCell><TransactionLink type="SO" id={so.SOCode} /></TableCell>
                    <TableCell>{so.CustomerName} ({so.CustomerCode})</TableCell>
                    <TableCell>{new Date(so.OrderDate).toLocaleDateString()}</TableCell>
                    <TableCell>
                      <Chip label={so.Status} color={getStatusColor(so.Status)} size="small" sx={{ fontWeight: 600 }} />
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        <Button size="small" variant="outlined" onClick={() => viewDetails(so)}>Lines</Button>
                        
                        {so.Status === 'PENDING' && (
                          <Button 
                            size="small" 
                            variant="contained" 
                            color="success" 
                            disabled={reserving === so.SOId}
                            onClick={() => handleReserve(so.SOId)}
                          >
                            {reserving === so.SOId ? 'Reserving...' : 'Auto Reserve'}
                          </Button>
                        )}

                        {so.Status.includes('RESERVED') && (
                          <Button 
                            size="small" 
                            variant="outlined" 
                            color="error" 
                            onClick={() => handleRelease(so.SOId)}
                          >
                            Release
                          </Button>
                        )}
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TableContainer>
      </Card>

      {/* Details Dialog */}
      <Dialog open={!!activeSO} onClose={() => setActiveSO(null)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontWeight: 700 }}>Sales Order Details: {activeSO?.SOCode}</DialogTitle>
        <DialogContent>
          {detailsLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}><CircularProgress /></Box>
          ) : (
            <Box sx={{ mt: 1 }}>
              <Typography variant="body2" sx={{ mb: 1 }}>Customer: <b>{activeSO?.CustomerName}</b></Typography>
              <Typography variant="body2" sx={{ mb: 2 }}>Order Date: <b>{activeSO && new Date(activeSO.OrderDate).toLocaleDateString()}</b></Typography>
              <Divider sx={{ mb: 2 }} />
              <List sx={{ p: 0 }}>
                {soDetails.map((line) => (
                  <ListItem key={line.SODetailId} disablePadding sx={{ mb: 1.5 }}>
                    <ListItemText
                      primary={<Typography variant="body2" sx={{ fontWeight: 600 }}>{line.ItemName} ({line.ItemCode})</Typography>}
                      secondary={
                        <Box sx={{ display: 'flex', gap: 2, mt: 0.5 }}>
                          <Typography variant="caption">Ordered Qty: <b>{line.OrderQty} {line.UOM}</b></Typography>
                          <Typography variant="caption" color="success.main">Reserved Qty: <b>{line.ReservedQty} {line.UOM}</b></Typography>
                          <Typography variant="caption" color="primary.main">Picked Qty: <b>{line.PickedQty} {line.UOM}</b></Typography>
                        </Box>
                      }
                    />
                  </ListItem>
                ))}
              </List>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setActiveSO(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
