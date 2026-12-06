import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, RotateCcw, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import {
  BENCH_THEME_PRESETS,
  BENCH_TOKEN_META,
  BenchThemeTokenKey,
  BenchThemeTokenMeta,
  BenchThemeTokens,
  DEFAULT_VISOR_TOKENS,
  autoFixBenchThemeContrast,
  deriveSurfaceTokensFromBg,
  evaluateBenchThemeWcag,
  getBenchPresetById,
  isValidHexInput,
  normalizeHex,
  tokensEqual,
} from '../services/benchPowerTheme';

interface BenchColorEditorProps {
  open: boolean;
  tokens: BenchThemeTokens;
  activePresetId: string;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onSelectPreset: (presetId: string) => void;
  onTokenChange: (
    key: BenchThemeTokenKey,
    nextHex: string,
    options: { commit: boolean; deriveSurfaces: boolean }
  ) => void;
  onRestoreToken: (key: BenchThemeTokenKey, restoreDerivedSurfaces: boolean) => void;
  onRestoreAll: () => void;
  onAutoFixWcag: (fixedTokens: BenchThemeTokens) => void;
  onClose: () => void;
}

interface TokenRowProps {
  meta: BenchThemeTokenMeta;
  value: string;
  baselineValue: string;
  deriveActive: boolean;
  onTokenChange: (hex: string, commit: boolean) => void;
  onRestore: () => void;
}

