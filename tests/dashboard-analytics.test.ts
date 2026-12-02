// Aggregation for the dashboard analytics: attendance month,
// leave month, finalized payroll periods, plus the loaders over
// fake stores.
import { describe, expect, it } from "vitest";
import type { EmploymentStatus, LeaveStatus } from "../src/generated/client";
import {
  currentMonthRange,
  finalizedPayrollPeriods,
  getAttendanceMonth,
  getFinalizedPayrollPeriods,
  getLeaveMonth,
  getPersonalAttendance,
  getPersonalLeave,
  summarizeAttendance,
  summarizeLeaveMonth,
} from "../src/lib/dashboard";
import type {
  EmployeeRecord,
  LeaveRequestRecord,
} from "../src/lib/repositories";

const utc = (day: number, month = 11, year = 2026) =>
  new Date(Date.UTC(year, month, day));
const now = new Date(Date.UTC(2026, 11, 10, 12));
const { start, end } = currentMonthRange(now);

function employeeRecord(
  overrides: Partial<EmployeeRecord> & { joinDate: Date },
): EmployeeRecord {
  return {
    id: "e1",
    employeeCode: "EMP-001",
    fullName: "Andi",
    email: "andi@contoh.id",
    status: "ACTIVE" as EmploymentStatus,
    userId: null,
    department: { id: "d1", name: "Operasional" },
    position: { id: "p1", name: "Staff" },
    ...overrides,
  };
}

function leaveRequest(
  overrides: Partial<LeaveRequestRecord> & {
    leaveTypeName: string;
    status: LeaveStatus;
    startDate: Date;
    endDate: Date;
  },
): LeaveRequestRecord {
  return {
    id: "r1",
    employeeId: "e1",
    employeeCode: "EMP-001",
    employeeName: "Andi",
    leaveTypeId: "lt1",
    reason: null,
    approvedById: null,
    recordedById: null,
    recordedAt: null,
    createdAt: utc(1),
    updatedAt: utc(1),
    ...overrides,
  };
}

describe("currentMonthRange", () => {
  it("covers the UTC calendar month", () => {
    expect(start).toEqual(new Date(Date.UTC(2026, 11, 1)));
    expect(end).toEqual(new Date(Date.UTC(2027, 0, 1)));
  });
});

describe("summarizeAttendance", () => {
  it("counts distinct employees per day and absent as the rest", () => {
    const summary = summarizeAttendance(
      [
        { employeeId: "a", checkedInAt: utc(1, 11, 2026) },
        { employeeId: "a", checkedInAt: new Date(Date.UTC(2026, 11, 1, 9)) },
        { employeeId: "b", checkedInAt: utc(1, 11, 2026) },
        { employeeId: "a", checkedInAt: utc(3, 11, 2026) },
        { employeeId: "b", checkedInAt: utc(5, 11, 2026) },
      ],
      [utc(1), utc(1)],
      start,
      end,
      now,
    );
    expect(summary.days).toHaveLength(10);
    expect(summary.days[0]).toEqual({
      date: "2026-12-01",
      present: 2,
      absent: 0,
    });
    expect(summary.days[1]).toEqual({
      date: "2026-12-02",
      present: 0,
      absent: 2,
    });
    expect(summary.days[2]).toEqual({
      date: "2026-12-03",
      present: 1,
      absent: 1,
    });
    expect(summary.presentDays).toBe(4);
    expect(summary.employeeDays).toBe(20);
    expect(summary.rate).toBe(0.2);
  });

  it("ignores check-ins after today and handles no employees", () => {
    const summary = summarizeAttendance(
      [{ employeeId: "a", checkedInAt: utc(20, 11, 2026) }],
      [],
      start,
      end,
      now,
    );
    expect(summary.days).toHaveLength(10);
    expect(summary.presentDays).toBe(0);
    expect(summary.rate).toBe(0);
  });

  it("does not count days before an employee joined as absent", () => {
    const summary = summarizeAttendance([], [utc(5)], start, end, now);
    expect(summary.days.slice(0, 4)).toEqual([
      { date: "2026-12-01", present: 0, absent: 0 },
      { date: "2026-12-02", present: 0, absent: 0 },
      { date: "2026-12-03", present: 0, absent: 0 },
      { date: "2026-12-04", present: 0, absent: 0 },
    ]);
    expect(summary.days[4]).toEqual({
      date: "2026-12-05",
      present: 0,
      absent: 1,
    });
    expect(summary.employeeDays).toBe(6);
    expect(summary.employeeCount).toBe(1);
    expect(summary.rate).toBe(0);
  });
});

describe("summarizeLeaveMonth", () => {
  it("counts approved overlapping requests and live requests by type", () => {
    const { approved, byType } = summarizeLeaveMonth(
      [
        leaveRequest({
          id: "r1",
          leaveTypeName: "Cuti Tahunan",
          status: "APPROVED",
          startDate: utc(2),
          endDate: utc(4),
        }),
        leaveRequest({
          id: "r2",
          leaveTypeName: "Cuti Sakit",
          status: "PENDING",
          startDate: utc(10),
          endDate: utc(11),
        }),
        leaveRequest({
          id: "r3",
          leaveTypeName: "Cuti Tahunan",
          status: "REJECTED",
          startDate: utc(5),
          endDate: utc(6),
        }),
        leaveRequest({
          id: "r4",
          leaveTypeName: "Cuti Tahunan",
          status: "APPROVED",
          startDate: utc(28, 10),
          endDate: utc(1),
        }),
        leaveRequest({
          id: "r5",
          leaveTypeName: "Cuti Sakit",
          status: "APPROVED",
          startDate: utc(5, 0, 2027),
          endDate: utc(6, 0, 2027),
        }),
      ],
      start,
      end,
    );
    expect(approved).toBe(2);
    expect(byType).toEqual([
      { leaveTypeName: "Cuti Tahunan", count: 2 },
      { leaveTypeName: "Cuti Sakit", count: 1 },
    ]);
  });
});

