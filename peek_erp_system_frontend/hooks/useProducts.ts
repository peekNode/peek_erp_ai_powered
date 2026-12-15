'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { productService } from '@/services/product.service';
import {
  CreateProductDTO,
  UpdateProductDTO,
  CreateCategoryDTO,
  UpdateCategoryDTO,
  CreateBrandDTO,
  UpdateBrandDTO,
  CreateSubcategoryDTO,
  UpdateSubcategoryDTO,
} from '@/types/inventory.types';
import { toast } from 'sonner';

// ─── Products ─────────────────────────────────────────────────────────────────

export function useProducts(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['products', params],
    queryFn: () => productService.getProducts(params),
  });
}

export function useProduct(uuid: string) {
  return useQuery({
    queryKey: ['product', uuid],
    queryFn: () => productService.getProductByUuid(uuid),
    enabled: !!uuid,
  });
}

export function useCreateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateProductDTO) => productService.createProduct(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success('Product created successfully');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to create product');
    },
  });
}

export function useUpdateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, data }: { uuid: string; data: UpdateProductDTO }) =>
      productService.updateProduct(uuid, data),
    onSuccess: (_, { uuid }) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['product', uuid] });
      toast.success('Product updated successfully');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to update product');
    },
  });
}

export function useDeleteProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => productService.deleteProduct(uuid),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success('Product deleted successfully');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to delete product');
    },
  });
}

// ─── Categories ───────────────────────────────────────────────────────────────

export function useCategories(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['categories', params],
    queryFn: () => productService.getCategories(params),
  });
}

export function useCreateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateCategoryDTO) => productService.createCategory(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['categories'] });
      toast.success('Category created');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to create category');
    },
  });
}

export function useUpdateCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, data }: { uuid: string; data: UpdateCategoryDTO }) =>
      productService.updateCategory(uuid, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['categories'] });
      toast.success('Category updated');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to update category');
    },
  });
}

export function useDeleteCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => productService.deleteCategory(uuid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['categories'] });
      toast.success('Category deleted');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to delete category');
    },
  });
}

// ─── Subcategories ────────────────────────────────────────────────────────────

export function useSubcategories(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['subcategories', params],
    queryFn: () => productService.getSubcategories(params),
  });
}

export function useCreateSubcategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateSubcategoryDTO) => productService.createSubcategory(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subcategories'] });
      toast.success('Subcategory created');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to create subcategory');
    },
  });
}

export function useUpdateSubcategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, data }: { uuid: string; data: UpdateSubcategoryDTO }) =>
      productService.updateSubcategory(uuid, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subcategories'] });
      toast.success('Subcategory updated');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to update subcategory');
    },
  });
}

export function useDeleteSubcategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => productService.deleteSubcategory(uuid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subcategories'] });
      toast.success('Subcategory deleted');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to delete subcategory');
    },
  });
}

// ─── Brands ───────────────────────────────────────────────────────────────────

export function useBrands(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['brands', params],
    queryFn: () => productService.getBrands(params),
  });
}

export function useCreateBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateBrandDTO) => productService.createBrand(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['brands'] });
      toast.success('Brand created');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to create brand');
    },
  });
}

export function useUpdateBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, data }: { uuid: string; data: UpdateBrandDTO }) =>
      productService.updateBrand(uuid, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['brands'] });
      toast.success('Brand updated');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to update brand');
    },
  });
}

export function useDeleteBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => productService.deleteBrand(uuid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['brands'] });
      toast.success('Brand deleted');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to delete brand');
    },
  });
}
