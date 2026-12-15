import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Business, Branch, UserBusinessContext } from '../types/business.types';
import { businessService } from '../services/business.service';
import { useAuthStore } from './authStore';

interface BusinessState extends UserBusinessContext {
  /** True once the context has been resolved for the current user (not persisted). */
  contextReady: boolean;
  setActiveBusiness: (business: Business) => void;
  setActiveBranch: (branch: Branch) => void;
  fetchContext: () => Promise<void>;
  clearContext: () => void;
}

function persistIds(business: Business | null, branch: Branch | null) {
  if (typeof window === 'undefined') return;
  if (business) localStorage.setItem('active_business_id', business.uuid);
  else localStorage.removeItem('active_business_id');
  if (branch) localStorage.setItem('active_branch_id', branch.uuid);
  else localStorage.removeItem('active_branch_id');
}

export const useBusinessStore = create<BusinessState>()(
  persist(
    (set, get) => ({
      activeBusiness: null,
      activeBranch: null,
      availableBusinesses: [],
      availableBranches: [],
      contextReady: false,

      setActiveBusiness: (business) => {
        persistIds(business, null);
        set({ activeBusiness: business, activeBranch: null });
        get().fetchContext(); // Re-fetch branches if business changes
      },

      setActiveBranch: (branch) => {
        persistIds(get().activeBusiness, branch);
        set({ activeBranch: branch });
      },

      /**
       * Resolve the business/branch the current user works in. Whatever is stored from
       * an earlier session is only kept if this user is actually allowed it — otherwise
       * the previous user's branch (e.g. Kandy) would leak into the next login.
       */
      fetchContext: async () => {
        if (typeof window !== 'undefined') {
          const token = document.cookie
            .split('; ')
            .find((row) => row.startsWith('access_token='))
            ?.split('=')[1];

          if (!token) {
            set({ contextReady: true });
            return;
          }
        }

        try {
          const businesses = await businessService.getBusinesses();
          const stored = get().activeBusiness;
          const business = businesses.find((b) => b.uuid === stored?.uuid) || businesses[0] || null;

          const branches = business ? await businessService.getBranches(business.uuid) : [];
          const storedBranch = get().activeBranch;
          const branch =
            branches.find((b) => b.uuid === storedBranch?.uuid) ||
            branches.find((b) => b.isMain) ||
            branches[0] ||
            null;

          persistIds(business, branch);
          set({
            activeBusiness: business,
            activeBranch: branch,
            availableBusinesses: businesses,
            availableBranches: branches,
            contextReady: true,
          });
        } catch (error) {
          console.error('Failed to fetch business context', error);
          set({ contextReady: true }); // let the app render its own error states
        }
      },

      clearContext: () => {
        persistIds(null, null);
        set({
          activeBusiness: null,
          activeBranch: null,
          availableBusinesses: [],
          availableBranches: [],
          contextReady: false,
        });
      },
    }),
    {
      name: 'business-storage',
      partialize: (state) => ({
        activeBusiness: state.activeBusiness,
        activeBranch: state.activeBranch,
      }),
      onRehydrateStorage: () => (state) => {
        if (typeof window === 'undefined') return;
        if (state?.activeBusiness?.uuid) {
          localStorage.setItem('active_business_id', state.activeBusiness.uuid);
        }
        if (state?.activeBranch?.uuid) {
          localStorage.setItem('active_branch_id', state.activeBranch.uuid);
        }
      },
    },
  ),
);

// A different user (logout, session expiry, or logging in as someone else) must never
// inherit the previous user's business/branch selection.
if (typeof window !== 'undefined') {
  useAuthStore.subscribe((state, prev) => {
    const userChanged = state.user?.id !== prev.user?.id && Boolean(prev.user?.id);
    const loggedOut = prev.isAuthenticated && !state.isAuthenticated;
    if (userChanged || loggedOut) useBusinessStore.getState().clearContext();
  });
}
