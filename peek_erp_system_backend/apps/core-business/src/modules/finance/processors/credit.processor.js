const creditRepository = require('../repositories/credit.repository');
const creditPaymentRepository = require('../repositories/creditPayment.repository');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

class CreditProcessor {
  /**
   * Automates the lifecycle of a Credit mapping from active -> partially_paid -> settled
   */
  async processPayment(creditUuid, businessId, payload, transaction) {
    if (!transaction) throw ApiError.internal('CreditProcessor requires a transaction.');

    const { amount, payment_code, remarks, created_by, payment_method } = payload;
    const paymentAmount = parseFloat(amount);

    if (isNaN(paymentAmount) || paymentAmount <= 0) {
      throw ApiError.badRequest('CreditPayment amount must be strictly positive.');
    }

    // 1. Lock the Credit object securely
    const credit = await creditRepository.findByUuidAndBusinessLock(
      creditUuid,
      businessId,
      transaction,
    );
    if (!credit) {
      throw ApiError.notFound('Credit record not found.');
    }

    if (credit.status === 'settled') {
      throw ApiError.badRequest('Credit is already settled.');
    }

    // Calculate previously paid
    const previousPayments = credit.payments
      ? credit.payments.reduce((acc, p) => acc + parseFloat(p.amount), 0.0)
      : 0.0;
    // Work in cents: summing decimal amounts as floats left e.g. 3404.7999999999993,
    // so paying the exact remaining 3404.80 was rejected as an overpayment.
    const toCents = (v) => Math.round(v * 100) / 100;
    const remainingBalance = toCents(parseFloat(credit.amount) - previousPayments);

    // 2. Reject overpayments
    if (toCents(paymentAmount) > remainingBalance) {
      throw ApiError.badRequest(
        `Overpayment not allowed. Remaining balance is ${remainingBalance}.`,
      );
    }

    // 3. Create Payment Log
    // received_by is required by the model — the user executing this payment is the receiver.
    const newPaymentPayload = {
      payment_code,
      credit_uuid: credit.uuid,
      amount: paymentAmount,
      received_by: created_by,
      payment_method: payment_method || null,
      remarks: remarks || null,
    };

    const payment = await creditPaymentRepository.create(newPaymentPayload, transaction);

    // 4. Lifecycle calculation
    const newRemainingBalance = toCents(remainingBalance - paymentAmount);
    let newStatus = credit.status;

    if (newRemainingBalance === 0) {
      newStatus = 'settled';
    } else if (newRemainingBalance < parseFloat(credit.amount)) {
      newStatus = 'partially_paid';
    }

    if (newStatus !== credit.status) {
      await creditRepository.updateStatus(credit.uuid, newStatus, transaction);
      logger.info(
        `CreditProcessor: Transitioned credit ${credit.uuid} from ${credit.status} -> ${newStatus}`,
      );
    }

    return payment;
  }
}

module.exports = new CreditProcessor();
