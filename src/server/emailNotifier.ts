import nodemailer from 'nodemailer';

export type EmailProviderMode = 'resend' | 'smtp' | 'disabled';

export interface NewRegistrationNotification {
  registrationType: 'user_email' | 'user_google' | 'gor_owner';
  name: string;
  email: string;
  phoneWa?: string | null;
  role: string;
  gorName?: string | null;
  gorCity?: string | null;
  gorSlug?: string | null;
  planId?: string | null;
  registeredAtIso?: string;
}

export interface EmailSendResult {
  sent: boolean;
  mode: EmailProviderMode;
  recipients: string[];
  error?: string;
}

function getRecipients(): string[] {
  const raw =
    process.env.ADMIN_NOTIFY_EMAILS ||
    process.env.SUPER_ADMIN_EMAILS ||
    '';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
}

export function getEmailMode(): EmailProviderMode {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  if (resendKey && resendKey.length >= 10 && !resendKey.toLowerCase().includes('your_')) {
    return 'resend';
  }
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  if (smtpHost && smtpUser && smtpPass) {
    return 'smtp';
  }
  return 'disabled';
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatWibTimestamp(iso?: string): string {
  const dt = iso ? new Date(iso) : new Date();
  try {
    return (
      new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'full',
        timeStyle: 'medium',
        timeZone: 'Asia/Jakarta',
      }).format(dt) + ' WIB'
    );
  } catch {
    return dt.toISOString();
  }
}

function buildRegistrationEmail(payload: NewRegistrationNotification): {
  subject: string;
  text: string;
  html: string;
} {
  const typeLabel =
    payload.registrationType === 'gor_owner'
      ? 'Pendaftaran Mitra GOR Baru'
      : payload.registrationType === 'user_google'
      ? 'Registrasi Pengguna Baru (Google)'
      : 'Registrasi Pengguna Baru (Email)';

  const timestamp = formatWibTimestamp(payload.registeredAtIso);
  const appUrl = (process.env.APP_URL || '').replace(/\/+$/, '');

  const subject =
    payload.registrationType === 'gor_owner' && payload.gorName
      ? `[SmashCourt] Mitra GOR Baru: ${payload.gorName}`
      : `[SmashCourt] ${typeLabel}: ${payload.name}`;

  const rows: Array<[string, string]> = [
    ['Jenis Pendaftaran', typeLabel],
    ['Nama', payload.name],
    ['Email', payload.email],
    ['WhatsApp', payload.phoneWa || '-'],
    ['Peran (Role)', payload.role],
  ];

  if (payload.gorName) {
    rows.push(['Nama GOR', payload.gorName]);
  }
  if (payload.gorCity) {
    rows.push(['Kota', payload.gorCity]);
  }
  if (payload.planId) {
    rows.push(['Paket Langganan', payload.planId.toUpperCase()]);
  }
  if (payload.gorSlug && appUrl) {
    rows.push(['Link Publik GOR', `${appUrl}/${payload.gorSlug}`]);
  }
  rows.push(['Waktu Daftar', timestamp]);

  const text = [
    `Notifikasi SmashCourt — ${typeLabel}`,
    '==========================================',
    ...rows.map(([k, v]) => `${k}: ${v}`),
    '',
    'Email ini dikirim otomatis ke Super Admin SmashCourt.',
  ].join('\n');

  const tableRowsHtml = rows
    .map(
      ([k, v]) => `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #E3E4DF;font-weight:700;color:#4F4F4E;width:38%;font-size:13px;">
            ${escapeHtml(k)}
          </td>
          <td style="padding:10px 12px;border-bottom:1px solid #E3E4DF;color:#212120;font-size:13px;">
            ${escapeHtml(v)}
          </td>
        </tr>`
    )
    .join('');

  const html = `
<!doctype html>
<html lang="id">
  <body style="margin:0;padding:24px;background:#FAFAFA;font-family:Inter,Arial,sans-serif;color:#212120;">
    <div style="max-width:560px;margin:0 auto;border:2px solid #212120;background:#FFFFFF;">
      <div style="background:#212120;padding:20px 24px;color:#FFFFFF;">
        <div style="display:inline-block;background:#E0FF4F;color:#212120;font-weight:800;font-size:11px;letter-spacing:0.08em;padding:4px 10px;text-transform:uppercase;">
          SMASHCOURT · SUPER ADMIN ALERT
        </div>
        <h2 style="margin:12px 0 0;font-size:20px;line-height:1.3;color:#FFFFFF;">
          ${escapeHtml(typeLabel)}
        </h2>
      </div>
      <div style="padding:20px 24px;">
        <p style="margin:0 0 16px;font-size:14px;color:#4F4F4E;line-height:1.5;">
          Ada pendaftaran baru yang tercatat di platform SmashCourt. Berikut detailnya:
        </p>
        <table style="width:100%;border-collapse:collapse;border:1px solid #E3E4DF;">
          ${tableRowsHtml}
        </table>
        <p style="margin:20px 0 0;font-size:12px;color:#8A8A88;">
          Email ini dikirim otomatis oleh sistem notifikasi SmashCourt ke alamat Super Admin.
        </p>
      </div>
    </div>
  </body>
</html>`.trim();

  return { subject, text, html };
}

