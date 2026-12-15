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

  async findPendingByContract(contractUuid) {
    return await InstallmentPayment.findAll({
      where: { contract_uuid: contractUuid, status: 'pending' },
      order: [['payment_number', 'ASC']],
    });
  }

  async update(uuid, payload, transaction) {
    return await InstallmentPayment.update(payload, { where: { uuid }, transaction });
  }

  async countPendingByContract(contractUuid, transaction) {
    return await InstallmentPayment.count({
      where: { contract_uuid: contractUuid, status: ['pending', 'overdue'] },
      transaction,
    });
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
