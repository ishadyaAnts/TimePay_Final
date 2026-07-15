const pool = require('../config/database');

class SalaryConfiguration {
  static async create(configData) {
    const {
      name, position, level, base_salary_min, base_salary_max, allowances, deductions,
      epf_applicable, etf_applicable, overtime_eligible, overtime_rate, is_active
    } = configData;

    const [result] = await pool.query(
      `INSERT INTO salary_configurations (
        name, position, level, base_salary_min, base_salary_max, allowances, deductions,
        epf_applicable, etf_applicable, overtime_eligible, overtime_rate, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name, position, level, base_salary_min, base_salary_max, JSON.stringify(allowances || []), JSON.stringify(deductions || []),
        epf_applicable !== undefined ? epf_applicable : true, etf_applicable !== undefined ? etf_applicable : true,
        overtime_eligible !== undefined ? overtime_eligible : true, overtime_rate || 1.5, is_active !== undefined ? is_active : true
      ]
    );

    return this.findById(result.insertId);
  }

  static async findById(id) {
    const [rows] = await pool.query('SELECT * FROM salary_configurations WHERE id = ?', [id]);
    const config = rows[0] || null;
    if (config) {
      if (config.allowances && typeof config.allowances === 'string') {
        try { config.allowances = JSON.parse(config.allowances); } catch { config.allowances = []; }
      }
      if (config.deductions && typeof config.deductions === 'string') {
        try { config.deductions = JSON.parse(config.deductions); } catch { config.deductions = []; }
      }
    }
    return config;
  }

  static async findAll(filters = {}) {
    let query = 'SELECT * FROM salary_configurations WHERE 1=1';
    const params = [];

    if (filters.position) {
      query += ' AND position = ?';
      params.push(filters.position);
    }

    if (filters.level) {
      query += ' AND level = ?';
      params.push(filters.level);
    }

    if (filters.is_active !== undefined) {
      query += ' AND is_active = ?';
      params.push(filters.is_active);
    }

    query += ' ORDER BY created_at DESC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    const [rows] = await pool.query(query, params);
    return rows.map(row => {
      if (row.allowances && typeof row.allowances === 'string') {
        try { row.allowances = JSON.parse(row.allowances); } catch { row.allowances = []; }
      }
      if (row.deductions && typeof row.deductions === 'string') {
        try { row.deductions = JSON.parse(row.deductions); } catch { row.deductions = []; }
      }
      return row;
    });
  }

  static async update(id, updateData) {
    const updates = [];
    const params = [];

    if (updateData.name) {
      updates.push('name = ?');
      params.push(updateData.name);
    }

    if (updateData.position) {
      updates.push('position = ?');
      params.push(updateData.position);
    }

    if (updateData.level) {
      updates.push('level = ?');
      params.push(updateData.level);
    }

    if (updateData.base_salary_min !== undefined) {
      updates.push('base_salary_min = ?');
      params.push(updateData.base_salary_min);
    }

    if (updateData.base_salary_max !== undefined) {
      updates.push('base_salary_max = ?');
      params.push(updateData.base_salary_max);
    }

    if (updateData.allowances !== undefined) {
      updates.push('allowances = ?');
      params.push(JSON.stringify(updateData.allowances));
    }

    if (updateData.deductions !== undefined) {
      updates.push('deductions = ?');
      params.push(JSON.stringify(updateData.deductions));
    }

    if (updateData.epf_applicable !== undefined) {
      updates.push('epf_applicable = ?');
      params.push(updateData.epf_applicable);
    }

    if (updateData.etf_applicable !== undefined) {
      updates.push('etf_applicable = ?');
      params.push(updateData.etf_applicable);
    }

    if (updateData.overtime_eligible !== undefined) {
      updates.push('overtime_eligible = ?');
      params.push(updateData.overtime_eligible);
    }

    if (updateData.overtime_rate !== undefined) {
      updates.push('overtime_rate = ?');
      params.push(updateData.overtime_rate);
    }

    if (updateData.is_active !== undefined) {
      updates.push('is_active = ?');
      params.push(updateData.is_active);
    }

    if (updates.length === 0) return null;

    params.push(id);
    await pool.query(`UPDATE salary_configurations SET ${updates.join(', ')} WHERE id = ?`, params);

    return this.findById(id);
  }

  static async delete(id) {
    const [result] = await pool.query('DELETE FROM salary_configurations WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async findByPositionAndLevel(position, level) {
    const configs = await this.findAll({ position, level, is_active: true });
    return configs[0] || null;
  }

  static async findByPosition(position) {
    return this.findAll({ position, is_active: true });
  }

  static async getActiveConfigurations() {
    return this.findAll({ is_active: true });
  }
}

module.exports = SalaryConfiguration;