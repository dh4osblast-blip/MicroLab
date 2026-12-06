import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  Mail,
  MessageCircle,
  PackageCheck,
  Plus,
  ShoppingCart,
  Star,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { PurchaseItem, PurchaseRecord, Supplier } from '../types/lab';
import { formatBRL, useLabStore } from '../store/useLabStore';
import {
  calcPurchaseTotalAmount,
  formatDateBR,
  isLowStock,
} from '../utils/pricing';
import { PurchaseOrderModal } from '../components/PurchaseOrderModal';

export const SuppliersView: React.FC = () => {
  const { state, addSupplier, updateSupplier, deleteSupplier, receivePurchaseOrder } =
    useLabStore();
  const [tagFilter, setTagFilter] = useState<string>('Todos');
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [modalSupplierId, setModalSupplierId] = useState('');
  const [modalInitialItems, setModalInitialItems] = useState<PurchaseItem[] | undefined>(undefined);
  const [modalTitle, setModalTitle] = useState('Novo Pedido de Compra');
  const [confirmReceiveId, setConfirmReceiveId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [warnMsg, setWarnMsg] = useState('');

  // Add / Edit supplier modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [confirmDeleteSupId, setConfirmDeleteSupId] = useState<string | null>(null);
  const [supName, setSupName] = useState('');
  const [supTag, setSupTag] = useState<Supplier['categoryTag']>('Estoque Local');
  const [supSpecialty, setSupSpecialty] = useState('');
  const [supLeadTime, setSupLeadTime] = useState('24h–48h');
  const [supTerms, setSupTerms] = useState('PIX à vista');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');

  const filteredSuppliers = state.suppliers.filter(
    (s) => tagFilter === 'Todos' || s.categoryTag === tagFilter
  );

  const sortedPurchases = useMemo(
    () => [...state.compras].sort((a, b) => (Number(b.n) || 0) - (Number(a.n) || 0)),
    [state.compras]
  );

  const criticalParts = useMemo(
    () => state.parts.filter((p) => isLowStock(p)),
    [state.parts]
  );

  const showToast = (msg: string) => {
    setWarnMsg('');
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  };

  const handleOpenNewPurchase = (supId = '') => {
    setModalSupplierId(supId || state.suppliers[0]?.id || '');
    setModalInitialItems(undefined);
    setModalTitle('Novo Pedido de Compra');
    setPurchaseModalOpen(true);
  };

  const handleOpenReplenishment = () => {
    if (criticalParts.length === 0) {
      setWarnMsg('Nenhum item abaixo do estoque mínimo no momento.');
      setTimeout(() => setWarnMsg(''), 3500);
      return;
    }
    setModalSupplierId(state.suppliers[0]?.id || '');
    setModalInitialItems(
      criticalParts.map((p) => ({
        p: p.id,
        d: p.name,
        q: Math.max((p.minStock || 0) - (p.stock || 0), 1),
        v: Number(p.costPrice) || 0,
      }))
    );
    setModalTitle('Pedido de Reposição Automática (Estoque Mínimo)');
    setPurchaseModalOpen(true);
  };

  const openAddSupplierModal = () => {
    setEditingSupplier(null);
    setSupName('');
    setSupTag('Estoque Local');
    setSupSpecialty('');
    setSupLeadTime('24h–48h');
    setSupTerms('PIX à vista');
    setSupPhone('');
    setSupEmail('');
    setShowAddModal(true);
  };

  const openEditSupplierModal = (sup: Supplier) => {
    setEditingSupplier(sup);
    setSupName(sup.name);
    setSupTag(sup.categoryTag);
    setSupSpecialty(sup.specialty || '');
    setSupLeadTime(sup.leadTime || 'A combinar');
    setSupTerms(sup.paymentTerms || 'PIX');
    setSupPhone(sup.phone || '');
    setSupEmail(sup.email || '');
    setShowAddModal(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    const payload = {
      name: supName.trim(),
      categoryTag: supTag,
      specialty: supSpecialty.trim() || 'Peças e componentes técnicos',
      leadTime: supLeadTime.trim() || 'A combinar',
      paymentTerms: supTerms.trim() || 'PIX',
      phone: supPhone.replace(/\D/g, ''),
      email: supEmail.trim() || '',
    };
    if (editingSupplier) {
      updateSupplier(editingSupplier.id, payload);
      showToast('Fornecedor atualizado com sucesso!');
    } else {
      addSupplier(payload);
      showToast('Fornecedor cadastrado com sucesso!');
    }
    setShowAddModal(false);
    setEditingSupplier(null);
    setSupName('');
    setSupSpecialty('');
    setSupPhone('');
    setSupEmail('');
  };

  const resolveSupplier = (fornKey: string): Supplier | undefined =>
    state.suppliers.find((s) => s.id === fornKey || s.name === fornKey);

  const buildPurchaseShareText = (purchase: PurchaseRecord): string => {
    const lines = purchase.itens.map(
      (it) => `${it.q}x ${it.d} - ${formatBRL(it.q * it.v)}`
    );
    const total = calcPurchaseTotalAmount(purchase);
    return [
      `MicroLab · Pedido de compra nº ${purchase.n}`,
      ...lines,
      ...(purchase.frete > 0 ? [`Frete: ${formatBRL(purchase.frete)}`] : []),
      `Total: ${formatBRL(total)}`,
      `WhatsApp (71) 99129-3552 · @microlabssa`,
    ].join('\n');
  };

  const handleCopyPurchase = async (purchase: PurchaseRecord) => {
    const txt = buildPurchaseShareText(purchase);
    try {
      await navigator.clipboard.writeText(txt);
    } catch {
      // Ignore clipboard permission errors
    }
    setCopiedId(purchase.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatWaUrl = (phone: string | undefined, text: string) => {
    const digits = (phone || '').replace(/\D/g, '');
    const waDigits =
      digits.length >= 8 && digits.length <= 11 ? `55${digits}` : digits;
    return waDigits
      ? `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[var(--text)]">
            Fornecedores &amp; Pedidos de Compra
          </h1>
          <p className="text-xs text-[var(--muted)]">
            Gestão de compras (`A caminho` / `Recebido`), custo médio ponderado com rateio de frete e envio ao fornecedor
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenReplenishment}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--warn-soft)] cursor-pointer whitespace-nowrap"
          >
            <ShoppingCart className="w-4 h-4 text-[var(--warn)]" />
            <span className="tabular-nums">Reposição ({criticalParts.length})</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenNewPurchase()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] cursor-pointer whitespace-nowrap"
          >
            <PackageCheck className="w-4 h-4 text-[var(--accent)]" />
            <span>Novo Pedido de Compra</span>
          </button>
          <button
            type="button"
            onClick={openAddSupplierModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Cadastrar Fornecedor</span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="rounded-xl bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-4 py-2.5 text-xs font-semibold text-[var(--ok)] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {warnMsg && (
        <div className="rounded-xl bg-[var(--warn-soft)] border border-[var(--warn)]/30 px-4 py-2.5 text-xs font-semibold text-[var(--warn)]">
          {warnMsg}
        </div>
      )}

      {/* Pedidos de Compra (`compras`) */}
      <div className="rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
            <Truck className="w-4 h-4 text-[var(--accent)]" />
            <span className="tabular-nums">Pedidos de Compra ({sortedPurchases.length})</span>
          </h2>
          <span className="text-[11px] text-[var(--muted)]">
            Ao receber, o frete é rateado por valor, o custo médio ponderado é recalculado e o caixa é debitado em Peças.
          </span>
        </div>

        <div className="space-y-3">
          {sortedPurchases.map((purchase) => {
            const sup = resolveSupplier(purchase.forn);
            const supName = sup?.name || purchase.forn || 'Fornecedor';
            const total = calcPurchaseTotalAmount(purchase);
            const shareText = buildPurchaseShareText(purchase);
            const emailSubject = `MicroLab · Pedido de compra nº ${purchase.n}`;

            return (
              <div
                key={purchase.id}
                className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-4 space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[var(--accent)] tabular-nums">
                      Pedido nº {purchase.n}
                    </span>
                    <span className="text-xs font-bold text-[var(--text)]">{supName}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        purchase.st === 'Recebido'
                          ? 'bg-[var(--ok-soft)] text-[var(--ok)]'
                          : 'bg-[var(--warn-soft)] text-[var(--warn)]'
                      }`}
                    >
                      {purchase.st}
                    </span>
                    <span className="text-[11px] text-[var(--muted)]">
                      Criado em {formatDateBR(purchase.data)}
                      {purchase.recebido ? ` · Recebido em ${formatDateBR(purchase.recebido)}` : ''}
                    </span>
                  </div>

                  <div className="text-sm font-bold text-[var(--text)] tabular-nums">
                    {formatBRL(total)}
                    {purchase.frete > 0 && (
                      <span className="ml-1.5 text-[10px] font-normal text-[var(--muted)]">
                        (frete {formatBRL(purchase.frete)})
                      </span>
                    )}
                  </div>
                </div>

                {/* Items summary */}
                <div className="flex flex-wrap gap-1.5">
                  {purchase.itens.map((it, idx) => (
                    <span
                      key={idx}
                      className="rounded-lg bg-[var(--card)] border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--text-soft)] tabular-nums"
                    >
                      <strong className="text-[var(--text)]">{it.q}x</strong> {it.d} ({formatBRL(it.v)})
                    </span>
                  ))}
                </div>

                {/* Actions: WhatsApp / Email / Copiar / Receber (`recC`) */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--line)]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <a
                      href={formatWaUrl(sup?.phone, shareText)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--ok-soft)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ok)] hover:brightness-95"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                    <a
                      href={`mailto:${encodeURIComponent(sup?.email || '')}?subject=${encodeURIComponent(
                        emailSubject
                      )}&body=${encodeURIComponent(shareText)}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--card)] border border-[var(--line)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text)] hover:bg-[var(--accent-soft)]"
                    >
                      <Mail className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>E-mail</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopyPurchase(purchase)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--card)] border border-[var(--line)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-soft)] hover:bg-[var(--bg-soft)] cursor-pointer"
                    >
                      {copiedId === purchase.id ? (
                        <Check className="w-3.5 h-3.5 text-[var(--ok)]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === purchase.id ? 'Copiado!' : 'Copiar'}</span>
                    </button>
                  </div>

                  {purchase.st === 'A caminho' && (
                    <div className="flex items-center gap-1.5">
                      {confirmReceiveId === purchase.id ? (
                        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[var(--warn-soft)] border border-[var(--warn)]/30 px-2.5 py-1">
                          <span className="text-[11px] font-semibold text-[var(--warn)]">
                            Atualizar estoque + custo médio e lançar saída?
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const res = receivePurchaseOrder(purchase.id);
                              setConfirmReceiveId(null);
                              if (res.ok) {
                                showToast(
                                  `Pedido nº ${purchase.n} recebido! Estoque, custo médio e caixa atualizados.`
                                );
                              }
                            }}
                            className="rounded-md bg-[var(--ok)] px-2.5 py-1 text-[11px] font-bold text-[var(--ok-fg)] hover:brightness-110 cursor-pointer"
                          >
                            Sim, Receber
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmReceiveId(null)}
                            className="rounded-md border border-[var(--line)] bg-[var(--card)] px-2 py-1 text-[11px] text-[var(--text-soft)] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmReceiveId(purchase.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ok)] px-3 py-1.5 text-[11px] font-bold text-[var(--ok-fg)] hover:brightness-110 cursor-pointer"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          <span>Receber Pedido</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {sortedPurchases.length === 0 && (
            <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--bg-soft)] p-6 text-center text-xs text-[var(--muted)]">
              Nenhum pedido de compra registrado ainda. Use <strong>Novo Pedido de Compra</strong> ou <strong>Reposição</strong> acima.
            </div>
          )}
        </div>
      </div>

      {/* Category Filter for Suppliers */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          ['Todos', 'Importação Direta', 'Estoque Local', 'Subdistribuidor', 'Consumíveis Lab'] as const
        ).map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setTagFilter(tag)}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              tagFilter === tag
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'bg-[var(--card)] border border-[var(--line)] text-[var(--text-soft)]'
            }`}
          >
            {tag}
          </button>
        ))}
      </div>

      {/* Suppliers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredSuppliers.map((sup) => (
          <div
            key={sup.id}
            className="rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/25 font-bold text-sm flex items-center justify-center shrink-0">
                    {sup.initials}
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[var(--text)]">{sup.name}</h2>
                    <span className="text-[11px] text-[var(--accent)] font-semibold">{sup.categoryTag}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--warn)] bg-[var(--warn-soft)] px-2 py-1 rounded-lg tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    {sup.rating}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditSupplierModal(sup)}
                    title="Editar fornecedor"
                    aria-label={`Editar ${sup.name}`}
                    className="p-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--text-soft)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDeleteSupId((prev) => (prev === sup.id ? null : sup.id))
                    }
                    title="Excluir fornecedor"
                    aria-label={`Excluir ${sup.name}`}
                    className="p-1.5 rounded-lg border border-[var(--err)]/30 bg-[var(--err-soft)] text-[var(--err)] hover:brightness-95 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {confirmDeleteSupId === sup.id && (
                <div className="rounded-xl bg-[var(--err-soft)] border border-[var(--err)]/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[var(--err)]">
                    Remover este fornecedor?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        deleteSupplier(sup.id);
                        setConfirmDeleteSupId(null);
                        showToast(`Fornecedor "${sup.name}" excluído.`);
                      }}
                      className="rounded-lg bg-[var(--err)] px-2.5 py-1 text-[11px] font-bold text-[var(--err-fg)] hover:brightness-110 cursor-pointer"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSupId(null)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-soft)] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              <p className="text-xs text-[var(--text-soft)]">{sup.specialty}</p>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--line)] text-[11px]">
                <div>
                  <span className="text-[var(--muted)] block">Prazo SLA</span>
                  <strong className="text-[var(--text)]">{sup.leadTime}</strong>
                </div>
                <div>
                  <span className="text-[var(--muted)] block">Condição</span>
                  <strong className="text-[var(--text)]">{sup.paymentTerms}</strong>
                </div>
                <div>
                  <span className="text-[var(--muted)] block">Taxa RMA</span>
                  <strong className="text-[var(--ok)] tabular-nums">
                    {sup.rmaRate} ({sup.rmaStatus})
                  </strong>
                </div>
              </div>
              {sup.email && (
                <p className="text-[11px] text-[var(--muted)]">E-mail: {sup.email}</p>
              )}
            </div>

            <div className="flex items-center gap-2 pt-2">
              {sup.phone ? (
                <a
                  href={formatWaUrl(
                    sup.phone,
                    `Olá ${sup.name}, gostaria de consultar disponibilidade de peças para MicroLab.`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] py-2 text-xs font-semibold text-[var(--ok)] hover:bg-[var(--ok-soft)]"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp</span>
                </a>
              ) : (
                <span className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] py-2 text-xs font-medium text-[var(--muted)]">
                  Sem WhatsApp
                </span>
              )}
              <button
                type="button"
                onClick={() => handleOpenNewPurchase(sup.id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] py-2 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>Novo Pedido</span>
              </button>
            </div>
          </div>
        ))}
        {filteredSuppliers.length === 0 && (
          <div className="col-span-full rounded-2xl bg-[var(--card)] p-10 border border-[var(--line)] text-center text-xs text-[var(--muted)]">
            {state.suppliers.length === 0
              ? 'Nenhum fornecedor cadastrado ainda. Clique em "Cadastrar Fornecedor" para adicionar seu primeiro parceiro.'
              : 'Nenhum fornecedor encontrado nesta categoria.'}
          </div>
        )}
      </div>

      {/* Add / Edit Supplier Modal */}
      {showAddModal && (
        <div
          data-modal-open="true"
          style={{ backgroundColor: 'var(--scrim)' }}
          className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-xs p-4"
          onClick={() => {
            setShowAddModal(false);
            setEditingSupplier(null);
          }}
        >
          <form
            onSubmit={handleSaveSupplier}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[var(--card)] p-6 shadow-xl border border-[var(--line)] space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text)]">
                {editingSupplier ? 'Editar Fornecedor' : 'Cadastrar Fornecedor'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setEditingSupplier(null);
                }}
                className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[var(--bg-soft)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Nome / Empresa *
              </label>
              <input
                required
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="Ex: Distribuidora SMD Salvador"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                  Categoria
                </label>
                <select
                  value={supTag}
                  onChange={(e) => setSupTag(e.target.value as Supplier['categoryTag'])}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                >
                  <option value="Estoque Local">Estoque Local</option>
                  <option value="Subdistribuidor">Subdistribuidor</option>
                  <option value="Importação Direta">Importação Direta</option>
                  <option value="Consumíveis Lab">Consumíveis Lab</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                  WhatsApp
                </label>
                <input
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  placeholder="(71) 99999-0000"
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">E-mail</label>
              <input
                type="email"
                value={supEmail}
                onChange={(e) => setSupEmail(e.target.value)}
                placeholder="pedidos@fornecedor.com"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Especialidade
              </label>
              <input
                value={supSpecialty}
                onChange={(e) => setSupSpecialty(e.target.value)}
                placeholder="Ex: Telas OLED, CIs PMIC, insumos BGA..."
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                  Prazo SLA
                </label>
                <input
                  value={supLeadTime}
                  onChange={(e) => setSupLeadTime(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                  Condição Pagamento
                </label>
                <input
                  value={supTerms}
                  onChange={(e) => setSupTerms(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  setEditingSupplier(null);
                }}
                className="flex-1 rounded-xl border border-[var(--line)] bg-[var(--card)] py-2.5 text-xs font-semibold text-[var(--text-soft)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-[var(--accent)] py-2.5 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
              >
                {editingSupplier ? 'Atualizar Fornecedor' : 'Salvar Fornecedor'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Purchase Order Modal (`cpForm`) */}
      <PurchaseOrderModal
        isOpen={purchaseModalOpen}
        onClose={() => setPurchaseModalOpen(false)}
        initialSupplierId={modalSupplierId}
        initialItems={modalInitialItems}
        title={modalTitle}
        onCreated={(purchase) =>
          showToast(
            `Pedido de compra nº ${purchase.n} registrado como "A caminho".`
          )
        }
      />
    </div>
  );
};
