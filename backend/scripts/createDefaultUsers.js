const User = require('../models/User');
const Employee = require('../models/Employee');
const Branch = require('../models/Branch');
const LeaveConfiguration = require('../models/LeaveConfiguration');
const SalaryConfiguration = require('../models/SalaryConfiguration');
require('dotenv').config();

const MASTER_USERS = [
  {
    email: 'admin@timepay.com',
    password: 'admin123',
    role: 'admin',
    employee: {
      employee_id: 'EMP00001',
      first_name: 'System',
      last_name: 'Administrator',
      position: 'admin',
      department: 'Administration',
      base_salary: 100000
    }
  },
  {
    email: 'owner@timepay.com',
    password: 'owner123',
    role: 'owner',
    employee: {
      employee_id: 'EMP00002',
      first_name: 'Business',
      last_name: 'Owner',
      position: 'manager',
      department: 'Executive',
      base_salary: 150000
    }
  },
  {
    email: 'accountant@timepay.com',
    password: 'acc123',
    role: 'accountant',
    employee: {
      employee_id: 'EMP00003',
      first_name: 'Finance',
      last_name: 'Accountant',
      position: 'accountant',
      department: 'Finance',
      base_salary: 90000
    }
  },
  {
    email: 'hrmanager@timepay.com',
    password: 'hr123',
    role: 'hr_manager',
    employee: {
      employee_id: 'EMP00004',
      first_name: 'HR',
      last_name: 'Manager',
      position: 'manager',
      department: 'Human Resources',
      base_salary: 80000
    }
  },
  {
    email: 'branch@timepay.com',
    password: 'branch123',
    role: 'branch_manager',
    employee: {
      employee_id: 'EMP00005',
      first_name: 'Branch',
      last_name: 'Manager',
      position: 'manager',
      department: 'Operations',
      base_salary: 75000
    }
  },
  {
    email: 'supervisor@timepay.com',
    password: 'super123',
    role: 'supervisor',
    employee: {
      employee_id: 'EMP00006',
      first_name: 'Team',
      last_name: 'Supervisor',
      position: 'supervisor',
      department: 'Operations',
      base_salary: 60000
    }
  },
  {
    email: 'employee@timepay.com',
    password: 'emp123',
    role: 'employee',
    employee: {
      employee_id: 'EMP00007',
      first_name: 'John',
      last_name: 'Doe',
      position: 'other',
      department: 'General',
      base_salary: 50000
    }
  }
];

const LEAVE_CONFIGS = [
  { name: 'Annual Leave', type: 'annual', max_days_per_year: 21, max_consecutive_days: 14 },
  { name: 'Sick Leave', type: 'sick', max_days_per_year: 10, max_consecutive_days: 5 },
  { name: 'Casual Leave', type: 'casual', max_days_per_year: 7, max_consecutive_days: 3 },
  { name: 'Personal Leave', type: 'personal', max_days_per_year: 5, max_consecutive_days: 2 }
];

const SALARY_CONFIGS = [
  { name: 'Admin Salary Band', position: 'admin', level: 'senior', base_salary_min: 80000, base_salary_max: 120000 },
  { name: 'Manager Salary Band', position: 'manager', level: 'manager', base_salary_min: 60000, base_salary_max: 100000 },
  { name: 'Employee Salary Band', position: 'other', level: 'junior', base_salary_min: 30000, base_salary_max: 60000 }
];

const createDefaultUsers = async () => {
  try {
    let defaultBranch = await Branch.findByCode('HQ');
    if (!defaultBranch) {
      defaultBranch = await Branch.create({
        name: 'Head Office',
        code: 'HQ',
        address_city: 'Colombo',
        address_country: 'Sri Lanka',
        is_active: true
      });
      console.log('Default branch created:', defaultBranch.name);
    }

    const joiningDate = new Date().toISOString().split('T')[0];

    for (const masterUser of MASTER_USERS) {
      let user = await User.findByEmail(masterUser.email);
      let employee = await Employee.findByEmployeeId(masterUser.employee.employee_id);

      if (!employee) {
        employee = await Employee.create({
          ...masterUser.employee,
          phone: '+94112345678',
          branch_id: defaultBranch.id,
          joining_date: joiningDate,
          employment_type: 'full-time',
          status: 'active',
          currency: 'LKR',
          pay_frequency: 'monthly'
        });
        console.log('Employee created:', employee.employee_id);
      }

      if (!user) {
        user = await User.create({
          email: masterUser.email,
          password: masterUser.password,
          role: masterUser.role,
          employee_id: employee.id
        });
        console.log('User created:', user.email);
      } else {
        await User.update(user.id, {
          password: masterUser.password,
          role: masterUser.role,
          employee_id: employee.id,
          is_active: true
        });
        console.log('User updated:', user.email);
      }

      await Employee.update(employee.id, { user_id: user.id });
    }

    const existingLeaveConfigs = await LeaveConfiguration.findAll();
    if (existingLeaveConfigs.length === 0) {
      for (const config of LEAVE_CONFIGS) {
        await LeaveConfiguration.create(config);
      }
      console.log('Leave configurations seeded');
    }

    const existingSalaryConfigs = await SalaryConfiguration.findAll();
    if (existingSalaryConfigs.length === 0) {
      for (const config of SALARY_CONFIGS) {
        await SalaryConfiguration.create(config);
      }
      console.log('Salary configurations seeded');
    }

    console.log('\n✅ Master data ready!');
    console.log('  Admin:          admin@timepay.com       / admin123');
    console.log('  Owner:          owner@timepay.com       / owner123');
    console.log('  Accountant:     accountant@timepay.com  / acc123');
    console.log('  HR Manager:     hrmanager@timepay.com   / hr123');
    console.log('  Branch Manager: branch@timepay.com      / branch123');
    console.log('  Supervisor:     supervisor@timepay.com  / super123');
    console.log('  Employee:       employee@timepay.com    / emp123');
  } catch (error) {
    console.error('Error seeding master data:', error);
    throw error;
  }
};

if (require.main === module) {
  createDefaultUsers()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = createDefaultUsers;
