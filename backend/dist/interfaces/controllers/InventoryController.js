"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InventoryController = void 0;
const db_1 = require("../../config/db");
class InventoryController {
    // Get current inventory status using the database view
    static async getInventory(req, res) {
        try {
            const rows = await db_1.db.query('SELECT * FROM vw_InventoryStatus');
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // Get serial number stocks
    static async getSerialStocks(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT sn.*, i.Name AS ItemName, i.Code AS ItemCode 
        FROM tblSerialNo sn
        INNER JOIN tblItem i ON sn.ItemId = i.ItemId
        WHERE sn.Status = 'IN_STOCK'
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // Execute Stock Transfer (Bin to Bin, Warehouse to Warehouse) — wrapped in transaction
    static async transferStock(req, res) {
        const { fromBinId, toBinId, itemId, batchId, quantity } = req.body;
        const userId = req.user?.userId || 1;
        if (!fromBinId || !toBinId || !itemId || !quantity) {
            return res.status(400).json({ message: 'fromBinId, toBinId, itemId and quantity are required' });
        }
        // BUG-030 FIX: Prevent same-bin transfers
        if (Number(fromBinId) === Number(toBinId)) {
            return res.status(400).json({ message: 'Source and destination bins must be different' });
        }
        try {
            // 1. Check if source bin inventory exists with enough stock
            const sourceStock = await db_1.db.query(`
        SELECT InventoryId, Quantity, ReservedQty, WarehouseId 
        FROM tblInventory 
        WHERE BinId = @fromBinId AND ItemId = @itemId 
          AND (BatchId = @batchId OR (BatchId IS NULL AND @batchId IS NULL))
      `, { fromBinId, itemId, batchId });
            if (sourceStock.length === 0) {
                return res.status(400).json({ message: 'No inventory found in source bin for this item' });
            }
            const available = sourceStock[0].Quantity - sourceStock[0].ReservedQty;
            if (available < quantity) {
                return res.status(400).json({ message: `Insufficient inventory in source bin. Available: ${available}` });
            }
            // 2. Resolve destination warehouse details
            const destBinDetails = await db_1.db.query(`
        SELECT z.WarehouseId, z.ZoneId 
        FROM tblBin b
        INNER JOIN tblShelf s ON b.ShelfId = s.ShelfId
        INNER JOIN tblRack r ON s.RackId = r.RackId
        INNER JOIN tblZone z ON r.ZoneId = z.ZoneId
        WHERE b.BinId = @toBinId
      `, { toBinId });
            if (destBinDetails.length === 0) {
                return res.status(400).json({ message: 'Destination bin is invalid' });
            }
            const destWhId = destBinDetails[0].WarehouseId;
            const destZoneId = destBinDetails[0].ZoneId;
            const sourceWhId = sourceStock[0].WarehouseId;
            // BUG-005 FIX: Begin a manual transaction scope (SQLite; MSSQL uses its own connection pool transactions)
            await db_1.db.executeCmd('BEGIN', {});
            try {
                // 3. Deduct from source bin inventory
                await db_1.db.executeCmd(`
          UPDATE tblInventory 
          SET Quantity = Quantity - @quantity, UpdatedAt = CURRENT_TIMESTAMP
          WHERE InventoryId = @invId
        `, { quantity, invId: sourceStock[0].InventoryId });
                // Clean source inventory if quantity falls to zero
                await db_1.db.executeCmd(`
          DELETE FROM tblInventory WHERE InventoryId = @invId AND Quantity <= 0
        `, { invId: sourceStock[0].InventoryId });
                // 4. Insert or Update Destination inventory
                const existingDest = await db_1.db.query(`
          SELECT InventoryId FROM tblInventory 
          WHERE BinId = @toBinId AND ItemId = @itemId 
            AND (BatchId = @batchId OR (BatchId IS NULL AND @batchId IS NULL))
        `, { toBinId, itemId, batchId });
                if (existingDest.length > 0) {
                    await db_1.db.executeCmd(`
            UPDATE tblInventory 
            SET Quantity = Quantity + @quantity, UpdatedAt = CURRENT_TIMESTAMP
            WHERE InventoryId = @invId
          `, { quantity, invId: existingDest[0].InventoryId });
                }
                else {
                    await db_1.db.executeCmd(`
            INSERT INTO tblInventory (WarehouseId, ZoneId, BinId, ItemId, BatchId, Quantity, ReservedQty)
            VALUES (@WarehouseId, @ZoneId, @toBinId, @itemId, @batchId, @quantity, 0.0)
          `, { WarehouseId: destWhId, ZoneId: destZoneId, toBinId, itemId, batchId, quantity });
                }
                // 5. Update Bin capacities (cross-DB safe CASE WHEN)
                const weightDelta = quantity * 2.0; // TODO Phase 2: use item.Weight from tblItem
                const volumeDelta = quantity * 1.5; // TODO Phase 2: use item.Volume from tblItem
                await db_1.db.executeCmd(`
          UPDATE tblBin 
          SET OccupiedWeight = CASE WHEN OccupiedWeight - @weightDelta < 0 THEN 0 ELSE OccupiedWeight - @weightDelta END,
              OccupiedVolume = CASE WHEN OccupiedVolume - @volumeDelta < 0 THEN 0 ELSE OccupiedVolume - @volumeDelta END
          WHERE BinId = @fromBinId
        `, { weightDelta, volumeDelta, fromBinId });
                await db_1.db.executeCmd(`
          UPDATE tblBin 
          SET OccupiedWeight = OccupiedWeight + @weightDelta,
              OccupiedVolume = OccupiedVolume + @volumeDelta
          WHERE BinId = @toBinId
        `, { weightDelta, volumeDelta, toBinId });
                // 6. Log transfer transaction
                const transferCode = `ST-${Date.now()}`;
                await db_1.db.executeCmd(`
          INSERT INTO tblStockTransfer (TransferCode, FromWarehouseId, ToWarehouseId, FromBinId, ToBinId, ItemId, BatchId, Quantity, TransferredBy)
          VALUES (@transferCode, @sourceWhId, @destWhId, @fromBinId, @toBinId, @itemId, @batchId, @quantity, @userId)
        `, { transferCode, sourceWhId, destWhId, fromBinId, toBinId, itemId, batchId, quantity, userId });
                await db_1.db.executeCmd('COMMIT', {});
                return res.json({ message: 'Stock transfer completed successfully', transferCode });
            }
            catch (innerErr) {
                await db_1.db.executeCmd('ROLLBACK', {}).catch(() => { }); // Swallow rollback errors
                throw innerErr;
            }
        }
        catch (err) {
            console.error('Stock transfer failed:', err);
            return res.status(500).json({ message: err.message });
        }
    }
    // Get transfer list history
    static async getTransferHistory(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT t.*, i.Name AS ItemName, i.Code AS ItemCode, 
               fb.Code AS FromBinCode, tb.Code AS ToBinCode, 
               u.FullName AS OperatorName
        FROM tblStockTransfer t
        INNER JOIN tblItem i ON t.ItemId = i.ItemId
        LEFT JOIN tblBin fb ON t.FromBinId = fb.BinId
        LEFT JOIN tblBin tb ON t.ToBinId = tb.BinId
        INNER JOIN tblUser u ON t.TransferredBy = u.UserId
        ORDER BY t.TransferId DESC
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
}
exports.InventoryController = InventoryController;
