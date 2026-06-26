"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BarcodeTemplateController = void 0;
const db_1 = require("../../config/db");
class BarcodeTemplateController {
    static async getTemplates(req, res) {
        try {
            const rows = await db_1.db.query('SELECT * FROM tblBarcodeTemplate ORDER BY Name');
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: 'Failed to retrieve barcode templates', error: err.message });
        }
    }
    static async getTemplateById(req, res) {
        const { id } = req.params;
        try {
            const rows = await db_1.db.query('SELECT * FROM tblBarcodeTemplate WHERE TemplateId = @id', { id });
            if (rows.length === 0) {
                return res.status(404).json({ message: 'Template not found' });
            }
            return res.json(rows[0]);
        }
        catch (err) {
            return res.status(500).json({ message: 'Failed to retrieve template', error: err.message });
        }
    }
    static async createTemplate(req, res) {
        const { name, isDefault, pageSize, labelWidth, labelHeight, marginLeft, marginTop, rowsPerPage, colsPerPage, gapX, gapY, orientation, barcodeType, barcodePosition, textPosition, fontSize, fontStyle, alignment, printItemName, printItemCode, printSKU, printBarcodeNumber, printBatchNumber, printSerialNumber, printMRP, printSalePrice, printMfgDate, printExpiryDate, printCompanyName, companyName } = req.body;
        if (!name) {
            return res.status(400).json({ message: 'Template Name is required' });
        }
        try {
            // If setting as default, clear other default templates first
            if (isDefault) {
                await db_1.db.executeCmd('UPDATE tblBarcodeTemplate SET IsDefault = 0');
            }
            const result = await db_1.db.executeCmd(`
        INSERT INTO tblBarcodeTemplate (
          Name, IsDefault, PageSize, LabelWidth, LabelHeight, MarginLeft, MarginTop, 
          RowsPerPage, ColsPerPage, GapX, GapY, Orientation, BarcodeType, BarcodePosition, 
          TextPosition, FontSize, FontStyle, Alignment, PrintItemName, PrintItemCode, 
          PrintSKU, PrintBarcodeNumber, PrintBatchNumber, PrintSerialNumber, PrintMRP, 
          PrintSalePrice, PrintMfgDate, PrintExpiryDate, PrintCompanyName, CompanyName
        ) VALUES (
          @name, @isDefault, @pageSize, @labelWidth, @labelHeight, @marginLeft, @marginTop, 
          @rowsPerPage, @colsPerPage, @gapX, @gapY, @orientation, @barcodeType, @barcodePosition, 
          @textPosition, @fontSize, @fontStyle, @alignment, @printItemName, @printItemCode, 
          @printSKU, @printBarcodeNumber, @printBatchNumber, @printSerialNumber, @printMRP, 
          @printSalePrice, @printMfgDate, @printExpiryDate, @printCompanyName, @companyName
        )
      `, {
                name,
                isDefault: isDefault ? 1 : 0,
                pageSize: pageSize || 'CUSTOM',
                labelWidth: labelWidth || 50.0,
                labelHeight: labelHeight || 30.0,
                marginLeft: marginLeft || 2.0,
                marginTop: marginTop || 2.0,
                rowsPerPage: rowsPerPage || 1,
                colsPerPage: colsPerPage || 1,
                gapX: gapX || 1.0,
                gapY: gapY || 1.0,
                orientation: orientation || 'PORTRAIT',
                barcodeType: barcodeType || 'CODE39',
                barcodePosition: barcodePosition || 'CENTER',
                textPosition: textPosition || 'BOTTOM',
                fontSize: fontSize || 10,
                fontStyle: fontStyle || 'normal',
                alignment: alignment || 'center',
                printItemName: printItemName ? 1 : 0,
                printItemCode: printItemCode ? 1 : 0,
                printSKU: printSKU ? 1 : 0,
                printBarcodeNumber: printBarcodeNumber ? 1 : 0,
                printBatchNumber: printBatchNumber ? 1 : 0,
                printSerialNumber: printSerialNumber ? 1 : 0,
                printMRP: printMRP ? 1 : 0,
                printSalePrice: printSalePrice ? 1 : 0,
                printMfgDate: printMfgDate ? 1 : 0,
                printExpiryDate: printExpiryDate ? 1 : 0,
                printCompanyName: printCompanyName ? 1 : 0,
                companyName: companyName || 'BusyWMS Enterprise'
            });
            return res.status(201).json({ message: 'Barcode template created successfully', lastID: result.lastID });
        }
        catch (err) {
            console.error('Failed to create template:', err);
            return res.status(500).json({ message: err.message });
        }
    }
    static async updateTemplate(req, res) {
        const { id } = req.params;
        const { name, isDefault, pageSize, labelWidth, labelHeight, marginLeft, marginTop, rowsPerPage, colsPerPage, gapX, gapY, orientation, barcodeType, barcodePosition, textPosition, fontSize, fontStyle, alignment, printItemName, printItemCode, printSKU, printBarcodeNumber, printBatchNumber, printSerialNumber, printMRP, printSalePrice, printMfgDate, printExpiryDate, printCompanyName, companyName } = req.body;
        if (!name) {
            return res.status(400).json({ message: 'Template Name is required' });
        }
        try {
            if (isDefault) {
                await db_1.db.executeCmd('UPDATE tblBarcodeTemplate SET IsDefault = 0');
            }
            await db_1.db.executeCmd(`
        UPDATE tblBarcodeTemplate SET
          Name = @name,
          IsDefault = @isDefault,
          PageSize = @pageSize,
          LabelWidth = @labelWidth,
          LabelHeight = @labelHeight,
          MarginLeft = @marginLeft,
          MarginTop = @marginTop,
          RowsPerPage = @rowsPerPage,
          ColsPerPage = @colsPerPage,
          GapX = @gapX,
          GapY = @gapY,
          Orientation = @orientation,
          BarcodeType = @barcodeType,
          BarcodePosition = @barcodePosition,
          TextPosition = @textPosition,
          FontSize = @fontSize,
          FontStyle = @fontStyle,
          Alignment = @alignment,
          PrintItemName = @printItemName,
          PrintItemCode = @printItemCode,
          PrintSKU = @printSKU,
          PrintBarcodeNumber = @printBarcodeNumber,
          PrintBatchNumber = @printBatchNumber,
          PrintSerialNumber = @printSerialNumber,
          PrintMRP = @printMRP,
          PrintSalePrice = @printSalePrice,
          PrintMfgDate = @printMfgDate,
          PrintExpiryDate = @printExpiryDate,
          PrintCompanyName = @printCompanyName,
          CompanyName = @companyName
        WHERE TemplateId = @id
      `, {
                id,
                name,
                isDefault: isDefault ? 1 : 0,
                pageSize: pageSize || 'CUSTOM',
                labelWidth: labelWidth || 50.0,
                labelHeight: labelHeight || 30.0,
                marginLeft: marginLeft || 2.0,
                marginTop: marginTop || 2.0,
                rowsPerPage: rowsPerPage || 1,
                colsPerPage: colsPerPage || 1,
                gapX: gapX || 1.0,
                gapY: gapY || 1.0,
                orientation: orientation || 'PORTRAIT',
                barcodeType: barcodeType || 'CODE39',
                barcodePosition: barcodePosition || 'CENTER',
                textPosition: textPosition || 'BOTTOM',
                fontSize: fontSize || 10,
                fontStyle: fontStyle || 'normal',
                alignment: alignment || 'center',
                printItemName: printItemName ? 1 : 0,
                printItemCode: printItemCode ? 1 : 0,
                printSKU: printSKU ? 1 : 0,
                printBarcodeNumber: printBarcodeNumber ? 1 : 0,
                printBatchNumber: printBatchNumber ? 1 : 0,
                printSerialNumber: printSerialNumber ? 1 : 0,
                printMRP: printMRP ? 1 : 0,
                printSalePrice: printSalePrice ? 1 : 0,
                printMfgDate: printMfgDate ? 1 : 0,
                printExpiryDate: printExpiryDate ? 1 : 0,
                printCompanyName: printCompanyName ? 1 : 0,
                companyName: companyName || 'BusyWMS Enterprise'
            });
            return res.json({ message: 'Barcode template updated successfully' });
        }
        catch (err) {
            console.error('Failed to update template:', err);
            return res.status(500).json({ message: err.message });
        }
    }
    static async deleteTemplate(req, res) {
        const { id } = req.params;
        try {
            await db_1.db.executeCmd('DELETE FROM tblBarcodeTemplate WHERE TemplateId = @id', { id });
            return res.json({ message: 'Barcode template deleted successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: 'Failed to delete barcode template', error: err.message });
        }
    }
    static async setDefaultTemplate(req, res) {
        const { id } = req.params;
        try {
            await db_1.db.executeCmd('UPDATE tblBarcodeTemplate SET IsDefault = 0');
            await db_1.db.executeCmd('UPDATE tblBarcodeTemplate SET IsDefault = 1 WHERE TemplateId = @id', { id });
            return res.json({ message: 'Default template updated successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: 'Failed to set default template', error: err.message });
        }
    }
}
exports.BarcodeTemplateController = BarcodeTemplateController;
