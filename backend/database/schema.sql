-- TimePay Database Schema for MySQL
-- This script creates all necessary tables for the TimePay application

-- Create database if not exists
CREATE DATABASE IF NOT EXISTS timepay CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE timepay;

-- Disable foreign key checks to allow dropping tables with circular dependencies
SET FOREIGN_KEY_CHECKS = 0;

-- Drop existing tables in reverse order of dependencies
DROP TABLE IF EXISTS employee_leave_history;
DROP TABLE IF EXISTS employee_deductions;
DROP TABLE IF EXISTS employee_allowances;
DROP TABLE IF EXISTS leave_documents;
DROP TABLE IF EXISTS employee_documents;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS payrolls;
DROP TABLE IF EXISTS leaves;
DROP TABLE IF EXISTS salary_configurations;
DROP TABLE IF EXISTS leave_configurations;
DROP TABLE IF EXISTS attendance;
DROP TABLE IF EXISTS employees;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS branches;

-- Re-enable foreign key checks
SET FOREIGN_KEY_CHECKS = 1;

-- Branches table
CREATE TABLE IF NOT EXISTS branches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  code VARCHAR(50) NOT NULL UNIQUE,
  address_street VARCHAR(255),
  address_city VARCHAR(100),
  address_state VARCHAR(100),
  address_country VARCHAR(100),
  address_zip_code VARCHAR(20),
  phone VARCHAR(20),
  email VARCHAR(255),
  manager_id INT,
  departments JSON,
  is_active BOOLEAN DEFAULT TRUE,
  opening_time VARCHAR(10),
  closing_time VARCHAR(10),
  working_days JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin', 'owner', 'accountant', 'hr_manager', 'branch_manager', 'supervisor', 'employee') DEFAULT 'employee',
  employee_id INT,
  is_active BOOLEAN DEFAULT TRUE,
  last_login TIMESTAMP NULL,
  password_reset_token VARCHAR(255),
  password_reset_expires TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Employees table
