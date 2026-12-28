import nodemailer from 'nodemailer';

const transport = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null;

// Never throws and never makes the user wait: a mail outage shouldn't fail a paid order.
export function sendMail(to, subject, text) {
  if (!transport) {
    if (process.env.NODE_ENV === 'production') console.error('SMTP_URL is not set, so an email was not sent');
    else console.log(`\n--- Email to ${to}: ${subject} ---\n${text}\n---`);
    return;
  }
  transport.sendMail({ from: process.env.MAIL_FROM, to, subject, text })
    .catch((err) => console.error('Email failed:', err.message));
}

export const notifyTeam = (subject, text) => sendMail(process.env.TEAM_EMAIL || 'team@localhost', subject, text);
