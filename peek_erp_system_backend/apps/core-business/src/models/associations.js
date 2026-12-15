// apps/core-business/src/models/associations.js
const setupAssociations = (models) => {
  const {
    Supplier,
    SupplierContact,
    SupplierContract,
    Cheque,
    Credit,
    CashTransaction,
    CreditPayment,
    Bank,
    BankTransaction,
    Sales,
    SalesItem,
    NonStockSaleItem,
    SalesReturn,
    SalesReturnItem,
    Purchase,
    PurchaseItem,
    PurchaseReturn,
    PurchaseReturnItem,
    Customer,
    LoyaltyPoints,
    LoyaltyPointsHistory,
    Category,
    SubCategory,
    Brand,
    Product,
    StockMovement,
    CurrentStock,
    StockAdjustment,
    StockAdjustmentItem,
    DailyAnalytics,
    InstallmentPlan,
    InstallmentContract,
    InstallmentPayment,
    Quotation,
    QuotationItem,
  } = models;

  // ────────────────────────────────────────────────
  //  1. COMMON AUDIT HOOKS (created_by, updated_by, deleted_by)
  // ────────────────────────────────────────────────
  // Note: We no longer establish formal 'belongsTo(User)' associations
  // to avoid cross-service dependencies. We only manage the UUID injection.

  const auditModels = Object.values(models);

  auditModels.forEach((Model) => {
    if (!Model) return;

    // Automation Hooks (Auto-fills values from req.user context)
    Model.addHook('beforeCreate', (instance, options) => {
      if (options.userId && !instance.created_by) instance.created_by = options.userId;
    });
    Model.addHook('beforeUpdate', (instance, options) => {
      if (options.userId) instance.updated_by = options.userId;
    });
    Model.addHook('beforeDestroy', (instance, options) => {
      if (options.userId) instance.deleted_by = options.userId;
    });
  });

  // ────────────────────────────────────────────────
  //  2. SUPPLIER MANAGEMENT
  // ────────────────────────────────────────────────
  Supplier.hasMany(SupplierContact, { foreignKey: 'supplier_uuid', as: 'contacts' });
  Supplier.hasMany(SupplierContract, { foreignKey: 'supplier_uuid', as: 'contracts' });

  SupplierContact.belongsTo(Supplier, { foreignKey: 'supplier_uuid', as: 'supplier' });

  SupplierContract.belongsTo(Supplier, { foreignKey: 'supplier_uuid', as: 'supplier' });
  SupplierContract.belongsTo(SupplierContact, {
    foreignKey: 'contact_person_uuid',
    as: 'contactPerson',
  });

  // ────────────────────────────────────────────────
  //  3. FINANCIAL MANAGEMENT
  // ────────────────────────────────────────────────
  Cheque.belongsTo(Bank, { foreignKey: 'bank_uuid', as: 'bank' });

  Credit.hasMany(CreditPayment, { foreignKey: 'credit_uuid', as: 'payments' });

  CreditPayment.belongsTo(Credit, { foreignKey: 'credit_uuid', as: 'credit' });

  Bank.hasMany(BankTransaction, { foreignKey: 'bank_uuid', as: 'transactions' });

  BankTransaction.belongsTo(Bank, { foreignKey: 'bank_uuid', as: 'bank' });

  // ────────────────────────────────────────────────
  //  4. SALES MANAGEMENT
  // ────────────────────────────────────────────────
  Sales.belongsTo(Customer, { foreignKey: 'customer_uuid', as: 'customer' });
  Sales.hasMany(SalesItem, { foreignKey: 'sales_uuid', as: 'items' });
  Sales.hasMany(NonStockSaleItem, { foreignKey: 'sales_uuid', as: 'nonStockItems' });
  Sales.hasMany(SalesReturn, { foreignKey: 'sales_id', as: 'returns' });

  SalesItem.belongsTo(Sales, { foreignKey: 'sales_uuid', as: 'sale' });
  SalesItem.belongsTo(CurrentStock, { foreignKey: 'stock_uuid', as: 'stock' });
  SalesItem.belongsTo(Product, { foreignKey: 'product_uuid', as: 'product' });

  NonStockSaleItem.belongsTo(Sales, { foreignKey: 'sales_uuid', as: 'sale' });

  SalesReturn.belongsTo(Sales, { foreignKey: 'sales_id', as: 'sale' });
  SalesReturn.belongsTo(Customer, { foreignKey: 'customer_id', as: 'customer' });
  SalesReturn.hasMany(SalesReturnItem, { foreignKey: 'sales_return_id', as: 'returnItems' });

  SalesReturnItem.belongsTo(SalesReturn, { foreignKey: 'sales_return_id', as: 'salesReturn' });
  SalesReturnItem.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

  // ────────────────────────────────────────────────
  //  5. PURCHASE MANAGEMENT
  // ────────────────────────────────────────────────
  Purchase.belongsTo(Supplier, { foreignKey: 'supplier_uuid', as: 'supplier' });
  Purchase.hasMany(PurchaseItem, { foreignKey: 'purchase_uuid', as: 'items' });
  Purchase.hasMany(PurchaseReturn, { foreignKey: 'purchase_id', as: 'returns' });

  PurchaseItem.belongsTo(Purchase, { foreignKey: 'purchase_uuid', as: 'purchase' });
  PurchaseItem.belongsTo(Product, { foreignKey: 'stock_uuid', as: 'product' });

  PurchaseReturn.belongsTo(Purchase, { foreignKey: 'purchase_id', as: 'purchase' });
  PurchaseReturn.belongsTo(Supplier, { foreignKey: 'supplier_id', as: 'supplier' });
  PurchaseReturn.hasMany(PurchaseReturnItem, {
    foreignKey: 'purchase_return_id',
    as: 'returnItems',
  });

  PurchaseReturnItem.belongsTo(PurchaseReturn, {
    foreignKey: 'purchase_return_id',
    as: 'purchaseReturn',
  });
  PurchaseReturnItem.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

  // ────────────────────────────────────────────────
  //  6. CUSTOMER MANAGEMENT
  // ────────────────────────────────────────────────
  Customer.hasOne(LoyaltyPoints, { foreignKey: 'customer_uuid', as: 'loyalty' });
  Customer.hasMany(LoyaltyPointsHistory, { foreignKey: 'customer_uuid', as: 'loyaltyHistory' });

  LoyaltyPoints.belongsTo(Customer, { foreignKey: 'customer_uuid', as: 'customer' });

  LoyaltyPointsHistory.belongsTo(LoyaltyPoints, { foreignKey: 'loyalty_uuid', as: 'loyalty' });
  LoyaltyPointsHistory.belongsTo(Customer, { foreignKey: 'customer_uuid', as: 'customer' });

  // ────────────────────────────────────────────────
  //  7. PRODUCT MANAGEMENT
  // ────────────────────────────────────────────────
  Category.hasMany(SubCategory, { foreignKey: 'category_uuid', as: 'subCategories' });
  Category.hasMany(Product, { foreignKey: 'category_uuid', as: 'products' });

  SubCategory.belongsTo(Category, { foreignKey: 'category_uuid', as: 'category' });
  SubCategory.hasMany(Product, { foreignKey: 'sub_category_uuid', as: 'products' });

  Brand.hasMany(Product, { foreignKey: 'brand_uuid', as: 'products' });

  Product.belongsTo(Category, { foreignKey: 'category_uuid', as: 'category' });
  Product.belongsTo(SubCategory, { foreignKey: 'sub_category_uuid', as: 'subCategory' });
  Product.belongsTo(Brand, { foreignKey: 'brand_uuid', as: 'brand' });
  Product.hasMany(StockMovement, { foreignKey: 'product_uuid', as: 'movements' });
  Product.hasMany(CurrentStock, { foreignKey: 'product_uuid', as: 'stocks' });

  // ────────────────────────────────────────────────
  //  8. INVENTORY MANAGEMENT
  // ────────────────────────────────────────────────
  StockMovement.belongsTo(Product, { foreignKey: 'product_uuid', as: 'product' });

  CurrentStock.belongsTo(Product, { foreignKey: 'product_uuid', as: 'product' });

  StockAdjustment.hasMany(StockAdjustmentItem, {
    foreignKey: 'stock_adjustment_uuid',
    as: 'items',
  });

  StockAdjustmentItem.belongsTo(StockAdjustment, {
    foreignKey: 'stock_adjustment_uuid',
    as: 'stockAdjustment',
  });
  StockAdjustmentItem.belongsTo(Product, { foreignKey: 'product_uuid', as: 'product' });

  // ────────────────────────────────────────────────
  //  9. INSTALLMENT / HIRE PURCHASE
  // ────────────────────────────────────────────────
  Quotation.hasMany(QuotationItem, { foreignKey: 'quotation_uuid', as: 'items' });
  QuotationItem.belongsTo(Quotation, { foreignKey: 'quotation_uuid', as: 'quotation' });
  QuotationItem.belongsTo(CurrentStock, { foreignKey: 'stock_uuid', as: 'stock', constraints: false });
  Quotation.belongsTo(Customer, { foreignKey: 'customer_uuid', as: 'customer', constraints: false });

  if (InstallmentPlan && InstallmentContract && InstallmentPayment) {
    Product.hasMany(InstallmentPlan, { foreignKey: 'product_uuid', as: 'installmentPlans' });
    InstallmentPlan.belongsTo(Product, { foreignKey: 'product_uuid', as: 'product' });

    Sales.hasMany(InstallmentContract, { foreignKey: 'sale_uuid', as: 'installmentContracts' });
    InstallmentContract.belongsTo(Sales, { foreignKey: 'sale_uuid', as: 'sale' });

    Customer.hasMany(InstallmentContract, {
      foreignKey: 'customer_uuid',
      as: 'installmentContracts',
    });
    InstallmentContract.belongsTo(Customer, { foreignKey: 'customer_uuid', as: 'customer' });

    InstallmentContract.belongsTo(InstallmentPlan, { foreignKey: 'plan_uuid', as: 'plan' });
    InstallmentContract.belongsTo(Product, { foreignKey: 'product_uuid', as: 'product' });

    InstallmentContract.hasMany(InstallmentPayment, {
      foreignKey: 'contract_uuid',
      as: 'payments',
    });
    InstallmentPayment.belongsTo(InstallmentContract, {
      foreignKey: 'contract_uuid',
      as: 'contract',
    });
  }
};

module.exports = setupAssociations;
