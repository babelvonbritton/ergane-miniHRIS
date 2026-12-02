import { getLocale, getTranslations } from "next-intl/server";
import { assignableRoles } from "@/lib/access";
import { requireModuleAccess } from "@/lib/auth-helpers";
import { PAGE_SIZE, parsePage } from "@/lib/pagination";
import { createPrismaClient } from "@/lib/prisma";
import {
  PrismaCompanyRepository,
  PrismaEmployeeRepository,
  PrismaInvitationRepository,
  PrismaUserRepository,
} from "@/lib/prisma-repositories";
import { enterTenantContext } from "@/lib/tenant-context";
import Pagination from "@/components/Pagination";
import SettingsNav from "../SettingsNav";
import GrantAccessForm from "./GrantAccessForm";
import InvitationRow from "./InvitationRow";
import UserRow from "./UserRow";

export default async function SettingsUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ usersPage?: string; invPage?: string }>;
}) {
  const { userId, role, companyId } = await requireModuleAccess("SETTINGS", "MANAGE");
  enterTenantContext({ userId, companyId });
  const params = await searchParams;
  const t = await getTranslations("settings");
  const locale = await getLocale();
  const client = createPrismaClient();
  const companies = new PrismaCompanyRepository(client);
  const employees = new PrismaEmployeeRepository(client);
  const users = new PrismaUserRepository(client);
  const invitations = new PrismaInvitationRepository(client);
  const usersPage = parsePage(params.usersPage);
  const invPage = parsePage(params.invPage);
  const [profile, userPage, invitationPage, withoutAccess] = await Promise.all([
    companies.findProfile(companyId),
    users.listByCompany(companyId, { page: usersPage, pageSize: PAGE_SIZE }),
    invitations.listByCompany(companyId, { page: invPage, pageSize: PAGE_SIZE }),
    employees.listWithoutUser(companyId),
  ]);
  const userList = userPage.items;
  const pending = invitationPage.items;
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
        <Pagination
          page={userPage.page}
          total={userPage.total}
          basePath="/app/settings/users"
          params={{ invPage: params.invPage }}
          paramName="usersPage"
        />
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
        <Pagination
          page={invitationPage.page}
          total={invitationPage.total}
          basePath="/app/settings/users"
          params={{ usersPage: params.usersPage }}
          paramName="invPage"
        />
      </section>
    </div>
  );
}
