import { Button } from "@/components/ui/Button";
import type { AdminPagination } from "@/types/admin";

export function AdminPaginationBar({
  pagination,
  onPageChange,
}: {
  pagination: AdminPagination | null;
  onPageChange: (page: number) => void;
}) {
  if (!pagination || pagination.pages <= 1) return null;
  return (
    <div className="admin-pagination" aria-label="Pagination">
      <span>{pagination.total.toLocaleString()} records · Page {pagination.page} of {pagination.pages}</span>
      <div>
        <Button type="button" variant="secondary" disabled={pagination.page <= 1} onClick={() => onPageChange(pagination.page - 1)}>Previous</Button>
        <Button type="button" variant="secondary" disabled={pagination.page >= pagination.pages} onClick={() => onPageChange(pagination.page + 1)}>Next</Button>
      </div>
    </div>
  );
}
