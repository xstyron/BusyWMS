"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MasterController = void 0;
const db_1 = require("../../config/db");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
class MasterController {
    // ==========================================
    // WAREHOUSE CRUD
    // ==========================================
    static async getWarehouses(req, res) {
        try {
            const rows = await db_1.db.query('SELECT * FROM tblWarehouse ORDER BY WarehouseId DESC');
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async createWarehouse(req, res) {
        const { code, name, address, companyId } = req.body;
        if (!code || !name)
            return res.status(400).json({ message: 'Code and Name are required' });
        try {
            await db_1.db.executeCmd(`
        INSERT INTO tblWarehouse (CompanyId, Code, Name, Address, IsActive)
        VALUES (@companyId, @code, @name, @address, 1)
      `, { companyId: companyId || 'COMP01', code, name, address: address || null });
            return res.status(201).json({ message: 'Warehouse created successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // ZONE CRUD
    // ==========================================
    static async getZones(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT z.*, w.Name AS WarehouseName 
        FROM tblZone z
        INNER JOIN tblWarehouse w ON z.WarehouseId = w.WarehouseId
        ORDER BY z.ZoneId DESC
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async createZone(req, res) {
        const { warehouseId, code, name } = req.body;
        if (!warehouseId || !code || !name)
            return res.status(400).json({ message: 'Missing fields' });
        try {
            await db_1.db.executeCmd(`
        INSERT INTO tblZone (WarehouseId, Code, Name, IsActive)
        VALUES (@warehouseId, @code, @name, 1)
      `, { warehouseId, code, name });
            return res.status(201).json({ message: 'Zone created' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // BIN CRUD
    // ==========================================
    static async getBins(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT b.*, s.Code AS ShelfCode, r.Code AS RackCode, z.Code AS ZoneCode, w.Code AS WarehouseCode
        FROM tblBin b
        INNER JOIN tblShelf s ON b.ShelfId = s.ShelfId
        INNER JOIN tblRack r ON s.RackId = r.RackId
        INNER JOIN tblZone z ON r.ZoneId = z.ZoneId
        INNER JOIN tblWarehouse w ON z.WarehouseId = w.WarehouseId
        ORDER BY b.BinId DESC
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async createBin(req, res) {
        const { shelfId, code, barcode, capacityWeight, capacityVolume } = req.body;
        if (!shelfId || !code || !barcode)
            return res.status(400).json({ message: 'Missing fields' });
        try {
            await db_1.db.executeCmd(`
        INSERT INTO tblBin (ShelfId, Code, Barcode, CapacityWeight, CapacityVolume, OccupiedWeight, OccupiedVolume, IsActive)
        VALUES (@shelfId, @code, @barcode, @capacityWeight, @capacityVolume, 0, 0, 1)
      `, { shelfId, code, barcode, capacityWeight: capacityWeight || 1000, capacityVolume: capacityVolume || 500 });
            return res.status(201).json({ message: 'Bin created' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // ITEM CRUD
    // ==========================================
    static async getItems(req, res) {
        try {
            const rows = await db_1.db.query('SELECT * FROM tblItem ORDER BY ItemId DESC');
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async createItem(req, res) {
        const { code, name, description, category, brand, uom, barcode, trackBatch, trackSerial, minStock, maxStock } = req.body;
        if (!code || !name || !uom)
            return res.status(400).json({ message: 'Code, Name and UOM are required' });
        try {
            await db_1.db.executeCmd(`
        INSERT INTO tblItem (Code, Name, Description, Category, Brand, UOM, Barcode, TrackBatch, TrackSerial, MinStock, MaxStock, IsActive)
        VALUES (@code, @name, @description, @category, @brand, @uom, @barcode, @trackBatch, @trackSerial, @minStock, @maxStock, 1)
      `, {
                code, name, description: description || null, category: category || null, brand: brand || null, uom,
                barcode: barcode || null, trackBatch: trackBatch ? 1 : 0, trackSerial: trackSerial ? 1 : 0,
                minStock: minStock || 0, maxStock: maxStock || 999999
            });
            return res.status(201).json({ message: 'Item created' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // RACK & SHELF
    // ==========================================
    static async getRacks(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT r.*, z.Code AS ZoneCode, w.Code AS WarehouseCode, z.Name AS ZoneName, w.Name AS WarehouseName
        FROM tblRack r
        INNER JOIN tblZone z ON r.ZoneId = z.ZoneId
        INNER JOIN tblWarehouse w ON z.WarehouseId = w.WarehouseId
        ORDER BY r.RackId DESC
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async createRack(req, res) {
        const { zoneId, code, name } = req.body;
        if (!zoneId || !code || !name)
            return res.status(400).json({ message: 'Missing fields' });
        try {
            await db_1.db.executeCmd(`
        INSERT INTO tblRack (ZoneId, Code, Name, IsActive)
        VALUES (@zoneId, @code, @name, 1)
      `, { zoneId, code, name });
            return res.status(201).json({ message: 'Rack created' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async getShelves(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT s.*, r.Code AS RackCode, z.Code AS ZoneCode, r.Name AS RackName
        FROM tblShelf s
        INNER JOIN tblRack r ON s.RackId = r.RackId
        INNER JOIN tblZone z ON r.ZoneId = z.ZoneId
        ORDER BY s.ShelfId DESC
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async createShelf(req, res) {
        const { rackId, code, name } = req.body;
        if (!rackId || !code || !name)
            return res.status(400).json({ message: 'Missing fields' });
        try {
            await db_1.db.executeCmd(`
        INSERT INTO tblShelf (RackId, Code, Name, IsActive)
        VALUES (@rackId, @code, @name, 1)
      `, { rackId, code, name });
            return res.status(201).json({ message: 'Shelf created' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // BATCH & SERIALS
    // ==========================================
    static async getBatches(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT b.*, i.Name AS ItemName, i.Code AS ItemCode 
        FROM tblBatch b
        INNER JOIN tblItem i ON b.ItemId = i.ItemId
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async getSerials(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT s.*, i.Name AS ItemName, i.Code AS ItemCode, b.BatchNumber
        FROM tblSerialNo s
        INNER JOIN tblItem i ON s.ItemId = i.ItemId
        LEFT JOIN tblBatch b ON s.BatchId = b.BatchId
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // ROLES & USERS
    // ==========================================
    static async getRoles(req, res) {
        try {
            const rows = await db_1.db.query('SELECT * FROM tblRole');
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async getUsers(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT u.UserId, u.Username, u.Email, u.FullName, u.WarehouseId, u.IsActive, u.CreatedAt, r.RoleName
        FROM tblUser u
        INNER JOIN tblRole r ON u.RoleId = r.RoleId
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // WAREHOUSE UPDATE & DELETE
    // ==========================================
    static async updateWarehouse(req, res) {
        const { id } = req.params;
        const { code, name, address, isActive } = req.body;
        if (!code || !name)
            return res.status(400).json({ message: 'Code and Name are required' });
        try {
            const activeVal = isActive === false ? 0 : 1;
            const result = await db_1.db.executeCmd(`
        UPDATE tblWarehouse 
        SET Code = @code, Name = @name, Address = @address, IsActive = @activeVal 
        WHERE WarehouseId = @id
      `, { code, name, address: address || null, activeVal, id });
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'Warehouse not found' });
            }
            return res.json({ message: 'Warehouse updated successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async deleteWarehouse(req, res) {
        const { id } = req.params;
        try {
            const zones = await db_1.db.query('SELECT COUNT(*) AS count FROM tblZone WHERE WarehouseId = @id', { id });
            if (zones[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete warehouse because it contains zones.' });
            }
            const inv = await db_1.db.query('SELECT COUNT(*) AS count FROM tblInventory WHERE WarehouseId = @id AND Quantity > 0', { id });
            if (inv[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete warehouse because it has active stock.' });
            }
            const users = await db_1.db.query('SELECT COUNT(*) AS count FROM tblUser WHERE WarehouseId = @id', { id });
            if (users[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete warehouse because it is assigned to users.' });
            }
            const result = await db_1.db.executeCmd('DELETE FROM tblWarehouse WHERE WarehouseId = @id', { id });
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'Warehouse not found' });
            }
            return res.json({ message: 'Warehouse deleted successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // ZONE UPDATE & DELETE
    // ==========================================
    static async updateZone(req, res) {
        const { id } = req.params;
        const { warehouseId, code, name, isActive } = req.body;
        if (!warehouseId || !code || !name)
            return res.status(400).json({ message: 'Missing fields' });
        try {
            const activeVal = isActive === false ? 0 : 1;
            const result = await db_1.db.executeCmd(`
        UPDATE tblZone 
        SET WarehouseId = @warehouseId, Code = @code, Name = @name, IsActive = @activeVal 
        WHERE ZoneId = @id
      `, { warehouseId, code, name, activeVal, id });
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'Zone not found' });
            }
            return res.json({ message: 'Zone updated successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async deleteZone(req, res) {
        const { id } = req.params;
        try {
            const racks = await db_1.db.query('SELECT COUNT(*) AS count FROM tblRack WHERE ZoneId = @id', { id });
            if (racks[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete zone because it contains racks.' });
            }
            const inv = await db_1.db.query('SELECT COUNT(*) AS count FROM tblInventory WHERE ZoneId = @id AND Quantity > 0', { id });
            if (inv[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete zone because it has active stock.' });
            }
            const result = await db_1.db.executeCmd('DELETE FROM tblZone WHERE ZoneId = @id', { id });
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'Zone not found' });
            }
            return res.json({ message: 'Zone deleted successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // RACK UPDATE & DELETE
    // ==========================================
    static async updateRack(req, res) {
        const { id } = req.params;
        const { zoneId, code, name, isActive } = req.body;
        if (!zoneId || !code || !name)
            return res.status(400).json({ message: 'Missing fields' });
        try {
            const activeVal = isActive === false ? 0 : 1;
            const result = await db_1.db.executeCmd(`
        UPDATE tblRack 
        SET ZoneId = @zoneId, Code = @code, Name = @name, IsActive = @activeVal 
        WHERE RackId = @id
      `, { zoneId, code, name, activeVal, id });
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'Rack not found' });
            }
            return res.json({ message: 'Rack updated successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async deleteRack(req, res) {
        const { id } = req.params;
        try {
            const shelves = await db_1.db.query('SELECT COUNT(*) AS count FROM tblShelf WHERE RackId = @id', { id });
            if (shelves[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete rack because it contains shelves.' });
            }
            const result = await db_1.db.executeCmd('DELETE FROM tblRack WHERE RackId = @id', { id });
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'Rack not found' });
            }
            return res.json({ message: 'Rack deleted successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // SHELF UPDATE & DELETE
    // ==========================================
    static async updateShelf(req, res) {
        const { id } = req.params;
        const { rackId, code, name, isActive } = req.body;
        if (!rackId || !code || !name)
            return res.status(400).json({ message: 'Missing fields' });
        try {
            const activeVal = isActive === false ? 0 : 1;
            const result = await db_1.db.executeCmd(`
        UPDATE tblShelf 
        SET RackId = @rackId, Code = @code, Name = @name, IsActive = @activeVal 
        WHERE ShelfId = @id
      `, { rackId, code, name, activeVal, id });
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'Shelf not found' });
            }
            return res.json({ message: 'Shelf updated successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async deleteShelf(req, res) {
        const { id } = req.params;
        try {
            const bins = await db_1.db.query('SELECT COUNT(*) AS count FROM tblBin WHERE ShelfId = @id', { id });
            if (bins[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete shelf because it contains bins.' });
            }
            const result = await db_1.db.executeCmd('DELETE FROM tblShelf WHERE ShelfId = @id', { id });
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'Shelf not found' });
            }
            return res.json({ message: 'Shelf deleted successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // BIN UPDATE & DELETE
    // ==========================================
    static async updateBin(req, res) {
        const { id } = req.params;
        const { shelfId, code, barcode, capacityWeight, capacityVolume, isActive } = req.body;
        if (!shelfId || !code || !barcode)
            return res.status(400).json({ message: 'Missing fields' });
        try {
            const activeVal = isActive === false ? 0 : 1;
            const result = await db_1.db.executeCmd(`
        UPDATE tblBin 
        SET ShelfId = @shelfId, Code = @code, Barcode = @barcode, 
            CapacityWeight = @capacityWeight, CapacityVolume = @capacityVolume, IsActive = @activeVal 
        WHERE BinId = @id
      `, { shelfId, code, barcode, capacityWeight: capacityWeight || 1000, capacityVolume: capacityVolume || 500, activeVal, id });
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'Bin not found' });
            }
            return res.json({ message: 'Bin updated successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async deleteBin(req, res) {
        const { id } = req.params;
        try {
            const inv = await db_1.db.query('SELECT COUNT(*) AS count FROM tblInventory WHERE BinId = @id AND Quantity > 0', { id });
            if (inv[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete bin because it has active stock.' });
            }
            const putaways = await db_1.db.query('SELECT COUNT(*) AS count FROM tblPutaway WHERE BinId = @id', { id });
            if (putaways[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete bin because it is referenced in putaway transactions.' });
            }
            const reservations = await db_1.db.query('SELECT COUNT(*) AS count FROM tblReservation WHERE BinId = @id', { id });
            if (reservations[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete bin because it has reserved stock.' });
            }
            const result = await db_1.db.executeCmd('DELETE FROM tblBin WHERE BinId = @id', { id });
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'Bin not found' });
            }
            return res.json({ message: 'Bin deleted successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // ITEM UPDATE & DELETE
    // ==========================================
    static async updateItem(req, res) {
        const { id } = req.params;
        const { code, name, description, category, brand, uom, barcode, trackBatch, trackSerial, minStock, maxStock, unitCost, sellingPrice, isActive } = req.body;
        if (!code || !name || !uom)
            return res.status(400).json({ message: 'Code, Name and UOM are required' });
        try {
            const activeVal = isActive === false ? 0 : 1;
            const result = await db_1.db.executeCmd(`
        UPDATE tblItem 
        SET Code = @code, Name = @name, Description = @description, Category = @category, 
            Brand = @brand, UOM = @uom, Barcode = @barcode, 
            TrackBatch = @trackBatch, TrackSerial = @trackSerial, 
            MinStock = @minStock, MaxStock = @maxStock, 
            UnitCost = @unitCost, SellingPrice = @sellingPrice, IsActive = @activeVal,
            UpdatedAt = CURRENT_TIMESTAMP
        WHERE ItemId = @id
      `, {
                code, name, description: description || null, category: category || null, brand: brand || null, uom,
                barcode: barcode || null, trackBatch: trackBatch ? 1 : 0, trackSerial: trackSerial ? 1 : 0,
                minStock: minStock || 0, maxStock: maxStock || 999999,
                unitCost: unitCost || 0.0, sellingPrice: sellingPrice || 0.0, activeVal, id
            });
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'Item not found' });
            }
            return res.json({ message: 'Item updated successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async deleteItem(req, res) {
        const { id } = req.params;
        try {
            const inv = await db_1.db.query('SELECT COUNT(*) AS count FROM tblInventory WHERE ItemId = @id AND Quantity > 0', { id });
            if (inv[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete item because it has active stock.' });
            }
            const grns = await db_1.db.query('SELECT COUNT(*) AS count FROM tblGRNDetail WHERE ItemId = @id', { id });
            if (grns[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete item because it is referenced in GRN details.' });
            }
            const pos = await db_1.db.query('SELECT COUNT(*) AS count FROM tblPurchaseOrderDetail WHERE ItemId = @id', { id });
            if (pos[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete item because it is referenced in Purchase Orders.' });
            }
            const sos = await db_1.db.query('SELECT COUNT(*) AS count FROM tblSalesOrderDetail WHERE ItemId = @id', { id });
            if (sos[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete item because it is referenced in Sales Orders.' });
            }
            const result = await db_1.db.executeCmd('DELETE FROM tblItem WHERE ItemId = @id', { id });
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'Item not found' });
            }
            return res.json({ message: 'Item deleted successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // USER UPDATE & DELETE
    // ==========================================
    static async updateUser(req, res) {
        const { id } = req.params;
        const { username, email, fullName, roleName, warehouseId, isActive, password } = req.body;
        if (!username || !email || !roleName || !fullName) {
            return res.status(400).json({ message: 'Missing required fields' });
        }
        try {
            const roles = await db_1.db.query('SELECT RoleId FROM tblRole WHERE RoleName = @roleName', { roleName });
            if (roles.length === 0) {
                return res.status(400).json({ message: 'Invalid role name' });
            }
            const roleId = roles[0].RoleId;
            const activeVal = isActive === false ? 0 : 1;
            let result;
            if (password) {
                const hashedPassword = await bcryptjs_1.default.hash(password, 10);
                result = await db_1.db.executeCmd(`
          UPDATE tblUser 
          SET Username = @username, Email = @email, PasswordHash = @hashedPassword, 
              RoleId = @roleId, FullName = @fullName, WarehouseId = @warehouseId, IsActive = @activeVal,
              UpdatedAt = CURRENT_TIMESTAMP
          WHERE UserId = @id
        `, { username, email, hashedPassword, roleId, fullName, warehouseId: warehouseId || null, activeVal, id });
            }
            else {
                result = await db_1.db.executeCmd(`
          UPDATE tblUser 
          SET Username = @username, Email = @email, RoleId = @roleId, 
              FullName = @fullName, WarehouseId = @warehouseId, IsActive = @activeVal,
              UpdatedAt = CURRENT_TIMESTAMP
          WHERE UserId = @id
        `, { username, email, roleId, fullName, warehouseId: warehouseId || null, activeVal, id });
            }
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'User not found' });
            }
            return res.json({ message: 'User updated successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async deleteUser(req, res) {
        const { id } = req.params;
        if (req.user && req.user.userId === Number(id)) {
            return res.status(400).json({ message: 'Cannot delete your own user account.' });
        }
        try {
            const grns = await db_1.db.query('SELECT COUNT(*) AS count FROM tblGRN WHERE ReceivedBy = @id', { id });
            if (grns[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete user because they have received GRNs.' });
            }
            const qcs = await db_1.db.query('SELECT COUNT(*) AS count FROM tblQC WHERE CheckedBy = @id', { id });
            if (qcs[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete user because they have performed QCs.' });
            }
            const putaways = await db_1.db.query('SELECT COUNT(*) AS count FROM tblPutaway WHERE PutawayBy = @id', { id });
            if (putaways[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete user because they have performed putaways.' });
            }
            const picklists = await db_1.db.query('SELECT COUNT(*) AS count FROM tblPickList WHERE CreatedBy = @id OR AssignedTo = @id', { id });
            if (picklists[0].count > 0) {
                return res.status(400).json({ message: 'Cannot delete user because they are associated with picking lists.' });
            }
            const result = await db_1.db.executeCmd('DELETE FROM tblUser WHERE UserId = @id', { id });
            if (result.rowsAffected === 0) {
                return res.status(404).json({ message: 'User not found' });
            }
            return res.json({ message: 'User deleted successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
}
exports.MasterController = MasterController;
