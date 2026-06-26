"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.db = void 0;
const mssql_1 = __importDefault(require("mssql"));
const sqlite3_1 = __importDefault(require("sqlite3"));
const promise_1 = __importDefault(require("mysql2/promise"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
class DatabaseConnection {
    dbType = 'SQLITE';
    mssqlPool = null;
    sqliteDb = null;
    mariadbPool = null;
    constructor() {
        this.dbType = process.env.DB_TYPE || 'SQLITE';
    }
    async connect() {
        if (this.dbType === 'MARIADB') {
            try {
                const config = {
                    host: process.env.MARIADB_HOST || 'localhost',
                    port: parseInt(process.env.MARIADB_PORT || '3306'),
                    user: process.env.MARIADB_USER || 'root',
                    password: process.env.MARIADB_PASSWORD || 'Password123!',
                    database: process.env.MARIADB_DATABASE || 'BusyWMS',
                    waitForConnections: true,
                    connectionLimit: 10,
                    queueLimit: 0
                };
                console.log(`Connecting to MariaDB at ${config.host}:${config.port}...`);
                this.mariadbPool = promise_1.default.createPool(config);
                // Test connection
                const conn = await this.mariadbPool.getConnection();
                console.log('MariaDB Connected successfully.');
                conn.release();
            }
            catch (err) {
                console.error('MariaDB Connection failed. Falling back to SQLite for local development.', err);
                this.dbType = 'SQLITE';
                await this.connectSqlite();
            }
        }
        else if (this.dbType === 'MSSQL') {
            try {
                const config = {
                    user: process.env.MSSQL_USER || 'sa',
                    password: process.env.MSSQL_PASSWORD || 'Password123!',
                    server: process.env.MSSQL_HOST || 'localhost',
                    database: process.env.MSSQL_DATABASE || 'BusyWMS',
                    port: parseInt(process.env.MSSQL_PORT || '1433'),
                    options: {
                        encrypt: process.env.MSSQL_ENCRYPT === 'true',
                        trustServerCertificate: true,
                    },
                    pool: {
                        max: 10,
                        min: 0,
                        idleTimeoutMillis: 30000
                    }
                };
                console.log(`Connecting to MSSQL at ${config.server}:${config.port}...`);
                this.mssqlPool = await new mssql_1.default.ConnectionPool(config).connect();
                console.log('MSSQL Connected successfully.');
            }
            catch (err) {
                console.error('MSSQL Connection failed. Falling back to SQLite for local development.', err);
                this.dbType = 'SQLITE';
                await this.connectSqlite();
            }
        }
        else {
            await this.connectSqlite();
        }
    }
    connectSqlite() {
        return new Promise((resolve, reject) => {
            const dbPath = process.env.SQLITE_PATH
                ? path_1.default.resolve(process.env.SQLITE_PATH)
                : path_1.default.join(__dirname, '../../../database/wms.db');
            const dir = path_1.default.dirname(dbPath);
            if (!fs_1.default.existsSync(dir)) {
                fs_1.default.mkdirSync(dir, { recursive: true });
            }
            console.log(`Initializing SQLite database at: ${dbPath}`);
            this.sqliteDb = new sqlite3_1.default.Database(dbPath, (err) => {
                if (err) {
                    console.error('SQLite connection error:', err);
                    reject(err);
                }
                else {
                    console.log('SQLite Connected successfully.');
                    this.initSqliteSchema().then(resolve).catch(reject);
                }
            });
        });
    }
    async initSqliteSchema() {
        const db = this.sqliteDb;
        return new Promise((resolve, reject) => {
            db.serialize(() => {
                // Create tables if they do not exist
                db.run(`CREATE TABLE IF NOT EXISTS tblRole (
          RoleId INTEGER PRIMARY KEY AUTOINCREMENT,
          RoleName TEXT UNIQUE NOT NULL,
          Description TEXT,
          IsActive INTEGER DEFAULT 1 NOT NULL,
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblUser (
          UserId INTEGER PRIMARY KEY AUTOINCREMENT,
          Username TEXT UNIQUE NOT NULL,
          Email TEXT UNIQUE NOT NULL,
          PasswordHash TEXT NOT NULL,
          RoleId INTEGER REFERENCES tblRole(RoleId),
          FullName TEXT NOT NULL,
          WarehouseId INTEGER,
          IsActive INTEGER DEFAULT 1 NOT NULL,
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
          UpdatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblWarehouse (
          WarehouseId INTEGER PRIMARY KEY AUTOINCREMENT,
          CompanyId TEXT NOT NULL DEFAULT 'COMP01',
          Code TEXT UNIQUE NOT NULL,
          Name TEXT NOT NULL,
          Address TEXT,
          IsActive INTEGER DEFAULT 1 NOT NULL,
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblZone (
          ZoneId INTEGER PRIMARY KEY AUTOINCREMENT,
          WarehouseId INTEGER NOT NULL REFERENCES tblWarehouse(WarehouseId),
          Code TEXT NOT NULL,
          Name TEXT NOT NULL,
          IsActive INTEGER DEFAULT 1 NOT NULL,
          UNIQUE(WarehouseId, Code)
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblRack (
          RackId INTEGER PRIMARY KEY AUTOINCREMENT,
          ZoneId INTEGER NOT NULL REFERENCES tblZone(ZoneId),
          Code TEXT NOT NULL,
          Name TEXT NOT NULL,
          IsActive INTEGER DEFAULT 1 NOT NULL,
          UNIQUE(ZoneId, Code)
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblShelf (
          ShelfId INTEGER PRIMARY KEY AUTOINCREMENT,
          RackId INTEGER NOT NULL REFERENCES tblRack(RackId),
          Code TEXT NOT NULL,
          Name TEXT NOT NULL,
          IsActive INTEGER DEFAULT 1 NOT NULL,
          UNIQUE(RackId, Code)
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblBin (
          BinId INTEGER PRIMARY KEY AUTOINCREMENT,
          ShelfId INTEGER NOT NULL REFERENCES tblShelf(ShelfId),
          Code TEXT UNIQUE NOT NULL,
          Barcode TEXT UNIQUE NOT NULL,
          CapacityWeight REAL DEFAULT 1000.0,
          CapacityVolume REAL DEFAULT 500.0,
          OccupiedWeight REAL DEFAULT 0.0,
          OccupiedVolume REAL DEFAULT 0.0,
          IsActive INTEGER DEFAULT 1 NOT NULL
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblItem (
          ItemId INTEGER PRIMARY KEY AUTOINCREMENT,
          Code TEXT UNIQUE NOT NULL,
          Name TEXT NOT NULL,
          Description TEXT,
          Category TEXT,
          Brand TEXT,
          UOM TEXT NOT NULL,
          Barcode TEXT UNIQUE,
          TrackBatch INTEGER DEFAULT 0 NOT NULL,
          TrackSerial INTEGER DEFAULT 0 NOT NULL,
          Weight REAL DEFAULT 0.0,
          Volume REAL DEFAULT 0.0,
          UnitCost REAL DEFAULT 0.0,
          SellingPrice REAL DEFAULT 0.0,
          MinStock REAL DEFAULT 0.0,
          MaxStock REAL DEFAULT 999999.0,
          IsActive INTEGER DEFAULT 1 NOT NULL,
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`ALTER TABLE tblItem ADD COLUMN UnitCost REAL DEFAULT 0.0`, () => { });
                db.run(`ALTER TABLE tblItem ADD COLUMN SellingPrice REAL DEFAULT 0.0`, () => { });
                db.run(`CREATE TABLE IF NOT EXISTS tblBatch (
          BatchId INTEGER PRIMARY KEY AUTOINCREMENT,
          ItemId INTEGER NOT NULL REFERENCES tblItem(ItemId),
          BatchNumber TEXT NOT NULL,
          ManufactureDate TEXT,
          ExpiryDate TEXT,
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(ItemId, BatchNumber)
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblSerialNo (
          SerialId INTEGER PRIMARY KEY AUTOINCREMENT,
          ItemId INTEGER NOT NULL REFERENCES tblItem(ItemId),
          BatchId INTEGER REFERENCES tblBatch(BatchId),
          SerialNumber TEXT NOT NULL,
          Status TEXT DEFAULT 'IN_STOCK' NOT NULL,
          UNIQUE(ItemId, SerialNumber)
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblPurchaseOrder (
          POId INTEGER PRIMARY KEY AUTOINCREMENT,
          POCode TEXT UNIQUE NOT NULL,
          VendorName TEXT NOT NULL,
          VendorCode TEXT NOT NULL,
          OrderDate TEXT NOT NULL,
          DeliveryDate TEXT,
          Status TEXT DEFAULT 'PENDING' NOT NULL,
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
          UpdatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblPurchaseOrderDetail (
          PODetailId INTEGER PRIMARY KEY AUTOINCREMENT,
          POId INTEGER NOT NULL REFERENCES tblPurchaseOrder(POId),
          ItemId INTEGER NOT NULL REFERENCES tblItem(ItemId),
          OrderQty REAL NOT NULL,
          ReceivedQty REAL DEFAULT 0.0 NOT NULL,
          UOM TEXT NOT NULL,
          UnitPrice REAL DEFAULT 0.0
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblGRN (
          GRNId INTEGER PRIMARY KEY AUTOINCREMENT,
          GRNCode TEXT UNIQUE NOT NULL,
          POId INTEGER REFERENCES tblPurchaseOrder(POId),
          ReceivedDate TEXT DEFAULT CURRENT_TIMESTAMP,
          InvoiceNo TEXT,
          ReceivedBy INTEGER NOT NULL REFERENCES tblUser(UserId),
          DocumentUrl TEXT,
          Status TEXT DEFAULT 'PENDING' NOT NULL,
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblGRNDetail (
          GRNDetailId INTEGER PRIMARY KEY AUTOINCREMENT,
          GRNId INTEGER NOT NULL REFERENCES tblGRN(GRNId),
          ItemId INTEGER NOT NULL REFERENCES tblItem(ItemId),
          BatchId INTEGER REFERENCES tblBatch(BatchId),
          ReceivedQty REAL NOT NULL,
          AcceptedQty REAL DEFAULT 0.0 NOT NULL,
          RejectedQty REAL DEFAULT 0.0 NOT NULL,
          PutawayQty REAL DEFAULT 0.0 NOT NULL,
          RejectionReason TEXT
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblQC (
          QCId INTEGER PRIMARY KEY AUTOINCREMENT,
          GRNId INTEGER NOT NULL REFERENCES tblGRN(GRNId),
          CheckedBy INTEGER NOT NULL REFERENCES tblUser(UserId),
          CheckedDate TEXT DEFAULT CURRENT_TIMESTAMP,
          Status TEXT NOT NULL,
          Remarks TEXT,
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblPutaway (
          PutawayId INTEGER PRIMARY KEY AUTOINCREMENT,
          GRNDetailId INTEGER NOT NULL REFERENCES tblGRNDetail(GRNDetailId),
          ItemId INTEGER NOT NULL REFERENCES tblItem(ItemId),
          BinId INTEGER NOT NULL REFERENCES tblBin(BinId),
          BatchId INTEGER REFERENCES tblBatch(BatchId),
          Quantity REAL NOT NULL,
          PutawayBy INTEGER NOT NULL REFERENCES tblUser(UserId),
          PutawayDate TEXT DEFAULT CURRENT_TIMESTAMP,
          Status TEXT DEFAULT 'COMPLETED' NOT NULL
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblInventory (
          InventoryId INTEGER PRIMARY KEY AUTOINCREMENT,
          WarehouseId INTEGER NOT NULL REFERENCES tblWarehouse(WarehouseId),
          ZoneId INTEGER NOT NULL REFERENCES tblZone(ZoneId),
          BinId INTEGER NOT NULL REFERENCES tblBin(BinId),
          ItemId INTEGER NOT NULL REFERENCES tblItem(ItemId),
          BatchId INTEGER REFERENCES tblBatch(BatchId),
          Quantity REAL DEFAULT 0.0 NOT NULL,
          ReservedQty REAL DEFAULT 0.0 NOT NULL,
          UpdatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblSalesOrder (
          SOId INTEGER PRIMARY KEY AUTOINCREMENT,
          SOCode TEXT UNIQUE NOT NULL,
          CustomerName TEXT NOT NULL,
          CustomerCode TEXT NOT NULL,
          OrderDate TEXT NOT NULL,
          Status TEXT DEFAULT 'PENDING' NOT NULL,
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
          UpdatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblSalesOrderDetail (
          SODetailId INTEGER PRIMARY KEY AUTOINCREMENT,
          SOId INTEGER NOT NULL REFERENCES tblSalesOrder(SOId),
          ItemId INTEGER NOT NULL REFERENCES tblItem(ItemId),
          OrderQty REAL NOT NULL,
          ReservedQty REAL DEFAULT 0.0 NOT NULL,
          PickedQty REAL DEFAULT 0.0 NOT NULL,
          ShippedQty REAL DEFAULT 0.0 NOT NULL,
          UOM TEXT NOT NULL,
          UnitPrice REAL DEFAULT 0.0
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblReservation (
          ReservationId INTEGER PRIMARY KEY AUTOINCREMENT,
          SOId INTEGER NOT NULL REFERENCES tblSalesOrder(SOId),
          ItemId INTEGER NOT NULL REFERENCES tblItem(ItemId),
          BinId INTEGER NOT NULL REFERENCES tblBin(BinId),
          BatchId INTEGER REFERENCES tblBatch(BatchId),
          Quantity REAL NOT NULL,
          Status TEXT DEFAULT 'ACTIVE' NOT NULL,
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblPickList (
          PickListId INTEGER PRIMARY KEY AUTOINCREMENT,
          PickCode TEXT UNIQUE NOT NULL,
          SOId INTEGER NOT NULL REFERENCES tblSalesOrder(SOId),
          WaveId INTEGER REFERENCES tblPickListWave(WaveId),
          CreatedBy INTEGER NOT NULL REFERENCES tblUser(UserId),
          AssignedTo INTEGER REFERENCES tblUser(UserId),
          Status TEXT DEFAULT 'PENDING' NOT NULL,
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
          UpdatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblPickListDetail (
          PickDetailId INTEGER PRIMARY KEY AUTOINCREMENT,
          PickListId INTEGER NOT NULL REFERENCES tblPickList(PickListId),
          ItemId INTEGER NOT NULL REFERENCES tblItem(ItemId),
          BinId INTEGER NOT NULL REFERENCES tblBin(BinId),
          BatchId INTEGER REFERENCES tblBatch(BatchId),
          Quantity REAL NOT NULL,
          PickedQty REAL DEFAULT 0.0 NOT NULL,
          Status TEXT DEFAULT 'PENDING' NOT NULL
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblPacking (
          PackingId INTEGER PRIMARY KEY AUTOINCREMENT,
          PackCode TEXT UNIQUE NOT NULL,
          PickListId INTEGER NOT NULL REFERENCES tblPickList(PickListId),
          PackedBy INTEGER NOT NULL REFERENCES tblUser(UserId),
          PackedDate TEXT DEFAULT CURRENT_TIMESTAMP,
          CartonNo TEXT,
          PalletNo TEXT,
          ShippingLabel TEXT,
          Status TEXT DEFAULT 'PACKED' NOT NULL
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblDispatch (
          DispatchId INTEGER PRIMARY KEY AUTOINCREMENT,
          DispatchCode TEXT UNIQUE NOT NULL,
          SOId INTEGER NOT NULL REFERENCES tblSalesOrder(SOId),
          DeliveryChallanNo TEXT NOT NULL,
          VehicleNo TEXT,
          TransporterName TEXT,
          LRNumber TEXT,
          DispatchDate TEXT DEFAULT CURRENT_TIMESTAMP,
          DispatchedBy INTEGER NOT NULL REFERENCES tblUser(UserId),
          Status TEXT DEFAULT 'DISPATCHED' NOT NULL
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblStockTransfer (
          TransferId INTEGER PRIMARY KEY AUTOINCREMENT,
          TransferCode TEXT UNIQUE NOT NULL,
          FromWarehouseId INTEGER NOT NULL REFERENCES tblWarehouse(WarehouseId),
          ToWarehouseId INTEGER NOT NULL REFERENCES tblWarehouse(WarehouseId),
          FromBinId INTEGER REFERENCES tblBin(BinId),
          ToBinId INTEGER REFERENCES tblBin(BinId),
          ItemId INTEGER NOT NULL REFERENCES tblItem(ItemId),
          BatchId INTEGER REFERENCES tblBatch(BatchId),
          Quantity REAL NOT NULL,
          TransferredBy INTEGER NOT NULL REFERENCES tblUser(UserId),
          TransferDate TEXT DEFAULT CURRENT_TIMESTAMP,
          Status TEXT DEFAULT 'COMPLETED' NOT NULL
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblReturns (
          ReturnId INTEGER PRIMARY KEY AUTOINCREMENT,
          ReturnCode TEXT UNIQUE NOT NULL,
          Type TEXT NOT NULL,
          ReferenceCode TEXT,
          ItemId INTEGER NOT NULL REFERENCES tblItem(ItemId),
          BatchId INTEGER REFERENCES tblBatch(BatchId),
          Quantity REAL NOT NULL,
          Reason TEXT,
          ReturnDate TEXT DEFAULT CURRENT_TIMESTAMP,
          Status TEXT DEFAULT 'RECEIVED' NOT NULL
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblAuditLog (
          AuditId INTEGER PRIMARY KEY AUTOINCREMENT,
          UserId INTEGER REFERENCES tblUser(UserId),
          Action TEXT NOT NULL,
          TableName TEXT,
          RecordId INTEGER,
          OldValues TEXT,
          NewValues TEXT,
          IPAddress TEXT,
          Timestamp TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblApiLog (
          ApiLogId INTEGER PRIMARY KEY AUTOINCREMENT,
          SyncType TEXT NOT NULL,
          Direction TEXT NOT NULL,
          Endpoint TEXT NOT NULL,
          RequestPayload TEXT,
          ResponsePayload TEXT,
          Status TEXT NOT NULL,
          ErrorMessage TEXT,
          Timestamp TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblFeatureConfig (
          ConfigId INTEGER PRIMARY KEY AUTOINCREMENT,
          Category TEXT NOT NULL,
          FeatureCode TEXT UNIQUE NOT NULL,
          DisplayName TEXT NOT NULL,
          IsEnabled INTEGER DEFAULT 0 NOT NULL,
          UpdatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblBarcodeTemplate (
          TemplateId INTEGER PRIMARY KEY AUTOINCREMENT,
          Name TEXT UNIQUE NOT NULL,
          IsDefault INTEGER DEFAULT 0 NOT NULL,
          PageSize TEXT DEFAULT 'CUSTOM',
          LabelWidth REAL DEFAULT 50.0,
          LabelHeight REAL DEFAULT 30.0,
          MarginLeft REAL DEFAULT 2.0,
          MarginTop REAL DEFAULT 2.0,
          RowsPerPage INTEGER DEFAULT 1,
          ColsPerPage INTEGER DEFAULT 1,
          GapX REAL DEFAULT 1.0,
          GapY REAL DEFAULT 1.0,
          Orientation TEXT DEFAULT 'PORTRAIT',
          BarcodeType TEXT DEFAULT 'CODE39',
          BarcodePosition TEXT DEFAULT 'CENTER',
          TextPosition TEXT DEFAULT 'BOTTOM',
          FontSize INTEGER DEFAULT 10,
          FontStyle TEXT DEFAULT 'normal',
          Alignment TEXT DEFAULT 'center',
          PrintItemName INTEGER DEFAULT 1,
          PrintItemCode INTEGER DEFAULT 1,
          PrintSKU INTEGER DEFAULT 0,
          PrintBarcodeNumber INTEGER DEFAULT 1,
          PrintBatchNumber INTEGER DEFAULT 0,
          PrintSerialNumber INTEGER DEFAULT 0,
          PrintMRP INTEGER DEFAULT 0,
          PrintSalePrice INTEGER DEFAULT 0,
          PrintMfgDate INTEGER DEFAULT 0,
          PrintExpiryDate INTEGER DEFAULT 0,
          PrintCompanyName INTEGER DEFAULT 1,
          CompanyName TEXT DEFAULT 'BusyWMS Enterprise',
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
          UpdatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblUserSetting (
          SettingId INTEGER PRIMARY KEY AUTOINCREMENT,
          SettingKey TEXT UNIQUE NOT NULL,
          SettingValue TEXT DEFAULT NULL,
          Description TEXT DEFAULT NULL,
          UpdatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblPermissionMatrix (
          PermissionId INTEGER PRIMARY KEY AUTOINCREMENT,
          RoleId INTEGER NOT NULL REFERENCES tblRole(RoleId),
          ResourceName TEXT NOT NULL,
          CanRead INTEGER DEFAULT 0 NOT NULL,
          CanCreate INTEGER DEFAULT 0 NOT NULL,
          CanUpdate INTEGER DEFAULT 0 NOT NULL,
          CanDelete INTEGER DEFAULT 0 NOT NULL,
          UNIQUE (RoleId, ResourceName)
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblLoginHistory (
          LoginLogId INTEGER PRIMARY KEY AUTOINCREMENT,
          UserId INTEGER NOT NULL,
          IPAddress TEXT DEFAULT NULL,
          Browser TEXT DEFAULT NULL,
          LoginTime TEXT DEFAULT CURRENT_TIMESTAMP,
          Status TEXT NOT NULL,
          FailureReason TEXT DEFAULT NULL
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblNotification (
          NotificationId INTEGER PRIMARY KEY AUTOINCREMENT,
          UserId INTEGER DEFAULT NULL,
          Type TEXT NOT NULL,
          Title TEXT NOT NULL,
          Message TEXT NOT NULL,
          IsRead INTEGER DEFAULT 0 NOT NULL,
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblPickListWave (
          WaveId INTEGER PRIMARY KEY AUTOINCREMENT,
          WaveCode TEXT UNIQUE NOT NULL,
          WarehouseId INTEGER NOT NULL REFERENCES tblWarehouse(WarehouseId),
          CreatedBy INTEGER NOT NULL REFERENCES tblUser(UserId),
          AssignedTo INTEGER REFERENCES tblUser(UserId),
          Status TEXT DEFAULT 'PENDING' NOT NULL,
          Notes TEXT DEFAULT NULL,
          CreatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
          UpdatedAt TEXT DEFAULT CURRENT_TIMESTAMP
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblCycleCount (
          CycleCountId INTEGER PRIMARY KEY AUTOINCREMENT,
          CountCode TEXT UNIQUE NOT NULL,
          WarehouseId INTEGER NOT NULL REFERENCES tblWarehouse(WarehouseId),
          ZoneId INTEGER REFERENCES tblZone(ZoneId),
          CountType TEXT DEFAULT 'FULL',
          CountedBy INTEGER NOT NULL REFERENCES tblUser(UserId),
          ReviewedBy INTEGER REFERENCES tblUser(UserId),
          CountDate TEXT DEFAULT CURRENT_TIMESTAMP,
          Status TEXT DEFAULT 'PENDING' NOT NULL,
          Notes TEXT DEFAULT NULL
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblCycleCountDetail (
          CountDetailId INTEGER PRIMARY KEY AUTOINCREMENT,
          CycleCountId INTEGER NOT NULL REFERENCES tblCycleCount(CycleCountId),
          BinId INTEGER NOT NULL REFERENCES tblBin(BinId),
          ItemId INTEGER NOT NULL REFERENCES tblItem(ItemId),
          BatchId INTEGER REFERENCES tblBatch(BatchId),
          SystemQty REAL NOT NULL DEFAULT 0.0,
          CountedQty REAL DEFAULT NULL,
          Variance REAL DEFAULT NULL,
          Status TEXT DEFAULT 'PENDING' NOT NULL,
          Notes TEXT DEFAULT NULL
        )`);
                db.run(`CREATE TABLE IF NOT EXISTS tblDamage (
          DamageId INTEGER PRIMARY KEY AUTOINCREMENT,
          DamageCode TEXT UNIQUE NOT NULL,
          ItemId INTEGER NOT NULL REFERENCES tblItem(ItemId),
          BinId INTEGER REFERENCES tblBin(BinId),
          BatchId INTEGER REFERENCES tblBatch(BatchId),
          SerialId INTEGER REFERENCES tblSerialNo(SerialId),
          Quantity REAL NOT NULL,
          DamageReason TEXT DEFAULT NULL,
          DamageType TEXT DEFAULT 'PHYSICAL',
          DamageDate TEXT DEFAULT CURRENT_TIMESTAMP,
          ReportedBy INTEGER REFERENCES tblUser(UserId),
          ReviewedBy INTEGER REFERENCES tblUser(UserId),
          Status TEXT DEFAULT 'REPORTED' NOT NULL,
          Remarks TEXT DEFAULT NULL
        )`);
                // Create Views for SQLite
                db.run(`CREATE VIEW IF NOT EXISTS vw_InventoryStatus AS
        SELECT 
            i.InventoryId, w.WarehouseId, w.Code AS WarehouseCode, w.Name AS WarehouseName,
            z.ZoneId, z.Code AS ZoneCode, z.Name AS ZoneName,
            b.BinId, b.Code AS BinCode, b.Barcode AS BinBarcode,
            item.ItemId, item.Code AS ItemCode, item.Name AS ItemName, item.Category AS ItemCategory, item.UOM AS ItemUOM,
            batch.BatchId, batch.BatchNumber, batch.ExpiryDate,
            i.Quantity, i.ReservedQty, (i.Quantity - i.ReservedQty) AS AvailableQty
        FROM tblInventory i
        INNER JOIN tblWarehouse w ON i.WarehouseId = w.WarehouseId
        INNER JOIN tblZone z ON i.ZoneId = z.ZoneId
        INNER JOIN tblBin b ON i.BinId = b.BinId
        INNER JOIN tblItem item ON i.ItemId = item.ItemId
        LEFT JOIN tblBatch batch ON i.BatchId = batch.BatchId`);
                db.run(`CREATE VIEW IF NOT EXISTS vw_PendingGRN AS
        SELECT 
            po.POId, po.POCode, po.VendorName, po.VendorCode, po.OrderDate,
            pod.PODetailId, item.ItemId, item.Code AS ItemCode, item.Name AS ItemName, item.UOM AS ItemUOM,
            pod.OrderQty, pod.ReceivedQty, (pod.OrderQty - pod.ReceivedQty) AS PendingQty
        FROM tblPurchaseOrder po
        INNER JOIN tblPurchaseOrderDetail pod ON po.POId = pod.POId
        INNER JOIN tblItem item ON pod.ItemId = item.ItemId
        WHERE po.Status IN ('PENDING', 'PARTIAL') AND (pod.OrderQty - pod.ReceivedQty) > 0`);
                db.run(`CREATE VIEW IF NOT EXISTS vw_PendingQC AS
        SELECT 
            g.GRNId, g.GRNCode, g.ReceivedDate, g.InvoiceNo, po.POCode, g.Status, u.FullName AS ReceivedBy
        FROM tblGRN g
        LEFT JOIN tblPurchaseOrder po ON g.POId = po.POId
        INNER JOIN tblUser u ON g.ReceivedBy = u.UserId
        WHERE g.Status = 'PENDING'`);
                db.run(`CREATE VIEW IF NOT EXISTS vw_PendingPutaway AS
        SELECT 
            gd.GRNDetailId, g.GRNId, g.GRNCode, item.ItemId, item.Code AS ItemCode, item.Name AS ItemName,
            batch.BatchId, batch.BatchNumber, gd.AcceptedQty, gd.PutawayQty, (gd.AcceptedQty - gd.PutawayQty) AS PendingPutawayQty
        FROM tblGRNDetail gd
        INNER JOIN tblGRN g ON gd.GRNId = g.GRNId
        INNER JOIN tblItem item ON gd.ItemId = item.ItemId
        LEFT JOIN tblBatch batch ON gd.BatchId = batch.BatchId
        WHERE g.Status = 'QC_COMPLETED' AND (gd.AcceptedQty - gd.PutawayQty) > 0`);
                db.run(`CREATE VIEW IF NOT EXISTS vw_PendingPick AS
        SELECT 
            so.SOId, so.SOCode, so.CustomerName, so.OrderDate,
            sod.SODetailId, item.ItemId, item.Code AS ItemCode, item.Name AS ItemName,
            sod.OrderQty, sod.ReservedQty, sod.PickedQty, (sod.OrderQty - sod.PickedQty) AS PendingPickQty
        FROM tblSalesOrder so
        INNER JOIN tblSalesOrderDetail sod ON so.SOId = sod.SOId
        INNER JOIN tblItem item ON sod.ItemId = item.ItemId
        WHERE so.Status IN ('PENDING', 'RESERVED', 'PARTIAL_PICKED') AND (sod.OrderQty - sod.PickedQty) > 0`);
                db.run(`CREATE VIEW IF NOT EXISTS vw_WarehouseOccupancy AS
        SELECT 
            w.WarehouseId, w.Code AS WarehouseCode, w.Name AS WarehouseName, COUNT(b.BinId) AS TotalBins,
            SUM(b.CapacityWeight) AS TotalCapacityWeight, SUM(b.OccupiedWeight) AS TotalOccupiedWeight,
            CASE WHEN SUM(b.CapacityWeight) > 0 THEN (SUM(b.OccupiedWeight) / SUM(b.CapacityWeight)) * 100 ELSE 0 END AS WeightOccupancyPercentage,
            SUM(b.CapacityVolume) AS TotalCapacityVolume, SUM(b.OccupiedVolume) AS TotalOccupiedVolume,
            CASE WHEN SUM(b.CapacityVolume) > 0 THEN (SUM(b.OccupiedVolume) / SUM(b.CapacityVolume)) * 100 ELSE 0 END AS VolumeOccupancyPercentage
        FROM tblWarehouse w
        INNER JOIN tblZone z ON w.WarehouseId = z.WarehouseId
        INNER JOIN tblRack r ON z.ZoneId = r.ZoneId
        INNER JOIN tblShelf s ON r.RackId = s.RackId
        INNER JOIN tblBin b ON s.ShelfId = b.ShelfId
        GROUP BY w.WarehouseId, w.Code, w.Name`);
                // Check if role table is empty, seed initial data
                db.get('SELECT COUNT(*) as count FROM tblRole', (err, row) => {
                    if (!err && row && row.count === 0) {
                        console.log('Seeding initial SQLite data...');
                        db.run(`INSERT INTO tblRole (RoleName, Description) VALUES 
              ('Admin', 'System Administrator'),
              ('Warehouse Manager', 'Warehouse Manager'),
              ('Supervisor', 'Operations Supervisor'),
              ('GRN Operator', 'GRN Operator'),
              ('QC Operator', 'QC Operator'),
              ('Picker', 'Picker'),
              ('Packer', 'Packer'),
              ('Dispatcher', 'Dispatcher'),
              ('Auditor', 'Auditor')`);
                        // Seed Admin user (pwd: admin123, prehashed)
                        db.run(`INSERT INTO tblUser (Username, Email, PasswordHash, RoleId, FullName, WarehouseId) VALUES
              ('admin', 'admin@busywms.com', '$2a$10$ZfXOqR0ZFmZ9BIt58skDOuuIj1XuNt9ixO4p40MAYGS/EKQvj7uYa', 1, 'System Admin', 1),
              ('manager', 'manager@busywms.com', '$2a$10$ZfXOqR0ZFmZ9BIt58skDOuuIj1XuNt9ixO4p40MAYGS/EKQvj7uYa', 2, 'Warehouse Manager', 1),
              ('grn_user', 'grn@busywms.com', '$2a$10$ZfXOqR0ZFmZ9BIt58skDOuuIj1XuNt9ixO4p40MAYGS/EKQvj7uYa', 4, 'GRN Operator', 1),
              ('qc_user', 'qc@busywms.com', '$2a$10$ZfXOqR0ZFmZ9BIt58skDOuuIj1XuNt9ixO4p40MAYGS/EKQvj7uYa', 5, 'QC Inspector', 1),
              ('picker_user', 'picker@busywms.com', '$2a$10$ZfXOqR0ZFmZ9BIt58skDOuuIj1XuNt9ixO4p40MAYGS/EKQvj7uYa', 6, 'Picker Operator', 1)`);
                        // Seed Warehouses
                        db.run(`INSERT INTO tblWarehouse (Code, Name, Address) VALUES 
              ('WH-DEL', 'Delhi Main Warehouse', 'Sector 18, Okhla, New Delhi'),
              ('WH-BOM', 'Mumbai Port Warehouse', 'JNPT Area, Navi Mumbai')`);
                        // Seed Zones
                        db.run(`INSERT INTO tblZone (WarehouseId, Code, Name) VALUES 
              (1, 'Z-INB', 'Delhi Inbound receiving zone'),
              (1, 'Z-BULK', 'Delhi Bulk Storage rack zone'),
              (1, 'Z-OUTB', 'Delhi Packing & Outbound zone'),
              (2, 'Z-GEN', 'Mumbai General Storage zone')`);
                        // Seed Racks
                        db.run(`INSERT INTO tblRack (ZoneId, Code, Name) VALUES 
              (2, 'R-01', 'Bulk Rack 01'),
              (2, 'R-02', 'Bulk Rack 02'),
              (4, 'R-01', 'Mumbai General Rack 01')`);
                        // Seed Shelves
                        db.run(`INSERT INTO tblShelf (RackId, Code, Name) VALUES 
              (1, 'S-01', 'Rack 01 Shelf 01'),
              (1, 'S-02', 'Rack 01 Shelf 02'),
              (3, 'S-01', 'Mumbai Rack 01 Shelf 01')`);
                        // Seed Bins
                        db.run(`INSERT INTO tblBin (ShelfId, Code, Barcode, CapacityWeight, CapacityVolume) VALUES 
              (1, 'WH01-Z02-R01-S01-B01', 'WH01Z02R01S01B01', 1000.0, 500.0),
              (1, 'WH01-Z02-R01-S01-B02', 'WH01Z02R01S01B02', 1000.0, 500.0),
              (2, 'WH01-Z02-R01-S02-B01', 'WH01Z02R01S02B01', 1000.0, 500.0),
              (3, 'WH02-Z01-R01-S01-B01', 'WH02Z01R01S01B01', 2000.0, 1000.0)`);
                        // Seed Items
                        db.run(`INSERT INTO tblItem (Code, Name, Description, Category, Brand, UOM, Barcode, TrackBatch, TrackSerial, UnitCost, SellingPrice) VALUES 
              ('ITM-001', 'Logitech G102 Mouse', 'Wired Gaming Mouse with RGB', 'Peripherals', 'Logitech', 'PCS', '8901012345671', 0, 0, 600.0, 850.0),
              ('ITM-002', 'Dell KB216 Keyboard', 'Standard Multimedia USB Keyboard', 'Peripherals', 'Dell', 'PCS', '8901012345672', 0, 0, 400.0, 550.0),
              ('ITM-003', 'Crucial MX500 SSD 500GB', 'SATA 2.5 Inch Internal Solid State Drive', 'Storage', 'Crucial', 'PCS', '8901012345673', 1, 1, 2500.0, 3200.0),
              ('ITM-004', 'Lenovo ThinkPad E14', 'Intel Core i5 11th Gen Laptop', 'Laptops', 'Lenovo', 'PCS', '8901012345674', 1, 1, 45000.0, 52000.0),
              ('ITM-005', 'HP LaserJet Pro M12w', 'Single Function Monochrome Printer', 'Printers', 'HP', 'PCS', '8901012345675', 0, 0, 8000.0, 11000.0)`);
                        // Seed Batches
                        db.run(`INSERT INTO tblBatch (ItemId, BatchNumber, ExpiryDate) VALUES 
              (3, 'BAT-SSD-001', '2031-01-01'),
              (3, 'BAT-SSD-002', '2031-03-01'),
              (4, 'BAT-LP-2026A', '2029-02-01')`);
                        // Seed Serials
                        db.run(`INSERT INTO tblSerialNo (ItemId, BatchId, SerialNumber, Status) VALUES 
              (3, 1, 'SN-SSD-1001', 'IN_STOCK'),
              (3, 1, 'SN-SSD-1002', 'IN_STOCK'),
              (3, 2, 'SN-SSD-2001', 'IN_STOCK'),
              (4, 3, 'SN-LEN-9901', 'IN_STOCK'),
              (4, 3, 'SN-LEN-9902', 'IN_STOCK')`);
                        // Seed Purchase Orders
                        db.run(`INSERT INTO tblPurchaseOrder (POCode, VendorName, VendorCode, OrderDate, Status) VALUES 
              ('PO-2026-001', 'Supertron Electronics', 'VND-001', '2026-06-10', 'PENDING'),
              ('PO-2026-002', 'Redington India Ltd', 'VND-002', '2026-06-12', 'PARTIAL')`);
                        // Seed PO Details
                        db.run(`INSERT INTO tblPurchaseOrderDetail (POId, ItemId, OrderQty, ReceivedQty, UOM, UnitPrice) VALUES 
              (1, 1, 50.0, 0.0, 'PCS', 600.00),
              (1, 2, 30.0, 0.0, 'PCS', 500.00),
              (2, 3, 20.0, 10.0, 'PCS', 3500.00),
              (2, 4, 5.0, 2.0, 'PCS', 52000.00)`);
                        // Seed Sales Orders
                        db.run(`INSERT INTO tblSalesOrder (SOCode, CustomerName, CustomerCode, OrderDate, Status) VALUES 
              ('SO-2026-001', 'Apex Tech Solutions', 'CST-001', '2026-06-15', 'PENDING'),
              ('SO-2026-002', 'Prime Retailers', 'CST-002', '2026-06-16', 'PENDING')`);
                        // Seed Sales Order Details
                        db.run(`INSERT INTO tblSalesOrderDetail (SOId, ItemId, OrderQty, ReservedQty, PickedQty, ShippedQty, UOM, UnitPrice) VALUES 
              (1, 1, 10.0, 0.0, 0.0, 0.0, 'PCS', 850.00),
              (1, 3, 5.0, 0.0, 0.0, 0.0, 'PCS', 4800.00),
              (2, 2, 8.0, 0.0, 0.0, 0.0, 'PCS', 700.00),
              (2, 4, 1.0, 0.0, 0.0, 0.0, 'PCS', 65000.00)`);
                        // Seed Feature Config
                        db.run(`INSERT INTO tblFeatureConfig (Category, FeatureCode, DisplayName, IsEnabled) VALUES
              ('MODULE', 'MODULE_MULTI_WAREHOUSE', 'Multi Warehouse Management', 0),
              ('MODULE', 'MODULE_MULTI_BRANCH', 'Multi Branch Support', 0),
              ('MODULE', 'MODULE_MULTI_COMPANY', 'Multi Company Profiles', 0),
              ('MODULE', 'MODULE_PICKUP', 'Advanced Pickup Engine', 1),
              ('MODULE', 'MODULE_PUTAWAY', 'Advanced Putaway Engine', 1),
              ('MODULE', 'MODULE_DISPATCH', 'Advanced Outbound Dispatch', 1),
              ('MODULE', 'MODULE_BARCODE', 'Barcode Support Module', 0),
              ('MODULE', 'MODULE_BATCH', 'Batch Tracking & Expiry Controls', 0),
              ('MODULE', 'MODULE_SERIAL', 'Serial Number Tracking', 0),
              ('MODULE', 'MODULE_REPORTS', 'Enterprise Advanced Reports', 1),
              ('MODULE', 'MODULE_DASHBOARD', 'Enterprise KPI Dashboard', 1),
              ('MODULE', 'MODULE_BUSY_INTEGRATION', 'Busy Accounting ERP Auto Sync', 1),
              ('MODULE', 'MODULE_NOTIFICATIONS', 'Email/SMS/In-App Alerts', 0),
              ('MODULE', 'MODULE_APPROVAL_WORKFLOW', 'Multi-Level Approval Flow', 0),
              ('MODULE', 'MODULE_QUALITY_ASSURANCE', 'Quality Assurance Check', 1)`);
                        // Seed User Settings
                        db.run(`INSERT INTO tblUserSetting (SettingKey, SettingValue, Description) VALUES
              ('DOC_FORMAT_PO', 'PO-{YYYY}-{NNN}', 'Document number format for Purchase Orders'),
              ('DOC_FORMAT_SO', 'SO-{YYYY}-{NNN}', 'Document number format for Sales Orders'),
              ('DOC_FORMAT_GRN', 'GRN-{NNN}', 'Document number format for Goods Receipt Notes'),
              ('DOC_FORMAT_PICK', 'PK-{NNN}', 'Document number format for Pick Lists'),
              ('DOC_FORMAT_PACK', 'PAC-{NNN}', 'Document number format for Packing Carton slips'),
              ('DOC_FORMAT_DISPATCH', 'DS-{NNN}', 'Document number format for Dispatch Challenge notes'),
              ('AUTO_NUMBERING', '1', 'Flag to enable automatic numbering (1=enabled, 0=disabled)'),
              ('APPROVAL_LEVELS_GRN', '1', 'Number of required approval tiers for GRN verification'),
              ('PICKING_RULE_FIFO_FEFO', 'FIFO', 'Algorithm used to reserve items (FIFO, FEFO, MANUAL)'),
              ('PUTAWAY_RULE_BIN_PRIORITY', '1', 'Enable capacity check & slot consolidation priority on putaway'),
              ('BARCODE_FORMAT', 'CODE128', 'Format type for barcode generation'),
              ('LABEL_SIZE', '4x6', 'Default label print size (e.g. 4x6, 3x2 inches)'),
              ('EMAIL_NOTIFICATIONS_ENABLED', '0', 'Enable system emails to managers (1=enabled, 0=disabled)'),
              ('SMS_NOTIFICATIONS_ENABLED', '0', 'Enable system SMS alerts (1=enabled, 0=disabled)'),
              ('DEFAULT_TAX_RATE', '18.00', 'Default GST tax rate in %')`);
                        // Seed Permission Matrix
                        db.run(`INSERT INTO tblPermissionMatrix (RoleId, ResourceName, CanRead, CanCreate, CanUpdate, CanDelete) VALUES
              (1, 'Masters', 1, 1, 1, 1),
              (1, 'Inbound', 1, 1, 1, 1),
              (1, 'Inventory', 1, 1, 1, 1),
              (1, 'Outbound', 1, 1, 1, 1),
              (1, 'Reports', 1, 1, 1, 1),
              (1, 'Settings', 1, 1, 1, 1),
              
              (2, 'Masters', 1, 1, 1, 0),
              (2, 'Inbound', 1, 1, 1, 0),
              (2, 'Inventory', 1, 1, 1, 0),
              (2, 'Outbound', 1, 1, 1, 0),
              (2, 'Reports', 1, 1, 1, 0),
              (2, 'Settings', 1, 0, 1, 0),
              
              (4, 'Masters', 1, 0, 0, 0),
              (4, 'Inbound', 1, 1, 1, 0),
              (4, 'Inventory', 1, 0, 0, 0),
              (4, 'Outbound', 0, 0, 0, 0),
              (4, 'Reports', 1, 0, 0, 0),
              
              (6, 'Masters', 1, 0, 0, 0),
              (6, 'Inbound', 0, 0, 0, 0),
              (6, 'Inventory', 1, 0, 0, 0),
              (6, 'Outbound', 1, 0, 1, 0),
              (6, 'Reports', 0, 0, 0, 0)`);
                        // Seed Default Barcode Template
                        db.run(`INSERT OR IGNORE INTO tblBarcodeTemplate (
              Name, IsDefault, PageSize, LabelWidth, LabelHeight, BarcodeType, PrintItemName, PrintItemCode, PrintBarcodeNumber, PrintCompanyName, CompanyName
            ) VALUES (
              'Standard 50x30 Label', 1, 'CUSTOM', 50.0, 30.0, 'CODE128', 1, 1, 1, 1, 'BusyWMS Enterprise'
            )`);
                    }
                });
                // Ensure Quality Assurance feature configuration is present for existing databases
                db.run(`INSERT OR IGNORE INTO tblFeatureConfig (Category, FeatureCode, DisplayName, IsEnabled) VALUES ('MODULE', 'MODULE_QUALITY_ASSURANCE', 'Quality Assurance Check', 1)`, () => {
                    resolve();
                });
            });
        });
    }
    getEngine() {
        return this.dbType;
    }
    // Generalized query wrapper that handles parameter bindings for both MSSQL (@param) and SQLite (? or $param)
    async query(sql, params = {}) {
        if (this.dbType === 'MSSQL') {
            const request = this.mssqlPool.request();
            for (const key in params) {
                request.input(key, params[key]);
            }
            const result = await request.query(sql);
            return result.recordset;
        }
        else if (this.dbType === 'MARIADB') {
            let mysqlSql = sql;
            const values = [];
            mysqlSql = mysqlSql.replace(/@([a-zA-Z0-9_]+)\b/g, (match, paramName) => {
                if (paramName in params) {
                    values.push(params[paramName]);
                    return '?';
                }
                return match;
            });
            const [rows] = await this.mariadbPool.query(mysqlSql, values);
            return rows;
        }
        else {
            return new Promise((resolve, reject) => {
                // SQLite uses positional ? or named $param. Let's convert our @name references in sql to $name for SQLite
                let sqliteSql = sql;
                const sqliteParams = {};
                for (const key in params) {
                    // Replace @key with $key in sql string
                    const regex = new RegExp(`@${key}\\b`, 'g');
                    sqliteSql = sqliteSql.replace(regex, `$${key}`);
                    sqliteParams[`$${key}`] = params[key];
                }
                this.sqliteDb.all(sqliteSql, sqliteParams, (err, rows) => {
                    if (err) {
                        reject(err);
                    }
                    else {
                        resolve(rows);
                    }
                });
            });
        }
    }
    // Run updates/inserts and return status
    async executeCmd(sql, params = {}) {
        if (this.dbType === 'MSSQL') {
            const request = this.mssqlPool.request();
            for (const key in params) {
                request.input(key, params[key]);
            }
            const result = await request.query(sql);
            return { rowsAffected: result.rowsAffected[0] || 0 };
        }
        else if (this.dbType === 'MARIADB') {
            let mysqlSql = sql;
            const values = [];
            mysqlSql = mysqlSql.replace(/@([a-zA-Z0-9_]+)\b/g, (match, paramName) => {
                if (paramName in params) {
                    values.push(params[paramName]);
                    return '?';
                }
                return match;
            });
            const [result] = await this.mariadbPool.execute(mysqlSql, values);
            return {
                rowsAffected: result.affectedRows || 0,
                lastID: result.insertId || undefined
            };
        }
        else {
            return new Promise((resolve, reject) => {
                let sqliteSql = sql;
                const sqliteParams = {};
                for (const key in params) {
                    const regex = new RegExp(`@${key}\\b`, 'g');
                    sqliteSql = sqliteSql.replace(regex, `$${key}`);
                    sqliteParams[`$${key}`] = params[key];
                }
                this.sqliteDb.run(sqliteSql, sqliteParams, function (err) {
                    if (err) {
                        reject(err);
                    }
                    else {
                        resolve({ rowsAffected: this.changes, lastID: this.lastID });
                    }
                });
            });
        }
    }
    // Stored Procedure execution wrapper
    async executeSp(spName, params = {}) {
        if (this.dbType === 'MSSQL') {
            const request = this.mssqlPool.request();
            for (const key in params) {
                request.input(key, params[key]);
            }
            const result = await request.execute(spName);
            return result.recordset;
        }
        else if (this.dbType === 'MARIADB') {
            let sql = '';
            let values = [];
            if (spName === 'sp_AllocateBinForPutaway') {
                sql = 'CALL sp_AllocateBinForPutaway(?, ?, ?)';
                values = [params.ItemId, params.Qty, params.PreferredWarehouseId];
            }
            else if (spName === 'sp_ReserveInventory') {
                sql = 'CALL sp_ReserveInventory(?, ?)';
                values = [params.SOId, params.UserId];
            }
            else if (spName === 'sp_ProcessGRN') {
                sql = 'CALL sp_ProcessGRN(?, ?)';
                values = [params.GRNId ?? params.grnId, params.UserId ?? params.userId];
            }
            else if (spName === 'sp_ProcessPutaway') {
                sql = 'CALL sp_ProcessPutaway(?, ?, ?, ?)';
                values = [
                    params.GRNDetailId ?? params.grnDetailId,
                    params.BinId ?? params.binId,
                    params.Quantity ?? params.quantity,
                    params.UserId ?? params.userId
                ];
            }
            else {
                throw new Error(`Unsupported Stored Procedure: ${spName}`);
            }
            const [rows] = await this.mariadbPool.query(sql, values);
            if (Array.isArray(rows)) {
                return (rows[0] || []);
            }
            return [];
        }
        else {
            // Mock Stored Procedure behaviors in JS for SQLite
            console.log(`Executing Mock SQLite Stored Procedure: ${spName}`);
            return this.mockSpExecution(spName, params);
        }
    }
    // Javascript emulation of MSSQL stored procedures for SQLite
    async mockSpExecution(spName, params) {
        if (spName === 'sp_AllocateBinForPutaway') {
            const itemId = params.ItemId;
            const qty = params.Qty;
            const whId = params.PreferredWarehouseId;
            const itemInfo = await this.query('SELECT Weight, Volume FROM tblItem WHERE ItemId = @itemId', { itemId });
            const weight = itemInfo.length > 0 && itemInfo[0].Weight !== null ? Number(itemInfo[0].Weight) : 2.0;
            const volume = itemInfo.length > 0 && itemInfo[0].Volume !== null ? Number(itemInfo[0].Volume) : 1.5;
            const reqWeight = qty * weight;
            const reqVolume = qty * volume;
            const sql = `
        SELECT 
          b.BinId,
          b.Code AS BinCode,
          b.Barcode AS BinBarcode,
          (b.CapacityWeight - b.OccupiedWeight) AS AvailableWeight,
          (b.CapacityVolume - b.OccupiedVolume) AS AvailableVolume,
          w.Name AS WarehouseName,
          z.Name AS ZoneName,
          CASE WHEN EXISTS(
            SELECT 1 FROM tblInventory i2 WHERE i2.BinId = b.BinId AND i2.ItemId = $itemId
          ) THEN 1 ELSE 0 END AS HasExistingStock
        FROM tblBin b
        INNER JOIN tblShelf s ON b.ShelfId = s.ShelfId
        INNER JOIN tblRack r ON s.RackId = r.RackId
        INNER JOIN tblZone z ON r.ZoneId = z.ZoneId
        INNER JOIN tblWarehouse w ON z.WarehouseId = w.WarehouseId
        WHERE w.WarehouseId = $whId
          AND b.IsActive = 1
          AND (b.CapacityWeight - b.OccupiedWeight) >= $reqWeight
          AND (b.CapacityVolume - b.OccupiedVolume) >= $reqVolume
        ORDER BY HasExistingStock DESC, (b.CapacityWeight - b.OccupiedWeight) ASC
        LIMIT 5
      `;
            const rows = await this.query(sql, { whId, reqWeight, reqVolume, itemId });
            return rows;
        }
        if (spName === 'sp_ReserveInventory') {
            const soId = params.SOId;
            const userId = params.UserId;
            // 1. Fetch pending order details
            const details = await this.query(`
        SELECT SODetailId, ItemId, OrderQty, ReservedQty 
        FROM tblSalesOrderDetail 
        WHERE SOId = @soId AND (OrderQty - ReservedQty) > 0
      `, { soId });
            for (const detail of details) {
                let pending = detail.OrderQty - detail.ReservedQty;
                // 2. Query available inventory using FEFO/FIFO
                const stock = await this.query(`
          SELECT 
            i.InventoryId, i.BinId, i.BatchId, (i.Quantity - i.ReservedQty) AS AvailableQty
          FROM tblInventory i
          LEFT JOIN tblBatch bat ON i.BatchId = bat.BatchId
          WHERE i.ItemId = @ItemId AND (i.Quantity - i.ReservedQty) > 0
          ORDER BY 
            CASE WHEN bat.ExpiryDate IS NULL THEN 1 ELSE 0 END,
            bat.ExpiryDate ASC,
            i.BatchId ASC,
            i.InventoryId ASC
        `, { ItemId: detail.ItemId });
                for (const itemStock of stock) {
                    if (pending <= 0)
                        break;
                    let alloc = 0;
                    if (itemStock.AvailableQty >= pending) {
                        alloc = pending;
                    }
                    else {
                        alloc = itemStock.AvailableQty;
                    }
                    // Insert Reservation
                    await this.executeCmd(`
            INSERT INTO tblReservation (SOId, ItemId, BinId, BatchId, Quantity, Status)
            VALUES (@soId, @itemId, @binId, @batchId, @qty, 'ACTIVE')
          `, { soId, itemId: detail.ItemId, binId: itemStock.BinId, batchId: itemStock.BatchId, qty: alloc });
                    // Update Inventory
                    await this.executeCmd(`
            UPDATE tblInventory
            SET ReservedQty = ReservedQty + @qty, UpdatedAt = datetime('now')
            WHERE InventoryId = @invId
          `, { qty: alloc, invId: itemStock.InventoryId });
                    // Update SODetail
                    await this.executeCmd(`
            UPDATE tblSalesOrderDetail
            SET ReservedQty = ReservedQty + @qty
            WHERE SODetailId = @detailId
          `, { qty: alloc, detailId: detail.SODetailId });
                    pending -= alloc;
                }
            }
            // Update SO Status
            const summary = await this.query(`
        SELECT SUM(OrderQty) as oQty, SUM(ReservedQty) as rQty FROM tblSalesOrderDetail WHERE SOId = @soId
      `, { soId });
            if (summary && summary[0]) {
                const status = summary[0].rQty >= summary[0].oQty ? 'RESERVED' : (summary[0].rQty > 0 ? 'PARTIAL_RESERVED' : 'PENDING');
                await this.executeCmd(`UPDATE tblSalesOrder SET Status = @status, UpdatedAt = datetime('now') WHERE SOId = @soId`, { status, soId });
            }
            return [{ Success: 1, Message: 'Reservation completed successfully.' }];
        }
        if (spName === 'sp_ProcessGRN') {
            const grnId = params.GRNId ?? params.grnId;
            await this.executeCmd(`UPDATE tblGRN SET Status = 'QC_COMPLETED', CreatedAt = datetime('now') WHERE GRNId = @grnId`, { grnId });
            const grn = await this.query(`SELECT POId FROM tblGRN WHERE GRNId = @grnId`, { grnId });
            const poId = grn[0]?.POId;
            if (poId) {
                // Update PO details
                const items = await this.query(`SELECT ItemId, AcceptedQty FROM tblGRNDetail WHERE GRNId = @grnId`, { grnId });
                for (const item of items) {
                    await this.executeCmd(`
            UPDATE tblPurchaseOrderDetail 
            SET ReceivedQty = ReceivedQty + @qty
            WHERE POId = @poId AND ItemId = @itemId
          `, { qty: item.AcceptedQty, poId, itemId: item.ItemId });
                }
                const poStatus = await this.query(`
          SELECT SUM(OrderQty) as oQty, SUM(ReceivedQty) as rQty FROM tblPurchaseOrderDetail WHERE POId = @poId
        `, { poId });
                if (poStatus && poStatus[0]) {
                    const status = poStatus[0].rQty >= poStatus[0].oQty ? 'COMPLETED' : 'PARTIAL';
                    await this.executeCmd(`UPDATE tblPurchaseOrder SET Status = @status, UpdatedAt = datetime('now') WHERE POId = @poId`, { status, poId });
                }
            }
            return [{ Success: 1, Message: 'GRN processed successfully.' }];
        }
        if (spName === 'sp_ProcessPutaway') {
            const gdId = params.GRNDetailId ?? params.grnDetailId;
            const binId = params.BinId ?? params.binId;
            const qty = params.Quantity ?? params.quantity;
            const userId = params.UserId ?? params.userId;
            const detail = await this.query(`SELECT ItemId, BatchId, GRNId FROM tblGRNDetail WHERE GRNDetailId = @gdId`, { gdId });
            const { ItemId, BatchId, GRNId } = detail[0];
            // Get Warehouse and Zone
            const binDetails = await this.query(`
        SELECT z.WarehouseId, z.ZoneId 
        FROM tblBin b
        INNER JOIN tblShelf s ON b.ShelfId = s.ShelfId
        INNER JOIN tblRack r ON s.RackId = r.RackId
        INNER JOIN tblZone z ON r.ZoneId = z.ZoneId
        WHERE b.BinId = @binId
      `, { binId });
            const { WarehouseId, ZoneId } = binDetails[0];
            // Check inventory
            const existing = await this.query(`
        SELECT InventoryId FROM tblInventory 
        WHERE BinId = @binId AND ItemId = @ItemId AND (BatchId = @BatchId OR (BatchId IS NULL AND @BatchId IS NULL))
      `, { binId, ItemId, BatchId });
            if (existing && existing.length > 0) {
                await this.executeCmd(`
          UPDATE tblInventory SET Quantity = Quantity + @qty, UpdatedAt = datetime('now') WHERE InventoryId = @invId
        `, { qty, invId: existing[0].InventoryId });
            }
            else {
                await this.executeCmd(`
          INSERT INTO tblInventory (WarehouseId, ZoneId, BinId, ItemId, BatchId, Quantity, ReservedQty)
          VALUES (@WarehouseId, @ZoneId, @binId, @ItemId, @BatchId, @qty, 0.0)
        `, { WarehouseId, ZoneId, binId, ItemId, BatchId, qty });
            }
            // Update GRN Detail
            await this.executeCmd(`UPDATE tblGRNDetail SET PutawayQty = PutawayQty + @qty WHERE GRNDetailId = @gdId`, { qty, gdId });
            // Update Bin capacity
            const addWeight = qty * 2.0;
            const addVolume = qty * 1.5;
            await this.executeCmd(`
        UPDATE tblBin SET OccupiedWeight = OccupiedWeight + @addWeight, OccupiedVolume = OccupiedVolume + @addVolume WHERE BinId = @binId
      `, { addWeight, addVolume, binId });
            // Putaway record
            await this.executeCmd(`
        INSERT INTO tblPutaway (GRNDetailId, ItemId, BinId, BatchId, Quantity, PutawayBy, Status)
        VALUES (@gdId, @ItemId, @binId, @BatchId, @qty, @userId, 'COMPLETED')
      `, { gdId, ItemId, binId, BatchId, qty, userId });
            // Check GRN overall putaway status
            const grnStatus = await this.query(`
        SELECT SUM(AcceptedQty) as aQty, SUM(PutawayQty) as pQty FROM tblGRNDetail WHERE GRNId = @GRNId
      `, { GRNId });
            if (grnStatus && grnStatus[0] && grnStatus[0].pQty >= grnStatus[0].aQty) {
                await this.executeCmd(`UPDATE tblGRN SET Status = 'PUTAWAY_COMPLETED' WHERE GRNId = @GRNId`, { GRNId });
            }
            return [{ Success: 1, Message: 'Putaway executed successfully.' }];
        }
        return [];
    }
}
exports.db = new DatabaseConnection();
exports.default = exports.db;
