import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq, ne } from "drizzle-orm";
import { saveRole, saveStaff } from "@/app/actions/staff";
import { ActionForm, Checkbox, Input, Select, Submit } from "@/components/form";
import { PageHead, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { roles, users } from "@/db/schema";
import { PERMISSIONS, requirePermission } from "@/lib/auth";

export const metadata: Metadata = { title: "Staff and roles" };

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  await requirePermission("staff.manage");
  const { edit } = await searchParams;
  const [team, allRoles] = await Promise.all([
    db.select({ user: users, role: roles.name }).from(users).innerJoin(roles, eq(roles.key, users.role)).where(ne(users.role, "customer")).orderBy(asc(users.firstName)),
    db.select().from(roles).where(ne(roles.key, "customer")).orderBy(asc(roles.name)),
  ]);
  const current = team.find((row) => row.user.id === edit)?.user;
  return (
    <>
      <PageHead title="Staff and roles" />
      <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Team" flush><table className="rtable"><thead><tr><th>Name</th><th>Role</th><th>Two-step</th><th>Status</th><th></th></tr></thead><tbody>{team.map(({ user, role }) => <tr key={user.id}><td data-label="Name"><span className="min-w-0"><span className="font-medium">{user.firstName} {user.lastName}</span><span className="block text-sm break-all text-muted">{user.email}</span></span></td><td data-label="Role">{role}</td><td data-label="Two-step">{user.mfaEnabled ? "On" : "Off"}</td><td data-label="Status"><Status value={user.status} /></td><td data-label=""><Link className="link" href={`/admin/staff?edit=${user.id}`}>Edit</Link></td></tr>)}</tbody></table></Panel>
        <Panel title={current ? `Edit ${current.firstName}` : "Add a team member"}>
          <ActionForm key={current?.id ?? `new-${team.length}`} action={saveStaff}>
            <input type="hidden" name="userId" value={current?.id ?? ""} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="First name" name="firstName" defaultValue={current?.firstName} /><Input label="Last name" name="lastName" defaultValue={current?.lastName} /><Input wide label="Email" name="email" type="email" defaultValue={current?.email} /><Input label="Phone" name="phone" type="tel" defaultValue={current?.phone} />
              <Select label="Role" name="role" placeholder="Choose a role" defaultValue={current?.role ?? ""} options={allRoles.map((role) => ({ value: role.key, label: role.name }))} />
              <Input label="Vehicle (couriers)" name="courierVehicle" defaultValue={current?.courierVehicle ?? ""} /><Input label="Area (couriers)" name="courierArea" defaultValue={current?.courierArea ?? ""} />
              <Select label="Status" name="status" defaultValue={current?.status ?? "active"} options={[{ value: "active", label: "Active" }, { value: "suspended", label: "Suspended" }]} /><Input label={current ? "New password (optional)" : "First password"} name="password" type="password" autoComplete="new-password" hint="At least 10 characters." />
            </div>
            <div className="flex gap-3"><Submit>{current ? "Save changes" : "Add team member"}</Submit>{current && <Link href="/admin/staff" className="btn btn-line">Cancel</Link>}</div>
          </ActionForm>
        </Panel>
      </div>
      <h2 className="mt-12 mb-4 text-2xl font-bold">What each role can do</h2>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {allRoles.map((role) => {
          const fixed = ["admin", "courier"].includes(role.key);
          return <Panel key={role.key} title={role.name}><p className="mb-4 text-muted-deep">{role.description}{fixed && " This role is fixed."}</p>{fixed ? <ul className="space-y-1 text-[15px]">{role.permissions.map((permission) => <li key={permission}>{PERMISSIONS[permission]}</li>)}</ul> : <ActionForm action={saveRole}><input type="hidden" name="key" value={role.key} /><div className="space-y-2">{Object.entries(PERMISSIONS).filter(([key]) => key !== "courier.work").map(([key, label]) => <Checkbox key={key} name="permissions" value={key} defaultChecked={role.permissions.includes(key)} label={label} />)}</div><Submit>Save role</Submit></ActionForm>}</Panel>;
        })}
      </div>
    </>
  );
}
