const pool = require('../config/database');
const bcrypt = require('bcryptjs');

class User {
  static async create(userData) {
    const { email, password, role, employee_id } = userData;
    
    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    
    const [result] = await pool.query(
      `INSERT INTO users (email, password, role, employee_id) VALUES (?, ?, ?, ?)`,
      [email.toLowerCase().trim(), hashedPassword, role || 'employee', employee_id || null]
    );
    
    return this.findById(result.insertId);
  }

  static async findById(id) {
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [id]);
    return rows[0] || null;
  }

  static async findByEmail(email) {
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email.toLowerCase().trim()]);
    return rows[0] || null;
  }

  static async findAll(filters = {}) {
    let query = 'SELECT * FROM users WHERE 1=1';
    const params = [];
    
    if (filters.role) {
      query += ' AND role = ?';
      params.push(filters.role);
    }
    
    if (filters.is_active !== undefined) {
      query += ' AND is_active = ?';
      params.push(filters.is_active);
    }
    
    if (filters.employee_id) {
      query += ' AND employee_id = ?';
      params.push(filters.employee_id);
    }
    
    query += ' ORDER BY created_at DESC';
    
    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }
    
    const [rows] = await pool.query(query, params);
    return rows;
  }

  static async update(id, updateData) {
    const updates = [];
    const params = [];
    
    if (updateData.email) {
      updates.push('email = ?');
      params.push(updateData.email.toLowerCase().trim());
    }
    
    if (updateData.password) {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(updateData.password, salt);
      updates.push('password = ?');
      params.push(hashedPassword);
    }
    
    if (updateData.role) {
      updates.push('role = ?');
      params.push(updateData.role);
    }
    
    if (updateData.employee_id !== undefined) {
      updates.push('employee_id = ?');
      params.push(updateData.employee_id);
    }
    
    if (updateData.is_active !== undefined) {
      updates.push('is_active = ?');
      params.push(updateData.is_active);
    }
    
    if (updateData.last_login !== undefined) {
      updates.push('last_login = ?');
      params.push(updateData.last_login);
    }
    
    if (updateData.password_reset_token !== undefined) {
      updates.push('password_reset_token = ?');
      params.push(updateData.password_reset_token);
    }
    
    if (updateData.password_reset_expires !== undefined) {
      updates.push('password_reset_expires = ?');
      params.push(updateData.password_reset_expires);
    }
    
    if (updates.length === 0) return null;
    
    params.push(id);
    await pool.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);
    
    return this.findById(id);
  }

  static async delete(id) {
    const [result] = await pool.query('DELETE FROM users WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async comparePassword(candidatePassword, hashedPassword) {
    return await bcrypt.compare(candidatePassword, hashedPassword);
  }

  static async updateLastLogin(id) {
    await pool.query('UPDATE users SET last_login = NOW() WHERE id = ?', [id]);
  }
}

module.exports = User;