const PERMISSION_GROUP_DEFINITIONS = [
  {
    name: 'Administration',
    description: 'Core administration and system setup permissions',
    permissionPrefixes: ['BACKEND:ADMINISTRATION:'],
  },
  {
    name: 'Security',
    description: 'Authentication and security token management permissions',
    permissionPrefixes: ['BACKEND:SECURITY:'],
  },
  {
    name: 'RetailOperations',
    description: 'Retail operations including sales, stock, products and purchases',
    permissionPrefixes: ['BACKEND:RETAIL:'],
  },
  {
    name: 'FinanceOperations',
    description: 'Finance and banking related permissions',
    permissionPrefixes: ['BACKEND:FINANCE:'],
  },
  {
    name: 'CRMOperations',
    description: 'Customer and supplier management permissions',
    permissionPrefixes: ['BACKEND:CRM:'],
  },
  {
    name: 'OverviewAndReports',
    description: 'Analytics and reporting permissions',
    permissionPrefixes: ['BACKEND:OVERVIEW:'],
  },
  {
    name: 'FrontendUIControls',
    description: 'Frontend UI and menu visibility permissions',
    permissionPrefixes: ['FRONTEND:UI:'],
  },
];

module.exports = {
  PERMISSION_GROUP_DEFINITIONS,
};
