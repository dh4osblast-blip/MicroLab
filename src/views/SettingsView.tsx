import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Cloud,
  CloudOff,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { ServiceCatalogItem, UserRole } from '../types/lab';
import { formatBRL, useLabStore } from '../store/useLabStore';
import {
  APP_VERSION_TAG,
  FIXED_SHORTCUTS,
  calcDiagTaxa,
  calcEffectivePricingFromConfig,
} from '../utils/pricing';
import { USER_ROLES } from '../utils/auth';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { PWAInstallButton } from '../components/PWAComponents';
import { PendingSyncModal } from '../components/PendingSyncModal';
import {
  GEMINI_BYOK_STORAGE_KEY,
  GEMINI_MODEL_ID,
  getGeminiByokKey,
  removeGeminiByokKey,
  saveGeminiByokKey,
  testGeminiByokKey,
} from '../services/geminiByok';
import { SystemThemeEditor } from '../components/SystemThemeEditor';

const DOW_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

const normKey = (s: string) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

async function resizeTechSignature400Png(file: File, removeLightBg = true): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagem inválido para assinatura.'));
      img.onload = () => {
        const maxWidth = 400;
        let w = img.width || maxWidth;
        let h = img.height || 140;
        if (w > maxWidth) {
          h = Math.max(1, Math.round((h * maxWidth) / w));
          w = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas indisponível neste navegador.'));
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        if (removeLightBg) {
          try {
            const imgData = ctx.getImageData(0, 0, w, h);
            const d = imgData.data;
            for (let i = 0; i < d.length; i += 4) {
              const alpha = d[i + 3];
              if (alpha === 0) continue;
              const r = d[i];
              const g = d[i + 1];
              const b = d[i + 2];
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;
              const maxDiff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
              if (lum >= 232 && maxDiff < 26) {
                d[i + 3] = 0;
              } else if (lum >= 200 && maxDiff < 26) {
                const factor = (232 - lum) / 32;
                d[i + 3] = Math.round(alpha * Math.max(0, Math.min(1, factor)));
              }
            }
            ctx.putImageData(imgData, 0, 0);
          } catch {
            // Fallback silently if pixel manipulation is blocked
          }
        }
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

interface NumericFieldProps {
  value: number | '';
  onCommit: (val: number | '') => void;
  min?: number;
  max?: number;
  step?: string | number;
  allowEmpty?: boolean;
  placeholder?: string;
  className?: string;
  decimals?: number;
}

const NumericField: React.FC<NumericFieldProps> = ({
  value,
  onCommit,
  min = 0,
  max,
  step = '0.01',
  allowEmpty = false,
  placeholder,
  className = '',
  decimals = 4,
}) => {
  const formatProp = (v: number | '') => {
    if (v === '' || v === undefined || v === null) return '';
    const rounded = Number(Number(v).toFixed(decimals));
    return Number.isFinite(rounded) ? String(rounded) : '';
  };

  const [draft, setDraft] = useState<string>(() => formatProp(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(formatProp(value));
    }
  }, [value]);

  const clampNum = (n: number) => {
    let res = Math.max(min, n);
    if (max !== undefined) res = Math.min(max, res);
    return res;
  };

  const commitValue = (raw: string) => {
    const clean = raw.replace(',', '.').trim();
    if (clean === '') {
      if (allowEmpty) {
        onCommit('');
      } else {
        const fallback = clampNum(0);
        setDraft(String(fallback));
        onCommit(fallback);
      }
      return;
    }
    const num = Number(clean);
    if (!Number.isFinite(num)) {
      setDraft(formatProp(value));
      return;
    }
    const clamped = clampNum(num);
    setDraft(formatProp(clamped));
    onCommit(clamped);
  };

  return (
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      value={draft}
      placeholder={placeholder}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        const clean = next.replace(',', '.').trim();
        if (clean === '' && allowEmpty) {
          onCommit('');
          return;
        }
        if (clean !== '' && !clean.endsWith('.') && !clean.endsWith('-')) {
          const parsed = Number(clean);
          if (Number.isFinite(parsed)) {
            onCommit(clampNum(parsed));
          }
        }
      }}
      onBlur={() => {
        focusedRef.current = false;
        commitValue(draft);
      }}
      className={className}
    />
  );
};

