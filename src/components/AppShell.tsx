import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  QrCode,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sliders,
  TrendingUp,
  Truck,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { RouteId } from '../types/lab';
import { useLabStore } from '../store/useLabStore';
import { OfflineIndicator, PWAInstallButton, PWAUpdateBanner } from './PWAComponents';
import { FloatingCalculator } from './FloatingCalculator';
import { PendingSyncModal } from './PendingSyncModal';
import { resolveSysThemeState } from '../services/benchPowerTheme';

interface AppShellProps {
  currentRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  onOpenPix: (amount?: number, desc?: string) => void;
  children: React.ReactNode;
}

interface NavItem {
  id: RouteId;
  label: string;
  icon: React.FC<{ className?: string }>;
  badge?: number;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export const MicroLabLogo: React.FC = () => (
  <div className="flex items-center gap-2.5">
    <img
      src="/pwa-192x192.png"
      alt="MicroLab OS"
      className="w-9 h-9 rounded-xl object-cover shadow-sm shrink-0 border border-[var(--line)]"
    />
    <div className="leading-tight">
      <span className="block text-sm font-bold tracking-tight text-[var(--text)]">
        MicroLab OS
      </span>
      <span className="block text-[10px] font-medium text-[var(--muted)]">
        Bancada &amp; Gestão SMD
      </span>
    </div>
  </div>
);

export const AppShell: React.FC<AppShellProps> = ({
  currentRoute,
  onNavigate,
  onOpenPix,
  children,
}) => {
  const { state, currentUser, canAccessRoute, logoutSession, syncStatus, syncNow } = useLabStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutWarning, setLogoutWarning] = useState('');
  const [pendingModalOpen, setPendingModalOpen] = useState(false);

  const openOrdersCount = state.orders.filter(
    (o) => o.status !== 'Entregue' && o.status !== 'Cancelado'
  ).length;
  const lowStockCount = state.parts.filter(
    (p) => p.status === 'Esgotado' || p.status === 'Alerta Reposição'
  ).length;
  const activeWarrantyCount = state.warranties.filter((w) => w.status !== 'Concluída').length;

  const isGlobalDark = resolveSysThemeState(state.cfg.sysTheme).isDark;

  const allNavGroups: NavGroup[] = [
    {
      title: 'Atendimento',
      items: [
        { id: 'inicio', label: 'Início', icon: LayoutDashboard },
        { id: 'nova-os', label: 'Nova OS', icon: Plus },
        { id: 'ordens-de-servico', label: 'Ordens de Serviço', icon: ClipboardList, badge: openOrdersCount },
        { id: 'clientes', label: 'Clientes', icon: Users },
        { id: 'agenda-de-bancada', label: 'Agenda de Bancada', icon: Calendar },
      ],
    },
    {
      title: 'Vendas e Estoque',
      items: [
        { id: 'pdv-rapido', label: 'PDV Rápido', icon: ShoppingCart },
        { id: 'produtos-e-pecas', label: 'Produtos & Peças', icon: Package, badge: lowStockCount },
        { id: 'fornecedores', label: 'Fornecedores', icon: Truck },
        { id: 'garantias', label: 'Garantias', icon: ShieldCheck, badge: activeWarrantyCount },
      ],
    },
    {
      title: 'Financeiro',
      items: [
        { id: 'fluxo-de-caixa', label: 'Fluxo de Caixa & Envelopes', icon: TrendingUp },
        { id: 'simulador-orcamento', label: 'Simulador Orçamento', icon: Sliders },
        { id: 'gerador-pix', label: 'Gerador PIX', icon: QrCode },
      ],
    },
    {
      title: 'Bancada',
      items: [
        { id: 'fonte', label: 'Fonte de bancada', icon: Zap },
        { id: 'defeitos', label: 'Assistente de defeitos', icon: Wrench },
        { id: 'bancada', label: 'Referência de bancada', icon: BookOpen },
      ],
    },
  ];

