import React, { useEffect, useState } from 'react';
import { 
  Box, Typography, Button, Card, Table, TableBody, TableCell, 
  TableContainer, TableHead, TableRow, CircularProgress, Alert, 
  Chip, List, ListItem, ListItemText, Grid
} from '@mui/material';
import { RefreshCw, CheckCircle, AlertOctagon, HelpCircle, History } from 'lucide-react';
import api from '../../services/api';
import TransactionLink from '../../components/TransactionLink';

export default function SyncPO() {
  const [pendingPOs, setPendingPOs] = useState<any[]>([]);
  const [syncLogs, setSyncLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const posRes = await api.get('/inbound/pending-pos');
      setPendingPOs(posRes.data);
      const logsRes = await api.get('/sync/logs');
      setSyncLogs(logsRes.data.filter((l: any) => l.SyncType === 'PO_SYNC' || l.SyncType === 'DISPATCH_SYNC'));
      setLoading(false);
    } catch (err) {
      setError('Failed to fetch synchronized data.');
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const triggerSync = async () => {
    setSyncing(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await api.post('/sync/po');
      setSuccessMsg(res.data.message);
      loadData();
    } catch (err: any) {
      setError('ERP Sync failed. Please verify ERP web service availability.');
    } finally {
      setSyncing(false);
    }
  };

  const retryLog = async (logId: number) => {
    try {
      await api.post(`/sync/retry/${logId}`);
      loadData();
    } catch (err) {
      alert('Retry failed');
    }
  };

  return (
    <Box sx={{ flexGrow: 1 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h2" sx={{ fontWeight: 700 }}>ERP Purchase Order Sync</Typography>
          <Typography variant="body2" color="text.secondary">
            Synchronize external Purchase Orders from BUSY ERP web services.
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
          {syncing ? 'Syncing ERP...' : 'Pull New POs'}
        </Button>
      </Box>

      {successMsg && <Alert severity="success" sx={{ mb: 3 }} onClose={() => setSuccessMsg('')}>{successMsg}</Alert>}
      {error && <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError('')}>{error}</Alert>}

      <Grid container spacing={3}>
        {/* Sync PO list */}
        <Grid item xs={12} lg={8}>
          <Card sx={{ p: 2 }}>
            <Typography variant="h4" sx={{ mb: 2, fontWeight: 700 }}>Synced & Active PO Queue</Typography>
            <TableContainer>
              {loading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}><CircularProgress /></Box>
              ) : (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 600 }}>PO Number</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Vendor</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Sync Date</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pendingPOs.map((po) => (
                      <TableRow key={po.POId}>
                        <TableCell><TransactionLink type="PO" id={po.POCode} /></TableCell>
                        <TableCell>{po.VendorName} ({po.VendorCode})</TableCell>
                        <TableCell>{new Date(po.OrderDate).toLocaleDateString()}</TableCell>
                        <TableCell>
                          <Chip label="Ready to Receive" color="info" size="small" sx={{ fontWeight: 600 }} />
                        </TableCell>
                      </TableRow>
                    ))}
                    {pendingPOs.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} align="center" sx={{ py: 3 }}>
                          No pending POs waiting to be received.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </TableContainer>
          </Card>
        </Grid>

        {/* Sync Logs */}
        <Grid item xs={12} lg={4}>
          <Card sx={{ p: 2 }}>
            <Typography variant="h4" sx={{ mb: 2, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
              <History size={18} /> Integration logs
            </Typography>
            <List sx={{ maxHeight: 380, overflow: 'auto' }}>
              {syncLogs.map((log) => (
                <ListItem 
                  key={log.ApiLogId} 
                  sx={{ 
                    mb: 1.5, 
                    border: '1px solid', 
                    borderColor: 'divider', 
                    borderRadius: 2,
                    bgcolor: log.Status === 'SUCCESS' ? 'transparent' : '#fef2f2'
                  }}
                  secondaryAction={
                    log.Status === 'ERROR' && (
                      <Button size="small" variant="outlined" color="error" onClick={() => retryLog(log.ApiLogId)}>
                        Retry
                      </Button>
                    )
                  }
                >
                  <ListItemText
                    primary={
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>{log.SyncType}</Typography>
                        {log.Status === 'SUCCESS' ? (
                          <CheckCircle size={14} color="#10b981" />
                        ) : (
                          <AlertOctagon size={14} color="#ef4444" />
                        )}
                      </Box>
                    }
                    secondary={
                      <Box sx={{ mt: 0.5 }}>
                        <Typography variant="caption" color="text.secondary" display="block">
                          {new Date(log.Timestamp).toLocaleString()}
                        </Typography>
                        {log.ErrorMessage && (
                          <Typography variant="caption" color="error.main" sx={{ fontStyle: 'italic', display: 'block' }}>
                            Error: {log.ErrorMessage}
                          </Typography>
                        )}
                      </Box>
                    }
                  />
                </ListItem>
              ))}
              {syncLogs.length === 0 && (
                <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 3 }}>
                  No integration logs available.
                </Typography>
              )}
            </List>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
