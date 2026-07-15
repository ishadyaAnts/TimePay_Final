import React, { useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { attendanceAPI, employeeAPI } from '../../services/api';
import { Card, CardHeader, CardBody } from '../../components/UI/Card';
import Button from '../../components/UI/Button';
import Input from '../../components/UI/Input';
import Modal from '../../components/UI/Modal';
import { Clock, Calendar, Plus } from 'lucide-react';
import { toast } from 'react-toastify';
import moment from 'moment';

const MANAGER_VIEW_ROLES = ['admin', 'owner', 'accountant', 'hr_manager', 'branch_manager'];
const MARK_ATTENDANCE_ROLES = ['admin', 'owner', 'hr_manager', 'branch_manager', 'supervisor'];

const STATUS_OPTIONS = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'on-leave', label: 'On Leave' }
];

const getEmployeeName = (record) => {
  const emp = record?.employee;
  if (!emp) return 'Unknown';
  if (emp.personalInfo) {
    return `${emp.personalInfo.firstName || ''} ${emp.personalInfo.lastName || ''}`.trim();
  }
  return `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || 'Unknown';
};

const getClockIn = (record) => record?.clockIn || record?.clock_in;
const getClockOut = (record) => record?.clockOut || record?.clock_out;
const getTotalHours = (record) =>
  Number(record?.totalHours ?? record?.regularHours ?? record?.regular_hours ?? 0);

const formatHours = (value) => Number(value || 0).toFixed(1);

const buildEmployeeSummaries = (records) => {
  const map = {};
  (records || []).forEach((record) => {
    const key = record.employeeId || record.employee_id || getEmployeeName(record);
    if (!map[key]) {
      map[key] = {
        name: getEmployeeName(record),
        present: 0,
        onLeave: 0,
        absent: 0,
        hours: 0
      };
    }
    if (record.status === 'present') map[key].present += 1;
    else if (record.status === 'on-leave') map[key].onLeave += 1;
    else if (record.status === 'absent') map[key].absent += 1;
    map[key].hours += getTotalHours(record);
  });
  return Object.values(map).sort((a, b) => a.name.localeCompare(b.name));
};

const Attendance = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const hasEmployeeProfile = Boolean(user?.employee);
  const canViewAll = MANAGER_VIEW_ROLES.includes(user?.role);
  const canMarkAttendance = MARK_ATTENDANCE_ROLES.includes(user?.role);

  const [selectedMonth, setSelectedMonth] = useState(moment().format('YYYY-MM'));
  const [showMarkModal, setShowMarkModal] = useState(false);
  const [markForm, setMarkForm] = useState({
    employeeId: '',
    date: moment().format('YYYY-MM-DD'),
    status: 'present',
    clockIn: '09:00',
    clockOut: '17:00',
    notes: ''
  });

  const monthStart = moment(selectedMonth, 'YYYY-MM').startOf('month').format('YYYY-MM-DD');
  const monthEnd = moment(selectedMonth, 'YYYY-MM').endOf('month').format('YYYY-MM-DD');
  const monthLabel = moment(selectedMonth, 'YYYY-MM').format('MMMM YYYY');

  const { data: myAttendance } = useQuery(
    ['myAttendance', selectedMonth],
    () => attendanceAPI.getMyAttendance({ startDate: monthStart, endDate: monthEnd }),
    { enabled: hasEmployeeProfile }
  );

  const { data: allAttendance } = useQuery(
    ['allAttendance', selectedMonth],
    () => attendanceAPI.getAll({ startDate: monthStart, endDate: monthEnd }),
    { enabled: canViewAll }
  );

  const { data: employees } = useQuery(
    'employees',
    () => employeeAPI.getAll(),
    { enabled: canMarkAttendance && showMarkModal }
  );

  const invalidateAttendance = () => {
    queryClient.invalidateQueries('myAttendance');
    queryClient.invalidateQueries('allAttendance');
  };

  const clockInMutation = useMutation(
    () => attendanceAPI.clockIn({ workType: 'office' }),
    {
      onSuccess: () => {
        toast.success('Clocked in successfully!');
        invalidateAttendance();
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to clock in');
      }
    }
  );

  const clockOutMutation = useMutation(
    () => attendanceAPI.clockOut({ breakTime: 60 }),
    {
      onSuccess: () => {
        toast.success('Clocked out successfully!');
        invalidateAttendance();
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to clock out');
      }
    }
  );

  const markAttendanceMutation = useMutation(
    (payload) => attendanceAPI.markAttendance(payload),
    {
      onSuccess: () => {
        toast.success('Attendance saved');
        setShowMarkModal(false);
        setMarkForm({
          employeeId: '',
          date: moment().format('YYYY-MM-DD'),
          status: 'present',
          clockIn: '09:00',
          clockOut: '17:00',
          notes: ''
        });
        invalidateAttendance();
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to save attendance');
      }
    }
  );

  const attendanceData = Array.isArray(myAttendance?.data)
    ? myAttendance.data
    : (myAttendance?.data?.attendance || []);

  const summary = myAttendance?.data?.summary;
  const allRecords = allAttendance?.data || [];
  const employeeSummaries = useMemo(() => buildEmployeeSummaries(allRecords), [allRecords]);

  const todayAttendance = attendanceData.find((a) =>
    moment(a.date).isSame(moment(), 'day')
  );

  const todayClockIn = getClockIn(todayAttendance);
  const todayClockOut = getClockOut(todayAttendance);

  const handleMarkSubmit = (e) => {
    e.preventDefault();
    if (!markForm.employeeId || !markForm.date) {
      toast.error('Employee and date are required');
      return;
    }

    const payload = {
      employeeId: parseInt(markForm.employeeId, 10),
      date: markForm.date,
      status: markForm.status,
      notes: markForm.notes
    };

    if (markForm.status === 'present') {
      payload.clockIn = `${markForm.date}T${markForm.clockIn}:00`;
      payload.clockOut = `${markForm.date}T${markForm.clockOut}:00`;
      payload.breakTime = 60;
    }

    markAttendanceMutation.mutate(payload);
  };

  const renderStatusBadge = (status) => (
    <span className={`px-2 py-1 rounded-full text-xs font-medium capitalize ${
      status === 'present' ? 'bg-green-100 text-green-800' :
      status === 'absent' ? 'bg-red-100 text-red-800' :
      status === 'on-leave' ? 'bg-blue-100 text-blue-800' :
      'bg-yellow-100 text-yellow-800'
    }`}>
      {status?.replace('-', ' ')}
    </span>
  );

  const historyRecords = canViewAll ? allRecords : attendanceData;
  const historyTitle = canViewAll ? `All Employee Attendance — ${monthLabel}` : `My Attendance History — ${monthLabel}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Attendance</h1>
          <p className="text-gray-600">
            {hasEmployeeProfile
              ? 'Clock in and out to record your working hours'
              : 'Review employee attendance for the selected month'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="w-auto"
          />
          {canMarkAttendance && (
            <Button variant="primary" onClick={() => setShowMarkModal(true)}>
              <Plus size={16} className="mr-2" />
              Mark Attendance
            </Button>
          )}
        </div>
      </div>

      {hasEmployeeProfile && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold flex items-center">
                <Clock className="mr-2" size={20} />
                Today&apos;s Attendance
              </h3>
            </CardHeader>
            <CardBody>
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-gray-600">Clock In:</span>
                  <span className="font-medium">
                    {todayClockIn ? moment(todayClockIn).format('HH:mm') : 'Not clocked in'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-600">Clock Out:</span>
                  <span className="font-medium">
                    {todayClockOut ? moment(todayClockOut).format('HH:mm') : 'Not clocked out'}
                  </span>
                </div>
                <div className="flex space-x-2 pt-4">
                  {!todayClockIn ? (
                    <Button
                      onClick={() => clockInMutation.mutate()}
                      loading={clockInMutation.isLoading}
                      variant="success"
                      className="flex-1"
                    >
                      Clock In
                    </Button>
                  ) : !todayClockOut ? (
                    <Button
                      onClick={() => clockOutMutation.mutate()}
                      loading={clockOutMutation.isLoading}
                      variant="danger"
                      className="flex-1"
                    >
                      Clock Out
                    </Button>
                  ) : (
                    <div className="w-full text-center text-green-600 font-medium">
                      Day completed!
                    </div>
                  )}
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <h3 className="text-lg font-semibold flex items-center">
                <Calendar className="mr-2" size={20} />
                {monthLabel} Summary
              </h3>
            </CardHeader>
            <CardBody>
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-gray-600">Present Days:</span>
                  <span className="font-medium text-green-600">
                    {summary?.presentDays ?? attendanceData.filter((a) => a.status === 'present').length}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-600">On Leave:</span>
                  <span className="font-medium text-blue-600">
                    {summary?.leaveDays ?? attendanceData.filter((a) => a.status === 'on-leave').length}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-600">Absent Days:</span>
                  <span className="font-medium text-red-600">
                    {summary?.absentDays ?? attendanceData.filter((a) => a.status === 'absent').length}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-600">Regular Hours:</span>
                  <span className="font-medium">
                    {formatHours(
                      summary?.totalRegularHours ??
                      attendanceData.reduce((sum, a) => sum + getTotalHours(a), 0)
                    )}h
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-600">Overtime Hours:</span>
                  <span className="font-medium">
                    {formatHours(
                      summary?.totalOvertimeHours ??
                      attendanceData.reduce((sum, a) => sum + Number(a.overtimeHours || a.overtime_hours || 0), 0)
                    )}h
                  </span>
                </div>
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      {canViewAll && (
        <Card>
          <CardHeader>
            <h3 className="text-lg font-semibold">Monthly Summary by Employee — {monthLabel}</h3>
          </CardHeader>
          <CardBody className="p-0">
            <div className="overflow-x-auto">
              <table className="table table-striped">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Present</th>
                    <th>On Leave</th>
                    <th>Absent</th>
                    <th>Total Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {employeeSummaries.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center py-6 text-gray-500">
                        No attendance records for this month
                      </td>
                    </tr>
                  ) : (
                    employeeSummaries.map((row) => (
                      <tr key={row.name}>
                        <td>{row.name}</td>
                        <td>{row.present}</td>
                        <td>{row.onLeave}</td>
                        <td>{row.absent}</td>
                        <td>{formatHours(row.hours)}h</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader>
          <h3 className="text-lg font-semibold">{historyTitle}</h3>
        </CardHeader>
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="table table-striped">
              <thead>
                <tr>
                  <th>Date</th>
                  {canViewAll && <th>Employee</th>}
                  <th>Clock In</th>
                  <th>Clock Out</th>
                  <th>Hours</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {historyRecords.length === 0 ? (
                  <tr>
                    <td colSpan={canViewAll ? 6 : 5} className="text-center py-6 text-gray-500">
                      No attendance records for this month
                    </td>
                  </tr>
                ) : (
                  historyRecords.map((record) => (
                    <tr key={record.id || `${record.employeeId}-${record.date}`}>
                      <td>{moment(record.date).format('MMM DD, YYYY')}</td>
                      {canViewAll && <td>{getEmployeeName(record)}</td>}
                      <td>
                        {getClockIn(record) ? moment(getClockIn(record)).format('HH:mm') : '-'}
                      </td>
                      <td>
                        {getClockOut(record) ? moment(getClockOut(record)).format('HH:mm') : '-'}
                      </td>
                      <td>{getTotalHours(record) > 0 ? `${formatHours(getTotalHours(record))}h` : '-'}</td>
                      <td>{renderStatusBadge(record.status)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      <Modal
        isOpen={showMarkModal}
        onRequestClose={() => setShowMarkModal(false)}
        title="Mark Attendance"
        size="md"
      >
        <form onSubmit={handleMarkSubmit} className="space-y-4">
          <div>
            <label className="form-label">Employee *</label>
            <select
              className="form-input"
              value={markForm.employeeId}
              onChange={(e) => setMarkForm({ ...markForm, employeeId: e.target.value })}
              required
            >
              <option value="">Select employee</option>
              {(employees?.data || employees || []).map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.personalInfo?.firstName} {emp.personalInfo?.lastName} ({emp.employeeId})
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Date *"
            type="date"
            value={markForm.date}
            onChange={(e) => setMarkForm({ ...markForm, date: e.target.value })}
            required
          />

          <div>
            <label className="form-label">Status *</label>
            <select
              className="form-input"
              value={markForm.status}
              onChange={(e) => setMarkForm({ ...markForm, status: e.target.value })}
              required
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {markForm.status === 'present' && (
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Clock In"
                type="time"
                value={markForm.clockIn}
                onChange={(e) => setMarkForm({ ...markForm, clockIn: e.target.value })}
              />
              <Input
                label="Clock Out"
                type="time"
                value={markForm.clockOut}
                onChange={(e) => setMarkForm({ ...markForm, clockOut: e.target.value })}
              />
            </div>
          )}

          <div>
            <label className="form-label">Notes</label>
            <textarea
              className="form-input"
              rows="2"
              value={markForm.notes}
              onChange={(e) => setMarkForm({ ...markForm, notes: e.target.value })}
              placeholder="Optional note..."
            />
          </div>

          <p className="text-xs text-gray-500">
            If a record already exists for this date, it will be updated.
          </p>

          <div className="flex justify-end space-x-2">
            <Button type="button" variant="secondary" onClick={() => setShowMarkModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={markAttendanceMutation.isLoading}>
              Save
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Attendance;
