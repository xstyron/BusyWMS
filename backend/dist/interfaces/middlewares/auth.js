"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requirePermission = exports.requireFeature = exports.requireRoles = exports.authenticateJWT = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const db_1 = require("../../config/db");
const JWT_SECRET = process.env.JWT_SECRET || 'busywms-secret-key-12345';
const authenticateJWT = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'Authorization token required' });
    }
    const token = authHeader.split(' ')[1];
    try {
        const decoded = jsonwebtoken_1.default.verify(token, JWT_SECRET);
        req.user = {
            userId: decoded.userId,
            username: decoded.username,
            role: decoded.role,
            roleId: decoded.roleId,
            warehouseId: decoded.warehouseId
        };
        next();
    }
    catch (err) {
        return res.status(403).json({ message: 'Invalid or expired token' });
    }
};
exports.authenticateJWT = authenticateJWT;
const requireRoles = (allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ message: 'Unauthenticated' });
        }
        if (!allowedRoles.includes(req.user.role) && req.user.role !== 'Admin') {
            return res.status(403).json({ message: 'Access denied: Insufficient permissions' });
        }
        next();
    };
};
exports.requireRoles = requireRoles;
// Middleware to check if a feature is enabled in system settings
const requireFeature = (featureCode) => {
    return async (req, res, next) => {
        try {
            const config = await db_1.db.query('SELECT IsEnabled FROM tblFeatureConfig WHERE FeatureCode = @featureCode', { featureCode });
            if (config.length > 0 && config[0].IsEnabled === 0) {
                return res.status(403).json({
                    message: `Feature '${featureCode}' is currently disabled. Admin can enable it in Settings.`
                });
            }
            next();
        }
        catch (err) {
            return res.status(500).json({ message: 'Error checking feature config', error: err.message });
        }
    };
};
exports.requireFeature = requireFeature;
// Middleware to check dynamic RBAC permissions using the matrix table
const requirePermission = (resource, action) => {
    return async (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ message: 'Unauthenticated' });
        }
        if (req.user.role === 'Admin') {
            return next(); // System Admins bypass permission rules
        }
        try {
            let roleId = req.user.roleId;
            if (!roleId) {
                const users = await db_1.db.query('SELECT RoleId FROM tblUser WHERE UserId = @userId', { userId: req.user.userId });
                if (users.length === 0) {
                    return res.status(403).json({ message: 'User role resolution failed' });
                }
                roleId = users[0].RoleId;
                req.user.roleId = roleId; // Cache for downstream
            }
            const colMap = {
                read: 'CanRead',
                create: 'CanCreate',
                update: 'CanUpdate',
                delete: 'CanDelete'
            };
            const colName = colMap[action];
            const perm = await db_1.db.query(`
        SELECT ${colName} AS allowed 
        FROM tblPermissionMatrix 
        WHERE RoleId = @roleId AND ResourceName = @resource
      `, { roleId, resource });
            if (perm.length === 0 || perm[0].allowed === 0) {
                return res.status(403).json({
                    message: `Access denied: You do not have permission to ${action} ${resource}.`
                });
            }
            next();
        }
        catch (err) {
            return res.status(500).json({ message: 'Error checking RBAC permission matrix', error: err.message });
        }
    };
};
exports.requirePermission = requirePermission;
