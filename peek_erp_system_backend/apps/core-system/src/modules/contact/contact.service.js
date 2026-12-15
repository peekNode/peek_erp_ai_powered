'use strict';

const { Op } = require('sequelize');
const { ContactRequest } = require('../../models');
const ApiError = require('../../utils/ApiError');
const NotificationClient = require('../../services/notification-client.service');

const REPEAT_MS = 24 * 60 * 60 * 1000;

class ContactService {
  /** Saves a request from the website. The same person sending it twice in a day counts once. */
  static async create(data) {
    const repeated = await ContactRequest.count({
      where: {
        email: data.email,
        request_type: data.request_type,
        status: 'new',
        created_at: { [Op.gt]: new Date(Date.now() - REPEAT_MS) },
      },
    });
    if (repeated) return;

    await ContactRequest.create(data);
    const what = data.request_type === 'demo' ? 'a demo' : 'the application';
    NotificationClient.sendToRoles(['Super Admin', 'Admin'], {
      title: data.request_type === 'demo' ? 'New demo request' : 'New application request',
      message: `${data.name} of ${data.business_name} asked for ${what}.`,
      channels: ['push'],
      meta: { event: 'contact_request', request_type: data.request_type },
    });
  }

  static async list({ page, limit, status }) {
    const [{ rows, count }, open] = await Promise.all([
      ContactRequest.findAndCountAll({
        where: status ? { status } : {},
        order: [['created_at', 'DESC']],
        limit,
        offset: (page - 1) * limit,
      }),
      ContactRequest.count({ where: { status: 'new' } }),
    ]);
    return { requests: rows, open, meta: { total: count, page, limit } };
  }

  static async update(uuid, { status, note }, userUuid) {
    const request = await ContactRequest.findByPk(uuid);
    if (!request) throw ApiError.notFound('Request not found');
    return request.update({
      status,
      ...(note !== undefined && { note }),
      handled_by: userUuid,
      handled_at: new Date(),
    });
  }
}

module.exports = ContactService;
