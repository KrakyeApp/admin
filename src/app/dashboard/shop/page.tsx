'use client';

import { BrandBannerIllustration } from '@/components/brand-banner-illustration';
import { ConfirmModal } from '@/components/confirm-modal';
import { StyledSelect } from '@/components/styled-select';
import { useClassRosterOptions } from '@/hooks/use-class-roster';
import {
  ApiClientError,
  createShopItem,
  createShopOrder,
  deleteShopItem,
  deleteShopOrder,
  getShopItems,
  getShopOrders,
  updateShopOrder,
  uploadImage,
  type ShopItem,
  type ShopOrder,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';
import {
  ArrowRight,
  ImagePlus,
  Pencil,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { toast } from '@/lib/toast';
import { canOptimizeImage } from '@/lib/images';
import { TableSkeleton } from '@/components/loading-states';

export default function ShopPage() {
  const [tab, setTab] = useState<'items' | 'orders'>('items');
  const [items, setItems] = useState<ShopItem[]>([]);
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Add item modal
  const [showItemForm, setShowItemForm] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Uniform');
  const [price, setPrice] = useState(50);
  const [stock, setStock] = useState(20);
  const [sku, setSku] = useState('');
  const [description, setDescription] = useState('');
  const [itemImage, setItemImage] = useState<File | null>(null);
  const [itemImagePreview, setItemImagePreview] = useState<string | null>(null);
  const [itemImageInputKey, setItemImageInputKey] = useState(0);
  const [savingItem, setSavingItem] = useState(false);

  // Record / Edit purchase modal
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [editingOrder, setEditingOrder] = useState<ShopOrder | null>(null);
  const [orderItemId, setOrderItemId] = useState('');
  const [orderStudentId, setOrderStudentId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [amountPaid, setAmountPaid] = useState(0);
  const [orderStatus, setOrderStatus] = useState<'paid' | 'pending'>('paid');
  const [savingOrder, setSavingOrder] = useState(false);

  const [deleteOrderTarget, setDeleteOrderTarget] = useState<ShopOrder | null>(null);
  const [deletingOrder, setDeletingOrder] = useState(false);
  const {
    classes: studentClasses,
    classSectionId: orderClassId,
    setClassSectionId: setOrderClassId,
    students: classStudents,
    loadingClasses,
    loadingStudents: loadingClassStudents,
    error: classRosterError,
  } = useClassRosterOptions();

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [iRes, oRes] = await Promise.all([
        getShopItems(token),
        getShopOrders(token),
      ]);
      setItems(iRes.items);
      setOrders(oRes.orders);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load school shop');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  useEffect(() => {
    return () => {
      if (itemImagePreview?.startsWith('blob:')) {
        URL.revokeObjectURL(itemImagePreview);
      }
    };
  }, [itemImagePreview]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return items;
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(query) ||
        i.category.toLowerCase().includes(query) ||
        (i.sku && i.sku.toLowerCase().includes(query)),
    );
  }, [items, searchQuery]);

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return orders;
    return orders.filter((o) => {
      const itemName = typeof o.itemId === 'object' ? o.itemId.name : o.itemId;
      const st = typeof o.studentId === 'object' ? o.studentId : null;
      const studentName = st
        ? `${st.firstName} ${st.lastName} ${st.studentNumber}`
        : String(o.studentId);
      return (
        itemName.toLowerCase().includes(query) ||
        studentName.toLowerCase().includes(query)
      );
    });
  }, [orders, searchQuery]);

  async function handleAddItem(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !name.trim()) return;
    setSavingItem(true);
    setError(null);
    try {
      const imageUrl = itemImage ? (await uploadImage(token, itemImage)).url : undefined;
      await createShopItem(token, {
        name: name.trim(),
        category: category.trim(),
        price,
        stock,
        ...(sku.trim() ? { sku: sku.trim() } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(imageUrl ? { imageUrl } : {}),
      });
      setName('');
      setCategory('Uniform');
      setPrice(50);
      setStock(20);
      setSku('');
      setDescription('');
      setItemImage(null);
      setItemImagePreview(null);
      setItemImageInputKey((k) => k + 1);
      setShowItemForm(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to add item');
    } finally {
      setSavingItem(false);
    }
  }

  function openRecordOrderModal() {
    setEditingOrder(null);
    setOrderItemId('');
    setOrderStudentId('');
    setQuantity(1);
    setAmountPaid(0);
    setOrderStatus('paid');
    setShowOrderForm(true);
  }

  function openEditOrderModal(order: ShopOrder) {
    setEditingOrder(order);
    const idOfItem = typeof order.itemId === 'object' ? order.itemId._id : order.itemId;
    setOrderItemId(idOfItem);
    setOrderStudentId(typeof order.studentId === 'object' ? order.studentId._id : order.studentId);
    setQuantity(order.quantity);
    setAmountPaid(order.amountPaid ?? (order.status === 'paid' ? order.totalAmount : 0));
    setOrderStatus(order.status);
    setShowOrderForm(true);
  }

  const selectedOrderItem = useMemo(() => {
    if (editingOrder && typeof editingOrder.itemId === 'object') {
      return items.find((i) => i._id === orderItemId) ?? editingOrder.itemId;
    }
    return items.find((i) => i._id === orderItemId) ?? null;
  }, [editingOrder, items, orderItemId]);

  const computedOrderTotal = selectedOrderItem ? selectedOrderItem.price * quantity : 0;

  async function handleOrder(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token) return;
    if (!editingOrder && (!orderItemId || !orderClassId || !orderStudentId)) return;
    setSavingOrder(true);
    setError(null);
    try {
      if (editingOrder) {
        await updateShopOrder(token, editingOrder._id, {
          quantity,
          amountPaid,
          status: orderStatus,
        });
      } else {
        await createShopOrder(token, {
          itemId: orderItemId,
          studentId: orderStudentId,
          quantity,
          amountPaid,
          status: orderStatus,
        });
      }
      setEditingOrder(null);
      setShowOrderForm(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to save purchase');
    } finally {
      setSavingOrder(false);
    }
  }

  async function handleDeleteOrder() {
    const token = getAccessToken();
    if (!token || !deleteOrderTarget) return;
    setDeletingOrder(true);
    try {
      await deleteShopOrder(token, deleteOrderTarget._id);
      setDeleteOrderTarget(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed to delete purchase');
    } finally {
      setDeletingOrder(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="relative krakye-brand-banner rounded-3xl overflow-hidden bg-[var(--krakye-purple-deep)] text-white shadow-sm">
        <div className="relative z-10 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">
              <ShoppingBag className="w-3.5 h-3.5" />
              School Store
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">School Shop</h1>
            <p className="text-sm text-white/80">
              Manage uniforms, textbooks, stock levels, and student purchases.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openRecordOrderModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-purple-50 text-[var(--krakye-text)] border border-[var(--krakye-border)] text-xs font-semibold cursor-pointer transition shadow-sm"
            >
              <Plus className="w-4 h-4 text-[var(--krakye-purple)]" />
              Record Purchase
            </button>
            <button
              type="button"
              onClick={() => setShowItemForm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-bold cursor-pointer transition shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Add Item
            </button>
          </div>
        </div>

        <BrandBannerIllustration />
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showItemForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-shop-item-modal-title"
          onClick={() => setShowItemForm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleAddItem}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="add-shop-item-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  Add Shop Item
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  Add a new uniform, book, or supply item to the school store.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowItemForm(false)}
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
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. School Polo Shirt"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <input
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="e.g. Uniform"
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">SKU (optional)</label>
                <input
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="e.g. UNI-POLO-M"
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
                  value={price}
                  onChange={(e) => setPrice(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Stock</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={stock}
                  onChange={(e) => setStock(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Description (optional)</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Sizes, fabric, or notes about this item..."
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <span className="block text-xs font-semibold">Item Image (optional)</span>
                <input
                  id="shop-item-image-upload"
                  key={itemImageInputKey}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/svg+xml"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0] ?? null;
                    setItemImage(file);
                    setItemImagePreview(file ? URL.createObjectURL(file) : null);
                  }}
                  className="peer sr-only"
                />
                <div className="flex items-center gap-4">
                  <label
                    htmlFor="shop-item-image-upload"
                    className="relative flex h-20 w-24 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[var(--krakye-border)] bg-[#faf9fc] hover:border-[var(--krakye-purple)] hover:bg-purple-50/40 transition"
                  >
                    {itemImagePreview ? (
                      <Image
                        src={itemImagePreview}
                        alt="Shop item preview"
                        fill
                        unoptimized={!canOptimizeImage(itemImagePreview)}
                        sizes="96px"
                        className="object-cover"
                      />
                    ) : (
                      <ImagePlus className="h-5 w-5 text-[var(--krakye-purple)]" />
                    )}
                  </label>
                  <div className="space-y-1.5 text-xs">
                    <label
                      htmlFor="shop-item-image-upload"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--krakye-border)] bg-white px-3.5 py-1.5 font-semibold text-[var(--krakye-text)] hover:bg-gray-50 cursor-pointer transition"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-[var(--krakye-purple)]" />
                      {itemImagePreview ? 'Change image' : 'Upload image'}
                    </label>
                    {itemImagePreview ? (
                      <button
                        type="button"
                        onClick={() => {
                          setItemImage(null);
                          setItemImagePreview(null);
                          setItemImageInputKey((k) => k + 1);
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
                onClick={() => setShowItemForm(false)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingItem}
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {savingItem ? 'Saving...' : 'Save Item'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showOrderForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-purchase-modal-title"
          onClick={() => setShowOrderForm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <form
            onSubmit={handleOrder}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[var(--krakye-border)] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="record-purchase-modal-title" className="text-base font-bold text-[var(--krakye-text)]">
                  {editingOrder ? 'Edit Purchase' : 'Record Purchase'}
                </h2>
                <p className="text-xs text-[var(--krakye-muted)]">
                  {editingOrder
                    ? 'Update quantity, amount paid, or payment status.'
                    : 'Log a school shop purchase and amount paid for a student.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOrderForm(false)}
                aria-label="Close modal"
                className="p-2 rounded-full text-[var(--krakye-muted)] hover:bg-gray-100 hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {!editingOrder ? (
                <>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Item</label>
                    <StyledSelect
                      required
                      value={orderItemId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setOrderItemId(nextId);
                        const found = items.find((i) => i._id === nextId);
                        const nextTotal = found ? found.price * quantity : 0;
                        setAmountPaid(nextTotal);
                        setOrderStatus('paid');
                      }}
                      className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
                    >
                      <option value="">Choose item...</option>
                      {items.map((i) => (
                        <option key={i._id} value={i._id}>
                          {i.name} · GHS {i.price.toLocaleString()} ({i.stock} in stock)
                        </option>
                      ))}
                    </StyledSelect>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Class</label>
                    <StyledSelect
                      required
                      value={orderClassId}
                      onChange={(e) => {
                        setOrderClassId(e.target.value);
                        setOrderStudentId('');
                      }}
                      disabled={loadingClasses || studentClasses.length === 0}
                      className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white disabled:opacity-60"
                    >
                      <option value="">
                        {loadingClasses
                          ? 'Loading classes...'
                          : studentClasses.length
                            ? 'Choose class...'
                            : 'No classes available'}
                      </option>
                      {studentClasses.map((classSection) => (
                        <option key={classSection._id} value={classSection._id}>
                          {classSection.name}
                        </option>
                      ))}
                    </StyledSelect>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Student</label>
                    <StyledSelect
                      required
                      disabled={!orderClassId || loadingClassStudents}
                      value={orderStudentId}
                      onChange={(e) => setOrderStudentId(e.target.value)}
                      className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white disabled:opacity-60"
                    >
                      <option value="">
                        {!orderClassId
                          ? 'Choose a class first...'
                          : loadingClassStudents
                            ? 'Loading students...'
                            : classStudents.length
                              ? 'Choose student...'
                              : 'No enrolled students'}
                      </option>
                      {classStudents.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.firstName} {s.lastName}
                        </option>
                      ))}
                    </StyledSelect>
                  </div>
                  {classRosterError ? (
                    <p className="sm:col-span-2 text-xs text-red-600">{classRosterError}</p>
                  ) : null}
                </>
              ) : (
                <div className="sm:col-span-2 rounded-2xl bg-purple-50/70 border border-purple-100 px-4 py-3 text-xs">
                  <p className="font-bold text-[var(--krakye-text)]">
                    {typeof editingOrder.itemId === 'object' ? editingOrder.itemId.name : 'Item'}
                  </p>
                  <p className="text-[var(--krakye-muted)] mt-0.5">
                    Student:{' '}
                    {typeof editingOrder.studentId === 'object'
                      ? `${editingOrder.studentId.firstName} ${editingOrder.studentId.lastName}`
                      : String(editingOrder.studentId)}
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">Quantity</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={quantity}
                  onChange={(e) => {
                    const nextQty = Math.max(1, Number(e.target.value));
                    setQuantity(nextQty);
                    if (!editingOrder && selectedOrderItem) {
                      setAmountPaid(selectedOrderItem.price * nextQty);
                    }
                  }}
                  className="w-full rounded-xl border border-[var(--krakye-border)] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Amount Paid (GHS)
                  {computedOrderTotal > 0 && (
                    <span className="ml-1 font-normal text-[var(--krakye-muted)]">
                      / Total {computedOrderTotal.toLocaleString()}
                    </span>
                  )}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={amountPaid}
                  onChange={(e) => {
                    const nextPaid = Number(e.target.value);
                    setAmountPaid(nextPaid);
                    if (computedOrderTotal > 0) {
                      setOrderStatus(nextPaid >= computedOrderTotal ? 'paid' : 'pending');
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
                onClick={() => setShowOrderForm(false)}
                className="px-4 py-2.5 rounded-full border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] hover:text-[var(--krakye-text)] cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  savingOrder ||
                  (!editingOrder && (!orderClassId || !orderStudentId || !orderItemId))
                }
                className="px-5 py-2.5 rounded-full bg-[var(--krakye-purple)] hover:bg-[var(--krakye-purple-deep)] text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingOrder ? 'Saving...' : editingOrder ? 'Save Changes' : 'Save Order'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('items')}
            className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition ${
              tab === 'items'
                ? 'bg-[var(--krakye-purple)] text-white'
                : 'bg-white border border-[var(--krakye-border)] text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
            }`}
          >
            Inventory ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition ${
              tab === 'orders'
                ? 'bg-[var(--krakye-purple)] text-white'
                : 'bg-white border border-[var(--krakye-border)] text-[var(--krakye-muted)] hover:text-[var(--krakye-text)]'
            }`}
          >
            Purchases ({orders.length})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--krakye-muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tab === 'items' ? 'Search items, category, SKU...' : 'Search purchases...'}
            className="w-full rounded-full border border-[var(--krakye-border)] bg-white pl-9 pr-4 py-2 text-xs text-[var(--krakye-text)] placeholder:text-[var(--krakye-muted)] focus:outline-none focus:border-[var(--krakye-purple)]"
          />
        </div>
      </div>

      {loading ? (
        <TableSkeleton label="Loading the shop..." />
      ) : tab === 'items' ? (
        filteredItems.length === 0 ? (
          <div className="rounded-3xl bg-white border border-dashed border-[var(--krakye-border)] p-12 text-center space-y-2">
            <ShoppingBag className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto" />
            <p className="text-sm font-bold text-[var(--krakye-text)]">
              {searchQuery.trim() ? 'No matching shop items found' : 'No shop items yet'}
            </p>
            <p className="text-xs text-[var(--krakye-muted)]">
              {searchQuery.trim()
                ? 'Try searching with a different item name, category, or SKU.'
                : 'Click Add Item above to add your first store item.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {filteredItems.map((item) => (
              <div
                key={item._id}
                className="group rounded-3xl bg-white border border-[var(--krakye-border)] overflow-hidden shadow-xs hover:shadow-md hover:border-[var(--krakye-purple)]/30 transition flex flex-col"
              >
                <div className="relative aspect-[4/3] w-full bg-purple-50/70 overflow-hidden">
                  <Link href={`/dashboard/shop/${item._id}`} className="block h-full w-full">
                    {item.imageUrl ? (
                      <Image
                        src={item.imageUrl}
                        alt={item.name}
                        fill
                        unoptimized={!canOptimizeImage(item.imageUrl)}
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-purple-100 via-indigo-50 to-purple-50 flex items-center justify-center">
                        <div className="h-12 w-12 rounded-2xl bg-white/90 border border-purple-200/70 shadow-xs flex items-center justify-center">
                          <ShoppingBag className="w-6 h-6 text-[var(--krakye-purple)]" />
                        </div>
                      </div>
                    )}
                  </Link>

                  <span
                    className={`absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[10px] font-semibold shadow-xs ${
                      item.stock > 0
                        ? 'bg-emerald-500/95 text-white'
                        : 'bg-rose-500/95 text-white'
                    }`}
                  >
                    {item.stock > 0 ? `${item.stock} in stock` : 'Out of stock'}
                  </span>

                  <button
                    type="button"
                    onClick={() => void deleteShopItem(getAccessToken()!, item._id).then(loadData)}
                    aria-label={`Delete ${item.name}`}
                    className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-white/90 text-gray-500 hover:text-red-600 shadow-xs opacity-0 group-hover:opacity-100 focus:opacity-100 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <Link
                  href={`/dashboard/shop/${item._id}`}
                  className="p-4 flex items-center justify-between gap-3 flex-1"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-bold text-[var(--krakye-text)] group-hover:text-[var(--krakye-purple)] truncate transition-colors">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-[var(--krakye-muted)] truncate">
                      {item.category}
                      {item.sku ? ` · ${item.sku}` : ''}
                    </p>
                    <p className="text-sm font-bold text-[var(--krakye-purple)] pt-1">
                      GHS {item.price.toLocaleString()}
                    </p>
                  </div>
                  <span className="h-8 w-8 shrink-0 rounded-full bg-gray-50 group-hover:bg-purple-50 text-[var(--krakye-muted)] group-hover:text-[var(--krakye-purple)] flex items-center justify-center transition">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </Link>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="w-12 px-4 py-3 font-semibold">#</th>
                  <th className="px-4 py-3 font-semibold">Item</th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Qty</th>
                  <th className="px-4 py-3 font-semibold">Total</th>
                  <th className="px-4 py-3 font-semibold">Paid</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredOrders.map((o, idx) => {
                  const itemObj = typeof o.itemId === 'object' ? o.itemId : null;
                  const itemName = itemObj ? itemObj.name : String(o.itemId);
                  const st = typeof o.studentId === 'object' ? o.studentId : null;
                  const paid = o.amountPaid ?? (o.status === 'paid' ? o.totalAmount : 0);
                  return (
                    <tr key={o._id} className="hover:bg-gray-50/50">
                      <td className="px-4 py-3 text-xs font-medium text-[var(--krakye-muted)]">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[var(--krakye-text)]">
                        {itemObj ? (
                          <Link
                            href={`/dashboard/shop/${itemObj._id}`}
                            className="hover:text-[var(--krakye-purple)]"
                          >
                            {itemName}
                          </Link>
                        ) : (
                          itemName
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                        {st ? (
                          <Link
                            href={`/dashboard/people/students/${st._id}`}
                            className="text-[var(--krakye-purple)] hover:underline font-semibold"
                          >
                            {st.firstName} {st.lastName}
                          </Link>
                        ) : (
                          String(o.studentId)
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)]">{o.quantity}</td>
                      <td className="px-4 py-3 text-xs font-semibold text-[var(--krakye-text)] whitespace-nowrap">
                        GHS {o.totalAmount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold text-emerald-600 whitespace-nowrap">
                        GHS {paid.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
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
                      <td className="px-4 py-3 text-xs text-[var(--krakye-muted)] whitespace-nowrap">
                        {new Date(o.purchasedAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditOrderModal(o)}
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
