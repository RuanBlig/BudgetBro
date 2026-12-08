/**
 * Transactional email. Uses Resend if RESEND_API_KEY is set, otherwise SMTP via Nodemailer.
 * If neither is configured, the email is logged to the server console (dev only).
 */
import nodemailer from 'nodemailer';

interface Mail { to: string; subject: string; html: string; text: string }

function from() {
  return process.env.EMAIL_FROM || 'BudgetBro <noreply@budgetbro.co.za>';
}

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY || process.env.SMTP_HOST);
}

export async function sendMail(mail: Mail): Promise<void> {
  if (process.env.RESEND_API_KEY) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: from(), to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
    });
    if (!r.ok) throw new Error(`Resend error ${r.status}: ${await r.text()}`);
    return;
  }
  if (process.env.SMTP_HOST) {
    const port = Number(process.env.SMTP_PORT || 587);
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    await transport.sendMail({ from: from(), ...mail });
    return;
  }
  console.warn('[email] No RESEND_API_KEY or SMTP_HOST set. Email not sent. Preview:\n', `To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}`);
}

export function resetEmail(opts: { name: string; link: string; code: string }) {
  const { name, link, code } = opts;
  const text = `Howzit ${name},

Someone (hopefully you) asked to reset your BudgetBro password.

Reset link: ${link}

Or enter this 6-digit code in the app: ${code}

The link and code expire in 30 minutes. If you didn't ask for this, you can ignore this email and your password stays the same.

Cheers,
The BudgetBro team`;

  const html = `<!doctype html><html><body style="margin:0;background:#F4F2EE;font-family:Inter,Arial,sans-serif;color:#1A1A1A">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table width="520" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E5E1DA;border-radius:16px;overflow:hidden">
<tr><td style="background:#022C22;padding:20px 28px;color:#FFFFFF;font-size:20px;font-weight:800">Budget<span style="color:#F5A623">Bro</span></td></tr>
<tr><td style="padding:28px">
<p style="font-size:18px;font-weight:700;margin:0 0 12px">Howzit ${escapeHtml(name)},</p>
<p style="margin:0 0 20px;line-height:1.5">Someone (hopefully you) asked to reset your BudgetBro password. Tap the button below to choose a new one.</p>
<p style="margin:0 0 24px"><a href="${link}" style="display:inline-block;background:#059669;color:#FFFFFF;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:700">Reset my password</a></p>
<p style="margin:0 0 8px;color:#555">Or enter this code in the app:</p>
<p style="font-size:30px;letter-spacing:8px;font-weight:800;margin:0 0 24px;color:#022C22">${code}</p>
<p style="margin:0;color:#777;font-size:13px;line-height:1.5">The link and code expire in 30 minutes. If you didn't ask for this, ignore this email and your password stays the same.</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject: 'Reset your BudgetBro password', html, text };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
