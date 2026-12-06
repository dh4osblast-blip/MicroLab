import type React from 'react';

export type BenchThemeTokenKey =
  | 'bg'
  | 'card'
  | 'line'
  | 'text'
  | 'muted'
  | 'v'
  | 'a'
  | 'w'
  | 'temp'
  | 'mem'
  | 'ok'
  | 'warn'
  | 'err'
  | 'meterFace'
  | 'meterNeedle';

export type BenchThemeTokens = Record<BenchThemeTokenKey, string>;

export interface PersistedBenchThemeV1 {
  v: 1;
  presetId?: string;
  tokens: BenchThemeTokens;
}

export interface BenchThemePreset {
  id: string;
  name: string;
  description: string;
  tokens: BenchThemeTokens;
}

export interface BenchThemeTokenMeta {
  key: BenchThemeTokenKey;
  cssVar: string;
  label: string;
  hint?: string;
  group: 'surface' | 'channels' | 'status';
  essential?: boolean;
  swatches: readonly string[];
}

export interface BenchWcagIssue {
  id: string;
  label: string;
  foregroundKey: BenchThemeTokenKey;
  backgroundKey: 'bg' | 'card';
  ratio: number;
  minRatio: number;
}

export const BENCH_THEME_CSS_VAR_MAP: Record<BenchThemeTokenKey, string> = {
  bg: '--f-bg',
  card: '--f-card',
  line: '--f-line',
  text: '--f-text',
  muted: '--f-muted',
  v: '--f-v',
  a: '--f-a',
  w: '--f-w',
  temp: '--f-temp',
  mem: '--f-mem',
  ok: '--f-ok',
  warn: '--f-warn',
  err: '--f-err',
  meterFace: '--f-meter-face',
  meterNeedle: '--f-meter-needle',
};

/**
 * Tokens extraidos fielmente da tela atual de Fonte de bancada (preset MicroLab padrao).
 */
export const DEFAULT_VISOR_TOKENS: BenchThemeTokens = {
  bg: '#0B0F17',
  card: '#131B2E',
  line: '#2A3954',
  text: '#F1F5F9',
  muted: '#94A3B8',
  v: '#06B6D4',
  a: '#F59E0B',
  w: '#10B981',
  temp: '#F59E0B',
  mem: '#0056AB',
  ok: '#10B981',
  warn: '#F59E0B',
  err: '#DC2626',
  meterFace: '#EEF3FC',
  meterNeedle: '#E32219',
};

/**
 * Tokens fieis ao tema claro anterior ("Cores: marca"), agora como preset "MicroLab Claro".
 */
export const MICROLAB_LIGHT_TOKENS: BenchThemeTokens = {
  bg: '#F3F6FB',
  card: '#FFFFFF',
  line: '#D9E0EC',
  text: '#091B36',
  muted: '#727784',
  v: '#0056AB',
  a: '#EA580C',
  w: '#16A34A',
  temp: '#D97706',
  mem: '#0056AB',
  ok: '#10B981',
  warn: '#D97706',
  err: '#DC2626',
  meterFace: '#F3F6FB',
  meterNeedle: '#E32219',
};

export const BENCH_THEME_PRESETS: readonly BenchThemePreset[] = [
  {
    id: 'microlab',
    name: 'MicroLab',
    description: 'Visor escuro padrão',
    tokens: DEFAULT_VISOR_TOKENS,
  },
  {
    id: 'microlab-claro',
    name: 'MicroLab Claro',
    description: 'Tema claro da marca',
    tokens: MICROLAB_LIGHT_TOKENS,
  },
  {
    id: 'oled',
    name: 'OLED preto',
    description: 'Preto puro para telas OLED',
    tokens: {
      bg: '#000000',
      card: '#0A0D14',
      line: '#1F2937',
      text: '#F8FAFC',
      muted: '#9CA3AF',
      v: '#22D3EE',
      a: '#FBBF24',
      w: '#34D399',
      temp: '#FB923C',
      mem: '#2563EB',
      ok: '#22C55E',
      warn: '#FBBF24',
      err: '#EF4444',
      meterFace: '#E8EEF8',
      meterNeedle: '#EF4444',
    },
  },
  {
    id: 'grafite',
    name: 'Grafite',
    description: 'Cinza técnico neutro',
    tokens: {
      bg: '#181A1F',
      card: '#22262E',
      line: '#363C48',
      text: '#F3F4F6',
      muted: '#A1A8B5',
      v: '#38BDF8',
      a: '#F59E0B',
      w: '#10B981',
      temp: '#FB923C',
      mem: '#3B82F6',
      ok: '#10B981',
      warn: '#F59E0B',
      err: '#F87171',
      meterFace: '#EDF1F7',
      meterNeedle: '#DC2626',
    },
  },
  {
    id: 'marinho',
    name: 'Azul-marinho',
    description: 'Bancada marinho profundo',
    tokens: {
      bg: '#071426',
      card: '#0D203B',
      line: '#1E3A5F',
      text: '#EFF6FF',
      muted: '#93B4D8',
      v: '#38BDF8',
      a: '#FBBF24',
      w: '#2DD4BF',
      temp: '#F59E0B',
      mem: '#2563EB',
      ok: '#22C55E',
      warn: '#FBBF24',
      err: '#F87171',
      meterFace: '#EBF2FC',
      meterNeedle: '#E32219',
    },
  },
  {
    id: 'alto-contraste',
    name: 'Alto contraste',
    description: 'Leitura máxima sob luz forte',
    tokens: {
      bg: '#000000',
      card: '#0F131A',
      line: '#4B5563',
      text: '#FFFFFF',
      muted: '#E5E7EB',
      v: '#00E5FF',
      a: '#FFD600',
      w: '#00FF85',
      temp: '#FF9100',
      mem: '#3B82F6',
      ok: '#00FF85',
      warn: '#FFD600',
      err: '#FF4D4D',
      meterFace: '#FFFFFF',
      meterNeedle: '#D50000',
    },
  },
];

