const pool = require('../config/database');

class LeaveDocument {
  static async create({ leave_id, name, url }) {
    const [result] = await pool.query(
      'INSERT INTO leave_documents (leave_id, name, url) VALUES (?, ?, ?)',
      [leave_id, name, url]
    );
    const [rows] = await pool.query('SELECT * FROM leave_documents WHERE id = ?', [result.insertId]);
    return rows[0];
  }

  static async findByLeaveId(leaveId) {
    const [rows] = await pool.query('SELECT * FROM leave_documents WHERE leave_id = ?', [leaveId]);
    return rows;
  }
}

module.exports = LeaveDocument;
