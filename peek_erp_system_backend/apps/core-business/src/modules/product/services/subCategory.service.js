const subCategoryRepository = require('../repositories/subCategory.repository');
const categoryRepository = require('../repositories/category.repository');
const { generateCode } = require('../../../utils/codeGenerator');
const ApiError = require('../../../utils/ApiError');

class SubCategoryService {
  async createSubCategory(businessId, userId, data) {
    // Check if category exists and belongs to this business
    const category = await categoryRepository.findByIdAndBusiness(data.category_uuid, businessId);
    if (!category) {
      throw ApiError.badRequest(
        'Referenced Category does not exist or does not belong to your business.',
      );
    }

    // Auto-generate sub_category_code if not supplied by the caller
    if (!data.sub_category_code) {
      data.sub_category_code = await generateCode('SUB', businessId, subCategoryRepository);
    }

    // Guard against duplicate codes (applies to both auto-generated and manually supplied)
    const existing = await subCategoryRepository.findByBusinessAndCode(
      businessId,
      data.sub_category_code,
    );
    if (existing) {
      throw ApiError.conflict(`SubCategory with code ${data.sub_category_code} already exists.`);
    }

    const payload = {
      ...data,
      business_id: businessId,
      created_by: userId,
    };

    return await subCategoryRepository.create(payload);
  }

  async getSubCategory(uuid, businessId) {
    const subCategory = await subCategoryRepository.findByIdAndBusiness(uuid, businessId);
    if (!subCategory) {
      throw ApiError.notFound('SubCategory not found');
    }
    return subCategory;
  }

  async listSubCategories(businessId, query) {
    const { page, limit, search, category_uuid } = query;
    const offset = (page - 1) * limit;

    const { count, rows } = await subCategoryRepository.findAllPaginated(businessId, {
      limit,
      offset,
      search,
      category_uuid,
    });

    return {
      subCategories: rows,
      meta: {
        total: count,
        page,
        limit,
        total_pages: Math.ceil(count / limit),
      },
    };
  }

  async updateSubCategory(uuid, businessId, userId, data) {
    const subCategory = await this.getSubCategory(uuid, businessId);

    // Category validation if updating category_uuid
    if (data.category_uuid && data.category_uuid !== subCategory.category_uuid) {
      const category = await categoryRepository.findByIdAndBusiness(data.category_uuid, businessId);
      if (!category) {
        throw ApiError.badRequest(
          'Referenced Category does not exist or does not belong to your business.',
        );
      }
    }

    if (data.sub_category_code && data.sub_category_code !== subCategory.sub_category_code) {
      const existing = await subCategoryRepository.findByBusinessAndCode(
        businessId,
        data.sub_category_code,
      );
      if (existing) {
        throw ApiError.conflict(`SubCategory with code ${data.sub_category_code} already exists.`);
      }
    }

    const payload = {
      ...data,
      updated_by: userId,
    };

    return await subCategoryRepository.update(uuid, payload);
  }

  async deleteSubCategory(uuid, businessId, userId) {
    await this.getSubCategory(uuid, businessId);

    await subCategoryRepository.softDelete(uuid, userId);
    return true;
  }
}

module.exports = new SubCategoryService();
