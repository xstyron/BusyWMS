"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SyncController = void 0;
const db_1 = require("../../config/db");
class SyncController {
    static async getLogs(req, res) {
        try {
            const rows = await db_1.db.query('SELECT * FROM tblApiLog ORDER BY ApiLogId DESC LIMIT 100');
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // ==========================================
    // MASTER SYNCHRONIZATION
    // ==========================================
    static async syncSuppliers(req, res) {
        const mockErpSuppliers = [
            { Code: 'VND-003', Name: 'Lenovo India Pvt Ltd', Address: 'Electronic City, Bangalore', GSTIN: '29AAAAK5678C3Z3' },
            { Code: 'VND-004', Name: 'Crucial Technology Corp', Address: 'Silicon Valley, California', GSTIN: '99AAAAC8888D4Z4' },
            { Code: 'VND-005', Name: 'HP Enterprise Solutions', Address: 'Cyber City, Gurgaon', GSTIN: '06AAAAH9999E5Z5' },
            { Code: 'VND-006', Name: 'Asus Tek Computer Inc', Address: 'Taipei, Taiwan', GSTIN: '99ASUS12345A1Z2' }
        ];
        try {
            let syncedCount = 0;
            for (const supplier of mockErpSuppliers) {
                // Upsert Supplier into tblSupplier
                await db_1.db.executeCmd(`
          INSERT INTO tblSupplier (Code, Name, Address, GSTIN)
          VALUES (@code, @name, @address, @gstin)
          ON DUPLICATE KEY UPDATE 
            Name = @name, 
            Address = @address, 
            GSTIN = @gstin
        `, {
                    code: supplier.Code,
                    name: supplier.Name,
                    address: supplier.Address,
                    gstin: supplier.GSTIN
                });
                syncedCount++;
            }
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status)
        VALUES ('SUPPLIER_SYNC', 'INBOUND', '/sync/suppliers', @req, @res, 'SUCCESS')
      `, {
                req: JSON.stringify(mockErpSuppliers),
                res: JSON.stringify({ message: 'Sync successful', syncedCount })
            });
            return res.json({ message: 'Supplier Masters synchronized successfully', count: syncedCount });
        }
        catch (err) {
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status, ErrorMessage)
        VALUES ('SUPPLIER_SYNC', 'INBOUND', '/sync/suppliers', '{}', '', 'ERROR', @err)
      `, { err: err.message });
            return res.status(500).json({ message: 'Supplier sync failed', error: err.message });
        }
    }
    static async syncCustomers(req, res) {
        const mockErpCustomers = [
            { Code: 'CST-003', Name: 'Croma Electronics', Address: 'Andheri East, Mumbai', GSTIN: '27AAAAC9999H3Z8' },
            { Code: 'CST-004', Name: 'Reliance Digital', Address: 'Ghansoli, Navi Mumbai', GSTIN: '27AAAAR2222I4Z9' },
            { Code: 'CST-005', Name: 'Vijay Sales Retail', Address: 'Mahim, Mumbai', GSTIN: '27VIJAY9876J2Z5' },
            { Code: 'CST-006', Name: 'Croma Retail CP', Address: 'Connaught Place, Delhi', GSTIN: '07AAAAC9999H1Z0' }
        ];
        try {
            let syncedCount = 0;
            for (const customer of mockErpCustomers) {
                await db_1.db.executeCmd(`
          INSERT INTO tblCustomer (Code, Name, Address, GSTIN)
          VALUES (@code, @name, @address, @gstin)
          ON DUPLICATE KEY UPDATE 
            Name = @name, 
            Address = @address, 
            GSTIN = @gstin
        `, {
                    code: customer.Code,
                    name: customer.Name,
                    address: customer.Address,
                    gstin: customer.GSTIN
                });
                syncedCount++;
            }
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status)
        VALUES ('CUSTOMER_SYNC', 'INBOUND', '/sync/customers', @req, @res, 'SUCCESS')
      `, {
                req: JSON.stringify(mockErpCustomers),
                res: JSON.stringify({ message: 'Sync successful', syncedCount })
            });
            return res.json({ message: 'Customer Masters synchronized successfully', count: syncedCount });
        }
        catch (err) {
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status, ErrorMessage)
        VALUES ('CUSTOMER_SYNC', 'INBOUND', '/sync/customers', '{}', '', 'ERROR', @err)
      `, { err: err.message });
            return res.status(500).json({ message: 'Customer sync failed', error: err.message });
        }
    }
    static async syncItems(req, res) {
        const mockErpItems = [
            { Code: 'ITM-001', Name: 'Logitech G102 Mouse', Description: 'Wired Gaming Mouse with RGB', Category: 'Peripherals', Brand: 'Logitech', UOM: 'PCS', Barcode: '8901012345671', HSNCode: '84716060', Weight: 0.1500, Volume: 0.3500, UnitCost: 600.00, SellingPrice: 850.00 },
            { Code: 'ITM-002', Name: 'Dell KB216 Keyboard', Description: 'Standard Multimedia USB Keyboard', Category: 'Peripherals', Brand: 'Dell', UOM: 'PCS', Barcode: '8901012345672', HSNCode: '84716060', Weight: 0.4500, Volume: 1.2000, UnitCost: 480.00, SellingPrice: 700.00 },
            { Code: 'ITM-003', Name: 'Crucial MX500 SSD 500GB', Description: 'SATA 2.5 Inch Internal Solid State Drive', Category: 'Storage', Brand: 'Crucial', UOM: 'PCS', Barcode: '8901012345673', HSNCode: '85235190', Weight: 0.0600, Volume: 0.1000, UnitCost: 3500.00, SellingPrice: 4800.00 },
            { Code: 'ITM-006', Name: 'SanDisk Ultra Dual 64GB', Description: 'OTG USB 3.1 Flash Drive for Android', Category: 'Storage', Brand: 'SanDisk', UOM: 'PCS', Barcode: '8901012345676', HSNCode: '85235100', Weight: 0.0200, Volume: 0.0500, UnitCost: 550.00, SellingPrice: 850.00 }
        ];
        try {
            let syncedCount = 0;
            for (const item of mockErpItems) {
                await db_1.db.executeCmd(`
          INSERT INTO tblItem (Code, Name, Description, Category, Brand, UOM, Barcode, HSNCode, Weight, Volume, UnitCost, SellingPrice, IsActive)
          VALUES (@code, @name, @desc, @category, @brand, @uom, @barcode, @hsn, @weight, @volume, @cost, @price, 1)
          ON DUPLICATE KEY UPDATE 
            Name = @name, 
            Description = @desc,
            Category = @category,
            Brand = @brand,
            Barcode = @barcode,
            HSNCode = @hsn,
            Weight = @weight,
            Volume = @volume,
            UnitCost = @cost,
            SellingPrice = @price
        `, {
                    code: item.Code,
                    name: item.Name,
                    desc: item.Description,
                    category: item.Category,
                    brand: item.Brand,
                    uom: item.UOM,
                    barcode: item.Barcode,
                    hsn: item.HSNCode,
                    weight: item.Weight,
                    volume: item.Volume,
                    cost: item.UnitCost,
                    price: item.SellingPrice
                });
                syncedCount++;
            }
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status)
        VALUES ('ITEM_SYNC', 'INBOUND', '/sync/items', @req, @res, 'SUCCESS')
      `, {
                req: JSON.stringify(mockErpItems),
                res: JSON.stringify({ message: 'Sync successful', syncedCount })
            });
            return res.json({ message: 'Item Masters synchronized successfully', count: syncedCount });
        }
        catch (err) {
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status, ErrorMessage)
        VALUES ('ITEM_SYNC', 'INBOUND', '/sync/items', '{}', '', 'ERROR', @err)
      `, { err: err.message });
            return res.status(500).json({ message: 'Item sync failed', error: err.message });
        }
    }
    // ==========================================
    // TRANSACTION SYNCHRONIZATION
    // ==========================================
    static async syncPurchaseOrders(req, res) {
        let posToSync = req.body;
        if (!posToSync || !Array.isArray(posToSync) || posToSync.length === 0) {
            posToSync = [
                {
                    POCode: `ERP-PO-${Date.now()}`,
                    VendorName: 'HP Enterprise Solutions',
                    VendorCode: 'VND-005',
                    OrderDate: new Date().toISOString().slice(0, 10),
                    Items: [
                        { ItemCode: 'ITM-003', OrderQty: 12.0, UOM: 'PCS', UnitPrice: 3500.0 },
                        { ItemCode: 'ITM-002', OrderQty: 25.0, UOM: 'PCS', UnitPrice: 480.0 }
                    ]
                }
            ];
        }
        try {
            let syncedCount = 0;
            for (const po of posToSync) {
                if (!po.POCode || !po.VendorCode || !po.VendorName || !po.OrderDate || !po.Items) {
                    continue;
                }
                const existing = await db_1.db.query('SELECT POId, Status FROM tblPurchaseOrder WHERE POCode = @code', { code: po.POCode });
                let resolvedPOId;
                if (existing.length > 0) {
                    const poId = existing[0].POId;
                    const status = existing[0].Status;
                    if (status !== 'PENDING') {
                        continue; // Skip updating since warehouse operations have started
                    }
                    await db_1.db.executeCmd(`
            UPDATE tblPurchaseOrder 
            SET VendorName = @VendorName, VendorCode = @VendorCode, OrderDate = @OrderDate, UpdatedAt = CURRENT_TIMESTAMP
            WHERE POId = @poId
          `, {
                        VendorName: po.VendorName,
                        VendorCode: po.VendorCode,
                        OrderDate: po.OrderDate,
                        poId
                    });
                    await db_1.db.executeCmd('DELETE FROM tblPurchaseOrderDetail WHERE POId = @poId', { poId });
                    resolvedPOId = poId;
                }
                else {
                    const poRes = await db_1.db.executeCmd(`
            INSERT INTO tblPurchaseOrder (POCode, VendorName, VendorCode, OrderDate, Status)
            VALUES (@POCode, @VendorName, @VendorCode, @OrderDate, 'PENDING')
          `, {
                        POCode: po.POCode,
                        VendorName: po.VendorName,
                        VendorCode: po.VendorCode,
                        OrderDate: po.OrderDate
                    });
                    resolvedPOId = poRes.lastID;
                    if (!resolvedPOId || db_1.db.getEngine() === 'MARIADB') {
                        const poObj = await db_1.db.query('SELECT POId FROM tblPurchaseOrder WHERE POCode = @POCode', { POCode: po.POCode });
                        resolvedPOId = poObj[0]?.POId;
                    }
                }
                for (const item of po.Items) {
                    const items = await db_1.db.query('SELECT ItemId FROM tblItem WHERE Code = @ItemCode', { ItemCode: item.ItemCode });
                    if (items.length > 0) {
                        await db_1.db.executeCmd(`
              INSERT INTO tblPurchaseOrderDetail (POId, ItemId, OrderQty, ReceivedQty, UOM, UnitPrice)
              VALUES (@POId, @ItemId, @OrderQty, 0.0, @UOM, @UnitPrice)
            `, {
                            POId: resolvedPOId,
                            ItemId: items[0].ItemId,
                            OrderQty: item.OrderQty,
                            UOM: item.UOM,
                            UnitPrice: item.UnitPrice || 0.0
                        });
                    }
                }
                syncedCount++;
            }
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status)
        VALUES ('PO_SYNC', 'INBOUND', '/sync/po', @req, @res, 'SUCCESS')
      `, { req: JSON.stringify(posToSync), res: JSON.stringify({ message: "Sync successful", syncedCount }) });
            return res.json({ message: 'Purchase Orders synchronized successfully', count: syncedCount });
        }
        catch (err) {
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status, ErrorMessage)
        VALUES ('PO_SYNC', 'INBOUND', '/sync/po', @req, '', 'ERROR', @err)
      `, { req: JSON.stringify(posToSync), err: err.message });
            return res.status(500).json({ message: 'PO Sync failed', error: err.message });
        }
    }
    static async syncSalesOrders(req, res) {
        let sosToSync = req.body;
        if (!sosToSync || !Array.isArray(sosToSync) || sosToSync.length === 0) {
            sosToSync = [
                {
                    SOCode: `ERP-SO-${Date.now()}`,
                    CustomerName: 'Reliance Retail Ltd',
                    CustomerCode: 'CST-009',
                    OrderDate: new Date().toISOString().slice(0, 10),
                    Items: [
                        { ItemCode: 'ITM-001', OrderQty: 15.0, UOM: 'PCS', UnitPrice: 850.0 },
                        { ItemCode: 'ITM-002', OrderQty: 10.0, UOM: 'PCS', UnitPrice: 700.0 }
                    ]
                }
            ];
        }
        try {
            let syncedCount = 0;
            for (const so of sosToSync) {
                if (!so.SOCode || !so.CustomerCode || !so.CustomerName || !so.OrderDate || !so.Items) {
                    continue;
                }
                const existing = await db_1.db.query('SELECT SOId, Status FROM tblSalesOrder WHERE SOCode = @code', { code: so.SOCode });
                let resolvedSOId;
                if (existing.length > 0) {
                    const soId = existing[0].SOId;
                    const status = existing[0].Status;
                    if (status !== 'PENDING') {
                        continue; // Skip updating since warehouse operations have started
                    }
                    await db_1.db.executeCmd(`
            UPDATE tblSalesOrder 
            SET CustomerName = @CustomerName, CustomerCode = @CustomerCode, OrderDate = @OrderDate, UpdatedAt = CURRENT_TIMESTAMP
            WHERE SOId = @soId
          `, {
                        CustomerName: so.CustomerName,
                        CustomerCode: so.CustomerCode,
                        OrderDate: so.OrderDate,
                        soId
                    });
                    await db_1.db.executeCmd('DELETE FROM tblSalesOrderDetail WHERE SOId = @soId', { soId });
                    resolvedSOId = soId;
                }
                else {
                    const soRes = await db_1.db.executeCmd(`
            INSERT INTO tblSalesOrder (SOCode, CustomerName, CustomerCode, OrderDate, Status)
            VALUES (@SOCode, @CustomerName, @CustomerCode, @OrderDate, 'PENDING')
          `, {
                        SOCode: so.SOCode,
                        CustomerName: so.CustomerName,
                        CustomerCode: so.CustomerCode,
                        OrderDate: so.OrderDate
                    });
                    resolvedSOId = soRes.lastID;
                    if (!resolvedSOId || db_1.db.getEngine() === 'MARIADB') {
                        const soObj = await db_1.db.query('SELECT SOId FROM tblSalesOrder WHERE SOCode = @SOCode', { SOCode: so.SOCode });
                        resolvedSOId = soObj[0]?.SOId;
                    }
                }
                for (const item of so.Items) {
                    const items = await db_1.db.query('SELECT ItemId FROM tblItem WHERE Code = @ItemCode', { ItemCode: item.ItemCode });
                    if (items.length > 0) {
                        await db_1.db.executeCmd(`
              INSERT INTO tblSalesOrderDetail (SOId, ItemId, OrderQty, ReservedQty, PickedQty, ShippedQty, UOM, UnitPrice)
              VALUES (@SOId, @ItemId, @OrderQty, 0.0, 0.0, 0.0, @UOM, @UnitPrice)
            `, {
                            SOId: resolvedSOId,
                            ItemId: items[0].ItemId,
                            OrderQty: item.OrderQty,
                            UOM: item.UOM,
                            UnitPrice: item.UnitPrice || 0.0
                        });
                    }
                }
                syncedCount++;
            }
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status)
        VALUES ('SO_SYNC', 'INBOUND', '/sync/so', @req, @res, 'SUCCESS')
      `, { req: JSON.stringify(sosToSync), res: JSON.stringify({ message: "Sync successful", syncedCount }) });
            return res.json({ message: 'Sales Orders synchronized successfully', count: syncedCount });
        }
        catch (err) {
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status, ErrorMessage)
        VALUES ('SO_SYNC', 'INBOUND', '/sync/so', @req, '', 'ERROR', @err)
      `, { req: JSON.stringify(sosToSync), err: err.message });
            return res.status(500).json({ message: 'SO Sync failed', error: err.message });
        }
    }
    // Import Purchase Invoice (Creates automated GRN and Staging Stock)
    static async syncPurchaseInvoices(req, res) {
        try {
            const mockInvoices = [
                {
                    InvoiceNo: `INV-PUR-${Date.now()}`,
                    POCode: 'PO-2026-001',
                    VendorName: 'Supertron Electronics',
                    VendorCode: 'VND-001',
                    Items: [
                        { ItemCode: 'ITM-001', Qty: 30.0, UOM: 'PCS', UnitPrice: 600.0 },
                        { ItemCode: 'ITM-002', Qty: 20.0, UOM: 'PCS', UnitPrice: 500.0 }
                    ]
                }
            ];
            let syncedCount = 0;
            for (const inv of mockInvoices) {
                // Prevent duplicate GRNs by invoice number
                const existing = await db_1.db.query('SELECT GRNId FROM tblGRN WHERE InvoiceNo = @inv', { inv: inv.InvoiceNo });
                if (existing.length > 0)
                    continue;
                // Resolve POId
                const pos = await db_1.db.query('SELECT POId FROM tblPurchaseOrder WHERE POCode = @poCode', { poCode: inv.POCode });
                const poId = pos[0]?.POId || null;
                const grnCode = `GRN-INV-${Date.now()}`;
                const grnRes = await db_1.db.executeCmd(`
          INSERT INTO tblGRN (GRNCode, POId, ReceivedDate, InvoiceNo, ReceivedBy, Status)
          VALUES (@grnCode, @poId, NOW(), @invoiceNo, 1, 'QC_COMPLETED')
        `, {
                    grnCode,
                    poId,
                    invoiceNo: inv.InvoiceNo
                });
                let grnId = grnRes.lastID;
                if (!grnId || db_1.db.getEngine() === 'MARIADB') {
                    const grnObj = await db_1.db.query('SELECT GRNId FROM tblGRN WHERE GRNCode = @grnCode', { grnCode });
                    grnId = grnObj[0]?.GRNId;
                }
                // Insert details and auto putaway to staging bin WH01-Z02-R01-S01-B01
                const stagingBinId = 1; // Delhi main staging bin WH01-Z02-R01-S01-B01
                for (const item of inv.Items) {
                    const items = await db_1.db.query('SELECT ItemId FROM tblItem WHERE ItemId = @code OR Code = @code', { code: item.ItemCode });
                    if (items.length > 0) {
                        const itemId = items[0].ItemId;
                        const detailRes = await db_1.db.executeCmd(`
              INSERT INTO tblGRNDetail (GRNId, ItemId, ReceivedQty, AcceptedQty, RejectedQty, PutawayQty)
              VALUES (@grnId, @itemId, @qty, @qty, 0.0, @qty)
            `, {
                            grnId,
                            itemId,
                            qty: item.Qty
                        });
                        let grnDetailId = detailRes.lastID;
                        if (!grnDetailId || db_1.db.getEngine() === 'MARIADB') {
                            const dObj = await db_1.db.query('SELECT GRNDetailId FROM tblGRNDetail WHERE GRNId = @grnId AND ItemId = @itemId', { grnId, itemId });
                            grnDetailId = dObj[0]?.GRNDetailId;
                        }
                        // Putaway record
                        await db_1.db.executeCmd(`
              INSERT INTO tblPutaway (GRNDetailId, ItemId, BinId, Quantity, PutawayBy, PutawayDate, Status)
              VALUES (@grnDetailId, @itemId, @binId, @qty, 1, NOW(), 'COMPLETED')
            `, {
                            grnDetailId,
                            itemId,
                            binId: stagingBinId,
                            qty: item.Qty
                        });
                        // Upsert inventory
                        const invExists = await db_1.db.query('SELECT InventoryId FROM tblInventory WHERE BinId = @binId AND ItemId = @itemId AND BatchId IS NULL', { binId: stagingBinId, itemId });
                        if (invExists.length > 0) {
                            await db_1.db.executeCmd(`
                UPDATE tblInventory SET Quantity = Quantity + @qty, UpdatedAt = NOW() WHERE InventoryId = @invId
              `, { qty: item.Qty, invId: invExists[0].InventoryId });
                        }
                        else {
                            await db_1.db.executeCmd(`
                INSERT INTO tblInventory (WarehouseId, ZoneId, BinId, ItemId, BatchId, Quantity, ReservedQty)
                VALUES (1, 1, @binId, @itemId, NULL, @qty, 0.0)
              `, { binId: stagingBinId, itemId, qty: item.Qty });
                        }
                    }
                }
                syncedCount++;
            }
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status)
        VALUES ('PURCHASE_INVOICE_SYNC', 'INBOUND', '/sync/purchase-invoices', @req, @res, 'SUCCESS')
      `, { req: JSON.stringify(mockInvoices), res: JSON.stringify({ message: "Invoices synced successfully", syncedCount }) });
            return res.json({ message: 'Purchase Invoices synced successfully', count: syncedCount });
        }
        catch (err) {
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status, ErrorMessage)
        VALUES ('PURCHASE_INVOICE_SYNC', 'INBOUND', '/sync/purchase-invoices', '{}', '', 'ERROR', @err)
      `, { err: err.message });
            return res.status(500).json({ message: 'Invoice Sync failed', error: err.message });
        }
    }
    // Import Sales Invoice (Completes outbound and dispatch)
    static async syncSalesInvoices(req, res) {
        try {
            const mockSalesInvoices = [
                {
                    InvoiceNo: `INV-SAL-${Date.now()}`,
                    SOCode: 'SO-2026-001',
                    CustomerName: 'Apex Tech Solutions',
                    CustomerCode: 'CST-001',
                    Items: [
                        { ItemCode: 'ITM-001', Qty: 5.0, UOM: 'PCS', UnitPrice: 850.0 }
                    ]
                }
            ];
            let syncedCount = 0;
            for (const inv of mockSalesInvoices) {
                // Prevent duplicate dispatch logs
                const existing = await db_1.db.query('SELECT DispatchId FROM tblDispatch WHERE DeliveryChallanNo = @inv', { inv: inv.InvoiceNo });
                if (existing.length > 0)
                    continue;
                // Resolve SOId
                const sos = await db_1.db.query('SELECT SOId FROM tblSalesOrder WHERE SOCode = @code', { code: inv.SOCode });
                if (sos.length === 0)
                    continue;
                const soId = sos[0].SOId;
                // Create Dispatch directly
                const dispatchCode = `DC-INV-${Date.now()}`;
                await db_1.db.executeCmd(`
          INSERT INTO tblDispatch (DispatchCode, SOId, DeliveryChallanNo, VehicleNo, TransporterName, LRNumber, DispatchDate, DispatchedBy, Status)
          VALUES (@dispatchCode, @soId, @invoiceNo, 'DL-3C-9900', 'Busy Transporters', 'LR-9921', NOW(), 1, 'DISPATCHED')
        `, {
                    dispatchCode,
                    soId,
                    invoiceNo: inv.InvoiceNo
                });
                // Update SalesOrder status
                await db_1.db.executeCmd('UPDATE tblSalesOrder SET Status = "DISPATCHED", UpdatedAt = NOW() WHERE SOId = @soId', { soId });
                // Update sales order details shipped quantity
                for (const item of inv.Items) {
                    const items = await db_1.db.query('SELECT ItemId FROM tblItem WHERE Code = @code', { code: item.ItemCode });
                    if (items.length > 0) {
                        await db_1.db.executeCmd(`
              UPDATE tblSalesOrderDetail 
              SET ShippedQty = ShippedQty + @qty 
              WHERE SOId = @soId AND ItemId = @itemId
            `, { qty: item.Qty, soId, itemId: items[0].ItemId });
                    }
                }
                syncedCount++;
            }
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status)
        VALUES ('SALES_INVOICE_SYNC', 'INBOUND', '/sync/sales-invoices', @req, @res, 'SUCCESS')
      `, { req: JSON.stringify(mockSalesInvoices), res: JSON.stringify({ message: "Sales Invoices synced successfully", syncedCount }) });
            return res.json({ message: 'Sales Invoices synced successfully', count: syncedCount });
        }
        catch (err) {
            await db_1.db.executeCmd(`
        INSERT INTO tblApiLog (SyncType, Direction, Endpoint, RequestPayload, ResponsePayload, Status, ErrorMessage)
        VALUES ('SALES_INVOICE_SYNC', 'INBOUND', '/sync/sales-invoices', '{}', '', 'ERROR', @err)
      `, { err: err.message });
            return res.status(500).json({ message: 'Sales Invoice Sync failed', error: err.message });
        }
    }
    // Trigger retry for failed API logging
    static async retryLog(req, res) {
        const { logId } = req.params;
        try {
            const logs = await db_1.db.query('SELECT * FROM tblApiLog WHERE ApiLogId = @logId', { logId });
            if (logs.length === 0)
                return res.status(404).json({ message: 'Log not found' });
            const logObj = logs[0];
            // Execute based on sync type
            const dummyReq = null;
            if (logObj.SyncType === 'SUPPLIER_SYNC') {
                await SyncController.syncSuppliers(dummyReq, res);
            }
            else if (logObj.SyncType === 'CUSTOMER_SYNC') {
                await SyncController.syncCustomers(dummyReq, res);
            }
            else if (logObj.SyncType === 'ITEM_SYNC') {
                await SyncController.syncItems(dummyReq, res);
            }
            else if (logObj.SyncType === 'PO_SYNC') {
                await SyncController.syncPurchaseOrders(dummyReq, res);
            }
            else if (logObj.SyncType === 'SO_SYNC') {
                await SyncController.syncSalesOrders(dummyReq, res);
            }
            else if (logObj.SyncType === 'PURCHASE_INVOICE_SYNC') {
                await SyncController.syncPurchaseInvoices(dummyReq, res);
            }
            else if (logObj.SyncType === 'SALES_INVOICE_SYNC') {
                await SyncController.syncSalesInvoices(dummyReq, res);
            }
            else {
                // Fallback simulation
                await db_1.db.executeCmd(`
          UPDATE tblApiLog SET Status = 'SUCCESS', ErrorMessage = NULL WHERE ApiLogId = @logId
        `, { logId });
                return res.json({ message: `Successfully retried sync for action ${logObj.SyncType}` });
            }
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
}
exports.SyncController = SyncController;
