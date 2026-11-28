'use client';

import { Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ApiClientError,
  createShopItem,
  createShopOrder,
  deleteShopItem,
  getShopItems,
  getShopOrders,
  getStudents,
  type ShopItem,
  type ShopOrder,
  type Student,
} from '@/lib/api-client';
import { getAccessToken } from '@/lib/auth-storage';

export default function ShopPage() {
  const [tab, setTab] = useState<'items' | 'orders'>('items');
  const [items, setItems] = useState<ShopItem[]>([]);
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showItemForm, setShowItemForm] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Uniform');
  const [price, setPrice] = useState(50);
  const [stock, setStock] = useState(20);

  const [showOrderForm, setShowOrderForm] = useState(false);
  const [orderItemId, setOrderItemId] = useState('');
  const [orderStudentId, setOrderStudentId] = useState('');
  const [quantity, setQuantity] = useState(1);

  const loadData = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [iRes, oRes, sRes] = await Promise.all([
        getShopItems(token),
        getShopOrders(token),
        getStudents(token),
      ]);
      setItems(iRes.items);
      setOrders(oRes.orders);
      setStudents(sRes.students);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load school shop');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  async function handleAddItem(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !name.trim()) return;
    setError(null);
    try {
      await createShopItem(token, { name: name.trim(), category, price, stock });
      setName('');
      setShowItemForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to add item');
    }
  }

  async function handleOrder(e: FormEvent) {
    e.preventDefault();
    const token = getAccessToken();
    if (!token || !orderItemId || !orderStudentId) return;
    setError(null);
    try {
      await createShopOrder(token, { itemId: orderItemId, studentId: orderStudentId, quantity });
      setShowOrderForm(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to record purchase');
    }
  }

  return (
    <div className="space-y-6">
      <div className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#7B2FF7] via-[#6E2CF2] to-[#6E2CF2] text-white shadow-sm">
        <div className="absolute -top-14 -left-14 w-48 h-48 rounded-full border-[18px] border-white/10 pointer-events-none" />
        <div className="absolute -bottom-16 left-1/4 w-40 h-40 rounded-full border-[16px] border-white/10 pointer-events-none" />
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
              onClick={() => setShowOrderForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 text-white border border-white/20 text-xs font-semibold cursor-pointer"
            >
              {showOrderForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              Record Purchase
            </button>
            <button
              type="button"
              onClick={() => setShowItemForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[var(--krakye-purple)] text-xs font-bold cursor-pointer"
            >
              {showItemForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {showItemForm ? 'Close' : 'Add Item'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {showItemForm && (
        <form
          onSubmit={handleAddItem}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 grid grid-cols-1 sm:grid-cols-5 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Item Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. School Polo Shirt"
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Category</label>
            <input
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Price</label>
            <input
              type="number"
              min={0}
              required
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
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
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowItemForm(false)}
              className="px-4 py-2.5 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {showOrderForm && (
        <form
          onSubmit={handleOrder}
          className="rounded-3xl bg-white border border-[var(--krakye-border)] p-6 grid grid-cols-1 sm:grid-cols-4 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Item</label>
            <select
              required
              value={orderItemId}
              onChange={(e) => setOrderItemId(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="">Choose item...</option>
              {items.map((i) => (
                <option key={i._id} value={i._id}>
                  {i.name} ({i.stock} in stock)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Student</label>
            <select
              required
              value={orderStudentId}
              onChange={(e) => setOrderStudentId(e.target.value)}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm bg-white"
            >
              <option value="">Choose student...</option>
              {students.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.firstName} {s.lastName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Qty</label>
            <input
              type="number"
              min={1}
              required
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--krakye-border)] px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowOrderForm(false)}
              className="px-4 py-2.5 rounded-xl border border-[var(--krakye-border)] text-xs font-semibold text-[var(--krakye-muted)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[var(--krakye-purple)] text-white text-xs font-semibold cursor-pointer"
            >
              Save Order
            </button>
          </div>
        </form>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab('items')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
            tab === 'items'
              ? 'bg-[var(--krakye-purple)] text-white'
              : 'bg-white border border-[var(--krakye-border)] text-[var(--krakye-muted)]'
          }`}
        >
          Inventory ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
            tab === 'orders'
              ? 'bg-[var(--krakye-purple)] text-white'
              : 'bg-white border border-[var(--krakye-border)] text-[var(--krakye-muted)]'
          }`}
        >
          Purchases ({orders.length})
        </button>
      </div>

      {loading ? (
        <div className="h-40 rounded-3xl bg-white border border-[var(--krakye-border)] animate-pulse" />
      ) : tab === 'items' ? (
        items.length === 0 ? (
          <div className="rounded-3xl bg-white border border-dashed border-[var(--krakye-border)] p-12 text-center space-y-2">
            <ShoppingBag className="w-8 h-8 text-[var(--krakye-purple)]/60 mx-auto" />
            <p className="text-sm font-bold text-[var(--krakye-text)]">No shop items yet</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((item) => (
              <div
                key={item._id}
                className="rounded-2xl bg-white border border-[var(--krakye-border)] p-5 flex items-start justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">{item.name}</p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {item.category} · {item.stock} in stock
                  </p>
                  <p className="text-sm font-bold text-[var(--krakye-purple)] mt-2">
                    GHS {item.price.toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteShopItem(getAccessToken()!, item._id).then(loadData)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="rounded-2xl bg-white border border-[var(--krakye-border)] divide-y divide-gray-100">
          {orders.map((o) => {
            const itemName = typeof o.itemId === 'object' ? o.itemId.name : o.itemId;
            const st = typeof o.studentId === 'object' ? o.studentId : null;
            return (
              <div key={o._id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-[var(--krakye-text)]">
                    {itemName} × {o.quantity}
                  </p>
                  <p className="text-xs text-[var(--krakye-muted)]">
                    {st ? `${st.firstName} ${st.lastName}` : String(o.studentId)} ·{' '}
                    {new Date(o.purchasedAt).toLocaleDateString()}
                  </p>
                </div>
                <span className="text-sm font-bold text-emerald-600">
                  GHS {o.totalAmount.toLocaleString()}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
