/**
 * Maps MySQL employee row to the nested shape expected by the frontend.
 */
const formatEmployee = (employee) => {
  if (!employee) return null;

  return {
    id: employee.id,
    employeeId: employee.employee_id,
    personalInfo: {
      firstName: employee.first_name,
      lastName: employee.last_name,
      dateOfBirth: employee.date_of_birth,
      gender: employee.gender,
      maritalStatus: employee.marital_status,
      nationality: employee.nationality,
      phone: employee.phone,
      address: {
        street: employee.address_street,
        city: employee.address_city,
        state: employee.address_state,
        country: employee.address_country,
        zipCode: employee.address_zip_code
      }
    },
    employmentInfo: {
      position: employee.position,
      department: employee.department,
      branchId: employee.branch_id,
      joiningDate: employee.joining_date,
      employmentType: employee.employment_type,
      workLocation: employee.work_location,
      managerId: employee.manager_id,
      status: employee.status
    },
    salaryInfo: {
      baseSalary: employee.base_salary,
      currency: employee.currency,
      payFrequency: employee.pay_frequency
    },
    leaveBalance: {
      annual: employee.leave_balance_annual,
      sick: employee.leave_balance_sick,
      casual: employee.leave_balance_casual,
      personal: employee.leave_balance_personal
    }
  };
};

module.exports = formatEmployee;
