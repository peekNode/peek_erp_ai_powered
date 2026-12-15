const productRepository = require('../repositories/product.repository');
const categoryRepository = require('../repositories/category.repository');
const subCategoryRepository = require('../repositories/subCategory.repository');
const brandRepository = require('../repositories/brand.repository');
const { generateCode } = require('../../../utils/codeGenerator');
const ApiError = require('../../../utils/ApiError');

class ProductService {
  async _verifyRelations(data, businessId) {
    if (data.category_uuid) {
      const category = await categoryRepository.findByIdAndBusiness(data.category_uuid, businessId);
      if (!category) throw ApiError.badRequest('Referenced Category does not exist.');
    }

    if (data.sub_category_uuid) {
      const subCategory = await subCategoryRepository.findByIdAndBusiness(
        data.sub_category_uuid,
        businessId,
      );
      if (!subCategory) {
        throw ApiError.badRequest('Referenced SubCategory does not exist.');
      }
      if (data.category_uuid && subCategory.category_uuid !== data.category_uuid) {
        throw ApiError.badRequest('SubCategory does not belong to the selected Category.');
      }
    }

    if (data.brand_uuid) {
      const brand = await brandRepository.findByIdAndBusiness(data.brand_uuid, businessId);
      if (!brand) throw ApiError.badRequest('Referenced Brand does not exist.');
    }
  }

  async createProduct(businessId, userId, data) {
    // Relationships Check
    await this._verifyRelations(data, businessId);

    // Auto-generate product_code if not supplied by the caller
    if (!data.product_code) {
      data.product_code = await generateCode('PRD', businessId, productRepository);
    }

    // Guard against duplicate codes (applies to both auto-generated and manually supplied)
    const existing = await productRepository.findByBusinessAndCode(businessId, data.product_code);
    if (existing) {
      throw ApiError.conflict(`Product with code ${data.product_code} already exists.`);
    }

    const payload = {
      ...data,
      business_id: businessId,
      created_by: userId,
    };

    return await productRepository.create(payload);
  }

  async getProduct(uuid, businessId) {
    const product = await productRepository.findByIdAndBusiness(uuid, businessId);
    if (!product) {
      throw ApiError.notFound('Product not found');
    }
    return product;
  }

  async listProducts(businessId, query) {
    const { page, limit, search, category_uuid, brand_uuid } = query;
    const offset = (page - 1) * limit;

    const { count, rows } = await productRepository.findAllPaginated(businessId, {
      limit,
      offset,
      search,
      category_uuid,
      brand_uuid,
    });

    return {
      products: rows,
      meta: {
        total: count,
        page,
        limit,
        total_pages: Math.ceil(count / limit),
      },
    };
  }

  async updateProduct(uuid, businessId, userId, data) {
    const product = await this.getProduct(uuid, businessId);

    // Fill in missing relations for validation if partially updated
    const relationData = {
      category_uuid: data.category_uuid !== undefined ? data.category_uuid : product.category_uuid,
      sub_category_uuid:
        data.sub_category_uuid !== undefined ? data.sub_category_uuid : product.sub_category_uuid,
      brand_uuid: data.brand_uuid !== undefined ? data.brand_uuid : product.brand_uuid,
    };

    if (data.category_uuid || data.sub_category_uuid || data.brand_uuid) {
      await this._verifyRelations(relationData, businessId);
    }

    if (data.product_code && data.product_code !== product.product_code) {
      const existing = await productRepository.findByBusinessAndCode(businessId, data.product_code);
      if (existing) {
        throw ApiError.conflict(`Product with code ${data.product_code} already exists.`);
      }
    }

    const payload = {
      ...data,
      updated_by: userId,
    };

    return await productRepository.update(uuid, payload);
  }

  async deleteProduct(uuid, businessId, userId) {
    await this.getProduct(uuid, businessId);
    await productRepository.softDelete(uuid, userId);
    return true;
  }
}

module.exports = new ProductService();
