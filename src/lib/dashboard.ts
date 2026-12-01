import type {
  DepartmentStore,
  EmployeeStore,
  JobPostingStore,
  LeaveRequestStore,
} from "./repositories";

export type DashboardCounts = {
  employees: number;
  departments: number;
  pendingLeave: number;
  openPostings: number;
};

export type DashboardDeps = {
  employees: Pick<EmployeeStore, "countByCompany">;
  departments: Pick<DepartmentStore, "countByCompany">;
  leaveRequests: LeaveRequestStore;
  postings: JobPostingStore;
};

export async function getDashboardCounts(
  deps: DashboardDeps,
  companyId: string,
): Promise<DashboardCounts> {
  const [employees, departments, pendingLeave, openPostings] =
    await Promise.all([
      deps.employees.countByCompany(companyId),
      deps.departments.countByCompany(companyId),
      deps.leaveRequests.countPendingByCompany(companyId),
      deps.postings.countPublishedByCompany(companyId),
    ]);
  return { employees, departments, pendingLeave, openPostings };
}
