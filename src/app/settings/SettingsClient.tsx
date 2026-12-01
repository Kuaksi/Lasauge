"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Field, FormError, FormNotice } from "@/components/auth/AuthShell";
import { Button, Modal, Panel } from "@/components/ui";
import { authClient } from "@/lib/auth/client";
import { PreferencesPanel } from "@/components/game/PreferencesPanel";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel title={title} className="mt-10">
      {children}
    </Panel>
  );
}

export function SettingsClient({ email, emailVerified, nameLogin, hero }: { email: string; emailVerified: boolean; nameLogin: string | null; hero: { name: string; renameAt: string | null } | null }) {
  const router = useRouter();
  const [pwMsg, setPwMsg] = useState<{ ok?: string; err?: string }>({});
  const [emailMsg, setEmailMsg] = useState<{ ok?: string; err?: string }>({});
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);

  async function changePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const newPassword = String(f.get("newPassword"));
    if (newPassword !== String(f.get("confirm"))) return setPwMsg({ err: "Passwords don't match." });
    const { error } = await authClient.changePassword({
      currentPassword: String(f.get("currentPassword")),
      newPassword,
      revokeOtherSessions: true,
    });
    if (error) return setPwMsg({ err: error.message ?? "Could not change password." });
    form.reset();
    setPwMsg({ ok: "Password changed. Other devices were signed out." });
  }

  async function changeEmail(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const newEmail = String(new FormData(e.currentTarget).get("newEmail")).trim();
    const { error } = await authClient.changeEmail({ newEmail, callbackURL: "/settings?emailChanged=1" });
    if (error) return setEmailMsg({ err: error.message ?? "Could not change email." });
    setEmailMsg({ ok: emailVerified ? `Check ${email} to confirm the change; then verify ${newEmail}.` : "Email updated. Check your inbox to verify it." });
    router.refresh();
  }

  async function resendVerification() {
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: "/hub?verified=1" });
    setVerifyMsg(error ? (error.message ?? "Could not send.") : "Verification email sent.");
  }

  async function deleteAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (String(f.get("confirmText")).trim().toUpperCase() !== "DELETE") return setDeleteErr('Type DELETE to confirm.');
    const { error } = await authClient.deleteUser(nameLogin ? {} : { password: String(f.get("password")) });
    if (error) return setDeleteErr(error.message ?? "Could not delete account.");
    router.push("/?deleted=1");
    router.refresh();
  }

  async function signOut() {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <div className="space-y-2 px-4 pb-28 pt-4">
      <button
        type="button"
        onClick={() => (window.history.length > 1 ? router.back() : router.push("/hub"))}
        className="btn-pixel mb-1 flex h-10 items-center gap-1 bg-night-700 px-3 font-pixel text-[14px] text-[#f4ecd8]"
      >
        ← Back
      </button>
      <h1 className="font-pixel text-2xl text-gold-300">Settings</h1>

      {hero && <RenameSection hero={hero} nameLogin={!!nameLogin} />}

      <Section title="Account">
        {nameLogin ? (
          <p className="text-[15px]">Playing as <b>{nameLogin}</b>. Type this name on any device to play the same hero.</p>
        ) : (
        <p className="text-[15px]">
          Signed in as <b>{email}</b>{" "}
          {emailVerified ? <span className="text-[#7be38a]">✓ verified</span> : <span className="text-[#ffb3a8]">✗ not verified</span>}
        </p>
        )}
        {!emailVerified && !nameLogin && (
          <div className="mt-3 space-y-2">
            <p className="text-[13px] text-[#d8cdb4]">Verify your email so your daily runs count on the leaderboards.</p>
            <Button size="sm" variant="blue" onClick={resendVerification}>Resend verification email</Button>
            <FormNotice message={verifyMsg} />
          </div>
        )}
        <div className="mt-4"><Button size="sm" variant="dark" onClick={signOut}>Log out</Button></div>
      </Section>

      {!nameLogin && (<>
      <Section title="Change Password">
        <form onSubmit={changePassword} className="space-y-3">
          <Field label="Current password"><input className="input-pixel" name="currentPassword" type="password" autoComplete="current-password" required /></Field>
          <Field label="New password"><input className="input-pixel" name="newPassword" type="password" autoComplete="new-password" minLength={8} required /></Field>
          <Field label="Confirm new password"><input className="input-pixel" name="confirm" type="password" autoComplete="new-password" minLength={8} required /></Field>
          <FormError message={pwMsg.err ?? null} />
          <FormNotice message={pwMsg.ok ?? null} />
          <Button type="submit">Update password</Button>
        </form>
      </Section>

      <Section title="Change Email">
        <form onSubmit={changeEmail} className="space-y-3">
          <Field label="New email" hint="You'll need to verify the new address."><input className="input-pixel" name="newEmail" type="email" required /></Field>
          <FormError message={emailMsg.err ?? null} />
          <FormNotice message={emailMsg.ok ?? null} />
          <Button type="submit">Change email</Button>
        </form>
      </Section>
      </>)}

      <PreferencesPanel />

      <p className="mt-6 text-center text-[13px]"><a className="text-gold-300 underline" href="/credits">Credits</a> · <a className="text-gold-300 underline" href="/terms">Terms</a></p>

      <Section title="Danger Zone">
        <p className="mb-3 text-[14px]">Deleting your account permanently removes your hero, gear and history. This cannot be undone.</p>
        <Button variant="red" onClick={() => setDeleteOpen(true)}>Delete account</Button>
      </Section>

      <Modal open={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete Account?">
        <form onSubmit={deleteAccount} className="space-y-3">
          <p className="text-[14px]">Your hero and everything they own will be gone forever.</p>
          {!nameLogin && <Field label="Password"><input className="input-pixel" name="password" type="password" autoComplete="current-password" required /></Field>}
          <Field label='Type "DELETE" to confirm'><input className="input-pixel" name="confirmText" required /></Field>
          <FormError message={deleteErr} />
          <Button type="submit" variant="red" block>Delete forever</Button>
        </form>
      </Modal>
    </div>
  );
}

