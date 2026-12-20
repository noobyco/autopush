import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { localEnv } from "./token.mjs";

const LOGO = join(import.meta.dirname, "brand/logo-mail.png");

export function mailConfig(env = process.env) {
  const file = localEnv();
  const dir = (env.AUTOPUSH_MAIL_DIR || file.AUTOPUSH_MAIL_DIR || "").trim();
  const resend = (env.RESEND_API_KEY || file.RESEND_API_KEY || "").trim();
  const from = (
    env.AUTOPUSH_MAIL_FROM ||
    file.AUTOPUSH_MAIL_FROM ||
    "AutoPush <admin@moinuddin.site>"
  ).trim();
  return {
    dir,
    resend,
    from,
    ready: !!(dir || resend),
  };
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"]/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char],
  );
}

function brandedHtml({ eyebrow, title, intro, inner, note }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700&family=Source+Sans+3:wght@400;600&display=swap" rel="stylesheet" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#09090d;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#09090d;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellspacing="0" cellpadding="0" style="max-width:560px;width:100%;background:#121218;border:1px solid #2a2a36;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="background:linear-gradient(180deg,#1b1430 0%,#121218 100%);padding:32px 28px 24px;text-align:center;">
              <img src="cid:autopush-logo" width="88" height="88" alt="AutoPush" style="display:block;margin:0 auto 14px;border:0;outline:none;" />
              <p style="margin:0;font-family:Outfit,Arial,sans-serif;font-size:12px;letter-spacing:0.22em;text-transform:uppercase;color:#b69aff;">${escapeHtml(eyebrow)}</p>
              <h1 style="margin:10px 0 0;font-family:Outfit,Arial,sans-serif;font-size:28px;line-height:1.2;color:#f6f5fb;">${escapeHtml(title)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 28px;font-family:'Source Sans 3',Georgia,serif;color:#d5d4e0;font-size:16px;line-height:1.6;">
              <p style="margin:0 0 18px;">${escapeHtml(intro)}</p>
              ${inner}
              <p style="margin:22px 0 0;font-size:14px;color:#a3a3b3;">${escapeHtml(note)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px 24px;border-top:1px solid #2a2a36;text-align:center;">
              <img src="cid:autopush-logo" width="36" height="36" alt="" style="display:block;margin:0 auto 10px;border:0;" />
              <p style="margin:0;font-family:Outfit,Arial,sans-serif;font-size:15px;color:#f6f5fb;">AutoPush</p>
              <p style="margin:6px 0 0;font-family:'Source Sans 3',Georgia,serif;font-size:13px;color:#a3a3b3;">Grok Imagine Video to YouTube Shorts</p>
              <p style="margin:14px 0 0;font-family:'Source Sans 3',Georgia,serif;font-size:12px;color:#7d7d8c;line-height:1.6;">
                Sent by AutoPush from admin@moinuddin.site<br />
                <a href="https://moinuddin.site" style="color:#b69aff;text-decoration:none;">moinuddin.site</a>
                · Keep this email private
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function stepsHtml(items) {
  return items
    .map(
      (item, index) =>
        `<tr>
          <td style="padding:0 0 10px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#1a1a24;border:1px solid #303038;border-radius:12px;">
              <tr>
                <td width="42" valign="top" style="padding:12px 0 12px 14px;font-family:Outfit,Arial,sans-serif;font-size:15px;font-weight:700;color:#b69aff;">${index + 1}</td>
                <td style="padding:12px 14px 12px 0;font-family:'Source Sans 3',Georgia,serif;font-size:15px;color:#f6f5fb;">${escapeHtml(item)}</td>
              </tr>
            </table>
          </td>
        </tr>`,
    )
    .join("");
}

export function resetPasswordMessage(code) {
  const text =
    "Use this code in AutoPush to choose a new password.\n\n" +
    "1. Open AutoPush and click Sign in.\n" +
    "2. Click Forgot password.\n" +
    "3. Enter this email address.\n" +
    "4. Enter reset code: " +
    code +
    "\n" +
    "5. Type a new password (at least 8 characters).\n\n" +
    "The code expires in 30 minutes. If you did not ask for this, ignore the email.";
  return {
    subject: "Reset your AutoPush password",
    text,
    html: brandedHtml({
      eyebrow: "Password reset",
      title: "Your AutoPush reset code",
      intro:
        "Use this code in AutoPush to choose a new password. It expires in 30 minutes.",
      inner: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px;">
          <tr>
            <td align="center" style="background:#1b1430;border:1px solid #8261f8;border-radius:14px;padding:18px;">
              <p style="margin:0 0 6px;font-family:Outfit,Arial,sans-serif;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#b69aff;">Reset code</p>
              <p style="margin:0;font-family:Outfit,ui-monospace,monospace;font-size:32px;letter-spacing:0.18em;color:#f6f5fb;">${escapeHtml(code)}</p>
            </td>
          </tr>
        </table>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">${stepsHtml(
          [
            "Open AutoPush and click Sign in.",
            "Click Forgot password.",
            "Enter this email address.",
            "Enter the reset code above.",
            "Type a new password (at least 8 characters).",
          ],
        )}</table>`,
      note: "If you did not ask for this, you can ignore this email. Your password will stay the same.",
    }),
  };
}

export function welcomeMessage(email, name) {
  const greeting = name
    ? `Welcome to AutoPush, ${name}.`
    : "Welcome to AutoPush.";
  const text =
    greeting +
    "\n\nYour AutoPush account is ready. Library backups use this email:\n" +
    email +
    "\n\n1. Connect a Grok API key in Accounts.\n" +
    "2. Write a prompt in Studio and generate a Short.\n" +
    "3. Review clips in Library, then publish to YouTube.\n" +
    "4. Sign in on another computer with this email to restore your library.\n\n" +
    "Grok keys and YouTube sign-in stay on each computer. They are not uploaded.\n" +
    "If you did not create this account, ignore this email.";
  return {
    subject: "Welcome to AutoPush",
    text,
    html: brandedHtml({
      eyebrow: "Welcome",
      title: name ? `Welcome, ${name}` : "Welcome to AutoPush",
      intro:
        "Your AutoPush account is ready. Videos, chats and saved prompts will sync to your cloud library when you are signed in.",
      inner: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px;background:#1a1a24;border:1px solid #303038;border-radius:14px;">
        <tr>
          <td style="padding:16px 18px 6px;font-family:'Source Sans 3',Georgia,serif;font-size:15px;color:#a3a3b3;">Signed in as</td>
        </tr>
        <tr>
          <td style="padding:0 18px 16px;font-family:Outfit,Arial,sans-serif;font-size:16px;color:#f6f5fb;">${escapeHtml(email)}</td>
        </tr>
      </table>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">${stepsHtml(
        [
          "Connect a Grok API key in Accounts.",
          "Write a prompt in Studio and generate a Short.",
          "Review clips in Library, then publish to YouTube.",
          "Sign in on another computer with this email to restore your library.",
        ],
      )}</table>`,
      note: "Grok keys and YouTube sign-in stay on each computer. If you did not create this account, ignore this email.",
    }),
  };
}

export function loginUpdatedMessage(email, password) {
  const text =
    "Your AutoPush username and password were updated.\n\n" +
    "Email: " +
    email +
    "\nPassword: " +
    password +
    "\n\nKeep this email private. Anyone with these details can restore your library.";
  return {
    subject: "Your AutoPush login",
    text,
    html: brandedHtml({
      eyebrow: "Account updated",
      title: "Your new AutoPush login",
      intro:
        "Your AutoPush username and password were updated. Keep this email private.",
      inner: `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#1a1a24;border:1px solid #303038;border-radius:14px;">
        <tr>
          <td style="padding:16px 18px;font-family:'Source Sans 3',Georgia,serif;font-size:15px;color:#a3a3b3;">Email</td>
        </tr>
        <tr>
          <td style="padding:0 18px 12px;font-family:Outfit,Arial,sans-serif;font-size:16px;color:#f6f5fb;">${escapeHtml(email)}</td>
        </tr>
        <tr>
          <td style="padding:0 18px 6px;font-family:'Source Sans 3',Georgia,serif;font-size:15px;color:#a3a3b3;">Password</td>
        </tr>
        <tr>
          <td style="padding:0 18px 16px;font-family:Outfit,ui-monospace,monospace;font-size:16px;color:#f6f5fb;">${escapeHtml(password)}</td>
        </tr>
      </table>`,
      note: "Anyone with these details can restore your library. Sign in on AutoPush with this email and password.",
    }),
  };
}

export async function sendMail({ to, subject, text, html }, env = process.env) {
  const config = mailConfig(env);
  if (!config.ready)
    throw Error(
      "AutoPush email is unavailable. Set RESEND_API_KEY and AUTOPUSH_MAIL_FROM.",
    );
  if (config.dir) {
    mkdirSync(config.dir, { recursive: true, mode: 0o700 });
    writeFileSync(
      join(
        config.dir,
        Date.now() + "-" + to.replace(/[^a-z0-9@._-]/gi, "_") + ".txt",
      ),
      "To: " + to + "\nSubject: " + subject + "\n\n" + text,
      { mode: 0o600 },
    );
    return;
  }
  const logo = readFileSync(LOGO).toString("base64");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: "Bearer " + config.resend,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: config.from,
      to: [to],
      subject,
      text,
      html,
      attachments: [
        {
          filename: "autopush-logo.png",
          content: logo,
          content_id: "autopush-logo",
          content_type: "image/png",
        },
      ],
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw Error("Could not send email. " + body.slice(0, 180));
  }
}
