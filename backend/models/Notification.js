const pool = require('../config/database');

class Notification {
  static async create(notificationData) {
    const {
      recipient_id, sender_id, type, title, message, priority,
      is_read, read_at, related_model, related_id
    } = notificationData;

    const [result] = await pool.query(
      `INSERT INTO notifications (
        recipient_id, sender_id, type, title, message, priority,
        is_read, read_at, related_model, related_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        recipient_id, sender_id, type, title, message, priority || 'medium',
        is_read || false, read_at, related_model, related_id
      ]
    );

    return this.findById(result.insertId);
  }

  static async findById(id) {
    const [rows] = await pool.query('SELECT * FROM notifications WHERE id = ?', [id]);
    return rows[0] || null;
  }

  static async findAll(filters = {}) {
    let query = 'SELECT * FROM notifications WHERE 1=1';
    const params = [];

    if (filters.recipient_id) {
      query += ' AND recipient_id = ?';
      params.push(filters.recipient_id);
    }

    if (filters.sender_id) {
      query += ' AND sender_id = ?';
      params.push(filters.sender_id);
    }

    if (filters.type) {
      query += ' AND type = ?';
      params.push(filters.type);
    }

    if (filters.priority) {
      query += ' AND priority = ?';
      params.push(filters.priority);
    }

    if (filters.is_read !== undefined) {
      query += ' AND is_read = ?';
      params.push(filters.is_read);
    }

    if (filters.related_model && filters.related_id) {
      query += ' AND related_model = ? AND related_id = ?';
      params.push(filters.related_model, filters.related_id);
    }

    query += ' ORDER BY created_at DESC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    if (filters.offset) {
      query += ' OFFSET ?';
      params.push(filters.offset);
    }

    const [rows] = await pool.query(query, params);
    return rows;
  }

  static async update(id, updateData) {
    const updates = [];
    const params = [];

    if (updateData.is_read !== undefined) {
      updates.push('is_read = ?');
      params.push(updateData.is_read);
    }

    if (updateData.read_at !== undefined) {
      updates.push('read_at = ?');
      params.push(updateData.read_at);
    }

    if (updateData.priority) {
      updates.push('priority = ?');
      params.push(updateData.priority);
    }

    if (updates.length === 0) return null;

    params.push(id);
    await pool.query(`UPDATE notifications SET ${updates.join(', ')} WHERE id = ?`, params);

    return this.findById(id);
  }

  static async delete(id) {
    const [result] = await pool.query('DELETE FROM notifications WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async markAsRead(id) {
    return this.update(id, { is_read: true, read_at: new Date() });
  }

  static async markAllAsRead(recipientId) {
    await pool.query(
      'UPDATE notifications SET is_read = true, read_at = NOW() WHERE recipient_id = ? AND is_read = false',
      [recipientId]
    );
  }

  static async getUnreadCount(recipientId) {
    const [rows] = await pool.query(
      'SELECT COUNT(*) as count FROM notifications WHERE recipient_id = ? AND is_read = false',
      [recipientId]
    );
    return rows[0].count;
  }

  static async countByRecipient(recipientId) {
    const [rows] = await pool.query(
      'SELECT COUNT(*) as count FROM notifications WHERE recipient_id = ?',
      [recipientId]
    );
    return rows[0].count;
  }

  static async getRecipientNotifications(recipientId, filters = {}) {
    return this.findAll({ ...filters, recipient_id: recipientId });
  }

  static async getUnreadNotifications(recipientId, limit = 10) {
    return this.findAll({ recipient_id: recipientId, is_read: false, limit });
  }

  static async deleteOldNotifications(daysOld = 30) {
    const [result] = await pool.query(
      'DELETE FROM notifications WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)',
      [daysOld]
    );
    return result.affectedRows;
  }
}

module.exports = Notification;