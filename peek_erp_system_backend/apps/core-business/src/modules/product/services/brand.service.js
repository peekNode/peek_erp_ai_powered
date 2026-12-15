const brandRepository = require('../repositories/brand.repository');
const { generateCode } = require('../../../utils/codeGenerator');
const ApiError = require('../../../utils/ApiError');

class BrandService {
  async createBrand(businessId, userId, data) {
    // Auto-generate brand_code if not supplied by the caller
    if (!data.brand_code) {
      data.brand_code = await generateCode('BRD', businessId, brandRepository);
    }

    // Guard against duplicate codes (applies to both auto-generated and manually supplied)
    const existingBrand = await brandRepository.findByBusinessAndCode(businessId, data.brand_code);
    if (existingBrand) {
      throw ApiError.conflict(`Brand with code ${data.brand_code} already exists.`);
    }

    const payload = {
      ...data,
      business_id: businessId,
      created_by: userId,
    };

    return await brandRepository.create(payload);
  }

  async getBrand(uuid, businessId) {
    const brand = await brandRepository.findByIdAndBusiness(uuid, businessId);
    if (!brand) {
      throw ApiError.notFound('Brand not found');
    }
    return brand;
  }

  async listBrands(businessId, query) {
    const { page, limit, search } = query;
    const offset = (page - 1) * limit;

    const { count, rows } = await brandRepository.findAllPaginated(businessId, {
      limit,
      offset,
      search,
    });

    return {
      brands: rows,
      meta: {
        total: count,
        page,
        limit,
        total_pages: Math.ceil(count / limit),
      },
    };
  }

  async updateBrand(uuid, businessId, userId, data) {
    const brand = await this.getBrand(uuid, businessId); // ensures it exists and belongs

    // If changing brand_code, ensure it doesn't conflict
    if (data.brand_code && data.brand_code !== brand.brand_code) {
      const existing = await brandRepository.findByBusinessAndCode(businessId, data.brand_code);
      if (existing) {
        throw ApiError.conflict(`Brand with code ${data.brand_code} already exists.`);
      }
    }

    const payload = {
      ...data,
      updated_by: userId,
    };

    return await brandRepository.update(uuid, payload);
  }

  async deleteBrand(uuid, businessId, userId) {
    await this.getBrand(uuid, businessId); // verify exists

    // Perform soft delete, recording who deleted it
    await brandRepository.softDelete(uuid, userId);
    return true;
  }
}

module.exports = new BrandService();
