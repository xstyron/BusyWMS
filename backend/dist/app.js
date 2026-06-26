"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const http_1 = __importDefault(require("http"));
const socket_io_1 = require("socket.io");
const swagger_ui_express_1 = __importDefault(require("swagger-ui-express"));
const db_1 = __importDefault(require("./config/db"));
// Controllers
const AuthController_1 = require("./interfaces/controllers/AuthController");
const MasterController_1 = require("./interfaces/controllers/MasterController");
const SyncController_1 = require("./interfaces/controllers/SyncController");
const GrnController_1 = require("./interfaces/controllers/GrnController");
const PutawayController_1 = require("./interfaces/controllers/PutawayController");
const InventoryController_1 = require("./interfaces/controllers/InventoryController");
const OutboundController_1 = require("./interfaces/controllers/OutboundController");
const ReportController_1 = require("./interfaces/controllers/ReportController");
const SettingController_1 = require("./interfaces/controllers/SettingController");
const CycleCountController_1 = require("./interfaces/controllers/CycleCountController");
const DamageController_1 = require("./interfaces/controllers/DamageController");
const BarcodeController_1 = require("./interfaces/controllers/BarcodeController");
const BarcodeTemplateController_1 = require("./interfaces/controllers/BarcodeTemplateController");
const NotificationController_1 = require("./interfaces/controllers/NotificationController");
const SyncScheduler_1 = require("./services/SyncScheduler");
// Middlewares
const auth_1 = require("./interfaces/middlewares/auth");
dotenv_1.default.config();
const app = (0, express_1.default)();
const server = http_1.default.createServer(app);
const io = new socket_io_1.Server(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST', 'PUT', 'DELETE']
    }
});
const PORT = process.env.PORT || 5000;
app.use((0, cors_1.default)({
    origin: process.env.CORS_ORIGIN || '*', // Set CORS_ORIGIN env var in production to whitelist specific frontend URLs
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express_1.default.json({ limit: '2mb' })); // Security: body size limit prevents payload bombs
app.use(express_1.default.urlencoded({ extended: true, limit: '2mb' }));
// Socket.io connection logging
io.on('connection', (socket) => {
    console.log(`Socket client connected: ${socket.id}`);
    socket.on('join_warehouse', (warehouseId) => {
        socket.join(`warehouse_${warehouseId}`);
        console.log(`Socket ${socket.id} joined warehouse_${warehouseId}`);
    });
    socket.on('disconnect', () => {
        console.log(`Socket client disconnected: ${socket.id}`);
    });
});
// Broadcast helper middleware to expose Socket.IO in routes
app.use((req, res, next) => {
    req.io = io;
    next();
});
// ==========================================
// API ROUTES
// ==========================================
// Authentication
app.post('/api/auth/login', AuthController_1.AuthController.login);
// BUG-013 FIX: Register is now protected — only Admins can create new users
app.post('/api/auth/register', auth_1.authenticateJWT, (0, auth_1.requireRoles)(['Admin']), AuthController_1.AuthController.register);
app.get('/api/auth/profile', auth_1.authenticateJWT, AuthController_1.AuthController.getProfile);
// Masters (RBAC Enforced)
app.get('/api/masters/warehouses', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'read'), MasterController_1.MasterController.getWarehouses);
app.post('/api/masters/warehouses', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'create'), MasterController_1.MasterController.createWarehouse);
app.put('/api/masters/warehouses/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'update'), MasterController_1.MasterController.updateWarehouse);
app.delete('/api/masters/warehouses/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'delete'), MasterController_1.MasterController.deleteWarehouse);
app.get('/api/masters/zones', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'read'), MasterController_1.MasterController.getZones);
app.post('/api/masters/zones', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'create'), MasterController_1.MasterController.createZone);
app.put('/api/masters/zones/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'update'), MasterController_1.MasterController.updateZone);
app.delete('/api/masters/zones/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'delete'), MasterController_1.MasterController.deleteZone);
app.get('/api/masters/racks', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'read'), MasterController_1.MasterController.getRacks);
app.post('/api/masters/racks', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'create'), MasterController_1.MasterController.createRack);
app.put('/api/masters/racks/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'update'), MasterController_1.MasterController.updateRack);
app.delete('/api/masters/racks/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'delete'), MasterController_1.MasterController.deleteRack);
app.get('/api/masters/shelves', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'read'), MasterController_1.MasterController.getShelves);
app.post('/api/masters/shelves', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'create'), MasterController_1.MasterController.createShelf);
app.put('/api/masters/shelves/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'update'), MasterController_1.MasterController.updateShelf);
app.delete('/api/masters/shelves/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'delete'), MasterController_1.MasterController.deleteShelf);
app.get('/api/masters/bins', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'read'), MasterController_1.MasterController.getBins);
app.post('/api/masters/bins', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'create'), MasterController_1.MasterController.createBin);
app.put('/api/masters/bins/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'update'), MasterController_1.MasterController.updateBin);
app.delete('/api/masters/bins/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'delete'), MasterController_1.MasterController.deleteBin);
app.get('/api/masters/items', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'read'), MasterController_1.MasterController.getItems);
app.post('/api/masters/items', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'create'), MasterController_1.MasterController.createItem);
app.put('/api/masters/items/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'update'), MasterController_1.MasterController.updateItem);
app.delete('/api/masters/items/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'delete'), MasterController_1.MasterController.deleteItem);
app.get('/api/masters/batches', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'read'), MasterController_1.MasterController.getBatches);
app.get('/api/masters/serials', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'read'), MasterController_1.MasterController.getSerials);
app.get('/api/masters/roles', auth_1.authenticateJWT, (0, auth_1.requireRoles)(['Admin']), MasterController_1.MasterController.getRoles);
app.get('/api/masters/users', auth_1.authenticateJWT, (0, auth_1.requireRoles)(['Admin', 'Warehouse Manager']), MasterController_1.MasterController.getUsers);
app.put('/api/masters/users/:id', auth_1.authenticateJWT, (0, auth_1.requireRoles)(['Admin', 'Warehouse Manager']), MasterController_1.MasterController.updateUser);
app.delete('/api/masters/users/:id', auth_1.authenticateJWT, (0, auth_1.requireRoles)(['Admin']), MasterController_1.MasterController.deleteUser);
// Inbound Operations
app.get('/api/inbound/pending-pos', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inbound', 'read'), GrnController_1.GrnController.getPendingPOs);
app.get('/api/inbound/po-details/:poId', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inbound', 'read'), GrnController_1.GrnController.getPODetails);
app.post('/api/inbound/grn', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inbound', 'create'), GrnController_1.GrnController.createGRN);
app.get('/api/inbound/grns', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inbound', 'read'), GrnController_1.GrnController.getGRNs);
app.get('/api/inbound/grn-details/:grnId', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inbound', 'read'), GrnController_1.GrnController.getGRNDetails);
app.post('/api/inbound/qc', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inbound', 'create'), GrnController_1.GrnController.processQC);
// Putaway Operations
app.get('/api/putaway/pending', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inbound', 'read'), PutawayController_1.PutawayController.getPendingPutaway);
app.post('/api/putaway/suggest', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inbound', 'read'), (0, auth_1.requireFeature)('MODULE_PUTAWAY'), PutawayController_1.PutawayController.suggestBins);
app.post('/api/putaway/execute', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inbound', 'update'), (0, auth_1.requireFeature)('MODULE_PUTAWAY'), PutawayController_1.PutawayController.executePutaway);
app.get('/api/putaway/history', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inbound', 'read'), PutawayController_1.PutawayController.getPutawayHistory);
// Inventory & Stock Transfers
app.get('/api/inventory/stock', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inventory', 'read'), InventoryController_1.InventoryController.getInventory);
app.get('/api/inventory/serials', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inventory', 'read'), InventoryController_1.InventoryController.getSerialStocks);
app.post('/api/inventory/transfer', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inventory', 'create'), InventoryController_1.InventoryController.transferStock);
app.get('/api/inventory/transfers', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inventory', 'read'), InventoryController_1.InventoryController.getTransferHistory);
// Cycle Counting & Stock Verification
app.post('/api/inventory/cycle-count', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inventory', 'create'), CycleCountController_1.CycleCountController.createCycleCount);
app.get('/api/inventory/cycle-counts', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inventory', 'read'), CycleCountController_1.CycleCountController.getCycleCounts);
app.get('/api/inventory/cycle-count/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inventory', 'read'), CycleCountController_1.CycleCountController.getCycleCountDetails);
app.post('/api/inventory/cycle-count/record', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inventory', 'update'), CycleCountController_1.CycleCountController.recordCountQty);
app.post('/api/inventory/cycle-count/approve', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inventory', 'update'), CycleCountController_1.CycleCountController.approveCycleCount);
// Damage Stock Controls
app.post('/api/inventory/damage/report', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inventory', 'create'), DamageController_1.DamageController.reportDamage);
app.get('/api/inventory/damages', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inventory', 'read'), DamageController_1.DamageController.getDamages);
app.post('/api/inventory/damage/review', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inventory', 'update'), DamageController_1.DamageController.reviewDamage);
// Outbound Operations
app.get('/api/outbound/sales-orders', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'read'), OutboundController_1.OutboundController.getSalesOrders);
app.get('/api/outbound/so-details/:soId', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'read'), OutboundController_1.OutboundController.getSODetails);
app.post('/api/outbound/reserve', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'update'), OutboundController_1.OutboundController.reserveSO);
app.post('/api/outbound/release', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'update'), OutboundController_1.OutboundController.releaseSO);
// Picking & Packing
app.post('/api/outbound/pick-list', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'create'), (0, auth_1.requireFeature)('MODULE_PICKUP'), OutboundController_1.OutboundController.createPickList);
app.get('/api/outbound/pick-lists', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'read'), (0, auth_1.requireFeature)('MODULE_PICKUP'), OutboundController_1.OutboundController.getPickLists);
app.get('/api/outbound/pick-list/:pickListId', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'read'), (0, auth_1.requireFeature)('MODULE_PICKUP'), OutboundController_1.OutboundController.getPickListDetails);
app.post('/api/outbound/pick-confirm', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'update'), (0, auth_1.requireFeature)('MODULE_PICKUP'), OutboundController_1.OutboundController.confirmPick);
app.post('/api/outbound/pack', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'update'), (0, auth_1.requireFeature)('MODULE_DISPATCH'), OutboundController_1.OutboundController.executePacking);
// Dispatch
app.post('/api/outbound/dispatch', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'update'), (0, auth_1.requireFeature)('MODULE_DISPATCH'), OutboundController_1.OutboundController.confirmDispatch);
// Wave & Batch Picking
app.get('/api/outbound/waves', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'read'), (0, auth_1.requireFeature)('MODULE_PICKUP'), OutboundController_1.OutboundController.getWaves);
app.post('/api/outbound/wave', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'create'), (0, auth_1.requireFeature)('MODULE_PICKUP'), OutboundController_1.OutboundController.createWave);
app.get('/api/outbound/batch-pick-summary', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'read'), (0, auth_1.requireFeature)('MODULE_PICKUP'), OutboundController_1.OutboundController.getBatchPickSummary);
// System Settings, Features & Permissions (Protected by Settings resource or Roles)
app.get('/api/settings/features', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'read'), SettingController_1.SettingController.getFeatures);
app.put('/api/settings/features', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'update'), SettingController_1.SettingController.updateFeatures);
app.get('/api/settings/configs', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'read'), SettingController_1.SettingController.getSettings);
app.put('/api/settings/configs', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'update'), SettingController_1.SettingController.updateSettings);
app.get('/api/settings/permissions', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'read'), SettingController_1.SettingController.getPermissions);
app.put('/api/settings/permissions', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'update'), SettingController_1.SettingController.updatePermissions);
app.get('/api/settings/login-history', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'read'), SettingController_1.SettingController.getLoginHistory);
// Barcode Generation & Scanning Validations
app.get('/api/barcode/generate', BarcodeController_1.BarcodeController.generateBarcode);
app.post('/api/barcode/validate', auth_1.authenticateJWT, (0, auth_1.requireFeature)('MODULE_BARCODE'), BarcodeController_1.BarcodeController.validateBarcode);
app.get('/api/barcode/print-details', auth_1.authenticateJWT, BarcodeController_1.BarcodeController.getPrintDetails);
// Barcode Templates Configuration CRUD
app.get('/api/barcode/templates', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'read'), BarcodeTemplateController_1.BarcodeTemplateController.getTemplates);
app.get('/api/barcode/templates/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'read'), BarcodeTemplateController_1.BarcodeTemplateController.getTemplateById);
app.post('/api/barcode/templates', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'update'), BarcodeTemplateController_1.BarcodeTemplateController.createTemplate);
app.put('/api/barcode/templates/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'update'), BarcodeTemplateController_1.BarcodeTemplateController.updateTemplate);
app.delete('/api/barcode/templates/:id', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'update'), BarcodeTemplateController_1.BarcodeTemplateController.deleteTemplate);
app.post('/api/barcode/templates/:id/default', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'update'), BarcodeTemplateController_1.BarcodeTemplateController.setDefaultTemplate);
// System & User Notifications
app.get('/api/notifications', auth_1.authenticateJWT, (0, auth_1.requireFeature)('MODULE_NOTIFICATIONS'), NotificationController_1.NotificationController.getNotifications);
app.put('/api/notifications/:id/read', auth_1.authenticateJWT, (0, auth_1.requireFeature)('MODULE_NOTIFICATIONS'), NotificationController_1.NotificationController.markAsRead);
app.post('/api/notifications/mark-all-read', auth_1.authenticateJWT, (0, auth_1.requireFeature)('MODULE_NOTIFICATIONS'), NotificationController_1.NotificationController.markAllRead);
// ERP Sync Logs & Retry
app.get('/api/sync/logs', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'read'), (0, auth_1.requireFeature)('MODULE_BUSY_INTEGRATION'), SyncController_1.SyncController.getLogs);
app.post('/api/sync/po', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inbound', 'create'), (0, auth_1.requireFeature)('MODULE_BUSY_INTEGRATION'), SyncController_1.SyncController.syncPurchaseOrders);
app.post('/api/sync/so', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'create'), (0, auth_1.requireFeature)('MODULE_BUSY_INTEGRATION'), SyncController_1.SyncController.syncSalesOrders);
app.post('/api/sync/suppliers', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'create'), (0, auth_1.requireFeature)('MODULE_BUSY_INTEGRATION'), SyncController_1.SyncController.syncSuppliers);
app.post('/api/sync/customers', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'create'), (0, auth_1.requireFeature)('MODULE_BUSY_INTEGRATION'), SyncController_1.SyncController.syncCustomers);
app.post('/api/sync/items', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Masters', 'create'), (0, auth_1.requireFeature)('MODULE_BUSY_INTEGRATION'), SyncController_1.SyncController.syncItems);
app.post('/api/sync/purchase-invoices', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Inbound', 'create'), (0, auth_1.requireFeature)('MODULE_BUSY_INTEGRATION'), SyncController_1.SyncController.syncPurchaseInvoices);
app.post('/api/sync/sales-invoices', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Outbound', 'create'), (0, auth_1.requireFeature)('MODULE_BUSY_INTEGRATION'), SyncController_1.SyncController.syncSalesInvoices);
app.post('/api/sync/retry/:logId', auth_1.authenticateJWT, (0, auth_1.requirePermission)('Settings', 'update'), (0, auth_1.requireFeature)('MODULE_BUSY_INTEGRATION'), SyncController_1.SyncController.retryLog);
// Reports & Dashboard
app.get('/api/reports/dashboard', auth_1.authenticateJWT, ReportController_1.ReportController.getDashboardStats);
app.get('/api/reports/stock', auth_1.authenticateJWT, ReportController_1.ReportController.getStockReport);
app.get('/api/reports/audit-logs', auth_1.authenticateJWT, ReportController_1.ReportController.getAuditLogs);
app.get('/api/reports/pending-so', auth_1.authenticateJWT, ReportController_1.ReportController.getPendingSOReport);
app.get('/api/reports/pending-po', auth_1.authenticateJWT, ReportController_1.ReportController.getPendingPOReport);
app.get('/api/reports/po-grn-history/:poId', auth_1.authenticateJWT, ReportController_1.ReportController.getPOGrnHistory);
app.get('/api/reports/so-dispatch-history/:soId', auth_1.authenticateJWT, ReportController_1.ReportController.getSODispatchHistory);
app.get('/api/transactions/search', auth_1.authenticateJWT, ReportController_1.ReportController.searchTransactions);
app.get('/api/transactions/:type/:id', auth_1.authenticateJWT, ReportController_1.ReportController.getTransactionDetails);
app.put('/api/transactions/:type/:id', auth_1.authenticateJWT, ReportController_1.ReportController.updateTransaction);
app.delete('/api/transactions/:type/:id', auth_1.authenticateJWT, ReportController_1.ReportController.deleteTransaction);
// ==========================================
// SWAGGER DOCS SETUP
// ==========================================
const swaggerDocument = {
    openapi: '3.0.0',
    info: {
        title: 'BusyWMS API',
        description: 'Enterprise Warehouse Management System APIs for BUSY ERP',
        version: '1.0.0'
    },
    servers: [{ url: `http://localhost:${PORT}` }],
    paths: {
        '/api/auth/login': {
            post: {
                summary: 'User Login',
                requestBody: {
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    username: { type: 'string' },
                                    password: { type: 'string' }
                                }
                            }
                        }
                    }
                },
                responses: { 200: { description: 'Success' } }
            }
        }
    }
};
app.use('/api-docs', swagger_ui_express_1.default.serve, swagger_ui_express_1.default.setup(swaggerDocument));
// Global Error Handler
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ message: 'Internal server error', error: err.message });
});
// Database and Server Startup
db_1.default.connect().then(() => {
    // Start Background Sync Scheduler
    SyncScheduler_1.syncScheduler.start();
    server.listen(PORT, () => {
        console.log(`BusyWMS API running on port ${PORT}`);
        console.log(`Swagger documentation available at http://localhost:${PORT}/api-docs`);
    });
}).catch(err => {
    console.error('Failed to initialize database connection:', err);
});
