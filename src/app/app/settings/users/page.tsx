import { getLocale, getTranslations } from "next-intl/server";
import { assignableRoles } from "@/lib/access";
import { requireModuleAccess } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaCompanyRepository,
  PrismaEmployeeRepository,
  PrismaInvitationRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import SettingsNav from "../SettingsNav";
import GrantAccessForm from "./GrantAccessForm";
import InvitationRow from "./InvitationRow";
import UserRow from "./UserRow";

export default async function SettingsUsersPage() {
  const { userId, role, companyId } = await requireModuleAccess("SETTINGS", "MANAGE");
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("settings");
  const locale = await getLocale();
  const client = createPrismaClient();
  const companies = new PrismaCompanyRepository(client);
  const employees = new PrismaEmployeeRepository(client);
  const users = new PrismaUserRepository(client);
  const invitations = new PrismaInvitationRepository(client);
  const [profile, userList, pending, withoutAccess] = await Promise.all([
    companies.findProfile(companyId),
    users.listByCompany(companyId),
    invitations.listByCompany(companyId),
    employees.listWithoutUser(companyId),
  ]);
  const timezone = profile?.timezone ?? "UTC";
  const roles = assignableRoles(role);
  return (
    <div>
      <h1 className="text-2xl font-semibold">{t("users")}</h1>
      <SettingsNav current="users" />
      <section className="mt-6">
        <h2 className="text-lg font-medium">{t("grantAccess")}</h2>
        <GrantAccessForm
          employees={withoutAccess}
          roles={roles}
        />
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-medium">{t("users")}</h2>
        {userList.length === 0 ? (
          <p className="mt-3 text-sm text-muted">{t("noUsers")}</p>
        ) : (
          <ul className="mt-3">
            {userList.map((user) => (
              <UserRow
                key={user.id}
                user={user}
                roles={roles}
                isSelf={user.id === userId}
              />
            ))}
          </ul>
        )}
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-medium">{t("pendingInvitations")}</h2>
        {pending.length === 0 ? (
          <p className="mt-3 text-sm text-muted">{t("noInvitations")}</p>
        ) : (
          <ul className="mt-3">
            {pending.map((invitation) => (
              <InvitationRow
                key={invitation.id}
                invitation={invitation}
                locale={locale}
                timeZone={timezone}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
