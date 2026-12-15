'use strict';

const nodemailer = require('nodemailer');
const logger = require('../globals/logger');

/**
 * Sends emails over SMTP. During development they end up in the test mailbox, http://localhost:8025.
 * What is in an email is never logged: it can contain a link that opens an account.
 */
const port = parseInt(process.env.SMTP_PORT || '587', 10);
let transport;

async function sendMail({ to, subject, text, html }) {
  if (!process.env.SMTP_HOST) {
    logger.error('Email not sent: SMTP_HOST is not configured');
    return;
  }
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    // With a login, never send it over an unencrypted connection
    requireTLS: Boolean(process.env.SMTP_USER),
    ...(process.env.SMTP_USER && {
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    }),
    connectionTimeout: 10000,
  });
  await transport.sendMail({
    from: process.env.MAIL_FROM || 'PeekERP <no-reply@localhost>',
    to,
    subject,
    text,
    html,
  });
}

module.exports = { sendMail };
