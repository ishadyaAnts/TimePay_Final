import React, { useState, useMemo } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { leaveAPI, employeeAPI } from '../../services/api';
import { Card, CardHeader, CardBody } from '../../components/UI/Card';
import Button from '../../components/UI/Button';
import Input from '../../components/UI/Input';
import Modal from '../../components/UI/Modal';
import Badge from '../../components/UI/Badge';
import { Plus } from 'lucide-react';
import { toast } from 'react-toastify';
import moment from 'moment';

const MANAGER_ROLES = ['admin', 'hr_manager', 'branch_manager'];
const FILE_BASE = (process.env.REACT_APP_API_URL || 'http://localhost:5001/api').replace(/\/api\/?$/, '');

const LEAVE_TYPES = [
  { value: '', label: 'All types' },
  { value: 'annual', label: 'Annual Leave' },
  { value: 'sick', label: 'Sick Leave' },
  { value: 'casual', label: 'Casual Leave' },
  { value: 'personal', label: 'Personal Leave' },
  { value: 'unpaid', label: 'Unpaid Leave' }
];

const CREATE_LEAVE_TYPES = LEAVE_TYPES.filter((t) => t.value);

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled', label: 'Cancelled' }
];

const filterLeaves = (leaves, filters) => {
  if (!leaves?.length) return [];
  return leaves.filter((leave) => {
    if (filters.status && leave.status !== filters.status) return false;
    if (filters.leaveType && leave.leaveType !== filters.leaveType) return false;
    if (filters.dateFrom && moment(leave.endDate).isBefore(filters.dateFrom, 'day')) return false;
    if (filters.dateTo && moment(leave.startDate).isAfter(filters.dateTo, 'day')) return false;
    return true;
  });
};

