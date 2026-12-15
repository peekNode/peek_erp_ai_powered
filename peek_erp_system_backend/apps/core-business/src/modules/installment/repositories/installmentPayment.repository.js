const { InstallmentPayment, InstallmentContract } = require('../../../models');

class InstallmentPaymentRepository {
  async bulkCreate(rows, transaction) {
    return await InstallmentPayment.bulkCreate(rows, { transaction });
  }

  async findByUuidAndBusiness(uuid, businessId, transaction) {
    return await InstallmentPayment.findOne({
      where: { uuid },
      include: [
        {
          model: InstallmentContract,
          as: 'contract',
          where: { business_id: businessId },
          required: true,
        },
      ],
      transaction,
    });
  }

  async findByUuidLock(uuid, transaction) {
    return await InstallmentPayment.findOne({
      where: { uuid },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
  }

  /** Every instalment that is not paid in full, locked, oldest first. */
  async findOpenByContractLock(contractUuid, transaction) {
    return await InstallmentPayment.findAll({
      where: { contract_uuid: contractUuid, status: ['pending', 'overdue'] },
      order: [['payment_number', 'ASC']],
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
  }

  async update(uuid, payload, transaction) {
    return await InstallmentPayment.update(payload, { where: { uuid }, transaction });
  }

  async markOverdue(businessId, today) {
    return await InstallmentPayment.update(
      { status: 'overdue' },
      {
        where: {
          status: 'pending',
          due_date: { [require('sequelize').Op.lt]: today },
        },
        include: [
          {
            model: InstallmentContract,
            as: 'contract',
            where: { business_id: businessId },
            required: true,
          },
        ],
      },
    );
  }
}

module.exports = new InstallmentPaymentRepository();