const SURFACE_SWATCHES = [
  '#0B0F17',
  '#000000',
  '#071426',
  '#181A1F',
  '#131B2E',
  '#2A3954',
  '#F3F6FB',
  '#FFFFFF',
] as const;

const TEXT_SWATCHES = [
  '#F1F5F9',
  '#FFFFFF',
  '#CBD5E1',
  '#94A3B8',
  '#727784',
  '#475569',
  '#091B36',
  '#000000',
] as const;

const CHANNEL_SWATCHES = [
  '#06B6D4',
  '#0056AB',
  '#3B82F6',
  '#F59E0B',
  '#EA580C',
  '#10B981',
  '#16A34A',
  '#EC4899',
] as const;

const STATUS_SWATCHES = [
  '#10B981',
  '#22C55E',
  '#F59E0B',
  '#D97706',
  '#DC2626',
  '#EF4444',
  '#06B6D4',
  '#0056AB',
] as const;

const METER_SWATCHES = [
  '#EEF3FC',
  '#FFFFFF',
  '#F3F6FB',
  '#FEFCE8',
  '#E32219',
  '#DC2626',
  '#F59E0B',
  '#0056AB',
] as const;

export const BENCH_TOKEN_META: readonly BenchThemeTokenMeta[] = [
  {
    key: 'bg',
    cssVar: '--f-bg',
    label: 'Fundo da página',
    hint: 'Fora do modo Avançado, ajusta cartão, bordas e texto secundário automaticamente.',
    group: 'surface',
    essential: true,
    swatches: SURFACE_SWATCHES,
  },
  {
    key: 'card',
    cssVar: '--f-card',
    label: 'Cartões e modais',
    group: 'surface',
    swatches: SURFACE_SWATCHES,
  },
  {
    key: 'line',
    cssVar: '--f-line',
    label: 'Bordas e divisórias',
    group: 'surface',
    swatches: SURFACE_SWATCHES,
  },
  {
    key: 'text',
    cssVar: '--f-text',
    label: 'Texto principal',
    group: 'surface',
    essential: true,
    swatches: TEXT_SWATCHES,
  },
  {
    key: 'muted',
    cssVar: '--f-muted',
    label: 'Texto secundário',
    group: 'surface',
    swatches: TEXT_SWATCHES,
  },
  {
    key: 'v',
    cssVar: '--f-v',
    label: 'Tensão (V)',
    group: 'channels',
    essential: true,
    swatches: CHANNEL_SWATCHES,
  },
  {
    key: 'a',
    cssVar: '--f-a',
    label: 'Corrente (A)',
    group: 'channels',
    essential: true,
    swatches: CHANNEL_SWATCHES,
  },
  {
    key: 'w',
    cssVar: '--f-w',
    label: 'Potência (W)',
    group: 'channels',
    essential: true,
    swatches: CHANNEL_SWATCHES,
  },
  {
    key: 'temp',
    cssVar: '--f-temp',
    label: 'Temperatura',
    hint: 'Gráfico térmico de 5 min e termômetro',
    group: 'channels',
    swatches: ['#F59E0B', '#D97706', '#FB923C', '#EA580C', '#EF4444', '#EC4899', '#06B6D4', '#10B981'],
  },
  {
    key: 'mem',
    cssVar: '--f-mem',
    label: 'Memórias salvas',
    hint: 'Botão de salvar e chips selecionados',
    group: 'channels',
    swatches: ['#0056AB', '#2563EB', '#3B82F6', '#06B6D4', '#10B981', '#8B5CF6', '#F59E0B', '#091B36'],
  },
  {
    key: 'ok',
    cssVar: '--f-ok',
    label: 'OK / Saída ligada',
    group: 'status',
    swatches: STATUS_SWATCHES,
  },
  {
    key: 'warn',
    cssVar: '--f-warn',
    label: 'Alerta / Simulação',
    group: 'status',
    swatches: STATUS_SWATCHES,
  },
  {
    key: 'err',
    cssVar: '--f-err',
    label: 'Erro / Proteção',
    group: 'status',
    swatches: STATUS_SWATCHES,
  },
  {
    key: 'meterFace',
    cssVar: '--f-meter-face',
    label: 'Mostrador DH-670',
    hint: 'Fundo do visor analógico (Etapa 3)',
    group: 'status',
    swatches: METER_SWATCHES,
  },
  {
    key: 'meterNeedle',
    cssVar: '--f-meter-needle',
    label: 'Ponteiro analógico',
    hint: 'Cor do ponteiro DH-670 (Etapa 3)',
    group: 'status',
    swatches: METER_SWATCHES,
  },
];

