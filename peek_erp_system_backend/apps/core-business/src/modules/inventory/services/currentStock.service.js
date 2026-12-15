const currentStockRepository = require('../repositories/currentStock.repository');

class CurrentStockService {
  /**
   * Provides read-only access to derived current stock levels.
   */
  async listStock(businessId, query) {
    const { page, limit, product_uuid, branch_id, low_stock, search } = query;
    const offset = (page ? page - 1 : 0) * (limit || 20);

    const { count, rows } = await currentStockRepository.findAllPaginated(businessId, {
      limit: limit || 20,
      offset,
      product_uuid,
      branch_id,
      low_stock: low_stock === 'true' || low_stock === true,
      search: search || null,
    });

    return {
      stocks: rows,
      summary: await currentStockRepository.summary(businessId, { branch_id }),
      meta: {
        total: count,
        page: parseInt(page || 1),
        limit: parseInt(limit || 20),
        total_pages: Math.ceil(count / (limit || 20)),
      },
    };
  }

  // Stock summary can be derived mathematically on client tracking across branches
  // or natively via aggregate functions if explicitly mapped.
}

module.exports = new CurrentStockService();
