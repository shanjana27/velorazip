import { useCallback, useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { AdminPaginationBar } from "@/components/admin/AdminPaginationBar";
import { adminApi } from "@/services/adminApi";
import type { AdminPagination, AdminProduct } from "@/types/admin";

type ProductFormState = {
  product_id: string;
  product_name: string;
  category: string;
  listed_sale_price_inr: string;
  listed_regular_price_inr: string;
  material_as_listed: string;
  product_type: string;
  data_status: string;
  image_data_url?: string;
};

const emptyForm: ProductFormState = {
  product_id: "",
  product_name: "",
  category: "",
  listed_sale_price_inr: "",
  listed_regular_price_inr: "",
  material_as_listed: "Not provided",
  product_type: "Not provided",
  data_status: "pending_confirmation",
};

function errorText(error: unknown): string {
  if (isAxiosError<{ error?: string }>(error)) return error.response?.data?.error ?? error.message;
  return error instanceof Error ? error.message : "The product operation failed.";
}

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read the image."));
    reader.onerror = () => reject(new Error("Could not read the image."));
    reader.readAsDataURL(file);
  });
}

export function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [pagination, setPagination] = useState<AdminPagination | null>(null);
  const [form, setForm] = useState<ProductFormState>(emptyForm);
  const [editingId, setEditingId] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await adminApi.products({ page, limit: 25, ...(search ? { search } : {}) });
      setProducts(result.items);
      setPagination(result.pagination);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => { void load(); }, [load]);

  const startEdit = (product: AdminProduct) => {
    setEditingId(product.product_id);
    setForm({
      product_id: product.product_id,
      product_name: product.product_name,
      category: product.category,
      listed_sale_price_inr: String(product.listed_sale_price_inr),
      listed_regular_price_inr: String(product.listed_regular_price_inr),
      material_as_listed: product.material_as_listed,
      product_type: product.product_type,
      data_status: product.data_status,
    });
    setNotice("");
  };

  const clearForm = () => {
    setEditingId("");
    setForm(emptyForm);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const body: Record<string, unknown> = {
        product_name: form.product_name.trim(),
        category: form.category.trim(),
        listed_sale_price_inr: Number(form.listed_sale_price_inr),
        listed_regular_price_inr: Number(form.listed_regular_price_inr),
        material_as_listed: form.material_as_listed,
        product_type: form.product_type,
        data_status: form.data_status,
        ...(form.image_data_url ? { image_data_url: form.image_data_url } : {}),
      };
      if (editingId) {
        await adminApi.updateProduct(editingId, body);
        setNotice("Product details saved.");
      } else {
        await adminApi.createProduct({ ...body, product_id: form.product_id.toUpperCase() });
        setNotice("Product added to the MongoDB catalogue.");
      }
      clearForm();
      await load();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  };

  const importCatalogue = async () => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await adminApi.importCatalogue();
      setNotice(`Imported ${result.imported} new products from the existing AI catalogue. Existing MongoDB product records were not overwritten.`);
      await load();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  };

  const toggleProduct = async (product: AdminProduct) => {
    setError("");
    setNotice("");
    try {
      await adminApi.updateProduct(product.product_id, { active: !product.active });
      setNotice(`${product.product_id} is now ${product.active ? "inactive" : "active"}.`);
      await load();
    } catch (reason) {
      setError(errorText(reason));
    }
  };

  const deleteProduct = async (product: AdminProduct) => {
    if (!window.confirm(`Permanently delete ${product.product_id}? Referenced products must be deactivated instead.`)) return;
    setError("");
    setNotice("");
    try {
      await adminApi.deleteProduct(product.product_id);
      setNotice(`${product.product_id} was deleted.`);
      await load();
    } catch (reason) {
      setError(errorText(reason));
    }
  };

  const chooseImage = async (file?: File) => {
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setError("Product images must be PNG, JPG, or JPEG.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Product images must be 5 MB or smaller.");
      return;
    }
    try {
      setForm((current) => ({ ...current, image_data_url: undefined }));
      const image_data_url = await readImage(file);
      setForm((current) => ({ ...current, image_data_url }));
      setError("");
    } catch (reason) {
      setError(errorText(reason));
    }
  };

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Catalogue management"
        title="Products"
        description="MongoDB is the product source of truth. AI recommendations continue to provide scoring; new products are not ranked until the model supports them."
        breadcrumbs={[{ label: "Admin", to: "/admin" }, { label: "Products" }]}
        action={<Button variant="secondary" onClick={() => void importCatalogue()} disabled={saving}>Import existing catalogue</Button>}
      />
      {error && <p className="admin-alert" role="alert">{error}</p>}
      {notice && <p className="admin-success" role="status">{notice}</p>}
      <section className="admin-panel">
        <header><div><p className="eyebrow">{editingId ? "Edit catalogue item" : "New catalogue item"}</p><h2>{editingId || "Add a product"}</h2></div></header>
        <form className="admin-form-grid" onSubmit={(event) => void submit(event)}>
          <label>Product ID<input required pattern="KOT[0-9]{3}" maxLength={6} value={form.product_id} disabled={Boolean(editingId)} onChange={(event) => setForm({ ...form, product_id: event.target.value.toUpperCase() })} /></label>
          <label>Product name<input required maxLength={180} value={form.product_name} onChange={(event) => setForm({ ...form, product_name: event.target.value })} /></label>
          <label>Category<input required maxLength={100} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></label>
          <label>Listed sale price (INR)<input type="number" min="0" step="0.01" required value={form.listed_sale_price_inr} onChange={(event) => setForm({ ...form, listed_sale_price_inr: event.target.value })} /></label>
          <label>Listed regular price (INR)<input type="number" min="0" step="0.01" required value={form.listed_regular_price_inr} onChange={(event) => setForm({ ...form, listed_regular_price_inr: event.target.value })} /></label>
          <label>Material as listed<input maxLength={160} value={form.material_as_listed} onChange={(event) => setForm({ ...form, material_as_listed: event.target.value })} /></label>
          <label>Product type<input maxLength={120} value={form.product_type} onChange={(event) => setForm({ ...form, product_type: event.target.value })} /></label>
          <label>Price/data status<input maxLength={80} value={form.data_status} onChange={(event) => setForm({ ...form, data_status: event.target.value })} /></label>
          <label className="admin-form-wide">Product image (PNG/JPG, up to 5 MB)
            <input type="file" accept="image/png,image/jpeg,.jpg,.jpeg" onChange={(event) => void chooseImage(event.currentTarget.files?.[0])} />
          </label>
          {form.image_data_url && <img className="admin-product-image-preview" src={form.image_data_url} alt="Product image preview" />}
          <div className="admin-form-actions admin-form-wide">
            <Button type="submit" disabled={saving}>{saving ? "Saving…" : editingId ? "Save changes" : "Add product"}</Button>
            {editingId && <Button type="button" variant="text" onClick={clearForm}>Cancel edit</Button>}
          </div>
        </form>
      </section>

      <section className="admin-panel">
        <header><div><p className="eyebrow">Catalogue records</p><h2>Products ({products.length})</h2></div></header>
        <label className="admin-search">Search products
          <input value={search} onChange={(event) => { setPage(1); setSearch(event.target.value); }} placeholder="Name, ID, or category" />
        </label>
        {loading ? <p className="admin-state" role="status">Loading products…</p> : products.length === 0 ? (
          <p className="admin-empty">No products in the MongoDB catalogue. Import the existing catalogue before creating new records.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Product</th><th>Category</th><th>Listed sale</th><th>Inventory</th><th>Source / status</th><th>Actions</th></tr></thead>
              <tbody>{products.map((product) => (
                <tr key={product._id}>
                  <td><strong>{product.product_id}</strong><span>{product.product_name}</span></td>
                  <td>{product.category}</td>
                  <td>INR {product.listed_sale_price_inr.toFixed(2)}</td>
                  <td>{product.inventory?.available_quantity === null ? "Not recorded" : product.inventory?.available_quantity}</td>
                  <td><span className={`admin-status admin-status--${product.active ? "active" : "inactive"}`}>{product.active ? "Active" : "Inactive"}</span><small>{product.source.replace("_", " ")}</small></td>
                  <td className="admin-table-actions">
                    <Button variant="text" onClick={() => startEdit(product)}>Edit</Button>
                    <Button variant="text" onClick={() => void toggleProduct(product)}>{product.active ? "Deactivate" : "Activate"}</Button>
                    <Button variant="text" onClick={() => void deleteProduct(product)}>Delete</Button>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        <AdminPaginationBar pagination={pagination} onPageChange={setPage} />
      </section>
    </div>
  );
}
