import type {
  AttendanceStore,
  CheckInRow,
  DepartmentStore,
  EmployeeStore,
  JobPostingStore,
  LeaveRequestRecord,
  LeaveRequestStore,
  LeaveStore,
  PayrollRunRecord,
  PayrollStore,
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

// The current calendar month in UTC: attendance day boundaries
// are UTC, so the month is too. The range covers whole days;
// the summary only counts days up to today.
export function currentMonthRange(now: Date): { start: Date; end: Date } {
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
  );
  return { start, end };
}

export type AttendanceDayPoint = {
  date: string;
  present: number;
  absent: number;
};

export type AttendanceMonth = {
  days: AttendanceDayPoint[];
  presentDays: number;
  employeeDays: number;
  // Present days as a share of employee-days, 0..1.
  rate: number;
  employeeCount: number;
};

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// One month of attendance, from light check-in rows: a day with
// a record is present, a day without is absent. Days after today
// are not counted — they have not happened yet. The denominator
// is active employees only; resigned staff would otherwise read
// as absent every day. An employee counts only from their join
// date, so someone who joins mid-month is not absent for the
// days before they joined.
export function summarizeAttendance(
  checkIns: CheckInRow[],
  joinDates: Date[],
  start: Date,
  end: Date,
  now: Date = new Date(),
): AttendanceMonth {
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const last = new Date(Math.min(today.getTime(), end.getTime() - 86_400_000));
  const presentByDay = new Map<string, Set<string>>();
  for (const row of checkIns) {
    const key = dayKey(row.checkedInAt);
    let set = presentByDay.get(key);
    if (!set) {
      set = new Set();
      presentByDay.set(key, set);
    }
    set.add(row.employeeId);
  }
  const days: AttendanceDayPoint[] = [];
  let presentDays = 0;
  let employeeDays = 0;
  for (
    let day = new Date(start);
    day.getTime() <= last.getTime();
    day = new Date(day.getTime() + 86_400_000)
  ) {
    const eligible = joinDates.filter(
      (joinDate) => joinDate.getTime() <= day.getTime(),
    ).length;
    const present = presentByDay.get(dayKey(day))?.size ?? 0;
    const absent = Math.max(0, eligible - present);
    days.push({ date: dayKey(day), present, absent });
    presentDays += present;
    employeeDays += eligible;
  }
  return {
    days,
    presentDays,
    employeeDays,
    rate: employeeDays === 0 ? 0 : presentDays / employeeDays,
    employeeCount: joinDates.length,
  };
}

export type AttendanceMonthDeps = {
  attendance: Pick<AttendanceStore, "listCheckInsByRange">;
  employees: Pick<EmployeeStore, "listByCompany">;
};

export async function getAttendanceMonth(
  deps: AttendanceMonthDeps,
  companyId: string,
  now: Date = new Date(),
): Promise<AttendanceMonth> {
  const { start, end } = currentMonthRange(now);
  const [checkIns, active] = await Promise.all([
    deps.attendance.listCheckInsByRange(companyId, start, end),
    // No page: the whole active roster is needed for the
    // per-day denominator (join dates), not just its count.
    deps.employees.listByCompany(companyId, { status: "ACTIVE" }),
  ]);
  return summarizeAttendance(
    checkIns,
    active.items.map((employee) => employee.joinDate),
    start,
    end,
    now,
  );
}

export async function getPersonalAttendance(
  deps: {
    attendance: Pick<AttendanceStore, "listByEmployee">;
  },
  companyId: string,
  employeeId: string,
  joinDate: Date,
  now: Date = new Date(),
): Promise<AttendanceMonth> {
  const { start, end } = currentMonthRange(now);
  const rows = await deps.attendance.listByEmployee(
    companyId,
    employeeId,
    start,
    end,
  );
  return summarizeAttendance(
    rows.map((row) => ({
      employeeId: row.employeeId,
      checkedInAt: row.checkedInAt,
    })),
    [joinDate],
    start,
    end,
    now,
  );
}

export type LeaveTypeCount = {
  leaveTypeName: string;
  count: number;
};

export type LeaveMonth = {
  pending: number;
  approved: number;
  byType: LeaveTypeCount[];
};

// Leave in a month, from the requests overlapping it: approved
// requests, and the breakdown by type over live requests
// (pending or approved — rejected and cancelled ones are not
// leave taken). The pending total comes from the dedicated
// count, not from this set, so next month's pending requests
// are not hidden by the month window.
export function summarizeLeaveMonth(
  requests: LeaveRequestRecord[],
  start: Date,
  end: Date,
): { approved: number; byType: LeaveTypeCount[] } {
  const overlapping = requests.filter(
    (request) => request.startDate < end && request.endDate >= start,
  );
  const approved = overlapping.filter(
    (request) => request.status === "APPROVED",
  ).length;
  const counts = new Map<string, number>();
  for (const request of overlapping) {
    if (request.status !== "APPROVED" && request.status !== "PENDING")
      continue;
    counts.set(
      request.leaveTypeName,
      (counts.get(request.leaveTypeName) ?? 0) + 1,
    );
  }
  const byType = [...counts.entries()]
    .map(([leaveTypeName, count]) => ({ leaveTypeName, count }))
    .sort((a, b) => b.count - a.count || a.leaveTypeName.localeCompare(b.leaveTypeName));
  return { approved, byType };
}

export type LeaveMonthDeps = {
  leave: Pick<LeaveStore, "listInRange">;
  leaveRequests: LeaveRequestStore;
};

export async function getLeaveMonth(
  deps: LeaveMonthDeps,
  companyId: string,
  now: Date = new Date(),
): Promise<LeaveMonth> {
  const { start, end } = currentMonthRange(now);
  const [requests, pending] = await Promise.all([
    deps.leave.listInRange(companyId, start, end),
    deps.leaveRequests.countPendingByCompany(companyId),
  ]);
  const { approved, byType } = summarizeLeaveMonth(requests, start, end);
  return { pending, approved, byType };
}

export type PersonalLeave = {
  pending: number;
  approved: number;
  recent: LeaveRequestRecord[];
};

export async function getPersonalLeave(
  deps: {
    leave: Pick<LeaveStore, "listByEmployee">;
  },
  companyId: string,
  employeeId: string,
): Promise<PersonalLeave> {
  const page = await deps.leave.listByEmployee(companyId, employeeId);
  return {
    pending: page.items.filter(
      (request) => request.status === "PENDING",
    ).length,
    approved: page.items.filter(
      (request) => request.status === "APPROVED",
    ).length,
    recent: page.items.slice(0, 5),
  };
}

export type PayrollPeriodPoint = {
  period: string;
  gross: number;
  deductions: number;
  net: number;
  payslipCount: number;
};

// Finalized runs only, oldest first: a draft's amounts can
// still change, so it never appears in the analytics.
export function finalizedPayrollPeriods(
  runs: PayrollRunRecord[],
): PayrollPeriodPoint[] {
  return runs
    .filter((run) => run.status === "FINALIZED")
    .map((run) => ({
      period: run.period,
      gross: run.totalGross,
      deductions: run.totalDeductions,
      net: run.totalNet,
      payslipCount: run.payslipCount,
    }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

export async function getFinalizedPayrollPeriods(
  deps: {
    payroll: Pick<PayrollStore, "listRunsByCompany">;
  },
  companyId: string,
): Promise<PayrollPeriodPoint[]> {
  const page = await deps.payroll.listRunsByCompany(companyId, {
    page: 1,
    pageSize: 100,
  });
  return finalizedPayrollPeriods(page.items);
}
