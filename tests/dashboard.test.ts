import { test, expect } from "vitest";
import { getDashboardCounts } from "../src/lib/dashboard";

test("dashboard counts aggregate the four stores", async () => {
  const counts = await getDashboardCounts(
    {
      employees: { countByCompany: async () => 5 },
      departments: { countByCompany: async () => 2 },
      leaveRequests: { countPendingByCompany: async () => 1 },
      postings: {
        countPublishedByCompany: async () => 2,
        listPublished: async () => [],
      },
    },
    "c1",
  );
  expect(counts).toEqual({
    employees: 5,
    departments: 2,
    pendingLeave: 1,
    openPostings: 2,
  });
});
