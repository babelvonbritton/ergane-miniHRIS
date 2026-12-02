"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth-helpers";
import {
  isShortMapsLink,
  parseMapsLink,
  resolveShortMapsLink,
} from "@/lib/maps-link";
import { logError } from "@/lib/error-log";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaAuditLogRepository,
  PrismaCompanyMembershipRepository,
  PrismaCompanyRepository,
  PrismaEmployeeRepository,
  PrismaErrorLogRepository,
  PrismaInvitationRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import { RecordNotFoundError } from "@/lib/repositories";
import {
  normalizedPrefix,
  validateSettingsProfileForm,
  type SettingsProfileFormValues,
} from "@/lib/settings-validation";
import { enterTenantContext } from "@/lib/tenant-context";
import {
  changeUserRole,
  grantAccessToEmployee,
  revokeInvitation,
  setUserActive,
} from "@/lib/user-management";
import type { Role } from "@/generated/client";

function stores() {
  const client = createPrismaClient();
  return {
    company: new PrismaCompanyRepository(client),
    employees: new PrismaEmployeeRepository(client),
    users: new PrismaUserRepository(client),
    memberships: new PrismaCompanyMembershipRepository(client),
    invitations: new PrismaInvitationRepository(client),
    audit: new PrismaAuditLogRepository(client),
    errorLog: new PrismaErrorLogRepository(client),
  };
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export type SettingsProfileFormState = {
  ok: boolean;
  errors: Partial<
    Record<keyof SettingsProfileFormValues | "form", string>
  >;
  values: SettingsProfileFormValues;
};

function readProfileValues(formData: FormData): SettingsProfileFormValues {
  return {
    name: text(formData, "name"),
    timezone: text(formData, "timezone"),
    employeeCodePrefix: text(formData, "employeeCodePrefix"),
    mapsLink: text(formData, "mapsLink"),
    officeLat: text(formData, "officeLat"),
    officeLng: text(formData, "officeLng"),
    officeRadiusM: text(formData, "officeRadiusM"),
  };
}

// The Maps link is parsed on the server, never trusted from the
// client: a short link is resolved first, then the coordinates
// come out of the resolved URL.
async function resolveOffice(
  values: SettingsProfileFormValues,
): Promise<
  | { ok: true; lat: number | null; lng: number | null }
  | { ok: false; error: string }
> {
  const link = values.mapsLink.trim();
  if (link) {
    let url = link;
    if (isShortMapsLink(link)) {
      const resolved = await resolveShortMapsLink(link);
      if (!resolved) return { ok: false, error: "shortLinkFailed" };
      url = resolved;
    }
    const parsed = parseMapsLink(url);
    if (!parsed) return { ok: false, error: "noCoordinates" };
    return { ok: true, lat: parsed.lat, lng: parsed.lng };
  }
  const lat = values.officeLat.trim();
  const lng = values.officeLng.trim();
  if (!lat && !lng) return { ok: true, lat: null, lng: null };
  return { ok: true, lat: Number(lat), lng: Number(lng) };
}

export async function saveCompanyProfile(
  prevState: SettingsProfileFormState,
  formData: FormData,
): Promise<SettingsProfileFormState> {
  const { userId, companyId } = await requirePermission("settings.profile.edit");
  enterTenantContext({ userId, companyId });
  const values = readProfileValues(formData);
  const errors = validateSettingsProfileForm(values);
  if (Object.keys(errors).length > 0) return { ok: false, errors, values };
  const office = await resolveOffice(values);
  if (!office.ok) {
    return {
      ok: false,
      errors: { mapsLink: office.error },
      values,
    };
  }
  const { company, audit, errorLog } = stores();
  const before = await company.findProfile(companyId);
  if (!before) return { ok: false, errors: { form: "notFound" }, values };
  const radius = values.officeRadiusM.trim();
  const input = {
    name: values.name.trim(),
    timezone: values.timezone.trim() || null,
    employeeCodePrefix: normalizedPrefix(values),
    officeLat: office.lat,
    officeLng: office.lng,
    officeRadiusM:
      office.lat === null ? null : radius ? Number(radius) : 100,
  };
  try {
    await company.updateProfile(companyId, input);
  } catch (error) {
    if (error instanceof RecordNotFoundError) {
      return { ok: false, errors: { form: "notFound" }, values };
    }
    await logError(errorLog, { context: "settings.updateProfile", error });
    throw error;
  }
  await audit.write({
    actorId: userId,
    companyId,
    action: "company.updateProfile",
    entity: "Company",
    entityId: companyId,
    before: {
      name: before.name,
      timezone: before.timezone,
      employeeCodePrefix: before.employeeCodePrefix,
      officeLat: before.officeLat,
      officeLng: before.officeLng,
      officeRadiusM: before.officeRadiusM,
    },
    after: { ...input },
  });
  revalidatePath("/app/settings");
  return {
    ok: true,
    errors: {},
    values: {
      ...values,
      name: input.name,
      timezone: input.timezone ?? "",
      employeeCodePrefix: input.employeeCodePrefix,
      mapsLink: "",
      officeLat: input.officeLat === null ? "" : String(input.officeLat),
      officeLng: input.officeLng === null ? "" : String(input.officeLng),
      officeRadiusM:
        input.officeRadiusM === null ? "" : String(input.officeRadiusM),
    },
  };
}

export type GrantAccessFormState = {
  ok: boolean;
  mode: "invitation" | "role" | null;
  errors: Partial<Record<"employeeId" | "role" | "form", string>>;
  values: { employeeId: string; role: string };
};

export async function grantEmployeeAccess(
  prevState: GrantAccessFormState,
  formData: FormData,
): Promise<GrantAccessFormState> {
  const { userId, role, companyId } = await requirePermission("settings.users.grant");
  enterTenantContext({ userId, companyId });
  const values = {
    employeeId: text(formData, "employeeId"),
    role: text(formData, "role"),
  };
  const roles: Role[] = [
    "OWNER",
    "C_LEVEL",
    "DIRECTOR",
    "HR",
    "MANAGER",
    "EMPLOYEE",
  ];
  if (!values.employeeId) {
    return {
      ok: false,
      mode: null,
      errors: { employeeId: "required" },
      values,
    };
  }
  if (!roles.includes(values.role as Role)) {
    return {
      ok: false,
      mode: null,
      errors: { role: "required" },
      values,
    };
  }
  const { employees, users, memberships, invitations, audit } = stores();
  const result = await grantAccessToEmployee(
    { employees, users, memberships, invitations, audit },
    { companyId, actorId: userId, assignerRole: role },
    { employeeId: values.employeeId, role: values.role as Role },
  );
  if (!result.ok) {
    return {
      ok: false,
      mode: null,
      errors: { form: result.error },
      values,
    };
  }
  revalidatePath("/app/settings/users");
  return { ok: true, mode: result.mode, errors: {}, values };
}

export async function changeUserRoleAction(
  userId: string,
  prevState: { ok: boolean; errors: Partial<Record<"role" | "form", string>> },
  formData: FormData,
): Promise<{ ok: boolean; errors: Partial<Record<"role" | "form", string>> }> {
  const { userId: actorId, role, companyId } = await requirePermission("settings.users.changeRole");
  enterTenantContext({ userId: actorId, companyId });
  const target = text(formData, "role");
  const roles: Role[] = [
    "OWNER",
    "C_LEVEL",
    "DIRECTOR",
    "HR",
    "MANAGER",
    "EMPLOYEE",
  ];
  if (!roles.includes(target as Role)) {
    return { ok: false, errors: { role: "required" } };
  }
  const { users, memberships, audit } = stores();
  const result = await changeUserRole(
    { users, memberships, audit },
    { companyId, actorId, assignerRole: role },
    { userId, role: target as Role },
  );
  if (!result.ok) {
    return { ok: false, errors: { form: result.error } };
  }
  revalidatePath("/app/settings/users");
  return { ok: true, errors: {} };
}

export async function setUserActiveAction(
  userId: string,
  active: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const { userId: actorId, role, companyId } = await requirePermission("settings.users.setActive");
  enterTenantContext({ userId: actorId, companyId });
  const { users, memberships, audit } = stores();
  const result = await setUserActive(
    { users, memberships, audit },
    { companyId, actorId, assignerRole: role },
    { userId, active },
  );
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath("/app/settings/users");
  return { ok: true };
}

export async function revokeInvitationAction(
  invitationId: string,
): Promise<{ ok: boolean; error?: string }> {
  const { userId, role, companyId } = await requirePermission("settings.users.revokeInvitation");
  enterTenantContext({ userId, companyId });
  const { invitations, audit } = stores();
  const result = await revokeInvitation(
    { invitations, audit },
    { companyId, actorId: userId, assignerRole: role },
    { invitationId },
  );
  if (!result.ok) return { ok: false, error: result.error };
  revalidatePath("/app/settings/users");
  return { ok: true };
}
