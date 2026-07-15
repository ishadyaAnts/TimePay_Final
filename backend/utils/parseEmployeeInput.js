/**
 * Converts nested frontend employee payload to flat MySQL column names.
 */
const parseEmployeeInput = (data = {}) => {
  const flat = {};

  if (data.personalInfo) {
    const pi = data.personalInfo;
    if (pi.firstName !== undefined) flat.first_name = pi.firstName;
    if (pi.lastName !== undefined) flat.last_name = pi.lastName;
    if (pi.phone !== undefined) flat.phone = pi.phone;
    if (pi.dateOfBirth !== undefined) flat.date_of_birth = pi.dateOfBirth;
    if (pi.gender !== undefined) flat.gender = pi.gender;
    if (pi.maritalStatus !== undefined) flat.marital_status = pi.maritalStatus;
    if (pi.nationality !== undefined) flat.nationality = pi.nationality;
    if (pi.address) {
      if (pi.address.street !== undefined) flat.address_street = pi.address.street;
      if (pi.address.city !== undefined) flat.address_city = pi.address.city;
      if (pi.address.state !== undefined) flat.address_state = pi.address.state;
      if (pi.address.country !== undefined) flat.address_country = pi.address.country;
      if (pi.address.zipCode !== undefined) flat.address_zip_code = pi.address.zipCode;
    }
  }

  if (data.employmentInfo) {
    const ei = data.employmentInfo;
    if (ei.department !== undefined) flat.department = ei.department;
    if (ei.position !== undefined) flat.position = ei.position;
    if (ei.branchId !== undefined) flat.branch_id = ei.branchId;
    if (ei.branch !== undefined) flat.branch_id = ei.branch;
    if (ei.joiningDate !== undefined) {
      flat.joining_date = typeof ei.joiningDate === 'string'
        ? ei.joiningDate.split('T')[0]
        : new Date(ei.joiningDate).toISOString().split('T')[0];
    }
    if (ei.employmentType !== undefined) flat.employment_type = ei.employmentType;
    if (ei.workLocation !== undefined) flat.work_location = ei.workLocation;
    if (ei.managerId !== undefined) flat.manager_id = ei.managerId;
    if (ei.status !== undefined) flat.status = ei.status;
    if (ei.workingHoursPerDay !== undefined) flat.working_hours_per_day = ei.workingHoursPerDay;
    if (ei.overtimeRate !== undefined) flat.overtime_rate = ei.overtimeRate;
  }

  const compensation = data.compensation || data.salaryInfo;
  if (compensation) {
    if (compensation.baseSalary !== undefined) flat.base_salary = compensation.baseSalary;
    if (compensation.currency !== undefined) flat.currency = compensation.currency;
    if (compensation.payFrequency !== undefined) flat.pay_frequency = compensation.payFrequency;
    if (compensation.epfEmployeeContribution !== undefined) flat.epf_employee_contribution = compensation.epfEmployeeContribution;
    if (compensation.epfEmployerContribution !== undefined) flat.epf_employer_contribution = compensation.epfEmployerContribution;
    if (compensation.etfContribution !== undefined) flat.etf_contribution = compensation.etfContribution;
  }

  const flatFields = [
    'first_name', 'last_name', 'phone', 'date_of_birth', 'gender', 'marital_status', 'nationality',
    'address_street', 'address_city', 'address_state', 'address_country', 'address_zip_code',
    'position', 'department', 'branch_id', 'joining_date', 'employment_type', 'work_location',
    'manager_id', 'status', 'base_salary', 'currency', 'pay_frequency', 'employee_id', 'user_id'
  ];

  flatFields.forEach((field) => {
    if (data[field] !== undefined) flat[field] = data[field];
  });

  return flat;
};

module.exports = parseEmployeeInput;
