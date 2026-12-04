'use client';

import { ConfirmModal } from '@/components/confirm-modal';
import { StyledSelect } from '@/components/styled-select';
import {
  ApiClientError,
  deleteShopItem,
  deleteShopOrder,
  getShopItem,
  getShopOrders,
  updateShopItem,
  updateShopOrder,
  uploadImage,
  type ShopItem,
  type ShopOrder,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import {
  ArrowLeft,
  ImagePlus,
  Loader2,
  Package,
  Pencil,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';

export default function ShopItemDetailPage() {
  const params = useParams<{ itemId: string }>();
  const router = useRouter();
  const itemId = params?.itemId ?? '';

  const [item, setItem] = useState<ShopItem | null>(null);
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Edit modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editPrice, setEditPrice] = useState(0);
  const [editStock, setEditStock] = useState(0);
  const [editSku, setEditSku] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editImage, setEditImage] = useState<File | null>(null);
  const [editImagePreview, setEditImagePreview] = useState<string | null>(null);
  const [editImageInputKey, setEditImageInputKey] = useState(0);
  const [saving, setSaving] = useState(false);

  // Delete confirm
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Edit / Delete order
  const [editingOrder, setEditingOrder] = useState<ShopOrder | null>(null);
  const [orderQty, setOrderQty] = useState(1);
  const [orderPaid, setOrderPaid] = useState(0);
  const [orderStatus, setOrderStatus] = useState<'paid' | 'pending'>('paid');
  const [savingOrder, setSavingOrder] = useState(false);
  const [deleteOrderTarget, setDeleteOrderTarget] = useState<ShopOrder | null>(null);
  const [deletingOrder, setDeletingOrder] = useState(false);

  const loadItem = useCallback(async () => {
    const token = getAccessToken();
    if (!token || !itemId) {
      setError('Sign in again to view this item.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [itemRes, ordersRes] = await Promise.all([
        getShopItem(token, itemId),
        getShopOrders(token),
      ]);
      setItem(itemRes.item);
      setOrders(ordersRes.orders);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load shop item.');
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadItem());
  }, [loadItem]);

  useEffect(() => {
    return () => {
      if (editImagePreview?.startsWith('blob:')) {
        URL.revokeObjectURL(editImagePreview);
      }
    };
  }, [editImagePreview]);

  const itemOrders = useMemo(
    () =>
      orders.filter((o) => (typeof o.itemId === 'object' ? o.itemId._id : o.itemId) === itemId),
    [orders, itemId],
  );

  function openEditModal() {
    if (!item) return;
    setEditName(item.name);
    setEditCategory(item.category);
    setEditPrice(item.price);
    setEditStock(item.stock);
    setEditSku(item.sku ?? '');
    setEditDescription(item.description ?? '');
    setEditImage(null);
    setEditImagePreview(item.imageUrl ?? null);
    setEditImageInputKey((k) => k + 1);
    setShowEditModal(true);
  }

  async function handleSaveItem(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !item || !editName.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const uploadedUrl = editImage ? (await uploadImage(token, editImage)).url : undefined;
      await updateShopItem(token, item._id, {
        name: editName.trim(),
        category: editCategory.trim(),
        price: editPrice,
        stock: editStock,
        sku: editSku.trim() || null,
        description: editDescription.trim() || null,
        imageUrl: uploadedUrl ?? editImagePreview ?? null,
      });
      setShowEditModal(false);
      await loadItem();
      setNotice('Shop item updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update shop item.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const token = getAccessToken();
    if (!token || !item) return;
    setDeleting(true);
    try {
      await deleteShopItem(token, item._id);
      router.push('/dashboard/shop');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to delete item.');
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  }

  function openEditOrder(order: ShopOrder) {
    setEditingOrder(order);
    setOrderQty(order.quantity);
    setOrderPaid(order.amountPaid ?? (order.status === 'paid' ? order.totalAmount : 0));
    setOrderStatus(order.status);
  }

  async function handleSaveOrder(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !editingOrder) return;
    setSavingOrder(true);
    setError(null);
    setNotice(null);
    try {
      await updateShopOrder(token, editingOrder._id, {
        quantity: orderQty,
        amountPaid: orderPaid,
        status: orderStatus,
      });
      setEditingOrder(null);
      await loadItem();
      setNotice('Purchase updated.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update purchase.');
    } finally {
      setSavingOrder(false);
    }
  }

  async function handleDeleteOrder() {
    const token = getAccessToken();
    if (!token || !deleteOrderTarget) return;
    setDeletingOrder(true);
    setError(null);
    setNotice(null);
    try {
      await deleteShopOrder(token, deleteOrderTarget._id);
      setDeleteOrderTarget(null);
      await loadItem();
      setNotice('Purchase deleted and stock restored.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to delete purchase.');
    } finally {
      setDeletingOrder(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/shop"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-purple)] transition"
        >
          <ArrowLeft className="h-4 w-4" />
          School Shop
        </Link>
        {item && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openEditModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[var(--krakye-border)] bg-white hover:bg-purple-50 text-xs font-semibold text-[var(--krakye-text)] hover:text-[var(--krakye-purple)] cursor-pointer transition shadow-xs"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Item
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-red-200 bg-white hover:bg-red-50 text-xs font-semibold text-red-600 cursor-pointer transition shadow-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="flex h-64 items-center justify-center rounded-3xl border border-[var(--krakye-border)] bg-white">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--krakye-purple)]" />
        </div>
      ) : !item ? (
        <div className="rounded-3xl border border-[var(--krakye-border)] bg-white p-10 text-center">
          <p className="text-sm font-semibold text-[var(--krakye-text)]">Item not found</p>
          <p className="mt-1 text-xs text-[var(--krakye-muted)]">
            This item may have been deleted from the school store.
          </p>
        </div>
      ) : (
        <>
          <div className="rounded-3xl bg-white border border-[var(--krakye-border)] overflow-hidden shadow-xs grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-5 relative min-h-[260px] bg-purple-50/70">
              {item.imageUrl ? (
                <Image
                  src={item.imageUrl}
                  alt={item.name}
                  fill
                  unoptimized
                  sizes="(max-width: 768px) 100vw, 40vw"
                  className="object-cover"
                />
              ) : (
                <div className="h-full w-full min-h-[260px] bg-gradient-to-br from-purple-100 via-indigo-50 to-purple-50 flex items-center justify-center">
                  <div className="h-16 w-16 rounded-3xl bg-white/90 border border-purple-200/70 shadow-xs flex items-center justify-center">
                    <ShoppingBag className="w-8 h-8 text-[var(--krakye-purple)]" />
                  </div>
                </div>
              )}
            </div>

            <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-purple-50 text-[var(--krakye-purple)] text-xs font-semibold">
                    <Tag className="w-3.5 h-3.5" />
                    {item.category}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold ${
                      item.stock > 0
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    <Package className="w-3.5 h-3.5" />
                    {item.stock > 0 ? `${item.stock} in stock` : 'Out of stock'}
                  </span>
                  {item.sku && (
                    <span className="px-3 py-1 rounded-full bg-gray-100 text-gray-600 text-xs font-medium">
                      SKU: {item.sku}
                    </span>
                  )}
                </div>

                <div>
                  <h1 className="text-2xl font-bold text-[var(--krakye-text)]">{item.name}</h1>
                  <p className="text-2xl font-extrabold text-[var(--krakye-purple)] mt-2">
                    GHS {item.price.toLocaleString()}
                  </p>
                </div>

                <p className="text-sm text-[var(--krakye-muted)] leading-relaxed">
                  {item.description?.trim() || 'No additional description provided for this item.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-gray-100">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--krakye-muted)]">
                    Available Stock
                  </p>
                  <p className="text-lg font-bold text-[var(--krakye-text)] mt-0.5">
                    {item.stock} units
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--krakye-muted)]">
                    Total Purchases
                  </p>
                  <p className="text-lg font-bold text-[var(--krakye-text)] mt-0.5">
                    {itemOrders.length} orders
                  </p>
                </div>
              </div>
            </div>
          </div>

          <section className="space-y-3">
            <h2 className="text-base font-bold text-[var(--krakye-text)]">
              Purchase History ({itemOrders.length})
            </h2>
            {itemOrders.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] p-8 text-center text-xs text-[var(--krakye-muted)]">
                No purchases have been recorded for this item yet.
              </div>
            ) : (
              <div className="rounded-2xl bg-white border border-[var(--krakye-border)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-xs text-gray-500">
                      <tr>
                        <th className="w-12 px-4 py-3 font-semibold">#</th>
                        <th className="px-4 py-3 font-semibold">Student</th>
                        <th className="px-4 py-3 font-semibold">Quantity</th>
                        <th className="px-4 py-3 font-semibold">Total</th>
                        <th className="px-4 py-3 font-semibold">Paid</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold">Date</th>
                        <th className="px-4 py-3 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {itemOrders.map((o, idx) => {
                        const st = typeof o.studentId === 'object' ? o.studentId : null;
                        const paid = o.amountPaid ?? (o.status === 'paid' ? o.totalAmount : 0);
                        return (
                          <tr key={o._id} className="hover:bg-gray-50/50">
                            <td className="px-4 py-3 text-xs font-medium text-[var(--krakye-muted)]">
                              {idx + 1}
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold">
                              {st ? (
                                <Link
                                  href={`/dashboard/people/students/${st._id}`}
                                  className="text-[var(--krakye-purple)] hover:underline"
                                >
                                  {st.firstName} {st.lastName}
                                </Link>
                              ) : (
                                String(o.studentId)
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-[var(--krakye-muted)]">
                              {o.quantity}
                            </td>
                            <td className="px-4 py-3 text-xs font-semibold text-[var(--krakye-text)]">
                              GHS {o.totalAmount.toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-xs font-bold text-emerald-600">
                              GHS {paid.toLocaleString()}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                                  o.status === 'paid'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {o.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-[var(--krakye-muted)]">
                              {new Date(o.purchasedAt).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditOrder(o)}
                                  aria-label="Edit purchase"
                                  className="p-1.5 rounded-full text-gray-500 hover:bg-purple-50 hover:text-[var(--krakye-purple)] cursor-pointer transition"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteOrderTarget(o)}
                                  aria-label="Delete purchase"
                                  className="p-1.5 rounded-full text-gray-500 hover:bg-red-50 hover:text-red-600 cursor-pointer transition"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      {showEditModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-shop-item-modal-title"
          onClick={() => setShowEditModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleSaveItem}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="edit-shop-item-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  Edit Shop Item
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Update item details, price, stock, or product image.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                aria-label="Close modal"
                className="p-2 rounded-full text-[var(--krakye-muted)] hover:bg-gray-100 hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Item Name</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <input
                  required
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">SKU (optional)</label>
                <input
                  value={editSku}
                  onChange={(e) => setEditSku(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Price (GHS)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={editPrice}
                  onChange={(e) => setEditPrice(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Stock</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={editStock}
                  onChange={(e) => setEditStock(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Description (optional)</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <span className="block text-xs font-semibold">Item Image (optional)</span>
                <input
                  id="edit-shop-item-image-upload"
                  key={editImageInputKey}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/svg+xml"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0] ?? null;
                    setEditImage(file);
                    setEditImagePreview(file ? URL.createObjectURL(file) : null);
                  }}
                  className="peer sr-only"
                />
                <div className="flex items-center gap-4">
                  <label
                    htmlFor="edit-shop-item-image-upload"
                    className="relative flex h-20 w-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[var(--krakye-border)] bg-[#faf9fc] hover:border-[var(--krakye-purple)] hover:bg-purple-50/40 transition"
                  >
                    {editImagePreview ? (
                      <Image
                        src={editImagePreview}
                        alt="Shop item preview"
                        fill
                        unoptimized
                        sizes="96px"
                        className="object-cover"
                      />
                    ) : (
                      <ImagePlus className="h-5 w-5 text-[var(--krakye-purple)]" />
                    )}
                  </label>
                  <div className="space-y-1.5 text-xs">
                    <label
                      htmlFor="edit-shop-item-image-upload"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--krakye-border)] bg-white px-3.5 py-1.5 font-semibold text-[var(--krakye-text)] hover:bg-gray-50 cursor-pointer transition"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-[var(--krakye-purple)]" />
                      {editImagePreview ? 'Change image' : 'Upload image'}
                    </label>
                    {editImagePreview ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditImage(null);
                          setEditImagePreview(null);
                          setEditImageInputKey((k) => k + 1);
                        }}
                        className="block text-[11px] font-medium text-[var(--krakye-muted)] underline hover:text-red-600 cursor-pointer"
                      >
                        Remove image
                      </button>
                    ) : (
                      <p className="text-[11px] text-[var(--krakye-muted)]">
                        PNG, JPG, or WebP product photo.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Delete Shop Item"
        description={`Are you sure you want to delete "${item?.name ?? 'this item'}"?`}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />

      {editingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-edit-order-modal-title"
          onClick={() => setEditingOrder(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleSaveOrder}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="detail-edit-order-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  Edit Purchase
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Update quantity, amount paid, or payment status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                aria-label="Close modal"
                className="p-2 rounded-full text-[var(--krakye-muted)] hover:bg-gray-100 hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Quantity</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={orderQty}
                  onChange={(e) => setOrderQty(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Amount Paid (GHS)
                  {item && (
                    <span className="ml-1 font-normal text-[var(--krakye-muted)]">
                      / Total {(item.price * orderQty).toLocaleString()}
                    </span>
                  )}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={orderPaid}
                  onChange={(e) => {
                    const nextPaid = Number(e.target.value);
                    setOrderPaid(nextPaid);
                    if (item) {
                      setOrderStatus(nextPaid >= item.price * orderQty ? 'paid' : 'pending');
                    }
                  }}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Payment Status</label>
                <StyledSelect
                  value={orderStatus}
                  onChange={(e) => setOrderStatus(e.target.value as 'paid' | 'pending')}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                >
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                </StyledSelect>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingOrder}
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {savingOrder ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteOrderTarget)}
        title="Delete Purchase"
        description="Are you sure you want to delete this purchase? Stock will be restored."
        confirmLabel="Delete"
        busy={deletingOrder}
        onConfirm={handleDeleteOrder}
        onCancel={() => setDeleteOrderTarget(null)}
      />
    </div>
  );
}
