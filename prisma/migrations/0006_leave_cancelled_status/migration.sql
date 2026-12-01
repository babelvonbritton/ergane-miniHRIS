-- Cancelling a leave request keeps the record: a cancelled
-- request stays visible as CANCELLED instead of being deleted,
-- so the history and the audit trail stay complete.
ALTER TYPE "LeaveStatus" ADD VALUE 'CANCELLED';
