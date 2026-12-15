'use client';

import { useState } from 'react';
import {
  Package,
  Tag,
  Layers,
  Plus,
  RefreshCcw,
  Boxes,
  Loader2,
  XCircle,
} from 'lucide-react';
import {
  useProducts,
  useCreateProduct,
  useUpdateProduct,
  useDeleteProduct,
  useCategories,
  useBrands,
} from '@/hooks/useProducts';
import { ProductList } from '@/modules/products/components/ProductList';
import { CategoryList, BrandList, SubcategoryList } from '@/modules/products/components/ManagementLists';
import { ProductForm } from '@/modules/products/components/ProductForm';
import { Modal } from '@/components/ui/Modal';
import { ConfirmActionModal } from '@/components/ui/ConfirmActionModal';
import { cn } from '@/utils/cn';
import { Product, CreateProductDTO, UpdateProductDTO } from '@/types/inventory.types';

type Tab = 'products' | 'categories' | 'subcategories' | 'brands';

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: 'products', label: 'Products', icon: Package },
  { id: 'categories', label: 'Categories', icon: Layers },
  { id: 'subcategories', label: 'Sub-categories', icon: Boxes },
  { id: 'brands', label: 'Brands', icon: Tag },
];

export default function ProductsPage() {
  const [activeTab, setActiveTab] = useState<Tab>('products');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteProductUuid, setDeleteProductUuid] = useState<string | null>(null);

  const { data: products = [], isLoading, isRefetching, refetch, error } = useProducts();
  const { data: categories = [] } = useCategories();
  const { data: brands = [] } = useBrands();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const deleteProduct = useDeleteProduct();

  const handleCreateOrUpdate = (data: CreateProductDTO | UpdateProductDTO) => {
    if (editingProduct) {
      updateProduct.mutate(
        { uuid: editingProduct.uuid, data: data as UpdateProductDTO },
        { onSuccess: () => { setIsModalOpen(false); setEditingProduct(null); } },
      );
    } else {
      createProduct.mutate(data as CreateProductDTO, {
        onSuccess: () => setIsModalOpen(false),
      });
    }
  };

  const handleEdit = (product: Product) => {
    setEditingProduct(product);
    setIsModalOpen(true);
  };

  const openCreate = () => {
    setEditingProduct(null);
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-muted-foreground mb-1">
            <Package className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-widest">Master Data</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Product Catalogue</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Manage global product data, categories, sub-categories, and brands.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => refetch()}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-border text-sm font-medium hover:bg-muted transition-all"
          >
            <RefreshCcw className={cn('w-3.5 h-3.5', isRefetching && 'animate-spin')} />
            Sync
          </button>
          {activeTab === 'products' && (
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary rounded-xl text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </button>
          )}
        </div>
      </div>

      {/* Snapshot Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Products', value: isLoading ? '—' : products.length.toLocaleString(), icon: Package, color: 'text-primary' },
          { label: 'Stock Alerts Set', value: isLoading ? '—' : products.filter(p => p.lowStockThreshold > 0).length.toString(), icon: Boxes, color: 'text-amber-500' },
          { label: 'Categories', value: categories.length.toString(), icon: Layers, color: 'text-blue-500' },
          { label: 'Active Brands', value: brands.length.toString(), icon: Tag, color: 'text-emerald-500' },
        ].map((stat, i) => (
          <div
            key={i}
            className="glass-card px-4 py-4 rounded-2xl border-border/40 flex items-center justify-between group cursor-default"
          >
            <div>
              <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mb-1">{stat.label}</p>
              <h3 className="text-xl font-bold">{stat.value}</h3>
            </div>
            <div className="w-9 h-9 rounded-xl bg-muted/50 border border-border/50 flex items-center justify-center group-hover:bg-primary/10 group-hover:border-primary/20 transition-all">
              <stat.icon className={cn('w-4 h-4', stat.color)} />
            </div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-muted/40 rounded-2xl border border-border/50 w-fit">
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'flex items-center gap-2 py-1.5 px-4 rounded-xl text-xs font-bold transition-all',
              activeTab === tab.id
                ? 'bg-background text-foreground shadow-sm border border-border/50'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <tab.icon className="w-3.5 h-3.5" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="space-y-4">
        {activeTab === 'products' && (
          <>
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-20 gap-4 glass-card rounded-3xl border-dashed border-2">
                <Loader2 className="w-10 h-10 text-primary animate-spin" />
                <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest">Loading catalogue…</p>
              </div>
            ) : error ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <XCircle className="w-12 h-12 text-destructive/50 mb-3" />
                <p className="font-bold text-destructive">Failed to load products</p>
                <p className="text-sm text-muted-foreground mb-4">Check your connection to the API gateway.</p>
                <button onClick={() => refetch()} className="px-4 py-2 rounded-lg border border-border text-sm hover:bg-muted transition-all">Retry</button>
              </div>
            ) : (
              <ProductList
                products={products}
                onEdit={handleEdit}
                onDelete={uuid => setDeleteProductUuid(uuid)}
              />
            )}
          </>
        )}
        {activeTab === 'categories' && <CategoryList />}
        {activeTab === 'subcategories' && <SubcategoryList />}
        {activeTab === 'brands' && <BrandList />}
      </div>

      {/* Add / Edit Product Modal */}
      <Modal
        open={isModalOpen}
        onClose={() => { setIsModalOpen(false); setEditingProduct(null); }}
        title={editingProduct ? `Edit: ${editingProduct.name}` : 'Add New Product'}
        description={
          editingProduct
            ? 'Update product details, classification, and inventory settings.'
            : 'Define product identity, classification, and inventory tracking settings.'
        }
        icon={<Package className="w-4 h-4" />}
        size="lg"
      >
        <ProductForm
          initialData={editingProduct}
          onSubmit={handleCreateOrUpdate}
          isLoading={createProduct.isPending || updateProduct.isPending}
          onCancel={() => { setIsModalOpen(false); setEditingProduct(null); }}
        />
      </Modal>

      {/* Delete Product Confirmation */}
      <ConfirmActionModal
        open={!!deleteProductUuid}
        onClose={() => setDeleteProductUuid(null)}
        onConfirm={() =>
          deleteProduct.mutate(deleteProductUuid!, {
            onSuccess: () => setDeleteProductUuid(null),
          })
        }
        title="Delete Product"
        description="Are you sure you want to delete this product? This action cannot be undone."
        confirmLabel="Delete Product"
        variant="destructive"
        pending={deleteProduct.isPending}
      />
    </div>
  );
}