export const SettingsView: React.FC = () => {
  const {
    state,
    currentUser,
    syncStatus,
    firebaseConfig,
    pendingAccountSwitch,
    updateLabConfig,
    setWeekdayHours,
    setWorkdaysHours,
    setQuickFixedExpense,
    addFixedExpense,
    updateFixedExpense,
    toggleFixedExpense,
    deleteFixedExpense,
    addDeliveryZone,
    deleteDeliveryZone,
    restoreOfficialPricingDefaults,
    addAppUser,
    resetAppUserPin,
    deleteAppUser,
    addTechnician,
    deleteTechnician,
    addSeller,
    deleteSeller,
    addServiceCatalog,
    updateServiceCatalog,
    deleteServiceCatalog,
    configureFirebase,
    clearFirebaseConfig,
    requestCloudSignIn,
    confirmAccountSwitch,
    signOutCloud,
    syncNow,
    exportBackupJson,
    importBackupJson,
    factoryResetLocalDb,
  } = useLabStore();
  const isOnline = useOnlineStatus();

  const cfg = state.cfg;
  const eff = calcEffectivePricingFromConfig(cfg, state.fixos);
  const isManual = eff.isManual;
  const diagTaxaVal = calcDiagTaxa(cfg);

  // Firebase config & login state
  const [configSnippet, setConfigSnippet] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState(firebaseConfig.apiKey || '');
  const [projectIdInput, setProjectIdInput] = useState(firebaseConfig.projectId || '');
  const [configFeedback, setConfigFeedback] = useState('');
  const [configError, setConfigError] = useState('');
  const [confirmClearConfig, setConfirmClearConfig] = useState(false);
  const [pendingModalOpen, setPendingModalOpen] = useState(false);

  const [emailInput, setEmailInput] = useState(syncStatus.email || '');
  const [passwordInput, setPasswordInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authFeedback, setAuthFeedback] = useState('');
  const [authError, setAuthError] = useState('');

  // Backup JSON & Factory Reset state (double confirmation)
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupFeedback, setBackupFeedback] = useState('');
  const [backupError, setBackupError] = useState('');
  const [resetStep, setResetStep] = useState<0 | 1 | 2>(0);
  const [resetAckChecked, setResetAckChecked] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  // Restore official defaults inline confirmation
  const [confirmRestoreDefaults, setConfirmRestoreDefaults] = useState(false);
  const [defaultsRestoredMsg, setDefaultsRestoredMsg] = useState(false);

  // Seg-Sex batch input
  const [workdaysBatch, setWorkdaysBatch] = useState<string>('');

  // CRUD Despesas Fixas state
  const [newFixoNome, setNewFixoNome] = useState('');
  const [newFixoValor, setNewFixoValor] = useState('');
  const [newFixoCat, setNewFixoCat] = useState<string>(cfg.catDesp?.[0] || 'Outros');
  const [newFixoDia, setNewFixoDia] = useState('1');

  // Delivery zones & payment methods state
  const [newBairro, setNewBairro] = useState('');
  const [newEntregaValor, setNewEntregaValor] = useState('');
  const [newForma, setNewForma] = useState('');

  // Usuários (RBAC PIN) CRUD state
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('Atendente');
  const [newUserPin, setNewUserPin] = useState('');
  const [userActionBusy, setUserActionBusy] = useState(false);
  const [userFeedback, setUserFeedback] = useState('');
  const [userError, setUserError] = useState('');
  const [resetPinTargetId, setResetPinTargetId] = useState<string | null>(null);
  const [resetPinValue, setResetPinValue] = useState('');

  // Equipe (Técnicos & Vendedores) CRUD state
  const [newTechName, setNewTechName] = useState('');
  const [newTechTel, setNewTechTel] = useState('');
  const [newSellerName, setNewSellerName] = useState('');
  const [newSellerTel, setNewSellerTel] = useState('');

  // Catálogo de Serviços (`servicos`) CRUD state
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [svcNome, setSvcNome] = useState('');
  const [svcCat, setSvcCat] = useState('Hardware / Módulo');
  const [svcTempo, setSvcTempo] = useState('1');
  const [svcCons, setSvcCons] = useState('3');
  const [svcPeca, setSvcPeca] = useState('');
  const [svcGar, setSvcGar] = useState('90');
  const [svcMercado, setSvcMercado] = useState('');
  const [confirmDeleteSvcId, setConfirmDeleteSvcId] = useState<string | null>(null);
  const [svcFeedback, setSvcFeedback] = useState('');

  // Assinatura Digital do Técnico state
  const techSigInputRef = useRef<HTMLInputElement | null>(null);
  const [techSigError, setTechSigError] = useState('');
  const [techSigFeedback, setTechSigFeedback] = useState('');
  const [removeWhiteBgOnSig, setRemoveWhiteBgOnSig] = useState(true);

  // IA de Bancada · Google Gemini (BYOK — Local Only)
  const [geminiKeyInput, setGeminiKeyInput] = useState(() => getGeminiByokKey());
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [geminiHasSavedKey, setGeminiHasSavedKey] = useState(() => Boolean(getGeminiByokKey()));
  const [geminiTesting, setGeminiTesting] = useState(false);
  const [geminiFeedback, setGeminiFeedback] = useState('');
  const [geminiWarning, setGeminiWarning] = useState('');
  const [geminiError, setGeminiError] = useState('');

  const handleSaveGeminiKey = (e: React.FormEvent) => {
    e.preventDefault();
    setGeminiFeedback('');
    setGeminiWarning('');
    setGeminiError('');
    const trimmed = geminiKeyInput.trim();
    if (!trimmed) {
      setGeminiError('Informe uma chave API do Google AI Studio antes de salvar.');
      return;
    }
    saveGeminiByokKey(trimmed);
    setGeminiKeyInput(trimmed);
    setGeminiHasSavedKey(true);
    setGeminiFeedback('Chave Gemini (BYOK) salva exclusivamente neste navegador.');
  };

  const handleTestGeminiKey = async () => {
    setGeminiFeedback('');
    setGeminiWarning('');
    setGeminiError('');
    const candidate = geminiKeyInput.trim() || getGeminiByokKey();
    if (!candidate) {
      setGeminiError('Cole ou salve uma chave API Gemini antes de testar.');
      return;
    }
    setGeminiTesting(true);
    const res = await testGeminiByokKey(candidate);
    setGeminiTesting(false);
    if (res.ok) {
      saveGeminiByokKey(candidate);
      setGeminiKeyInput(candidate);
      setGeminiHasSavedKey(true);
      setGeminiFeedback(`${res.message} Chave salva localmente neste navegador.`);
    } else if (res.overloaded) {
      setGeminiWarning(res.message);
    } else {
      setGeminiError(res.message);
    }
  };

  const handleRemoveGeminiKey = () => {
    removeGeminiByokKey();
    setGeminiKeyInput('');
    setGeminiHasSavedKey(false);
    setGeminiWarning('');
    setGeminiError('');
    setGeminiFeedback('Chave Gemini (BYOK) removida deste dispositivo.');
  };

  const handleSaveFirebaseConfig = (e: React.FormEvent) => {
    e.preventDefault();
    setConfigFeedback('');
    setConfigError('');
    try {
      if (configSnippet.trim()) {
        configureFirebase(configSnippet.trim());
        setConfigSnippet('');
      } else {
        configureFirebase({ apiKey: apiKeyInput, projectId: projectIdInput });
      }
      setConfigFeedback('Configuração do Firebase salva com segurança neste navegador.');
    } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Falha ao salvar configuração Firebase.');
    }
  };

  const handleClearFirebaseConfig = () => {
    clearFirebaseConfig();
    setApiKeyInput('');
    setProjectIdInput('');
    setConfigSnippet('');
    setPasswordInput('');
    setConfirmClearConfig(false);
    setConfigFeedback('Configuração e sessão Firebase removidas deste dispositivo.');
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthFeedback('');
    if (!emailInput.trim() || !passwordInput) {
      setAuthError('Informe e-mail e senha cadastrados no Firebase Auth.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await requestCloudSignIn(emailInput.trim(), passwordInput);
      setPasswordInput('');
      if (res.switchedDirectly) {
        setAuthFeedback('Sessão autenticada e sincronização iniciada no namespace isolado do usuário.');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Falha ao autenticar no Firebase.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDownloadBackup = () => {
    setBackupError('');
    const jsonText = exportBackupJson();
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `microlab-os-backup-lgpd-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setBackupFeedback('Backup JSON exportado sem senhas ou padrões de desbloqueio (LGPD).');
    window.setTimeout(() => setBackupFeedback(''), 4000);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError('');
    setBackupFeedback('');
    try {
      const text = await file.text();
      const res = importBackupJson(text);
      if (res.ok) {
        setBackupFeedback('Backup JSON restaurado no armazenamento isolado atual!');
      } else {
        setBackupError(res.error || 'Arquivo inválido.');
      }
    } catch {
      setBackupError('Não foi possível ler o arquivo selecionado.');
    } finally {
      e.target.value = '';
    }
  };

  const handleFactoryReset = () => {
    if (!resetAckChecked || resetStep !== 2) return;
    factoryResetLocalDb();
    setResetStep(0);
    setResetAckChecked(false);
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 3500);
  };

  const handleAddFixo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFixoNome.trim()) return;
    addFixedExpense({
      nome: newFixoNome.trim(),
      valor: Math.max(0, Number(newFixoValor.replace(',', '.')) || 0),
      cat: newFixoCat || 'Outros',
      dia: Math.max(1, Math.min(28, parseInt(newFixoDia, 10) || 1)),
      ativo: true,
    });
    setNewFixoNome('');
    setNewFixoValor('');
    setNewFixoDia('1');
  };

  const handleAddDeliveryZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBairro.trim()) return;
    addDeliveryZone(newBairro.trim(), Math.max(0, Number(newEntregaValor.replace(',', '.')) || 0));
    setNewBairro('');
    setNewEntregaValor('');
  };

  const handleAddForma = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newForma.trim();
    if (!clean) return;
    if (cfg.formas.some((f) => normKey(f) === normKey(clean))) {
      setNewForma('');
      return;
    }
    updateLabConfig((prev) => ({
      ...prev,
      formas: [...prev.formas, clean],
    }));
    setNewForma('');
  };

  const handleRemoveForma = (index: number) => {
    if (cfg.formas.length <= 1) return;
    updateLabConfig((prev) => ({
      ...prev,
      formas: prev.formas.filter((_, idx) => idx !== index),
    }));
  };

  const handleConfirmRestoreDefaults = () => {
    restoreOfficialPricingDefaults();
    setConfirmRestoreDefaults(false);
    setDefaultsRestoredMsg(true);
    window.setTimeout(() => setDefaultsRestoredMsg(false), 3500);
  };

  const handleCreateAppUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError('');
    setUserFeedback('');
    setUserActionBusy(true);
    try {
      const res = await addAppUser(newUserName, newUserRole, newUserPin.replace(/\D/g, ''));
      if (!res.ok) {
        setUserError(res.error || 'Não foi possível criar o usuário.');
        return;
      }
      setUserFeedback(`Usuário "${newUserName.trim()}" (${newUserRole}) cadastrado com hash PBKDF2-SHA256.`);
      setNewUserName('');
      setNewUserPin('');
      window.setTimeout(() => setUserFeedback(''), 4000);
    } finally {
      setUserActionBusy(false);
    }
  };

  const handleConfirmResetUserPin = async (userId: string, userName: string) => {
    setUserError('');
    setUserFeedback('');
    setUserActionBusy(true);
    try {
      const res = await resetAppUserPin(userId, resetPinValue.replace(/\D/g, ''));
      if (!res.ok) {
        setUserError(res.error || 'Não foi possível redefinir o PIN.');
        return;
      }
      setResetPinTargetId(null);
      setResetPinValue('');
      setUserFeedback(`PIN de "${userName}" redefinido com sucesso.`);
      window.setTimeout(() => setUserFeedback(''), 4000);
    } finally {
      setUserActionBusy(false);
    }
  };

  const handleDeleteAppUser = (userId: string, userName: string) => {
    setUserError('');
    setUserFeedback('');
    const res = deleteAppUser(userId);
    if (!res.ok) {
      setUserError(res.error || 'Não foi possível excluir o usuário.');
      return;
    }
    setUserFeedback(`Usuário "${userName}" removido.`);
    window.setTimeout(() => setUserFeedback(''), 3500);
  };

  const handleAddTechnician = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTechName.trim()) return;
    addTechnician({ nome: newTechName.trim(), tel: newTechTel.trim() });
    setNewTechName('');
    setNewTechTel('');
  };

  const handleAddSeller = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSellerName.trim()) return;
    addSeller({ nome: newSellerName.trim(), tel: newSellerTel.trim() });
    setNewSellerName('');
    setNewSellerTel('');
  };

  const resetServiceForm = () => {
    setEditingServiceId(null);
    setSvcNome('');
    setSvcCat('Hardware / Módulo');
    setSvcTempo('1');
    setSvcCons('3');
    setSvcPeca('');
    setSvcGar('90');
    setSvcMercado('');
  };

  const handleEditService = (item: ServiceCatalogItem) => {
    setEditingServiceId(item.id);
    setSvcNome(item.nome);
    setSvcCat(item.cat || 'Hardware / Módulo');
    setSvcTempo(String(item.tempo ?? 1));
    setSvcCons(String(item.cons ?? 0));
    setSvcPeca(item.peca || '');
    setSvcGar(item.gar || '');
    setSvcMercado(item.mercado > 0 ? String(item.mercado) : '');
  };

  const handleSaveService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!svcNome.trim()) return;
    const payload: Omit<ServiceCatalogItem, 'id'> = {
      nome: svcNome.trim(),
      cat: svcCat.trim() || 'Hardware / Módulo',
      tempo: Math.max(0.25, Number(svcTempo.replace(',', '.')) || 1),
      cons: Math.max(0, Number(svcCons.replace(',', '.')) || 0),
      peca: svcPeca.trim(),
      gar: svcGar.trim() || String(state.cfg.garantiaDias || 90),
      mercado: Math.max(0, Number(svcMercado.replace(',', '.')) || 0),
    };
    if (editingServiceId) {
      updateServiceCatalog(editingServiceId, payload);
      setSvcFeedback(`Serviço "${payload.nome}" atualizado.`);
    } else {
      addServiceCatalog(payload);
      setSvcFeedback(`Serviço "${payload.nome}" adicionado ao catálogo.`);
    }
    resetServiceForm();
    window.setTimeout(() => setSvcFeedback(''), 3500);
  };

  if (currentUser?.nivel !== 'Administrador') {
    return (
      <div className="max-w-xl rounded-2xl bg-[var(--card)] p-6 border border-[var(--line)] space-y-3">
        <div className="flex items-center gap-2.5 text-[var(--warn)]">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <h1 className="text-base font-bold text-[var(--text)]">Acesso restrito a Administradores</h1>
        </div>
        <p className="text-xs text-[var(--text-soft)] leading-relaxed">
          As configurações financeiras, margens, parâmetros de precificação, usuários PIN e nuvem Firebase são exclusivas para o nível <strong>Administrador</strong>.
        </p>
        {currentUser && (
          <p className="text-[11px] text-[var(--muted)]">
            Sessão ativa: <strong>{currentUser.nome}</strong> · {currentUser.nivel}
          </p>
        )}
      </div>
    );
  }

  const renderSyncBadge = () => {
    if (!isOnline) {
      return (
        <span className="px-2.5 py-1 rounded-lg bg-[var(--warn-soft)] text-[var(--warn)] text-[11px] font-bold">
          Offline (Cache local ativo)
        </span>
      );
    }
    if (!syncStatus.configured) {
      return (
        <span className="px-2.5 py-1 rounded-lg bg-[var(--bg-soft)] text-[var(--muted)] text-[11px] font-bold">
          Não configurado
        </span>
      );
    }
    if (!syncStatus.loggedIn) {
      return (
        <span className="px-2.5 py-1 rounded-lg bg-[var(--warn-soft)] text-[var(--warn)] text-[11px] font-bold">
          Configurado, sem login
        </span>
      );
    }
    if (syncStatus.busy) {
      return (
        <span className="px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-bold">
          Sincronizando…
        </span>
      );
    }
    if (syncStatus.error) {
      return (
        <span className="px-2.5 py-1 rounded-lg bg-[var(--err-soft)] text-[var(--err)] text-[11px] font-bold">
          Erro na sincronização
        </span>
      );
    }
    const mins = syncStatus.lastSyncAt ? Math.max(0, Math.round((Date.now() - syncStatus.lastSyncAt) / 60000)) : null;
    return (
      <span className="px-2.5 py-1 rounded-lg bg-[var(--ok-soft)] text-[var(--ok)] text-[11px] font-bold">
        {mins === null ? 'Conectado' : mins === 0 ? 'Sincronizado agora' : `Sincronizado há ${mins} min`}
      </span>
    );
  };

  const inputClass =
    'w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-semibold text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none tabular-nums';

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h1 className="text-lg sm:text-xl font-bold text-[var(--text)]">Configurações, Precificação &amp; Nuvem</h1>
        <p className="text-xs text-[var(--muted)]">
          Aparência global do sistema, parâmetros financeiros editáveis (v17), PIX EMV, entrega por bairro, sincronização Firebase e PWA
        </p>
      </div>

      {/* Aparência & Tema Global */}
      <SystemThemeEditor />

      {/* PWA Install & Connectivity Card */}
      <div className="rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              {isOnline ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5 text-[var(--warn)]" />}
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--text)]">Progressive Web App (Offline-First)</h2>
              <p className="text-xs text-[var(--muted)]">
                Conectividade:{' '}
                <strong className={isOnline ? 'text-[var(--ok)]' : 'text-[var(--warn)]'}>
                  {isOnline ? 'Online · Service Worker ativo' : 'Offline · Operando via cache local'}
                </strong>
              </p>
            </div>
          </div>
          <PWAInstallButton variant="settings" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--line)] text-xs">
          <div className="rounded-xl bg-[var(--bg-soft)] p-3 border border-[var(--line)]">
            <span className="text-[var(--muted)] block text-[11px]">Namespace Isolado Atual</span>
            <strong className="text-[var(--text)] inline-flex items-center gap-1 mt-0.5 font-mono text-[11px] break-all">
              <Database className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              {syncStatus.storageKey}
            </strong>
          </div>
          <div className="rounded-xl bg-[var(--bg-soft)] p-3 border border-[var(--line)]">
            <span className="text-[var(--muted)] block text-[11px]">Última Sincronização</span>
            <strong className="text-[var(--text)] block mt-0.5">{state.labProfile.lastSync}</strong>
          </div>
          <button
            type="button"
            onClick={() => setPendingModalOpen(true)}
            title="Clique para inspecionar alterações pendentes de sincronização"
            className="rounded-xl bg-[var(--bg-soft)] hover:bg-[var(--accent-soft)] p-3 border border-[var(--line)] hover:border-[var(--accent)]/40 text-left transition-colors cursor-pointer group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--muted)] block text-[11px]">Alterações Pendentes / Registros</span>
              <span className="text-[10px] font-bold text-[var(--accent)] group-hover:underline">
                Ver fila
              </span>
            </div>
            <strong className="text-[var(--text)] tabular-nums block mt-0.5">
              {syncStatus.pendingCount} pend. · {state.orders.length} OS · {state.parts.length} Peças
            </strong>
          </button>
        </div>
      </div>

      {/* Card PIX & Recebedor */}
      <div className="rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="text-sm font-bold text-[var(--text)]">Chave PIX &amp; Dados do Recebedor (BR Code EMV)</h2>
          </div>
          <span className="text-[11px] font-semibold text-[var(--ok)] bg-[var(--ok-soft)] px-2.5 py-0.5 rounded-lg">
            Ativo no PDV &amp; Modal PIX
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">Chave Pix</label>
            <input
              value={cfg.pixKey}
              onChange={(e) => updateLabConfig({ pixKey: e.target.value })}
              onBlur={(e) => updateLabConfig({ pixKey: e.target.value.trim() })}
              placeholder="(71) 99129-3552 ou CNPJ/EVP"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-mono font-semibold text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">Nome do Recebedor</label>
            <input
              value={cfg.pixNome}
              onChange={(e) => updateLabConfig({ pixNome: e.target.value })}
              onBlur={(e) => updateLabConfig({ pixNome: e.target.value.trim() })}
              maxLength={40}
              placeholder="MicroLab Assistencia Tecnica"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">Cidade (Sem acentos, até 15 chars)</label>
            <input
              value={cfg.pixCid}
              onChange={(e) => updateLabConfig({ pixCid: e.target.value })}
              onBlur={(e) => updateLabConfig({ pixCid: e.target.value.trim().toUpperCase() })}
              maxLength={15}
              placeholder="SALVADOR"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] uppercase placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>
        <p className="text-[11px] text-[var(--muted)]">
          Usados no gerador de PIX EMV (CRC16-CCITT). Confira um código no app do seu banco antes de cobrar clientes.
        </p>
      </div>

      {/* Card Financeiro: Como o Preço é Formado (4 subcards numerados + Modo Manual + Restaurar Padrões) */}
      <div className="rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[var(--accent)]" />
              <h2 className="text-sm font-bold text-[var(--text)]">Financeiro: Como o Preço é Formado</h2>
              {isManual && (
                <span className="px-2 py-0.5 rounded bg-[var(--warn-soft)] border border-[var(--warn)]/30 text-[var(--warn)] text-[10px] font-bold">
                  Modo manual ativo
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
              Hora técnica em uso: <strong className="text-[var(--text)]">{formatBRL(eff.hourlyRate)}/h</strong> · custo
              indireto: <strong className="text-[var(--text)]">{formatBRL(eff.indirectHourlyRate)}/h</strong> · retenções:{' '}
              <strong className="text-[var(--accent)]">{eff.totalRetentionPct.toFixed(1)}%</strong> · meta lucro:{' '}
              <strong className="text-[var(--ok)]">{eff.profitMarginPct.toFixed(1)}%</strong>.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!confirmRestoreDefaults ? (
              <button
                type="button"
                onClick={() => setConfirmRestoreDefaults(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Restaurar padrões oficiais</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded-xl bg-[var(--warn-soft)] border border-[var(--warn)]/30 px-2.5 py-1.5">
                <span className="text-[11px] font-semibold text-[var(--warn)]">Restaurar padrões?</span>
                <button
                  type="button"
                  onClick={handleConfirmRestoreDefaults}
                  className="px-2 py-1 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[10px] font-bold hover:brightness-110 cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRestoreDefaults(false)}
                  className="px-2 py-1 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[var(--text-soft)] text-[10px] font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>

        {defaultsRestoredMsg && (
          <div className="rounded-xl bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-3.5 py-2 text-xs font-semibold text-[var(--ok)] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Parâmetros financeiros e operacionais restaurados para os valores oficiais da MicroLab.</span>
          </div>
        )}

        {/* Subcard 1 — Capacidade da bancada */}
        <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[var(--text)] flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  1
                </span>
                <span>Capacidade da bancada (seu tempo)</span>
              </h3>
              <p className="text-[11px] text-[var(--muted)] mt-0.5">
                Quantas horas por semana você trabalha na bancada e quanto vale sua hora técnica? (0h = Folga)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {DOW_SHORT.map((label, dowIdx) => {
              const hVal = cfg.horas?.[dowIdx] ?? 0;
              return (
                <div key={label} className="rounded-xl bg-[var(--card)] p-2 border border-[var(--line)]">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-bold text-[var(--text-soft)]">{label}</span>
                    {hVal === 0 && (
                      <span className="px-1.5 py-0.2 rounded bg-[var(--bg-soft)] text-[var(--muted)] text-[9px] font-bold">
                        Folga
                      </span>
                    )}
                  </div>
                  <NumericField
                    min={0}
                    max={24}
                    step="0.5"
                    value={hVal}
                    onCommit={(val) => setWeekdayHours(dowIdx, Number(val) || 0)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2 py-1 text-xs font-bold text-[var(--text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              );
            })}

            <div className="rounded-xl bg-[var(--accent-soft)] p-2 border border-[var(--accent)]/35">
              <span className="text-[10px] font-bold text-[var(--accent)] block mb-1">Seg–Sex (lote)</span>
              <input
                type="number"
                min={0}
                max={24}
                step="0.5"
                placeholder="h"
                value={workdaysBatch}
                onChange={(e) => {
                  const raw = e.target.value;
                  setWorkdaysBatch(raw);
                  if (raw !== '') {
                    const num = Number(raw.replace(',', '.'));
                    if (Number.isFinite(num)) {
                      setWorkdaysHours(num);
                    }
                  }
                }}
                className="w-full rounded-lg border border-[var(--accent)]/35 bg-[var(--card)] px-2 py-1 text-xs font-bold text-[var(--text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Taxa de ocupação faturável (%)
              </label>
              <NumericField
                min={0}
                max={100}
                step="1"
                value={Number(((cfg.ocup || 0) * 100).toFixed(2))}
                onCommit={(val) =>
                  updateLabConfig({ ocup: Math.max(0, Math.min(1, (Number(val) || 0) / 100)) })
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Pró-labore mensal desejado (R$)
              </label>
              <NumericField
                min={0}
                step="10"
                value={cfg.proLabore}
                onCommit={(val) => updateLabConfig({ proLabore: Math.max(0, Number(val) || 0) })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Piso mínimo da hora técnica (R$)
              </label>
              <NumericField
                min={0}
                step="1"
                value={cfg.horaMin}
                onCommit={(val) => updateLabConfig({ horaMin: Math.max(0, Number(val) || 0) })}
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)] text-[11px] text-[var(--text-soft)]">
            <span>
              Bancada: <strong className="tabular-nums">{eff.metrics.weeklyHours.toFixed(1)}h/sem</strong> (
              <strong className="tabular-nums">{eff.metrics.monthlyHours.toFixed(2)}h/mês</strong>) · Pró-labore ÷
              faturáveis = <strong className="tabular-nums">{formatBRL(eff.metrics.proLaboreHourlyRaw)}/h</strong>
            </span>
            <span className="font-semibold text-[var(--text)] tabular-nums">
              Horas faturáveis/mês: <strong className="text-[var(--accent)]">{eff.metrics.billableHours.toFixed(2)}h</strong> ·
              Hora técnica: <strong className="text-[var(--accent)]">{formatBRL(eff.hourlyRate)}/h</strong>
              {isManual && <span className="text-[var(--warn)]"> (modo manual)</span>}
            </span>
          </div>
        </div>

        {/* Subcard 2 — Estrutura fixa & CRUD de Despesas Fixas */}
        <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-4 space-y-3">
          <div>
            <h3 className="text-xs font-bold text-[var(--text)] flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                2
              </span>
              <span>Estrutura fixa do laboratório (rateio indireto &amp; custos fixos)</span>
            </h3>
            <p className="text-[11px] text-[var(--muted)] mt-0.5">
              Quanto custa manter a MicroLab aberta por mês? Os atalhos abaixo sincronizam diretamente com a lista de custos fixos.
            </p>
          </div>

          {/* 4 atalhos rápidos v17 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {FIXED_SHORTCUTS.map((sc) => {
              const found = state.fixos.find((x) => normKey(x.nome) === normKey(sc.nome));
              return (
                <div key={sc.nome}>
                  <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1 truncate" title={sc.nome}>
                    {sc.nome} (R$/mês)
                  </label>
                  <NumericField
                    min={0}
                    step="0.01"
                    value={found ? found.valor : ''}
                    allowEmpty
                    placeholder="0,00"
                    onCommit={(val) => setQuickFixedExpense(sc.nome, sc.cat, Number(val) || 0)}
                    className={inputClass}
                  />
                </div>
              );
            })}
          </div>

          {eff.fixedCosts === 0 && (
            <div className="rounded-xl bg-[var(--warn-soft)] border border-[var(--warn)]/35 px-3 py-2 text-xs font-semibold text-[var(--warn)] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Custos fixos zerados: o custo indireto/hora está em R$ 0,00 nos orçamentos.</span>
            </div>
          )}

          {/* Lista CRUD completa de Despesas Fixas */}
          <div className="rounded-xl bg-[var(--card)] border border-[var(--line)] overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[var(--bg-soft)] border-b border-[var(--line)] flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[var(--text)]">
                Lista completa de custos fixos ({state.fixos.length})
              </span>
              <span className="text-[11px] text-[var(--muted)]">
                Itens pausados não entram no rateio por hora nem no lançamento automático mensal
              </span>
            </div>

            {state.fixos.length > 0 ? (
              <div className="divide-y divide-[var(--line)]">
                {state.fixos.map((fx) => (
                  <div
                    key={fx.id}
                    className={`p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs ${
                      fx.ativo === false ? 'bg-[var(--bg-soft)] opacity-70' : ''
                    }`}
                  >
                    <div className="sm:col-span-4">
                      <input
                        value={fx.nome}
                        onChange={(e) => updateFixedExpense(fx.id, { nome: e.target.value })}
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <NumericField
                        min={0}
                        step="0.01"
                        value={fx.valor}
                        onCommit={(val) => updateFixedExpense(fx.id, { valor: Number(val) || 0 })}
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-1.5 text-xs font-bold text-[var(--text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <select
                        value={fx.cat}
                        onChange={(e) => updateFixedExpense(fx.id, { cat: e.target.value })}
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2 py-1.5 text-xs text-[var(--text-soft)] focus:outline-none focus:border-[var(--accent)]"
                      >
                        {cfg.catDesp.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2 flex items-center gap-1">
                      <span className="text-[10px] text-[var(--muted)] shrink-0">Dia</span>
                      <NumericField
                        min={1}
                        max={28}
                        step="1"
                        decimals={0}
                        value={fx.dia}
                        onCommit={(val) =>
                          updateFixedExpense(fx.id, { dia: Math.max(1, Math.min(28, Number(val) || 1)) })
                        }
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2 py-1.5 text-xs font-semibold text-[var(--text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleFixedExpense(fx.id)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                          fx.ativo !== false
                            ? 'bg-[var(--ok-soft)] text-[var(--ok)]'
                            : 'bg-[var(--bg-soft)] text-[var(--muted)] border border-[var(--line)]'
                        }`}
                      >
                        {fx.ativo !== false ? 'Ativo' : 'Pausado'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteFixedExpense(fx.id)}
                        title="Excluir custo fixo"
                        className="p-1.5 rounded-lg text-[var(--err)] hover:bg-[var(--err-soft)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 text-center text-xs text-[var(--muted)]">
                Nenhum custo fixo cadastrado. Adicione abaixo para compor o custo indireto por hora.
              </div>
            )}

            <form
              onSubmit={handleAddFixo}
              className="p-3 bg-[var(--bg-soft)] border-t border-[var(--line)] grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
            >
              <div className="sm:col-span-4">
                <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Novo custo fixo</label>
                <input
                  required
                  value={newFixoNome}
                  onChange={(e) => setNewFixoNome(e.target.value)}
                  placeholder="Ex.: Aluguel, Sistema, Contador"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Valor (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={newFixoValor}
                  onChange={(e) => setNewFixoValor(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Categoria</label>
                <select
                  value={newFixoCat}
                  onChange={(e) => setNewFixoCat(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1.5 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                >
                  {cfg.catDesp.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Dia (1–28)</label>
                <input
                  type="number"
                  min="1"
                  max="28"
                  value={newFixoDia}
                  onChange={(e) => setNewFixoDia(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar</span>
                </button>
              </div>
            </form>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)] text-[11px] text-[var(--text-soft)]">
            <span>
              Ponto de equilíbrio mensal: <strong className="tabular-nums">{formatBRL(eff.metrics.breakEvenTarget)}</strong> (Fixos + Pró-labore)
            </span>
            <span className="font-semibold text-[var(--text)] tabular-nums">
              Custo fixo mensal: <strong>{formatBRL(eff.fixedCosts)}</strong> · Custo indireto/h:{' '}
              <strong className="text-[var(--accent)]">{formatBRL(eff.indirectHourlyRate)}/h</strong>
              {isManual && <span className="text-[var(--warn)]"> (modo manual)</span>}
            </span>
          </div>
        </div>

        {/* Subcard 3 — Blindagem e taxas sobre a venda */}
        <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-4 space-y-3">
          <div>
            <h3 className="text-xs font-bold text-[var(--text)] flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                3
              </span>
              <span>Blindagem e taxas sobre a venda (%)</span>
            </h3>
            <p className="text-[11px] text-[var(--muted)] mt-0.5">
              Qual fatia de cada orçamento precisa ser retida para não dar prejuízo e proteger o caixa?
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Taxa média de recebimento (%) — Pix/cartão
              </label>
              <NumericField
                min={0}
                max={30}
                step="0.1"
                value={Number(((cfg.taxaPag || 0) * 100).toFixed(2))}
                onCommit={(val) => updateLabConfig({ taxaPag: Math.max(0, (Number(val) || 0) / 100) })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Reserva de garantia / retrabalho (%)
              </label>
              <NumericField
                min={0}
                max={30}
                step="0.1"
                value={Number(((cfg.reservaGar || 0) * 100).toFixed(2))}
                onCommit={(val) => updateLabConfig({ reservaGar: Math.max(0, (Number(val) || 0) / 100) })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Reserva de Capital de Giro (%)
              </label>
              <NumericField
                min={0}
                max={40}
                step="0.1"
                value={Number(((cfg.reservaCap || 0) * 100).toFixed(2))}
                onCommit={(val) => updateLabConfig({ reservaCap: Math.max(0, (Number(val) || 0) / 100) })}
                className={inputClass}
              />
            </div>
          </div>

          <p className="text-[11px] text-[var(--muted)]">
            Taxa de recebimento e reserva de garantia entram no preço mínimo e no sugerido (e alimentam o Cofre de
            Garantia). A Reserva de Capital de Giro NÃO entra no preço: ela apenas separa parte do que foi recebido no
            Envelope 3 do caixa.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)] text-[11px] font-semibold text-[var(--text)] tabular-nums">
            <span>
              Retenção total sobre venda:{' '}
              <strong className="text-[var(--accent)]">{eff.totalRetentionPct.toFixed(1)}%</strong>
              {isManual && <span className="text-[var(--warn)]"> (modo manual)</span>}
            </span>
            <span>
              Capital de giro (pós-recebimento):{' '}
              <strong className="text-[var(--ok)]">{eff.workingCapitalPct.toFixed(1)}%</strong>
            </span>
          </div>
        </div>

        {/* Subcard 4 — Metas de lucro, curva contínua de peças e arredondamento */}
        <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-4 space-y-3">
          <div>
            <h3 className="text-xs font-bold text-[var(--text)] flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                4
              </span>
              <span>Metas de lucro, curva contínua de peças e arredondamento</span>
            </h3>
            <p className="text-[11px] text-[var(--muted)] mt-0.5">
              Quanto a empresa precisa lucrar além do pró-labore e como o estoque calcula a revenda de peças?
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Meta de lucro líquida sobre serviços (%)
              </label>
              <NumericField
                min={0}
                max={80}
                step="0.5"
                value={Number(((cfg.preco?.margem || 0) * 100).toFixed(2))}
                onCommit={(val) =>
                  updateLabConfig((prev) => ({
                    ...prev,
                    preco: { ...prev.preco, margem: Math.max(0, (Number(val) || 0) / 100) },
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Limite entre faixas de peça (R$)
              </label>
              <NumericField
                min={0.01}
                step="1"
                value={cfg.margem.limite}
                onCommit={(val) =>
                  updateLabConfig((prev) => ({
                    ...prev,
                    margem: { ...prev.margem, limite: Math.max(0.01, Number(val) || 50) },
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Custo-teto peças caras (R$)
              </label>
              <NumericField
                min={1}
                step="10"
                value={cfg.margem.teto}
                onCommit={(val) =>
                  updateLabConfig((prev) => ({
                    ...prev,
                    margem: { ...prev.margem, teto: Math.max(prev.margem.limite, Number(val) || 500) },
                  }))
                }
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Baratas (R$ 0): margem máx. (%)
              </label>
              <NumericField
                min={0}
                step="1"
                value={cfg.margem.baixaMax}
                onCommit={(val) =>
                  updateLabConfig((prev) => ({
                    ...prev,
                    margem: { ...prev.margem, baixaMax: Math.max(0, Number(val) || 0) },
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Margem no limite de {formatBRL(cfg.margem.limite)} (%)
              </label>
              <NumericField
                min={0}
                step="1"
                value={cfg.margem.baixaMin}
                onCommit={(val) =>
                  updateLabConfig((prev) => ({
                    ...prev,
                    margem: { ...prev.margem, baixaMin: Math.max(0, Number(val) || 0) },
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Margem no custo-teto {formatBRL(cfg.margem.teto)} (%)
              </label>
              <NumericField
                min={0}
                step="1"
                value={cfg.margem.altaMin}
                onCommit={(val) =>
                  updateLabConfig((prev) => ({
                    ...prev,
                    margem: { ...prev.margem, altaMin: Math.max(0, Number(val) || 0) },
                  }))
                }
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Arredondar com passo menor até (R$)
              </label>
              <NumericField
                min={0}
                step="1"
                value={cfg.arred.ate}
                onCommit={(val) =>
                  updateLabConfig((prev) => ({
                    ...prev,
                    arred: { ...prev.arred, ate: Math.max(0, Number(val) || 0) },
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Passo até esse valor (R$)
              </label>
              <NumericField
                min={0.01}
                step="0.5"
                value={cfg.arred.baixo}
                onCommit={(val) =>
                  updateLabConfig((prev) => ({
                    ...prev,
                    arred: { ...prev.arred, baixo: Math.max(0.01, Number(val) || 1) },
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Passo acima desse valor (R$)
              </label>
              <NumericField
                min={0.01}
                step="0.5"
                value={cfg.arred.alto}
                onCommit={(val) =>
                  updateLabConfig((prev) => ({
                    ...prev,
                    arred: { ...prev.arred, alto: Math.max(0.01, Number(val) || 5) },
                  }))
                }
                className={inputClass}
              />
            </div>
          </div>

          <p className="text-[11px] text-[var(--muted)] tabular-nums">
            Regra de arredondamento ativa: preços até <strong>{formatBRL(cfg.arred.ate)}</strong> sobem de{' '}
            <strong>{formatBRL(cfg.arred.baixo)}</strong> em <strong>{formatBRL(cfg.arred.baixo)}</strong>; acima disso,
            de <strong>{formatBRL(cfg.arred.alto)}</strong> em <strong>{formatBRL(cfg.arred.alto)}</strong>.
          </p>

          <div className="pt-2 border-t border-[var(--line)] text-[11px] font-semibold text-[var(--text)] tabular-nums">
            Equação ativa: <strong>{formatBRL(eff.hourlyRate)}/h</strong> +{' '}
            <strong>{formatBRL(eff.indirectHourlyRate)}/h indireto</strong> |{' '}
            <strong className="text-[var(--accent)]">{eff.totalRetentionPct.toFixed(1)}%</strong> retenções |{' '}
            <strong className="text-[var(--ok)]">{eff.profitMarginPct.toFixed(1)}%</strong> margem líquida
          </div>
        </div>

        {/* Modo Automático ↔ Modo Manual */}
        <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/25 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[var(--text)]">
                {isManual ? 'Modo Manual Ativo (Sobrescreve cálculos automáticos)' : 'Modo Automático Ativo (Recomendado)'}
              </p>
              <p className="text-[11px] text-[var(--text-soft)]">
                OS já salvas mantêm seu custo gravado; alterações aqui passam a valer para novos orçamentos e simulador.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                updateLabConfig((prev) => ({
                  ...prev,
                  preco: {
                    ...prev.preco,
                    modo: isManual ? 'auto' : 'manual',
                    hora: !isManual ? eff.hourlyRate : prev.preco.hora,
                    indireto: !isManual ? eff.indirectHourlyRate : prev.preco.indireto,
                    taxa: !isManual ? eff.totalRetentionPct / 100 : prev.preco.taxa,
                  },
                }))
              }
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                isManual
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] hover:brightness-110'
                  : 'border border-[var(--line)] bg-[var(--card)] text-[var(--text)] hover:bg-[var(--bg-soft)]'
              }`}
            >
              {isManual ? 'Voltar ao automático' : 'Usar valores manuais'}
            </button>
          </div>

          {isManual && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">Hora técnica manual (R$)</label>
                <NumericField
                  min={0}
                  step="0.5"
                  value={cfg.preco.hora}
                  onCommit={(val) =>
                    updateLabConfig((prev) => ({
                      ...prev,
                      preco: { ...prev.preco, hora: Math.max(0, Number(val) || 0) },
                    }))
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                  Custo indireto manual (R$/h)
                </label>
                <NumericField
                  min={0}
                  step="0.1"
                  value={cfg.preco.indireto}
                  onCommit={(val) =>
                    updateLabConfig((prev) => ({
                      ...prev,
                      preco: { ...prev.preco, indireto: Math.max(0, Number(val) || 0) },
                    }))
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                  Retenção variável total (%)
                </label>
                <NumericField
                  min={0}
                  max={49}
                  step="0.1"
                  value={Number(((cfg.preco.taxa || 0) * 100).toFixed(2))}
                  onCommit={(val) =>
                    updateLabConfig((prev) => ({
                      ...prev,
                      preco: { ...prev.preco, taxa: Math.max(0, (Number(val) || 0) / 100) },
                    }))
                  }
                  className={inputClass}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Card Operação, Entrega por Bairro, Metas, Segurança & Termos */}
      <div className="rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-5">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[var(--accent)]" />
          <h2 className="text-sm font-bold text-[var(--text)]">Operação, Entrega por Bairro, Metas &amp; Termos</h2>
        </div>

        {/* Entrega por bairro */}
        <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[var(--text)]">
                Repasse de Entrega / Uber Flash por Bairro (a volta; o app soma a margem)
              </h3>
              <p className="text-[11px] text-[var(--muted)]">
                Preenchimento automático da taxa de entrega na OS quando o cliente possui bairro cadastrado.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Margem de segurança da entrega (% do repasse)
              </label>
              <NumericField
                min={0}
                max={50}
                step="0.5"
                value={cfg.entMargem}
                onCommit={(val) => updateLabConfig({ entMargem: Math.max(0, Number(val) || 0) })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Margem mínima adicional da entrega (R$)
              </label>
              <NumericField
                min={0}
                step="0.5"
                value={cfg.entMin}
                onCommit={(val) => updateLabConfig({ entMin: Math.max(0, Number(val) || 0) })}
                className={inputClass}
              />
            </div>
          </div>

          {cfg.entrega.length > 0 && (
            <div className="rounded-xl bg-[var(--card)] border border-[var(--line)] divide-y divide-[var(--line)]">
              {cfg.entrega.map((z, idx) => (
                <div key={`${z.bairro}-${idx}`} className="px-3 py-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text)]">{z.bairro}</span>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums font-bold text-[var(--accent)]">{formatBRL(z.valor)} repasse</span>
                    <button
                      type="button"
                      onClick={() => deleteDeliveryZone(idx)}
                      className="text-[var(--err)] hover:bg-[var(--err-soft)] p-1 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleAddDeliveryZone} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-6">
              <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Bairro</label>
              <input
                required
                value={newBairro}
                onChange={(e) => setNewBairro(e.target.value)}
                placeholder="Ex.: Pituba, Brotas, Imbuí"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Valor repasse (R$)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={newEntregaValor}
                onChange={(e) => setNewEntregaValor(e.target.value)}
                placeholder="15,00"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar Bairro</span>
              </button>
            </div>
          </form>
        </div>

        {/* Política, Diagnóstico, Garantia, Metas & Segurança */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
              Validade do orçamento (dias)
            </label>
            <NumericField
              min={0}
              step="1"
              decimals={0}
              value={cfg.validOrc}
              onCommit={(val) => updateLabConfig({ validOrc: Math.max(0, Math.round(Number(val) || 0)) })}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
              Taxa diagnóstico (R$; vazio = auto {formatBRL(diagTaxaVal)})
            </label>
            <NumericField
              min={0}
              step="0.5"
              allowEmpty
              placeholder={`Auto (${formatBRL(diagTaxaVal)})`}
              value={cfg.diagTaxa === '' ? '' : Number(cfg.diagTaxa)}
              onCommit={(val) => updateLabConfig({ diagTaxa: val === '' ? '' : Math.max(0, Number(val) || 0) })}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] placeholder:text-[var(--muted)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
              Tempo base diagnóstico auto (h)
            </label>
            <NumericField
              min={0.1}
              step="0.25"
              value={cfg.diagHoras}
              onCommit={(val) => updateLabConfig({ diagHoras: Math.max(0.1, Number(val) || 0.5) })}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
              Garantia padrão (dias · CDC)
            </label>
            <NumericField
              min={0}
              step="1"
              decimals={0}
              value={cfg.garantiaDias}
              onCommit={(val) => updateLabConfig({ garantiaDias: Math.max(0, Math.round(Number(val) || 0)) })}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
              Validade consulta pública (dias)
            </label>
            <NumericField
              min={1}
              max={3650}
              step="1"
              decimals={0}
              value={cfg.publicStatusDays ?? 120}
              onCommit={(val) =>
                updateLabConfig({
                  publicStatusDays: Math.max(1, Math.min(3650, Math.round(Number(val) || 120))),
                })
              }
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
            />
            <span className="mt-1 block text-[10px] text-[var(--muted)]">
              Padrão: 120 dias após Entregue/Cancelado
            </span>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
              Meta de faturamento mensal (R$)
            </label>
            <NumericField
              min={0}
              step="50"
              value={cfg.metaMes}
              onCommit={(val) => updateLabConfig({ metaMes: Math.max(0, Number(val) || 0) })}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
              Ticket médio esperado (R$ · &lt;10 OS)
            </label>
            <NumericField
              min={0}
              step="10"
              value={cfg.ticketEsp}
              onCommit={(val) => updateLabConfig({ ticketEsp: Math.max(0, Number(val) || 0) })}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
              Custo médio esperado peça+cons (R$)
            </label>
            <NumericField
              min={0}
              step="5"
              value={cfg.custoEsp}
              onCommit={(val) => updateLabConfig({ custoEsp: Math.max(0, Number(val) || 0) })}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
              Sair por inatividade (min; 0 = off)
            </label>
            <NumericField
              min={0}
              step="1"
              decimals={0}
              value={cfg.idle}
              onCommit={(val) => updateLabConfig({ idle: Math.max(0, Math.round(Number(val) || 0)) })}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs font-semibold text-[var(--text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        {/* Formas de pagamento */}
        <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--text)]">
            <Banknote className="w-4 h-4 text-[var(--accent)]" />
            <span>Formas de pagamento aceitas (OS, PDV &amp; Caixa)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {cfg.formas.map((f, idx) => (
              <span
                key={`${f}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)] px-2.5 py-1 text-xs font-semibold text-[var(--text)]"
              >
                <span>{f}</span>
                {cfg.formas.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveForma(idx)}
                    title="Remover forma de pagamento"
                    className="text-[var(--muted)] hover:text-[var(--err)] cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
          <form onSubmit={handleAddForma} className="flex gap-2 max-w-sm">
            <input
              value={newForma}
              onChange={(e) => setNewForma(e.target.value)}
              placeholder="Ex.: Cartão Débito, Crédito"
              className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
            >
              Adicionar
            </button>
          </form>
        </div>

        {/* Termos impressos na OS */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--text)]">
            <FileText className="w-4 h-4 text-[var(--accent)]" />
            <span>Termos legais &amp; garantia impressos na OS (suporta **negrito**)</span>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">Termo de garantia</label>
            <textarea
              rows={3}
              value={cfg.termoGarantia}
              onChange={(e) => updateLabConfig({ termoGarantia: e.target.value })}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
              Condições gerais de execução e retirada (impressas na OS)
            </label>
            <textarea
              rows={2}
              value={cfg.condExec}
              onChange={(e) => updateLabConfig({ condExec: e.target.value })}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
              Peça fornecida pelo cliente (impresso no lugar do termo de garantia)
            </label>
            <textarea
              rows={2}
              value={cfg.termoPecaCli}
              onChange={(e) => updateLabConfig({ termoPecaCli: e.target.value })}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        {/* Assinatura Digital do Técnico */}
        <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[var(--text)]">Assinatura Digital do Técnico</h3>
              <p className="text-[11px] text-[var(--muted)]">
                Redimensionada para máx. 400 px preservando transparência em PNG para o rodapé da OS (A4)
              </p>
            </div>
            <input
              ref={techSigInputRef}
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setTechSigError('');
                setTechSigFeedback('');
                try {
                  const dataUrl = await resizeTechSignature400Png(file, removeWhiteBgOnSig);
                  updateLabConfig({ techSignatureDataUrl: dataUrl });
                  setTechSigFeedback('Assinatura do técnico salva e sincronizada.');
                  window.setTimeout(() => setTechSigFeedback(''), 3500);
                } catch (err) {
                  setTechSigError(
                    err instanceof Error ? err.message : 'Erro ao processar imagem da assinatura.'
                  );
                }
              }}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => techSigInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{cfg.techSignatureDataUrl ? 'Trocar assinatura' : 'Enviar assinatura'}</span>
              </button>
              {cfg.techSignatureDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    updateLabConfig({ techSignatureDataUrl: undefined });
                    setTechSigFeedback('Assinatura do técnico removida.');
                    window.setTimeout(() => setTechSigFeedback(''), 3000);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--err)]/30 bg-[var(--card)] px-3 py-1.5 text-xs font-semibold text-[var(--err)] hover:bg-[var(--err-soft)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover assinatura</span>
                </button>
              )}
            </div>
          </div>

          {techSigError && (
            <div className="rounded-lg bg-[var(--err-soft)] border border-[var(--err)]/30 px-3 py-2 text-xs font-medium text-[var(--err)]">
              {techSigError}
            </div>
          )}
          {techSigFeedback && (
            <div className="rounded-lg bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-3 py-2 text-xs font-medium text-[var(--ok)]">
              {techSigFeedback}
            </div>
          )}

          <div className="rounded-xl border border-dashed border-[var(--line)] bg-white p-3 flex flex-col items-center justify-center min-h-[84px]">
            {cfg.techSignatureDataUrl ? (
              <img
                src={cfg.techSignatureDataUrl}
                alt="Preview da assinatura do técnico"
                className="max-h-20 w-auto object-contain mix-blend-multiply"
              />
            ) : (
              <span className="text-[11px] text-[#727784]">
                Nenhuma assinatura digital enviada (recomendado PNG com fundo transparente)
              </span>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text)] cursor-pointer">
              <input
                type="checkbox"
                checked={removeWhiteBgOnSig}
                onChange={(e) => setRemoveWhiteBgOnSig(e.target.checked)}
                className="rounded border-[var(--line)] accent-[var(--accent)]"
              />
              <span>
                Remover fundo claro/branco automaticamente ao enviar
                <span className="text-[var(--muted)] font-normal">
                  {' '}
                  (ideal para foto de assinatura em papel; impressão A4 também aplica blend transparente)
                </span>
              </span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text)] cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.autoPrintTechSignature !== false}
                onChange={(e) => updateLabConfig({ autoPrintTechSignature: e.target.checked })}
                className="rounded border-[var(--line)] accent-[var(--accent)]"
              />
              <span>
                Imprimir automaticamente minha assinatura na OS (A4)
                <span className="text-[var(--muted)] font-normal">
                  {' '}
                  — quando desmarcado, imprime a linha em branco para assinatura à caneta
                </span>
              </span>
            </label>
          </div>
        </div>

        {/* Impressão em Cupom Térmico (58 mm / 80 mm) */}
        <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold text-[var(--text)]">Largura da Impressora Térmica (Cupom OS / PDV)</h3>
            <p className="text-[11px] text-[var(--muted)]">
              Define o layout estreito para bobinas de 58 mm (32 col.) ou 80 mm (42 col.) com PIX QR Code e Padrão 3×3
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {(
              [
                ['58mm', 'Bobina 58 mm (32 col.)'],
                ['80mm', 'Bobina 80 mm (42 col.)'],
              ] as const
            ).map(([widthOpt, label]) => {
              const active = (cfg.thermalWidth || '80mm') === widthOpt;
              return (
                <button
                  key={widthOpt}
                  type="button"
                  onClick={() => updateLabConfig({ thermalWidth: widthOpt })}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--card)] border-[var(--line)] text-[var(--text-soft)] hover:bg-[var(--accent-soft)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium pt-2 border-t border-[var(--line)]">
          <span className="inline-flex items-center gap-1.5 text-[var(--ok)]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              LGPD: PINs e padrões 3×3 permanecem apenas em RAM volátil durante o atendimento e são apagados no check-out ou F5.
            </span>
          </span>
          <span className="text-[var(--text-soft)]">
            Sessão ativa: <strong>{currentUser.nome}</strong> ({currentUser.nivel})
          </span>
        </div>
      </div>

      {/* Usuários de Acesso (PIN PBKDF2 & RBAC 4 Níveis) + Equipe (Técnicos & Vendedores) */}
      <div className="rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--accent)]" />
            <div>
              <h2 className="text-sm font-bold text-[var(--text)]">Usuários de Acesso (PIN), RBAC &amp; Equipe</h2>
              <p className="text-[11px] text-[var(--muted)]">
                4 níveis de permissão (Administrador, Atendente, Vendedor, Técnico). Apenas salt e hash PBKDF2-SHA256 são sincronizados na nuvem.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1 rounded-lg self-start tabular-nums">
            {state.users.length} usuário(s)
          </span>
        </div>

        {userError && (
          <div className="rounded-xl bg-[var(--err-soft)] border border-[var(--err)]/30 px-3.5 py-2 text-xs font-medium text-[var(--err)] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{userError}</span>
          </div>
        )}
        {userFeedback && (
          <div className="rounded-xl bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-3.5 py-2 text-xs font-medium text-[var(--ok)] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{userFeedback}</span>
          </div>
        )}

        {/* Lista de Usuários */}
        <div className="rounded-xl border border-[var(--line)] overflow-hidden divide-y divide-[var(--line)]">
          {state.users.map((u) => {
            const isSelf = u.id === currentUser.id;
            const isResetting = resetPinTargetId === u.id;
            return (
              <div key={u.id} className="p-3 bg-[var(--card)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[var(--text)]">{u.nome}</span>
                    <span className="px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-bold">
                      {u.nivel}
                    </span>
                    {isSelf && (
                      <span className="px-2 py-0.5 rounded bg-[var(--ok-soft)] text-[var(--ok)] text-[10px] font-bold">
                        Sessão atual
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-[var(--muted)] font-mono mt-0.5">
                    ID {u.id} · Hash {u.h.startsWith('p3:') ? 'PBKDF2-SHA256' : 'Legado'}
                  </p>
                </div>

                {isResetting ? (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <input
                      type="password"
                      inputMode="numeric"
                      value={resetPinValue}
                      onChange={(e) => setResetPinValue(e.target.value.replace(/\D/g, ''))}
                      placeholder="Novo PIN (4+ díg.)"
                      className="w-32 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-1.5 text-xs font-mono text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="button"
                      disabled={userActionBusy}
                      onClick={() => void handleConfirmResetUserPin(u.id, u.nome)}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-semibold hover:brightness-110 cursor-pointer disabled:opacity-50"
                    >
                      Salvar PIN
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetPinTargetId(null);
                        setResetPinValue('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-[11px] font-semibold text-[var(--text-soft)] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setResetPinTargetId(u.id);
                        setResetPinValue('');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] text-[11px] font-semibold text-[var(--text)] hover:bg-[var(--accent-soft)] cursor-pointer"
                    >
                      <Lock className="w-3 h-3 text-[var(--accent)]" />
                      <span>Redefinir PIN</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSelf}
                      title={isSelf ? 'Você não pode excluir o usuário em uso' : 'Excluir usuário'}
                      onClick={() => handleDeleteAppUser(u.id, u.nome)}
                      className="p-1.5 rounded-lg border border-[var(--line)] text-[var(--err)] hover:bg-[var(--err-soft)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Form Novo Usuário */}
        <form
          onSubmit={(e) => void handleCreateAppUser(e)}
          className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
        >
          <div className="sm:col-span-4">
            <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Nome do novo usuário</label>
            <input
              required
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="Ex: Maria Balcão"
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">Nível RBAC</label>
            <select
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as UserRole)}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
            >
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">PIN (mín. 4 dígitos)</label>
            <input
              type="password"
              inputMode="numeric"
              required
              value={newUserPin}
              onChange={(e) => setNewUserPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-mono text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={userActionBusy}
              className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Criar</span>
            </button>
          </div>
        </form>

        <p className="text-[11px] text-[var(--muted)]">
          Regra v17: <strong>Atendente</strong> visualiza apenas o preço final ao cliente no Simulador e não acessa custos internos, lucro, Envelopes Inter, Fluxo de Caixa ou Configurações.
        </p>

        {/* Equipe de Bancada & Balcão (Técnicos & Vendedores) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-[var(--line)]">
          {/* Técnicos */}
          <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text)]">
                <Wrench className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Técnicos de Bancada ({state.tecnicos.length})</span>
              </span>
              <span className="text-[10px] text-[var(--muted)]">Selecionáveis na OS / Check-in</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {state.tecnicos.map((t) => (
                <span
                  key={t.id}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)] px-2.5 py-1 text-xs font-semibold text-[var(--text)]"
                >
                  <span>
                    {t.nome}
                    {t.tel ? ` · ${t.tel}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteTechnician(t.id)}
                    title="Remover técnico"
                    className="text-[var(--muted)] hover:text-[var(--err)] cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
              {state.tecnicos.length === 0 && (
                <span className="text-[11px] text-[var(--muted)]">Nenhum técnico extra cadastrado (usa usuário logado).</span>
              )}
            </div>
            <form onSubmit={handleAddTechnician} className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
              <input
                value={newTechName}
                onChange={(e) => setNewTechName(e.target.value)}
                placeholder="Nome do técnico"
                className="sm:col-span-5 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
              <input
                value={newTechTel}
                onChange={(e) => setNewTechTel(e.target.value)}
                placeholder="WhatsApp (opcional)"
                className="sm:col-span-4 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                className="sm:col-span-3 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
              >
                Adicionar
              </button>
            </form>
          </div>

          {/* Vendedores */}
          <div className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text)]">
                <Banknote className="w-3.5 h-3.5 text-[var(--ok)]" />
                <span>Vendedores / Balcão ({state.vendedores.length})</span>
              </span>
              <span className="text-[10px] text-[var(--muted)]">Selecionáveis no PDV</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {state.vendedores.map((v) => (
                <span
                  key={v.id}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--card)] border border-[var(--line)] px-2.5 py-1 text-xs font-semibold text-[var(--text)]"
                >
                  <span>
                    {v.nome}
                    {v.tel ? ` · ${v.tel}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteSeller(v.id)}
                    title="Remover vendedor"
                    className="text-[var(--muted)] hover:text-[var(--err)] cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
              {state.vendedores.length === 0 && (
                <span className="text-[11px] text-[var(--muted)]">Nenhum vendedor extra cadastrado (usa usuário logado).</span>
              )}
            </div>
            <form onSubmit={handleAddSeller} className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
              <input
                value={newSellerName}
                onChange={(e) => setNewSellerName(e.target.value)}
                placeholder="Nome do vendedor"
                className="sm:col-span-5 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
              <input
                value={newSellerTel}
                onChange={(e) => setNewSellerTel(e.target.value)}
                placeholder="WhatsApp (opcional)"
                className="sm:col-span-4 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                className="sm:col-span-3 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
              >
                Adicionar
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Catálogo de Serviços (`servicos`) CRUD Card */}
      <div className="rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wrench className="w-5 h-5 text-[var(--accent)]" />
            <div>
              <h2 className="text-sm font-bold text-[var(--text)]">
                Catálogo de Serviços ({state.servicos.length})
              </h2>
              <p className="text-[11px] text-[var(--muted)]">
                Presets utilizados automaticamente no Check-in, Nova OS e Simulador de Orçamento
              </p>
            </div>
          </div>
          {editingServiceId && (
            <button
              type="button"
              onClick={resetServiceForm}
              className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-soft)] cursor-pointer self-start"
            >
              Cancelar Edição
            </button>
          )}
        </div>

        {svcFeedback && (
          <div className="rounded-xl bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-3.5 py-2 text-xs text-[var(--ok)] font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{svcFeedback}</span>
          </div>
        )}

        <form onSubmit={handleSaveService} className="rounded-xl bg-[var(--bg-soft)] border border-[var(--line)] p-3.5 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-5">
              <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">
                Nome do serviço *
              </label>
              <input
                required
                value={svcNome}
                onChange={(e) => setSvcNome(e.target.value)}
                placeholder="Ex: Troca de conector de carga"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">
                Categoria
              </label>
              <input
                value={svcCat}
                onChange={(e) => setSvcCat(e.target.value)}
                placeholder="Ex: Placa / Microssolda"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">
                Peça padrão (opcional)
              </label>
              <input
                value={svcPeca}
                onChange={(e) => setSvcPeca(e.target.value)}
                placeholder="Ex: Tela / Conector"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">
                Horas (h)
              </label>
              <input
                type="number"
                step="0.25"
                min="0.25"
                value={svcTempo}
                onChange={(e) => setSvcTempo(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">
                Insumo (R$)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={svcCons}
                onChange={(e) => setSvcCons(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">
                Garantia (dias)
              </label>
              <input
                value={svcGar}
                onChange={(e) => setSvcGar(e.target.value)}
                placeholder="90"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[10px] font-semibold text-[var(--text-soft)] mb-1">
                Ref. mercado (R$)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={svcMercado}
                onChange={(e) => setSvcMercado(e.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="col-span-2 sm:col-span-3">
              <button
                type="submit"
                className="w-full rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
              >
                {editingServiceId ? 'Salvar Alteração' : 'Adicionar Serviço'}
              </button>
            </div>
          </div>
        </form>

        <div className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)]">
          {state.servicos.map((svc) => (
            <div key={svc.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <strong className="text-[var(--text)]">{svc.nome}</strong>
                  <span className="px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-semibold">
                    {svc.cat}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--muted)] tabular-nums mt-0.5">
                  {svc.tempo}h bancada · Insumo {formatBRL(svc.cons)}
                  {svc.gar ? ` · Garantia ${svc.gar}d` : ''}
                  {svc.mercado > 0 ? ` · Mercado ${formatBRL(svc.mercado)}` : ''}
                  {svc.peca ? ` · Peça: ${svc.peca}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {confirmDeleteSvcId === svc.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        deleteServiceCatalog(svc.id);
                        setConfirmDeleteSvcId(null);
                        if (editingServiceId === svc.id) resetServiceForm();
                        setSvcFeedback(`Serviço "${svc.nome}" removido.`);
                        window.setTimeout(() => setSvcFeedback(''), 3500);
                      }}
                      className="rounded-lg bg-[var(--err)] px-2.5 py-1 text-[11px] font-bold text-[var(--err-fg)] cursor-pointer"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSvcId(null)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1 text-[11px] text-[var(--text-soft)] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleEditService(svc)}
                      title="Editar serviço"
                      className="p-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--text-soft)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSvcId(svc.id)}
                      title="Excluir serviço"
                      className="p-1.5 rounded-lg border border-[var(--err)]/30 bg-[var(--err-soft)] text-[var(--err)] hover:brightness-95 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
          {state.servicos.length === 0 && (
            <div className="p-4 text-center text-xs text-[var(--muted)]">
              Nenhum serviço cadastrado no catálogo.
            </div>
          )}
        </div>
      </div>

      {/* IA de Bancada · Google Gemini (BYOK — Exclusivo Administrador, Local Only) */}
      {currentUser?.nivel === 'Administrador' && (
        <div className="rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/25 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-[var(--accent)]" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[var(--text)]">IA de Bancada · Google Gemini (BYOK)</h2>
                <p className="text-[11px] text-[var(--muted)]">
                  Habilita OCR de etiquetas/IMEI, Copiloto Técnico de Bancada e Tradutor de Orçamento para WhatsApp
                </p>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                !isOnline
                  ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                  : geminiHasSavedKey
                  ? 'bg-[var(--ok-soft)] text-[var(--ok)]'
                  : 'bg-[var(--bg-soft)] text-[var(--muted)]'
              }`}
            >
              {!isOnline
                ? 'Offline (IA pausada)'
                : geminiHasSavedKey
                ? 'Chave BYOK ativa neste aparelho'
                : 'Não configurada'}
            </span>
          </div>

          <div className="rounded-xl bg-[var(--warn-soft)] border border-[var(--warn)]/30 px-3.5 py-2.5 text-[11px] text-[var(--text-soft)] flex items-start gap-2">
            <Lock className="w-4 h-4 text-[var(--warn)] shrink-0 mt-0.5" />
            <span>
              <strong className="text-[var(--text)]">Isolamento Total de Segurança:</strong> Sua chave BYOK fica salva{' '}
              <strong>apenas neste navegador</strong> (<code className="font-mono">{GEMINI_BYOK_STORAGE_KEY}</code>).
              Ela <strong>nunca</strong> é enviada ao Firebase Firestore, nunca entra no backup JSON e não é visível para outros perfis.
            </span>
          </div>

          {geminiError && (
            <div className="rounded-xl bg-[var(--err-soft)] border border-[var(--err)]/30 px-3.5 py-2.5 text-xs text-[var(--err)] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{geminiError}</span>
            </div>
          )}

          {geminiWarning && (
            <div className="rounded-xl bg-[var(--warn-soft)] border border-[var(--warn)]/35 px-3.5 py-2.5 text-xs text-[var(--warn)] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{geminiWarning}</span>
            </div>
          )}

          {geminiFeedback && (
            <div className="rounded-xl bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-3.5 py-2.5 text-xs text-[var(--ok)] font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{geminiFeedback}</span>
            </div>
          )}

          <form
            onSubmit={handleSaveGeminiKey}
            className="rounded-xl bg-[var(--bg-soft)] p-4 border border-[var(--line)] space-y-3"
          >
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
                Chave API Google Gemini (Google AI Studio)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type={showGeminiKey ? 'text' : 'password'}
                  autoComplete="off"
                  value={geminiKeyInput}
                  onChange={(e) => setGeminiKeyInput(e.target.value)}
                  placeholder="AIzaSy..."
                  className="flex-1 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-mono text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowGeminiKey((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-semibold text-[var(--text-soft)] hover:bg-[var(--accent-soft)] cursor-pointer shrink-0"
                >
                  {showGeminiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showGeminiKey ? 'Ocultar' : 'Mostrar'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--muted)]">
                Modelo padrão: <code className="font-mono">{GEMINI_MODEL_ID}</code> · Somente dados técnicos anonimizados (LGPD).
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {geminiHasSavedKey && (
                  <button
                    type="button"
                    onClick={handleRemoveGeminiKey}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--err)]/30 bg-[var(--card)] px-3 py-2 text-xs font-semibold text-[var(--err)] hover:bg-[var(--err-soft)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remover Chave</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={geminiTesting || !isOnline}
                  onClick={() => void handleTestGeminiKey()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--card)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] disabled:opacity-50 cursor-pointer"
                >
                  {geminiTesting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{geminiTesting ? 'Testando...' : 'Testar Chave'}</span>
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
                >
                  Salvar Chave
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Firebase Auth + Firestore Cloud Sync Card */}
      <div className="rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {syncStatus.loggedIn ? (
              <Cloud className="w-5 h-5 text-[var(--accent)]" />
            ) : (
              <CloudOff className="w-5 h-5 text-[var(--muted)]" />
            )}
            <div>
              <h2 className="text-sm font-bold text-[var(--text)]">Sincronização em Nuvem (Firebase Auth + Firestore)</h2>
              <p className="text-[11px] text-[var(--muted)]">
                Coleção <code className="font-mono">usuarios/{'{uid}'}/reg/{'{docId}'}</code> com isolamento estrito por conta
              </p>
            </div>
          </div>
          {renderSyncBadge()}
        </div>

        {(syncStatus.error || syncStatus.warning || authError || configError) && (
          <div className="rounded-xl bg-[var(--err-soft)] border border-[var(--err)]/30 px-3.5 py-2.5 text-xs text-[var(--err)] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{authError || configError || syncStatus.error || syncStatus.warning}</span>
          </div>
        )}

        {(authFeedback || configFeedback) && (
          <div className="rounded-xl bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-3.5 py-2.5 text-xs text-[var(--ok)] font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{authFeedback || configFeedback}</span>
          </div>
        )}

        {/* Step 1: Firebase Project Config */}
        <form onSubmit={handleSaveFirebaseConfig} className="rounded-xl bg-[var(--bg-soft)] p-4 border border-[var(--line)] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>1. Credenciais do Projeto Firebase (armazenadas localmente)</span>
            </h3>
            {syncStatus.configured && !confirmClearConfig && (
              <button
                type="button"
                onClick={() => setConfirmClearConfig(true)}
                className="text-[11px] font-semibold text-[var(--err)] hover:underline cursor-pointer"
              >
                Limpar Configuração
              </button>
            )}
            {confirmClearConfig && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleClearFirebaseConfig}
                  className="px-2 py-1 rounded bg-[var(--err)] text-[var(--err-fg)] text-[10px] font-bold cursor-pointer"
                >
                  Confirmar Limpeza
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearConfig(false)}
                  className="px-2 py-1 rounded border border-[var(--line)] bg-[var(--card)] text-[var(--text-soft)] text-[10px] font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">
              Colar trecho <code className="font-mono">firebaseConfig</code> (opcional — extrai apiKey e projectId)
            </label>
            <textarea
              rows={2}
              value={configSnippet}
              onChange={(e) => setConfigSnippet(e.target.value)}
              placeholder='const firebaseConfig = { apiKey: "...", projectId: "..." };'
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-mono text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">API Key</label>
              <input
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-mono text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-soft)] mb-1">Project ID</label>
              <input
                value={projectIdInput}
                onChange={(e) => setProjectIdInput(e.target.value)}
                placeholder="seu-projeto-microlab"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-mono text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
            >
              Salvar Configuração Firebase
            </button>
          </div>
        </form>

        {/* Step 2: Email/Password Authentication */}
        {!syncStatus.loggedIn ? (
          <form onSubmit={handleSignIn} className="rounded-xl bg-[var(--bg-soft)] p-4 border border-[var(--line)] space-y-3">
            <h3 className="text-xs font-bold text-[var(--text)]">2. Entrar com E-mail e Senha (Firebase Auth)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="tecnico@microlab.com"
                className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Senha Firebase Auth"
                className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--muted)]">
                Senhas de aparelhos (PIN/Padrão 3×3) nunca são enviadas ao Firestore (LGPD).
              </span>
              <button
                type="submit"
                disabled={authBusy || !syncStatus.configured}
                className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                {authBusy ? 'Autenticando...' : 'Entrar na Nuvem'}
              </button>
            </div>
          </form>
        ) : (
          <div className="rounded-xl bg-[var(--accent-soft)] p-4 border border-[var(--accent)]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs">
              <p className="font-bold text-[var(--text)]">Conta conectada: {syncStatus.email}</p>
              <p className="text-[11px] text-[var(--text-soft)] font-mono">UID ativo: {syncStatus.uid}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={syncStatus.busy}
                onClick={() => void syncNow()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncStatus.busy ? 'animate-spin' : ''}`} />
                <span>Sincronizar Agora</span>
              </button>
              <button
                type="button"
                onClick={signOutCloud}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-semibold text-[var(--err)] hover:bg-[var(--err-soft)] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Backup JSON LGPD-Safe */}
      <div className="rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--text)]">Backup JSON Portátil (Conformidade LGPD)</h2>
            <p className="text-xs text-[var(--muted)]">
              Exportação sanitizada: senhas numéricas e padrões gráficos 3×3 nunca são incluídos no arquivo JSON.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Baixar Backup JSON</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--card)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--bg-soft)] cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[var(--accent)]" />
              <span>Restaurar JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportFile(e)}
              className="hidden"
            />
          </div>
        </div>

        {backupFeedback && (
          <div className="rounded-xl bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-3.5 py-2 text-xs font-semibold text-[var(--ok)]">
            {backupFeedback}
          </div>
        )}
        {backupError && (
          <div className="rounded-xl bg-[var(--err-soft)] border border-[var(--err)]/30 px-3.5 py-2 text-xs font-semibold text-[var(--err)]">
            {backupError}
          </div>
        )}
      </div>

      {/* Factory Reset with Double Confirmation */}
      <div className="rounded-2xl bg-[var(--card)] p-5 border border-[var(--line)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--text)]">Zerar banco local (Reset de fábrica)</h2>
            <p className="text-xs text-[var(--muted)]">
              Apaga todas as ordens de serviço, clientes, estoque, fornecedores, garantias e caixa deste dispositivo, mantendo apenas os parâmetros oficiais da MicroLab.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void syncNow()}
              className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--bg-soft)] cursor-pointer"
            >
              Salvar Agora
            </button>
            {resetStep === 0 && (
              <button
                type="button"
                onClick={() => {
                  setResetAckChecked(false);
                  setResetStep(1);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--err-soft)] border border-[var(--err)]/30 px-3.5 py-2 text-xs font-semibold text-[var(--err)] hover:brightness-95 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Zerar banco local (Reset de fábrica)</span>
              </button>
            )}
          </div>
        </div>

        {resetStep > 0 && (
          <div className="rounded-xl bg-[var(--err-soft)] border border-[var(--err)]/35 p-4 space-y-3">
            <div className="flex items-start gap-2 text-xs text-[var(--err)]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Atenção (Etapa {resetStep}/2):</strong> Esta ação é irreversível no armazenamento local atual (recomendamos baixar um Backup JSON antes).
              </span>
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--text)] font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={resetAckChecked}
                onChange={(e) => setResetAckChecked(e.target.checked)}
                className="rounded border-[var(--err)]"
              />
              <span>Confirmo que desejo apagar permanentemente todos os registros locais deste banco.</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {resetStep === 1 ? (
                <button
                  type="button"
                  disabled={!resetAckChecked}
                  onClick={() => setResetStep(2)}
                  className="rounded-xl bg-[var(--warn)] px-3.5 py-2 text-xs font-bold text-[var(--warn-fg)] disabled:opacity-45 cursor-pointer"
                >
                  1ª Confirmação: Avançar para confirmação final
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!resetAckChecked}
                  onClick={handleFactoryReset}
                  className="rounded-xl bg-[var(--err)] px-3.5 py-2 text-xs font-bold text-[var(--err-fg)] disabled:opacity-45 cursor-pointer"
                >
                  2ª Confirmação: Confirmar Reset de Fábrica
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setResetStep(0);
                  setResetAckChecked(false);
                }}
                className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 text-xs font-semibold text-[var(--text-soft)] cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      {resetDone && (
        <div className="rounded-xl bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-4 py-2.5 text-xs font-semibold text-[var(--ok)] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>Banco local zerado com sucesso (parâmetros oficiais preservados).</span>
        </div>
      )}

      {/* Account Switch Confirmation Modal (Strict UID Isolation) */}
      {pendingAccountSwitch && (
        <div
          style={{ backgroundColor: 'var(--scrim)' }}
          className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[var(--card)] p-6 shadow-2xl border border-[var(--line)] space-y-4">
            <div className="flex items-center gap-2.5 text-[var(--warn)]">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-bold text-[var(--text)]">Confirmar Troca de Conta Isolada</h3>
            </div>
            <p className="text-xs text-[var(--text-soft)] leading-relaxed">
              Você está autenticando como <strong>{pendingAccountSwitch.nextAuth.email}</strong> (UID{' '}
              <code className="font-mono">{pendingAccountSwitch.nextAuth.uid}</code>).
            </p>
            <div className="rounded-xl bg-[var(--warn-soft)] border border-[var(--warn)]/35 p-3 text-xs text-[var(--text-soft)] space-y-1">
              <p>
                <strong className="text-[var(--text)]">Origem anterior:</strong> {pendingAccountSwitch.previousEmail}{' '}
                {pendingAccountSwitch.previousPendingCount > 0 &&
                  `(${pendingAccountSwitch.previousPendingCount} alterações locais)`}
              </p>
              <p>
                Por segurança, cada conta possui um banco isolado (<code className="font-mono">microlab_os_db_&lt;uid&gt;</code>).
                Os registros da sessão anterior <strong>não serão mesclados nem enviados</strong> para a nova conta.
              </p>
              <p>
                Estado da nova conta neste aparelho:{' '}
                <strong className="text-[var(--text)]">
                  {pendingAccountSwitch.nextHasLocalCache
                    ? 'Cache local existente será carregado + sincronizado'
                    : 'Sem cache local — dados serão baixados da nuvem'}
                </strong>
              </p>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => confirmAccountSwitch(false)}
                className="flex-1 rounded-xl border border-[var(--line)] py-2.5 text-xs font-semibold text-[var(--text-soft)] hover:bg-[var(--bg-soft)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => confirmAccountSwitch(true)}
                className="flex-1 rounded-xl bg-[var(--accent)] py-2.5 text-xs font-bold text-[var(--accent-fg)] hover:brightness-110 cursor-pointer"
              >
                Confirmar Troca de Conta
              </button>
            </div>
          </div>
        </div>
      )}

      <PendingSyncModal open={pendingModalOpen} onClose={() => setPendingModalOpen(false)} />

      <footer className="pt-2 pb-4 text-center text-[11px] text-[var(--muted)] border-t border-[var(--line)]">
        <span>MicroLab OS</span>
        <span aria-hidden="true"> · </span>
        <span className="font-mono font-semibold text-[var(--text-soft)]">{APP_VERSION_TAG}</span>
        <span aria-hidden="true"> · </span>
        <span>PWA Offline-First</span>
      </footer>
    </div>
  );
};
