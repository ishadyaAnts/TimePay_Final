import React, { useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { payrollAPI, branchAPI } from '../../services/api';
import { Card, CardHeader, CardBody } from '../../components/UI/Card';
import Button from '../../components/UI/Button';
import Input from '../../components/UI/Input';
import Badge from '../../components/UI/Badge';
import PayrollModal from '../../components/Payroll/PayrollModal';
import { Download, DollarSign } from 'lucide-react';
import { toast } from 'react-toastify';
import moment from 'moment';

const PAYROLL_MANAGER_ROLES = ['admin', 'owner', 'hr_manager', 'accountant'];

const formatMoney = (amount) => `Rs. ${Number(amount || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const getEmployeeName = (payroll) => {
  const emp = payroll?.employee;
  if (!emp) return 'Unknown';
  if (emp.personalInfo) {
    return `${emp.personalInfo.firstName || ''} ${emp.personalInfo.lastName || ''}`.trim();
  }
  return `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || 'Unknown';
};

const getBranchName = (payroll, branchMap) => {
  const branchId = payroll.branchId || payroll.employee?.employmentInfo?.branchId;
  return branchMap[branchId] || '—';
};

const Payroll = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isManager = PAYROLL_MANAGER_ROLES.includes(user?.role);
  const hasEmployeeProfile = Boolean(user?.employee);

  const [selectedMonth, setSelectedMonth] = useState(moment().format('YYYY-MM'));
  const [showPayrollModal, setShowPayrollModal] = useState(false);

  const month = moment(selectedMonth, 'YYYY-MM').month() + 1;
  const year = moment(selectedMonth, 'YYYY-MM').year();
  const monthLabel = moment(selectedMonth, 'YYYY-MM').format('MMMM YYYY');

  const { data: myPayslips } = useQuery(
    'myPayslips',
    payrollAPI.getMyPayslips,
    { enabled: hasEmployeeProfile && !isManager }
  );

  const { data: allPayrolls, isLoading } = useQuery(
    ['allPayrolls', selectedMonth],
    () => payrollAPI.getAll({ month, year }),
    { enabled: isManager }
  );

  const { data: branchesData } = useQuery('branches', branchAPI.getAll, { enabled: isManager });

  const branchMap = useMemo(() => {
    const map = {};
    (branchesData?.data || []).forEach((branch) => {
      map[branch.id] = branch.name;
    });
    return map;
  }, [branchesData]);

  const bulkGenerateMutation = useMutation(
    () => payrollAPI.bulkGenerate({ month, year }),
    {
      onSuccess: (response) => {
        const results = response?.data?.results || [];
        const warnings = response?.data?.warnings || [];
        const successCount = results.filter((r) => r.status === 'success').length;
        const skipped = results.filter((r) => r.status === 'already_exists').length;
        toast.success(`Payroll generated for ${successCount} employee(s)${skipped ? `, ${skipped} already existed` : ''}`);
        if (warnings.length > 0) {
          const totalUnmarked = warnings.reduce((sum, w) => sum + w.unmarkedDays, 0);
          toast.warn(
            `${warnings.length} employee(s) had unmarked weekdays (${totalUnmarked} day(s) total) — counted as absent`,
            { autoClose: 8000 }
          );
        }
        queryClient.invalidateQueries('allPayrolls');
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to generate payroll');
      }
    }
  );

  const payrollList = isManager ? (allPayrolls?.data || []) : (myPayslips?.data || []);

  const totals = useMemo(() => ({
    gross: payrollList.reduce((sum, p) => sum + Number(p.grossSalary || 0), 0),
    net: payrollList.reduce((sum, p) => sum + Number(p.netSalary || 0), 0),
    deductions: payrollList.reduce((sum, p) => sum + Number(p.totalDeductions || 0), 0)
  }), [payrollList]);

  const handleDownloadPayslip = async (payslipId) => {
    try {
      const response = await payrollAPI.downloadPayslip(payslipId);
      const blob = response.data;
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `payslip_${payslipId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      toast.error('Failed to download payslip');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Payroll</h1>
          <p className="text-gray-600">
            {isManager
              ? `Review calculated salaries for ${monthLabel}`
              : 'View your payslips and salary information'}
          </p>
        </div>
        {isManager && (
          <div className="flex flex-wrap items-center gap-3">
            <Input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-auto"
            />
            <Button
              variant="primary"
              onClick={() => bulkGenerateMutation.mutate()}
              loading={bulkGenerateMutation.isLoading}
            >
              <DollarSign size={16} className="mr-2" />
              Generate All
            </Button>
            <Button variant="secondary" onClick={() => setShowPayrollModal(true)}>
              Generate One
            </Button>
          </div>
        )}
      </div>

      {isManager && payrollList.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardBody>
              <p className="text-sm text-gray-600">Total Gross</p>
              <p className="text-xl font-bold">{formatMoney(totals.gross)}</p>
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <p className="text-sm text-gray-600">Total Deductions</p>
              <p className="text-xl font-bold text-red-600">{formatMoney(totals.deductions)}</p>
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <p className="text-sm text-gray-600">Total Net Pay</p>
              <p className="text-xl font-bold text-green-600">{formatMoney(totals.net)}</p>
            </CardBody>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <h3 className="text-lg font-semibold">
            {isManager ? `Payroll — ${monthLabel}` : 'My Payslips'}
          </h3>
        </CardHeader>
        <CardBody className="p-0">
          <div className="overflow-x-auto">
            <table className="table table-striped">
              <thead>
                <tr>
                  {isManager && <th>Employee</th>}
                  {isManager && <th>Branch</th>}
                  {isManager && <th>Present</th>}
                  {isManager && <th>On Leave</th>}
                  {isManager && <th>Absent</th>}
                  {isManager && <th>Reg. Hours</th>}
                  {isManager && <th>OT Hours</th>}
                  <th>Month</th>
                  <th>Base Earned</th>
                  <th>Overtime</th>
                  <th>Gross Pay</th>
                  <th>Deductions</th>
                  <th>Net Pay</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={isManager ? 15 : 8} className="text-center py-6 text-gray-500">
                      Loading payroll...
                    </td>
                  </tr>
                ) : payrollList.length === 0 ? (
                  <tr>
                    <td colSpan={isManager ? 15 : 8} className="text-center py-6 text-gray-500">
                      {isManager
                        ? `No payroll generated for ${monthLabel}. Click "Generate All" to calculate salaries.`
                        : 'No payslips available yet'}
                    </td>
                  </tr>
                ) : (
                  payrollList.map((payroll) => (
                    <tr key={payroll.id}>
                      {isManager && <td>{getEmployeeName(payroll)}</td>}
                      {isManager && <td>{getBranchName(payroll, branchMap)}</td>}
                      {isManager && <td>{payroll.presentDays ?? 0}</td>}
                      {isManager && <td>{payroll.leaveDays ?? 0}</td>}
                      {isManager && <td>{payroll.absentDays ?? 0}</td>}
                      {isManager && <td>{Number(payroll.regularHours || 0).toFixed(1)}h</td>}
                      {isManager && <td>{Number(payroll.overtimeHours || 0).toFixed(1)}h</td>}
                      <td>{moment(`${payroll.year}-${payroll.month}`, 'YYYY-M').format('MMM YYYY')}</td>
                      <td>{formatMoney(payroll.earnedBase ?? payroll.baseSalary)}</td>
                      <td>{formatMoney(payroll.overtimeAmount)}</td>
                      <td>{formatMoney(payroll.grossSalary)}</td>
                      <td>{formatMoney(payroll.totalDeductions)}</td>
                      <td className="font-semibold text-green-700">{formatMoney(payroll.netSalary)}</td>
                      <td>
                        <Badge variant="secondary">{payroll.paymentStatus || 'draft'}</Badge>
                      </td>
                      <td>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleDownloadPayslip(payroll.id)}
                          className="flex items-center"
                        >
                          <Download size={14} className="mr-1" />
                          PDF
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>

      {isManager && (
        <PayrollModal
          isOpen={showPayrollModal}
          onClose={() => setShowPayrollModal(false)}
          defaultMonth={month}
          defaultYear={year}
        />
      )}
    </div>
  );
};

export default Payroll;
