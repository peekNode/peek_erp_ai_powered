const Joi = require('joi');
const ApiError = require('../utils/ApiError');

const sendNotificationSchema = Joi.object({
  title: Joi.string().required(),
  message: Joi.string().required(),
  channels: Joi.array()
    .items(Joi.string().valid('sms', 'email', 'push'))
    .min(1)
    .required(),
  target: Joi.object({
    user_uuid: Joi.string().uuid().optional(),
    role: Joi.string().optional(),
    business_uuid: Joi.string().uuid().optional(),
    branch_uuid: Joi.string().uuid().optional(),
    all_users: Joi.boolean().optional().default(false),
  })
    .or('user_uuid', 'role', 'business_uuid', 'branch_uuid', 'all_users')
    .required(),
  meta: Joi.object().optional(),
});

const validateSendNotification = (req, res, next) => {
  const { error, value } = sendNotificationSchema.validate(req.body, { abortEarly: false });
  if (error) {
    const errorMessages = error.details.map((detail) => detail.message).join(', ');
    return next(ApiError.badRequest(`Validation error: ${errorMessages}`));
  }
  req.validatedBody = value; // Attach validated and optionally type-casted body
  next();
};

module.exports = {
  validateSendNotification,
};
