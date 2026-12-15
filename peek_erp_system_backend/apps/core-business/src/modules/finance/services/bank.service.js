const bankRepository = require('../repositories/bank.repository');
const bankTransactionRepository = require('../repositories/bankTransaction.repository');
const { generateCode } = require('../../../utils/codeGenerator');
const { sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');

class BankService {
  /**
   * Operations for the actual Bank entities. Remember, balancing is explicitly NOT here.
   */
  async createBank(businessId, userId, payload) {
    const { opening_balance = 0, ...bankPayload } = payload;
    const bank_code = await generateCode('BNK', businessId, bankRepository);

    const t = await sequelize.transaction();
    try {
      const data = {
        ...bankPayload,
        bank_code,
        business_id: businessId,
        current_balance: opening_balance,
        created_by: userId,
      };

      const bank = await bankRepository.create(data, t);

      if (opening_balance > 0) {
        const tx_code = await generateCode('BNKTX', businessId, bankTransactionRepository);
        await bankTransactionRepository.create(
          {
            transaction_code: tx_code,
            bank_uuid: bank.uuid,
            business_id: businessId,
            transaction_type: 'credit',
            amount: opening_balance,
            reason: 'Opening balance',
            reference_type: 'opening',
            created_by: userId,
          },
          t,
        );
      }

      await t.commit();
      logger.info(
        `Bank account ${bank.bank_code} created for business ${businessId} with opening balance ${opening_balance}`,
      );
      return bank;
    } catch (e) {
      await t.rollback();
      logger.error(`Bank creation failed: ${e.message}`);
      throw e;
    }
  }

  async getBank(uuid, businessId) {
    const bank = await bankRepository.findByUuidAndBusiness(uuid, businessId);
    if (!bank) {
      throw ApiError.notFound('Bank account not found.');
    }
    return bank;
  }

  async setBankStatus(uuid, businessId, isActive) {
    await this.getBank(uuid, businessId); // verify exists
    await bankRepository.updateStatus(uuid, isActive);
    return true;
  }

  async listBanks(businessId, query) {
    const { page, limit, account_type, is_active } = query;
    const offset = (page ? page - 1 : 0) * (limit || 10);

    const { count, rows } = await bankRepository.findAllPaginated(businessId, {
      limit: limit || 10,
      offset,
      account_type,
      is_active,
    });

    return {
      banks: rows,
      meta: {
        total: count,
        page: parseInt(page || 1),
        limit: parseInt(limit || 10),
        total_pages: Math.ceil(count / (limit || 10)),
      },
    };
  }
}

module.exports = new BankService();