const TokenColorRow: React.FC<TokenRowProps> = ({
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
    <div
      className="rounded-xl border p-2.5 space-y-2"
      style={{
        backgroundColor: 'var(--f-bg)',
        borderColor: 'var(--f-line)',
        color: 'var(--f-text)',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <label
              htmlFor={`fonte-hex-${meta.key}`}
              className="text-xs font-semibold leading-tight"
            >
              {meta.label}
            </label>
            <span
              className="text-[10px] font-mono px-1.5 py-0.5 rounded border"
              style={{
                borderColor: 'var(--f-line)',
                color: 'var(--f-muted)',
              }}
            >
              {meta.cssVar}
            </span>
          </div>
          {meta.hint && (
            <p className="text-[10px] leading-snug mt-0.5" style={{ color: 'var(--f-muted)' }}>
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
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold shrink-0 cursor-pointer disabled:opacity-35 disabled:cursor-default hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
          style={{
            backgroundColor: 'var(--f-card)',
            borderColor: 'var(--f-line)',
            color: 'var(--f-muted)',
          }}
        >
          <RotateCcw className="w-3 h-3" />
          <span>Restaurar</span>
        </button>
      </div>

      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`Seletor visual de cor para ${meta.label}`}
          value={normalized}
          onChange={(e) => onTokenChange(normalizeHex(e.target.value), false)}
          onBlur={(e) => onTokenChange(normalizeHex(e.target.value), true)}
          className="w-8 h-8 rounded-lg border p-0.5 bg-transparent cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
          style={{ borderColor: 'var(--f-line)' }}
        />

        <input
          id={`fonte-hex-${meta.key}`}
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
          className="w-24 rounded-lg border bg-transparent px-2 py-1 text-xs font-mono uppercase tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
          style={{
            borderColor: isInvalid ? 'var(--f-err)' : 'var(--f-line)',
            color: 'var(--f-text)',
          }}
        />

        <div
          className="flex-1 grid grid-cols-8 gap-1 items-center"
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
                className="w-full aspect-square max-w-[22px] rounded-md border cursor-pointer transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
                style={{
                  backgroundColor: swNorm,
                  borderColor: selected ? 'var(--f-v)' : 'var(--f-line)',
                  boxShadow: selected ? '0 0 0 1px var(--f-v)' : undefined,
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const BenchColorEditor: React.FC<BenchColorEditorProps> = ({
  open,
  tokens,
  activePresetId,
  triggerRef,
  onSelectPreset,
  onTokenChange,
  onRestoreToken,
  onRestoreAll,
  onAutoFixWcag,
  onClose,
}) => {
  const [advancedMode, setAdvancedMode] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      wasOpenRef.current = true;
      window.setTimeout(() => {
        closeBtnRef.current?.focus();
      }, 10);
    } else if (!open && wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open, triggerRef]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (dialogRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open, onClose, triggerRef]);

  const wcagIssues = useMemo(() => evaluateBenchThemeWcag(tokens), [tokens]);
  const isDefaultTheme = useMemo(
    () => activePresetId === 'microlab' && tokensEqual(tokens, DEFAULT_VISOR_TOKENS),
    [activePresetId, tokens]
  );

  const baselinePresetTokens = useMemo(() => {
    const preset = getBenchPresetById(activePresetId);
    return preset ? preset.tokens : DEFAULT_VISOR_TOKENS;
  }, [activePresetId]);

  const INSTRUMENTATION_KEYS = useMemo(
    () => new Set<BenchThemeTokenKey>(['v', 'a', 'w', 'temp', 'mem', 'meterFace', 'meterNeedle']),
    []
  );
  const ESSENTIAL_INSTR_KEYS = useMemo(
    () => new Set<BenchThemeTokenKey>(['v', 'a', 'w', 'temp']),
    []
  );

  const visibleTokens = useMemo(() => {
    const instr = BENCH_TOKEN_META.filter((m) => INSTRUMENTATION_KEYS.has(m.key));
    if (!advancedMode) {
      return instr.filter((m) => ESSENTIAL_INSTR_KEYS.has(m.key));
    }
    return instr;
  }, [ESSENTIAL_INSTR_KEYS, INSTRUMENTATION_KEYS, advancedMode]);

  if (!open) return null;

  const groupedSections: Array<{
    group: string;
    title: string;
    items: readonly BenchThemeTokenMeta[];
  }> = advancedMode
    ? [
        {
          group: 'channels',
          title: 'Grandezas Elétricas & Temperatura',
          items: visibleTokens.filter((t) => t.group === 'channels'),
        },
        {
          group: 'meters',
          title: 'Medidores Analógicos DH-670',
          items: visibleTokens.filter((t) => t.key === 'meterFace' || t.key === 'meterNeedle'),
        },
      ]
    : [
        {
          group: 'channels',
          title: 'Canais principais (V, A, W, °C)',
          items: visibleTokens,
        },
      ];

  return (
    <>
      {/* Mobile Bottom Sheet Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[1px] sm:hidden"
      />

      {/* Responsive Container: Desktop Popover / Mobile Bottom Sheet */}
      <div
        id="fonte-color-editor"
        ref={dialogRef}
        role="dialog"
        aria-modal="false"
        aria-label="Cores de instrumentação da Fonte de bancada"
        className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] flex flex-col rounded-t-2xl border shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[440px] sm:max-w-[calc(100vw-2rem)] sm:max-h-[80vh] sm:rounded-2xl"
        style={{
          backgroundColor: 'var(--f-card)',
          borderColor: 'var(--f-line)',
          color: 'var(--f-text)',
        }}
      >
        {/* Drag handle on mobile */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5">
          <span
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: 'var(--f-line)' }}
          />
        </div>

        {/* Sticky Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: 'var(--f-line)' }}
        >
          <div>
            <h2 className="text-sm font-bold leading-tight">Instrumentação &amp; Medidores</h2>
            <p className="text-[11px]" style={{ color: 'var(--f-muted)' }}>
              {activePresetId === 'personalizado'
                ? 'Tema global personalizado · canais da bancada'
                : `Tema global: ${getBenchPresetById(activePresetId)?.name ?? 'MicroLab'}`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={advancedMode}
              onClick={() => setAdvancedMode((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
              style={
                advancedMode
                  ? {
                      backgroundColor: 'color-mix(in srgb, var(--f-v) 16%, transparent)',
                      borderColor: 'var(--f-v)',
                      color: 'var(--f-v)',
                    }
                  : {
                      backgroundColor: 'var(--f-bg)',
                      borderColor: 'var(--f-line)',
                      color: 'var(--f-muted)',
                    }
              }
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Avançado</span>
            </button>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Fechar editor de cores"
              className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
              style={{
                backgroundColor: 'var(--f-bg)',
                borderColor: 'var(--f-line)',
                color: 'var(--f-muted)',
              }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 space-y-4 overflow-y-auto flex-1">
          {/* 6 Presets */}
          <div className="space-y-2">
            <span
              className="block text-[10px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--f-muted)' }}
            >
              Presets do sistema &amp; instrumentação (6)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {BENCH_THEME_PRESETS.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectPreset(preset.id)}
                    className="rounded-xl border p-2 text-left cursor-pointer transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
                    style={
                      isSelected
                        ? {
                            backgroundColor: 'color-mix(in srgb, var(--f-v) 14%, var(--f-bg))',
                            borderColor: 'var(--f-v)',
                            color: 'var(--f-text)',
                          }
                        : {
                            backgroundColor: 'var(--f-bg)',
                            borderColor: 'var(--f-line)',
                            color: 'var(--f-text)',
                          }
                    }
                  >
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <span className="text-[11px] font-bold truncate">{preset.name}</span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--f-v)' }} />
                      )}
                    </div>
                    <div className="flex items-center gap-1" aria-hidden="true">
                      {[preset.tokens.bg, preset.tokens.card, preset.tokens.v, preset.tokens.a, preset.tokens.w].map(
                        (sw, idx) => (
                          <span
                            key={`${preset.id}-dot-${idx}`}
                            className="w-3.5 h-3.5 rounded-full border"
                            style={{
                              backgroundColor: sw,
                              borderColor: 'rgba(148, 163, 184, 0.35)',
                            }}
                          />
                        )
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Non-blocking WCAG Contrast Warning */}
          {wcagIssues.length > 0 && (
            <div
              role="status"
              className="rounded-xl border p-3 space-y-2 text-xs"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--f-warn) 14%, var(--f-bg))',
                borderColor: 'var(--f-warn)',
                color: 'var(--f-text)',
              }}
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--f-warn)' }} />
                <div className="min-w-0 space-y-1">
                  <p className="font-bold leading-snug" style={{ color: 'var(--f-warn)' }}>
                    Contraste abaixo do recomendado (WCAG)
                  </p>
                  <ul className="space-y-0.5 text-[11px]" style={{ color: 'var(--f-text)' }}>
                    {wcagIssues.map((issue) => (
                      <li key={issue.id} className="font-mono">
                        {issue.label}: {issue.ratio.toFixed(1).replace('.', ',')}:1 (mín.{' '}
                        {issue.minRatio.toFixed(1).replace('.', ',')}:1)
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onAutoFixWcag(autoFixBenchThemeContrast(tokens))}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-warn)]"
                style={{
                  backgroundColor: 'var(--f-warn)',
                  borderColor: 'var(--f-warn)',
                  color: '#0B0F17',
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Corrigir automaticamente</span>
              </button>
            </div>
          )}

          {/* Unified Theme Hint */}
          <div
            className="rounded-xl border px-3 py-2 text-[11px]"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--f-bg) 75%, var(--f-card))',
              borderColor: 'var(--f-line)',
              color: 'var(--f-muted)',
            }}
          >
            Fundos, cartões e textos seguem o <strong style={{ color: 'var(--f-text)' }}>Tema Global</strong> em Configurações. Aqui você personaliza os canais elétricos e o mostrador DH-670.
          </div>

          {/* Token Controls */}
          <div className="space-y-4">
            {groupedSections.map((sec) => (
              <div key={sec.group} className="space-y-2">
                <h3
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--f-muted)' }}
                >
                  {sec.title}
                </h3>
                <div className="space-y-2">
                  {sec.items.map((meta) => (
                    <TokenColorRow
                      key={meta.key}
                      meta={meta}
                      value={tokens[meta.key]}
                      baselineValue={baselinePresetTokens[meta.key]}
                      deriveActive={false}
                      onTokenChange={(hex, commit) =>
                        onTokenChange(meta.key, hex, {
                          commit,
                          deriveSurfaces: false,
                        })
                      }
                      onRestore={() => onRestoreToken(meta.key, false)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Sticky Footer */}
        <div
          className="px-4 py-3 border-t flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: 'var(--f-line)' }}
        >
          <button
            type="button"
            disabled={isDefaultTheme}
            onClick={onRestoreAll}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
            style={{
              backgroundColor: 'var(--f-bg)',
              borderColor: 'var(--f-line)',
              color: 'var(--f-text)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar padrão</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-bold cursor-pointer hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
            style={{
              backgroundColor: 'var(--f-primary)',
              color: 'var(--f-primary-fg, #FFFFFF)',
            }}
          >
            Concluir
          </button>
        </div>
      </div>
    </>
  );
};
