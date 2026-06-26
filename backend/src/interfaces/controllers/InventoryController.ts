import { Response } from 'express';
import { db } from '../../config/db';
import { AuthenticatedRequest } from '../middlewares/auth';

export class InventoryController {

  // Get current inventory status using the database view
  public static async getInventory(req: AuthenticatedRequest, res: Response) {
    try {
      const rows = await db.query('SELECT * FROM vw_InventoryStatus');
      return res.json(rows);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  }

  // Get serial number stocks
  public static async getSerialStocks(req: AuthenticatedRequest, res: Response) {
    try {
      const rows = await db.query(`
        SELECT sn.*, i.Name AS ItemName, i.Code AS ItemCode 
        FROM tblSerialNo sn
        INNER JOIN tblItem i ON sn.ItemId = i.ItemId
        WHERE sn.Status = 'IN_STOCK'
      `);
      return res.json(rows);
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  }

  // Execute Stock Transfer (Bin to Bin, Warehouse to Warehouse) — wrapped in transaction
  public static async transferStock(req: AuthenticatedRequest, res: Response) {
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
      const sourceStock = await db.query(`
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
      const destBinDetails = await db.query(`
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
      await db.executeCmd('BEGIN', {});

      try {
        // 3. Deduct from source bin inventory
        await db.executeCmd(`
          UPDATE tblInventory 
          SET Quantity = Quantity - @quantity, UpdatedAt = CURRENT_TIMESTAMP
          WHERE InventoryId = @invId
        `, { quantity, invId: sourceStock[0].InventoryId });

        // Clean source inventory if quantity falls to zero
        await db.executeCmd(`
          DELETE FROM tblInventory WHERE InventoryId = @invId AND Quantity <= 0
        `, { invId: sourceStock[0].InventoryId });

        // 4. Insert or Update Destination inventory
        const existingDest = await db.query(`
          SELECT InventoryId FROM tblInventory 
          WHERE BinId = @toBinId AND ItemId = @itemId 
            AND (BatchId = @batchId OR (BatchId IS NULL AND @batchId IS NULL))
        `, { toBinId, itemId, batchId });

        if (existingDest.length > 0) {
          await db.executeCmd(`
            UPDATE tblInventory 
            SET Quantity = Quantity + @quantity, UpdatedAt = CURRENT_TIMESTAMP
            WHERE InventoryId = @invId
          `, { quantity, invId: existingDest[0].InventoryId });
        } else {
          await db.executeCmd(`
            INSERT INTO tblInventory (WarehouseId, ZoneId, BinId, ItemId, BatchId, Quantity, ReservedQty)
            VALUES (@WarehouseId, @ZoneId, @toBinId, @itemId, @batchId, @quantity, 0.0)
          `, { WarehouseId: destWhId, ZoneId: destZoneId, toBinId, itemId, batchId, quantity });
        }

        // 5. Update Bin capacities (cross-DB safe CASE WHEN)
        const weightDelta = quantity * 2.0; // TODO Phase 2: use item.Weight from tblItem
        const volumeDelta = quantity * 1.5; // TODO Phase 2: use item.Volume from tblItem

        await db.executeCmd(`
          UPDATE tblBin 
          SET OccupiedWeight = CASE WHEN OccupiedWeight - @weightDelta < 0 THEN 0 ELSE OccupiedWeight - @weightDelta END,
              OccupiedVolume = CASE WHEN OccupiedVolume - @volumeDelta < 0 THEN 0 ELSE OccupiedVolume - @volumeDelta END
          WHERE BinId = @fromBinId
        `, { weightDelta, volumeDelta, fromBinId });

        await db.executeCmd(`
          UPDATE tblBin 
          SET OccupiedWeight = OccupiedWeight + @weightDelta,
              OccupiedVolume = OccupiedVolume + @volumeDelta
          WHERE BinId = @toBinId
        `, { weightDelta, volumeDelta, toBinId });

        // 6. Log transfer transaction
        const transferCode = `ST-${Date.now()}`;
        await db.executeCmd(`
          INSERT INTO tblStockTransfer (TransferCode, FromWarehouseId, ToWarehouseId, FromBinId, ToBinId, ItemId, BatchId, Quantity, TransferredBy)
          VALUES (@transferCode, @sourceWhId, @destWhId, @fromBinId, @toBinId, @itemId, @batchId, @quantity, @userId)
        `, { transferCode, sourceWhId, destWhId, fromBinId, toBinId, itemId, batchId, quantity, userId });

        await db.executeCmd('COMMIT', {});
        return res.json({ message: 'Stock transfer completed successfully', transferCode });

      } catch (innerErr: any) {
        await db.executeCmd('ROLLBACK', {}).catch(() => {}); // Swallow rollback errors
        throw innerErr;
      }
    } catch (err: any) {
      console.error('Stock transfer failed:', err);
      return res.status(500).json({ message: err.message });
    }
  }

  // Get transfer list history
  public static async getTransferHistory(req: AuthenticatedRequest, res: Response) {
    try {
      const rows = await db.query(`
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
    } catch (err: any) {
      return res.status(500).json({ message: err.message });
    }
  }
}