const LeaveFilters = ({ filters, onChange }) => (
  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 border-b border-gray-100">
    <div>
      <label className="form-label">Status</label>
      <select
        className="form-input"
        value={filters.status}
        onChange={(e) => onChange({ ...filters, status: e.target.value })}
      >
        {STATUS_OPTIONS.map((opt) => (
          <option key={opt.value || 'all-status'} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </div>
    <div>
      <label className="form-label">Leave Type</label>
      <select
        className="form-input"
        value={filters.leaveType}
        onChange={(e) => onChange({ ...filters, leaveType: e.target.value })}
      >
        {LEAVE_TYPES.map((opt) => (
          <option key={opt.value || 'all-types'} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </div>
    <Input
      label="From Date"
      type="date"
      value={filters.dateFrom}
      onChange={(e) => onChange({ ...filters, dateFrom: e.target.value })}
    />
    <Input
      label="To Date"
      type="date"
      value={filters.dateTo}
      onChange={(e) => onChange({ ...filters, dateTo: e.target.value })}
    />
  </div>
);

const Leaves = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isManager = MANAGER_ROLES.includes(user?.role);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [sickDocument, setSickDocument] = useState(null);
  const [filters, setFilters] = useState({
    status: '',
    leaveType: '',
    dateFrom: '',
    dateTo: ''
  });
  const [leaveForm, setLeaveForm] = useState({
    employeeId: '',
    leaveType: 'annual',
    startDate: '',
    endDate: '',
    reason: ''
  });

  const { data: myLeaves } = useQuery(
    'myLeaves',
    () => leaveAPI.getMyLeaves(),
    { enabled: !isManager }
  );

  const { data: allLeaves } = useQuery(
    'allLeaves',
    () => leaveAPI.getAll(),
    { enabled: isManager }
  );

  const { data: pendingLeaves } = useQuery(
    'pendingLeaves',
    leaveAPI.getPending,
    { enabled: isManager }
  );

  const { data: employees } = useQuery(
    'employees',
    () => employeeAPI.getAll(),
    { enabled: isManager && showCreateModal }
  );

  const resetCreateForm = () => {
    setLeaveForm({ employeeId: '', leaveType: 'annual', startDate: '', endDate: '', reason: '' });
    setSickDocument(null);
  };

  const createLeaveMutation = useMutation(
    (data) => leaveAPI.applyOnBehalf(data),
    {
      onSuccess: () => {
        toast.success('Leave request created and pending approval');
        setShowCreateModal(false);
        resetCreateForm();
        queryClient.invalidateQueries('allLeaves');
        queryClient.invalidateQueries('pendingLeaves');
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to create leave request');
      }
    }
  );

  const approveLeaveMutation = useMutation(
    (id) => leaveAPI.approve(id, {}),
    {
      onSuccess: () => {
        toast.success('Leave approved successfully');
        queryClient.invalidateQueries('allLeaves');
        queryClient.invalidateQueries('pendingLeaves');
        queryClient.invalidateQueries('myLeaves');
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to approve leave');
      }
    }
  );

  const rejectLeaveMutation = useMutation(
    ({ id, reason }) => leaveAPI.reject(id, { reason }),
    {
      onSuccess: () => {
        toast.success('Leave rejected');
        setShowRejectModal(false);
        setRejectTarget(null);
        setRejectReason('');
        queryClient.invalidateQueries('allLeaves');
        queryClient.invalidateQueries('pendingLeaves');
        queryClient.invalidateQueries('myLeaves');
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to reject leave');
      }
    }
  );

  const getStatusColor = (status) => {
    switch (status) {
      case 'approved': return 'success';
      case 'rejected': return 'danger';
      case 'pending': return 'warning';
      case 'cancelled': return 'secondary';
      default: return 'secondary';
    }
  };

  const canProcessLeave = (leave) => {
    if (!isManager) return false;
    if (leave.requiresAdminApproval && user?.role !== 'admin') return false;
    return true;
  };

  const handleCreateLeave = (e) => {
    e.preventDefault();
    if (!leaveForm.employeeId || !leaveForm.startDate || !leaveForm.endDate || !leaveForm.reason.trim()) {
      toast.error('Please fill in all required fields');
      return;
    }
    if (leaveForm.leaveType === 'sick' && !sickDocument) {
      toast.error('Medical document is required for sick leave');
      return;
    }
    createLeaveMutation.mutate({
      employeeId: parseInt(leaveForm.employeeId, 10),
      leaveType: leaveForm.leaveType,
      startDate: leaveForm.startDate,
      endDate: leaveForm.endDate,
      reason: leaveForm.reason,
      leaveDocument: sickDocument
    });
  };

  const openRejectModal = (leave) => {
    setRejectTarget(leave);
    setRejectReason('');
    setShowRejectModal(true);
  };

  const handleReject = (e) => {
    e.preventDefault();
    if (!rejectReason.trim()) {
      toast.error('Rejection reason is required');
      return;
    }
    rejectLeaveMutation.mutate({ id: rejectTarget.id, reason: rejectReason });
  };

  const getEmployeeName = (leave) => {
    const emp = leave.employee?.personalInfo;
    return emp ? `${emp.firstName} ${emp.lastName}` : 'Unknown';
  };

  const renderDocumentLink = (leave) => {
    const doc = leave.documents?.[0];
    if (!doc) return <span className="text-gray-400">—</span>;
    return (
      <a
        href={`${FILE_BASE}${doc.url}`}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary-600 hover:underline text-sm"
      >
        {doc.name}
      </a>
    );
  };

  const renderLeaveTable = (leaves, showEmployee = false, showActions = false) => (
    <div className="overflow-x-auto">
      <table className="table table-striped">
        <thead>
          <tr>
            {showEmployee && <th>Employee</th>}
            <th>Leave Type</th>
            <th>Duration</th>
            <th>Days</th>
            <th>Reason</th>
            <th>Document</th>
            <th>Status</th>
            <th>Applied On</th>
            {showActions && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {leaves?.length === 0 ? (
            <tr>
              <td colSpan={showEmployee ? (showActions ? 9 : 8) : (showActions ? 8 : 7)} className="text-center py-6 text-gray-500">
                No leave requests found
              </td>
            </tr>
          ) : leaves?.map((leave) => (
            <tr key={leave.id}>
              {showEmployee && <td>{getEmployeeName(leave)}</td>}
              <td className="capitalize">{leave.leaveType}</td>
              <td>
                {moment(leave.startDate).format('MMM DD')} – {moment(leave.endDate).format('MMM DD, YYYY')}
              </td>
              <td>{leave.numberOfDays}</td>
              <td>{leave.reason}</td>
              <td>{renderDocumentLink(leave)}</td>
              <td>
                <div className="flex items-center gap-2">
                  <Badge variant={getStatusColor(leave.status)}>{leave.status}</Badge>
                  {leave.requiresAdminApproval && leave.status === 'pending' && (
                    <Badge variant="secondary">Admin approval</Badge>
                  )}
                </div>
              </td>
              <td>{moment(leave.createdAt).format('MMM DD, YYYY')}</td>
              {showActions && (
                <td>
                  {leave.status === 'pending' && canProcessLeave(leave) ? (
                    <div className="flex space-x-2">
                      <Button
                        size="sm"
                        variant="success"
                        onClick={() => approveLeaveMutation.mutate(leave.id)}
                        loading={approveLeaveMutation.isLoading}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => openRejectModal(leave)}
                      >
                        Reject
                      </Button>
                    </div>
                  ) : (
                    <span className="text-sm text-gray-400">—</span>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const pendingList = useMemo(
    () => filterLeaves(pendingLeaves?.data || [], filters),
    [pendingLeaves, filters]
  );
  const allList = useMemo(
    () => filterLeaves(allLeaves?.data || [], filters),
    [allLeaves, filters]
  );
  const myList = useMemo(
    () => filterLeaves(myLeaves?.data || [], filters),
    [myLeaves, filters]
  );
  const employeeName = user?.employee?.personalInfo
    ? `${user.employee.personalInfo.firstName} ${user.employee.personalInfo.lastName}`
    : user?.email;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Leave Management</h1>
          <p className="text-gray-600">
            {isManager
              ? 'Create leave requests on behalf of employees and process approvals'
              : `Viewing leave history for ${employeeName}`}
          </p>
        </div>
        {isManager && (
          <Button variant="primary" className="flex items-center" onClick={() => setShowCreateModal(true)}>
            <Plus size={16} className="mr-2" />
            Create Leave Request
          </Button>
        )}
      </div>

      {isManager && (
        <>
          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold">Pending Approvals ({pendingList.length})</h3>
            </CardHeader>
            <LeaveFilters filters={filters} onChange={setFilters} />
            <CardBody className="p-0">
              {renderLeaveTable(pendingList, true, true)}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold">All Leave Requests ({allList.length})</h3>
            </CardHeader>
            <LeaveFilters filters={filters} onChange={setFilters} />
            <CardBody className="p-0">
              {renderLeaveTable(allList, true, false)}
            </CardBody>
          </Card>
        </>
      )}

      {!isManager && (
        <Card>
          <CardHeader>
            <h3 className="text-lg font-semibold">My Leave History ({myList.length})</h3>
          </CardHeader>
          <LeaveFilters filters={filters} onChange={setFilters} />
          <CardBody className="p-0">
            {myList.length === 0 ? (
              <p className="p-6 text-gray-500 text-center">
                No leave records yet. Please contact HR or your branch manager to request leave.
              </p>
            ) : (
              renderLeaveTable(myList, false, false)
            )}
          </CardBody>
        </Card>
      )}

      <Modal
        isOpen={showCreateModal}
        onRequestClose={() => setShowCreateModal(false)}
        title="Create Leave Request"
        size="md"
      >
        <form onSubmit={handleCreateLeave} className="space-y-4">
          <div>
            <label className="form-label">Employee *</label>
            <select
              className="form-input"
              value={leaveForm.employeeId}
              onChange={(e) => setLeaveForm({ ...leaveForm, employeeId: e.target.value })}
              required
            >
              <option value="">Select employee</option>
              {(employees?.data || []).map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.personalInfo?.firstName} {emp.personalInfo?.lastName} ({emp.employeeId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">Leave Type *</label>
            <select
              className="form-input"
              value={leaveForm.leaveType}
              onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}
              required
            >
              {CREATE_LEAVE_TYPES.map((type) => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Start Date *"
              type="date"
              value={leaveForm.startDate}
              onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
              required
            />
            <Input
              label="End Date *"
              type="date"
              value={leaveForm.endDate}
              onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
              required
            />
          </div>

          <div>
            <label className="form-label">Reason *</label>
            <textarea
              className="form-input"
              rows="3"
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
              placeholder="Reason for leave..."
              required
            />
          </div>

          {leaveForm.leaveType === 'sick' && (
            <div>
              <label className="form-label">Medical Document *</label>
              <input
                type="file"
                className="form-input"
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                onChange={(e) => setSickDocument(e.target.files?.[0] || null)}
                required
              />
              <p className="text-xs text-gray-500 mt-1">PDF or image file (max 10MB)</p>
            </div>
          )}

          {user?.role === 'hr_manager' && (
            <p className="text-sm text-amber-600 bg-amber-50 p-3 rounded">
              Requests entered by HR require admin approval.
            </p>
          )}

          <div className="flex justify-end space-x-2">
            <Button type="button" variant="secondary" onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={createLeaveMutation.isLoading}>
              Submit as Pending
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={showRejectModal}
        onRequestClose={() => setShowRejectModal(false)}
        title="Reject Leave Request"
        size="md"
      >
        <form onSubmit={handleReject} className="space-y-4">
          <p className="text-sm text-gray-600">
            Rejecting leave for <strong>{rejectTarget && getEmployeeName(rejectTarget)}</strong>
          </p>
          <div>
            <label className="form-label">Rejection Reason *</label>
            <textarea
              className="form-input"
              rows="3"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Provide a reason for rejection..."
              required
            />
          </div>
          <div className="flex justify-end space-x-2">
            <Button type="button" variant="secondary" onClick={() => setShowRejectModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={rejectLeaveMutation.isLoading}>
              Confirm Reject
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Leaves;
