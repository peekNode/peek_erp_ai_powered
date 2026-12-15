const customerRepository = require('../repositories/customer.repository');
const loyaltyRepository = require('../repositories/loyalty.repository');
const { sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const { generateCode } = require('../../../utils/codeGenerator');

class CustomerService {
  /**
   * Operations for Creating Customers natively cascading loyalty ledgers
   */
  async createCustomerWithLoyalty(businessId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      if (!payload.customer_code) {
        payload.customer_code = await generateCode('CST', businessId, customerRepository);
      }
      const existingCode = await customerRepository.findByBusinessAndCode(
        businessId,
        payload.customer_code,
      );
      if (existingCode) {
        throw ApiError.conflict(`Customer with code ${payload.customer_code} already exists.`);
      }

      const customerData = {
        ...payload,
        business_id: businessId,
        created_by: userId,
      };

      // 1. Create native customer
      const customer = await customerRepository.create(customerData, t);

      // 2. Cascade loyalty initialization under identical transaction boundary
      const loyaltyData = {
        customer_uuid: customer.uuid,
        business_id: businessId,
        points_balance: 0,
        redeemed_points: 0,
      };

      await loyaltyRepository.create(loyaltyData, t);

      await t.commit();
      logger.info(
        `Customer ${customer.customer_code} created alongside Loyalty Ledger successfully.`,
      );
      return customer;
    } catch (e) {
      await t.rollback();
      logger.error(`Cascading Customer creation failed: ${e.message}`);
      throw e;
    }
  }

  async getCustomer(uuid, businessId) {
    const customer = await customerRepository.findByUuidAndBusiness(uuid, businessId);
    if (!customer) {
      throw ApiError.notFound('Customer not found.');
    }
    return customer;
  }

  async updateCustomer(uuid, businessId, payload) {
    // Basic fields patch
    await this.getCustomer(uuid, businessId); // ensures exists mapping business logic

    await customerRepository.update(uuid, payload, null);
    logger.info(`Customer ${uuid} updated configurations.`);
    return true;
  }

  async deleteCustomer(uuid, businessId) {
    await this.getCustomer(uuid, businessId); // verify business jurisdiction bounds
    await customerRepository.delete(uuid, null);
    logger.info(`Customer ${uuid} soft deleted successfully.`);
    return true;
  }

  async listCustomers(businessId, query) {
    const { page, limit, search } = query;
    const offset = (page ? page - 1 : 0) * (limit || 10);

    const { count, rows } = await customerRepository.findAllPaginated(businessId, {
      limit: limit || 10,
      offset,
      search,
    });

    return {
      customers: rows,
      meta: {
        total: count,
        page: parseInt(page || 1),
        limit: parseInt(limit || 10),
      },
    };
  }
}

module.exports = new CustomerService();
