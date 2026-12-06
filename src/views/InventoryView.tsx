import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Edit3,
  Minus,
  Package,
  Percent,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { PartItem, PurchaseItem } from '../types/lab';
import { formatBRL, useLabStore } from '../store/useLabStore';
import {
  calcInventoryTurnover90d,
  formatStockQty,
  getPartExpiryStatus,
  isLowStock,
  margemPctPeca,
  precoVendaPeca,
  roundCurrency3,
  roundStockQty,
} from '../utils/pricing';
import { PurchaseOrderModal } from '../components/PurchaseOrderModal';

export const InventoryView: React.FC<{ onGoSuppliers: () => void }> = ({ onGoSuppliers }) => {
  const {
    state,
    addPart,
    updatePart,
    deletePart,
    adjustPartStock,
    batchReadjustParts,
  } = useLabStore();

  const [viewTab, setViewTab] = useState<'estoque' | 'giro'>('estoque');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('Todas');

  // Add / Edit Part Modal
  const [showPartModal, setShowPartModal] = useState(false);
  const [editingPartId, setEditingPartId] = useState<string | null>(null);
  const [pSku, setPSku] = useState('');
  const [pName, setPName] = useState('');
  const [pCat, setPCat] = useState<PartItem['category']>('CIs SMD & PMICs');
  const [pComp, setPComp] = useState('');
  const [pLoc, setPLoc] = useState('Gaveteiro A');
  const [pStock, setPStock] = useState('1');
  const [pMin, setPMin] = useState('1');
  const [pCost, setPCost] = useState('0');
  const [pSell, setPSell] = useState('0');
  const [pUnit, setPUnit] = useState('un');
  const [pExpiryDate, setPExpiryDate] = useState('');
  const [pFracConsumption, setPFracConsumption] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Batch readjust (`reaj`) modal
  const [showReadjustModal, setShowReadjustModal] = useState(false);
  const [reajMode, setReajMode] = useState<'percent' | 'curve'>('percent');
  const [reajPct, setReajPct] = useState('0');
  const [reajField, setReajField] = useState<'sellPrice' | 'costPrice'>('sellPrice');
  const [reajRound, setReajRound] = useState(true);
  const [reajConfirming, setReajConfirming] = useState(false);

  // Replenishment purchase order (`cpForm(true)`)
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [replenishItems, setReplenishItems] = useState<PurchaseItem[]>([]);
  const [toastMsg, setToastMsg] = useState<{ text: string; action?: 'suppliers' } | null>(null);

  const criticalParts = useMemo(() => state.parts.filter((p) => isLowStock(p)), [state.parts]);
  const expiringParts = useMemo(
    () =>
      state.parts
        .map((p) => ({ part: p, exp: getPartExpiryStatus(p.expiryDate) }))
        .filter((x) => x.exp.status === 'expired' || x.exp.status === 'expiring30')
        .sort((a, b) => (a.exp.daysRemaining ?? 999) - (b.exp.daysRemaining ?? 999)),
    [state.parts]
  );
  const totalInventoryCost = useMemo(
    () => state.parts.reduce((s, p) => s + Math.max(0, p.stock) * p.costPrice, 0),
    [state.parts]
  );
  const totalPotentialSale = useMemo(
    () => state.parts.reduce((s, p) => s + Math.max(0, p.stock) * p.sellPrice, 0),
    [state.parts]
  );

  const turnover90 = useMemo(
    () => calcInventoryTurnover90d(state.parts, state.orders, state.vendas),
    [state.parts, state.orders, state.vendas]
  );

  const filtered = state.parts.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchesQ =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.compatibility.toLowerCase().includes(q);
    const matchesCat = catFilter === 'Todas' || p.category === catFilter;
    return matchesQ && matchesCat;
  });

  const openAddModal = () => {
    setEditingPartId(null);
    setPSku('');
    setPName('');
    setPCat('CIs SMD & PMICs');
    setPComp('');
    setPLoc('Gaveteiro A');
    setPStock('1');
    setPMin('1');
    setPCost('0');
    setPSell('0');
    setPUnit('un');
    setPExpiryDate('');
    setPFracConsumption('');
    setShowPartModal(true);
  };

  const openEditModal = (p: PartItem) => {
    setEditingPartId(p.id);
    setPSku(p.sku);
    setPName(p.name);
    setPCat(p.category);
    setPComp(p.compatibility);
    setPLoc(p.location);
    setPStock(String(p.stock));
    setPMin(String(p.minStock));
    setPCost(String(p.costPrice));
    setPSell(String(p.sellPrice));
    setPUnit(p.unit || 'un');
    setPExpiryDate(p.expiryDate || '');
    setPFracConsumption(p.fractionalConsumptionPerOs ? String(p.fractionalConsumptionPerOs) : '');
    setShowPartModal(true);
  };

  const handleCostChange = (val: string) => {
    setPCost(val);
    const num = parseFloat(val.replace(',', '.'));
    if (!Number.isNaN(num) && num > 0) {
      setPSell(precoVendaPeca(num, state.cfg.margem, state.cfg.arred).toFixed(2));
    }
  };

  const handleOpenReplenishment = () => {
    if (criticalParts.length === 0) {
      setToastMsg({ text: 'Nenhum item abaixo do estoque mínimo no momento.' });
      setTimeout(() => setToastMsg(null), 3500);
      return;
    }
    setReplenishItems(
      criticalParts.map((p) => ({
        p: p.id,
        d: p.name,
        q: roundStockQty(Math.max((p.minStock || 0) - (p.stock || 0), 1)),
        v: Number(p.costPrice) || 0,
      }))
    );
    setPurchaseModalOpen(true);
  };

  const handleSavePart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    const costVal = roundCurrency3(Math.max(0, parseFloat(pCost.replace(',', '.')) || 0));
    const sellVal = Math.max(
      0,
      parseFloat(pSell.replace(',', '.')) || (costVal > 0 ? precoVendaPeca(costVal, state.cfg.margem, state.cfg.arred) : 0)
    );
    const stockNum = roundStockQty(Math.max(0, parseFloat(pStock.replace(',', '.')) || 0));
    const minNum = roundStockQty(Math.max(0, parseFloat(pMin.replace(',', '.')) || 0));
    const fracRaw = parseFloat(pFracConsumption.replace(',', '.')) || 0;
    const fracNum = fracRaw > 0 ? roundStockQty(fracRaw) : undefined;
    const cleanUnit = pUnit.trim() || undefined;
    const cleanExpiry = pExpiryDate.trim() || undefined;

    if (editingPartId) {
      updatePart(editingPartId, {
        sku: pSku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
        name: pName.trim(),
        category: pCat,
        compatibility: pComp.trim() || 'Universal',
        location: pLoc.trim() || 'Gaveteiro',
        stock: stockNum,
        minStock: minNum,
        costPrice: costVal,
        sellPrice: sellVal,
        unit: cleanUnit,
        expiryDate: cleanExpiry,
        fractionalConsumptionPerOs: fracNum,
      });
    } else {
      addPart({
        sku: pSku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
        name: pName.trim(),
        category: pCat,
        compatibility: pComp.trim() || 'Universal',
        location: pLoc.trim() || 'Gaveteiro',
        stock: stockNum,
        minStock: minNum,
        costPrice: costVal,
        sellPrice: sellVal,
        unit: cleanUnit,
        expiryDate: cleanExpiry,
        fractionalConsumptionPerOs: fracNum,
        reservedOs: 0,
      });
    }
    setShowPartModal(false);
    setEditingPartId(null);
  };

  const handleApplyReadjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (state.parts.length === 0) return;
    const pct = parseFloat(reajPct.replace(',', '.')) || 0;
    if (reajMode === 'percent' && pct === 0) return;
    if (!reajConfirming) {
      setReajConfirming(true);
      return;
    }
    if (reajMode === 'curve') {
      batchReadjustParts({
        mode: 'curve',
        applyRounding: reajRound,
      });
      setShowReadjustModal(false);
      setReajConfirming(false);
      setToastMsg({
        text: `Preços de venda recalculados pela curva oficial da loja em ${state.parts.length} itens.`,
      });
      setTimeout(() => setToastMsg(null), 3500);
      return;
    }

    batchReadjustParts({
      mode: 'percent',
      percent: pct,
      field: reajField,
      applyRounding: reajField === 'sellPrice' && reajRound,
    });
    setShowReadjustModal(false);
    setReajConfirming(false);
    setReajPct('0');
    setToastMsg({
      text: `Reajuste de ${pct > 0 ? `+${pct}` : pct}% aplicado em ${state.parts.length} itens.`,
    });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const statusBadge = (st: PartItem['status']) => {
    switch (st) {
      case 'Disponível':
        return 'bg-[var(--ok-soft)] text-[var(--ok)]';
      case 'Alerta Reposição':
        return 'bg-[var(--warn-soft)] text-[var(--warn)]';
      case 'Esgotado':
        return 'bg-[var(--err-soft)] text-[var(--err)]';
      default:
        return 'bg-[var(--accent-soft)] text-[var(--accent)]';
    }
  };

  const pendingPurchasesCount = state.compras.filter((c) => c.st === 'A caminho').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[var(--text)]">Produtos &amp; Peças SMD</h1>
          <p className="text-xs text-[var(--muted)]">
            Baixa automática na entrega da OS, custo médio ponderado, reajuste em lote e giro 90 dias
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setReajConfirming(false);
              setShowReadjustModal(true);
            }}
            disabled={state.parts.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--bg-soft)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Percent className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Reajustar preços</span>
          </button>
          <button
            type="button"
            onClick={handleOpenReplenishment}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--bg-soft)] cursor-pointer whitespace-nowrap"
          >
            <ShoppingCart className="w-3.5 h-3.5 text-[var(--warn)]" />
            <span>Reposição</span>
          </button>
          <button
            type="button"
            onClick={onGoSuppliers}
            className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--bg-soft)] cursor-pointer whitespace-nowrap tabular-nums"
          >
            Pedidos &amp; Fornecedores{pendingPurchasesCount > 0 ? ` (${pendingPurchasesCount})` : ''}
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Peça</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[var(--card)] p-4 border border-[var(--line)]">
          <span className="text-[11px] text-[var(--muted)] block">SKUs Cadastrados</span>
          <span className="text-xl font-bold text-[var(--text)] tabular-nums">{state.parts.length}</span>
        </div>
        <div className="rounded-2xl bg-[var(--card)] p-4 border border-[var(--line)]">
          <span className="text-[11px] text-[var(--muted)] block">Abaixo do Mínimo</span>
          <span className="text-xl font-bold text-[var(--warn)] tabular-nums">{criticalParts.length}</span>
        </div>
        <div className="rounded-2xl bg-[var(--card)] p-4 border border-[var(--line)]">
          <span className="text-[11px] text-[var(--muted)] block">Capital em Estoque (Custo)</span>
          <span className="text-xl font-bold text-[var(--text)] tabular-nums">{formatBRL(totalInventoryCost)}</span>
        </div>
        <div className="rounded-2xl bg-[var(--card)] p-4 border border-[var(--line)]">
          <span className="text-[11px] text-[var(--muted)] block">Potencial de Venda</span>
          <span className="text-xl font-bold text-[var(--ok)] tabular-nums">{formatBRL(totalPotentialSale)}</span>
        </div>
      </div>

      {/* Smart Reorder Banner */}
      {criticalParts.length > 0 && (
        <div className="rounded-2xl bg-[var(--warn-soft)] border border-[var(--warn)]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-[var(--warn)] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-[var(--text)]">
                {criticalParts.length} {criticalParts.length === 1 ? 'item abaixo' : 'itens abaixo'} do estoque mínimo de segurança
              </p>
              <p className="text-[11px] text-[var(--text-soft)] tabular-nums">
                {criticalParts
                  .map((p) => `${p.name} (${formatStockQty(p.stock, p.unit)}/${formatStockQty(p.minStock, p.unit)})`)
                  .join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleOpenReplenishment}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--warn)] text-[var(--warn-fg)] px-3.5 py-2 text-xs font-semibold hover:brightness-110 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Gerar Pedido de Reposição</span>
          </button>
        </div>
      )}

      {/* Expiry Alert Banner (Insumos vencidos ou vencendo em 30 dias) */}
      {expiringParts.length > 0 && (
        <div
          className={`rounded-2xl p-4 border flex items-start gap-2.5 ${
            expiringParts.some((x) => x.exp.status === 'expired')
              ? 'bg-[var(--err-soft)] border-[var(--err)]/35'
              : 'bg-[var(--warn-soft)] border-[var(--warn)]/35'
          }`}
        >
          <AlertTriangle
            className={`w-5 h-5 shrink-0 mt-0.5 ${
              expiringParts.some((x) => x.exp.status === 'expired')
                ? 'text-[var(--err)]'
                : 'text-[var(--warn)]'
            }`}
          />
          <div className="space-y-1">
            <p className="text-xs font-bold text-[var(--text)]">
              Alerta de Validade ({expiringParts.length}{' '}
              {expiringParts.length === 1 ? 'insumo' : 'insumos'})
            </p>
            <p className="text-[11px] text-[var(--text-soft)]">
              {expiringParts.map(({ part, exp }) => `${part.name} · ${exp.label}`).join(' | ')}
            </p>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="rounded-xl bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-4 py-2.5 text-xs font-semibold text-[var(--ok)] flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastMsg.text}</span>
          </span>
          {toastMsg.action === 'suppliers' && (
            <button
              type="button"
              onClick={onGoSuppliers}
              className="rounded-lg bg-[var(--card)] border border-[var(--ok)]/30 px-2.5 py-1 text-[11px] font-bold text-[var(--text)] hover:bg-[var(--bg-soft)] cursor-pointer"
            >
              Ver Pedidos de Compra
            </button>
          )}
        </div>
      )}

      {/* Sub-tabs: Estoque | Giro 90 dias */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 rounded-2xl bg-[var(--card)] p-3.5 border border-[var(--line)]">
        <div className="inline-flex items-center gap-1 bg-[var(--bg-soft)] p-1 rounded-xl border border-[var(--line)] self-start">
          <button
            type="button"
            onClick={() => setViewTab('estoque')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap tabular-nums ${
              viewTab === 'estoque' ? 'bg-[var(--card)] text-[var(--accent)] shadow-xs' : 'text-[var(--text-soft)]'
            }`}
          >
            Itens em Estoque ({state.parts.length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab('giro')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              viewTab === 'giro' ? 'bg-[var(--card)] text-[var(--accent)] shadow-xs' : 'text-[var(--text-soft)]'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Giro de Estoque (90d)</span>
          </button>
        </div>

        {viewTab === 'estoque' && (
          <div className="flex flex-col sm:flex-row gap-2 flex-1 md:max-w-xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar SKU, modelo compatível ou gaveta..."
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] pl-9 pr-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-medium text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="Todas">Todas Categorias</option>
              <option value="Telas LCD/OLED">Telas LCD/OLED</option>
              <option value="Baterias Originais/OEM">Baterias Originais/OEM</option>
              <option value="Conectores FPC & Carga">Conectores FPC &amp; Carga</option>
              <option value="CIs SMD & PMICs">CIs SMD &amp; PMICs</option>
              <option value="Insumos de Solda">Insumos de Solda</option>
            </select>
          </div>
        )}
      </div>

      {viewTab === 'estoque' ? (
        <div className="rounded-2xl bg-[var(--card)] border border-[var(--line)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--bg-soft)] text-[11px] font-semibold text-[var(--muted)]">
                  <th className="py-3 px-4">Peça / Compatibilidade</th>
                  <th className="py-3 px-3">Gaveta</th>
                  <th className="py-3 px-3">Custo / Venda</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-center">Saldo &amp; Ajuste</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)] text-xs">
                {filtered.map((p) => {
                  const ratio = Math.min(100, Math.round((p.stock / Math.max(0.001, p.minStock * 2)) * 100));
                  const autoCurvePrice = precoVendaPeca(p.costPrice, state.cfg.margem, state.cfg.arred);
                  const isManualPrice =
                    p.costPrice > 0 && p.sellPrice > 0 && Math.abs(p.sellPrice - autoCurvePrice) >= 0.01;
                  const exp = getPartExpiryStatus(p.expiryDate);
                  const adjustStep =
                    p.fractionalConsumptionPerOs && p.fractionalConsumptionPerOs > 0
                      ? p.fractionalConsumptionPerOs
                      : 1;
                  return (
                    <tr key={p.id} className="hover:bg-[var(--bg-soft)]/60">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <Package className="w-4 h-4 text-[var(--accent)] shrink-0" />
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="font-bold text-[var(--text)]">{p.name}</p>
                              {p.fractionalConsumptionPerOs && p.fractionalConsumptionPerOs > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-semibold tabular-nums">
                                  −{formatStockQty(p.fractionalConsumptionPerOs, p.unit)}/OS
                                </span>
                              )}
                              {exp.status !== 'none' && (
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    exp.status === 'expired'
                                      ? 'bg-[var(--err-soft)] text-[var(--err)]'
                                      : exp.status === 'expiring30'
                                      ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                                      : 'bg-[var(--bg-soft)] text-[var(--text-soft)]'
                                  }`}
                                >
                                  <Calendar className="w-2.5 h-2.5" />
                                  <span>{exp.label}</span>
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--muted)] tabular-nums">
                              <span className="font-mono">{p.sku}</span> · {p.compatibility} · Mín:{' '}
                              {formatStockQty(p.minStock, p.unit)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[var(--text-soft)]">{p.location}</td>
                      <td className="py-3 px-3 tabular-nums">
                        <div className="text-[11px] text-[var(--muted)]">Custo: {formatBRL(p.costPrice)}</div>
                        <div className="font-bold text-[var(--text)] flex items-center gap-1">
                          <span>Venda: {formatBRL(p.sellPrice)}</span>
                          {isManualPrice && (
                            <span
                              title="Preço ajustado manualmente (preservado no recebimento de compras)"
                              className="px-1 py-0.2 rounded bg-[var(--bg-soft)] border border-[var(--line)] text-[9px] font-semibold text-[var(--muted)]"
                            >
                              Manual
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap ${statusBadge(
                            p.status
                          )}`}
                        >
                          {p.status}
                        </span>
                        <div className="w-24 h-1.5 bg-[var(--bg-soft)] rounded-full mt-1.5 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              p.stock === 0
                                ? 'bg-[var(--err)]'
                                : isLowStock(p)
                                ? 'bg-[var(--warn)]'
                                : 'bg-[var(--ok)]'
                            }`}
                            style={{ width: `${ratio}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => adjustPartStock(p.id, -adjustStep)}
                            title={`Subtrair ${formatStockQty(adjustStep, p.unit)}`}
                            className="w-7 h-7 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[var(--text)] flex items-center justify-center hover:bg-[var(--bg-soft)] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="min-w-12 text-center font-bold text-[var(--text)] tabular-nums">
                            {formatStockQty(p.stock, p.unit)}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustPartStock(p.id, adjustStep)}
                            title={`Somar ${formatStockQty(adjustStep, p.unit)}`}
                            className="w-7 h-7 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[var(--text)] flex items-center justify-center hover:bg-[var(--bg-soft)] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            title="Editar peça"
                            className="p-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[var(--text-soft)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {confirmDeleteId === p.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  deletePart(p.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 rounded-lg bg-[var(--err)] text-[10px] font-bold text-[var(--err-fg)] hover:brightness-110 cursor-pointer"
                              >
                                Excluir
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-1 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[10px] text-[var(--text-soft)] cursor-pointer"
                              >
                                Não
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(p.id)}
                              title="Excluir peça"
                              className="p-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[var(--err)] hover:bg-[var(--err-soft)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 px-4 text-center text-xs text-[var(--muted)]">
                      {state.parts.length === 0
                        ? 'Nenhuma peça cadastrada ainda. Clique em "Nova Peça" para iniciar seu estoque técnico.'
                        : 'Nenhuma peça encontrada com os filtros atuais.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Giro de Estoque (90 dias) */
        <div className="rounded-2xl bg-[var(--card)] border border-[var(--line)] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--text)]">Giro do Estoque (Últimos 90 dias)</h2>
              <p className="text-[11px] text-[var(--muted)]">
                Considera peças baixadas em OS Entregues e vendas não estornadas nos últimos 90 dias.
              </p>
            </div>
            <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--text-soft)]">
              Valor parado em custo:{' '}
              <strong className="text-[var(--text)] tabular-nums">
                {formatBRL(turnover90.totalStockCost)}
              </strong>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--bg-soft)] text-[11px] font-semibold text-[var(--muted)]">
                  <th className="py-2.5 px-3">Item</th>
                  <th className="py-2.5 px-3 text-right">Em estoque</th>
                  <th className="py-2.5 px-3 text-right">Mínimo</th>
                  <th className="py-2.5 px-3 text-right">Saíram (90d)</th>
                  <th className="py-2.5 px-3 text-right">Dura cerca de</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)] text-xs">
                {turnover90.rows.map(({ part, sold90d, estimatedDaysRemaining }) => (
                  <tr key={part.id} className="hover:bg-[var(--bg-soft)]/50">
                    <td className="py-2.5 px-3">
                      <span className="font-semibold text-[var(--text)]">{part.name}</span>
                      <span className="ml-2 text-[10px] font-mono text-[var(--muted)]">{part.sku}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-[var(--text)] tabular-nums">{part.stock}</td>
                    <td className="py-2.5 px-3 text-right text-[var(--muted)] tabular-nums">
                      {part.minStock || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[var(--accent)] tabular-nums">
                      {sold90d}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {estimatedDaysRemaining === null ? (
                        <span className="text-[var(--muted)]">sem saída</span>
                      ) : (
                        <span
                          className={`font-bold ${
                            estimatedDaysRemaining <= 15
                              ? 'text-[var(--err)]'
                              : estimatedDaysRemaining <= 30
                              ? 'text-[var(--warn)]'
                              : 'text-[var(--ok)]'
                          }`}
                        >
                          {estimatedDaysRemaining} dias
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {turnover90.rows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-[var(--muted)]">
                      Nenhum item no estoque.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Part Modal */}
      {showPartModal && (
        <div
          style={{ backgroundColor: 'var(--scrim)' }}
          className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-xs p-4"
          onClick={() => setShowPartModal(false)}
        >
          <form
            onSubmit={handleSavePart}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[var(--card)] p-6 shadow-xl border border-[var(--line)] space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text)]">
                {editingPartId ? 'Editar Peça / Insumo' : 'Cadastrar Peça / Insumo'}
              </h3>
              <button
                type="button"
                onClick={() => setShowPartModal(false)}
                className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[var(--bg-soft)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">SKU</label>
                <input
                  value={pSku}
                  onChange={(e) => setPSku(e.target.value)}
                  placeholder="IC-PMIC-99"
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-mono text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">Categoria</label>
                <select
                  value={pCat}
                  onChange={(e) => setPCat(e.target.value as PartItem['category'])}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-2 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                >
                  <option value="CIs SMD & PMICs">CIs SMD &amp; PMICs</option>
                  <option value="Telas LCD/OLED">Telas LCD/OLED</option>
                  <option value="Baterias Originais/OEM">Baterias Originais/OEM</option>
                  <option value="Conectores FPC & Carga">Conectores FPC &amp; Carga</option>
                  <option value="Insumos de Solda">Insumos de Solda</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Nome do Componente *
              </label>
              <input
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                  Compatibilidade
                </label>
                <input
                  value={pComp}
                  onChange={(e) => setPComp(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                  Gaveta / Local
                </label>
                <input
                  value={pLoc}
                  onChange={(e) => setPLoc(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Qtd</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={pStock}
                  onChange={(e) => setPStock(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Mín</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={pMin}
                  onChange={(e) => setPMin(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Custo R$</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={pCost}
                  onChange={(e) => handleCostChange(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Venda R$</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pSell}
                  onChange={(e) => setPSell(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)] tabular-nums"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Unidade</label>
                <select
                  value={pUnit}
                  onChange={(e) => setPUnit(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-2 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                >
                  <option value="un">un (unidade)</option>
                  <option value="g">g (gramas)</option>
                  <option value="ml">ml (mililitros)</option>
                  <option value="seringa">seringa</option>
                  <option value="rolo">rolo</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Validade</label>
                <input
                  type="date"
                  value={pExpiryDate}
                  onChange={(e) => setPExpiryDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-2 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label
                  className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1"
                  title="Quantidade descontada automaticamente do estoque a cada OS entregue"
                >
                  Consumo / OS
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={pFracConsumption}
                  onChange={(e) => setPFracConsumption(e.target.value)}
                  placeholder="0 (manual)"
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-2 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)] tabular-nums"
                />
              </div>
            </div>
            <p className="text-[11px] text-[var(--accent)] bg-[var(--accent-soft)] border border-[var(--line)] rounded-lg px-2.5 py-1.5 tabular-nums">
              Margem da curva ({state.cfg.margem.limite}):{' '}
              <strong>{margemPctPeca(parseFloat(pCost) || 0, state.cfg.margem).toFixed(1)}%</strong> ·
              Sugestão:{' '}
              <strong>
                {formatBRL(
                  precoVendaPeca(parseFloat(pCost) || 0, state.cfg.margem, state.cfg.arred)
                )}
              </strong>
              . Alterações manuais no preço são preservadas em futuras compras.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPartModal(false)}
                className="flex-1 rounded-xl border border-[var(--line)] bg-[var(--card)] py-2.5 text-xs font-semibold text-[var(--text-soft)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-[var(--accent)] py-2.5 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
              >
                Salvar Peça
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Batch Readjustment Modal (`reaj`) */}
      {showReadjustModal && (
        <div
          style={{ backgroundColor: 'var(--scrim)' }}
          className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-xs p-4"
          onClick={() => setShowReadjustModal(false)}
        >
          <form
            onSubmit={handleApplyReadjust}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[var(--card)] p-6 shadow-xl border border-[var(--line)] space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text)]">Reajuste de Preços em Lote</h3>
              <button
                type="button"
                onClick={() => setShowReadjustModal(false)}
                className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[var(--bg-soft)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-[var(--bg-soft)] p-1 rounded-xl border border-[var(--line)]">
              <button
                type="button"
                onClick={() => {
                  setReajMode('percent');
                  setReajConfirming(false);
                }}
                className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  reajMode === 'percent' ? 'bg-[var(--card)] text-[var(--accent)] shadow-xs' : 'text-[var(--text-soft)]'
                }`}
              >
                Reajuste %
              </button>
              <button
                type="button"
                onClick={() => {
                  setReajMode('curve');
                  setReajField('sellPrice');
                  setReajConfirming(false);
                }}
                className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  reajMode === 'curve' ? 'bg-[var(--card)] text-[var(--accent)] shadow-xs' : 'text-[var(--text-soft)]'
                }`}
              >
                Curva da Loja
              </button>
            </div>

            {reajMode === 'percent' ? (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                    Percentual (%, negativo reduz)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={reajPct}
                    onChange={(e) => {
                      setReajPct(e.target.value);
                      setReajConfirming(false);
                    }}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-bold text-[var(--text)] focus:outline-none focus:border-[var(--accent)] tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                    Aplicar em
                  </label>
                  <select
                    value={reajField}
                    onChange={(e) => {
                      setReajField(e.target.value as 'sellPrice' | 'costPrice');
                      setReajConfirming(false);
                    }}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                  >
                    <option value="sellPrice">Preço de venda</option>
                    <option value="costPrice">Custo</option>
                  </select>
                </div>
              </>
            ) : (
              <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/25 p-3 text-[11px] text-[var(--text)] leading-relaxed tabular-nums">
                Recalcula o <strong>Preço de Venda</strong> de todas as peças com custo &gt; R$ 0,00 usando a curva oficial da loja (limite {formatBRL(state.cfg.margem.limite)} · {state.cfg.margem.baixaMax}%→{state.cfg.margem.baixaMin}% / {state.cfg.margem.altaMax}%→{state.cfg.margem.altaMin}%).
              </div>
            )}

            {(reajMode === 'curve' || reajField === 'sellPrice') && (
              <label className="flex items-center gap-2 text-xs text-[var(--text-soft)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={reajRound}
                  onChange={(e) => setReajRound(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                <span className="tabular-nums">
                  Preservar arredondamento da loja (R$ {state.cfg.arred.baixo} / R$ {state.cfg.arred.alto})
                </span>
              </label>
            )}

            <p className="text-[11px] text-[var(--muted)]">
              Vale para todos os {state.parts.length} itens do estoque. Recomendado fazer backup antes.
            </p>

            {reajConfirming && (
              <div className="rounded-xl bg-[var(--warn-soft)] border border-[var(--warn)]/30 p-2.5 text-xs font-semibold text-[var(--warn)]">
                {reajMode === 'curve'
                  ? `Confirmar recálculo do Preço de Venda pela curva oficial em ${state.parts.length} itens?`
                  : `Confirmar reajuste de ${reajPct}% em ${state.parts.length} itens (${reajField === 'sellPrice' ? 'Preço de venda' : 'Custo'})?`}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (reajConfirming) setReajConfirming(false);
                  else setShowReadjustModal(false);
                }}
                className="flex-1 rounded-xl border border-[var(--line)] bg-[var(--card)] py-2.5 text-xs font-semibold text-[var(--text-soft)] cursor-pointer"
              >
                {reajConfirming ? 'Voltar' : 'Cancelar'}
              </button>
              <button
                type="submit"
                disabled={reajMode === 'percent' && (parseFloat(reajPct) || 0) === 0}
                className="flex-1 rounded-xl bg-[var(--accent)] py-2.5 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 disabled:opacity-40 cursor-pointer"
              >
                {reajConfirming ? 'Sim, Aplicar' : 'Revisar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Replenishment Purchase Order Modal (`cpForm(true)`) */}
      <PurchaseOrderModal
        isOpen={purchaseModalOpen}
        onClose={() => setPurchaseModalOpen(false)}
        initialItems={replenishItems}
        title="Pedido de Reposição de Estoque Mínimo"
        onCreated={(purchase) => {
          setToastMsg({
            text: `Pedido nº ${purchase.n} criado (A caminho) com ${purchase.itens.length} itens.`,
            action: 'suppliers',
          });
        }}
      />
    </div>
  );
};
