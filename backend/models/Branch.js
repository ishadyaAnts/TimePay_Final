const pool = require('../config/database');

class Branch {
  static async create(branchData) {
    const {
      name, code, address_street, address_city, address_state, address_country, address_zip_code,
      phone, email, manager_id, departments, is_active, opening_time, closing_time, working_days
    } = branchData;

    const [result] = await pool.query(
      `INSERT INTO branches (
        name, code, address_street, address_city, address_state, address_country, address_zip_code,
        phone, email, manager_id, departments, is_active, opening_time, closing_time, working_days
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name, code.toUpperCase().trim(), address_street, address_city, address_state, address_country, address_zip_code,
        phone, email, manager_id, JSON.stringify(departments || []), is_active !== undefined ? is_active : true,
        opening_time, closing_time, JSON.stringify(working_days || [])
      ]
    );

    return this.findById(result.insertId);
  }

  static async findById(id) {
    const [rows] = await pool.query('SELECT * FROM branches WHERE id = ?', [id]);
    const branch = rows[0] || null;
    if (branch && branch.departments) {
      try {
        branch.departments = JSON.parse(branch.departments);
      } catch (e) {
        branch.departments = [];
      }
    }
    if (branch && branch.working_days) {
      try {
        branch.working_days = JSON.parse(branch.working_days);
      } catch (e) {
        branch.working_days = [];
      }
    }
    return branch;
  }

  static async findByCode(code) {
    const [rows] = await pool.query('SELECT * FROM branches WHERE code = ?', [code.toUpperCase()]);
    const branch = rows[0] || null;
    if (branch && branch.departments) {
      try {
        branch.departments = JSON.parse(branch.departments);
      } catch (e) {
        branch.departments = [];
      }
    }
    if (branch && branch.working_days) {
      try {
        branch.working_days = JSON.parse(branch.working_days);
      } catch (e) {
        branch.working_days = [];
      }
    }
    return branch;
  }

  static async findAll(filters = {}) {
    let query = 'SELECT * FROM branches WHERE 1=1';
    const params = [];

    if (filters.is_active !== undefined) {
      query += ' AND is_active = ?';
      params.push(filters.is_active);
    }

    if (filters.manager_id) {
      query += ' AND manager_id = ?';
      params.push(filters.manager_id);
    }

    query += ' ORDER BY created_at DESC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(filters.limit);
    }

    const [rows] = await pool.query(query, params);
    return rows.map(row => {
      if (row.departments) {
        try {
          row.departments = JSON.parse(row.departments);
        } catch (e) {
          row.departments = [];
        }
      }
      if (row.working_days) {
        try {
          row.working_days = JSON.parse(row.working_days);
        } catch (e) {
          row.working_days = [];
        }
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

    if (updateData.code) {
      updates.push('code = ?');
      params.push(updateData.code.toUpperCase().trim());
    }

    if (updateData.address_street !== undefined) {
      updates.push('address_street = ?');
      params.push(updateData.address_street);
    }

    if (updateData.address_city !== undefined) {
      updates.push('address_city = ?');
      params.push(updateData.address_city);
    }

    if (updateData.address_state !== undefined) {
      updates.push('address_state = ?');
      params.push(updateData.address_state);
    }

    if (updateData.address_country !== undefined) {
      updates.push('address_country = ?');
      params.push(updateData.address_country);
    }

    if (updateData.address_zip_code !== undefined) {
      updates.push('address_zip_code = ?');
      params.push(updateData.address_zip_code);
    }

    if (updateData.phone !== undefined) {
      updates.push('phone = ?');
      params.push(updateData.phone);
    }

    if (updateData.email !== undefined) {
      updates.push('email = ?');
      params.push(updateData.email);
    }

    if (updateData.manager_id !== undefined) {
      updates.push('manager_id = ?');
      params.push(updateData.manager_id);
    }

    if (updateData.departments !== undefined) {
      updates.push('departments = ?');
      params.push(JSON.stringify(updateData.departments));
    }

    if (updateData.is_active !== undefined) {
      updates.push('is_active = ?');
      params.push(updateData.is_active);
    }

    if (updateData.opening_time !== undefined) {
      updates.push('opening_time = ?');
      params.push(updateData.opening_time);
    }

    if (updateData.closing_time !== undefined) {
      updates.push('closing_time = ?');
      params.push(updateData.closing_time);
    }

    if (updateData.working_days !== undefined) {
      updates.push('working_days = ?');
      params.push(JSON.stringify(updateData.working_days));
    }

    if (updates.length === 0) return null;

    params.push(id);
    await pool.query(`UPDATE branches SET ${updates.join(', ')} WHERE id = ?`, params);

    return this.findById(id);
  }

  static async delete(id) {
    const [result] = await pool.query('DELETE FROM branches WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async count(filters = {}) {
    let query = 'SELECT COUNT(*) as count FROM branches WHERE 1=1';
    const params = [];

    if (filters.is_active !== undefined) {
      query += ' AND is_active = ?';
      params.push(filters.is_active);
    }

    const [rows] = await pool.query(query, params);
    return rows[0].count;
  }
}

module.exports = Branch;