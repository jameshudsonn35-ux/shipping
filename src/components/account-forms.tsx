import bwipjs from "bwip-js/node";
import { asc, eq, gt, and } from "drizzle-orm";
import { changePassword, disableMfa, enableMfa, resendVerification, signOutOthers, startMfa, updateProfile } from "@/app/actions/auth";
import { db } from "@/db";
import { sessions } from "@/db/schema";
import { currentSessionHash, type SessionUser } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { formatDateTime } from "@/lib/format";
import { getCountries } from "@/lib/services/platform";
import { emailConfigured, smsConfigured } from "@/lib/services/notify";
import { ActionForm, Checkbox, Input, Select, Submit } from "./form";
import { Notice, Panel } from "./ui";
import { LocalizedText } from "./localized-text";

export async function ProfileForms({ user }: { user: SessionUser }) {
  const countries = await getCountries();
  return (
    <div className="max-w-2xl space-y-6">
      {!user.emailVerifiedAt && <Panel title="Confirm your email"><p className="mb-4 text-muted-deep"><LocalizedText text="We send updates to {{email}}. Confirm that it is yours." values={{ email: user.email }} /></p><ActionForm action={resendVerification}><Submit>Send confirmation link</Submit></ActionForm></Panel>}
      <Panel title="Your details">
        <ActionForm action={updateProfile} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="First name" name="firstName" defaultValue={user.firstName} autoComplete="given-name" />
            <Input label="Last name" name="lastName" defaultValue={user.lastName} autoComplete="family-name" />
            <Input wide label="Business name (optional)" name="businessName" defaultValue={user.businessName ?? ""} />
            <Input wide label="Email" value={user.email} readOnly hint="Contact support to change it." />
            <Input label="Phone" name="phone" type="tel" defaultValue={user.phone} />
            <Select label="Country" name="countryCode" placeholder="Choose a country" defaultValue={user.countryCode ?? ""} options={countries.map((country) => ({ value: country.code, label: country.name }))} />
          </div>
          <fieldset className="space-y-3 border-t border-sand pt-5">
            <legend className="sr-only">Notifications</legend>
            <Checkbox name="notifyEmail" defaultChecked={user.notifyEmail} label={<>Email me about shipments and payments{!emailConfigured() && <span className="block text-sm text-muted">Email sending is not connected yet. Updates appear in your dashboard.</span>}</>} />
            <Checkbox name="notifySms" defaultChecked={user.notifySms} label={<>Text me as well{!smsConfigured() && <span className="block text-sm text-muted">Text messages are not connected yet.</span>}</>} />
          </fieldset>
          <Submit>Save changes</Submit>
        </ActionForm>
      </Panel>
    </div>
  );
}

export async function SecurityForms({ user }: { user: SessionUser }) {
  const [devices, currentHash] = await Promise.all([db.select().from(sessions).where(and(eq(sessions.userId, user.id), gt(sessions.expiresAt, new Date()))).orderBy(asc(sessions.createdAt)), currentSessionHash()]);
  const secret = user.mfaSecret && !user.mfaEnabled ? decrypt(user.mfaSecret) : null;
  const qr = secret ? `data:image/png;base64,${(await bwipjs.toBuffer({ bcid: "qrcode", text: `otpauth://totp/Portolan:${encodeURIComponent(user.email)}?secret=${secret}&issuer=Portolan`, scale: 5 })).toString("base64")}` : null;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Panel title="Password">
        <ActionForm action={changePassword} reset><Input label="Current password" name="current" type="password" autoComplete="current-password" /><Input label="New password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters, with a letter and a number." /><Submit>Change password</Submit></ActionForm>
      </Panel>
      <Panel title="Two-step sign-in">
        {user.mfaEnabled ? (
          <div className="space-y-4"><Notice tone="done">On. We ask for a code from your app each time you sign in.</Notice><ActionForm action={disableMfa}><Input label="Password, to turn it off" name="current" type="password" autoComplete="current-password" /><Submit className="btn btn-line">Turn off</Submit></ActionForm></div>
        ) : secret && qr ? (
          <div className="space-y-4"><p>Scan this with an authenticator app, then enter the code it shows.</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="QR code for your authenticator app" className="size-44 border border-sand p-2" /><p className="text-sm text-muted-deep">Cannot scan it? Enter this key: <span className="code break-all text-ink">{secret}</span></p>
            <ActionForm action={enableMfa}><Input label="Six-digit code" name="code" inputMode="numeric" maxLength={6} autoComplete="one-time-code" /><Submit>Turn on</Submit></ActionForm></div>
        ) : (
          <><p className="mb-4 text-muted-deep">Add a code from your phone to every sign-in. It protects your account even if someone learns your password.</p><ActionForm action={startMfa} quiet><Submit>Set it up</Submit></ActionForm></>
        )}
      </Panel>
      <Panel title="Signed-in devices" className="lg:col-span-2" flush action={devices.length > 1 ? <ActionForm action={signOutOthers} className=""><Submit className="btn btn-line btn-sm">Sign out other devices</Submit></ActionForm> : undefined}>
        <ul>{devices.map((device) => <li key={device.tokenHash} className="flex flex-wrap justify-between gap-2 border-b border-sand px-5 py-4 last:border-0"><span className="min-w-0 truncate">{device.userAgent?.replace(/^Mozilla\/5\.0 /, "") ?? "Unknown device"}</span><span className="text-sm text-muted">{device.tokenHash === currentHash ? "This device" : `Since ${formatDateTime(device.createdAt)}`}</span></li>)}</ul>
      </Panel>
    </div>
  );
}
