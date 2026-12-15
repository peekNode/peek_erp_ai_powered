'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { customerService } from '@/services/customer.service';
import { supplierService } from '@/services/supplier.service';
import { Customer, Supplier } from '@/types/crm.types';
import { toast } from 'sonner';


export function useCustomers(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['customers', params],
    queryFn: () => customerService.getCustomers(params),
  });
}

export function useCreateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<Customer>) => customerService.createCustomer(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success('Customer profile created successfully');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to create customer');
    },
  });
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, data }: { uuid: string; data: Partial<Customer> }) =>
      customerService.updateCustomer(uuid, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success('Customer profile updated successfully');
    },
  });
}

export function useSuppliers(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['suppliers', params],
    queryFn: () => supplierService.getSuppliers(params),
  });
}

export function useCreateSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<Supplier>) => supplierService.createSupplier(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast.success('Supplier profile created successfully');
    },
  });
}

export function useUpdateSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, data }: { uuid: string; data: Partial<Supplier> }) =>
      supplierService.updateSupplier(uuid, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast.success('Supplier updated successfully');
    },
  });
}

export function useSetSupplierStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, status }: { uuid: string; status: 'active' | 'inactive' }) =>
      supplierService.setSupplierStatus(uuid, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast.success('Supplier status updated');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to update status');
    },
  });
}

export function useContracts(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['contracts', params],
    queryFn: () => supplierService.getContracts(params),
    enabled: !!params?.supplier_uuid,
  });
}

export function useInitContract(supplierUuid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { start_date: string; end_date: string }) =>
      supplierService.initContract(supplierUuid, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['contracts'] });
      toast.success('Contract initialized successfully');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to initialize contract');
    },
  });
}

export function useUpgradeContract(supplierUuid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { start_date: string; end_date: string }) =>
      supplierService.upgradeContract(supplierUuid, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['contracts'] });
      toast.success('Contract upgraded to new version');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to upgrade contract');
    },
  });
}

export function useCancelContract(supplierUuid: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cancel_reason: string) =>
      supplierService.cancelContract(supplierUuid, cancel_reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['contracts'] });
      toast.success('Contract cancelled');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Failed to cancel contract');
    },
  });
}
