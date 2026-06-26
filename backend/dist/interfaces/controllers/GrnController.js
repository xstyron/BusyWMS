"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GrnController = void 0;
const db_1 = require("../../config/db");
class GrnController {
    static async getPendingPOs(req, res) {
        try {
            // Get unique pending POs list
            const rows = await db_1.db.query(`
        SELECT DISTINCT POId, POCode, VendorName, VendorCode, OrderDate 
        FROM vw_PendingGRN
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async getPODetails(req, res) {
        const { poId } = req.params;
        try {
            const rows = await db_1.db.query(`
        SELECT * FROM vw_PendingGRN WHERE POId = @poId
      `, { poId });
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // Create Goods Receipt Note
    static async createGRN(req, res) {
        const { poId, invoiceNo, items } = req.body;
        const userId = req.user?.userId || 1;
        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ message: 'Items list is required' });
        }
        try {
            // Check if Quality Assurance Check feature is enabled
            const qaConfig = await db_1.db.query('SELECT IsEnabled FROM tblFeatureConfig WHERE FeatureCode = "MODULE_QUALITY_ASSURANCE"');
            const isQaEnabled = qaConfig.length > 0 ? qaConfig[0].IsEnabled === 1 : true;
            // 1. Insert parent GRN record
            const grnCode = `GRN-${Date.now()}`;
            const grnStatus = isQaEnabled ? 'PENDING' : 'QC_COMPLETED';
            const grnResult = await db_1.db.executeCmd(`
        INSERT INTO tblGRN (GRNCode, POId, ReceivedDate, InvoiceNo, ReceivedBy, Status)
        VALUES (@grnCode, @poId, CURRENT_TIMESTAMP, @invoiceNo, @userId, @grnStatus)
      `, { grnCode, poId: poId || null, invoiceNo: invoiceNo || null, userId, grnStatus });
            let grnId = grnResult.lastID;
            if (db_1.db.getEngine() === 'MSSQL') {
                const grnObj = await db_1.db.query('SELECT GRNId FROM tblGRN WHERE GRNCode = @grnCode', { grnCode });
                grnId = grnObj[0].GRNId;
            }
            // 2. Loop through GRN details — skip items with zero received quantity (BUG-010)
            const validItems = items.filter((item) => item.receivedQty > 0);
            if (validItems.length === 0) {
                // Rollback the GRN header if no valid items
                await db_1.db.executeCmd('DELETE FROM tblGRN WHERE GRNId = @grnId', { grnId });
                return res.status(400).json({ message: 'At least one item must have a received quantity greater than zero' });
            }
            for (const item of validItems) {
                let batchId = null;
                // Auto batch handling if item tracks batch
                if (item.trackBatch && item.batchNumber) {
                    const existingBatch = await db_1.db.query(`
            SELECT BatchId FROM tblBatch WHERE ItemId = @itemId AND BatchNumber = @batchNumber
          `, { itemId: item.itemId, batchNumber: item.batchNumber });
                    if (existingBatch.length > 0) {
                        batchId = existingBatch[0].BatchId;
                    }
                    else {
                        const batchResult = await db_1.db.executeCmd(`
              INSERT INTO tblBatch (ItemId, BatchNumber, ExpiryDate)
              VALUES (@itemId, @batchNumber, @expiryDate)
            `, { itemId: item.itemId, batchNumber: item.batchNumber, expiryDate: item.expiryDate || null });
                        batchId = batchResult.lastID ?? null;
                        if (db_1.db.getEngine() === 'MSSQL') {
                            const batObj = await db_1.db.query('SELECT BatchId FROM tblBatch WHERE ItemId = @itemId AND BatchNumber = @batchNumber', { itemId: item.itemId, batchNumber: item.batchNumber });
                            batchId = batObj[0].BatchId;
                        }
                    }
                }
                // Insert detail line
                const acceptedQty = isQaEnabled ? 0.0 : item.receivedQty;
                const grnDetailResult = await db_1.db.executeCmd(`
          INSERT INTO tblGRNDetail (GRNId, ItemId, BatchId, ReceivedQty, AcceptedQty, RejectedQty, PutawayQty)
          VALUES (@grnId, @itemId, @batchId, @receivedQty, @acceptedQty, 0.0, 0.0)
        `, {
                    grnId,
                    itemId: item.itemId,
                    batchId,
                    receivedQty: item.receivedQty,
                    acceptedQty
                });
                let grnDetailId = grnDetailResult.lastID;
                if (db_1.db.getEngine() === 'MSSQL') {
                    const gdObj = await db_1.db.query('SELECT GRNDetailId FROM tblGRNDetail WHERE GRNId = @grnId AND ItemId = @itemId', { grnId, itemId: item.itemId });
                    grnDetailId = gdObj[0].GRNDetailId;
                }
                // Insert serial numbers if tracked
                if (item.trackSerial && Array.isArray(item.serialNumbers)) {
                    const serialStatus = isQaEnabled ? 'QC_HOLD' : 'IN_STOCK';
                    for (const sn of item.serialNumbers) {
                        await db_1.db.executeCmd(`
              INSERT INTO tblSerialNo (ItemId, BatchId, SerialNumber, Status)
              VALUES (@itemId, @batchId, @sn, @serialStatus)
            `, { itemId: item.itemId, batchId, sn, serialStatus });
                    }
                }
            }
            if (!isQaEnabled) {
                // If QA is disabled, call the stored procedure immediately to adjust PO received levels
                await db_1.db.executeSp('sp_ProcessGRN', { GRNId: grnId, UserId: userId });
            }
            return res.status(201).json({
                message: isQaEnabled ? 'GRN created successfully' : 'GRN created and auto-approved successfully (QA Bypassed)',
                grnId,
                grnCode
            });
        }
        catch (err) {
            console.error('GRN creation failed:', err);
            return res.status(500).json({ message: err.message });
        }
    }
    // Quality Control check processing
    static async processQC(req, res) {
        const { grnId, status, remarks, items } = req.body;
        const userId = req.user?.userId || 1;
        if (!grnId || !status || !items || !Array.isArray(items)) {
            return res.status(400).json({ message: 'Missing inspection details' });
        }
        try {
            // 1. Create QC record
            await db_1.db.executeCmd(`
        INSERT INTO tblQC (GRNId, CheckedBy, CheckedDate, Status, Remarks)
        VALUES (@grnId, @userId, datetime('now'), @status, @remarks)
      `, { grnId, userId, status, remarks: remarks || null });
            // 2. Process inspection details for each item
            for (const item of items) {
                await db_1.db.executeCmd(`
          UPDATE tblGRNDetail
          SET AcceptedQty = @acceptedQty,
              RejectedQty = @rejectedQty,
              RejectionReason = @rejectionReason
          WHERE GRNId = @grnId AND ItemId = @itemId
        `, {
                    acceptedQty: item.acceptedQty,
                    rejectedQty: item.rejectedQty,
                    rejectionReason: item.rejectionReason || null,
                    grnId,
                    itemId: item.itemId
                });
                // ISSUE-025 FIX: Process rejected serials FIRST, then accept the REST
                // Previous code accepted all serials AFTER marking rejected ones, overwriting the rejected status
                const rejectedSnSet = new Set((item.rejectedSerials || []).map((s) => s.trim()));
                if (item.rejectedSerials && Array.isArray(item.rejectedSerials) && item.rejectedSerials.length > 0) {
                    for (const rsn of item.rejectedSerials) {
                        await db_1.db.executeCmd(`UPDATE tblSerialNo SET Status = 'QC_REJECTED' WHERE ItemId = @itemId AND SerialNumber = @rsn`, { itemId: item.itemId, rsn });
                    }
                }
                // Accept ONLY serials still in QC_HOLD (not the ones just marked rejected)
                await db_1.db.executeCmd(`
          UPDATE tblSerialNo 
          SET Status = 'IN_STOCK' 
          WHERE ItemId = @itemId AND Status = 'QC_HOLD'
        `, { itemId: item.itemId });
            }
            // 3. Fire Stored Procedure to update PO Received levels and set GRN status
            await db_1.db.executeSp('sp_ProcessGRN', { GRNId: grnId, UserId: userId });
            return res.json({ message: 'Quality check completed and GRN status updated' });
        }
        catch (err) {
            console.error('QC Processing failed:', err);
            return res.status(500).json({ message: err.message });
        }
    }
    // Get active GRNs (e.g. for listing/tracking)
    static async getGRNs(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT g.*, po.POCode, u.FullName AS OperatorName
        FROM tblGRN g
        LEFT JOIN tblPurchaseOrder po ON g.POId = po.POId
        INNER JOIN tblUser u ON g.ReceivedBy = u.UserId
        ORDER BY g.GRNId DESC
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    static async getGRNDetails(req, res) {
        const { grnId } = req.params;
        try {
            const rows = await db_1.db.query(`
        SELECT gd.*, item.Code AS ItemCode, item.Name AS ItemName, item.UOM, b.BatchNumber
        FROM tblGRNDetail gd
        INNER JOIN tblItem item ON gd.ItemId = item.ItemId
        LEFT JOIN tblBatch b ON gd.BatchId = b.BatchId
        WHERE gd.GRNId = @grnId
      `, { grnId });
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
}
exports.GrnController = GrnController;
