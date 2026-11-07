import { createFileRoute } from '@tanstack/react-router'
import { EmployeesPage } from '@/features/employees/employees-page'
import { employeeSearch } from '@/lib/employee-filter'

export const Route = createFileRoute('/_auth/manajemen/pegawai')({ validateSearch: (s) => employeeSearch.parse(s), component: EmployeesPage })
