const Branch = require('../models/Branch');
const Employee = require('../models/Employee');

exports.createBranch = async (req, res) => {
  try {
    const branch = await Branch.create(req.body);
    
    res.status(201).json({
      success: true,
      data: branch,
      message: 'Branch created successfully'
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({
        success: false,
        error: 'Branch code already exists'
      });
    }
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getAllBranches = async (req, res) => {
  try {
    const branches = await Branch.findAll();
    
    // Populate manager data
    for (const branch of branches) {
      if (branch.manager_id) {
        const manager = await Employee.findById(branch.manager_id);
        if (manager) {
          branch.manager = {
            personalInfo: { firstName: manager.first_name, lastName: manager.last_name },
            employmentInfo: { position: manager.position }
          };
        }
      }
    }
    
    branches.sort((a, b) => a.name.localeCompare(b.name));
    
    res.json({
      success: true,
      data: branches
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getBranchById = async (req, res) => {
  try {
    const branch = await Branch.findById(req.params.id);
    
    if (!branch) {
      return res.status(404).json({
        success: false,
        error: 'Branch not found'
      });
    }
    
    // Populate manager data
    if (branch.manager_id) {
      const manager = await Employee.findById(branch.manager_id);
      if (manager) {
        branch.manager = {
          personalInfo: { firstName: manager.first_name, lastName: manager.last_name },
          employmentInfo: { position: manager.position }
        };
      }
    }
    
    res.json({
      success: true,
      data: branch
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.updateBranch = async (req, res) => {
  try {
    const branch = await Branch.update(req.params.id, req.body);
    
    if (!branch) {
      return res.status(404).json({
        success: false,
        error: 'Branch not found'
      });
    }
    
    // Populate manager data
    if (branch.manager_id) {
      const manager = await Employee.findById(branch.manager_id);
      if (manager) {
        branch.manager = {
          personalInfo: { firstName: manager.first_name, lastName: manager.last_name }
        };
      }
    }
    
    res.json({
      success: true,
      data: branch,
      message: 'Branch updated successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.deleteBranch = async (req, res) => {
  try {
    const employeeCount = await Employee.count({ branch_id: req.params.id });
    
    if (employeeCount > 0) {
      return res.status(400).json({
        success: false,
        error: 'Cannot delete branch with active employees'
      });
    }
    
    const deleted = await Branch.delete(req.params.id);
    
    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: 'Branch not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Branch deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getBranchEmployees = async (req, res) => {
  try {
    const employees = await Employee.findAll({ branch_id: req.params.id });
    
    // Populate user data
    for (const employee of employees) {
      if (employee.user_id) {
        employee.user = await Employee.findById(employee.user_id);
      }
    }
    
    employees.sort((a, b) => a.first_name.localeCompare(b.first_name));
    
    res.json({
      success: true,
      data: employees
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};

exports.getBranchStats = async (req, res) => {
  try {
    const totalEmployees = await Employee.count({ branch_id: req.params.id });
    const activeEmployees = await Employee.count({ 
      branch_id: req.params.id,
      status: 'active'
    });
    
    const employees = await Employee.findAll({ branch_id: req.params.id });
    const employeesByPosition = {};
    
    employees.forEach(emp => {
      const position = emp.position;
      if (!employeesByPosition[position]) {
        employeesByPosition[position] = 0;
      }
      employeesByPosition[position]++;
    });
    
    // Convert to array format
    const positionArray = Object.keys(employeesByPosition).map(position => ({
      _id: position,
      count: employeesByPosition[position]
    }));
    
    res.json({
      success: true,
      data: {
        totalEmployees,
        activeEmployees,
        inactiveEmployees: totalEmployees - activeEmployees,
        employeesByPosition: positionArray
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
};