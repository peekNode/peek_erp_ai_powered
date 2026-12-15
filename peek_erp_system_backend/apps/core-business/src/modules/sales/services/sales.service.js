const salesOrchestrator = require('../orchestrators/sales.orchestrator');
const salesRepository = require('../repositories/sales.repository');
const returnRepository = require('../repositories/return.repository');
const { sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../globals/logger');
const { emitCheckoutEvent } = require('../../../utils/checkoutNotifier');

class SalesService {
  /**
   * Creates a fully completed sale atomically.
   */
  async createSale(businessId, branchId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      const sale = await salesOrchestrator.executeSale(businessId, branchId, userId, payload, t);
      await t.commit();
      logger.info(`SalesService: Sale ${sale.uuid} committed.`);

      // Notify checkout queue in real-time (fire-and-forget)
      const enriched = await salesRepository.findByUuidAndBusiness(sale.uuid, businessId);
      emitCheckoutEvent(`branch:${branchId}`, 'checkout:new', enriched);

      return enriched ?? sale;
    } catch (err) {
      await t.rollback();
      logger.error(`SalesService: Sale rolled back — ${err.message}`);
      throw err;
    }
  }

  /**
   * Saves a sale as a draft — no stock or payment side effects.
   */
  async saveDraft(businessId, branchId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      const sale = await salesOrchestrator.saveDraft(businessId, branchId, userId, payload, t);
      await t.commit();
      logger.info(`SalesService: Draft ${sale.uuid} saved.`);
      return sale;
    } catch (err) {
      await t.rollback();
      logger.error(`SalesService: Draft save rolled back — ${err.message}`);
      throw err;
    }
  }

  /**
   * Completes an existing draft: applies stock movements + payment atomically.
   */
  async completeDraft(uuid, businessId, branchId, userId, paymentPayload) {
    const t = await sequelize.transaction();
    try {
      const sale = await salesRepository.findByUuidAndBusinessLock(uuid, businessId, t);
      if (!sale) throw ApiError.notFound('Sale not found.');
      if (sale.status !== 'draft') {
        throw ApiError.badRequest(`Only drafts can be completed. Current status: ${sale.status}`);
      }
      if (
        (!sale.items || sale.items.length === 0) &&
        (!sale.nonStockItems || sale.nonStockItems.length === 0)
      ) {
        throw ApiError.badRequest('Draft has no items.');
      }

      await salesOrchestrator.completeDraft(sale, businessId, branchId, userId, paymentPayload, t);
      await t.commit();
      logger.info(`SalesService: Draft ${uuid} completed.`);

      // Return the fully enriched record
      return await salesRepository.findByUuidAndBusiness(uuid, businessId);
    } catch (err) {
      await t.rollback();
      logger.error(`SalesService: Draft completion rolled back — ${err.message}`);
      throw err;
    }
  }

  /**
   * Cancels a DRAFT sale only.
   * Completed sales must be returned — use createReturn() instead.
   */
  async cancelSale(uuid, businessId) {
    const t = await sequelize.transaction();
    try {
      const sale = await salesRepository.findByUuidAndBusinessLock(uuid, businessId, t);
      if (!sale) throw ApiError.notFound('Sale not found.');
      if (sale.status !== 'draft') {
        throw ApiError.badRequest(
          `Only draft sales can be cancelled. Completed sales must be returned instead.`,
        );
      }
      await salesRepository.updateStatus(uuid, 'cancelled', t);
      await t.commit();
      logger.info(`SalesService: Draft ${uuid} cancelled.`);
      return true;
    } catch (err) {
      await t.rollback();
      throw err;
    }
  }

  /**
   * Process an immediate return for a completed or partially_returned sale.
   */
  async createReturn(saleUuid, businessId, branchId, userId, payload) {
    const t = await sequelize.transaction();
    try {
      const salesReturn = await salesOrchestrator.executeReturn(
        saleUuid,
        businessId,
        branchId,
        userId,
        payload,
        t,
      );
      await t.commit();
      logger.info(`SalesService: Return for sale ${saleUuid} committed.`);
      return salesReturn;
    } catch (err) {
      await t.rollback();
      logger.error(`SalesService: Return rolled back — ${err.message}`);
      throw err;
    }
  }

  async getCheckoutQueue(businessId, branchId) {
    return await salesRepository.findCheckoutQueue(businessId, branchId);
  }

  async checkoutSale(uuid, businessId, branchId, userId) {
    const t = await sequelize.transaction();
    try {
      const sale = await salesRepository.findByUuidAndBusinessLock(uuid, businessId, t);
      if (!sale) throw ApiError.notFound('Sale not found.');
      if (sale.checkout_status === 'checked_out') {
        throw ApiError.badRequest('This sale has already been checked out.');
      }
      await salesRepository.markCheckedOut(uuid, userId, t);
      await t.commit();
      logger.info(`SalesService: Sale ${uuid} checked out by ${userId}.`);

      // Notify all branch clients that this queue item is done
      emitCheckoutEvent(`branch:${branchId}`, 'checkout:done', {
        sale_uuid: uuid,
        checked_by: userId,
      });

      return true;
    } catch (err) {
      await t.rollback();
      throw err;
    }
  }

  async listSales(businessId, query) {
    const { page = 1, limit = 10, customer_uuid, status, start_date, end_date } = query;
    const offset = (page - 1) * limit;

    try {
      const { count, rows } = await salesRepository.findAllPaginated(businessId, {
        limit: parseInt(limit),
        offset,
        customer_uuid,
        status,
        start_date,
        end_date,
      });

      return {
        sales: rows,
        meta: { total: count, page: parseInt(page), limit: parseInt(limit) },
      };
    } catch (err) {
      // DB schema not yet synced (e.g. product_uuid column missing) — fall back to a
      // query that uses stock_uuid → CurrentStock → Product (no product_uuid needed).
      logger.warn(`SalesService.listSales: falling back to stock-path query — ${err.message}`);
      const {
        Sales,
        SalesItem,
        NonStockSaleItem,
        Customer,
        CurrentStock,
        Product,
      } = require('../../../models');
      const where = { business_id: businessId };
      if (customer_uuid) where.customer_uuid = customer_uuid;
      if (status) where.status = status;
      const { count, rows } = await Sales.findAndCountAll({
        where,
        limit: parseInt(limit),
        offset,
        order: [['sold_at', 'DESC']],
        include: [
          { model: Customer, as: 'customer', required: false },
          {
            model: SalesItem,
            as: 'items',
            include: [
              {
                model: CurrentStock,
                as: 'stock',
                attributes: ['uuid', 'product_uuid'],
                required: false,
                include: [
                  {
                    model: Product,
                    as: 'product',
                    attributes: ['uuid', 'name', 'sku', 'unit'],
                    required: false,
                  },
                ],
              },
            ],
          },
          {
            model: NonStockSaleItem,
            as: 'nonStockItems',
            required: false,
          },
        ],
        distinct: true,
      });
      return {
        sales: rows,
        meta: { total: count, page: parseInt(page), limit: parseInt(limit) },
      };
    }
  }

  async getById(uuid, businessId) {
    try {
      const sale = await salesRepository.findByUuidAndBusiness(uuid, businessId);
      if (!sale) throw ApiError.notFound('Sale not found.');
      return sale;
    } catch (err) {
      // Re-throw explicit API errors (e.g. 404) — only swallow unexpected DB/SQL errors.
      if (err.statusCode) throw err;
      // DB schema not yet synced — fall back to stock_uuid → CurrentStock → Product path.
      logger.warn(`SalesService.getById: falling back to stock-path query — ${err.message}`);
      const {
        Sales,
        SalesItem,
        NonStockSaleItem,
        Customer,
        CurrentStock,
        Product,
      } = require('../../../models');
      const sale = await Sales.findOne({
        where: { uuid, business_id: businessId },
        include: [
          { model: Customer, as: 'customer', required: false },
          {
            model: SalesItem,
            as: 'items',
            include: [
              {
                model: CurrentStock,
                as: 'stock',
                attributes: ['uuid', 'product_uuid'],
                required: false,
                include: [
                  {
                    model: Product,
                    as: 'product',
                    attributes: ['uuid', 'name', 'sku', 'unit'],
                    required: false,
                  },
                ],
              },
            ],
          },
          {
            model: NonStockSaleItem,
            as: 'nonStockItems',
            required: false,
          },
        ],
      });
      if (!sale) throw ApiError.notFound('Sale not found.');
      return sale;
    }
  }
}

module.exports = new SalesService();