CREATE TABLE IF NOT EXISTS employees (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id VARCHAR(50) NOT NULL UNIQUE,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  date_of_birth DATE,
  gender ENUM('male', 'female', 'other'),
  marital_status ENUM('single', 'married', 'divorced', 'widowed'),
  nationality VARCHAR(100),
  address_street VARCHAR(255),
  address_city VARCHAR(100),
  address_state VARCHAR(100),
  address_country VARCHAR(100),
  address_zip_code VARCHAR(20),
  phone VARCHAR(20),
  emergency_contact_name VARCHAR(100),
  emergency_contact_relationship VARCHAR(50),
  emergency_contact_phone VARCHAR(20),
  position ENUM('salesman', 'driver', 'supervisor', 'cleaner', 'security', 'cashier', 'manager', 'accountant', 'admin', 'other') NOT NULL,
  department VARCHAR(100) NOT NULL,
  branch_id INT NOT NULL,
  joining_date DATE NOT NULL,
  employment_type ENUM('full-time', 'part-time', 'contract', 'intern') DEFAULT 'full-time',
  work_location VARCHAR(255),
  manager_id INT,
  status ENUM('active', 'inactive', 'terminated', 'on-leave') DEFAULT 'active',
  probation_end_date DATE,
  contract_end_date DATE,
  experience_years DECIMAL(4, 2),
  salary_level ENUM('junior', 'mid', 'senior', 'lead', 'manager'),
  overtime_rate DECIMAL(5, 2) DEFAULT 1.5,
  working_hours_per_day DECIMAL(4, 2) DEFAULT 8,
  base_salary DECIMAL(12, 2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'LKR',
  pay_frequency ENUM('monthly', 'bi-weekly', 'weekly') DEFAULT 'monthly',
  epf_employee_contribution DECIMAL(5, 2) DEFAULT 8,
  epf_employer_contribution DECIMAL(5, 2) DEFAULT 12,
  etf_contribution DECIMAL(5, 2) DEFAULT 3,
  bank_account_name VARCHAR(255),
  bank_account_number VARCHAR(50),
  bank_name VARCHAR(100),
  bank_branch VARCHAR(100),
  bank_ifsc_code VARCHAR(20),
  leave_balance_annual INT DEFAULT 21,
  leave_balance_sick INT DEFAULT 10,
  leave_balance_casual INT DEFAULT 7,
  leave_balance_personal INT DEFAULT 5,
  leave_balance_maternity INT DEFAULT 90,
  leave_balance_paternity INT DEFAULT 15,
  leave_balance_unpaid INT DEFAULT 0,
  user_id INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE RESTRICT,
  FOREIGN KEY (manager_id) REFERENCES employees(id) ON DELETE SET NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- Add foreign key constraints after employees table is created
ALTER TABLE branches ADD CONSTRAINT fk_branches_manager FOREIGN KEY (manager_id) REFERENCES employees(id) ON DELETE SET NULL;
ALTER TABLE users ADD CONSTRAINT fk_users_employee FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE SET NULL;

-- Attendance table
CREATE TABLE IF NOT EXISTS attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  branch_id INT NOT NULL,
  date DATE NOT NULL,
  clock_in TIMESTAMP NULL,
  clock_out TIMESTAMP NULL,
  break_time INT DEFAULT 0,
  regular_hours DECIMAL(5, 2) DEFAULT 0,
  overtime_hours DECIMAL(5, 2) DEFAULT 0,
  late_minutes INT DEFAULT 0,
  early_leave_minutes INT DEFAULT 0,
  status ENUM('present', 'absent', 'half-day', 'holiday', 'weekend', 'on-leave') DEFAULT 'present',
  work_type ENUM('office', 'remote', 'hybrid') DEFAULT 'office',
  notes TEXT,
  approved_by INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_employee_date (employee_id, date),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE RESTRICT,
  FOREIGN KEY (approved_by) REFERENCES employees(id) ON DELETE SET NULL
);

-- Leave configurations table
CREATE TABLE IF NOT EXISTS leave_configurations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  type ENUM('annual', 'sick', 'casual', 'personal', 'maternity', 'paternity', 'unpaid', 'emergency') NOT NULL,
  max_days_per_year INT NOT NULL,
  max_consecutive_days INT,
  carry_forward_allowed BOOLEAN DEFAULT FALSE,
  max_carry_forward_days INT DEFAULT 0,
  requires_approval BOOLEAN DEFAULT TRUE,
  minimum_notice_days INT DEFAULT 1,
  document_required BOOLEAN DEFAULT FALSE,
  allow_half_day BOOLEAN DEFAULT TRUE,
  allow_backdating BOOLEAN DEFAULT FALSE,
  max_backdating_days INT DEFAULT 0,
  is_paid BOOLEAN DEFAULT TRUE,
  applicable_positions JSON,
  applicable_employment_types JSON,
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Leave requests table
CREATE TABLE IF NOT EXISTS leaves (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  leave_type ENUM('annual', 'sick', 'casual', 'personal', 'maternity', 'paternity', 'unpaid', 'emergency') NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason TEXT NOT NULL,
  status ENUM('pending', 'approved', 'rejected', 'cancelled') DEFAULT 'pending',
  approved_by INT,
  rejected_by INT,
  approval_date TIMESTAMP NULL,
  rejection_date TIMESTAMP NULL,
  approval_comments TEXT,
  rejection_reason TEXT,
  comments TEXT,
  priority ENUM('low', 'medium', 'high', 'urgent') DEFAULT 'medium',
  is_half_day BOOLEAN DEFAULT FALSE,
  half_day_period ENUM('morning', 'afternoon'),
  covering_employee_id INT,
  created_by INT,
  manager_notified BOOLEAN DEFAULT FALSE,
  hr_notified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (rejected_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (covering_employee_id) REFERENCES employees(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Salary configurations table
CREATE TABLE IF NOT EXISTS salary_configurations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  position ENUM('salesman', 'driver', 'supervisor', 'cleaner', 'security', 'cashier', 'manager', 'accountant', 'admin', 'other') NOT NULL,
  level ENUM('junior', 'mid', 'senior', 'lead', 'manager') NOT NULL,
  base_salary_min DECIMAL(12, 2) NOT NULL,
  base_salary_max DECIMAL(12, 2) NOT NULL,
  allowances JSON,
  deductions JSON,
  epf_applicable BOOLEAN DEFAULT TRUE,
  etf_applicable BOOLEAN DEFAULT TRUE,
  overtime_eligible BOOLEAN DEFAULT TRUE,
  overtime_rate DECIMAL(5, 2) DEFAULT 1.5,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Payroll table
CREATE TABLE IF NOT EXISTS payrolls (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  branch_id INT NOT NULL,
  month INT NOT NULL,
  year INT NOT NULL,
  base_salary DECIMAL(12, 2) NOT NULL,
  allowances JSON,
  deductions JSON,
  bonus DECIMAL(12, 2) DEFAULT 0,
  overtime_hours DECIMAL(5, 2) DEFAULT 0,
  overtime_rate DECIMAL(5, 2) DEFAULT 1.5,
  overtime_amount DECIMAL(12, 2) DEFAULT 0,
  epf_employee_contribution DECIMAL(12, 2) DEFAULT 0,
  epf_employee_percentage DECIMAL(5, 2) DEFAULT 8,
  epf_employer_contribution DECIMAL(12, 2) DEFAULT 0,
  epf_employer_percentage DECIMAL(5, 2) DEFAULT 12,
  epf_total_contribution DECIMAL(12, 2) DEFAULT 0,
  etf_employer_contribution DECIMAL(12, 2) DEFAULT 0,
  etf_percentage DECIMAL(5, 2) DEFAULT 3,
  tax DECIMAL(12, 2) DEFAULT 0,
  gross_salary DECIMAL(12, 2) DEFAULT 0,
  total_deductions DECIMAL(12, 2) DEFAULT 0,
  net_salary DECIMAL(12, 2) DEFAULT 0,
  payment_status ENUM('draft', 'pending', 'approved', 'paid', 'cancelled') DEFAULT 'draft',
  payment_date TIMESTAMP NULL,
  payment_method ENUM('bank_transfer', 'cash', 'cheque', 'online') DEFAULT 'bank_transfer',
  payment_reference VARCHAR(255),
  payslip_url VARCHAR(500),
  working_days INT,
  present_days INT,
  absent_days INT,
  leave_days INT,
  holidays INT,
  weekends INT,
  regular_hours DECIMAL(5, 2),
  late_deduction_minutes INT,
  late_deduction_amount DECIMAL(12, 2),
  early_leave_deduction_minutes INT,
  early_leave_deduction_amount DECIMAL(12, 2),
  leave_deduction_unpaid_days INT,
  leave_deduction_amount DECIMAL(12, 2),
  approved_by INT,
  generated_by INT,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_employee_month_year (employee_id, month, year),
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE RESTRICT,
  FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (generated_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Payments table
CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  payroll_id INT NOT NULL,
  employee_id INT NOT NULL,
  branch_id INT NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  currency VARCHAR(10) DEFAULT 'LKR',
  payment_method ENUM('bank_transfer', 'cash', 'cheque', 'online', 'mobile_payment') NOT NULL,
  payment_gateway ENUM('manual', 'payhere', 'stripe', 'paypal', 'bank_api'),
  transaction_id VARCHAR(255),
  reference VARCHAR(255),
  bank_account_name VARCHAR(255),
  bank_account_number VARCHAR(50),
  bank_name VARCHAR(100),
  bank_branch VARCHAR(100),
  bank_routing_number VARCHAR(50),
  gateway_transaction_id VARCHAR(255),
  gateway_status VARCHAR(50),
  gateway_response_code VARCHAR(50),
  gateway_response_message TEXT,
  gateway_raw_response JSON,
  status ENUM('pending', 'processing', 'completed', 'failed', 'cancelled', 'refunded') DEFAULT 'pending',
  processed_at TIMESTAMP NULL,
  completed_at TIMESTAMP NULL,
  failed_at TIMESTAMP NULL,
  failure_reason TEXT,
  processed_by INT,
  approved_by INT,
  approval_date TIMESTAMP NULL,
  notes TEXT,
  attachments JSON,
  metadata_ip_address VARCHAR(50),
  metadata_user_agent TEXT,
  metadata_device_info VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_payroll (payroll_id),
  FOREIGN KEY (payroll_id) REFERENCES payrolls(id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE RESTRICT,
  FOREIGN KEY (processed_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  recipient_id INT NOT NULL,
  sender_id INT,
  type ENUM('leave_request', 'leave_approved', 'leave_rejected', 'payslip', 'announcement', 'birthday', 'task', 'reminder', 'system') NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  priority ENUM('low', 'medium', 'high') DEFAULT 'medium',
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP NULL,
  related_model VARCHAR(100),
  related_id INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (recipient_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES employees(id) ON DELETE SET NULL
);

-- Employee documents table (for storing document references)
CREATE TABLE IF NOT EXISTS employee_documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  type VARCHAR(100),
  url VARCHAR(500) NOT NULL,
  uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

-- Leave documents table
CREATE TABLE IF NOT EXISTS leave_documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  leave_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  url VARCHAR(500) NOT NULL,
  FOREIGN KEY (leave_id) REFERENCES leaves(id) ON DELETE CASCADE
);

-- Employee allowances table (for individual employee allowances)
CREATE TABLE IF NOT EXISTS employee_allowances (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  type ENUM('fixed', 'percentage') NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

-- Employee deductions table (for individual employee deductions)
CREATE TABLE IF NOT EXISTS employee_deductions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  type ENUM('fixed', 'percentage') NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

-- Employee leave history table
CREATE TABLE IF NOT EXISTS employee_leave_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  leave_id INT UNIQUE,
  employee_id INT NOT NULL,
  leave_type ENUM('annual', 'sick', 'casual', 'personal', 'maternity', 'paternity', 'unpaid') NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  days DECIMAL(5, 2) NOT NULL,
  status ENUM('pending', 'approved', 'rejected', 'cancelled') NOT NULL,
  approved_by INT,
  reason TEXT,
  date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (leave_id) REFERENCES leaves(id) ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Create indexes for better performance
CREATE INDEX idx_attendance_employee_date ON attendance(employee_id, date);
CREATE INDEX idx_leaves_employee_status ON leaves(employee_id, status);
CREATE INDEX idx_payrolls_employee_month_year ON payrolls(employee_id, month, year);
CREATE INDEX idx_payments_employee_status ON payments(employee_id, status);
CREATE INDEX idx_notifications_recipient_read ON notifications(recipient_id, is_read);
