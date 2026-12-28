import nodemailer from 'nodemailer';

export function isEmailConfigured() {
  return Boolean(
    process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim()
  );
}

/**
 * Sends ONE short plain-text summary email (no job list) via Gmail SMTP + App Password.
 * Throws on failure so the caller does NOT mark jobs as emailed and GitHub Actions fails visibly.
 */
export async function sendSummaryEmail({
  newCount,
  highScoreCount,
  unscoredCount,
  dashboardUrl,
  transporterOverride = null,
}) {
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD?.trim();
  const emailTo = process.env.EMAIL_TO?.trim() || gmailUser;

  if (!transporterOverride && (!gmailUser || !gmailAppPassword)) {
    throw new Error(
      'Gmail SMTP is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in environment variables.'
    );
  }

  const transporter =
    transporterOverride ||
    nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: gmailUser,
        pass: gmailAppPassword,
      },
    });

  const subject =
    highScoreCount > 0
      ? `Job Search Agent: ${newCount} new job${newCount === 1 ? '' : 's'} (${highScoreCount} scored 80+)`
      : `Job Search Agent: ${newCount} new job${newCount === 1 ? '' : 's'} found`;

  const lines = [
    `New eligible jobs: ${newCount}`,
    `Scoring 80 or more: ${highScoreCount}`,
  ];

  if (unscoredCount > 0) {
    lines.push(
      `Not scored yet: ${unscoredCount} (will be scored in a future run or from the dashboard)`
    );
  }

  if (dashboardUrl) {
    lines.push('', `Dashboard: ${dashboardUrl}`);
  }

  const text = lines.join('\n');

  await transporter.sendMail({
    from: `"Job Search Agent" <${gmailUser || emailTo}>`,
    to: emailTo,
    subject,
    text,
  });

  return { sent: true, subject, to: emailTo };
}
