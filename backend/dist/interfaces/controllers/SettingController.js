"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SettingController = void 0;
const db_1 = require("../../config/db");
class SettingController {
    // ==========================================
    // FEATURE CONFIGURATION CRUD
    // ==========================================
    static async getFeatures(req, res) {
        try {
            const rows = await db_1.db.query('SELECT * FROM tblFeatureConfig ORDER BY Category, FeatureCode');
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: 'Failed to retrieve feature config', error: err.message });
        }
    }
    static async updateFeatures(req, res) {
        const { features } = req.body; // Array of { FeatureCode, IsEnabled }
        const userId = req.user?.userId || 1;
        if (!features || !Array.isArray(features)) {
            return res.status(400).json({ message: 'Invalid features payload. Must be an array.' });
        }
        try {
            for (const item of features) {
                await db_1.db.executeCmd(`
          UPDATE tblFeatureConfig 
          SET IsEnabled = @isEnabled, UpdatedBy = @userId 
          WHERE FeatureCode = @featureCode
        `, {
                    isEnabled: item.IsEnabled ? 1 : 0,
                    featureCode: item.FeatureCode,
                    userId
                });
            }
            return res.json({ message: 'Features updated successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: 'Failed to update features', error: err.message });
        }
    }
    // ==========================================
    // USER DEFINED SETTINGS CRUD
    // ==========================================
    static async getSettings(req, res) {
        try {
            const rows = await db_1.db.query('SELECT * FROM tblUserSetting ORDER BY SettingKey');
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: 'Failed to retrieve settings', error: err.message });
        }
    }
    static async updateSettings(req, res) {
        const { settings } = req.body;
        if (!settings) {
            return res.status(400).json({ message: 'Invalid settings payload.' });
        }
        try {
            if (Array.isArray(settings)) {
                for (const item of settings) {
                    const key = item.key || item.SettingKey;
                    const value = item.value || item.SettingValue;
                    if (key) {
                        await db_1.db.executeCmd(`
              UPDATE tblUserSetting 
              SET SettingValue = @value 
              WHERE SettingKey = @key
            `, { value: value !== undefined && value !== null ? String(value) : '', key });
                    }
                }
            }
            else if (typeof settings === 'object') {
                for (const key in settings) {
                    await db_1.db.executeCmd(`
            UPDATE tblUserSetting 
            SET SettingValue = @value 
            WHERE SettingKey = @key
          `, { value: String(settings[key]), key });
                }
            }
            else {
                return res.status(400).json({ message: 'Invalid settings format.' });
            }
            return res.json({ message: 'Settings updated successfully' });
        }
        catch (err) {
            return res.status(500).json({ message: 'Failed to update settings', error: err.message });
        }
    }
    // ==========================================
    // PERMISSION MATRIX CRUD
    // ==========================================
    static async getPermissions(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT pm.*, r.RoleName 
        FROM tblPermissionMatrix pm
        INNER JOIN tblRole r ON pm.RoleId = r.RoleId
        ORDER BY pm.RoleId, pm.ResourceName
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: 'Failed to retrieve permissions', error: err.message });
        }
    }
    static async updatePermissions(req, res) {
        const { permissions } = req.body; // Array of { RoleId, ResourceName, CanRead, CanCreate, CanUpdate, CanDelete }
        if (!permissions || !Array.isArray(permissions)) {
            return res.status(400).json({ message: 'Invalid permissions payload. Must be an array.' });
        }
        try {
            const engine = db_1.db.getEngine();
            for (const item of permissions) {
                if (engine === 'MARIADB') {
                    await db_1.db.executeCmd(`
            INSERT INTO tblPermissionMatrix (RoleId, ResourceName, CanRead, CanCreate, CanUpdate, CanDelete)
            VALUES (@roleId, @resourceName, @canRead, @canCreate, @canUpdate, @canDelete)
            ON DUPLICATE KEY UPDATE 
              CanRead = @canRead, 
              CanCreate = @canCreate, 
              CanUpdate = @canUpdate, 
              CanDelete = @canDelete
          `, {
                        roleId: item.RoleId,
                        resourceName: item.ResourceName,
                        canRead: item.CanRead ? 1 : 0,
                        canCreate: item.CanCreate ? 1 : 0,
                        canUpdate: item.CanUpdate ? 1 : 0,
                        canDelete: item.CanDelete ? 1 : 0
                    });
                }
                else if (engine === 'SQLITE') {
                    await db_1.db.executeCmd(`
            INSERT INTO tblPermissionMatrix (RoleId, ResourceName, CanRead, CanCreate, CanUpdate, CanDelete)
            VALUES (@roleId, @resourceName, @canRead, @canCreate, @canUpdate, @canDelete)
            ON CONFLICT (RoleId, ResourceName) DO UPDATE SET 
              CanRead = excluded.CanRead, 
              CanCreate = excluded.CanCreate, 
              CanUpdate = excluded.CanUpdate, 
              CanDelete = excluded.CanDelete
          `, {
                        roleId: item.RoleId,
                        resourceName: item.ResourceName,
                        canRead: item.CanRead ? 1 : 0,
                        canCreate: item.CanCreate ? 1 : 0,
                        canUpdate: item.CanUpdate ? 1 : 0,
                        canDelete: item.CanDelete ? 1 : 0
                    });
                }
                else {
                    // MSSQL
                    const exists = await db_1.db.query(`
            SELECT 1 FROM tblPermissionMatrix WHERE RoleId = @roleId AND ResourceName = @resourceName
          `, { roleId: item.RoleId, resourceName: item.ResourceName });
                    if (exists.length > 0) {
                        await db_1.db.executeCmd(`
              UPDATE tblPermissionMatrix 
              SET CanRead = @canRead, CanCreate = @canCreate, CanUpdate = @canUpdate, CanDelete = @canDelete
              WHERE RoleId = @roleId AND ResourceName = @resourceName
            `, {
                            roleId: item.RoleId,
                            resourceName: item.ResourceName,
                            canRead: item.CanRead ? 1 : 0,
                            canCreate: item.CanCreate ? 1 : 0,
                            canUpdate: item.CanUpdate ? 1 : 0,
                            canDelete: item.CanDelete ? 1 : 0
                        });
                    }
                    else {
                        await db_1.db.executeCmd(`
              INSERT INTO tblPermissionMatrix (RoleId, ResourceName, CanRead, CanCreate, CanUpdate, CanDelete)
              VALUES (@roleId, @resourceName, @canRead, @canCreate, @canUpdate, @canDelete)
            `, {
                            roleId: item.RoleId,
                            resourceName: item.ResourceName,
                            canRead: item.CanRead ? 1 : 0,
                            canCreate: item.CanCreate ? 1 : 0,
                            canUpdate: item.CanUpdate ? 1 : 0,
                            canDelete: item.CanDelete ? 1 : 0
                        });
                    }
                }
            }
            return res.json({ message: 'Permissions matrix updated successfully' });
        }
        catch (err) {
            console.error('Failed to update permissions:', err);
            return res.status(500).json({ message: 'Failed to update permissions matrix', error: err.message });
        }
    }
    // ==========================================
    // SECURITY AUDIT LOGS & LOGIN HISTORY
    // ==========================================
    static async getLoginHistory(req, res) {
        try {
            const rows = await db_1.db.query(`
        SELECT lh.*, u.FullName, u.Username
        FROM tblLoginHistory lh
        LEFT JOIN tblUser u ON lh.UserId = u.UserId
        ORDER BY lh.LoginLogId DESC
        LIMIT 100
      `);
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: 'Failed to retrieve login history', error: err.message });
        }
    }
}
exports.SettingController = SettingController;
