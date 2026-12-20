const path = require('path');
const fs = require('fs');
const ApiError = require('../../../utils/ApiError');
const { BranchCustomerDisplay, BranchCustomerPromotion } = require('../../../models');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}


/** The picture type from the file's first bytes, or null if it is not one we accept */
function imageExtension(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.subarray(0, 6).toString('latin1') === 'GIF87a' || buf.subarray(0, 6).toString('latin1') === 'GIF89a') return 'gif';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

class CustomerDisplayService {
  async getOrCreateBranchConfig(branchUuid, userUuid) {
    let cfg = await BranchCustomerDisplay.findOne({ where: { branch_uuid: branchUuid } });
    if (!cfg) {
      cfg = await BranchCustomerDisplay.create(
        { branch_uuid: branchUuid, enabled: false },
        { userId: userUuid },
      );
    }
    return cfg;
  }

  /** Whether the branch uses a customer display (off until the owner switches it on) */
  async isEnabled(branchUuid) {
    const cfg = await BranchCustomerDisplay.findOne({ where: { branch_uuid: branchUuid }, attributes: ['enabled'] });
    return !!cfg?.enabled;
  }

  async getBranchConfig(branchUuid) {
    const cfg = await BranchCustomerDisplay.findOne({ where: { branch_uuid: branchUuid } });
    const promos = await BranchCustomerPromotion.findAll({
      where: { branch_uuid: branchUuid },
      order: [
        ['sort_order', 'ASC'],
        ['created_at', 'DESC'],
      ],
    });
    return { config: cfg, promotions: promos };
  }

  async setEnabled(branchUuid, enabled, userUuid) {
    const cfg = await this.getOrCreateBranchConfig(branchUuid, userUuid);
    if (enabled && !cfg.branding_image_url) {
      throw ApiError.badRequest(
        'Branch representation image is required before enabling customer view.',
        'BRANDING_REQUIRED',
      );
    }
    await cfg.update({ enabled: !!enabled }, { userId: userUuid });
    return cfg;
  }

  async updateInterval(branchUuid, intervalMs, userUuid) {
    const cfg = await this.getOrCreateBranchConfig(branchUuid, userUuid);
    await cfg.update({ carousel_interval_ms: intervalMs }, { userId: userUuid });
    return cfg;
  }

  /**
   * Save an uploaded file to disk and return its public URL.
   * We store files under: uploads/customer-display/<branch_uuid>/<kind>/<filename>
   */
  saveUpload({ branchUuid, kind, originalName, buffer }) {
    // Only real pictures: the type comes from the file's content, not its name, so nothing that
    // a browser would run (HTML, SVG, scripts) can be put on the shop's own address
    const ext = imageExtension(buffer);
    if (!ext) {
      throw ApiError.badRequest('Only JPEG, PNG, GIF or WebP pictures can be uploaded', 'INVALID_FILE_TYPE');
    }
    const base = String(originalName || 'image').replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
    const fileName = `${Date.now()}_${base || 'image'}.${ext}`;
    const relDir = path.join('customer-display', branchUuid, kind);
    const absDir = path.join(process.cwd(), 'uploads', relDir);
    ensureDir(absDir);
    const absPath = path.join(absDir, fileName);
    fs.writeFileSync(absPath, buffer);

    // Served from core-system static route: /cs/static/customer-display/*
    const publicUrl = `/cs/static/${relDir}/${fileName}`.replace(/\\/g, '/');
    return { publicUrl, absPath };
  }

  async setBrandingImage(branchUuid, brandingUrl, userUuid) {
    const cfg = await this.getOrCreateBranchConfig(branchUuid, userUuid);
    await cfg.update({ branding_image_url: brandingUrl }, { userId: userUuid });
    return cfg;
  }

  async createPromotion(branchUuid, imageUrl, userUuid) {
    const max = await BranchCustomerPromotion.max('sort_order', {
      where: { branch_uuid: branchUuid },
    });
    const nextOrder = Number.isFinite(max) ? Number(max) + 1 : 0;
    return await BranchCustomerPromotion.create(
      { branch_uuid: branchUuid, image_url: imageUrl, is_active: true, sort_order: nextOrder },
      { userId: userUuid },
    );
  }

  async updatePromotion(uuid, patch, userUuid) {
    const promo = await BranchCustomerPromotion.findByPk(uuid);
    if (!promo) throw ApiError.notFound('Promotion not found', 'PROMO_NOT_FOUND');
    await promo.update(patch, { userId: userUuid });
    return promo;
  }

  async deletePromotion(uuid, userUuid) {
    const promo = await BranchCustomerPromotion.findByPk(uuid);
    if (!promo) throw ApiError.notFound('Promotion not found', 'PROMO_NOT_FOUND');
    await promo.destroy({ userId: userUuid });
    return true;
  }
}

module.exports = new CustomerDisplayService();
