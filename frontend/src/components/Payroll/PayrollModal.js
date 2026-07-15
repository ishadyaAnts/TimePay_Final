import React, { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from 'react-query';
import { payrollAPI, employeeAPI } from '../../services/api';
import Modal from '../UI/Modal';
import Button from '../UI/Button';
import Input from '../UI/Input';
import { toast } from 'react-toastify';

const PayrollModal = ({ isOpen, onClose, defaultMonth, defaultYear }) => {
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState({
    employeeId: '',
    month: defaultMonth || new Date().getMonth() + 1,
    year: defaultYear || new Date().getFullYear(),
    bonus: 0
  });

  useEffect(() => {
    if (isOpen) {
      setFormData((prev) => ({
        ...prev,
        month: defaultMonth || prev.month,
        year: defaultYear || prev.year
      }));
    }
  }, [isOpen, defaultMonth, defaultYear]);

  const { data: employees } = useQuery(
    'employees',
    () => employeeAPI.getAll({ status: 'active' }),
    { enabled: isOpen }
  );

  const employeeList = Array.isArray(employees) ? employees : (employees?.data || []);

  const generatePayrollMutation = useMutation(
    (data) => payrollAPI.generate({
      ...data,
      employeeId: parseInt(data.employeeId, 10),
      month: parseInt(data.month, 10),
      year: parseInt(data.year, 10)
    }),
    {
      onSuccess: (response) => {
        toast.success('Payroll generated successfully!');
        if (response?.warning) {
          toast.warn(response.warning, { autoClose: 8000 });
        }
        onClose();
        setFormData({
          employeeId: '',
          month: defaultMonth || new Date().getMonth() + 1,
          year: defaultYear || new Date().getFullYear(),
          bonus: 0
        });
        queryClient.invalidateQueries('allPayrolls');
      },
      onError: (error) => {
        toast.error(error.response?.data?.error || 'Failed to generate payroll');
      }
    }
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    generatePayrollMutation.mutate(formData);
  };

  const selectedEmployee = employeeList.find(
    (emp) => String(emp.id) === String(formData.employeeId)
  );

  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={onClose}
      title="Generate Payroll — Single Employee"
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="form-label">Select Employee *</label>
          <select
            value={formData.employeeId}
            onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
            className="form-input"
            required
          >
            <option value="">Choose an employee...</option>
            {employeeList.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.personalInfo?.firstName} {employee.personalInfo?.lastName} ({employee.employeeId})
              </option>
            ))}
          </select>
        </div>

        {selectedEmployee && (
          <div className="bg-gray-50 p-4 rounded-lg text-sm space-y-2">
            <div>
              <span className="text-gray-600">Position:</span>
              <span className="ml-2 font-medium capitalize">{selectedEmployee.employmentInfo?.position}</span>
            </div>
            <div>
              <span className="text-gray-600">Base Salary:</span>
              <span className="ml-2 font-medium">
                Rs. {Number(selectedEmployee.salaryInfo?.baseSalary || 0).toLocaleString()}
              </span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="form-label">Month *</label>
            <select
              value={formData.month}
              onChange={(e) => setFormData({ ...formData, month: parseInt(e.target.value, 10) })}
              className="form-input"
              required
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {new Date(0, i).toLocaleString('default', { month: 'long' })}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label">Year *</label>
            <select
              value={formData.year}
              onChange={(e) => setFormData({ ...formData, year: parseInt(e.target.value, 10) })}
              className="form-input"
              required
            >
              {Array.from({ length: 5 }, (_, i) => (
                <option key={i} value={new Date().getFullYear() - i}>
                  {new Date().getFullYear() - i}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Input
          label="Bonus (Rs.)"
          type="number"
          min="0"
          step="0.01"
          value={formData.bonus}
          onChange={(e) => setFormData({ ...formData, bonus: parseFloat(e.target.value) || 0 })}
        />

        <div className="flex justify-end space-x-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            loading={generatePayrollMutation.isLoading}
            variant="primary"
            disabled={!formData.employeeId}
          >
            Generate
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default PayrollModal;
