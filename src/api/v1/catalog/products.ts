import type { CatalogProduct } from '../../../../shared/policy-engine/types';
import { requireAuth, requireOwner } from '../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody } from '../_lib/http';
import { getStore, type EdgeStore } from '../_lib/store';
import type { PagesContext } from '../_lib/types';

interface UpdateStockBody {
  stockQty?: number | string;
}

export async function handleListCatalogProducts(
  request: Request,
  store: EdgeStore
): Promise<Response> {
  const auth = await requireAuth(request, store);
  if (!auth.ok) return auth.response;

  const [products, suppliers] = await Promise.all([
    store.getProducts(),
    store.getSuppliers(),
  ]);
  const supplierMap = new Map(suppliers.map((s) => [s.id, s]));

  const catalog: CatalogProduct[] = products.map((p) => {
    const sup = supplierMap.get(p.supplierId);
    return {
      ...p,
      supplierName: sup?.name ?? p.supplierId,
      supplierCode: sup?.code ?? p.supplierId,
    };
  });

  return jsonResponse({ ok: true, products: catalog });
}

export async function handleUpdateCatalogProductStock(
  request: Request,
  store: EdgeStore,
  productId: string
): Promise<Response> {
  const auth = await requireOwner(request, store);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody<UpdateStockBody>(request);
  if (!parsed.ok) return parsed.response;

  const raw = parsed.data.stockQty;
  const num = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim());
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > 10000) {
    return errorResponse(
      400,
      'INVALID_STOCK_QTY',
      'Jumlah stok simulasi wajib berupa bilangan bulat antara 0 sampai 10.000.'
    );
  }

  const existingList = await store.getProducts();
  const prev = existingList.find((p) => p.id === productId);
  if (!prev) {
    return errorResponse(404, 'PRODUCT_NOT_FOUND', 'Produk katalog tidak ditemukan.');
  }

  const updated = await store.updateProductStock(productId, num);
  if (!updated) {
    return errorResponse(404, 'PRODUCT_NOT_FOUND', 'Produk katalog tidak ditemukan.');
  }

  const entry = await store.appendLedger({
    attribution: 'Owner',
    attrCode: 'owner',
    eventType: 'pre_action_check',
    action: `STOCK_SIMULATION_UPDATED (${updated.sku})`,
    detailTitle: `Ubah Stok Simulasi: ${updated.name}`,
    verdict: 'Stok Diperbarui',
    verdictTone: 'primary',
    diff: {
      removed: `stock_qty(${updated.sku}): ${prev.stockQty}`,
      added: `stock_qty(${updated.sku}): ${updated.stockQty} (min ${updated.minStock})`,
    },
    meta: {
      simulation: true,
      sku: updated.sku,
      stock_before: prev.stockQty,
      stock_after: updated.stockQty,
    },
    actionId: updated.id,
    decision: 'STOCK_UPDATED',
    reason: `Simulasi stok ${updated.name} diubah dari ${prev.stockQty} menjadi ${updated.stockQty} unit.`,
  });

  return jsonResponse({
    ok: true,
    product: updated,
    ledgerRowNo: entry.rowNo,
    message: `Stok ${updated.name} diperbarui menjadi ${updated.stockQty} unit (Ledger #${entry.rowNo}).`,
  });
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  return handleListCatalogProducts(context.request, getStore(context.env));
}
