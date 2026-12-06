import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_SYS_THEME_TOKENS,
  PersistedSysThemeV1,
  SYS_THEME_PRESETS,
  SYS_TOKEN_META,
  SysThemeTokenKey,
  SysThemeTokenMeta,
  SysThemeTokens,
  autoFixSysThemeContrast,
  deriveSurfaceTokensFromBg,
  detectMatchingSysPresetId,
  evaluateSysThemeWcag,
  getSysPresetById,
  isValidHexInput,
  normalizeHex,
  resolveSysThemeState,
  sysTokensEqual,
} from '../services/benchPowerTheme';
import { useLabStore } from '../store/useLabStore';

interface SysTokenRowProps {
  meta: SysThemeTokenMeta;
  value: string;
  baselineValue: string;
  deriveActive: boolean;
  onTokenChange: (hex: string, commit: boolean) => void;
  onRestore: () => void;
}

const SysTokenColorRow: React.FC<SysTokenRowProps> = ({
  meta,
  value,
  baselineValue,
  deriveActive,
  onTokenChange,
  onRestore,
}) => {
  const normalized = normalizeHex(value);
  const [hexDraft, setHexDraft] = useState(normalized);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setHexDraft(normalized);
    }
  }, [normalized, focused]);

  const isDirty = normalized !== normalizeHex(baselineValue);
  const isInvalid = focused && hexDraft.trim().length > 0 && !isValidHexInput(hexDraft);

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-3 space-y-2 text-[var(--text)]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <label htmlFor={`sys-hex-${meta.key}`} className="text-xs font-semibold leading-tight">
              {meta.label}
            </label>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-[var(--line)] text-[var(--muted)]">
              {meta.cssVar}
            </span>
          </div>
          {meta.hint && (
            <p className="text-[11px] leading-snug mt-0.5 text-[var(--muted)]">
              {meta.key === 'bg' && !deriveActive
                ? 'Edição manual ativa (modo Avançado).'
                : meta.hint}
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={!isDirty}
          onClick={onRestore}
          title={`Restaurar ${meta.label}`}
          aria-label={`Restaurar ${meta.label} para o padrão`}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2 py-1 text-[10px] font-semibold text-[var(--muted)] hover:text-[var(--text)] shrink-0 cursor-pointer disabled:opacity-35 disabled:cursor-default transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Restaurar</span>
        </button>
      </div>

      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
        <input
          type="color"
          aria-label={`Seletor visual de cor para ${meta.label}`}
          value={normalized}
          onChange={(e) => onTokenChange(normalizeHex(e.target.value), false)}
          onBlur={(e) => onTokenChange(normalizeHex(e.target.value), true)}
          className="w-8 h-8 rounded-lg border border-[var(--line)] p-0.5 bg-transparent cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        />

        <input
          id={`sys-hex-${meta.key}`}
          type="text"
          maxLength={7}
          spellCheck={false}
          aria-label={`Código hexadecimal para ${meta.label}`}
          aria-invalid={isInvalid}
          value={hexDraft}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            const raw = e.target.value;
            setHexDraft(raw);
            if (isValidHexInput(raw)) {
              const nextHex = normalizeHex(raw);
              if (nextHex !== normalized) {
                onTokenChange(nextHex, true);
              }
            }
          }}
          onBlur={() => {
            setFocused(false);
            if (isValidHexInput(hexDraft)) {
              const nextHex = normalizeHex(hexDraft);
              setHexDraft(nextHex);
              onTokenChange(nextHex, true);
            } else {
              setHexDraft(normalized);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && isValidHexInput(hexDraft)) {
              const nextHex = normalizeHex(hexDraft);
              setHexDraft(nextHex);
              onTokenChange(nextHex, true);
            }
          }}
          className={`w-24 rounded-lg border bg-[var(--card)] px-2 py-1 text-xs font-mono uppercase tabular-nums text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
            isInvalid ? 'border-[var(--err)]' : 'border-[var(--line)]'
          }`}
        />

        <div
          className="flex-1 grid grid-cols-8 gap-1 items-center min-w-[160px]"
          role="group"
          aria-label={`Amostras rápidas para ${meta.label}`}
        >
          {meta.swatches.map((swatch) => {
            const swNorm = normalizeHex(swatch);
            const selected = swNorm === normalized;
            return (
              <button
                key={`${meta.key}-${swNorm}`}
                type="button"
                aria-label={`Aplicar cor ${swNorm} em ${meta.label}`}
                aria-pressed={selected}
                onClick={() => {
                  setHexDraft(swNorm);
                  onTokenChange(swNorm, true);
                }}
                className={`w-full aspect-square max-w-[24px] rounded-md border cursor-pointer transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  selected ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]' : 'border-[var(--line)]'
                }`}
                style={{ backgroundColor: swNorm }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const SystemThemeEditor: React.FC = () => {
  const { state, setSystemTheme } = useLabStore();
  const savedTheme = useMemo(() => resolveSysThemeState(state.cfg.sysTheme), [state.cfg.sysTheme]);

  const [advancedMode, setAdvancedMode] = useState(false);
  const [draftTheme, setDraftTheme] = useState<PersistedSysThemeV1 | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const pendingRef = useRef<PersistedSysThemeV1 | null>(null);

  const activeTheme = draftTheme ?? savedTheme.persisted;
  const activePresetId = activeTheme.presetId || detectMatchingSysPresetId(activeTheme.tokens);
  const tokens = activeTheme.tokens;

  useEffect(() => {
    setDraftTheme(null);
  }, [state.cfg.sysTheme]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      if (pendingRef.current) {
        setSystemTheme(pendingRef.current);
        pendingRef.current = null;
      }
    };
  }, [setSystemTheme]);

  const commitTheme = useCallback(
    (next: PersistedSysThemeV1, immediate: boolean) => {
      setDraftTheme(next);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        pendingRef.current = null;
        setSystemTheme(next);
      } else {
        pendingRef.current = next;
        saveTimerRef.current = window.setTimeout(() => {
          saveTimerRef.current = null;
          const payload = pendingRef.current;
          pendingRef.current = null;
          if (payload) setSystemTheme(payload);
        }, 120);
      }
    },
    [setSystemTheme]
  );

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      const preset = getSysPresetById(presetId);
      if (!preset) return;
      commitTheme({ v: 1, presetId: preset.id, tokens: { ...preset.tokens } }, true);
    },
    [commitTheme]
  );

  const handleTokenChange = useCallback(
    (key: SysThemeTokenKey, nextHex: string, commit: boolean) => {
      const nextTokens: SysThemeTokens = {
        ...tokens,
        [key]: nextHex,
      };
      if (!advancedMode && key === 'bg') {
        const derived = deriveSurfaceTokensFromBg(nextHex);
        nextTokens.card = derived.card;
        nextTokens.line = derived.line;
        nextTokens.muted = derived.muted;
      }
      const nextPresetId = detectMatchingSysPresetId(nextTokens);
      commitTheme({ v: 1, presetId: nextPresetId, tokens: nextTokens }, commit);
    },
    [advancedMode, commitTheme, tokens]
  );

  const handleRestoreToken = useCallback(
    (key: SysThemeTokenKey) => {
      const baseline = getSysPresetById(activePresetId)?.tokens ?? DEFAULT_SYS_THEME_TOKENS;
      const nextTokens: SysThemeTokens = {
        ...tokens,
        [key]: baseline[key],
      };
      if (!advancedMode && key === 'bg') {
        nextTokens.card = baseline.card;
        nextTokens.line = baseline.line;
        nextTokens.muted = baseline.muted;
      }
      const nextPresetId = detectMatchingSysPresetId(nextTokens);
      commitTheme({ v: 1, presetId: nextPresetId, tokens: nextTokens }, true);
    },
    [activePresetId, advancedMode, commitTheme, tokens]
  );

  const handleRestoreDefault = useCallback(() => {
    commitTheme(
      { v: 1, presetId: 'microlab', tokens: { ...DEFAULT_SYS_THEME_TOKENS } },
      true
    );
  }, [commitTheme]);

  const wcagIssues = useMemo(() => evaluateSysThemeWcag(tokens), [tokens]);
  const isDefaultTheme = useMemo(
    () => activePresetId === 'microlab' && sysTokensEqual(tokens, DEFAULT_SYS_THEME_TOKENS),
    [activePresetId, tokens]
  );
  const baselineTokens = useMemo(
    () => getSysPresetById(activePresetId)?.tokens ?? DEFAULT_SYS_THEME_TOKENS,
    [activePresetId]
  );
  const surfacePreview = useMemo(() => deriveSurfaceTokensFromBg(tokens.bg), [tokens.bg]);

  const visibleTokens = useMemo(
    () => (advancedMode ? SYS_TOKEN_META : SYS_TOKEN_META.filter((m) => m.essential)),
    [advancedMode]
  );

  const groupedSections: Array<{
    key: string;
    title: string;
    items: readonly SysThemeTokenMeta[];
  }> = advancedMode
    ? [
        {
          key: 'surface',
          title: 'Superfícies e Tipografia Global',
          items: visibleTokens.filter((t) => t.group === 'surface'),
        },
        {
          key: 'semantic',
          title: 'Destaque e Estados Semânticos',
          items: visibleTokens.filter((t) => t.group === 'semantic'),
        },
      ]
    : [
        {
          key: 'essential',
          title: 'Cores principais do sistema',
          items: visibleTokens,
        },
      ];

  return (
    <section className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
            <Palette className="w-4 h-4 text-[var(--accent)]" />
            <span>Aparência &amp; Tema Global do Sistema</span>
          </h3>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Aplicado em todo o MicroLab OS, sincronizado na nuvem e incluído no backup JSON. Impressões A4 e cupom térmico permanecem sempre em papel branco.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={advancedMode}
            onClick={() => setAdvancedMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              advancedMode
                ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                : 'bg-[var(--bg-soft)] border-[var(--line)] text-[var(--text-soft)] hover:text-[var(--text)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Avançado</span>
          </button>

          <button
            type="button"
            disabled={isDefaultTheme}
            onClick={handleRestoreDefault}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-soft)] hover:text-[var(--text)] cursor-pointer disabled:opacity-40 disabled:cursor-default transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar padrão</span>
          </button>
        </div>
      </div>

      {/* 6 Presets */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
            Presets globais (6)
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ok)]">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {activePresetId === 'personalizado'
              ? 'Tema personalizado ativo'
              : `Ativo: ${getSysPresetById(activePresetId)?.name ?? 'MicroLab'}`}
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
          {SYS_THEME_PRESETS.map((preset) => {
            const isSelected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelectPreset(preset.id)}
                className={`rounded-xl border p-3 text-left cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  isSelected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--line)] bg-[var(--bg-soft)] hover:border-[var(--accent)]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 mb-1">
                  <span className="text-xs font-bold text-[var(--text)] truncate">
                    {preset.name}
                  </span>
                  {isSelected && <Check className="w-4 h-4 shrink-0 text-[var(--accent)]" />}
                </div>
                <p className="text-[11px] text-[var(--muted)] line-clamp-1 mb-2">
                  {preset.description}
                </p>
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  {[
                    preset.tokens.bg,
                    preset.tokens.card,
                    preset.tokens.accent,
                    preset.tokens.ok,
                    preset.tokens.warn,
                    preset.tokens.err,
                  ].map((sw, idx) => (
                    <span
                      key={`${preset.id}-dot-${idx}`}
                      className="w-3.5 h-3.5 rounded-full border border-[var(--line)]"
                      style={{ backgroundColor: sw }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live WCAG >= 4.5:1 Validation */}
      {wcagIssues.length > 0 ? (
        <div
          role="status"
          className="rounded-xl border border-[var(--warn)] bg-[var(--warn-soft)] p-3.5 space-y-2 text-xs text-[var(--text)]"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-[var(--warn)] shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1 flex-1">
              <p className="font-bold text-[var(--warn)]">
                Contraste abaixo de 4,5:1 (WCAG AA)
              </p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] font-mono text-[var(--text)]">
                {wcagIssues.map((issue) => (
                  <li key={issue.id}>
                    {issue.label}: {issue.ratio.toFixed(1).replace('.', ',')}:1
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => {
                const fixed = autoFixSysThemeContrast(tokens);
                commitTheme(
                  { v: 1, presetId: detectMatchingSysPresetId(fixed), tokens: fixed },
                  true
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--warn)] px-3 py-1.5 text-xs font-bold text-[var(--warn-fg)] hover:brightness-110 cursor-pointer shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--warn)]"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Corrigir automaticamente</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] px-3.5 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 text-[var(--muted)]">
          <span>
            {advancedMode
              ? 'Modo Avançado: edição individual de todos os 9 tokens globais.'
              : 'Derivação automática ativa: alterar o fundo ajusta cartão, bordas e texto secundário mantendo contraste WCAG AA.'}
          </span>
          {!advancedMode && (
            <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
              <span
                className="w-3.5 h-3.5 rounded-sm border border-[var(--line)]"
                style={{ backgroundColor: surfacePreview.card }}
              />
              <span
                className="w-3.5 h-3.5 rounded-sm border border-[var(--line)]"
                style={{ backgroundColor: surfacePreview.line }}
              />
              <span
                className="w-3.5 h-3.5 rounded-sm border border-[var(--line)]"
                style={{ backgroundColor: surfacePreview.muted }}
              />
            </span>
          )}
        </div>
      )}

      {/* Token Editors */}
      <div className="space-y-4">
        {groupedSections.map((sec) => (
          <div key={sec.key} className="space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
              {sec.title}
            </h4>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
              {sec.items.map((meta) => (
                <SysTokenColorRow
                  key={meta.key}
                  meta={meta}
                  value={tokens[meta.key]}
                  baselineValue={baselineTokens[meta.key]}
                  deriveActive={!advancedMode}
                  onTokenChange={(hex, commit) => handleTokenChange(meta.key, hex, commit)}
                  onRestore={() => handleRestoreToken(meta.key)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
