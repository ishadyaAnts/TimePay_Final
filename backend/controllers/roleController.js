const User = require('../models/User');
const Employee = require('../models/Employee');
const Branch = require('../models/Branch');
const parseEmployeeInput = require('../utils/parseEmployeeInput');
const { formatUser, VALID_ROLES } = require('../utils/formatUser');

const buildUserResponse = async (userId) => {
  const user = await User.findById(userId);
  if (!user) return null;
  return formatUser(user);
};

exports.getAllUsers = async (req, res) => {
  try {
    const users = await User.findAll();
    const formattedUsers = await Promise.all(users.map((user) => formatUser(user)));
    res.json({ success: true, data: formattedUsers });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.createUser = async (req, res) => {
  try {
    const { email, password, role, employeeData } = req.body;

    const existingUser = await User.findByEmail(email);
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    if (role && !VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    let defaultBranch = await Branch.findByCode('HQ');
    if (!defaultBranch) {
      defaultBranch = await Branch.create({
        name: 'Head Office',
        code: 'HQ',
        address_city: 'Colombo',
        address_country: 'Sri Lanka',
        is_active: true
      });
    }

    const employeeCount = await Employee.count();
    const employeeId = `EMP${String(employeeCount + 1).padStart(5, '0')}`;

    const flatEmployeeData = parseEmployeeInput(employeeData || {});
    const employee = await Employee.create({
      ...flatEmployeeData,
      employee_id: employeeId,
      branch_id: flatEmployeeData.branch_id || defaultBranch.id,
      joining_date: flatEmployeeData.joining_date || new Date().toISOString().split('T')[0],
      employment_type: flatEmployeeData.employment_type || 'full-time',
      status: flatEmployeeData.status || 'active',
      currency: flatEmployeeData.currency || 'LKR',
      pay_frequency: flatEmployeeData.pay_frequency || 'monthly'
    });

    const user = await User.create({
      email,
      password,
      role: role || 'employee',
      employee_id: employee.id
    });

    await Employee.update(employee.id, { user_id: user.id });

    res.status(201).json({ success: true, data: await buildUserResponse(user.id) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updateUser = async (req, res) => {
  try {
    const { email, role, isActive, employeeData } = req.body;

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (email && email !== user.email) {
      const existingUser = await User.findByEmail(email);
      if (existingUser && existingUser.id !== parseInt(req.params.id, 10)) {
        return res.status(400).json({ error: 'Email already in use' });
      }
    }

    if (role && !VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    const updateData = {};
    if (email) updateData.email = email;
    if (role) updateData.role = role;
    if (isActive !== undefined) updateData.is_active = isActive;

    await User.update(req.params.id, updateData);

    if (employeeData && user.employee_id) {
      const flatEmployeeData = parseEmployeeInput(employeeData);
      await Employee.update(user.employee_id, flatEmployeeData);
    }

    res.json({ success: true, data: await buildUserResponse(req.params.id) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (parseInt(req.params.id, 10) === req.user.userId) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }

    if (user.employee_id) {
      await Employee.delete(user.employee_id);
    }

    await User.delete(req.params.id);

    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.activateUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    await User.update(req.params.id, { is_active: true });

    if (user.employee_id) {
      await Employee.update(user.employee_id, { status: 'active' });
    }

    res.json({ success: true, data: await buildUserResponse(req.params.id) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.deactivateUser = async (req, res) => {
  try {
    if (parseInt(req.params.id, 10) === req.user.userId) {
      return res.status(400).json({ error: 'You cannot deactivate your own account' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    await User.update(req.params.id, { is_active: false });

    if (user.employee_id) {
      await Employee.update(user.employee_id, { status: 'inactive' });
    }

    res.json({ success: true, data: await buildUserResponse(req.params.id) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;

    if (!VALID_ROLES.includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    if (parseInt(req.params.id, 10) === req.user.userId) {
      return res.status(400).json({ error: 'You cannot change your own role' });
    }

    const updatedUser = await User.update(req.params.id, { role });

    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ success: true, data: await buildUserResponse(req.params.id) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