const HEX_COLOR_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
const STRICT_HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isValidHexInput(value: string): boolean {
  return HEX_COLOR_RE.test(String(value || '').trim());
}

export function normalizeHex(color: string, fallback = '#000000'): string {
  const raw = String(color || '').trim();
  const hexMatch = HEX_COLOR_RE.exec(raw);
  if (hexMatch) {
    const body = hexMatch[1];
    if (body.length === 3) {
      return `#${body[0]}${body[0]}${body[1]}${body[1]}${body[2]}${body[2]}`.toUpperCase();
    }
    return `#${body}`.toUpperCase();
  }
  const rgbMatch = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(raw);
  if (rgbMatch) {
    const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
    return `#${toHex(Number(rgbMatch[1]))}${toHex(Number(rgbMatch[2]))}${toHex(Number(rgbMatch[3]))}`.toUpperCase();
  }
  return fallback;
}

export function hexToRgb(color: string, fallback = '#000000'): [number, number, number] {
  const hex = normalizeHex(color, fallback).slice(1);
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

export function hexToRgbString(color: string, fallback = '#000000'): string {
  const [r, g, b] = hexToRgb(color, fallback);
  return `${r}, ${g}, ${b}`;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[clampByte(r), clampByte(g), clampByte(b)]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')}`.toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const lig = Math.max(0, Math.min(1, l));
  if (sat === 0) {
    const v = lig * 255;
    return rgbToHex(v, v, v);
  }
  const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
  const p = 2 * lig - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return rgbToHex(
    hue2rgb(hue / 360 + 1 / 3) * 255,
    hue2rgb(hue / 360) * 255,
    hue2rgb(hue / 360 - 1 / 3) * 255
  );
}

export function relativeLuminance(color: string): number {
  const [r, g, b] = hexToRgb(color).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isLightColor(color: string): boolean {
  return relativeLuminance(color) > 0.36;
}

export function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

/**
 * Deriva automaticamente --f-card, --f-line e --f-muted a partir da luminosidade de --f-bg.
 */
export function deriveSurfaceTokensFromBg(bgHex: string): Pick<BenchThemeTokens, 'card' | 'line' | 'muted'> {
  const cleanBg = normalizeHex(bgHex, DEFAULT_VISOR_TOKENS.bg);
  const [r, g, b] = hexToRgb(cleanBg);
  const [h, s, l] = rgbToHsl(r, g, b);
  const light = isLightColor(cleanBg);

  if (!light) {
    const cardL = Math.min(0.24, Math.max(0.055, l + 0.055));
    const cardS = s > 0.03 ? Math.min(0.6, Math.max(0.08, s * 0.92)) : 0;
    const card = hslToHex(h, cardS, cardL);

    const lineL = Math.min(0.4, Math.max(0.17, cardL + 0.12));
    const lineS = s > 0.03 ? Math.min(0.5, Math.max(0.1, s * 0.65)) : 0;
    const line = hslToHex(h, lineS, lineL);

    let mutedL = 0.66;
    const mutedS = s > 0.03 ? Math.min(0.28, s * 0.45) : 0;
    let muted = hslToHex(h, mutedS, mutedL);
    while (contrastRatio(muted, card) < 4.5 && mutedL < 0.94) {
      mutedL = Math.min(0.96, mutedL + 0.03);
      muted = hslToHex(h, mutedS, mutedL);
    }
    return { card, line, muted };
  }

  const card = l > 0.965 ? '#F3F6FB' : '#FFFFFF';
  const cardLig = rgbToHsl(...hexToRgb(card))[2];
  const lineL = Math.max(0.7, Math.min(0.88, Math.min(l, cardLig) - 0.13));
  const lineS = s > 0.03 ? Math.min(0.32, s * 0.5) : 0.14;
  const line = hslToHex(s > 0.03 ? h : 216, lineS, lineL);

  let mutedL = 0.43;
  const mutedS = s > 0.03 ? Math.min(0.22, s * 0.35) : 0.08;
  let muted = hslToHex(s > 0.03 ? h : 220, mutedS, mutedL);
  while ((contrastRatio(muted, card) < 4.5 || contrastRatio(muted, cleanBg) < 4.5) && mutedL > 0.12) {
    mutedL = Math.max(0.1, mutedL - 0.03);
    muted = hslToHex(s > 0.03 ? h : 220, mutedS, mutedL);
  }
  return { card, line, muted };
}

export function evaluateBenchThemeWcag(tokens: BenchThemeTokens): BenchWcagIssue[] {
  const issues: BenchWcagIssue[] = [];

  const textVsBg = contrastRatio(tokens.text, tokens.bg);
  if (textVsBg < 4.5) {
    issues.push({
      id: 'text-bg',
      label: 'Texto principal / Fundo',
      foregroundKey: 'text',
      backgroundKey: 'bg',
      ratio: textVsBg,
      minRatio: 4.5,
    });
  }

  const textVsCard = contrastRatio(tokens.text, tokens.card);
  if (textVsCard < 4.5) {
    issues.push({
      id: 'text-card',
      label: 'Texto principal / Cartão',
      foregroundKey: 'text',
      backgroundKey: 'card',
      ratio: textVsCard,
      minRatio: 4.5,
    });
  }

  const electricalChecks: Array<{ key: 'v' | 'a' | 'w' | 'temp'; label: string }> = [
    { key: 'v', label: 'Tensão (V) / Cartão' },
    { key: 'a', label: 'Corrente (A) / Cartão' },
    { key: 'w', label: 'Potência (W) / Cartão' },
    { key: 'temp', label: 'Temperatura / Cartão' },
  ];

  electricalChecks.forEach(({ key, label }) => {
    const ratio = contrastRatio(tokens[key], tokens.card);
    if (ratio < 3.0) {
      issues.push({
        id: `${key}-card`,
        label,
        foregroundKey: key,
        backgroundKey: 'card',
        ratio,
        minRatio: 3.0,
      });
    }
  });

  return issues;
}

function adjustColorAgainstSurface(
  colorHex: string,
  surfaceA: string,
  surfaceB: string,
  minRatio: number
): string {
  const cleanColor = normalizeHex(colorHex);
  if (contrastRatio(cleanColor, surfaceA) >= minRatio && contrastRatio(cleanColor, surfaceB) >= minRatio) {
    return cleanColor;
  }

  const [h, s] = rgbToHsl(...hexToRgb(cleanColor));
  const darkSurface = !isLightColor(surfaceA);
  let bestHex = cleanColor;
  let bestMinRatio = Math.min(contrastRatio(cleanColor, surfaceA), contrastRatio(cleanColor, surfaceB));

  const startL = darkSurface ? 0.55 : 0.42;
  const endL = darkSurface ? 0.98 : 0.05;
  const step = darkSurface ? 0.02 : -0.02;

  for (let l = startL; darkSurface ? l <= endL : l >= endL; l += step) {
    const candidate = hslToHex(h, s, l);
    const ratio = Math.min(contrastRatio(candidate, surfaceA), contrastRatio(candidate, surfaceB));
    if (ratio > bestMinRatio) {
      bestMinRatio = ratio;
      bestHex = candidate;
    }
    if (ratio >= minRatio) {
      return candidate;
    }
  }

  // Fallback para preto/branco caso as duas superficies tenham luminancias extremas opostas
  const candidates = ['#FFFFFF', '#000000', '#F8FAFC', '#091B36'];
  for (const fallback of candidates) {
    const ratio = Math.min(contrastRatio(fallback, surfaceA), contrastRatio(fallback, surfaceB));
    if (ratio > bestMinRatio) {
      bestMinRatio = ratio;
      bestHex = fallback;
    }
  }
  return bestHex;
}

export function autoFixBenchThemeContrast(tokens: BenchThemeTokens): BenchThemeTokens {
  const next: BenchThemeTokens = { ...tokens };

  // Garantir contraste >= 4.5:1 do texto principal contra fundo e cartao
  const textMinBg = contrastRatio(next.text, next.bg);
  const textMinCard = contrastRatio(next.text, next.card);
  if (textMinBg < 4.5 || textMinCard < 4.5) {
    const lightSurface = isLightColor(next.card);
    const preferred = lightSurface ? '#091B36' : '#F8FAFC';
    if (contrastRatio(preferred, next.bg) >= 4.5 && contrastRatio(preferred, next.card) >= 4.5) {
      next.text = preferred;
    } else {
      next.text = adjustColorAgainstSurface(next.text, next.card, next.bg, 4.6);
    }
  }

  // Garantir contraste >= 3.0:1 das grandezas eletricas contra o cartao
  (['v', 'a', 'w', 'temp'] as const).forEach((key) => {
    if (contrastRatio(next[key], next.card) < 3.0) {
      next[key] = adjustColorAgainstSurface(next[key], next.card, next.card, 3.2);
    }
  });

  return next;
}

export function getBenchPresetById(presetId?: string): BenchThemePreset | undefined {
  if (!presetId) return undefined;
  return BENCH_THEME_PRESETS.find((p) => p.id === presetId);
}

export function tokensEqual(a: BenchThemeTokens, b: BenchThemeTokens): boolean {
  return (Object.keys(BENCH_THEME_CSS_VAR_MAP) as BenchThemeTokenKey[]).every(
    (k) => normalizeHex(a[k]) === normalizeHex(b[k])
  );
}

export function detectMatchingPresetId(tokens: BenchThemeTokens): string {
  const match = BENCH_THEME_PRESETS.find((p) => tokensEqual(p.tokens, tokens));
  return match ? match.id : 'personalizado';
}

export function parsePersistedBenchTheme(rawValue: unknown): PersistedBenchThemeV1 | null {
  if (!rawValue) return null;
  if (typeof rawValue === 'object') {
    const obj = rawValue as Partial<PersistedBenchThemeV1>;
    if (obj.v === 1 && obj.tokens && typeof obj.tokens === 'object') {
      const basePreset = getBenchPresetById(obj.presetId)?.tokens ?? DEFAULT_VISOR_TOKENS;
      const sanitized = sanitizeTokens(obj.tokens, basePreset);
      return {
        v: 1,
        presetId: obj.presetId ? String(obj.presetId) : detectMatchingPresetId(sanitized),
        tokens: sanitized,
      };
    }
    return null;
  }
  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!trimmed || trimmed === 'br') return null;
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as Partial<PersistedBenchThemeV1>;
        if (parsed && parsed.v === 1 && parsed.tokens && typeof parsed.tokens === 'object') {
          const basePreset = getBenchPresetById(parsed.presetId)?.tokens ?? DEFAULT_VISOR_TOKENS;
          const sanitized = sanitizeTokens(parsed.tokens, basePreset);
          return {
            v: 1,
            presetId: parsed.presetId ? String(parsed.presetId) : detectMatchingPresetId(sanitized),
            tokens: sanitized,
          };
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function sanitizeTokens(
  partial: Partial<Record<BenchThemeTokenKey, unknown>>,
  base: BenchThemeTokens = DEFAULT_VISOR_TOKENS
): BenchThemeTokens {
  const next: BenchThemeTokens = { ...base };
  (Object.keys(BENCH_THEME_CSS_VAR_MAP) as BenchThemeTokenKey[]).forEach((key) => {
    const val = partial[key];
    if (typeof val === 'string' && STRICT_HEX_RE.test(val.trim())) {
      next[key] = normalizeHex(val, base[key]);
    }
  });
  return next;
}

export function resolveBenchThemeState(fonteTema: unknown): {
  presetId: string;
  tokens: BenchThemeTokens;
  persisted: PersistedBenchThemeV1;
} {
  if (fonteTema === 'br') {
    const tokens = { ...MICROLAB_LIGHT_TOKENS };
    return {
      presetId: 'microlab-claro',
      tokens,
      persisted: { v: 1, presetId: 'microlab-claro', tokens },
    };
  }
  const parsed = parsePersistedBenchTheme(fonteTema);
  if (parsed) {
    const presetId = parsed.presetId || detectMatchingPresetId(parsed.tokens);
    return {
      presetId,
      tokens: parsed.tokens,
      persisted: { v: 1, presetId, tokens: parsed.tokens },
    };
  }
  const tokens = { ...DEFAULT_VISOR_TOKENS };
  return {
    presetId: 'microlab',
    tokens,
    persisted: { v: 1, presetId: 'microlab', tokens },
  };
}

export function resolveFonteThemeTokens(fonteTema: unknown): BenchThemeTokens {
  return resolveBenchThemeState(fonteTema).tokens;
}

export function isFonteThemeDark(fonteTema: unknown): boolean {
  const tokens = resolveFonteThemeTokens(fonteTema);
  return !isLightColor(tokens.bg);
}

export function buildFonteCssVars(
  tokens: BenchThemeTokens,
  accentColor?: string
): React.CSSProperties {
  const vars: Record<string, string> = {};
  (Object.keys(BENCH_THEME_CSS_VAR_MAP) as BenchThemeTokenKey[]).forEach((key) => {
    vars[BENCH_THEME_CSS_VAR_MAP[key]] = tokens[key];
  });
  const primary = accentColor ? normalizeHex(accentColor, '#38BDF8') : '#0056AB';
  vars['--f-primary'] = primary;
  vars['--f-primary-fg'] = pickReadableForeground(primary);
  vars['--f-scope-bg'] = isLightColor(tokens.bg) ? '#0B1220' : tokens.bg === '#0B0F17' ? '#0B1220' : tokens.bg;
  return vars as React.CSSProperties;
}

export function readCssToken(
  el: Element | null,
  varName: string,
  fallback: string
): string {
  if (!el || typeof window === 'undefined') return fallback;
  const val = window.getComputedStyle(el).getPropertyValue(varName).trim();
  return val || fallback;
}

// ============================================================================
// Etapa 4: Sistema Global de Cores & Presets do MicroLab OS (db.cfg.sysTheme)
// ============================================================================

export type SysThemeTokenKey =
  | 'bg'
  | 'card'
  | 'line'
  | 'text'
  | 'muted'
  | 'accent'
  | 'ok'
  | 'warn'
  | 'err';

export type SysThemeTokens = Record<SysThemeTokenKey, string>;

export interface PersistedSysThemeV1 {
  v: 1;
  presetId?: string;
  tokens: SysThemeTokens;
}

export interface SysThemePreset {
  id: string;
  name: string;
  description: string;
  tokens: SysThemeTokens;
}

export interface SysThemeTokenMeta {
  key: SysThemeTokenKey;
  cssVar: string;
  label: string;
  hint?: string;
  group: 'surface' | 'semantic';
  essential?: boolean;
  swatches: readonly string[];
}

export interface SysWcagIssue {
  id: string;
  label: string;
  foregroundKey: SysThemeTokenKey;
  backgroundKey: 'bg' | 'card';
  ratio: number;
  minRatio: number;
}

export const SYS_THEME_CSS_VAR_MAP: Record<SysThemeTokenKey, string> = {
  bg: '--bg',
  card: '--card',
  line: '--line',
  text: '--text',
  muted: '--muted',
  accent: '--accent',
  ok: '--ok',
  warn: '--warn',
  err: '--err',
};

export const DEFAULT_SYS_THEME_TOKENS: SysThemeTokens = {
  bg: '#0B0F17',
  card: '#131B2E',
  line: '#2A3954',
  text: '#F1F5F9',
  muted: '#94A3B8',
  accent: '#38BDF8',
  ok: '#22C55E',
  warn: '#F59E0B',
  err: '#F87171',
};

export const SYS_THEME_PRESETS: readonly SysThemePreset[] = [
  {
    id: 'microlab',
    name: 'MicroLab',
    description: 'Escuro padrão de bancada (WCAG AA)',
    tokens: DEFAULT_SYS_THEME_TOKENS,
  },
  {
    id: 'microlab-claro',
    name: 'MicroLab Claro',
    description: 'Tema claro clássico da marca',
    tokens: {
      bg: '#F3F6FB',
      card: '#FFFFFF',
      line: '#D9E0EC',
      text: '#091B36',
      muted: '#5B6472',
      accent: '#0056AB',
      ok: '#15803D',
      warn: '#B45309',
      err: '#DC2626',
    },
  },
  {
    id: 'oled',
    name: 'OLED preto',
    description: 'Preto puro para telas OLED',
    tokens: {
      bg: '#000000',
      card: '#0A0D14',
      line: '#1F2937',
      text: '#F8FAFC',
      muted: '#9CA3AF',
      accent: '#38BDF8',
      ok: '#22C55E',
      warn: '#FBBF24',
      err: '#F87171',
    },
  },
  {
    id: 'grafite',
    name: 'Grafite',
    description: 'Cinza técnico neutro de alto conforto',
    tokens: {
      bg: '#181A1F',
      card: '#22262E',
      line: '#363C48',
      text: '#F3F4F6',
      muted: '#A1A8B5',
      accent: '#38BDF8',
      ok: '#34D399',
      warn: '#FBBF24',
      err: '#F87171',
    },
  },
  {
    id: 'marinho',
    name: 'Azul-marinho',
    description: 'Bancada marinho profundo',
    tokens: {
      bg: '#071426',
      card: '#0D203B',
      line: '#1E3A5F',
      text: '#EFF6FF',
      muted: '#93B4D8',
      accent: '#38BDF8',
      ok: '#22C55E',
      warn: '#FBBF24',
      err: '#F87171',
    },
  },
  {
    id: 'alto-contraste',
    name: 'Alto contraste',
    description: 'Leitura máxima sob iluminação forte',
    tokens: {
      bg: '#000000',
      card: '#0F131A',
      line: '#4B5563',
      text: '#FFFFFF',
      muted: '#E5E7EB',
      accent: '#38BDF8',
      ok: '#00FF85',
      warn: '#FFD600',
      err: '#FF6B6B',
    },
  },
];

export const SYS_TOKEN_META: readonly SysThemeTokenMeta[] = [
  {
    key: 'bg',
    cssVar: '--bg',
    label: 'Fundo principal',
    hint: 'Fora do modo Avançado, ajusta cartões, bordas e texto secundário automaticamente.',
    group: 'surface',
    essential: true,
    swatches: SURFACE_SWATCHES,
  },
  {
    key: 'card',
    cssVar: '--card',
    label: 'Cartões e painéis',
    group: 'surface',
    swatches: SURFACE_SWATCHES,
  },
  {
    key: 'line',
    cssVar: '--line',
    label: 'Bordas e divisórias',
    group: 'surface',
    swatches: SURFACE_SWATCHES,
  },
  {
    key: 'text',
    cssVar: '--text',
    label: 'Texto principal',
    group: 'surface',
    essential: true,
    swatches: TEXT_SWATCHES,
  },
  {
    key: 'muted',
    cssVar: '--muted',
    label: 'Texto secundário',
    group: 'surface',
    swatches: ['#94A3B8', '#CBD5E1', '#E5E7EB', '#93B4D8', '#5B6472', '#475569', '#64748B', '#334155'],
  },
  {
    key: 'accent',
    cssVar: '--accent',
    label: 'Cor de destaque',
    hint: 'Botões primários, links, seleção e abas ativas',
    group: 'semantic',
    essential: true,
    swatches: ['#38BDF8', '#0056AB', '#2563EB', '#06B6D4', '#10B981', '#8B5CF6', '#F59E0B', '#EC4899'],
  },
  {
    key: 'ok',
    cssVar: '--ok',
    label: 'Positivo / Entradas',
    hint: 'Lucros, receitas, status concluído e aprovações',
    group: 'semantic',
    swatches: ['#22C55E', '#15803D', '#34D399', '#10B981', '#00FF85', '#16A34A', '#4ADE80', '#059669'],
  },
  {
    key: 'warn',
    cssVar: '--warn',
    label: 'Alerta / Atenção',
    hint: 'Pendências, prazos próximos e avisos',
    group: 'semantic',
    swatches: ['#F59E0B', '#FBBF24', '#B45309', '#D97706', '#FFD600', '#FB923C', '#EA580C', '#CA8A04'],
  },
  {
    key: 'err',
    cssVar: '--err',
    label: 'Saída / Crítico',
    hint: 'Despesas, cancelamentos, estoque esgotado e erros',
    group: 'semantic',
    swatches: ['#F87171', '#DC2626', '#EF4444', '#FF6B6B', '#FB7185', '#B91C1C', '#E11D48', '#F43F5E'],
  },
];

export function getSysPresetById(presetId?: string): SysThemePreset | undefined {
  if (!presetId) return undefined;
  return SYS_THEME_PRESETS.find((p) => p.id === presetId);
}

export function sysTokensEqual(a: SysThemeTokens, b: SysThemeTokens): boolean {
  return (Object.keys(SYS_THEME_CSS_VAR_MAP) as SysThemeTokenKey[]).every(
    (k) => normalizeHex(a[k]) === normalizeHex(b[k])
  );
}

export function detectMatchingSysPresetId(tokens: SysThemeTokens): string {
  const match = SYS_THEME_PRESETS.find((p) => sysTokensEqual(p.tokens, tokens));
  return match ? match.id : 'personalizado';
}

export function sanitizeSysTokens(
  partial: Partial<Record<SysThemeTokenKey, unknown>>,
  base: SysThemeTokens = DEFAULT_SYS_THEME_TOKENS
): SysThemeTokens {
  const next: SysThemeTokens = { ...base };
  (Object.keys(SYS_THEME_CSS_VAR_MAP) as SysThemeTokenKey[]).forEach((key) => {
    const val = partial[key];
    if (typeof val === 'string' && STRICT_HEX_RE.test(val.trim())) {
      next[key] = normalizeHex(val, base[key]);
    }
  });
  return next;
}

export function parsePersistedSysTheme(rawValue: unknown): PersistedSysThemeV1 | null {
  if (!rawValue) return null;
  if (typeof rawValue === 'object') {
    const obj = rawValue as Partial<PersistedSysThemeV1>;
    if (obj.v === 1 && obj.tokens && typeof obj.tokens === 'object') {
      const basePreset = getSysPresetById(obj.presetId)?.tokens ?? DEFAULT_SYS_THEME_TOKENS;
      const sanitized = sanitizeSysTokens(obj.tokens, basePreset);
      return {
        v: 1,
        presetId: obj.presetId ? String(obj.presetId) : detectMatchingSysPresetId(sanitized),
        tokens: sanitized,
      };
    }
    return null;
  }
  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as Partial<PersistedSysThemeV1>;
        if (parsed && parsed.v === 1 && parsed.tokens && typeof parsed.tokens === 'object') {
          const basePreset = getSysPresetById(parsed.presetId)?.tokens ?? DEFAULT_SYS_THEME_TOKENS;
          const sanitized = sanitizeSysTokens(parsed.tokens, basePreset);
          return {
            v: 1,
            presetId: parsed.presetId ? String(parsed.presetId) : detectMatchingSysPresetId(sanitized),
            tokens: sanitized,
          };
        }
      } catch {
        return null;
      }
    } else {
      const preset = getSysPresetById(trimmed);
      if (preset) {
        return { v: 1, presetId: preset.id, tokens: { ...preset.tokens } };
      }
    }
  }
  return null;
}

