const { Op } = require('sequelize');
const { branchScopeWhere } = require('../../../utils/requestContext');
const { Quotation, QuotationItem, Customer, CurrentStock, Product } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

const CUSTOMER = {
  model: Customer,
  as: 'customer',
  attributes: ['uuid', 'name', 'phone', 'email', 'customer_code'],
  required: false,
};

class QuotationRepository {
  async countAllForBusiness(businessId) {
    return await Quotation.count({ where: { business_id: businessId } });
  }

  async findByBusinessAndCode(businessId, code) {
    return await Quotation.findOne({ where: { business_id: businessId, quotation_no: code } });
  }

  async createWithItems(quotation, items, transaction) {
    const row = await Quotation.create(quotation, { transaction });
    await QuotationItem.bulkCreate(
      items.map((item, i) => ({ ...item, quotation_uuid: row.uuid, line_number: i + 1 })),
      { transaction },
    );
    return row;
  }

  /** Batches of this business, with their product. */
  async findBatches(uuids, businessId) {
    return await CurrentStock.findAll({
      where: { uuid: { [Op.in]: uuids }, business_id: businessId },
      include: [{ model: Product, as: 'product', attributes: ['uuid', 'name', 'sku', 'unit'] }],
    });
  }

  async customerExists(uuid, businessId) {
    return (await Customer.count({ where: { uuid, business_id: businessId } })) > 0;
  }

  async findByUuid(uuid, businessId) {
    return await Quotation.findOne({
      where: { uuid, business_id: businessId, ...branchScopeWhere() },
      include: [
        CUSTOMER,
        {
          model: QuotationItem,
          as: 'items',
          include: [
            {
              model: CurrentStock,
              as: 'stock',
              attributes: ['uuid', 'available_quantity', 'min_price', 'purchase_price', 'expiry_date'],
              required: false,
            },
          ],
        },
      ],
      order: [[{ model: QuotationItem, as: 'items' }, 'line_number', 'ASC']],
    });
  }

  async findAllPaginated(businessId, { limit, offset, status, search }) {
    const where = { business_id: businessId, ...branchScopeWhere() };
    if (status) where.status = status;
    if (search) {
      const like = { [Op.iLike]: `%${search}%` };
      where[Op.or] = [{ quotation_no: like }, { customer_name: like }, { '$customer.name$': like }];
    }
    return await Quotation.findAndCountAll({
      where,
      include: [CUSTOMER],
      limit,
      offset,
      order: [['created_at', 'DESC']],
      subQuery: false,
    });
  }

  async cancel(uuid, businessId) {
    const [count] = await Quotation.update(
      { status: 'cancelled' },
      { where: { uuid, business_id: businessId, status: 'open', ...branchScopeWhere() } },
    );
    return count > 0;
  }

  /** Called by the sale, in its transaction. Two bills can never use the same quotation. */
  async markConverted(uuid, businessId, saleUuid, transaction) {
    const [count] = await Quotation.update(
      { status: 'converted', sale_uuid: saleUuid },
      { where: { uuid, business_id: businessId, status: 'open', ...branchScopeWhere() }, transaction },
    );
    if (!count) throw ApiError.badRequest('This quotation was already used or cancelled.');
  }
}

module.exports = new QuotationRepository();
