const express = require('express');
const TemplateController = require('../controllers/template.controller');

const router = express.Router();

router.post('/', TemplateController.createTemplate);
router.get('/', TemplateController.getTemplates);
router.get('/:uuid', TemplateController.getTemplate);
router.patch('/:uuid', TemplateController.updateTemplate);
router.delete('/:uuid', TemplateController.deleteTemplate);

module.exports = router;