export function resolveSysThemeState(sysTheme: unknown): {
  presetId: string;
  tokens: SysThemeTokens;
  persisted: PersistedSysThemeV1;
  isDark: boolean;
} {
  const parsed = parsePersistedSysTheme(sysTheme);
  if (parsed) {
    const presetId = parsed.presetId || detectMatchingSysPresetId(parsed.tokens);
    return {
      presetId,
      tokens: parsed.tokens,
      persisted: { v: 1, presetId, tokens: parsed.tokens },
      isDark: !isLightColor(parsed.tokens.bg),
    };
  }
  const tokens = { ...DEFAULT_SYS_THEME_TOKENS };
  return {
    presetId: 'microlab',
    tokens,
    persisted: { v: 1, presetId: 'microlab', tokens },
    isDark: true,
  };
}

export function evaluateSysThemeWcag(tokens: SysThemeTokens): SysWcagIssue[] {
  const issues: SysWcagIssue[] = [];
  const checks: Array<{
    id: string;
    label: string;
    fg: SysThemeTokenKey;
    bg: 'bg' | 'card';
    minRatio: number;
  }> = [
    { id: 'text-bg', label: 'Texto principal / Fundo', fg: 'text', bg: 'bg', minRatio: 4.5 },
    { id: 'text-card', label: 'Texto principal / Cartão', fg: 'text', bg: 'card', minRatio: 4.5 },
    { id: 'muted-bg', label: 'Texto secundário / Fundo', fg: 'muted', bg: 'bg', minRatio: 4.5 },
    { id: 'muted-card', label: 'Texto secundário / Cartão', fg: 'muted', bg: 'card', minRatio: 4.5 },
    { id: 'accent-card', label: 'Destaque / Cartão', fg: 'accent', bg: 'card', minRatio: 4.5 },
    { id: 'ok-card', label: 'Positivo / Cartão', fg: 'ok', bg: 'card', minRatio: 4.5 },
    { id: 'warn-card', label: 'Alerta / Cartão', fg: 'warn', bg: 'card', minRatio: 4.5 },
    { id: 'err-card', label: 'Crítico / Cartão', fg: 'err', bg: 'card', minRatio: 4.5 },
  ];

  checks.forEach((c) => {
    const ratio = contrastRatio(tokens[c.fg], tokens[c.bg]);
    if (ratio < c.minRatio) {
      issues.push({
        id: c.id,
        label: c.label,
        foregroundKey: c.fg,
        backgroundKey: c.bg,
        ratio,
        minRatio: c.minRatio,
      });
    }
  });

  return issues;
}

