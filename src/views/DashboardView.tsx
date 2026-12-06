import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Cake,
  Calendar,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Cpu,
  DollarSign,
  Laptop,
  MessageCircle,
  PackageCheck,
  PackageSearch,
  Plus,
  Printer,
  QrCode,
  ShoppingCart,
  Sliders,
  Smartphone,
  Tablet,
  Watch,
  Zap,
} from 'lucide-react';
import { RouteId, ServiceOrder } from '../types/lab';
import { formatBRL, useLabStore } from '../store/useLabStore';
import {
  calcOrderTotalAmount,
  calcPendingPayablesSummary,
  diasAteIso,
  formatDateBR,
  formatStockQty,
  getPartExpiryStatus,
  todayIsoLocal,
} from '../utils/pricing';

interface DashboardViewProps {
  onNavigate: (route: RouteId) => void;
  onSelectOrder: (orderId: number) => void;
  onOpenPix: (amount?: number, desc?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onSelectOrder,
  onOpenPix,
}) => {
  const { state, currentUser, canAccessRoute, markOrderPartArrived } = useLabStore();
  const [filterTab, setFilterTab] = useState<'Todas' | 'Bancada' | 'Aguardando' | 'Prontas'>('Todas');
  const [confirmPartOrderId, setConfirmPartOrderId] = useState<number | null>(null);
  const [activeAlertTab, setActiveAlertTab] = useState<
    'birthdays' | 'receivables' | 'agenda' | 'payables' | 'expiry'
  >('agenda');
  const [alertsExpanded, setAlertsExpanded] = useState(false);
  const canSeeFinancialSummary = canAccessRoute('fluxo-de-caixa');

  const todayIso = todayIsoLocal();
  const todayMmDd = todayIso.slice(5, 10);

  const todayBirthdays = canAccessRoute('clientes')
    ? state.clients.filter((c) => Boolean(c.nasc && c.nasc.slice(5, 10) === todayMmDd))
    : [];

  const dueReceivableOrders = canAccessRoute('ordens-de-servico')
    ? state.orders
        .map((o) => {
          const total = calcOrderTotalAmount(o);
          const saldo = Math.round((total - (o.paidAmount || 0)) * 100) / 100;
          const isDueOrOverdue =
            ['Pronto', 'Pronto Retirada', 'Entregue'].includes(o.status) ||
            Boolean(o.isDiagOnly) ||
            (Boolean(o.expectedDeliveryDate) && (o.expectedDeliveryDate as string) <= todayIso);
          return { order: o, saldo, isDueOrOverdue };
        })
        .filter((x) => x.order.status !== 'Cancelado' && x.saldo > 0.004 && x.isDueOrOverdue)
        .sort((a, b) =>
          String(a.order.expectedDeliveryDate || a.order.createdDate || '').localeCompare(
            String(b.order.expectedDeliveryDate || b.order.createdDate || '')
          )
        )
    : [];
  const dueReceivablesTotal = dueReceivableOrders.reduce((s, x) => s + x.saldo, 0);

  const todayCapacity = state.scheduleDays.find((d) => d.isToday);
  const todayUsed = todayCapacity ? todayCapacity.items.reduce((sum, i) => sum + i.hours, 0) : 0;
  const todayTotal = todayCapacity ? todayCapacity.capacityHours : 4;
  const occPct = Math.round((todayUsed / Math.max(1, todayTotal)) * 100);

  const todayPromisedOrders = (() => {
    if (!canAccessRoute('ordens-de-servico') && !canAccessRoute('agenda-de-bancada')) return [];
    const seen = new Set<number>();
    const list: { order: ServiceOrder; reason: string }[] = [];
    state.orders.forEach((o) => {
      if (o.status === 'Entregue' || o.status === 'Cancelado') return;
      if (o.expectedDeliveryDate === todayIso) {
        seen.add(o.id);
        list.push({ order: o, reason: 'Entrega prometida hoje' });
      }
    });
    (todayCapacity?.items || []).forEach((item) => {
      if (!item.orderId || seen.has(item.orderId)) return;
      const ord = state.orders.find((o) => o.id === item.orderId);
      if (ord && ord.status !== 'Entregue' && ord.status !== 'Cancelado') {
        seen.add(ord.id);
        list.push({ order: ord, reason: 'Alocada na Agenda de hoje' });
      }
    });
    return list;
  })();

  const payablesSummary = canSeeFinancialSummary
    ? calcPendingPayablesSummary(state.contasPagar, state.transactions, todayIso)
    : { saldoComprometido: 0, overdueBills: [], dueTodayBills: [], pendingBills: [] };
  const duePayableBills = [...payablesSummary.overdueBills, ...payablesSummary.dueTodayBills];
  const duePayablesTotal = duePayableBills.reduce((s, b) => s + (Number(b.valor) || 0), 0);

  const expiringParts = canAccessRoute('produtos-e-pecas')
    ? state.parts
        .map((part) => ({ part, exp: getPartExpiryStatus(part.expiryDate, todayIso) }))
        .filter((x) => x.exp.status === 'expired' || x.exp.status === 'expiring30')
        .sort((a, b) => (a.exp.daysRemaining ?? 999) - (b.exp.daysRemaining ?? 999))
    : [];

  const totalDayAlerts =
    todayBirthdays.length +
    dueReceivableOrders.length +
    todayPromisedOrders.length +
    duePayableBills.length +
    expiringParts.length;

  const pendingPartsAlertOrders = canAccessRoute('ordens-de-servico')
    ? state.orders
        .filter(
          (o) =>
            Boolean(o.pedPrev) &&
            !o.pedChegou &&
            o.status !== 'Entregue' &&
            o.status !== 'Cancelado' &&
            (o.pedPrev as string) <= todayIso
        )
        .sort((a, b) => String(a.pedPrev).localeCompare(String(b.pedPrev)))
    : [];
  const hasOverdueParts = pendingPartsAlertOrders.some((o) => (o.pedPrev as string) < todayIso);

  const activeOrders = state.orders.filter(
    (o) => o.status !== 'Entregue' && o.status !== 'Cancelado'
  );
  const readyOrders = state.orders.filter(
    (o) => o.status === 'Pronto' || o.status === 'Pronto Retirada'
  );
  const smdOrders = state.orders.filter(
    (o) => o.status === 'Em reparo' || o.status === 'Em Reparo SMD'
  );
  const lowStockCount = state.parts.filter(
    (p) => p.status === 'Esgotado' || p.status === 'Alerta Reposição'
  ).length;

  const filteredOrders = state.orders.filter((order) => {
    if (filterTab === 'Bancada') {
      return ['Em reparo', 'Em Reparo SMD', 'Em Triagem'].includes(order.status);
    }
    if (filterTab === 'Aguardando') {
      return ['Orçamento', 'Aprovado', 'Aprovado / Fila', 'Aguardando Peça'].includes(order.status);
    }
    if (filterTab === 'Prontas') {
      return order.status === 'Pronto' || order.status === 'Pronto Retirada';
    }
    return true;
  });

  const getDeviceIcon = (type: ServiceOrder['deviceType']) => {
    if (type === 'laptop') return Laptop;
    if (type === 'tablet') return Tablet;
    if (type === 'watch') return Watch;
    return Smartphone;
  };

  const getStatusBadgeStyle = (status: ServiceOrder['status']) => {
    switch (status) {
      case 'Em reparo':
      case 'Em Reparo SMD':
        return 'bg-[var(--accent-soft)] text-[var(--accent)]';
      case 'Aguardando Peça':
        return 'bg-[var(--warn-soft)] text-[var(--warn)]';
      case 'Aprovado':
      case 'Aprovado / Fila':
        return 'bg-[var(--accent-soft)] text-[var(--accent)]';
      case 'Pronto':
      case 'Pronto Retirada':
        return 'bg-[var(--ok-soft)] text-[var(--ok)]';
      case 'Cancelado':
        return 'bg-[var(--err-soft)] text-[var(--err)]';
      case 'Entregue':
        return 'bg-[var(--bg-soft)] text-[var(--muted)] border border-[var(--line)]';
      default:
        return 'bg-[var(--bg-soft)] text-[var(--text-soft)]';
    }
  };

  const allQuickActions: {
    route: RouteId;
    label: string;
    sub: string;
    icon: React.FC<{ className?: string }>;
    action: () => void;
  }[] = [
    { route: 'nova-os', label: 'Nova OS', sub: 'Check-in rápido', icon: Plus, action: () => onNavigate('nova-os') },
    { route: 'pdv-rapido', label: 'PDV Rápido', sub: 'Venda & Balcão', icon: ShoppingCart, action: () => onNavigate('pdv-rapido') },
    { route: 'agenda-de-bancada', label: 'Agenda Bancada', sub: `${todayUsed.toFixed(1)}h / ${todayTotal.toFixed(1)}h`, icon: Calendar, action: () => onNavigate('agenda-de-bancada') },
    { route: 'fonte', label: 'Fonte ZK-SK150C', sub: 'Telemetria DC', icon: Zap, action: () => onNavigate('fonte') },
    { route: 'simulador-orcamento', label: 'Simular Preço', sub: 'Orçamento rápido', icon: Sliders, action: () => onNavigate('simulador-orcamento') },
    { route: 'gerador-pix', label: 'Gerar PIX', sub: 'Inter Dinâmico', icon: QrCode, action: () => onOpenPix(0, 'Cobrança Bancada') },
  ];
  const quickActions = allQuickActions.filter((qa) => canAccessRoute(qa.route));

  const displayName = currentUser?.nome || state.labProfile.technicianName;
  const displayRole = currentUser?.nivel || state.labProfile.role;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section
        className="rounded-2xl bg-[var(--card)] border border-[var(--line)] text-[var(--text)] p-5 sm:p-6 shadow-xs"
        style={{
          backgroundImage:
            'linear-gradient(135deg, var(--card) 0%, var(--bg-soft) 60%, var(--accent-soft) 100%)',
        }}
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-[var(--accent)] font-semibold">
              <Cpu className="w-4 h-4" />
              <span>Laboratório MicroLab OS · {displayRole}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text)]">
              Bom trabalho, {displayName}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-soft)] max-w-2xl">
              {activeOrders.length} ordens em andamento · {readyOrders.length} prontas para retirada · Ocupação da bancada hoje em{' '}
              <span className="font-semibold text-[var(--text)] tabular-nums">{occPct}%</span>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {canAccessRoute('nova-os') && (
              <button
                type="button"
                onClick={() => onNavigate('nova-os')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] px-4 py-2.5 text-xs font-bold hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Abrir Check-in / OS</span>
              </button>
            )}
            {canAccessRoute('fonte') && (
              <button
                type="button"
                onClick={() => onNavigate('fonte')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] text-[var(--text)] px-4 py-2.5 text-xs font-semibold hover:border-[var(--accent)]/40 hover:bg-[var(--accent-soft)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Zap className="w-4 h-4 text-[#06B6D4]" />
                <span>Painel Fonte ZK</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Faixa Discreta "Alertas do Dia" (v1.4 Buck) */}
      <section className="rounded-2xl bg-[var(--card)] border border-[var(--line)] px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--text)]">
            <Bell className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Alertas do Dia</span>
            <span className="text-[11px] font-medium text-[var(--muted)]">
              · {formatDateBR(todayIso)} ·{' '}
              <span className="tabular-nums">
                {totalDayAlerts} {totalDayAlerts === 1 ? 'gatilho' : 'gatilhos'}
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {canAccessRoute('agenda-de-bancada') || canAccessRoute('ordens-de-servico') ? (
              <button
                type="button"
                onClick={() => {
                  setActiveAlertTab('agenda');
                  setAlertsExpanded((prev) => (activeAlertTab === 'agenda' ? !prev : true));
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  alertsExpanded && activeAlertTab === 'agenda'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : todayPromisedOrders.length > 0
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent-soft-hover)]'
                    : 'bg-[var(--bg-soft)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span className="tabular-nums">Agenda hoje ({todayPromisedOrders.length})</span>
              </button>
            ) : null}

            {canAccessRoute('ordens-de-servico') && (
              <button
                type="button"
                onClick={() => {
                  setActiveAlertTab('receivables');
                  setAlertsExpanded((prev) => (activeAlertTab === 'receivables' ? !prev : true));
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  alertsExpanded && activeAlertTab === 'receivables'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : dueReceivableOrders.length > 0
                    ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                    : 'bg-[var(--bg-soft)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span className="tabular-nums">
                  A receber ({dueReceivableOrders.length}
                  {dueReceivablesTotal > 0 ? ` · ${formatBRL(dueReceivablesTotal)}` : ''})
                </span>
              </button>
            )}

            {canSeeFinancialSummary && (
              <button
                type="button"
                onClick={() => {
                  setActiveAlertTab('payables');
                  setAlertsExpanded((prev) => (activeAlertTab === 'payables' ? !prev : true));
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  alertsExpanded && activeAlertTab === 'payables'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : duePayableBills.length > 0
                    ? 'bg-[var(--err-soft)] text-[var(--err)]'
                    : 'bg-[var(--bg-soft)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span className="tabular-nums">
                  A pagar ({duePayableBills.length}
                  {duePayablesTotal > 0 ? ` · ${formatBRL(duePayablesTotal)}` : ''})
                </span>
              </button>
            )}

            {canAccessRoute('produtos-e-pecas') && (
              <button
                type="button"
                onClick={() => {
                  setActiveAlertTab('expiry');
                  setAlertsExpanded((prev) => (activeAlertTab === 'expiry' ? !prev : true));
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  alertsExpanded && activeAlertTab === 'expiry'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : expiringParts.length > 0
                    ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                    : 'bg-[var(--bg-soft)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span className="tabular-nums">Validade ({expiringParts.length})</span>
              </button>
            )}

            {canAccessRoute('clientes') && (
              <button
                type="button"
                onClick={() => {
                  setActiveAlertTab('birthdays');
                  setAlertsExpanded((prev) => (activeAlertTab === 'birthdays' ? !prev : true));
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  alertsExpanded && activeAlertTab === 'birthdays'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : todayBirthdays.length > 0
                    ? 'bg-[var(--ok-soft)] text-[var(--ok)]'
                    : 'bg-[var(--bg-soft)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <Cake className="w-3.5 h-3.5" />
                <span className="tabular-nums">Aniversários ({todayBirthdays.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAlertsExpanded((e) => !e)}
              className="p-1 rounded-lg text-[var(--muted)] hover:bg-[var(--bg-soft)] cursor-pointer"
              aria-label={alertsExpanded ? 'Recolher alertas do dia' : 'Expandir alertas do dia'}
            >
              {alertsExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {alertsExpanded && (
          <div className="pt-2 border-t border-[var(--line)] space-y-1.5 max-h-48 overflow-y-auto">
            {activeAlertTab === 'agenda' && (
              <>
                {todayPromisedOrders.length === 0 ? (
                  <p className="text-[11px] text-[var(--muted)]">
                    Nenhuma OS com entrega prometida ou alocada para hoje.
                  </p>
                ) : (
                  todayPromisedOrders.map(({ order, reason }) => (
                    <div
                      key={order.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-soft)] px-3 py-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          canAccessRoute('ordens-de-servico')
                            ? onSelectOrder(order.id)
                            : onNavigate('agenda-de-bancada')
                        }
                        className="text-left min-w-0 flex-1 cursor-pointer hover:opacity-80"
                      >
                        <p className="font-bold text-[var(--text)] truncate">
                          {order.code} · {order.clientName} · {order.device}
                        </p>
                        <p className="text-[10.5px] text-[var(--text-soft)] truncate">
                          {reason} · Status: {order.status} · Téc. {order.technician}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('agenda-de-bancada')}
                        className="text-[11px] font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Ver Agenda
                      </button>
                    </div>
                  ))
                )}
              </>
            )}

            {activeAlertTab === 'receivables' && (
              <>
                {dueReceivableOrders.length === 0 ? (
                  <p className="text-[11px] text-[var(--muted)]">
                    Nenhuma conta a receber vencendo hoje ou em atraso.
                  </p>
                ) : (
                  dueReceivableOrders.map(({ order, saldo }) => (
                    <div
                      key={order.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-soft)] px-3 py-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectOrder(order.id)}
                        className="text-left min-w-0 flex-1 cursor-pointer hover:opacity-80"
                      >
                        <p className="font-bold text-[var(--text)] truncate">
                          {order.code} · {order.clientName} · {order.device}
                        </p>
                        <p className="text-[10.5px] text-[var(--text-soft)] truncate">
                          Status: {order.status}
                          {order.expectedDeliveryDate
                            ? ` · Prev. ${formatDateBR(order.expectedDeliveryDate)}`
                            : ''}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectOrder(order.id)}
                        className="font-mono font-bold text-[var(--warn)] hover:underline whitespace-nowrap shrink-0 tabular-nums cursor-pointer"
                      >
                        {formatBRL(saldo)}
                      </button>
                    </div>
                  ))
                )}
              </>
            )}

            {activeAlertTab === 'birthdays' && (
              <>
                {todayBirthdays.length === 0 ? (
                  <p className="text-[11px] text-[var(--muted)]">
                    Nenhum cliente aniversariante hoje ({formatDateBR(todayIso)}).
                  </p>
                ) : (
                  todayBirthdays.map((client) => {
                    const digits = (client.phone || '').replace(/\D/g, '');
                    const waPhone = digits.length >= 10 ? (digits.startsWith('55') ? digits : `55${digits}`) : '';
                    const firstName = (client.name || '').trim().split(/\s+/)[0] || 'cliente';
                    const waHref = waPhone
                      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(
                          `Feliz aniversário, ${firstName}! Um abraço da equipe MicroLab.`
                        )}`
                      : '';
                    return (
                      <div
                        key={client.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-soft)] px-3 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => onNavigate('clientes')}
                          className="text-left min-w-0 flex-1 cursor-pointer hover:opacity-80"
                        >
                          <p className="font-bold text-[var(--text)] truncate">{client.name}</p>
                          <p className="text-[10.5px] text-[var(--text-soft)] truncate">
                            {client.phone || 'Telefone não cadastrado'}
                            {client.lastDevice ? ` · Último aparelho: ${client.lastDevice}` : ''}
                          </p>
                        </button>
                        {waHref ? (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--ok)] px-2.5 py-1 text-[11px] font-bold text-[var(--ok-fg)] hover:brightness-110 whitespace-nowrap shrink-0"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onNavigate('clientes')}
                            className="text-[11px] font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Abrir ficha
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </>
            )}

            {activeAlertTab === 'payables' && (
              <>
                {duePayableBills.length === 0 ? (
                  <p className="text-[11px] text-[var(--muted)]">
                    Nenhuma conta a pagar vencida ou vencendo hoje.
                  </p>
                ) : (
                  duePayableBills.map((bill) => {
                    const days = diasAteIso(bill.vencimento, todayIso) ?? 0;
                    return (
                      <div
                        key={bill.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-soft)] px-3 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => onNavigate('fluxo-de-caixa')}
                          className="text-left min-w-0 flex-1 cursor-pointer hover:opacity-80"
                        >
                          <p className="font-bold text-[var(--text)] truncate">
                            {bill.descricao} · {bill.categoria}
                          </p>
                          <p className="text-[10.5px] text-[var(--text-soft)] truncate">
                            {bill.fornecedor ? `${bill.fornecedor} · ` : ''}
                            {days < 0
                              ? `Vencida há ${-days}d (${formatDateBR(bill.vencimento)})`
                              : `Vence hoje (${formatDateBR(bill.vencimento)})`}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('fluxo-de-caixa')}
                          className={`font-mono font-bold whitespace-nowrap shrink-0 tabular-nums hover:underline cursor-pointer ${
                            days < 0 ? 'text-[var(--err)]' : 'text-[var(--warn)]'
                          }`}
                        >
                          {formatBRL(bill.valor)}
                        </button>
                      </div>
                    );
                  })
                )}
              </>
            )}

            {activeAlertTab === 'expiry' && (
              <>
                {expiringParts.length === 0 ? (
                  <p className="text-[11px] text-[var(--muted)]">
                    Nenhum insumo vencido ou vencendo nos próximos 30 dias.
                  </p>
                ) : (
                  expiringParts.map(({ part, exp }) => (
                    <div
                      key={part.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-soft)] px-3 py-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => onNavigate('produtos-e-pecas')}
                        className="text-left min-w-0 flex-1 cursor-pointer hover:opacity-80"
                      >
                        <p className="font-bold text-[var(--text)] truncate">
                          {part.name} · {part.category}
                        </p>
                        <p className="text-[10.5px] text-[var(--text-soft)] truncate">
                          Saldo: {formatStockQty(part.stock, part.unit || 'un')} · {exp.label}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('produtos-e-pecas')}
                        className={`text-[11px] font-bold whitespace-nowrap shrink-0 hover:underline cursor-pointer ${
                          exp.status === 'expired' ? 'text-[var(--err)]' : 'text-[var(--warn)]'
                        }`}
                      >
                        {exp.status === 'expired' ? 'Vencido' : 'Ver Estoque'}
                      </button>
                    </div>
                  ))
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* Alerta de Peças para Chegar (pecasAlerta v17) */}
      {pendingPartsAlertOrders.length > 0 && (
        <section
          className={`rounded-2xl p-4 border space-y-2.5 ${
            hasOverdueParts
              ? 'bg-[var(--err-soft)] border-[var(--err)]/35'
              : 'bg-[var(--warn-soft)] border-[var(--warn)]/35'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PackageSearch
                className={`w-4 h-4 ${hasOverdueParts ? 'text-[var(--err)]' : 'text-[var(--warn)]'}`}
              />
              <h2 className="text-xs sm:text-sm font-bold text-[var(--text)]">
                Peças para chegar: {pendingPartsAlertOrders.length}
              </h2>
            </div>
            <span
              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                hasOverdueParts
                  ? 'bg-[var(--err)] text-[var(--err-fg)]'
                  : 'bg-[var(--warn)] text-[var(--warn-fg)]'
              }`}
            >
              {hasOverdueParts ? 'Com atraso' : 'Prevista hoje'}
            </span>
          </div>

          <div className="space-y-2">
            {pendingPartsAlertOrders.map((o) => {
              const days = diasAteIso(o.pedPrev) ?? 0;
              const statusText =
                days === 0
                  ? 'chega hoje'
                  : `atrasada há ${-days} ${days === -1 ? 'dia' : 'dias'}`;
              const isConfirming = confirmPartOrderId === o.id;
              return (
                <div
                  key={o.id}
                  className="rounded-xl bg-[var(--card)] border border-[var(--line)] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => onSelectOrder(o.id)}
                    className="text-left flex-1 min-w-0 cursor-pointer hover:opacity-80"
                  >
                    <p className="text-xs font-bold text-[var(--text)] truncate">
                      {o.code} · {o.clientName || 'Sem cliente'} · {o.device}
                    </p>
                    <p className="text-[11px] text-[var(--text-soft)] truncate">
                      {o.pedForn || 'Fornecedor não informado'}
                      {o.pedRastreio ? ` · ${o.pedRastreio}` : ''} ·{' '}
                      <strong className={days < 0 ? 'text-[var(--err)]' : 'text-[var(--warn)]'}>
                        {statusText}
                      </strong>{' '}
                      ({formatDateBR(o.pedPrev)})
                    </p>
                  </button>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] font-semibold text-[var(--text)]">
                        {o.status === 'Aguardando Peça' ? 'Mover p/ Aprovado?' : 'Confirmar?'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          markOrderPartArrived(o.id);
                          setConfirmPartOrderId(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--ok)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--ok-fg)] hover:brightness-110 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Sim</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmPartOrderId(null)}
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-soft)] cursor-pointer"
                      >
                        Não
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmPartOrderId(o.id)}
                      className="rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] px-3 py-1.5 text-xs font-semibold hover:brightness-110 shrink-0 cursor-pointer"
                    >
                      Chegou
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* KPI Cards */}
      <section
        className={`grid grid-cols-2 ${
          canSeeFinancialSummary ? 'lg:grid-cols-4' : 'lg:grid-cols-2'
        } gap-3 sm:gap-4`}
      >
        {canSeeFinancialSummary && (
          <div className="rounded-2xl bg-[var(--card)] p-4 border border-[var(--line)] shadow-xs">
            <div className="flex items-center justify-between text-xs text-[var(--muted)] font-medium mb-1">
              <span>Receita Bruta Mês</span>
              <ArrowUpRight className="w-4 h-4 text-[var(--ok)]" />
            </div>
            <p className="text-xl sm:text-2xl font-bold text-[var(--text)] tabular-nums">
              {formatBRL(state.interBalances.currentMonthRevenue)}
            </p>
            <p className="text-[11px] text-[var(--ok)] font-medium mt-1">
              Meta equilíbrio: {formatBRL(state.interBalances.monthlyBreakEvenTarget)}
            </p>
          </div>
        )}

        <div className="rounded-2xl bg-[var(--card)] p-4 border border-[var(--line)] shadow-xs">
          <div className="flex items-center justify-between text-xs text-[var(--muted)] font-medium mb-1">
            <span>OS em Bancada</span>
            <ClipboardList className="w-4 h-4 text-[var(--accent)]" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[var(--text)] tabular-nums">
            {activeOrders.length} <span className="text-xs font-medium text-[var(--muted)]">ativas</span>
          </p>
          <p className="text-[11px] text-[var(--text-soft)] mt-1">
            {smdOrders.length} em reparo · {readyOrders.length} prontas
          </p>
        </div>

        {canSeeFinancialSummary && (
          <div className="rounded-2xl bg-[var(--card)] p-4 border border-[var(--line)] shadow-xs">
            <div className="flex items-center justify-between text-xs text-[var(--muted)] font-medium mb-1">
              <span>Saldo Conta Inter</span>
              <QrCode className="w-4 h-4 text-[var(--accent)]" />
            </div>
            <p className="text-xl sm:text-2xl font-bold text-[var(--text)] tabular-nums">
              {formatBRL(state.interBalances.operational)}
            </p>
            <p className="text-[11px] text-[var(--muted)] mt-1 tabular-nums">
              Porquinho reserva: {formatBRL(state.interBalances.porquinhoTotal)}
            </p>
          </div>
        )}

        <div className="rounded-2xl bg-[var(--card)] p-4 border border-[var(--line)] shadow-xs">
          <div className="flex items-center justify-between text-xs text-[var(--muted)] font-medium mb-1">
            <span>Alertas de Estoque</span>
            <PackageCheck className="w-4 h-4 text-[var(--warn)]" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[var(--text)] tabular-nums">
            {lowStockCount} <span className="text-xs font-medium text-[var(--muted)]">itens</span>
          </p>
          {canAccessRoute('produtos-e-pecas') && (
            <button
              type="button"
              onClick={() => onNavigate('produtos-e-pecas')}
              className="text-[11px] text-[var(--accent)] font-semibold mt-1 hover:underline cursor-pointer"
            >
              Repor peças críticas →
            </button>
          )}
        </div>
      </section>

      {/* 6 Quick Actions + Telemetry Mini Widget */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl bg-[var(--card)] p-4 sm:p-5 border border-[var(--line)] shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[var(--text)]">Acesso Rápido Operacional</h2>
            <span className="text-[11px] text-[var(--muted)]">Atalhos de bancada</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {quickActions.map((qa) => {
              const Icon = qa.icon;
              return (
                <button
                  key={qa.label}
                  type="button"
                  onClick={qa.action}
                  className="flex items-center gap-3 p-3 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] hover:border-[var(--accent)]/35 transition-colors text-left cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[var(--accent)] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text)] truncate">{qa.label}</p>
                    <p className="text-[11px] text-[var(--muted)] truncate tabular-nums">{qa.sub}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ZK-SK150C Mini Telemetry Cockpit (Dark instrument shell preserved for channel legibility) */}
        {(() => {
          const latestOrderWithTel = state.orders.find((o) => Boolean(o.telemetry));
          const latestTel = latestOrderWithTel?.telemetry;
          return (
            <div className="rounded-2xl bg-[#0B0F17] text-white p-4 sm:p-5 border border-[var(--line)] flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#06B6D4]" />
                  <span className="text-xs font-bold tracking-wide">ZK-SK150C · Última Leitura Salva</span>
                </div>
                {canAccessRoute('fonte') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('fonte')}
                    className="text-[11px] font-semibold text-[#06B6D4] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Abrir Painel →
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 my-3">
                <div className="rounded-xl bg-[#131B2E] p-2.5 border border-[#2A3954]">
                  <span className="text-[10px] text-slate-400 block">TENSÃO</span>
                  <span className="text-base font-mono font-bold text-[#06B6D4] tabular-nums">
                    {latestTel ? `${latestTel.voltage.toFixed(2)}V` : '0.00V'}
                  </span>
                </div>
                <div className="rounded-xl bg-[#131B2E] p-2.5 border border-[#2A3954]">
                  <span className="text-[10px] text-slate-400 block">CORRENTE</span>
                  <span className="text-base font-mono font-bold text-[#F59E0B] tabular-nums">
                    {latestTel ? `${latestTel.current.toFixed(3)}A` : '0.000A'}
                  </span>
                </div>
                <div className="rounded-xl bg-[#131B2E] p-2.5 border border-[#2A3954]">
                  <span className="text-[10px] text-slate-400 block">POTÊNCIA</span>
                  <span className="text-base font-mono font-bold text-[#10B981] tabular-nums">
                    {latestTel ? `${latestTel.power.toFixed(2)}W` : '0.00W'}
                  </span>
                </div>
              </div>

              <div className="rounded-lg bg-[#131B2E]/80 border border-[#2A3954] px-3 py-2 text-[11px] text-slate-300">
                {latestTel && latestOrderWithTel ? (
                  <>
                    <span className="font-semibold text-[#06B6D4]">OS {latestOrderWithTel.code}</span>
                    <span className="text-slate-400"> · {latestTel.recordedAt}</span>
                    <p className="text-slate-400 truncate mt-0.5">{latestTel.note}</p>
                  </>
                ) : (
                  <p className="text-slate-400">Nenhuma telemetria gravada. Conecte a fonte via BLE/USB.</p>
                )}
              </div>
            </div>
          );
        })()}
      </section>

      {/* Recent Service Orders */}
      <section className="rounded-2xl bg-[var(--card)] p-4 sm:p-5 border border-[var(--line)] shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--text)]">Ordens de Serviço Recentes</h2>
            <p className="text-xs text-[var(--muted)]">Acompanhe triagem, reparo SMD e liberações de balcão</p>
          </div>
          <div className="flex items-center gap-1.5 bg-[var(--bg-soft)] p-1 rounded-xl border border-[var(--line)] overflow-x-auto">
            {(['Todas', 'Bancada', 'Aguardando', 'Prontas'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterTab(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterTab === tab
                    ? 'bg-[var(--card)] text-[var(--accent)] shadow-xs'
                    : 'text-[var(--text-soft)] hover:text-[var(--text)]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredOrders.slice(0, 6).map((order) => {
            const DeviceIcon = getDeviceIcon(order.deviceType);
            const total = calcOrderTotalAmount(order);
            const waUrl = `https://wa.me/55${order.clientPhone.replace(/\D/g, '')}?text=${encodeURIComponent(
              `Olá ${order.clientName}, atualização da sua OS ${order.code} (${order.device}): Status atual "${order.status}".`
            )}`;
            return (
              <div
                key={order.id}
                className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--accent)]/40 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                        <DeviceIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-[var(--accent)] tabular-nums">{order.code}</span>
                        <span className="text-xs text-[var(--muted)] mx-1">·</span>
                        <span className="text-xs font-semibold text-[var(--text)] truncate">{order.clientName}</span>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap shrink-0 ${getStatusBadgeStyle(
                        order.status
                      )}`}
                    >
                      {order.status}
                    </span>
                  </div>

                  <div>
                    <p className="text-xs font-bold text-[var(--text)] truncate">{order.device}</p>
                    <p className="text-[11px] text-[var(--text-soft)] line-clamp-2 mt-0.5">{order.issue}</p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[var(--line)] flex items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="font-bold text-[var(--text)] tabular-nums">{formatBRL(total)}</span>
                    <span className="text-[11px] text-[var(--muted)] ml-1.5">· {order.technician}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Enviar atualização no WhatsApp"
                      className="p-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[var(--ok)] hover:bg-[var(--ok-soft)] transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onSelectOrder(order.id)}
                      title="Abrir OS para imprimir"
                      className="p-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[var(--text-soft)] hover:bg-[var(--bg-soft)] transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                    {canAccessRoute('ordens-de-servico') && (
                      <button
                        type="button"
                        onClick={() => onSelectOrder(order.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-semibold hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Abrir OS
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {filteredOrders.length === 0 && (
            <div className="col-span-full rounded-xl border border-dashed border-[var(--line)] bg-[var(--bg-soft)] p-8 text-center text-xs text-[var(--muted)]">
              {state.orders.length === 0
                ? 'Nenhuma Ordem de Serviço registrada ainda. Clique em "Abrir Check-in / OS" para começar.'
                : 'Nenhuma Ordem de Serviço neste filtro.'}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