async function sendRawEmail(params: {
  to: string[];
  subject: string;
  text: string;
  html: string;
}): Promise<EmailSendResult> {
  const mode = getEmailMode();
  if (mode === 'disabled') {
    return {
      sent: false,
      mode,
      recipients: params.to,
      error: 'Konfigurasi email (RESEND_API_KEY atau SMTP_HOST/SMTP_USER/SMTP_PASS) belum diisi.',
    };
  }
  if (params.to.length === 0) {
    return {
      sent: false,
      mode,
      recipients: [],
      error: 'SUPER_ADMIN_EMAILS / ADMIN_NOTIFY_EMAILS kosong atau tidak valid.',
    };
  }

  if (mode === 'resend') {
    const apiKey = process.env.RESEND_API_KEY!.trim();
    const from = (
      process.env.EMAIL_FROM || 'SmashCourt <onboarding@resend.dev>'
    ).trim();

    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
    });

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      return {
        sent: false,
        mode,
        recipients: params.to,
        error: `Resend API error (${resp.status}): ${errBody.slice(0, 200)}`,
      };
    }

    return { sent: true, mode, recipients: params.to };
  }

  // SMTP mode via nodemailer (Gmail App Password, Brevo, Mailtrap, Zoho, etc.)
  const host = process.env.SMTP_HOST!.trim();
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === 'true'
      : port === 465;
  const user = process.env.SMTP_USER!.trim();
  const pass = process.env.SMTP_PASS!.trim();
  const from = (process.env.EMAIL_FROM || `SmashCourt <${user}>`).trim();

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 4500,
    greetingTimeout: 4500,
    socketTimeout: 5000,
  });

  await transporter.sendMail({
    from,
    to: params.to.join(', '),
    subject: params.subject,
    text: params.text,
    html: params.html,
  });

  return { sent: true, mode, recipients: params.to };
}

/**
 * Sends a registration notification email to Super Admin(s).
 * Safely bounded by a 5s timeout and never throws so user registration is never blocked.
 */
export async function notifySuperAdminNewRegistration(
  payload: NewRegistrationNotification
): Promise<EmailSendResult> {
  const recipients = getRecipients();
  const mode = getEmailMode();

  if (mode === 'disabled') {
    console.info(
      `[EmailNotifier] Skip notifikasi registrasi (${payload.email}) — email belum dikonfigurasi.`
    );
    return { sent: false, mode, recipients };
  }

  const emailContent = buildRegistrationEmail(payload);
  const timeoutPromise = new Promise<EmailSendResult>((resolve) =>
    setTimeout(
      () =>
        resolve({
          sent: false,
          mode,
          recipients,
          error: 'Email notification timeout (5000ms).',
        }),
      5000
    )
  );

  try {
    const result = await Promise.race([
      sendRawEmail({ to: recipients, ...emailContent }),
      timeoutPromise,
    ]);
    if (!result.sent && result.error) {
      console.warn('[EmailNotifier] Gagal mengirim email:', result.error);
    }
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[EmailNotifier] Error pengiriman email:', msg);
    return { sent: false, mode, recipients, error: msg };
  }
}

export async function sendSuperAdminTestEmail(): Promise<EmailSendResult> {
  return notifySuperAdminNewRegistration({
    registrationType: 'user_email',
    name: 'Uji Coba Notifikasi SmashCourt',
    email: 'test-register@smashcourt.id',
    phoneWa: '6281234567890',
    role: 'player',
    registeredAtIso: new Date().toISOString(),
  });
}