export function autoFixSysThemeContrast(tokens: SysThemeTokens): SysThemeTokens {
  const next: SysThemeTokens = { ...tokens };
  const lightSurface = isLightColor(next.card);

  if (contrastRatio(next.text, next.bg) < 4.5 || contrastRatio(next.text, next.card) < 4.5) {
    const preferred = lightSurface ? '#091B36' : '#F8FAFC';
    next.text =
      contrastRatio(preferred, next.bg) >= 4.5 && contrastRatio(preferred, next.card) >= 4.5
        ? preferred
        : adjustColorAgainstSurface(next.text, next.card, next.bg, 4.6);
  }

  if (contrastRatio(next.muted, next.bg) < 4.5 || contrastRatio(next.muted, next.card) < 4.5) {
    next.muted = adjustColorAgainstSurface(next.muted, next.card, next.bg, 4.6);
  }

  (['accent', 'ok', 'warn', 'err'] as const).forEach((key) => {
    if (contrastRatio(next[key], next.card) < 4.5 || contrastRatio(next[key], next.bg) < 4.5) {
      next[key] = adjustColorAgainstSurface(next[key], next.card, next.bg, 4.6);
    }
  });

  return next;
}

export function pickReadableForeground(bgColor: string): string {
  const clean = normalizeHex(bgColor, '#0056AB');
  const whiteRatio = contrastRatio('#FFFFFF', clean);
  const darkRatio = contrastRatio('#091B36', clean);
  return whiteRatio >= darkRatio ? '#FFFFFF' : '#091B36';
}

