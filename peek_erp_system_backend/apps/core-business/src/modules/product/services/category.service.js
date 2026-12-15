const categoryRepository = require('../repositories/category.repository');
const { generateCode } = require('../../../utils/codeGenerator');
const ApiError = require('../../../utils/ApiError');

class CategoryService {
  async createCategory(businessId, userId, data) {
    // Auto-generate category_code if not supplied by the caller
    if (!data.category_code) {
      data.category_code = await generateCode('CAT', businessId, categoryRepository);
    }

    // Guard against duplicate codes (applies to both auto-generated and manually supplied)
    const existingCategory = await categoryRepository.findByBusinessAndCode(
      businessId,
      data.category_code,
    );
    if (existingCategory) {
      throw ApiError.conflict(`Category with code ${data.category_code} already exists.`);
    }

    const payload = {
      ...data,
      business_id: businessId,
      created_by: userId,
    };

    return await categoryRepository.create(payload);
  }

  async getCategory(uuid, businessId) {
    const category = await categoryRepository.findByIdAndBusiness(uuid, businessId);
    if (!category) {
      throw ApiError.notFound('Category not found');
    }
    return category;
  }

  async listCategories(businessId, query) {
    const { page, limit, search } = query;
    const offset = (page - 1) * limit;

    const { count, rows } = await categoryRepository.findAllPaginated(businessId, {
      limit,
      offset,
      search,
    });

    return {
      categories: rows,
      meta: {
        total: count,
        page,
        limit,
        total_pages: Math.ceil(count / limit),
      },
    };
  }

  async updateCategory(uuid, businessId, userId, data) {
    const category = await this.getCategory(uuid, businessId); // ensures it exists and belongs

    // If changing category_code, ensure it doesn't conflict
    if (data.category_code && data.category_code !== category.category_code) {
      const existing = await categoryRepository.findByBusinessAndCode(
        businessId,
        data.category_code,
      );
      if (existing) {
        throw ApiError.conflict(`Category with code ${data.category_code} already exists.`);
      }
    }

    const payload = {
      ...data,
      updated_by: userId,
    };

    return await categoryRepository.update(uuid, payload);
  }

  async deleteCategory(uuid, businessId, userId) {
    await this.getCategory(uuid, businessId); // verify exists

    // Perform soft delete, recording who deleted it
    await categoryRepository.softDelete(uuid, userId);
    return true;
  }
}

module.exports = new CategoryService();
