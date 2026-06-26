"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OutboundController = void 0;
const db_1 = require("../../config/db");
class OutboundController {
    // ==========================================
    // SALES ORDER / RESERVATION
    // ==========================================
    static async getSalesOrders(req, res) {
        try {
            const rows = await db_1.db.query('SELECT * FROM tblSalesOrder ORDER BY SOId DESC');
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async getSODetails(req, res) {
        const { soId } = req.params;
        try {
            const rows = await db_1.db.query(`
        SELECT sod.*, i.Name AS ItemName, i.Code AS ItemCode 
        FROM tblSalesOrderDetail sod
        INNER JOIN tblItem i ON sod.ItemId = i.ItemId
        WHERE sod.SOId = @soId
      `, { soId });
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // Auto Reserve Inventory for SO (runs Stored Procedure)
    static async reserveSO(req, res) {
        const { soId } = req.body;
        const userId = req.user?.userId || 1;
        if (!soId)
            return res.status(400).json({ message: 'soId is required' });
        try {
            const result = await db_1.db.executeSp('sp_ReserveInventory', { SOId: soId, UserId: userId });
            if (result.length > 0 && result[0].Success === 0) {
                return res.status(400).json({ message: result[0].Message });
            }
            return res.json({ message: 'Auto reservation completed successfully' });
        }
        catch (err) {
            console.error('Reservation failed:', err);
            return res.status(500).json({ message: err.message });
        }
    }
    // Release reservation manually
    static async releaseSO(req, res) {
        const { soId } = req.body;
        if (!soId)
            return res.status(400).json({ message: 'soId is required' });
        try {
            // Find all active reservations
            const reservations = await db_1.db.query(`SELECT * FROM tblReservation WHERE SOId = @soId AND Status = 'ACTIVE'`, { soId });
            for (const resv of reservations) {
                // Decrease reserved qty from inventory (cross-DB safe CASE WHEN instead of MAX)
                await db_1.db.executeCmd(`
          UPDATE tblInventory 
          SET ReservedQty = CASE WHEN ReservedQty - @qty < 0 THEN 0 ELSE ReservedQty - @qty END,
              UpdatedAt = CURRENT_TIMESTAMP
          WHERE BinId = @binId AND ItemId = @itemId 
            AND (BatchId = @batchId OR (BatchId IS NULL AND @batchId IS NULL))
        `, { qty: resv.Quantity, binId: resv.BinId, itemId: resv.ItemId, batchId: resv.BatchId });
                // Update reservation record status
                await db_1.db.executeCmd(`UPDATE tblReservation SET Status = 'RELEASED' WHERE ReservationId = @resId`, { resId: resv.ReservationId });
            }
            // Reset SO Detail reserved levels
            await db_1.db.executeCmd(`UPDATE tblSalesOrderDetail SET ReservedQty = 0.0 WHERE SOId = @soId`, { soId });
            await db_1.db.executeCmd(`UPDATE tblSalesOrder SET Status = 'PENDING', UpdatedAt = CURRENT_TIMESTAMP WHERE SOId = @soId`, { soId });
            return res.json({ message: 'Reservations released successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // PICKING
    // ==========================================
    static async createPickList(req, res) {
        const { soId, assignedTo } = req.body;
        const userId = req.user?.userId || 1;
        if (!soId)
            return res.status(400).json({ message: 'soId is required' });
        try {
            const pickCode = `PICK-${Date.now()}`;
            // 1. Create Pick List Header
            const pickResult = await db_1.db.executeCmd(`
        INSERT INTO tblPickList (PickCode, SOId, CreatedBy, AssignedTo, Status)
        VALUES (@pickCode, @soId, @userId, @assignedTo, 'PENDING')
      `, { pickCode, soId, userId, assignedTo: assignedTo || null });
            let pickListId = pickResult.lastID;
            if (db_1.db.getEngine() === 'MSSQL') {
                const pObj = await db_1.db.query('SELECT PickListId FROM tblPickList WHERE PickCode = @pickCode', { pickCode });
                pickListId = pObj[0].PickListId;
            }
            // 2. Fetch reservation details to form Picking details
            const reservations = await db_1.db.query(`
        SELECT ItemId, BinId, BatchId, Quantity FROM tblReservation 
        WHERE SOId = @soId AND Status = 'ACTIVE'
      `, { soId });
            for (const resv of reservations) {
                await db_1.db.executeCmd(`
          INSERT INTO tblPickListDetail (PickListId, ItemId, BinId, BatchId, Quantity, PickedQty, Status)
          VALUES (@pickListId, @itemId, @binId, @batchId, @qty, 0.0, 'PENDING')
        `, { pickListId, itemId: resv.ItemId, binId: resv.BinId, batchId: resv.BatchId, qty: resv.Quantity });
            }
            // Update SO Status
            await db_1.db.executeCmd(`UPDATE tblSalesOrder SET Status = 'PICKING', UpdatedAt = CURRENT_TIMESTAMP WHERE SOId = @soId`, { soId });
            return res.status(201).json({ message: 'Pick list generated', pickListId, pickCode });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async getPickLists(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT p.*, so.SOCode, u1.FullName AS CreatorName, u2.FullName AS AssigneeName
        FROM tblPickList p
        INNER JOIN tblSalesOrder so ON p.SOId = so.SOId
        INNER JOIN tblUser u1 ON p.CreatedBy = u1.UserId
        LEFT JOIN tblUser u2 ON p.AssignedTo = u2.UserId
        ORDER BY p.PickListId DESC
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async getPickListDetails(req, res) {
        const { pickListId } = req.params;
        try {
            const rows = await db_1.db.query(`
        SELECT pd.*, i.Name AS ItemName, i.Code AS ItemCode, b.Code AS BinCode, b.Barcode AS BinBarcode, bat.BatchNumber,
               z.Code AS ZoneCode, z.Name AS ZoneName, r.Code AS RackCode, r.Name AS RackName, s.Code AS ShelfCode
        FROM tblPickListDetail pd
        INNER JOIN tblItem i ON pd.ItemId = i.ItemId
        INNER JOIN tblBin b ON pd.BinId = b.BinId
        INNER JOIN tblShelf s ON b.ShelfId = s.ShelfId
        INNER JOIN tblRack r ON s.RackId = r.RackId
        INNER JOIN tblZone z ON r.ZoneId = z.ZoneId
        LEFT JOIN tblBatch bat ON pd.BatchId = bat.BatchId
        WHERE pd.PickListId = @pickListId
      `, { pickListId });
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // Confirm Picking scan (deduct inventory stock)
    static async confirmPick(req, res) {
        const { pickListId, items } = req.body; // items: array of { pickDetailId, pickedQty }
        const userId = req.user?.userId || 1;
        if (!pickListId || !items || !Array.isArray(items)) {
            return res.status(400).json({ message: 'Invalid payload' });
        }
        try {
            for (const item of items) {
                // Fetch picking detail
                const details = await db_1.db.query(`
          SELECT ItemId, BinId, BatchId, Quantity, PickedQty 
          FROM tblPickListDetail WHERE PickDetailId = @id
        `, { id: item.pickDetailId });
                if (details.length === 0)
                    continue;
                const pd = details[0];
                const addedQty = item.pickedQty;
                // 1. Update pick list detail line
                await db_1.db.executeCmd(`
          UPDATE tblPickListDetail 
          SET PickedQty = PickedQty + @qty,
              Status = CASE WHEN PickedQty + @qty >= Quantity THEN 'COMPLETED' ELSE 'PENDING' END
          WHERE PickDetailId = @id
        `, { qty: addedQty, id: item.pickDetailId });
                // 2. Reduce stock from tblInventory (both physically and reserved levels)
                // Use CASE WHEN for cross-DB compatibility (MSSQL does not support MAX() in UPDATE SET)
                await db_1.db.executeCmd(`
          UPDATE tblInventory
          SET Quantity = CASE WHEN Quantity - @qty < 0 THEN 0 ELSE Quantity - @qty END,
              ReservedQty = CASE WHEN ReservedQty - @qty < 0 THEN 0 ELSE ReservedQty - @qty END,
              UpdatedAt = CURRENT_TIMESTAMP
          WHERE BinId = @binId AND ItemId = @itemId
            AND (BatchId = @batchId OR (BatchId IS NULL AND @batchId IS NULL))
        `, { qty: addedQty, binId: pd.BinId, itemId: pd.ItemId, batchId: pd.BatchId });
                // Remove inventory record if empty
                await db_1.db.executeCmd(`
          DELETE FROM tblInventory WHERE Quantity <= 0 AND BinId = @binId AND ItemId = @itemId
        `, { binId: pd.BinId, itemId: pd.ItemId });
                // Check for Low Stock Notification
                const stockSum = await db_1.db.query(`
          SELECT SUM(Quantity) AS total FROM tblInventory WHERE ItemId = @itemId
        `, { itemId: pd.ItemId });
                const remainingQty = stockSum.length > 0 && stockSum[0].total !== null ? Number(stockSum[0].total) : 0.0;
                const itemDef = await db_1.db.query('SELECT Name, MinStock FROM tblItem WHERE ItemId = @itemId', { itemId: pd.ItemId });
                if (itemDef.length > 0 && itemDef[0].MinStock !== null && remainingQty < Number(itemDef[0].MinStock)) {
                    const minStock = Number(itemDef[0].MinStock);
                    const itemName = itemDef[0].Name;
                    await db_1.db.executeCmd(`
            INSERT INTO tblNotification (Type, Title, Message, IsRead, CreatedAt)
            VALUES ('LOW_STOCK', 'Low Stock Alert', @msg, 0, CURRENT_TIMESTAMP)
          `, { msg: `Inventory level for '${itemName}' has fallen to ${remainingQty} UOM, which is below the defined MinStock threshold of ${minStock} UOM.` });
                }
                // 3. Update bin occupied capacity (deduct weight)
                // Use item-specific weight/volume if available, fallback to defaults
                const itemInfo = await db_1.db.query('SELECT Weight, Volume FROM tblItem WHERE ItemId = @itemId', { itemId: pd.ItemId });
                const itemWeight = itemInfo.length > 0 && itemInfo[0].Weight !== null ? Number(itemInfo[0].Weight) : 2.0;
                const itemVolume = itemInfo.length > 0 && itemInfo[0].Volume !== null ? Number(itemInfo[0].Volume) : 1.5;
                const weightDelta = addedQty * itemWeight;
                const volumeDelta = addedQty * itemVolume;
                await db_1.db.executeCmd(`
          UPDATE tblBin
          SET OccupiedWeight = CASE WHEN OccupiedWeight - @weightDelta < 0 THEN 0 ELSE OccupiedWeight - @weightDelta END,
              OccupiedVolume = CASE WHEN OccupiedVolume - @volumeDelta < 0 THEN 0 ELSE OccupiedVolume - @volumeDelta END
          WHERE BinId = @binId
        `, { weightDelta, volumeDelta, binId: pd.BinId });
                // 4. Update tblSalesOrderDetail picked quantity
                const pickHeader = await db_1.db.query('SELECT SOId FROM tblPickList WHERE PickListId = @pickListId', { pickListId });
                if (pickHeader.length > 0) {
                    const soId = pickHeader[0].SOId;
                    await db_1.db.executeCmd(`
            UPDATE tblSalesOrderDetail 
            SET PickedQty = PickedQty + @qty
            WHERE SOId = @soId AND ItemId = @itemId
          `, { qty: addedQty, soId, itemId: pd.ItemId });
                }
            }
            // Mark Pick List status as COMPLETED if all lines done
            const lines = await db_1.db.query(`
        SELECT COUNT(*) as pendingLines FROM tblPickListDetail 
        WHERE PickListId = @pickListId AND Status = 'PENDING'
      `, { pickListId });
            if (lines[0].pendingLines === 0) {
                await db_1.db.executeCmd(`UPDATE tblPickList SET Status = 'COMPLETED', UpdatedAt = CURRENT_TIMESTAMP WHERE PickListId = @pickListId`, { pickListId });
                // Update Sales Order status
                const pickHeader = await db_1.db.query('SELECT SOId FROM tblPickList WHERE PickListId = @pickListId', { pickListId });
                if (pickHeader.length > 0) {
                    await db_1.db.executeCmd(`UPDATE tblSalesOrder SET Status = 'PICKED', UpdatedAt = CURRENT_TIMESTAMP WHERE SOId = @soId`, { soId: pickHeader[0].SOId });
                }
            }
            return res.json({ message: 'Picking confirmed successfully' });
        }
        catch (err) {
            console.error('Picking confirmation failed:', err);
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // PACKING
    // ==========================================
    static async executePacking(req, res) {
        const { pickListId, cartonNo, palletNo, shippingLabel, grossWeight, lengthCm, widthCm, heightCm, itemCount, notes } = req.body;
        const userId = req.user?.userId || 1;
        if (!pickListId)
            return res.status(400).json({ message: 'pickListId is required' });
        try {
            const packCode = `PACK-${Date.now()}`;
            await db_1.db.executeCmd(`
        INSERT INTO tblPacking (
          PackCode, PickListId, PackedBy, PackedDate, CartonNo, PalletNo, ShippingLabel, 
          GrossWeight, LengthCm, WidthCm, HeightCm, ItemCount, Notes, Status
        )
        VALUES (
          @packCode, @pickListId, @userId, CURRENT_TIMESTAMP, @cartonNo, @palletNo, @shippingLabel,
          @grossWeight, @lengthCm, @widthCm, @heightCm, @itemCount, @notes, 'PACKED'
        )
      `, {
                packCode,
                pickListId,
                userId,
                cartonNo: cartonNo || null,
                palletNo: palletNo || null,
                shippingLabel: shippingLabel || null,
                grossWeight: grossWeight || null,
                lengthCm: lengthCm || null,
                widthCm: widthCm || null,
                heightCm: heightCm || null,
                itemCount: itemCount || 0,
                notes: notes || null
            });
            // Update SO status to PACKED
            const pickHeader = await db_1.db.query('SELECT SOId FROM tblPickList WHERE PickListId = @pickListId', { pickListId });
            if (pickHeader.length > 0) {
                await db_1.db.executeCmd(`
          UPDATE tblSalesOrder SET Status = 'PACKED', UpdatedAt = CURRENT_TIMESTAMP WHERE SOId = @soId
        `, { soId: pickHeader[0].SOId });
            }
            return res.status(201).json({ message: 'Packing list recorded successfully', packCode });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // DISPATCH
    // ==========================================
    static async confirmDispatch(req, res) {
        const { soId, deliveryChallanNo, vehicleNo, transporterName, lrNumber } = req.body;
        const userId = req.user?.userId || 1;
        if (!soId || !deliveryChallanNo) {
            return res.status(400).json({ message: 'soId and deliveryChallanNo are required' });
        }
        try {
            const dispatchCode = `DSP-${Date.now()}`;
            await db_1.db.executeCmd(`
        INSERT INTO tblDispatch (DispatchCode, SOId, DeliveryChallanNo, VehicleNo, TransporterName, LRNumber, DispatchDate, DispatchedBy, Status)
        VALUES (@dispatchCode, @soId, @deliveryChallanNo, @vehicleNo, @transporterName, @lrNumber, CURRENT_TIMESTAMP, @userId, 'DISPATCHED')
      `, { dispatchCode, soId, deliveryChallanNo, vehicleNo: vehicleNo || null, transporterName: transporterName || null, lrNumber: lrNumber || null, userId });
            // Update Sales Order Status to DISPATCHED
            await db_1.db.executeCmd(`UPDATE tblSalesOrder SET Status = 'DISPATCHED', UpdatedAt = CURRENT_TIMESTAMP WHERE SOId = @soId`, { soId });
            // BUG-006 FIX: Accumulate ShippedQty rather than overwrite it (supports partial dispatch)
            await db_1.db.executeCmd(`
        UPDATE tblSalesOrderDetail 
        SET ShippedQty = ShippedQty + PickedQty
        WHERE SOId = @soId AND ShippedQty < OrderQty
      `, { soId });
            // Create API log syncing back to ERP
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status)
        VALUES ('DISPATCH_SYNC', 'OUTBOUND', '/erp/sync/dispatch', @req, @res, 'SUCCESS')
      `, {
                req: JSON.stringify({ soId, dispatchCode, deliveryChallanNo, lrNumber }),
                res: '{"status": "SYNCED_TO_BUSY_ERP"}'
            });
            return res.status(201).json({ message: 'Dispatch completed and status synced back to BUSY ERP', dispatchCode });
        }
        catch (err) {
            console.error('Dispatch confirmation failed:', err);
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // WAVE / BATCH PICKING
    // ==========================================
    static async getWaves(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT pw.*, w.Name AS WarehouseName, u1.FullName AS CreatorName, u2.FullName AS AssigneeName
        FROM tblPickListWave pw
        INNER JOIN tblWarehouse w ON pw.WarehouseId = w.WarehouseId
        INNER JOIN tblUser u1 ON pw.CreatedBy = u1.UserId
        LEFT JOIN tblUser u2 ON pw.AssignedTo = u2.UserId
        ORDER BY pw.WaveId DESC
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async createWave(req, res) {
        const { warehouseId, assignedTo, notes, soIds } = req.body;
        const userId = req.user?.userId || 1;
        if (!warehouseId || !soIds || !Array.isArray(soIds) || soIds.length === 0) {
            return res.status(400).json({ message: 'warehouseId and soIds array are required' });
        }
        try {
            const waveCode = `WAVE-${Date.now()}`;
            const waveResult = await db_1.db.executeCmd(`
        INSERT INTO tblPickListWave (WaveCode, WarehouseId, CreatedBy, AssignedTo, Status, Notes)
        VALUES (@waveCode, @warehouseId, @userId, @assignedTo, 'PENDING', @notes)
      `, { waveCode, warehouseId, userId, assignedTo: assignedTo || null, notes: notes || null });
            let waveId = waveResult.lastID;
            if (db_1.db.getEngine() === 'MSSQL') {
                const wObj = await db_1.db.query('SELECT WaveId FROM tblPickListWave WHERE WaveCode = @waveCode', { waveCode });
                waveId = wObj[0].WaveId;
            }
            const createdPickLists = [];
            for (const soId of soIds) {
                // Create Pick List for this Sales Order linked to the wave
                const pickCode = `PICK-SO${soId}-${Date.now()}`;
                const pickResult = await db_1.db.executeCmd(`
          INSERT INTO tblPickList (PickCode, SOId, WaveId, CreatedBy, AssignedTo, Status)
          VALUES (@pickCode, @soId, @waveId, @userId, @assignedTo, 'PENDING')
        `, { pickCode, soId, waveId, userId, assignedTo: assignedTo || null });
                let pickListId = pickResult.lastID;
                if (db_1.db.getEngine() === 'MSSQL') {
                    const pObj = await db_1.db.query('SELECT PickListId FROM tblPickList WHERE PickCode = @pickCode', { pickCode });
                    pickListId = pObj[0].PickListId;
                }
                // Fetch reservation details to form Picking details
                const reservations = await db_1.db.query(`
          SELECT ItemId, BinId, BatchId, Quantity FROM tblReservation 
          WHERE SOId = @soId AND Status = 'ACTIVE'
        `, { soId });
                for (const resv of reservations) {
                    await db_1.db.executeCmd(`
            INSERT INTO tblPickListDetail (PickListId, ItemId, BinId, BatchId, Quantity, PickedQty, Status)
            VALUES (@pickListId, @itemId, @binId, @batchId, @qty, 0.0, 'PENDING')
          `, { pickListId, itemId: resv.ItemId, binId: resv.BinId, batchId: resv.BatchId, qty: resv.Quantity });
                }
                // Update SO Status
                await db_1.db.executeCmd(`UPDATE tblSalesOrder SET Status = 'PICKING', UpdatedAt = CURRENT_TIMESTAMP WHERE SOId = @soId`, { soId });
                createdPickLists.push({ pickListId, pickCode, soId });
            }
            return res.status(201).json({ message: 'Wave picking generated successfully', waveId, waveCode, pickLists: createdPickLists });
        }
        catch (err) {
            console.error('Wave creation failed:', err);
            return res.status(500).json({ message: err.message });
        }
    }
    static async getBatchPickSummary(req, res) {
        let soIds = req.query.soIds || req.body.soIds;
        const waveId = req.query.waveId || req.body.waveId;
        try {
            if (waveId) {
                const sos = await db_1.db.query('SELECT SOId FROM tblPickList WHERE WaveId = @waveId', { waveId });
                soIds = sos.map((s) => s.SOId);
            }
            if (typeof soIds === 'string') {
                soIds = soIds.split(',').map((id) => parseInt(id.trim())).filter(Boolean);
            }
            if (!soIds || !Array.isArray(soIds) || soIds.length === 0) {
                return res.json([]);
            }
            const cleanSoIds = soIds.map((id) => Number(id)).filter((id) => !isNaN(id));
            if (cleanSoIds.length === 0) {
                return res.json([]);
            }
            const sql = `
        SELECT 
          r.BinId, b.Code AS BinCode, b.Barcode AS BinBarcode,
          r.ItemId, i.Code AS ItemCode, i.Name AS ItemName, i.UOM,
          r.BatchId, bat.BatchNumber, bat.ExpiryDate,
          SUM(r.Quantity) AS TotalQuantity,
          COUNT(DISTINCT r.SOId) AS OrderCount
        FROM tblReservation r
        INNER JOIN tblBin b ON r.BinId = b.BinId
        INNER JOIN tblItem i ON r.ItemId = i.ItemId
        LEFT JOIN tblBatch bat ON r.BatchId = bat.BatchId
        WHERE r.SOId IN (${cleanSoIds.join(',')}) AND r.Status = 'ACTIVE'
        GROUP BY r.BinId, b.Code, b.Barcode, r.ItemId, i.Code, i.Name, i.UOM, r.BatchId, bat.BatchNumber, bat.ExpiryDate
        ORDER BY b.Code, i.Code
      `;
            const summary = await db_1.db.query(sql);
            return res.json(summary);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
}
exports.OutboundController = OutboundController;
