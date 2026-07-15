import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { useAuth } from '../../contexts/AuthContext';
import { employeeAPI, branchAPI, leaveAPI } from '../../services/api';
import { Card, CardHeader, CardBody } from '../../components/UI/Card';
import Button from '../../components/UI/Button';
import Input from '../../components/UI/Input';
import Badge from '../../components/UI/Badge';
import LoadingSpinner from '../../components/UI/LoadingSpinner';
import { toast } from 'react-toastify';
import {
  ArrowLeft,
  Edit,
  Save,
  X,
  User,
  Briefcase,
  DollarSign,
  Mail,
  MapPin,
  Calendar
} from 'lucide-react';
import moment from 'moment';

const FILE_BASE = (process.env.REACT_APP_API_URL || 'http://localhost:5001/api').replace(/\/api\/?$/, '');

const POSITIONS = [
  'salesman', 'driver', 'supervisor', 'cleaner', 'security',
  'cashier', 'manager', 'accountant', 'admin', 'other'
];

const DEPARTMENTS = [
  'Sales', 'Management', 'Security', 'Cleaning', 'Administration',
  'Finance', 'Operations', 'Maintenance', 'Human Resources', 'General'
];

const ROLE_OPTIONS = [
  { value: 'employee', label: 'Employee' },
  { value: 'supervisor', label: 'Supervisor' },
  { value: 'branch_manager', label: 'Branch Manager' },
  { value: 'hr_manager', label: 'HR Manager' },
  { value: 'accountant', label: 'Accountant' },
  { value: 'admin', label: 'Admin' },
  { value: 'owner', label: 'Owner' }
];

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'on-leave', label: 'On Leave' },
  { value: 'terminated', label: 'Terminated' }
];

const getStatusColor = (status) => {
  switch (status) {
    case 'active': return 'success';
    case 'inactive': return 'secondary';
    case 'terminated': return 'danger';
    case 'on-leave': return 'warning';
    default: return 'secondary';
  }
};

const getLeaveStatusColor = (status) => {
  switch (status) {
    case 'approved': return 'success';
    case 'rejected': return 'danger';
    case 'pending': return 'warning';
    case 'cancelled': return 'secondary';
    default: return 'secondary';
  }
};

const formatDate = (value) => {
  if (!value) return 'N/A';
  return new Date(value).toLocaleDateString();
};

const formatCurrency = (value, currency = 'LKR') => {
  if (value === null || value === undefined || value === '') return 'N/A';
  return `${currency} ${Number(value).toLocaleString()}`;
};

const buildFormFromEmployee = (employee) => ({
  personalInfo: {
    firstName: employee.personalInfo?.firstName || '',
    lastName: employee.personalInfo?.lastName || '',
    dateOfBirth: employee.personalInfo?.dateOfBirth
      ? new Date(employee.personalInfo.dateOfBirth).toISOString().split('T')[0]
      : '',
    gender: employee.personalInfo?.gender || 'male',
    phone: employee.personalInfo?.phone || '',
    address: {
      street: employee.personalInfo?.address?.street || '',
      city: employee.personalInfo?.address?.city || '',
      state: employee.personalInfo?.address?.state || '',
      country: employee.personalInfo?.address?.country || 'Sri Lanka',
      zipCode: employee.personalInfo?.address?.zipCode || ''
    }
  },
  employmentInfo: {
    position: employee.employmentInfo?.position || 'other',
    department: employee.employmentInfo?.department || '',
    branch: employee.employmentInfo?.branchId?.toString() || '',
    joiningDate: employee.employmentInfo?.joiningDate
      ? new Date(employee.employmentInfo.joiningDate).toISOString().split('T')[0]
      : '',
    employmentType: employee.employmentInfo?.employmentType || 'full-time',
    status: employee.employmentInfo?.status || 'active',
    workingHoursPerDay: 8,
    overtimeRate: 1.5
  },
  compensation: {
    baseSalary: employee.salaryInfo?.baseSalary || '',
    currency: employee.salaryInfo?.currency || 'LKR',
    payFrequency: employee.salaryInfo?.payFrequency || 'monthly',
    epfEmployeeContribution: 8,
    epfEmployerContribution: 12,
    etfContribution: 3
  },
  email: employee.user?.email || '',
  role: employee.user?.role || 'employee'
});

