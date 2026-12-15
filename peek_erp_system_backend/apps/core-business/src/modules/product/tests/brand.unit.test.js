const brandService = require('../services/brand.service');
const brandRepository = require('../repositories/brand.repository');
const ApiError = require('../../../utils/ApiError');

jest.mock('../repositories/brand.repository');

describe('BrandService Unit Tests', () => {
  const mockBusinessId = 'biz-uuid-123';
  const mockUserId = 'user-uuid-123';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createBrand', () => {
    it('should create a brand successfully', async () => {
      const data = { brand_code: 'B01', name: 'Test Brand' };

      brandRepository.findByBusinessAndCode.mockResolvedValue(null);
      brandRepository.create.mockResolvedValue({ uuid: 'brand-uuid-1', ...data });

      const result = await brandService.createBrand(mockBusinessId, mockUserId, data);

      expect(brandRepository.findByBusinessAndCode).toHaveBeenCalledWith(mockBusinessId, 'B01');
      expect(brandRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          ...data,
          business_id: mockBusinessId,
          created_by: mockUserId,
        }),
      );
      expect(result.uuid).toBe('brand-uuid-1');
    });

    it('should throw Conflict if brand_code already exists', async () => {
      const data = { brand_code: 'B01', name: 'Existing Brand' };

      brandRepository.findByBusinessAndCode.mockResolvedValue({ uuid: 'brand-uuid-old' });

      await expect(brandService.createBrand(mockBusinessId, mockUserId, data)).rejects.toThrow(
        ApiError,
      );
    });
  });

  describe('listBrands', () => {
    it('should return paginated brands', async () => {
      brandRepository.findAllPaginated.mockResolvedValue({
        count: 1,
        rows: [{ uuid: 'brand-uuid-1', name: 'Test Brand' }],
      });

      const result = await brandService.listBrands(mockBusinessId, {
        page: 1,
        limit: 10,
        search: '',
      });
      expect(result.meta.total).toBe(1);
      expect(result.brands.length).toBe(1);
    });
  });
});
