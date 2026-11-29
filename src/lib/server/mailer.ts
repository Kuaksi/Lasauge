import "server-only";
import nodemailer from "nodemailer";

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/** Outbox kept in memory in dev/test so e2e tests can read verification links. */
const globalOutbox = globalThis as unknown as { __lasaugeOutbox?: Mail[] };
export function devOutbox(): Mail[] {
  return (globalOutbox.__lasaugeOutbox ??= []);
}

export async function sendMail(mail: Mail): Promise<void> {
  const transport = process.env.MAIL_TRANSPORT ?? "console";
  const from = process.env.MAIL_FROM ?? "Lasauge <no-reply@example.com>";
  if (transport === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html }),
    });
    if (!res.ok) throw new Error(`Resend failed: ${res.status} ${await res.text()}`);
    return;
  }
  if (transport === "smtp") {
    const t = nodemailer.createTransport(process.env.SMTP_URL);
    await t.sendMail({ from, ...mail });
    return;
  }
  const box = devOutbox();
  box.push(mail);
  if (box.length > 200) box.shift();
  console.log(`\n📧 [dev mail] to=${mail.to}\n   subject: ${mail.subject}\n   ${mail.text.replace(/\n/g, "\n   ")}\n`);
}

export function emailLayout(title: string, body: string, cta?: { label: string; url: string }): string {
  return `<!doctype html><html><body style="background:#12101f;color:#f4ecd8;font-family:Arial,sans-serif;padding:24px">
  <div style="max-width:480px;margin:auto;background:#2b2433;border:4px solid #7a4c2a;padding:24px">
    <h1 style="color:#f2c94c;font-size:22px;margin-top:0">${title}</h1>
    <p style="line-height:1.5">${body}</p>
    ${cta ? `<p><a href="${cta.url}" style="display:inline-block;background:#f2c94c;color:#2a1a0e;padding:12px 18px;text-decoration:none;font-weight:bold;border:3px solid #140d08">${cta.label}</a></p><p style="font-size:12px;color:#c9c3b6">Or paste this link: ${cta.url}</p>` : ""}
  </div></body></html>`;
}
