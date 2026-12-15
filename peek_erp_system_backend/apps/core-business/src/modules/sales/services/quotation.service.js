const { sequelize } = require('../../../models');
const quotationRepository = require('../repositories/quotation.repository');
const settingsCache = require('../../../services/settings.cache');
const { generateCode } = require('../../../utils/codeGenerator');
const { dateIn, toCents, toAmount } = require('../../../utils/installmentCollection');
const ApiError = require('../../../utils/ApiError');

class QuotationService {
  async create(businessId, branchId, userId, payload) {
    const { items, non_stock_items: nonStock, customer_uuid: customerUuid } = payload;

    // Product names come from the database, not from the till, and only from this business
    const batches = new Map(
      (await quotationRepository.findBatches(items.map((i) => i.stock_uuid), businessId)).map((b) => [b.uuid, b]),
    );
    if (items.some((i) => !batches.has(i.stock_uuid))) {
      throw ApiError.badRequest('One of the products was not found.');
    }
    if (customerUuid && !(await quotationRepository.customerExists(customerUuid, businessId))) {
      throw ApiError.badRequest('Customer not found.');
    }
    const timezone = settingsCache.getForBusiness(businessId, 'General.timezone', 'Asia/Colombo');
    if (payload.valid_until < dateIn(timezone)) {
      throw ApiError.badRequest('The last valid day must not be in the past.');
    }

    const lines = [
      ...items.map((i) => {
        const { product } = batches.get(i.stock_uuid);
        return { ...i, product_uuid: product.uuid, name: product.name, sku: product.sku, unit: product.unit };
      }),
      ...nonStock.map((i) => ({ ...i, unit: i.unit || null })),
    ];
    const total = (pick) => lines.reduce((s, l) => s + Math.round(toCents(pick(l)) * l.quantity), 0);
    const gross = total((l) => l.selling_price);
    const discount = total((l) => l.discount_per_unit);

    const quotationNo = await generateCode('QUO', businessId, quotationRepository);
    const row = await sequelize.transaction((t) =>
      quotationRepository.createWithItems(
        {
          quotation_no: quotationNo,
          business_id: businessId,
          branch_id: branchId,
          customer_uuid: customerUuid || null,
          customer_name: customerUuid ? null : payload.customer_name || null,
          gross_amount: toAmount(gross),
          total_discount: toAmount(discount),
          total_amount: toAmount(gross - discount),
          valid_until: payload.valid_until,
          notes: payload.notes || null,
          with_signature: payload.with_signature,
          created_by: userId,
        },
        lines,
        t,
      ),
    );
    return await this.getById(row.uuid, businessId);
  }

  async getById(uuid, businessId) {
    const quotation = await quotationRepository.findByUuid(uuid, businessId);
    if (!quotation) throw ApiError.notFound('Quotation not found.');
    return quotation;
  }

  async list(businessId, { page, limit, status, search }) {
    const { count, rows } = await quotationRepository.findAllPaginated(businessId, {
      limit,
      offset: (page - 1) * limit,
      status,
      search,
    });
    return { quotations: rows, meta: { total: count, page, limit } };
  }

  async cancel(uuid, businessId) {
    if (await quotationRepository.cancel(uuid, businessId)) return;
    const { status } = await this.getById(uuid, businessId);
    throw ApiError.badRequest(`This quotation is already ${status}.`);
  }
}

module.exports = new QuotationService();