/** Rename your hero once a week; for name logins the login name changes with it. */
function RenameSection({ hero, nameLogin }: { hero: { name: string; renameAt: string | null }; nameLogin: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const [busy, setBusy] = useState(false);
  const locked = hero.renameAt ? new Date(hero.renameAt) : null;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMsg({});
    const res = await fetch("/api/character/rename", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    const data = (await res.json().catch(() => ({}))) as { name?: string; loginChanged?: boolean; error?: string };
    setBusy(false);
    if (!res.ok) return setMsg({ err: data.error ?? "Could not rename." });
    try {
      // the device remembers your login name: keep it in step
      if (data.loginChanged && data.name) localStorage.setItem("lasauge:name", data.name);
    } catch {}
    setMsg({ ok: data.loginChanged ? `You're now ${data.name}! Log in with “${data.name}” from now on.` : `You're now ${data.name}!` });
    setName("");
    router.refresh();
  }
  return (
    <Section title="Change Name">
      <p className="mb-2 text-[14px]">
        Your hero is <b>{hero.name}</b>.{nameLogin ? " This is also the name you log in with — it changes too." : ""}
      </p>
      {locked ? (
        <p className="text-[13px] text-[#c9c3b6]">You can change your name once a week — next change on {locked.toLocaleDateString()}.</p>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <Field label="New name" hint="3–16 letters, numbers, spaces, - or _. Once a week.">
            <input className="input-pixel" value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoComplete="off" required />
          </Field>
          <Button type="submit" disabled={busy || !name.trim()}>{busy ? "Renaming…" : "Change name"}</Button>
        </form>
      )}
      <FormError message={msg.err ?? null} />
      <FormNotice message={msg.ok ?? null} />
    </Section>
  );
}
