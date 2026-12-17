'use strict';

/**
 * Messages about a subscription. They go to the owners of the business, the admins and the super
 * admins, each as a message of their own, and never to managers, cashiers or other staff.
 */

const { Business } = require('../../../models');
const NotificationClient = require('../../../services/notification-client.service');
const { sendMail } = require('../../../services/mailer.service');
const logger = require('../../../globals/logger');

const RECIPIENTS = ['Owner', 'Admin', 'Super Admin'];

const escape = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Also by email to the owners: a message inside the system does not reach someone who is locked out. */
async function emailOwners(businessUuid, subject, text) {
  if (!process.env.SMTP_HOST) return;
  const owners = await NotificationClient.findRecipients(['Owner'], businessUuid);
  await Promise.all(
    owners.map((owner) =>
      sendMail({
        to: owner.email,
        subject,
        text: `Hello ${owner.first_name || ''},\n\n${text}\n`,
        html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#17203a;max-width:480px"><p>Hello ${escape(owner.first_name || '')},</p><p>${escape(text)}</p></div>`,
      }).catch((err) => logger.error(`Subscription email could not be sent: ${err.message}`)),
    ),
  );
}

/**
 * @returns {Promise<boolean>} whether it reached somebody, so that the caller can try again later
 */
async function notify(businessUuid, { type, title, message, priority = 'INFO', email = false }) {
  try {
    const business = await Business.findByPk(businessUuid, { attributes: ['name'] });
    const subject = business ? `${business.name}: ${title}` : title;
    const reached = await NotificationClient.sendToRoles(
      RECIPIENTS,
      {
        title: subject.slice(0, 200),
        message,
        meta: { push_event: type, type: 'SYSTEM', contextType: 'SYSTEM', priority, business_uuid: businessUuid },
      },
      businessUuid,
    );
    if (email && reached) await emailOwners(businessUuid, subject, message);
    return reached > 0;
  } catch (err) {
    logger.error(`Subscription message could not be sent: ${err.message}`);
    return false;
  }
}

module.exports = { notify };