const EmployeeProfile = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const canManage = ['admin', 'hr_manager'].includes(user?.role);
  const isEditing = searchParams.get('edit') === 'true' && canManage;

  const [formData, setFormData] = useState(null);

  const { data, isLoading, error, refetch } = useQuery(
    ['employee', id],
    () => employeeAPI.getById(id),
    { enabled: !!id }
  );

  const { data: branchesData } = useQuery('branches', branchAPI.getAll);

  const { data: employeeLeavesData } = useQuery(
    ['employeeLeaves', id],
    () => leaveAPI.getEmployeeLeaves(id),
    { enabled: !!id && canManage }
  );

  const employee = data?.data;
  const branches = branchesData?.data || [];

  useEffect(() => {
    if (employee && isEditing) {
      setFormData(buildFormFromEmployee(employee));
    }
  }, [employee, isEditing]);

  useEffect(() => {
    if (searchParams.get('edit') === 'true' && !canManage) {
      setSearchParams({});
    }
  }, [searchParams, canManage, setSearchParams]);

  const updateMutation = useMutation(
    (payload) => employeeAPI.update(id, payload),
    {
      onSuccess: () => {
        toast.success('Employee updated successfully!');
        queryClient.invalidateQueries(['employee', id]);
        queryClient.invalidateQueries('employees');
        setSearchParams({});
        refetch();
      },
      onError: (err) => {
        toast.error(err.response?.data?.error || 'Failed to update employee');
      }
    }
  );

  const handleInputChange = (section, field, value, subfield = null) => {
    if (!section) {
      setFormData((prev) => ({ ...prev, [field]: value }));
    } else {
      setFormData((prev) => ({
        ...prev,
        [section]: {
          ...prev[section],
          [field]: subfield
            ? { ...prev[section][field], [subfield]: value }
            : value
        }
      }));
    }
  };

  const handleTopLevelChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!formData.personalInfo.firstName || !formData.personalInfo.lastName) {
      toast.error('First name and last name are required');
      return;
    }
    if (!formData.employmentInfo.branch) {
      toast.error('Branch is required');
      return;
    }

    updateMutation.mutate({
      personalInfo: formData.personalInfo,
      employmentInfo: {
        ...formData.employmentInfo,
        branchId: parseInt(formData.employmentInfo.branch, 10)
      },
      compensation: formData.compensation,
      email: formData.email,
      role: formData.role
    });
  };

  const startEditing = () => setSearchParams({ edit: 'true' });

  const cancelEditing = () => {
    setSearchParams({});
    setFormData(null);
  };

  const getBranchName = (branchId) => {
    const branch = branches.find((b) => b.id === branchId);
    return branch?.name || 'N/A';
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error || !employee) {
    return (
      <div className="space-y-4">
        <Button variant="outline" onClick={() => navigate('/employees')}>
          <ArrowLeft size={16} className="mr-2" />
          Back to Employees
        </Button>
        <Card>
          <CardBody>
            <p className="text-gray-600">
              {error?.response?.data?.error || 'Employee not found'}
            </p>
          </CardBody>
        </Card>
      </div>
    );
  }

  const fullName = `${employee.personalInfo?.firstName || ''} ${employee.personalInfo?.lastName || ''}`.trim();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-4">
          <Button variant="outline" onClick={() => navigate('/employees')}>
            <ArrowLeft size={16} className="mr-2" />
            Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              {isEditing ? 'Edit Employee' : fullName}
            </h1>
            <p className="text-gray-600">
              {employee.employeeId}
              {!isEditing && (
                <Badge variant={getStatusColor(employee.employmentInfo?.status)} className="ml-3 capitalize">
                  {employee.employmentInfo?.status?.replace('-', ' ')}
                </Badge>
              )}
            </p>
          </div>
        </div>

        {canManage && !isEditing && (
          <Button variant="primary" onClick={startEditing}>
            <Edit size={16} className="mr-2" />
            Edit Employee
          </Button>
        )}

        {isEditing && (
          <div className="flex space-x-2">
            <Button variant="success" onClick={handleSave} loading={updateMutation.isLoading}>
              <Save size={16} className="mr-2" />
              Save Changes
            </Button>
            <Button variant="secondary" onClick={cancelEditing}>
              <X size={16} className="mr-2" />
              Cancel
            </Button>
          </div>
        )}
      </div>

      {isEditing && formData ? (
        <form onSubmit={handleSave} className="space-y-6">
          {/* Personal Information */}
          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold flex items-center">
                <User className="mr-2" size={20} />
                Personal Information
              </h3>
            </CardHeader>
            <CardBody>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="First Name *"
                  value={formData.personalInfo.firstName}
                  onChange={(e) => handleInputChange('personalInfo', 'firstName', e.target.value)}
                  required
                />
                <Input
                  label="Last Name *"
                  value={formData.personalInfo.lastName}
                  onChange={(e) => handleInputChange('personalInfo', 'lastName', e.target.value)}
                  required
                />
                <Input
                  label="Date of Birth"
                  type="date"
                  value={formData.personalInfo.dateOfBirth}
                  onChange={(e) => handleInputChange('personalInfo', 'dateOfBirth', e.target.value)}
                />
                <div>
                  <label className="form-label">Gender</label>
                  <select
                    className="form-input"
                    value={formData.personalInfo.gender}
                    onChange={(e) => handleInputChange('personalInfo', 'gender', e.target.value)}
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <Input
                  label="Phone"
                  value={formData.personalInfo.phone}
                  onChange={(e) => handleInputChange('personalInfo', 'phone', e.target.value)}
                />
              </div>
              <h4 className="font-medium text-gray-900 mt-6 mb-4">Address</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Street"
                  value={formData.personalInfo.address.street}
                  onChange={(e) => handleInputChange('personalInfo', 'address', e.target.value, 'street')}
                />
                <Input
                  label="City"
                  value={formData.personalInfo.address.city}
                  onChange={(e) => handleInputChange('personalInfo', 'address', e.target.value, 'city')}
                />
                <Input
                  label="State"
                  value={formData.personalInfo.address.state}
                  onChange={(e) => handleInputChange('personalInfo', 'address', e.target.value, 'state')}
                />
                <Input
                  label="Country"
                  value={formData.personalInfo.address.country}
                  onChange={(e) => handleInputChange('personalInfo', 'address', e.target.value, 'country')}
                />
                <Input
                  label="ZIP Code"
                  value={formData.personalInfo.address.zipCode}
                  onChange={(e) => handleInputChange('personalInfo', 'address', e.target.value, 'zipCode')}
                />
              </div>
            </CardBody>
          </Card>

          {/* Employment */}
          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold flex items-center">
                <Briefcase className="mr-2" size={20} />
                Employment Information
              </h3>
            </CardHeader>
            <CardBody>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="form-label">Position *</label>
                  <select
                    className="form-input"
                    value={formData.employmentInfo.position}
                    onChange={(e) => handleInputChange('employmentInfo', 'position', e.target.value)}
                  >
                    {POSITIONS.map((pos) => (
                      <option key={pos} value={pos}>{pos.charAt(0).toUpperCase() + pos.slice(1)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Department</label>
                  <select
                    className="form-input"
                    value={formData.employmentInfo.department}
                    onChange={(e) => handleInputChange('employmentInfo', 'department', e.target.value)}
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>{dept}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Branch *</label>
                  <select
                    className="form-input"
                    value={formData.employmentInfo.branch}
                    onChange={(e) => handleInputChange('employmentInfo', 'branch', e.target.value)}
                    required
                  >
                    <option value="">Select Branch</option>
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>{branch.name}</option>
                    ))}
                  </select>
                </div>
                <Input
                  label="Joining Date"
                  type="date"
                  value={formData.employmentInfo.joiningDate}
                  onChange={(e) => handleInputChange('employmentInfo', 'joiningDate', e.target.value)}
                />
                <div>
                  <label className="form-label">Employment Type</label>
                  <select
                    className="form-input"
                    value={formData.employmentInfo.employmentType}
                    onChange={(e) => handleInputChange('employmentInfo', 'employmentType', e.target.value)}
                  >
                    <option value="full-time">Full-time</option>
                    <option value="part-time">Part-time</option>
                    <option value="contract">Contract</option>
                    <option value="temporary">Temporary</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Status</label>
                  <select
                    className="form-input"
                    value={formData.employmentInfo.status}
                    onChange={(e) => handleInputChange('employmentInfo', 'status', e.target.value)}
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            </CardBody>
          </Card>

          {/* Compensation */}
          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold flex items-center">
                <DollarSign className="mr-2" size={20} />
                Compensation
              </h3>
            </CardHeader>
            <CardBody>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Base Salary (LKR)"
                  type="number"
                  min="0"
                  value={formData.compensation.baseSalary}
                  onChange={(e) => handleInputChange('compensation', 'baseSalary', parseFloat(e.target.value))}
                />
                <div>
                  <label className="form-label">Pay Frequency</label>
                  <select
                    className="form-input"
                    value={formData.compensation.payFrequency}
                    onChange={(e) => handleInputChange('compensation', 'payFrequency', e.target.value)}
                  >
                    <option value="monthly">Monthly</option>
                    <option value="weekly">Weekly</option>
                    <option value="bi-weekly">Bi-weekly</option>
                  </select>
                </div>
              </div>
            </CardBody>
          </Card>

          {/* Account */}
          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold flex items-center">
                <Mail className="mr-2" size={20} />
                Account Information
              </h3>
            </CardHeader>
            <CardBody>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleTopLevelChange('email', e.target.value)}
                />
                <div>
                  <label className="form-label">Role</label>
                  <select
                    className="form-input"
                    value={formData.role}
                    onChange={(e) => handleTopLevelChange('role', e.target.value)}
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            </CardBody>
          </Card>
        </form>
      ) : (
        <>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Profile header card */}
            <Card>
              <CardBody>
                <div className="flex items-center space-x-6">
                  <div className="w-20 h-20 bg-primary-100 rounded-full flex items-center justify-center">
                    <span className="text-2xl font-bold text-primary-600">
                      {employee.personalInfo?.firstName?.charAt(0)}
                      {employee.personalInfo?.lastName?.charAt(0)}
                    </span>
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900">{fullName}</h2>
                    <p className="text-gray-600 capitalize">{employee.employmentInfo?.position}</p>
                    <p className="text-sm text-gray-500">{employee.employmentInfo?.department}</p>
                  </div>
                </div>
              </CardBody>
            </Card>

            {/* Personal */}
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold flex items-center">
                  <User className="mr-2" size={20} />
                  Personal Information
                </h3>
              </CardHeader>
              <CardBody>
                <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <dt className="text-sm text-gray-500">Phone</dt>
                    <dd className="font-medium">{employee.personalInfo?.phone || 'N/A'}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-gray-500">Date of Birth</dt>
                    <dd className="font-medium">{formatDate(employee.personalInfo?.dateOfBirth)}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-gray-500">Gender</dt>
                    <dd className="font-medium capitalize">{employee.personalInfo?.gender || 'N/A'}</dd>
                  </div>
                  <div className="md:col-span-2">
                    <dt className="text-sm text-gray-500 flex items-center">
                      <MapPin size={14} className="mr-1" /> Address
                    </dt>
                    <dd className="font-medium">
                      {[
                        employee.personalInfo?.address?.street,
                        employee.personalInfo?.address?.city,
                        employee.personalInfo?.address?.state,
                        employee.personalInfo?.address?.country,
                        employee.personalInfo?.address?.zipCode
                      ].filter(Boolean).join(', ') || 'N/A'}
                    </dd>
                  </div>
                </dl>
              </CardBody>
            </Card>

            {/* Employment */}
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold flex items-center">
                  <Briefcase className="mr-2" size={20} />
                  Employment Details
                </h3>
              </CardHeader>
              <CardBody>
                <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <dt className="text-sm text-gray-500">Employee ID</dt>
                    <dd className="font-medium">{employee.employeeId}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-gray-500">Branch</dt>
                    <dd className="font-medium">
                      {getBranchName(employee.employmentInfo?.branchId)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-gray-500">Employment Type</dt>
                    <dd className="font-medium capitalize">
                      {employee.employmentInfo?.employmentType?.replace('-', ' ') || 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-gray-500 flex items-center">
                      <Calendar size={14} className="mr-1" /> Joining Date
                    </dt>
                    <dd className="font-medium">{formatDate(employee.employmentInfo?.joiningDate)}</dd>
                  </div>
                  {employee.employmentInfo?.manager && (
                    <div>
                      <dt className="text-sm text-gray-500">Manager</dt>
                      <dd className="font-medium">
                        {employee.employmentInfo.manager.personalInfo?.firstName}{' '}
                        {employee.employmentInfo.manager.personalInfo?.lastName}
                      </dd>
                    </div>
                  )}
                </dl>
              </CardBody>
            </Card>

            {/* Compensation */}
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold flex items-center">
                  <DollarSign className="mr-2" size={20} />
                  Compensation
                </h3>
              </CardHeader>
              <CardBody>
                <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <dt className="text-sm text-gray-500">Base Salary</dt>
                    <dd className="font-medium text-lg">
                      {formatCurrency(employee.salaryInfo?.baseSalary, employee.salaryInfo?.currency)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-gray-500">Pay Frequency</dt>
                    <dd className="font-medium capitalize">
                      {employee.salaryInfo?.payFrequency?.replace('-', ' ') || 'N/A'}
                    </dd>
                  </div>
                </dl>
              </CardBody>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold">Account</h3>
              </CardHeader>
              <CardBody>
                <dl className="space-y-3">
                  <div>
                    <dt className="text-sm text-gray-500">Email</dt>
                    <dd className="font-medium">{employee.user?.email || 'N/A'}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-gray-500">Role</dt>
                    <dd>
                      <Badge variant="primary" className="capitalize">
                        {employee.user?.role?.replace('_', ' ') || 'N/A'}
                      </Badge>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-gray-500">Account Status</dt>
                    <dd>
                      <Badge variant={employee.user?.isActive ? 'success' : 'danger'}>
                        {employee.user?.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </dd>
                  </div>
                </dl>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <h3 className="text-lg font-semibold">Leave Balance</h3>
              </CardHeader>
              <CardBody>
                <dl className="space-y-3">
                  <div className="flex justify-between">
                    <dt className="text-gray-600">Annual</dt>
                    <dd className="font-medium">{employee.leaveBalance?.annual ?? 0} days</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-600">Sick</dt>
                    <dd className="font-medium">{employee.leaveBalance?.sick ?? 0} days</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-600">Casual</dt>
                    <dd className="font-medium">{employee.leaveBalance?.casual ?? 0} days</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-600">Personal</dt>
                    <dd className="font-medium">{employee.leaveBalance?.personal ?? 0} days</dd>
                  </div>
                </dl>
              </CardBody>
            </Card>
          </div>
        </div>

        {canManage && (
          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold">Leave History</h3>
            </CardHeader>
            <CardBody className="p-0">
              <div className="overflow-x-auto">
                <table className="table table-striped">
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Duration</th>
                      <th>Days</th>
                      <th>Status</th>
                      <th>Document</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(employeeLeavesData?.data || []).length === 0 ? (
                      <tr>
                        <td colSpan="6" className="text-center py-6 text-gray-500">
                          No leave records for this employee
                        </td>
                      </tr>
                    ) : (
                      (employeeLeavesData?.data || []).map((leave) => (
                        <tr key={leave.id}>
                          <td className="capitalize">{leave.leaveType}</td>
                          <td>
                            {moment(leave.startDate).format('MMM DD')} – {moment(leave.endDate).format('MMM DD, YYYY')}
                          </td>
                          <td>{leave.numberOfDays}</td>
                          <td>
                            <Badge variant={getLeaveStatusColor(leave.status)}>{leave.status}</Badge>
                          </td>
                          <td>
                            {leave.documents?.[0] ? (
                              <a
                                href={`${FILE_BASE}${leave.documents[0].url}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary-600 hover:underline text-sm"
                              >
                                {leave.documents[0].name}
                              </a>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>
                          <td>{leave.reason}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>
        )}
        </>
      )}
    </div>
  );
};

export default EmployeeProfile;
