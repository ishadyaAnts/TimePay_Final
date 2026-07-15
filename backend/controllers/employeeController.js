const Employee = require('../models/Employee');
const User = require('../models/User');
const formatEmployee = require('../utils/formatEmployee');
const parseEmployeeInput = require('../utils/parseEmployeeInput');

const enrichEmployee = async (employeeRow) => {
  const formatted = formatEmployee(employeeRow);
  if (employeeRow.user_id) {
    const userRow = await User.findById(employeeRow.user_id);
    if (userRow) {
      formatted.user = {
        id: userRow.id,
        email: userRow.email,
        role: userRow.role,
        isActive: Boolean(userRow.is_active),
        lastLogin: userRow.last_login
      };
      if (!userRow.is_active) {
        formatted.employmentInfo.status = 'inactive';
      }
    }
  }
  if (employeeRow.manager_id) {
    const manager = await Employee.findById(employeeRow.manager_id);
    if (manager) {
      formatted.employmentInfo.manager = formatEmployee(manager);
    }
  }
  return formatted;
};

exports.getAllEmployees = async (req, res) => {
  try {
    const { department, status, search } = req.query;
    
    const filters = {};
    
    if (department) filters.department = department;
    if (status) filters.status = status;

    const employees = await Employee.findAll(filters);

    // Filter by search term if provided
    let filteredEmployees = employees;
    if (search) {
      const searchLower = search.toLowerCase();
      filteredEmployees = employees.filter(emp => 
        emp.first_name?.toLowerCase().includes(searchLower) ||
        emp.last_name?.toLowerCase().includes(searchLower) ||
        emp.employee_id?.toLowerCase().includes(searchLower)
      );
    }

    const formattedEmployees = [];
    for (const employee of filteredEmployees) {
      formattedEmployees.push(await enrichEmployee(employee));
    }

    res.json(formattedEmployees);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getEmployee = async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    res.json(await enrichEmployee(employee));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getMyProfile = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];

    if (!employee) {
      return res.status(404).json({ error: 'Employee profile not found' });
    }

    res.json({ success: true, data: await enrichEmployee(employee) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.createEmployee = async (req, res) => {
  try {
    const { email, password, role, personalInfo, employmentInfo, compensation, ...rest } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const existingUser = await User.findByEmail(email);
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    const flatEmployeeData = parseEmployeeInput({ personalInfo, employmentInfo, compensation, ...rest });

    if (!flatEmployeeData.first_name || !flatEmployeeData.last_name) {
      return res.status(400).json({ error: 'First name and last name are required' });
    }

    if (!flatEmployeeData.branch_id) {
      return res.status(400).json({ error: 'Branch is required' });
    }

    const employeeCount = await Employee.count();
    const employeeId = `EMP${String(employeeCount + 1).padStart(5, '0')}`;

    const employee = await Employee.create({
      ...flatEmployeeData,
      employee_id: employeeId,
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

    const created = await Employee.findById(employee.id);
    res.status(201).json({ success: true, data: await enrichEmployee(created) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updateMyProfile = async (req, res) => {
  try {
    const employees = await Employee.findAll({ user_id: req.user.userId });
    const employee = employees[0];

    if (!employee) {
      return res.status(404).json({ error: 'Employee profile not found' });
    }

    const flatUpdate = parseEmployeeInput(req.body);
    const allowedFields = [
      'first_name', 'last_name', 'phone', 'date_of_birth', 'gender', 'marital_status', 'nationality',
      'address_street', 'address_city', 'address_state', 'address_country', 'address_zip_code'
    ];
    const safeUpdate = {};
    allowedFields.forEach((field) => {
      if (flatUpdate[field] !== undefined) safeUpdate[field] = flatUpdate[field];
    });

    const updated = await Employee.update(employee.id, safeUpdate);

    res.json({ success: true, data: await enrichEmployee(updated) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updateEmployee = async (req, res) => {
  try {
    const { email, role, ...updateData } = req.body;
    const flatUpdate = parseEmployeeInput(updateData);

    const employee = await Employee.update(req.params.id, flatUpdate);

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    if (flatUpdate.status !== undefined && employee.user_id) {
      await User.update(employee.user_id, {
        is_active: flatUpdate.status === 'active'
      });
    }

    if (email || role) {
      const user = await User.findById(employee.user_id);
      if (user) {
        const userData = {};
        if (email) userData.email = email;
        if (role) userData.role = role;
        await User.update(user.id, userData);
        const updatedUser = await User.findById(user.id);
        const { password, ...safeUser } = updatedUser;
        employee.user = safeUser;
      }
    }

    const refreshed = await Employee.findById(req.params.id);
    res.json(await enrichEmployee(refreshed));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.deleteEmployee = async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id);
    
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    if (employee.user_id) {
      await User.delete(employee.user_id);
    }

    await Employee.delete(req.params.id);

    res.json({ message: 'Employee deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.updateStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const employee = await Employee.update(req.params.id, { status });

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    res.json(employee);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.uploadDocument = async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Note: Documents are stored in a separate table in MySQL
    // This would need to be implemented with the employee_documents table
    // For now, we'll return a message indicating this needs to be implemented
    res.json({ message: 'Document upload needs to be implemented with employee_documents table' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getDocuments = async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Note: Documents are stored in a separate table in MySQL
    // This would need to be implemented with the employee_documents table
    res.json([]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};