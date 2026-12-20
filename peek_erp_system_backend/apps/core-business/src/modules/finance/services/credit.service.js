const creditRepository = require('../repositories/credit.repository');
const creditProcessor = require('../processors/credit.processor');
const bankProcessor = require('../processors/bank.processor');
const cashProcessor = require('../processors/cash.processor');
const { sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { generateCode } = require('../../../utils/codeGenerator');
const { uniqueRef } = require('../../../utils/uniqueRef');
const logger = require('../../../globals/logger');

class CreditService {
  /**
   * Operations for Creating Credits
   */
  async createCredit(businessId, userId, payload) {
    let credit_code = payload.credit_code;
    if (!credit_code) {
      credit_code = await generateCode('CRD', businessId, creditRepository);
    }

    const data = {
      ...payload,
      credit_code,
      business_id: businessId,
      status: 'active',
      created_by: userId,
    };

    const credit = await creditRepository.create(data, null);
    logger.info(`Credit ${credit.credit_code} created for business ${businessId}`);
    return credit;
  }

  async listCredits(businessId, query) {
    const { page, limit, status, credit_type, connected_party_type, connected_party_uuid, search } = query;
    const offset = (page ? page - 1 : 0) * (limit || 10);

    const { count, rows } = await creditRepository.findAllPaginated(businessId, {
      limit: limit || 10,
      offset,
      status,
      credit_type,
      connected_party_type,
      connected_party_uuid,
      search: search || undefined,
    });

    return {
      credits: rows,
      summary: await creditRepository.summary(businessId),
      meta: { total: count, page, limit },
    };
  }

  /**
   * One payment against one credit, with its cash or bank entry.
   */
  async processPayment(creditUuid, businessId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      const paymentRecord = await this._payOne(creditUuid, businessId, userId, payload, t);
      await t.commit();
      logger.info(`Successfully orchestrated payment for Credit ${creditUuid}`);
      return paymentRecord;
    } catch (e) {
      await t.rollback();
      logger.error(`Orchestrating Credit Payment failed: ${e.message}`);
      throw e;
    }
  }

  /**
   * Records a payment on one credit inside transaction `t`, and books it in the cash book or the
   * bank: a receivable brings money in, paying a payable takes it out.
   * `note`: added to the ledger text (e.g. that it is part of a larger payment).
   */
  async _payOne(creditUuid, businessId, userId, payload, t, note = '') {
    const paymentRecord = await creditProcessor.processPayment(
      creditUuid,
      businessId,
      {
        amount: payload.amount,
        payment_code: payload.payment_code || uniqueRef('CR-PAY'),
        remarks: payload.remarks || '',
        payment_method: payload.ledger_type,
        created_by: userId,
      },
      t,
    );

    const credit = await creditRepository.findByUuidAndBusinessLock(creditUuid, businessId, t);
    const isBank = payload.ledger_type === 'bank';
    const direction =
      credit.credit_type === 'payable' ? (isBank ? 'debit' : 'out') : isBank ? 'credit' : 'in';

    if (isBank) {
      if (!payload.bank_uuid)
        throw ApiError.badRequest('bank_uuid is required for Bank ledger payments.');
      await bankProcessor.processTransaction(
        payload.bank_uuid,
        businessId,
        {
          transaction_code: uniqueRef('BX-CR'),
          transaction_type: direction,
          amount: payload.amount,
          reference_type: 'credit_payment',
          reference_uuid: paymentRecord.uuid,
          reason: `Payment against Credit ${credit.credit_code}${note}`,
          created_by: userId,
        },
        t,
      );
    } else {
      await cashProcessor.processCashTransaction(
        businessId,
        {
          transaction_code: uniqueRef('CX-CR'),
          transaction_type: direction,
          amount: payload.amount,
          connected_party_type: credit.connected_party_type,
          connected_party_uuid: credit.connected_party_uuid,
          branch_id: credit.branch_id,
          reason: `Cash payment against Credit ${credit.credit_code}${note}`,
          created_by: userId,
        },
        t,
      );
    }
    return paymentRecord;
  }

  /**
   * Money paid at the counter on a credit bill (inside the bill's transaction `t`): booked as the
   * credit's first payment, so the credit keeps the full bill amount and shows what is left.
   */
  async payOnOpen(credit, businessId, userId, { amount, method, bank_uuid, ref }, t) {
    const paid = Math.round(Number(amount || 0) * 100) / 100;
    if (paid <= 0) return null;
    if (paid >= Number(credit.amount)) {
      throw ApiError.badRequest(
        'The amount paid now covers the whole bill: record it as a cash or bank payment instead of credit.',
      );
    }
    if (method === 'bank' && !bank_uuid) {
      throw ApiError.badRequest('Choose the bank account for the amount paid now.');
    }
    return this._payOne(
      credit.uuid,
      businessId,
      userId,
      { amount: paid, ledger_type: method === 'bank' ? 'bank' : 'cash', bank_uuid, remarks: `Paid with ${ref}` },
      t,
      ` (paid with ${ref})`,
    );
  }

  /**
   * Everything about one customer or supplier: who it is, totals, and every credit with its
   * payments, oldest first.
   */
  async getParty(businessId, partyType, partyUuid) {
    const party = await creditRepository.findParty(businessId, partyType, partyUuid);
    const credits = await creditRepository.findPartyCredits(businessId, partyType, partyUuid);
    if (!party && credits.length === 0) throw ApiError.notFound('No credits found for this party.');

    const cents = (v) => Math.round(v * 100) / 100;
    const today = new Date().toISOString().slice(0, 10);
    const rows = credits.map((c) => {
      const plain = c.get({ plain: true });
      const payments = (plain.payments || []).sort((x, y) => new Date(x.paid_at) - new Date(y.paid_at));
      const paid = cents(payments.reduce((sum, p) => sum + Number(p.amount), 0));
      const remaining = cents(Math.max(0, Number(plain.amount) - paid));
      const due = String(plain.due_date).slice(0, 10);
      return { ...plain, payments, paid, remaining, overdue: remaining > 0 && due < today };
    });

    const totals = (type) => {
      const list = rows.filter((r) => r.credit_type === type);
      return {
        count: list.length,
        open_count: list.filter((r) => r.remaining > 0).length,
        total: cents(list.reduce((s, r) => s + Number(r.amount), 0)),
        paid: cents(list.reduce((s, r) => s + r.paid, 0)),
        outstanding: cents(list.reduce((s, r) => s + r.remaining, 0)),
        overdue: cents(list.filter((r) => r.overdue).reduce((s, r) => s + r.remaining, 0)),
      };
    };

    const payments = rows
      .flatMap((r) => r.payments.map((p) => ({ ...p, credit_code: r.credit_code, credit_type: r.credit_type })))
      .sort((x, y) => new Date(y.paid_at) - new Date(x.paid_at));

    return {
      party: {
        type: partyType,
        uuid: partyUuid,
        name: party?.name || null,
        phone: party?.phone || null,
      },
      receivable: totals('receivable'),
      payable: totals('payable'),
      credits: rows,
      payments,
    };
  }

  /**
   * One payment from (or to) a party, spread over its open credits of one type.
   * Without `allocations` the oldest bills are paid first (first come, first served); with them,
   * each listed credit gets the given amount. Everything happens in one transaction.
   */
  async payParty(businessId, userId, partyType, partyUuid, payload) {
    const cents = (v) => Math.round(v * 100) / 100;
    const total = cents(Number(payload.amount));
    const t = await sequelize.transaction();
    try {
      const open = await creditRepository.findOpenPartyCreditsLock(businessId, partyType, partyUuid, t);
      const types = [...new Set(open.map((c) => c.credit_type))];
      const creditType = payload.credit_type || (types.length === 1 ? types[0] : null);
      if (!creditType) {
        throw ApiError.badRequest(
          open.length
            ? 'This party has both money owed to you and money you owe: choose which one this payment is for.'
            : 'This party has nothing left to pay.',
        );
      }
      const credits = open.filter((c) => c.credit_type === creditType);
      const remainingOf = (c) => cents(Number(c.amount) - Number(c.get('paid') || 0));
      const outstanding = cents(credits.reduce((s, c) => s + remainingOf(c), 0));
      if (total > outstanding) {
        throw ApiError.badRequest(
          `The amount is more than what is open (${outstanding.toFixed(2)}).`,
          'OVERPAYMENT',
        );
      }

      let plan;
      if (payload.allocations?.length) {
        const byId = new Map(credits.map((c) => [c.uuid, c]));
        plan = payload.allocations
          .filter((a) => Number(a.amount) > 0)
          .map((a) => {
            const c = byId.get(a.credit_uuid);
            if (!c) throw ApiError.badRequest('A chosen credit is not open for this party.');
            const amount = cents(Number(a.amount));
            if (amount > remainingOf(c)) {
              throw ApiError.badRequest(
                `${c.credit_code}: only ${remainingOf(c).toFixed(2)} is left to pay.`,
                'OVERPAYMENT',
              );
            }
            return { credit: c, amount };
          });
        const sum = cents(plan.reduce((s, x) => s + x.amount, 0));
        if (sum !== total) {
          throw ApiError.badRequest(
            `The amounts per credit add up to ${sum.toFixed(2)}, not ${total.toFixed(2)}.`,
          );
        }
      } else {
        plan = [];
        let left = total;
        for (const c of credits) {
          if (left <= 0) break;
          const amount = cents(Math.min(left, remainingOf(c)));
          if (amount > 0) plan.push({ credit: c, amount });
          left = cents(left - amount);
        }
      }

      const note = plan.length > 1 ? ` (part of ${total.toFixed(2)} in one payment)` : '';
      const result = [];
      for (const { credit, amount } of plan) {
        const payment = await this._payOne(
          credit.uuid,
          businessId,
          userId,
          { ...payload, amount, payment_code: undefined },
          t,
          note,
        );
        const left = cents(remainingOf(credit) - amount);
        result.push({
          credit_uuid: credit.uuid,
          credit_code: credit.credit_code,
          amount,
          remaining: left,
          status: left === 0 ? 'settled' : 'partially_paid',
          payment_code: payment.payment_code,
        });
      }

      await t.commit();
      logger.info(
        `Party payment of ${total} for ${partyType} ${partyUuid}: ${result.map((r) => r.credit_code).join(', ')}`,
      );
      return {
        credit_type: creditType,
        amount: total,
        allocations: result,
        outstanding_after: cents(outstanding - total),
      };
    } catch (e) {
      await t.rollback();
      throw e;
    }
  }
}

module.exports = new CreditService();
