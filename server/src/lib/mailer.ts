import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';

let transport: Transporter | null = null;

/** Email is on once a host and its login are all filled in. */
export const mailConfigured = () => Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);

function transporter(): Transporter {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    });
  }
  return transport;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The sign-in email: the code big and plain, in sevAi's colours. */
export async function sendSignInCode(to: string, code: string) {
  const html = `<!doctype html><html><body style="margin:0;background:#FBF8F3;font-family:Segoe UI,Helvetica,Arial,sans-serif;color:#1A1633">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
    <table role="presentation" width="440" cellpadding="0" cellspacing="0" style="max-width:440px;background:#fff;border:2px solid #1A1633;border-radius:24px;box-shadow:6px 6px 0 #1A1633">
      <tr><td style="padding:32px 32px 8px;font-size:22px;font-weight:700">sev<span style="color:#FF5A4E">Ai</span></td></tr>
      <tr><td style="padding:8px 32px 0;font-size:16px;line-height:1.5">Here is your code to sign in to sevAi:</td></tr>
      <tr><td style="padding:20px 32px"><div style="font-size:36px;letter-spacing:10px;font-weight:800;text-align:center;padding:16px;border-radius:16px;background:#E8F7F4;color:#0B6B63">${escape(code)}</div></td></tr>
      <tr><td style="padding:0 32px 32px;font-size:14px;color:#7B7795;line-height:1.5">It works for 10 minutes. If you didn't ask for it, you can ignore this email.</td></tr>
    </table>
  </td></tr></table></body></html>`;
  await transporter().sendMail({
    from: env.smtp.from,
    to,
    subject: `${code} is your sevAi sign-in code`,
    text: `Your sevAi sign-in code is ${code}. It works for 10 minutes. If you didn't ask for it, ignore this email.`,
    html,
  });
}
