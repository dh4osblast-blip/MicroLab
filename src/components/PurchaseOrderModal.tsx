import React, { useEffect, useState } from 'react';
import { Calendar, PackageCheck, Plus, Trash2, X } from 'lucide-react';
import { PurchaseItem, PurchaseRecord } from '../types/lab';
import { formatBRL, useLabStore } from '../store/useLabStore';
import { addDiasIso, roundStockQty, todayIsoLocal } from '../utils/pricing';

interface PurchaseOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSupplierId?: string;
  initialItems?: PurchaseItem[];
  title?: string;
  onCreated?: (purchase: PurchaseRecord) => void;
}

export const PurchaseOrderModal: React.FC<PurchaseOrderModalProps> = ({
  isOpen,
  onClose,
  initialSupplierId = '',
  initialItems,
  title = 'Novo Pedido de Compra',
  onCreated,
}) => {
  const { state, createPurchaseOrder } = useLabStore();
  const [supplierKey, setSupplierKey] = useState(initialSupplierId);
  const [customSupplierName, setCustomSupplierName] = useState('');
  const [frete, setFrete] = useState('0');
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [schedulePayable, setSchedulePayable] = useState(false);
  const [payableDueDate, setPayableDueDate] = useState(() => addDiasIso(todayIsoLocal(), 30));
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSupplierKey(initialSupplierId || state.suppliers[0]?.id || '');
    setCustomSupplierName('');
    setFrete('0');
    setSchedulePayable(false);
    setPayableDueDate(addDiasIso(todayIsoLocal(), 30));
    setErrorMsg('');
    setItems(
      initialItems && initialItems.length > 0
        ? initialItems.map((x) => ({ ...x }))
        : [{ p: undefined, d: '', q: 1, v: 0 }]
    );
  }, [isOpen, initialSupplierId, initialItems, state.suppliers]);

  if (!isOpen) return null;

  const subtotal = items.reduce((s, it) => s + (Number(it.q) || 0) * (Number(it.v) || 0), 0);
  const freteNum = Math.max(0, parseFloat(frete) || 0);
  const total = Math.round((subtotal + freteNum) * 100) / 100;

  const handleSelectPart = (idx: number, partId: string) => {
    const part = state.parts.find((p) => p.id === partId);
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        if (!part) return { ...it, p: undefined };
        return {
          ...it,
          p: part.id,
          d: part.name,
          v: Number(part.costPrice) || 0,
        };
      })
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const forn =
      state.suppliers.length > 0
        ? supplierKey.trim()
        : customSupplierName.trim() || 'Fornecedor Avulso';
    if (!forn) {
      setErrorMsg('Selecione um fornecedor para o pedido.');
      return;
    }
    const validItems = items.filter((it) => it.d.trim() && (Number(it.q) || 0) > 0);
    if (validItems.length === 0) {
      setErrorMsg('Adicione ao menos um item válido ao pedido.');
      return;
    }
    const created = createPurchaseOrder({
      forn,
      frete: freteNum,
      itens: validItems,
      payableDueDate: schedulePayable && payableDueDate ? payableDueDate : undefined,
    });
    onCreated?.(created);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-xs p-4 overflow-y-auto"
      style={{ backgroundColor: 'var(--scrim)' }}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-[var(--card)] p-6 shadow-xl border border-[var(--line)] space-y-4 my-auto"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PackageCheck className="w-5 h-5 text-[var(--accent)]" />
            <h3 className="text-base font-bold text-[var(--text)]">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[var(--bg-soft)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-[var(--err-soft)] border border-[var(--err)]/35 px-3 py-2 text-xs font-semibold text-[var(--err)]">
            {errorMsg}
          </div>
        )}

        <div>
          <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
            Fornecedor *
          </label>
          {state.suppliers.length > 0 ? (
            <select
              required
              value={supplierKey}
              onChange={(e) => setSupplierKey(e.target.value)}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="">Selecione um fornecedor...</option>
              {state.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.categoryTag})
                </option>
              ))}
            </select>
          ) : (
            <input
              required
              value={customSupplierName}
              onChange={(e) => setCustomSupplierName(e.target.value)}
              placeholder="Nome do fornecedor (cadastre em Fornecedores para salvar contato)"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
            />
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[var(--text)]">Itens do Pedido</span>
            <button
              type="button"
              onClick={() => setItems((prev) => [...prev, { p: undefined, d: '', q: 1, v: 0 }])}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft-hover)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar item</span>
            </button>
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {items.map((it, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
              >
                <select
                  value={it.p || ''}
                  onChange={(e) => handleSelectPart(idx, e.target.value)}
                  className="sm:col-span-4 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1.5 text-[11px] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                >
                  <option value="">Item avulso (sem vínculo)</option>
                  {state.parts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} · {p.name} (est.: {p.stock})
                    </option>
                  ))}
                </select>
                <input
                  value={it.d}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, d: e.target.value } : row))
                    )
                  }
                  placeholder="Descrição do item..."
                  className="sm:col-span-4 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="number"
                  min="0.001"
                  step="any"
                  value={it.q}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) =>
                        i === idx
                          ? { ...row, q: roundStockQty(Math.max(0.001, parseFloat(e.target.value) || 0)) }
                          : row
                      )
                    )
                  }
                  title="Quantidade"
                  className="sm:col-span-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1.5 text-xs text-[var(--text)] text-center tabular-nums focus:outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={it.v}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, v: Math.max(0, parseFloat(e.target.value) || 0) } : row
                      )
                    )
                  }
                  title="Custo unitário (R$)"
                  placeholder="Custo"
                  className="sm:col-span-2 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1.5 text-xs text-[var(--text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  title="Remover item"
                  className="sm:col-span-1 p-1.5 rounded-lg text-[var(--err)] hover:bg-[var(--err-soft)] flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end pt-1">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
              Frete da Compra (R$, rateado no recebimento)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={frete}
              onChange={(e) => setFrete(e.target.value)}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] font-bold tabular-nums focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] px-3.5 py-2 flex items-center justify-between">
            <span className="text-xs text-[var(--muted)]">Total do Pedido</span>
            <strong className="text-base text-[var(--text)] tabular-nums">{formatBRL(total)}</strong>
          </div>
        </div>

        <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-3 space-y-2">
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text)] cursor-pointer">
            <input
              type="checkbox"
              checked={schedulePayable}
              onChange={(e) => setSchedulePayable(e.target.checked)}
              className="rounded border-[var(--line)] accent-[var(--accent)]"
            />
            <Calendar className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Agendar em Contas a Pagar (compra a prazo / boleto / fatura)</span>
          </label>
          {schedulePayable && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center pl-5">
              <div>
                <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-0.5">
                  Data de vencimento *
                </label>
                <input
                  type="date"
                  required={schedulePayable}
                  value={payableDueDate}
                  onChange={(e) => setPayableDueDate(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <p className="text-[10.5px] text-[var(--text-soft)]">
                Ao receber o pedido, apenas o estoque será atualizado. A saída no caixa ocorrerá na baixa da conta a pagar (sem dupla contagem).
              </p>
            </div>
          )}
        </div>

        <p className="text-[11px] text-[var(--muted)]">
          O pedido é salvo com status <strong>A caminho</strong>. Ao confirmar <strong>Receber</strong>, o estoque é atualizado com custo médio ponderado (incluindo rateio do frete){schedulePayable ? ' e o financeiro segue pelo vencimento agendado.' : ' e a saída é lançada na categoria Peças.'}
        </p>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-[var(--line)] bg-[var(--card)] py-2.5 text-xs font-semibold text-[var(--text-soft)] hover:bg-[var(--bg-soft)] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="flex-1 rounded-xl bg-[var(--accent)] py-2.5 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
          >
            Salvar Pedido de Compra
          </button>
        </div>
      </form>
    </div>
  );
};
