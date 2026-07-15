const pool = require('../config/database');

class LeaveConfiguration {
  static async create(configData) {
    const {
      name, type, max_days_per_year, max_consecutive_days, carry_forward_allowed,
      max_carry_forward_days, requires_approval, minimum_notice_days, document_required,
      allow_half_day, allow_backdating, max_backdating_days, is_paid, applicable_positions,
      applicable_employment_types, description, is_active
    } = configData;

    const [result] = await pool.query(
      `INSERT INTO leave_configurations (
        name, type, max_days_per_year, max_consecutive_days, carry_forward_allowed,
        max_carry_forward_days, requires_approval, minimum_notice_days, document_required,
        allow_half_day, allow_backdating, max_backdating_days, is_paid, applicable_positions,
        applicable_employment_types, description, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name, type, max_days_per_year, max_consecutive_days, carry_forward_allowed || false,
        max_carry_forward_days || 0, requires_approval !== undefined ? requires_approval : true,
        minimum_notice_days || 1, document_required || false, allow_half_day !== undefined ? allow_half_day : true,
        allow_backdating || false, max_backdating_days || 0, is_paid !== undefined ? is_paid : true,
        JSON.stringify(applicable_positions || ['all']), JSON.stringify(applicable_employment_types || ['all']),
        description, is_active !== undefined ? is_active : true
      ]
    );

    return this.findById(result.insertId);
  }

  static async findById(id) {
    const [rows] = await pool.query('SELECT * FROM leave_configurations WHERE id = ?', [id]);
    const config = rows[0] || null;
    if (config) {
      if (config.applicable_positions) config.applicable_positions = JSON.parse(config.applicable_positions);
      if (config.applicable_employment_types) config.applicable_employment_types = JSON.parse(config.applicable_employment_types);
    }
    return config;
  }

  static async findByType(type) {
    const [rows] = await pool.query('SELECT * FROM leave_configurations WHERE type = ? AND is_active = true', [type]);
    const config = rows[0] || null;
    if (config) {
      if (config.applicable_positions) config.applicable_positions = JSON.parse(config.applicable_positions);
      if (config.applicable_employment_types) config.applicable_employment_types = JSON.parse(config.applicable_employment_types);
    }
    return config;
  }

  static async findAll(filters = {}) {
    let query = 'SELECT * FROM leave_configurations WHERE 1=1';
    const params = [];

    if (filters.type) {
      query += ' AND type = ?';
      params.push(filters.type);
    }

    if (filters.is_active !== undefined) {
      query += ' AND is_active = ?';
      params.push(filters.is_active);
    }

    if (filters.is_paid !== undefined) {
      query += ' AND is_paid = ?';
      params.push(filters.is_paid);
    }

    query += ' ORDER BY created_at DESC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    const [rows] = await pool.query(query, params);
    return rows.map(row => {
      if (row.applicable_positions && typeof row.applicable_positions === 'string') {
        try { row.applicable_positions = JSON.parse(row.applicable_positions); } catch { /* keep raw value */ }
      }
      if (row.applicable_employment_types && typeof row.applicable_employment_types === 'string') {
        try { row.applicable_employment_types = JSON.parse(row.applicable_employment_types); } catch { /* keep raw value */ }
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

    if (updateData.type) {
      updates.push('type = ?');
      params.push(updateData.type);
    }

    if (updateData.max_days_per_year !== undefined) {
      updates.push('max_days_per_year = ?');
      params.push(updateData.max_days_per_year);
    }

    if (updateData.max_consecutive_days !== undefined) {
      updates.push('max_consecutive_days = ?');
      params.push(updateData.max_consecutive_days);
    }

    if (updateData.carry_forward_allowed !== undefined) {
      updates.push('carry_forward_allowed = ?');
      params.push(updateData.carry_forward_allowed);
    }

    if (updateData.max_carry_forward_days !== undefined) {
      updates.push('max_carry_forward_days = ?');
      params.push(updateData.max_carry_forward_days);
    }

    if (updateData.requires_approval !== undefined) {
      updates.push('requires_approval = ?');
      params.push(updateData.requires_approval);
    }

    if (updateData.minimum_notice_days !== undefined) {
      updates.push('minimum_notice_days = ?');
      params.push(updateData.minimum_notice_days);
    }

    if (updateData.document_required !== undefined) {
      updates.push('document_required = ?');
      params.push(updateData.document_required);
    }

    if (updateData.allow_half_day !== undefined) {
      updates.push('allow_half_day = ?');
      params.push(updateData.allow_half_day);
    }

    if (updateData.allow_backdating !== undefined) {
      updates.push('allow_backdating = ?');
      params.push(updateData.allow_backdating);
    }

    if (updateData.max_backdating_days !== undefined) {
      updates.push('max_backdating_days = ?');
      params.push(updateData.max_backdating_days);
    }

    if (updateData.is_paid !== undefined) {
      updates.push('is_paid = ?');
      params.push(updateData.is_paid);
    }

    if (updateData.applicable_positions !== undefined) {
      updates.push('applicable_positions = ?');
      params.push(JSON.stringify(updateData.applicable_positions));
    }

    if (updateData.applicable_employment_types !== undefined) {
      updates.push('applicable_employment_types = ?');
      params.push(JSON.stringify(updateData.applicable_employment_types));
    }

    if (updateData.description !== undefined) {
      updates.push('description = ?');
      params.push(updateData.description);
    }

    if (updateData.is_active !== undefined) {
      updates.push('is_active = ?');
      params.push(updateData.is_active);
    }

    if (updates.length === 0) return null;

    params.push(id);
    await pool.query(`UPDATE leave_configurations SET ${updates.join(', ')} WHERE id = ?`, params);

    return this.findById(id);
  }

  static async delete(id) {
    const [result] = await pool.query('DELETE FROM leave_configurations WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async getActiveConfigurations() {
    return this.findAll({ is_active: true });
  }

  static async getConfigurationForEmployee(employeePosition, employmentType) {
    const configs = await this.findAll({ is_active: true });
    return configs.filter(config => {
      const positionsApplicable = config.applicable_positions.includes('all') || config.applicable_positions.includes(employeePosition);
      const typesApplicable = config.applicable_employment_types.includes('all') || config.applicable_employment_types.includes(employmentType);
      return positionsApplicable && typesApplicable;
    });
  }
}

module.exports = LeaveConfiguration;