  const navGroups = allNavGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessRoute(item.id)),
    }))
    .filter((group) => group.items.length > 0);

  const handleNavClick = (id: RouteId) => {
    setMobileMenuOpen(false);
    if (!canAccessRoute(id)) return;
    if (id === 'gerador-pix') {
      onOpenPix(0, 'Cobrança Rápida MicroLab');
      return;
    }
    onNavigate(id);
  };

  const handleLogoutClick = () => {
    const res = logoutSession();
    if (!res.ok && res.reason) {
      setLogoutWarning(res.reason);
      window.setTimeout(() => setLogoutWarning(''), 4500);
      return;
    }
    setMobileMenuOpen(false);
  };

  const allMobileTabs: { id: RouteId; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'inicio', label: 'Início', icon: LayoutDashboard },
    { id: 'ordens-de-servico', label: 'Ordens', icon: ClipboardList },
    { id: 'agenda-de-bancada', label: 'Agenda', icon: Calendar },
    { id: 'pdv-rapido', label: 'PDV', icon: ShoppingCart },
    { id: 'produtos-e-pecas', label: 'Estoque', icon: Package },
    { id: 'clientes', label: 'Clientes', icon: Users },
    { id: 'fonte', label: 'Fonte ZK', icon: Zap },
  ];

  const visibleMobileTabs = allMobileTabs.filter((tab) => canAccessRoute(tab.id)).slice(0, 5);

  const userDisplayName = currentUser?.nome || state.labProfile.technicianName;
  const userDisplayRole = currentUser?.nivel || state.labProfile.role;

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--text)] transition-colors duration-200 print:block print:bg-white print:text-black print:min-h-0 print:p-0">
      {/* Desktop Fixed Sidebar (240px) */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 z-30 border-r border-[var(--line)] bg-[var(--sidebar-bg)] print:hidden">
        <div className="h-16 px-4 flex items-center border-b border-[var(--line)]">
          <MicroLabLogo />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {navGroups.map((group) => (
            <div key={group.title}>
              <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = currentRoute === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                          : 'text-[var(--text-soft)] hover:bg-[var(--bg-soft)] hover:text-[var(--text)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span
                          className={`ml-2 px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                            active
                              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'bg-[var(--bg-soft)] text-[var(--text-soft)] border border-[var(--line)]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[var(--line)] space-y-1">
          {canAccessRoute('configuracoes') && (
            <button
              type="button"
              onClick={() => handleNavClick('configuracoes')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                currentRoute === 'configuracoes'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                  : 'text-[var(--text-soft)] hover:bg-[var(--bg-soft)] hover:text-[var(--text)]'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span>Configurações</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLogoutClick}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--err)] hover:bg-[var(--err-soft)] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sair / Trocar Usuário</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 backdrop-blur-xs"
            style={{ backgroundColor: 'var(--scrim)' }}
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[var(--card)] border-r border-[var(--line)] h-full flex flex-col shadow-2xl z-10 text-[var(--text)]">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--line)]">
              <MicroLabLogo />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-[var(--muted)] hover:bg-[var(--bg-soft)] hover:text-[var(--text)] cursor-pointer"
                aria-label="Fechar menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-4 py-2.5 bg-[var(--bg-soft)] border-b border-[var(--line)] text-xs">
              <p className="font-bold text-[var(--text)] truncate">{userDisplayName}</p>
              <p className="text-[11px] font-semibold text-[var(--accent)]">{userDisplayRole}</p>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {navGroups.map((group) => (
                <div key={group.title}>
                  <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                    {group.title}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = currentRoute === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavClick(item.id)}
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium cursor-pointer ${
                            active
                              ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                              : 'text-[var(--text-soft)] hover:bg-[var(--bg-soft)] hover:text-[var(--text)]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="w-4 h-4 shrink-0" />
                            <span>{item.label}</span>
                          </span>
                          {typeof item.badge === 'number' && item.badge > 0 && (
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums ${
                                active
                                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                  : 'bg-[var(--bg-soft)] text-[var(--text-soft)] border border-[var(--line)]'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {canAccessRoute('configuracoes') && (
                <div>
                  <button
                    type="button"
                    onClick={() => handleNavClick('configuracoes')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium cursor-pointer ${
                      currentRoute === 'configuracoes'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'text-[var(--text-soft)] hover:bg-[var(--bg-soft)] hover:text-[var(--text)]'
                    }`}
                  >
                    <Settings className="w-4 h-4 shrink-0" />
                    <span>Configurações &amp; PWA</span>
                  </button>
                </div>
              )}
            </nav>
            <div className="p-3 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={handleLogoutClick}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-[var(--err)] hover:bg-[var(--err-soft)] cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sair / Trocar Usuário</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 print:pl-0 flex flex-col min-w-0 print:block print:bg-white print:text-black print:min-h-0 print:p-0">
        {/* Compact Top Header */}
        <header
          className="sticky top-0 z-20 h-14 lg:h-16 px-4 lg:px-6 flex items-center justify-between border-b border-[var(--line)] backdrop-blur-md print:hidden"
          style={{ backgroundColor: 'var(--header-bg)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[var(--text)] hover:bg-[var(--bg-soft)] cursor-pointer"
              aria-label="Abrir navegação"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden">
              <MicroLabLogo />
            </div>
            <div className="hidden lg:flex items-center gap-2 text-xs min-w-0">
              <span className="font-semibold truncate text-[var(--text)]">
                {userDisplayName}
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 bg-[var(--accent-soft)] text-[var(--accent)]">
                {userDisplayRole}
              </span>
              <span className="text-[var(--muted)]">·</span>
              <span
                className={`inline-flex items-center gap-1 font-medium truncate ${
                  syncStatus.error
                    ? 'text-[var(--err)]'
                    : syncStatus.loggedIn
                    ? 'text-[var(--ok)]'
                    : 'text-[var(--text-soft)]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                {syncStatus.busy ? (
                  'Sincronizando nuvem…'
                ) : (
                  <>
                    <span>{state.labProfile.lastSync}</span>
                    {syncStatus.pendingCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setPendingModalOpen(true)}
                        title="Inspecionar alterações pendentes de sincronização"
                        className="ml-0.5 underline decoration-dotted underline-offset-2 font-bold hover:opacity-80 cursor-pointer"
                      >
                        ({syncStatus.pendingCount} pend.)
                      </button>
                    )}
                  </>
                )}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <PWAInstallButton variant="header" />

            <button
              type="button"
              disabled={syncStatus.busy}
              onClick={() => void syncNow()}
              title={syncStatus.loggedIn ? 'Sincronizar com Firestore' : 'Salvar estado local'}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium border border-[var(--line)] bg-[var(--card)] text-[var(--text-soft)] hover:text-[var(--text)] hover:bg-[var(--bg-soft)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncStatus.busy ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">
                {syncStatus.busy ? 'Sincronizando…' : syncStatus.loggedIn ? 'Sincronizar Nuvem' : 'Sincronizar'}
              </span>
            </button>

            {canAccessRoute('nova-os') && (
              <button
                type="button"
                onClick={() => handleNavClick('nova-os')}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Nova OS</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLogoutClick}
              title="Sair / Trocar Usuário"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold border border-[var(--line)] bg-[var(--card)] text-[var(--err)] hover:bg-[var(--err-soft)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Sair / Trocar</span>
            </button>
          </div>
        </header>

        {logoutWarning && (
          <div className="mx-4 lg:mx-6 mt-3 rounded-xl bg-[var(--warn-soft)] border border-[var(--warn)]/40 px-4 py-2.5 text-xs font-semibold text-[var(--warn)] flex items-center gap-2 print:hidden">
            <AlertTriangle className="w-4 h-4 text-[var(--warn)] shrink-0" />
            <span>{logoutWarning}</span>
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 pb-20 lg:pb-8 max-w-[1440px] w-full mx-auto print:bg-white print:text-black print:min-h-0 print:p-0 print:max-w-none print:m-0">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-[var(--line)] grid print:hidden backdrop-blur-md"
        style={{
          backgroundColor: 'var(--header-bg)',
          gridTemplateColumns: `repeat(${Math.max(1, visibleMobileTabs.length)}, minmax(0, 1fr))`,
        }}
        aria-label="Navegação rápida"
      >
        {visibleMobileTabs.map((tab) => {
          const Icon = tab.icon;
          const active = currentRoute === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleNavClick(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                active ? 'text-[var(--accent)] font-semibold' : 'text-[var(--muted)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full px-1">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />
      <PWAUpdateBanner />
      <FloatingCalculator isDark={isGlobalDark} />
      <PendingSyncModal open={pendingModalOpen} onClose={() => setPendingModalOpen(false)} />
    </div>
  );
};