export function buildGlobalThemeCssVars(tokens: SysThemeTokens): Record<string, string> {
  const light = isLightColor(tokens.bg);
  const darkHoverMix = light ? '#000000' : '#FFFFFF';
  return {
    '--bg': tokens.bg,
    '--card': tokens.card,
    '--line': tokens.line,
    '--text': tokens.text,
    '--muted': tokens.muted,
    '--accent': tokens.accent,
    '--ok': tokens.ok,
    '--warn': tokens.warn,
    '--err': tokens.err,
    '--bg-soft': light
      ? `color-mix(in srgb, ${tokens.bg} 86%, ${tokens.card})`
      : `color-mix(in srgb, ${tokens.bg} 55%, ${tokens.card})`,
    '--sidebar-bg': light
      ? tokens.card
      : `color-mix(in srgb, ${tokens.bg} 52%, ${tokens.card})`,
    '--header-bg': `color-mix(in srgb, ${tokens.card} 92%, transparent)`,
    '--text-soft': `color-mix(in srgb, ${tokens.text} 80%, ${tokens.muted})`,
    '--accent-soft': `color-mix(in srgb, ${tokens.accent} 14%, ${tokens.card})`,
    '--accent-soft-hover': `color-mix(in srgb, ${tokens.accent} 22%, ${tokens.card})`,
    '--accent-hover': `color-mix(in srgb, ${tokens.accent} 85%, ${darkHoverMix})`,
    '--accent-fg': pickReadableForeground(tokens.accent),
    '--ok-soft': `color-mix(in srgb, ${tokens.ok} 16%, ${tokens.card})`,
    '--ok-fg': pickReadableForeground(tokens.ok),
    '--warn-soft': `color-mix(in srgb, ${tokens.warn} 16%, ${tokens.card})`,
    '--warn-fg': pickReadableForeground(tokens.warn),
    '--err-soft': `color-mix(in srgb, ${tokens.err} 16%, ${tokens.card})`,
    '--err-fg': pickReadableForeground(tokens.err),
    '--scrim': light ? 'rgba(9, 27, 54, 0.52)' : 'rgba(2, 6, 14, 0.72)',
  };
}

/**
 * Unifica os tokens globais do sistema (superficies, texto, estados) com os tokens
 * exclusivos de instrumentacao da Fonte de bancada (--f-v, --f-a, --f-w, --f-temp, --f-mem, DH-670).
 */
export function resolveUnifiedBenchTokens(
  fonteTema: unknown,
  sysTheme: unknown
): {
  presetId: string;
  tokens: BenchThemeTokens;
  sysState: ReturnType<typeof resolveSysThemeState>;
} {
  const sysState = resolveSysThemeState(sysTheme);
  const benchState = resolveBenchThemeState(fonteTema);
  const unified: BenchThemeTokens = {
    ...benchState.tokens,
    bg: sysState.tokens.bg,
    card: sysState.tokens.card,
    line: sysState.tokens.line,
    text: sysState.tokens.text,
    muted: sysState.tokens.muted,
    ok: sysState.tokens.ok,
    warn: sysState.tokens.warn,
    err: sysState.tokens.err,
  };
  return {
    presetId: sysState.presetId,
    tokens: unified,
    sysState,
  };
}

