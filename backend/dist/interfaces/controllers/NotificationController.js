"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationController = void 0;
const db_1 = require("../../config/db");
class NotificationController {
    // Get notifications for current logged in user and broadcast notices
    static async getNotifications(req, res) {
        const userId = req.user?.userId || 1;
        try {
            const rows = await db_1.db.query(`
        SELECT * FROM tblNotification 
        WHERE UserId = @userId OR UserId IS NULL 
        ORDER BY NotificationId DESC 
        LIMIT 50
      `, { userId });
            return res.json(rows);
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // Mark a specific notification as read
    static async markAsRead(req, res) {
        const { id } = req.params;
        try {
            await db_1.db.executeCmd(`
        UPDATE tblNotification SET IsRead = 1 WHERE NotificationId = @id
      `, { id });
            return res.json({ message: 'Notification marked as read' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
    // Mark all notifications as read for the current user
    static async markAllRead(req, res) {
        const userId = req.user?.userId || 1;
        try {
            await db_1.db.executeCmd(`
        UPDATE tblNotification SET IsRead = 1 WHERE UserId = @userId OR UserId IS NULL
      `, { userId });
            return res.json({ message: 'All notifications marked as read' });
        }
        catch (err) {
            return res.status(500).json({ message: err.message });
        }
    }
}
exports.NotificationController = NotificationController;
