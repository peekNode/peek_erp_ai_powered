"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, FileSpreadsheet, FileText, Table2 } from "lucide-react";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { cn } from "@/utils/cn";
import { reportsService, type ReportCatalogItem, type ReportExportFormat } from "@/services/reports.service";
import { businessService } from "@/services/business.service";
import { useAuth } from "@/hooks/useAuth";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

type BranchOption = { label: string; value: string };

function downloadBlob(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

const FILTER_LABELS: Record<string, string> = {
  start_date: "Start date",
  end_date: "End date",
  branch_id: "Branch",
  payment_method: "Payment method",
  product_id: "Product uuid",
  category_id: "Category uuid",
  customer_id: "Customer uuid",
  movement_type: "Movement type",
  status: "Status",
  bank_uuid: "Bank uuid",
  direction: "Direction",
  stock_status: "Stock status",
};

export default function ReportsPage() {
  const { isBranchManager } = useAuth();

  const catalogQ = useQuery({
    queryKey: ["reports", "catalog"],
    queryFn: () => reportsService.getCatalog(),
  });

  const [selectedKey, setSelectedKey] = useState<string>("");
  const selectedReport = useMemo<ReportCatalogItem | null>(() => {
    return (catalogQ.data || []).find((r) => r.key === selectedKey) || null;
  }, [catalogQ.data, selectedKey]);

  const branchesQ = useQuery({
    queryKey: ["branches", "all"],
    enabled: !isBranchManager,
    queryFn: () => businessService.getBranches(),
  });

  const branchOptions = useMemo<BranchOption[]>(() => {
    const branches = branchesQ.data || [];
    return branches.map((b) => ({ label: b.name, value: b.uuid }));
  }, [branchesQ.data]);

  const [filters, setFilters] = useState<Record<string, any>>({
    start_date: "",
    end_date: "",
    branch_id: "",
  });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);

  const previewQ = useQuery({
    queryKey: ["reports", "preview", selectedKey, filters, page, limit],
    enabled: !!selectedKey,
    queryFn: () => reportsService.preview(selectedKey, { ...filters, page, limit }),
  });

  const grouped = useMemo(() => {
    const out: Record<string, ReportCatalogItem[]> = {};
    for (const r of catalogQ.data || []) {
      (out[r.category] ||= []).push(r);
    }
    return out;
  }, [catalogQ.data]);

  const filterKeys = selectedReport?.filters || [];

  const setFilter = (k: string, v: any) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [k]: v }));
  };

  const doExport = async (format: ReportExportFormat) => {
    if (!selectedKey) return;
    try {
      const { blob, filename } = await reportsService.export(selectedKey, format, { ...filters, max_rows: 5000 });
      downloadBlob(blob, filename);
      toast.success(`Downloaded ${format.toUpperCase()} report`);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "Export failed");
    }
  };

  return (
    <PageContainer className="max-w-7xl mx-auto py-8">
      <PageHeader
        title="Reports"
        description="Generate, preview, and export business reports across sales, stock, and finance."
        breadcrumbs={[{ label: "Reports" }]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Report list */}
        <aside className="lg:col-span-3">
          <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-border">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Report types
              </div>
            </div>
            <div className="p-2 space-y-3">
              {catalogQ.isLoading ? (
                <div className="p-3 text-sm text-muted-foreground">Loading…</div>
              ) : catalogQ.isError ? (
                <div className="p-3 text-sm text-destructive">Failed to load report catalog</div>
              ) : (
                Object.entries(grouped).map(([cat, items]) => (
                  <div key={cat}>
                    <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground/70">
                      {cat}
                    </div>
                    <div className="space-y-1">
                      {items.map((r) => {
                        const active = selectedKey === r.key;
                        return (
                          <button
                            key={r.key}
                            type="button"
                            onClick={() => {
                              setSelectedKey(r.key);
                              setPage(1);
                            }}
                            className={cn(
                              "w-full text-left px-3 py-2 rounded-lg border transition-colors",
                              active
                                ? "bg-primary/10 border-primary/25 text-primary"
                                : "bg-background hover:bg-muted/40 border-border text-foreground"
                            )}
                          >
                            <div className="text-sm font-semibold">{r.name}</div>
                            <div className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                              {r.description}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>

        {/* Right: Filters + Preview */}
        <main className="lg:col-span-9 min-w-0">
          {!selectedReport ? (
            <div className="bg-card border border-border rounded-xl shadow-sm p-8 text-center">
              <div className="mx-auto w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <Table2 className="w-6 h-6" />
              </div>
              <div className="mt-4 text-lg font-semibold">Select a report</div>
              <div className="text-sm text-muted-foreground mt-1">
                Choose a report type from the left panel to preview and export.
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Filters bar */}
              <div className="bg-card border border-border rounded-xl shadow-sm p-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{selectedReport.name}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">{selectedReport.description}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={() => doExport("csv")}>
                      <Download className="w-4 h-4" />
                      CSV
                    </Button>
                    <Button variant="outline" onClick={() => doExport("xlsx")}>
                      <FileSpreadsheet className="w-4 h-4" />
                      Excel
                    </Button>
                    <Button onClick={() => doExport("pdf")}>
                      <FileText className="w-4 h-4" />
                      PDF
                    </Button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                  {filterKeys.includes("start_date") && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground/70">
                        {FILTER_LABELS.start_date}
                      </div>
                      <input
                        type="date"
                        value={filters.start_date || ""}
                        onChange={(e) => setFilter("start_date", e.target.value)}
                        className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </div>
                  )}
                  {filterKeys.includes("end_date") && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground/70">
                        {FILTER_LABELS.end_date}
                      </div>
                      <input
                        type="date"
                        value={filters.end_date || ""}
                        onChange={(e) => setFilter("end_date", e.target.value)}
                        className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </div>
                  )}
                  {filterKeys.includes("branch_id") && !isBranchManager && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground/70">
                        {FILTER_LABELS.branch_id}
                      </div>
                      <SearchableSelect
                        options={[{ label: "All branches", value: "" }, ...branchOptions]}
                        value={filters.branch_id || ""}
                        onChange={(v) => setFilter("branch_id", v)}
                        placeholder="All branches"
                      />
                    </div>
                  )}

                  {filterKeys
                    .filter((k) => !["start_date", "end_date", "branch_id"].includes(k))
                    .map((k) => (
                      <div key={k} className="space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground/70">
                          {FILTER_LABELS[k] || k}
                        </div>
                        <input
                          value={filters[k] || ""}
                          onChange={(e) => setFilter(k, e.target.value)}
                          placeholder={FILTER_LABELS[k] || k}
                          className="w-full h-10 rounded-lg border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground"
                        />
                      </div>
                    ))}
                </div>
              </div>

              {/* Preview */}
              <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
                <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-3 flex-wrap">
                  <div className="text-sm font-semibold">Preview</div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>Rows per page</span>
                    <select
                      value={limit}
                      onChange={(e) => setLimit(Number(e.target.value))}
                      className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
                    >
                      {[25, 50, 100, 200].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {previewQ.isLoading ? (
                  <div className="p-6 text-sm text-muted-foreground">Loading preview…</div>
                ) : previewQ.isError ? (
                  <div className="p-6 text-sm text-destructive">Failed to load preview</div>
                ) : (
                  <>
                    {/* Summary */}
                    {previewQ.data?.summary && Object.keys(previewQ.data.summary).length > 0 && (
                      <div className="p-4 border-b border-border bg-muted/20">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          {Object.entries(previewQ.data.summary).map(([k, v]) => (
                            <div key={k} className="rounded-lg border border-border bg-background/60 px-3 py-2">
                              <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground/70">
                                {k.replace(/_/g, " ")}
                              </div>
                              <div className="text-sm font-semibold tabular-nums mt-0.5">
                                {String(v ?? "0")}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Table */}
                    <div className="overflow-auto">
                      <table className="min-w-full text-sm">
                        <thead className="bg-muted/30">
                          <tr>
                            {(previewQ.data?.columns || []).map((c) => (
                              <th
                                key={c.key}
                                className="text-left text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground px-4 py-3 border-b border-border"
                              >
                                {c.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {(previewQ.data?.rows || []).length === 0 ? (
                            <tr>
                              <td
                                className="px-4 py-10 text-center text-sm text-muted-foreground"
                                colSpan={(previewQ.data?.columns || []).length || 1}
                              >
                                No data for selected filters.
                              </td>
                            </tr>
                          ) : (
                            (previewQ.data?.rows || []).map((r, idx) => (
                              <tr key={idx} className="hover:bg-muted/20">
                                {(previewQ.data?.columns || []).map((c) => (
                                  <td key={c.key} className="px-4 py-3 border-b border-border/60">
                                    {String((r as any)?.[c.key] ?? "—")}
                                  </td>
                                ))}
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination */}
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="text-xs text-muted-foreground">
                        Page {previewQ.data?.pagination?.page || page} of {previewQ.data?.pagination?.pages || 1} ·{" "}
                        {previewQ.data?.pagination?.total ?? 0} rows
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          disabled={page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                        >
                          Prev
                        </Button>
                        <Button
                          variant="outline"
                          disabled={page >= (previewQ.data?.pagination?.pages || 1)}
                          onClick={() => setPage((p) => p + 1)}
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </PageContainer>
  );
}

