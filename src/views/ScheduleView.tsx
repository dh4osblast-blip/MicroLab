import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Package,
  Sliders,
  Truck,
} from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import {
  OFFICIAL_HOURS_BY_DOW,
  addDiasIso,
  diasAteIso,
  formatDateBR,
  getAwaitingPartOrders,
  getFilaOrders,
  planejar,
  semPeca,
  todayIsoLocal,
} from '../utils/pricing';

interface ScheduleViewProps {
  onSelectOrder?: (orderId: number) => void;
}

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

const formatHoursLabel = (h: number): string => {
  const rounded = Math.round((Number(h) || 0) * 100) / 100;
  return `${String(rounded).replace('.', ',')} h`;
};

export const ScheduleView: React.FC<ScheduleViewProps> = ({ onSelectOrder }) => {
  const {
    state,
    canAccessRoute,
    moveOrderInQueue,
    markOrderPartArrived,
    setWeekdayHours,
    setWorkdaysHours,
  } = useLabStore();

  const [agSem, setAgSem] = useState(0);
  const [showCapacityDrawer, setShowCapacityDrawer] = useState(false);
  const [workdaysQuickInput, setWorkdaysQuickInput] = useState('');
  const [confirmArrivedId, setConfirmArrivedId] = useState<number | null>(null);

  const canEditScheduleCapacity = canAccessRoute('configuracoes');

  const horas = useMemo(
    () =>
      Array.isArray(state.cfg.horas) && state.cfg.horas.length === 7
        ? state.cfg.horas.map((h) => Math.max(0, Math.min(24, Number(h) || 0)))
        : [...OFFICIAL_HOURS_BY_DOW],
    [state.cfg.horas]
  );

  const hojeIso = todayIsoLocal();
  const filaOrders = useMemo(() => getFilaOrders(state.orders), [state.orders]);
  const awaitingPartOrders = useMemo(
    () => getAwaitingPartOrders(state.orders),
    [state.orders]
  );
  const semPecaCount = useMemo(
    () => state.orders.filter((o) => semPeca(o)).length,
    [state.orders]
  );
  const plan = useMemo(() => planejar(state.orders, horas), [state.orders, horas]);

  const weeklyCapacity = useMemo(
    () => Math.round(horas.reduce((sum, h) => sum + h, 0) * 100) / 100,
    [horas]
  );
  const activeWeekdaysCount = useMemo(
    () => horas.filter((h) => h > 0).length,
    [horas]
  );
  const totalQueueHours = useMemo(
    () =>
      Math.round(
        filaOrders.reduce((sum, o) => sum + Math.max(Number(o.estimatedHours) || 0, 0), 0) * 100
      ) / 100,
    [filaOrders]
  );
  const ordersWithoutHours = useMemo(
    () => filaOrders.filter((o) => !(Number(o.estimatedHours) > 0)),
    [filaOrders]
  );

  const orderById = useMemo(
    () => new Map(state.orders.map((o) => [o.id, o])),
    [state.orders]
  );
  const colorSlotByOs = useMemo(() => {
    const map = new Map<number, number>();
    filaOrders.forEach((o, idx) => map.set(o.id, idx % 3));
    return map;
  }, [filaOrders]);

  const baseIso = addDiasIso(hojeIso, agSem * 7);
  const weekEndIso = addDiasIso(baseIso, 6);

  // Build 7-day calendar rows for current `agSem` week, tracking `(continuação)` across previous days
  const weekDays = useMemo(() => {
    const vistos = new Set<number | '_novo'>();
    plan.dias
      .filter((d) => d.iso < baseIso)
      .forEach((d) => {
        d.blocos.forEach((b) => vistos.add(b.osId));
      });

    const rows: {
      iso: string;
      dayName: string;
      ddmm: string;
      isToday: boolean;
      cap: number;
      used: number;
      blocks: {
        key: string;
        orderId: number;
        osCode: string;
        label: string;
        hours: number;
        isContinuation: boolean;
        isInRepair: boolean;
        colorClass: string;
      }[];
    }[] = [];

    for (let k = 0; k < 7; k++) {
      const iso = addDiasIso(baseIso, k);
      const [y, m, dd] = iso.split('-').map(Number);
      const dw = new Date(y, m - 1, dd).getDay();
      const cap = horas[dw] || 0;
      const plannedDay = plan.dias.find((d) => d.iso === iso);
      const blocos = plannedDay ? plannedDay.blocos : [];
      const used = Math.round(blocos.reduce((s, b) => s + b.hours, 0) * 100) / 100;

      const blocks = blocos
        .map((b, idx) => {
          if (typeof b.osId !== 'number') return null;
          const ord = orderById.get(b.osId);
          if (!ord) return null;
          const isContinuation = vistos.has(b.osId);
          vistos.add(b.osId);

          const slot = colorSlotByOs.get(b.osId) ?? 0;
          const colorClass =
            ord.status === 'Em reparo' || ord.status === 'Em Reparo SMD'
              ? 'bg-[#06B6D4] text-[#091b36]'
              : slot === 0
              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
              : slot === 1
              ? 'bg-[#1e3a5f] text-white'
              : 'bg-[#3b4f75] text-white';

          return {
            key: `${iso}-${b.osId}-${idx}`,
            orderId: ord.id,
            osCode: ord.code,
            label: `${ord.code} ${ord.device || 'Aparelho'}`,
            hours: b.hours,
            isContinuation,
            isInRepair: ord.status === 'Em reparo' || ord.status === 'Em Reparo SMD',
            colorClass,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      rows.push({
        iso,
        dayName: WEEKDAY_LABELS[dw],
        ddmm: `${String(dd).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
        isToday: iso === hojeIso,
        cap,
        used,
        blocks,
      });
    }

    return rows;
  }, [agSem, baseIso, colorSlotByOs, hojeIso, horas, orderById, plan.dias]);

  const weekAllocatedHours = useMemo(
    () => Math.round(weekDays.reduce((s, d) => s + d.used, 0) * 100) / 100,
    [weekDays]
  );
  const weekUtilizationPct =
    weeklyCapacity > 0 ? Math.min(100, Math.round((weekAllocatedHours / weeklyCapacity) * 100)) : 0;
  const loadVsWeeklyRatioPct =
    weeklyCapacity > 0 ? Math.round((totalQueueHours / weeklyCapacity) * 100) : 0;
  const hasAnyCapacity = horas.some((h) => h > 0);

  return (
    <div className="space-y-5">
      {/* Header & Weekly Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[var(--text)]">
            Agenda de Bancada Inteligente
          </h1>
          <p className="text-xs text-[var(--muted)]">
            Distribuição automática por prioridade, quebra em múltiplos dias e previsão real de entrega
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-[var(--line)] bg-[var(--card)] p-1">
            <button
              type="button"
              disabled={agSem === 0}
              onClick={() => setAgSem((w) => Math.max(0, w - 1))}
              title="Semana anterior"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-[var(--text-soft)] hover:bg-[var(--bg-soft)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Semana anterior</span>
            </button>

            <button
              type="button"
              onClick={() => setAgSem(0)}
              title="Voltar para hoje"
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                agSem === 0
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text)] hover:bg-[var(--bg-soft)]'
              }`}
            >
              Hoje
            </button>

            <button
              type="button"
              onClick={() => setAgSem((w) => w + 1)}
              title="Próxima semana"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-[var(--text-soft)] hover:bg-[var(--bg-soft)] cursor-pointer"
            >
              <span className="hidden sm:inline">Próxima semana</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowCapacityDrawer((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--bg-soft)] cursor-pointer whitespace-nowrap"
          >
            <Sliders className="w-4 h-4 text-[var(--accent)]" />
            <span>Regime de Bancada</span>
          </button>
        </div>
      </div>

      {/* Zero Capacity Warning */}
      {!hasAnyCapacity && (
        <div className="rounded-2xl border border-[var(--warn)]/35 bg-[var(--warn-soft)] px-4 py-3 flex items-start gap-2.5 text-xs text-[var(--warn)]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--warn)]" />
          <div>
            <strong>Todos os dias estão com 0 h.</strong>{' '}
            {canEditScheduleCapacity
              ? 'Abra "Regime de Bancada" acima para definir as horas diárias e ativar o cálculo automático da agenda.'
              : 'Solicite ao Administrador que defina a carga horária diária em Ajustes.'}
          </div>
        </div>
      )}

      {/* KPI Strip: Carga total vs Capacidade semanal + Data de término da fila */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[var(--card)] p-4 border border-[var(--line)]">
          <span className="text-[11px] text-[var(--muted)] block">Carga Total na Fila</span>
          <span className="text-xl font-bold text-[var(--accent)] tabular-nums">
            {formatHoursLabel(totalQueueHours)}
          </span>
          <span className="text-[10px] text-[var(--muted)] block mt-0.5">
            {filaOrders.length} {filaOrders.length === 1 ? 'OS ativa' : 'OS ativas'} ({loadVsWeeklyRatioPct}% de 1 sem.)
          </span>
        </div>

        <div className="rounded-2xl bg-[var(--card)] p-4 border border-[var(--line)]">
          <span className="text-[11px] text-[var(--muted)] block">Capacidade Semanal</span>
          <span className="text-xl font-bold text-[var(--text)] tabular-nums">
            {formatHoursLabel(weeklyCapacity)}
          </span>
          <span className="text-[10px] text-[var(--muted)] block mt-0.5">
            {activeWeekdaysCount} {activeWeekdaysCount === 1 ? 'dia ativo' : 'dias ativos'} · {weekUtilizationPct}% nesta semana
          </span>
        </div>

        <div className="rounded-2xl bg-[var(--card)] p-4 border border-[var(--line)]">
          <span className="text-[11px] text-[var(--muted)] block">Fila Termina Em</span>
          <span className="text-xl font-bold text-[var(--text)] tabular-nums">
            {totalQueueHours > 0 && plan.fim ? formatDateBR(plan.fim) : '—'}
          </span>
          <span className="text-[10px] text-[var(--muted)] block mt-0.5">
            Pela carga horária atual
          </span>
        </div>

        <div className="rounded-2xl bg-[var(--card)] p-4 border border-[var(--line)]">
          <span className="text-[11px] text-[var(--muted)] block">Aguardando Peça</span>
          <span className="text-xl font-bold text-[var(--warn)] tabular-nums">
            {awaitingPartOrders.length} OS
          </span>
          <span className="text-[10px] text-[var(--muted)] block mt-0.5">
            Não ocupam horas até chegada
          </span>
        </div>
      </div>

      {/* Collapsible Capacity Drawer (syncs with state.cfg.horas) */}
      {showCapacityDrawer && (
        <div className="rounded-2xl bg-[var(--card)] p-4 border border-[var(--accent)]/35 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-[var(--text)]">
              Carga Horária da Bancada (Horas Úteis por Dia)
            </h2>
            <button
              type="button"
              onClick={() => setShowCapacityDrawer(false)}
              className="text-xs text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Fechar
            </button>
          </div>

          {canEditScheduleCapacity ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                {WEEKDAY_LABELS.map((label, dow) => (
                  <div
                    key={label}
                    className="rounded-xl bg-[var(--bg-soft)] p-2.5 border border-[var(--line)] text-center"
                  >
                    <p className="text-[11px] font-semibold text-[var(--text)]">{label}</p>
                    <div className="mt-1.5 flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setWeekdayHours(dow, Math.max(0, horas[dow] - 0.5))}
                        className="w-6 h-6 rounded-lg bg-[var(--card)] border border-[var(--line)] text-xs font-bold text-[var(--text)] cursor-pointer"
                      >
                        -
                      </button>
                      <span className="text-xs font-bold text-[var(--accent)] tabular-nums min-w-[38px]">
                        {horas[dow].toFixed(1)}h
                      </span>
                      <button
                        type="button"
                        onClick={() => setWeekdayHours(dow, Math.min(24, horas[dow] + 0.5))}
                        className="w-6 h-6 rounded-lg bg-[var(--card)] border border-[var(--line)] text-xs font-bold text-[var(--text)] cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}

                <div className="rounded-xl bg-[var(--accent-soft)] p-2.5 border border-[var(--accent)]/30 text-center">
                  <p className="text-[11px] font-semibold text-[var(--accent)]">Seg–Sex</p>
                  <div className="mt-1.5 flex items-center justify-center gap-1">
                    <input
                      type="number"
                      min="0"
                      max="24"
                      step="0.5"
                      placeholder="h"
                      value={workdaysQuickInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setWorkdaysQuickInput(raw);
                        if (raw !== '') {
                          setWorkdaysHours(Math.max(0, Math.min(24, Number(raw) || 0)));
                        }
                      }}
                      className="w-14 rounded-lg border border-[var(--line)] bg-[var(--card)] px-1.5 py-1 text-xs text-center text-[var(--text)] focus:border-[var(--accent)] focus:outline-none tabular-nums"
                    />
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-[var(--muted)]">
                Dias com <strong>0 h</strong> aparecem como <strong>Folga</strong> e não recebem serviços. Alterações recalculam toda a fila imediatamente.
              </p>
            </>
          ) : (
            <p className="text-xs text-[var(--muted)]">
              A carga horária da bancada é definida pelo Administrador em Configurações.
            </p>
          )}
        </div>
      )}

      {/* Main Split: Weekly Proportional Bar Planner + Priority Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 7-Day Planner */}
        <div className="lg:col-span-7 rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[var(--accent)]" />
                <span>{agSem === 0 ? 'Esta semana' : `Semana +${agSem}`}</span>
              </h2>
              <p className="text-[11px] text-[var(--muted)] mt-0.5">
                {formatDateBR(baseIso)} a {formatDateBR(weekEndIso)}
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs font-bold text-[var(--text)] tabular-nums block">
                {formatHoursLabel(weekAllocatedHours)} / {formatHoursLabel(weeklyCapacity)}
              </span>
              <span className="text-[10px] text-[var(--muted)]">
                Alocado nesta janela semanal
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {weekDays.map((day) => {
              const isOff = day.cap <= 0;
              return (
                <div
                  key={day.iso}
                  className={`rounded-xl p-3 border transition-colors ${
                    day.isToday
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)]/45'
                      : isOff
                      ? 'bg-[var(--bg-soft)] border-[var(--line)] opacity-80'
                      : 'bg-[var(--bg-soft)] border-[var(--line)]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[var(--text)]">
                        {day.dayName} {day.ddmm}
                      </span>
                      {day.isToday && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--accent)] text-[var(--accent-fg)] text-[10px] font-bold">
                          HOJE
                        </span>
                      )}
                      {isOff && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--line)] text-[var(--muted)] text-[10px] font-bold">
                          Folga
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-semibold text-[var(--text-soft)] tabular-nums">
                      {isOff
                        ? '0 h · Folga'
                        : `${formatHoursLabel(day.used)} / ${formatHoursLabel(day.cap)}`}
                    </span>
                  </div>

                  {!isOff && (
                    <>
                      {/* Proportional Bar Track */}
                      <div
                        className="h-9 rounded-lg bg-[var(--card)] border border-[var(--line)] p-1 flex items-center gap-1 overflow-hidden"
                        role="img"
                        aria-label={`${formatHoursLabel(day.used)} ocupadas de ${formatHoursLabel(day.cap)}`}
                      >
                        {day.blocks.length > 0 ? (
                          day.blocks.map((block) => {
                            const widthPct = Math.max(
                              6,
                              Math.min(100, (block.hours / day.cap) * 100)
                            );
                            return (
                              <button
                                key={block.key}
                                type="button"
                                onClick={() => onSelectOrder?.(block.orderId)}
                                style={{ width: `${widthPct}%` }}
                                title={`${block.label} · ${formatHoursLabel(block.hours)}${
                                  block.isContinuation ? ' (continuação)' : ''
                                }`}
                                className={`h-full rounded-md px-2 flex items-center justify-between text-[11px] font-semibold truncate cursor-pointer hover:opacity-90 transition-opacity ${block.colorClass}`}
                              >
                                <span className="truncate">{block.osCode}</span>
                                <span className="ml-1 text-[10px] opacity-90 tabular-nums shrink-0">
                                  {Math.round(block.hours * 100) / 100}h
                                </span>
                              </button>
                            );
                          })
                        ) : (
                          <span className="text-[11px] text-[var(--muted)] px-2">
                            Dia livre — bancada disponível para novos encaixes
                          </span>
                        )}
                      </div>

                      {/* Clickable Block Detail Chips */}
                      {day.blocks.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {day.blocks.map((block) => (
                            <button
                              key={`${block.key}-chip`}
                              type="button"
                              onClick={() => onSelectOrder?.(block.orderId)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[var(--card)] border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--text)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                            >
                              <strong className="text-[var(--accent)]">{block.label}</strong>
                              <span className="text-[var(--text-soft)] tabular-nums">
                                · {formatHoursLabel(block.hours)}
                              </span>
                              {block.isContinuation && (
                                <span className="text-[var(--accent)] font-semibold">
                                  (continuação)
                                </span>
                              )}
                              {block.isInRepair && (
                                <span className="text-[var(--ok)] font-semibold">
                                  · em reparo
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {agSem > 0 && (
            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => setAgSem(0)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                Voltar para hoje
              </button>
            </div>
          )}
        </div>

        {/* Priority Queue (`Fila de bancada`) */}
        <div className="lg:col-span-5 rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--accent)]" />
              <span>Fila de Bancada ({filaOrders.length})</span>
            </h2>
            <span className="text-[11px] text-[var(--muted)]">Ordem de execução</span>
          </div>

          <div className="space-y-2.5">
            {filaOrders.map((order, idx) => {
              const predIso = plan.prev[String(order.id)] || '';
              const atrasa = Boolean(
                order.expectedDeliveryDate && predIso && predIso > order.expectedDeliveryDate
              );
              const hoursVal = Number(order.estimatedHours) || 0;

              return (
                <div
                  key={order.id}
                  onClick={() => onSelectOrder?.(order.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectOrder?.(order.id);
                    }
                  }}
                  className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                    atrasa
                      ? 'border-[var(--warn)]/40 bg-[var(--warn-soft)] hover:brightness-95'
                      : 'border-[var(--line)] bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)]'
                  }`}
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-[var(--accent)] tabular-nums">
                        {order.code}
                      </span>
                      <span className="text-xs font-bold text-[var(--text)] truncate">
                        {order.device}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                          order.status === 'Em reparo' || order.status === 'Em Reparo SMD'
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'bg-[var(--bg-soft)] border border-[var(--line)] text-[var(--text-soft)]'
                        }`}
                      >
                        {order.status}
                      </span>
                      {atrasa && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--err-soft)] text-[var(--err)] border border-[var(--err)]/30">
                          <AlertTriangle className="w-3 h-3" />
                          Pode atrasar
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-[var(--text-soft)] truncate">
                      {order.clientName} · {order.issue || 'Sem descrição de defeito'}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--muted)]">
                      <span>
                        Tempo:{' '}
                        <strong className="text-[var(--text)] tabular-nums">
                          {hoursVal > 0 ? formatHoursLabel(hoursVal) : 'sem tempo estimado'}
                        </strong>
                      </span>
                      {predIso && (
                        <span>
                          Previsão da agenda:{' '}
                          <strong className={atrasa ? 'text-[var(--err)]' : 'text-[var(--text)]'}>
                            {formatDateBR(predIso)}
                          </strong>
                        </span>
                      )}
                      {order.expectedDeliveryDate && (
                        <span>
                          Prometido:{' '}
                          <strong className="text-[var(--text)]">
                            {formatDateBR(order.expectedDeliveryDate)}
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* ▲ Subir / ▼ Descer (movOS) */}
                  <div
                    className="flex flex-col gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveOrderInQueue(order.id, -1)}
                      title="Subir na fila"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[10px] font-semibold text-[var(--text-soft)] hover:bg-[var(--accent-soft)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                      <span>Subir</span>
                    </button>
                    <button
                      type="button"
                      disabled={idx === filaOrders.length - 1}
                      onClick={() => moveOrderInQueue(order.id, 1)}
                      title="Descer na fila"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[10px] font-semibold text-[var(--text-soft)] hover:bg-[var(--accent-soft)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                      <span>Descer</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {filaOrders.length === 0 && (
              <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--bg-soft)] p-6 text-center text-xs text-[var(--muted)]">
                Nenhuma OS aprovada ou em reparo na fila ativa. Quando uma OS for aprovada (e não estiver aguardando peça), ela entra aqui automaticamente.
              </div>
            )}
          </div>

          <p className="text-[11px] text-[var(--muted)] leading-relaxed">
            A ordem da fila define quem é feito primeiro. Orçamentos não ocupam a agenda.{' '}
            {semPecaCount > 0 && (
              <>
                {semPecaCount}{' '}
                {semPecaCount === 1
                  ? 'OS aprovada aguarda peça e não ocupa horas até a peça chegar. '
                  : 'OS aprovadas aguardam peça e não ocupam horas até a peça chegar. '}
              </>
            )}
            {ordersWithoutHours.length > 0 && (
              <span className="text-[var(--warn)] font-medium">
                {ordersWithoutHours.length}{' '}
                {ordersWithoutHours.length === 1 ? 'OS sem tempo estimado não ocupa horas.' : 'OS sem tempo estimado não ocupam horas.'}
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Separate Section: OS Aguardando Peça */}
      <div className="rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
              <Package className="w-4 h-4 text-[var(--warn)]" />
              <span>OS Aguardando Peça ({awaitingPartOrders.length})</span>
            </h2>
            <p className="text-[11px] text-[var(--muted)] mt-0.5">
              Ordens em status &ldquo;Aguardando Peça&rdquo; ou aprovadas com encomenda pendente não consomem horas da bancada até a confirmação de chegada.
            </p>
          </div>
        </div>

        {awaitingPartOrders.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {awaitingPartOrders.map((order) => {
              const daysLeft = order.pedPrev ? diasAteIso(order.pedPrev) : null;
              const isOverdue = daysLeft !== null && daysLeft < 0;
              const isToday = daysLeft === 0;
              const isApprovedWaitingPart = semPeca(order);

              return (
                <div
                  key={order.id}
                  onClick={() => onSelectOrder?.(order.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectOrder?.(order.id);
                    }
                  }}
                  className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 cursor-pointer transition-colors ${
                    isOverdue
                      ? 'border-[var(--err)]/40 bg-[var(--err-soft)]'
                      : 'border-[var(--warn)]/40 bg-[var(--warn-soft)]'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-[var(--accent)] tabular-nums">
                        {order.code}
                      </span>
                      <span className="text-xs font-bold text-[var(--text)] truncate">
                        {order.device}
                      </span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn)]/35">
                        {isApprovedWaitingPart ? 'Aprovada · Aguardando peça' : order.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-soft)] truncate">
                      {order.clientName} · {order.issue}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--muted)]">
                      {order.pedForn && (
                        <span className="inline-flex items-center gap-1">
                          <Truck className="w-3 h-3" />
                          {order.pedForn}
                        </span>
                      )}
                      {order.pedPrev && (
                        <span
                          className={`font-semibold ${
                            isOverdue
                              ? 'text-[var(--err)]'
                              : isToday
                              ? 'text-[var(--warn)]'
                              : 'text-[var(--text)]'
                          }`}
                        >
                          Previsão peça: {formatDateBR(order.pedPrev)}
                          {isOverdue ? ' (atrasada)' : isToday ? ' (hoje)' : ''}
                        </span>
                      )}
                      {order.pedRastreio && <span>Rastreio: {order.pedRastreio}</span>}
                    </div>
                  </div>

                  <div
                    className="shrink-0 flex items-center gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {confirmArrivedId === order.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            markOrderPartArrived(order.id);
                            setConfirmArrivedId(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--ok)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ok-fg)] hover:brightness-110 cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          Sim, chegou
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmArrivedId(null)}
                          className="rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1.5 text-[11px] font-semibold text-[var(--text-soft)] cursor-pointer"
                        >
                          Não
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmArrivedId(order.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer whitespace-nowrap"
                      >
                        <Package className="w-3 h-3" />
                        Peça chegou
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--bg-soft)] p-4 text-center text-xs text-[var(--muted)]">
            Nenhuma OS aguardando chegada de peça no momento.
          </div>
        )}
      </div>
    </div>
  );
};