describe("finalizedPayrollPeriods", () => {
  it("keeps finalized runs only, oldest first", () => {
    const runs = (period: string, status: "DRAFT" | "FINALIZED") => ({
      id: period,
      period,
      status,
      totalGross: 100,
      totalDeductions: 10,
      totalNet: 90,
      payslipCount: 1,
      finalizedById: null,
      finalizedAt: null,
      createdAt: utc(1),
    });
    expect(
      finalizedPayrollPeriods([
        runs("2026-11", "DRAFT"),
        runs("2026-12", "FINALIZED"),
        runs("2026-10", "FINALIZED"),
      ]),
    ).toEqual([
      {
        period: "2026-10",
        gross: 100,
        deductions: 10,
        net: 90,
        payslipCount: 1,
      },
      {
        period: "2026-12",
        gross: 100,
        deductions: 10,
        net: 90,
        payslipCount: 1,
      },
    ]);
  });
});

describe("dashboard loaders", () => {
  it("getAttendanceMonth aggregates the month over active staff", async () => {
    const month = await getAttendanceMonth(
      {
        attendance: {
          listCheckInsByRange: async () => [
            { employeeId: "a", checkedInAt: utc(1, 11, 2026) },
            { employeeId: "b", checkedInAt: utc(1, 11, 2026) },
          ],
        },
        employees: {
          listByCompany: async () => ({
            items: [
              employeeRecord({ id: "a", joinDate: utc(1) }),
              employeeRecord({
                id: "b",
                employeeCode: "EMP-002",
                fullName: "Budi",
                email: "budi@contoh.id",
                joinDate: utc(1),
              }),
            ],
            total: 2,
            page: 1,
          }),
        },
      },
      "c1",
      now,
    );
    expect(month.presentDays).toBe(2);
    expect(month.employeeCount).toBe(2);
  });

  it("getLeaveMonth takes pending from the count and the rest from the range", async () => {
    const month = await getLeaveMonth(
      {
        leave: {
          listInRange: async () => [
            leaveRequest({
              id: "r1",
              leaveTypeName: "Cuti Tahunan",
              status: "APPROVED",
              startDate: utc(2),
              endDate: utc(3),
            }),
          ],
        },
        leaveRequests: { countPendingByCompany: async () => 3 },
      },
      "c1",
      now,
    );
    expect(month).toEqual({
      pending: 3,
      approved: 1,
      byType: [{ leaveTypeName: "Cuti Tahunan", count: 1 }],
    });
  });

  it("getPersonalAttendance counts one employee's own days", async () => {
    const month = await getPersonalAttendance(
      {
        attendance: {
          listByEmployee: async () => [
            {
              id: "ar1",
              employeeId: "e1",
              employeeCode: "EMP-001",
              employeeName: "Andi",
              checkedInAt: utc(1, 11, 2026),
              checkedOutAt: null,
              method: "WEB" as const,
              lat: null,
              lng: null,
              accuracy: null,
            },
          ],
        },
      },
      "c1",
      "e1",
      utc(1),
      now,
    );
    expect(month.presentDays).toBe(1);
    expect(month.employeeDays).toBe(10);
  });

  it("getPersonalLeave splits own requests and keeps the latest five", async () => {
    const requests = Array.from({ length: 7 }, (_, i) =>
      leaveRequest({
        id: `r${i}`,
        leaveTypeName: "Cuti Tahunan",
        status: i < 2 ? "PENDING" : "APPROVED",
        startDate: utc(i + 1),
        endDate: utc(i + 1),
      }),
    );
    const personal = await getPersonalLeave(
      {
        leave: {
          listByEmployee: async () => ({
            items: requests,
            total: 7,
            page: 1,
          }),
        },
      },
      "c1",
      "e1",
    );
    expect(personal.pending).toBe(2);
    expect(personal.approved).toBe(5);
    expect(personal.recent).toHaveLength(5);
  });

  it("getFinalizedPayrollPeriods drops drafts", async () => {
    const run = (period: string, status: "DRAFT" | "FINALIZED") => ({
      id: period,
      period,
      status,
      totalGross: 100,
      totalDeductions: 10,
      totalNet: 90,
      payslipCount: 1,
      finalizedById: null,
      finalizedAt: null,
      createdAt: utc(1),
    });
    const points = await getFinalizedPayrollPeriods(
      {
        payroll: {
          listRunsByCompany: async () => ({
            items: [run("2026-11", "DRAFT"), run("2026-10", "FINALIZED")],
            total: 2,
            page: 1,
          }),
        },
      },
      "c1",
    );
    expect(points.map((point) => point.period)).toEqual(["2026-10"]);
  });
});
