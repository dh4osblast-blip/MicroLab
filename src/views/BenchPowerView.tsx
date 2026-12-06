import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bluetooth,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  FlaskConical,
  Lock,
  Palette,
  Power,
  Printer,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  Thermometer,
  Trash2,
  Unplug,
  Unlock,
  Usb,
  X,
  Zap,
} from 'lucide-react';
import { PowerSupplyMemory, PowerSupplyTestEntry } from '../types/lab';
import { useLabStore } from '../store/useLabStore';
import {
  EvidenceEvent,
  ModbusClient,
  ProtKey,
  TELEMETRY_THRESHOLDS,
  ZK_LIMITS,
  ZK_PGRP_MAX,
  ZK_PROT_KEYS,
  ZkSessionSummary,
  ZkSessionTracker,
  ZkTelemetrySample,
  ZkSimulatedTransport,
  ZkTransport,
  connectWebBluetooth,
  connectWebSerial,
  createModbusClient,
  createSimulatedTransport,
  isValidProtWrite,
  parseZkRegisters,
  protDivisor,
  protRange,
  protRegAddress,
} from '../services/zkSk150c';
import {
  BenchThemeTokenKey,
  BenchThemeTokens,
  DEFAULT_SYS_THEME_TOKENS,
  DEFAULT_VISOR_TOKENS,
  PersistedBenchThemeV1,
  buildFonteCssVars,
  deriveSurfaceTokensFromBg,
  detectMatchingPresetId,
  getBenchPresetById,
  getSysPresetById,
  hexToRgbString,
  isLightColor,
  readCssToken,
  resolveBenchThemeState,
  resolveUnifiedBenchTokens,
} from '../services/benchPowerTheme';
import { BenchColorEditor } from '../components/BenchColorEditor';
import { AnalogMeterDH670, DH670_SWEEP_DEG } from '../components/AnalogMeterDH670';

const VISOR_STORAGE_KEY = 'microlab_fonte_visor_v1';
const CURRENT_RANGE_STORAGE_KEY = 'microlab_fonte_faixa_corrente_v1';

type VisorMode = 'dig' | 'ana';
type CurrentRangePref = 'auto' | 'ma' | 'a';
type ActiveCurrentRange = 'mA' | 'A';

const readStoredVisorMode = (): VisorMode => {
  try {
    return window.localStorage.getItem(VISOR_STORAGE_KEY) === 'ana' ? 'ana' : 'dig';
  } catch {
    return 'dig';
  }
};

const readStoredCurrentRange = (): CurrentRangePref => {
  try {
    const v = window.localStorage.getItem(CURRENT_RANGE_STORAGE_KEY);
    return v === 'ma' || v === 'a' ? v : 'auto';
  } catch {
    return 'auto';
  }
};

const sliderToResistance = (sliderVal: number): number => {
  const ratio = clamp(sliderVal / 1000, 0, 1);
  return 0.2 * Math.pow(12000 / 0.2, ratio);
};

const resistanceToSlider = (ohms: number): number => {
  const safe = clamp(ohms, 0.2, 12000);
  return Math.round((Math.log(safe / 0.2) / Math.log(12000 / 0.2)) * 1000);
};

const fmtResistance = (ohms: number): string => {
  if (ohms >= 1000) return `${fmtComma(ohms / 1000, 1)} kΩ`;
  if (ohms >= 100) return `${fmtComma(ohms, 0)} Ω`;
  return `${fmtComma(ohms, 1)} Ω`;
};

type ConnectionState = 'disconnected' | 'connecting' | 'connected';

const MAX_HISTORY_POINTS = 120;
const TEMP_WINDOW_MS = 300_000;

export interface TempLogSample {
  timestamp: number;
  temp: number;
}

const fmtComma = (n: number, dec: number) => n.toFixed(dec).replace('.', ',');
const p2 = (n: number) => String(n).padStart(2, '0');
const fmtHms = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
const fmtStamp = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${fmtHms(d)}`;
};
const fmtDateBR = (ms: number) => {
  const d = new Date(ms);
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`;
};
const fmtDur = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${p2(Math.floor(s / 3600))}:${p2(Math.floor((s % 3600) / 60))}:${p2(s % 60)}`;
};
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

const niceScale = (x: number, min: number) => {
  const v = Math.max(x, min);
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) {
    if (m * exp >= v - 1e-9) return m * exp;
  }
  return 10 * exp;
};

const sampleTempInUnit = (s: ZkTelemetrySample, unit: 'C' | 'F'): number => {
  const hwUnit: 'C' | 'F' = s.tempUnit ?? 'C';
  if (hwUnit === unit) return s.tempC;
  return unit === 'F' ? s.tempC * 1.8 + 32 : (s.tempC - 32) / 1.8;
};

const fmtElapsedAgo = (deltaMs: number): string => {
  const sec = Math.max(0, Math.round(deltaMs / 1000));
  if (sec === 0) return 'agora';
  if (sec < 60) return `-${sec} s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `-${m}m ${p2(s)}s`;
};

const computeThermalRange = (
  points: TempLogSample[],
  otpLimit: number | null,
  unit: 'C' | 'F'
): { yMin: number; yMax: number; divVal: number } => {
  const minSpan = unit === 'F' ? 3.6 : 2.0;
  const divs = 4;
  if (points.length === 0) {
    const baseMin = unit === 'F' ? 75 : 24;
    const divVal = unit === 'F' ? 1.0 : 0.5;
    return { yMin: baseMin, yMax: baseMin + divVal * divs, divVal };
  }

  let rawMin = points[0].temp;
  let rawMax = points[0].temp;
  for (let i = 1; i < points.length; i++) {
    if (points[i].temp < rawMin) rawMin = points[i].temp;
    if (points[i].temp > rawMax) rawMax = points[i].temp;
  }

  const rawSpread = rawMax - rawMin;
  const targetSpan = Math.max(minSpan, rawSpread * 1.3 + (unit === 'F' ? 0.6 : 0.35));
  const rawStep = targetSpan / divs;
  const niceSteps = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50];
  const divVal = niceSteps.find((s) => s >= rawStep - 1e-9) ?? Math.ceil(rawStep / 10) * 10;
  const span = divVal * divs;
  const mid = (rawMin + rawMax) / 2;

  let yMin = Math.floor((mid - span / 2) / (divVal * 0.5)) * (divVal * 0.5);
  let yMax = yMin + span;

  const padEdge = divVal * 0.18;
  if (rawMax > yMax - padEdge) {
    yMax = Math.ceil((rawMax + padEdge) / (divVal * 0.5)) * (divVal * 0.5);
    yMin = yMax - span;
  }
  if (rawMin < yMin + padEdge) {
    yMin = Math.floor((rawMin - padEdge) / (divVal * 0.5)) * (divVal * 0.5);
    yMax = yMin + span;
  }

  // If OTP limit is close above yMax (within ~1.5 divs), expand gently so dashed line enters cleanly
  if (otpLimit !== null && Number.isFinite(otpLimit) && otpLimit > yMax && otpLimit <= yMax + divVal * 1.5) {
    const neededSpan = Math.max(span, otpLimit - yMin + divVal * 0.35);
    const nextStep = niceSteps.find((s) => s * divs >= neededSpan - 1e-9) ?? divVal;
    return { yMin, yMax: yMin + nextStep * divs, divVal: nextStep };
  }

  return { yMin, yMax, divVal };
};

// ---------------- RotaryKnob (kBuild SVG 1:1) ----------------

interface RotaryKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  ticksCount: number;
  tickStep: number;
  decimals: number;
  colorVar: string;
  fallbackColor: string;
  themeKey: string;
  disabled?: boolean;
  onChange: (nextVal: number) => void;
}

const knobAngle = (val: number, max: number) => -135 + (270 * clamp(val, 0, max)) / max;
const knobPoint = (r: number, deg: number): [number, number] => {
  const rad = (deg * Math.PI) / 180;
  return [140 + r * Math.sin(rad), 140 - r * Math.cos(rad)];
};
const knobArc = (val: number, max: number) => {
  const a = knobAngle(val, max);
  if (a <= -134.9) return '';
  const [x0, y0] = knobPoint(116, -135);
  const [x1, y1] = knobPoint(116, a);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A116 116 0 ${a + 135 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
};

const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  value,
  min,
  max,
  ticksCount,
  tickStep,
  decimals,
  colorVar,
  fallbackColor,
  themeKey,
  disabled = false,
  onChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [computedColors, setComputedColors] = useState({
    accent: fallbackColor,
    line: '#1b2a42',
    text: '#e8eef9',
    muted: '#9fb0cc',
    bg: '#0B0F17',
    card: '#131B2E',
    isLight: false,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const bgVal = readCssToken(el, '--f-bg', '#0B0F17');
    setComputedColors({
      accent: readCssToken(el, colorVar, fallbackColor),
      line: readCssToken(el, '--f-line', '#2A3954'),
      text: readCssToken(el, '--f-text', '#F1F5F9'),
      muted: readCssToken(el, '--f-muted', '#94A3B8'),
      bg: bgVal,
      card: readCssToken(el, '--f-card', '#131B2E'),
      isLight: isLightColor(bgVal),
    });
  }, [colorVar, fallbackColor, themeKey]);

  const commitValue = useCallback(
    (raw: number) => {
      const factor = 10 ** decimals;
      const rounded = clamp(Math.round(raw * factor) / factor, min, max);
      onChange(rounded);
    },
    [decimals, max, min, onChange]
  );

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el || disabled) return;
    const rect = el.getBoundingClientRect();
    const angle =
      (Math.atan2(clientX - (rect.left + rect.width / 2), -(clientY - (rect.top + rect.height / 2))) *
        180) /
      Math.PI;
    const clampedAngle = clamp(angle, -135, 135);
    commitValue(((clampedAngle + 135) / 270) * max);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (disabled) return;
      e.preventDefault();
      const step = e.ctrlKey ? 1 : e.shiftKey ? 0.01 : 0.1;
      commitValue(value + (e.deltaY < 0 ? 1 : -1) * step);
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [commitValue, disabled, value]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    const map: Record<string, number> = {
      ArrowUp: 1,
      ArrowRight: 1,
      ArrowDown: -1,
      ArrowLeft: -1,
      PageUp: 10,
      PageDown: -10,
    };
    const delta = map[e.key];
    const step = e.ctrlKey ? 1 : e.shiftKey ? 0.01 : 0.1;
    if (delta !== undefined) {
      e.preventDefault();
      commitValue(value + delta * step);
    } else if (e.key === 'Home') {
      e.preventDefault();
      commitValue(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      commitValue(max);
    }
  };

  const angle = knobAngle(value, max);
  const [needleX, needleY] = knobPoint(66, angle);

  return (
    <div
      ref={containerRef}
      tabIndex={disabled ? -1 : 0}
      role="slider"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Number(value.toFixed(decimals))}
      onKeyDown={handleKeyDown}
      onPointerDown={(e) => {
        if (disabled) return;
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromPointer(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) updateFromPointer(e.clientX, e.clientY);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      className={`w-36 h-36 mx-auto select-none touch-none rounded-full focus:outline-none focus:ring-2 focus:ring-[var(--f-v)]/60 ${
        disabled ? 'opacity-55 cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      <svg viewBox="0 0 280 280" className="w-full h-full" aria-hidden="true">
        <path
          d={knobArc(max, max)}
          fill="none"
          stroke={computedColors.isLight ? computedColors.line : `color-mix(in srgb, ${computedColors.line} 65%, ${computedColors.bg})`}
          strokeWidth="7"
          strokeLinecap="round"
        />
        {knobArc(value, max) && (
          <path
            d={knobArc(value, max)}
            fill="none"
            stroke={computedColors.accent}
            strokeWidth="7"
            strokeLinecap="round"
          />
        )}
        {Array.from({ length: ticksCount + 1 }, (_, j) => {
          const tickAngle = -135 + (270 * (j * tickStep)) / max;
          const isMajor = j % 10 === 0;
          const [x0, y0] = knobPoint(isMajor ? 99 : 104, tickAngle);
          const [x1, y1] = knobPoint(110, tickAngle);
          return (
            <line
              key={`tick-${j}`}
              x1={x0.toFixed(1)}
              y1={y0.toFixed(1)}
              x2={x1.toFixed(1)}
              y2={y1.toFixed(1)}
              stroke={
                isMajor
                  ? computedColors.text
                  : `color-mix(in srgb, ${computedColors.muted} 55%, ${computedColors.bg})`
              }
              strokeWidth={isMajor ? 2.4 : 1.2}
            />
          );
        })}
        {Array.from({ length: ticksCount + 1 }, (_, j) => {
          if (j % 10 !== 0) return null;
          const [lx, ly] = knobPoint(131, -135 + (270 * (j * tickStep)) / max);
          return (
            <text
              key={`lbl-${j}`}
              x={lx.toFixed(1)}
              y={ly.toFixed(1)}
              textAnchor="middle"
              dominantBaseline="central"
              fill={computedColors.muted}
              fontSize="14"
              fontFamily="monospace"
            >
              {Number((j * tickStep).toFixed(1))}
            </text>
          );
        })}
        <circle
          cx="140"
          cy="140"
          r="86"
          fill={
            computedColors.isLight
              ? `color-mix(in srgb, ${computedColors.line} 75%, ${computedColors.bg})`
              : computedColors.bg
          }
          stroke={computedColors.line}
          strokeWidth="2"
        />
        <circle
          cx="140"
          cy="140"
          r="78"
          fill={
            computedColors.isLight
              ? computedColors.card
              : `color-mix(in srgb, ${computedColors.text} 94%, ${computedColors.bg})`
          }
        />
        <line
          x1="140"
          y1="140"
          x2={needleX.toFixed(1)}
          y2={needleY.toFixed(1)}
          stroke={computedColors.accent}
          strokeWidth="6"
          strokeLinecap="round"
        />
        <circle cx="140" cy="140" r="7" fill={computedColors.accent} />
      </svg>
    </div>
  );
};

// ---------------- OscilloscopeCanvas (scope 1:1) ----------------

interface OscilloscopeCanvasProps {
  values: number[];
  timestamps: number[];
  setValue: number | null;
  minScale: number;
  unit: string;
  decimals: number;
  colorVar: string;
  fallbackColor: string;
  themeKey: string;
  hoverRatio: number | null;
  onHoverRatioChange: (ratio: number | null) => void;
}

const OscilloscopeCanvas: React.FC<OscilloscopeCanvasProps> = ({
  values,
  timestamps,
  setValue,
  minScale,
  unit,
  decimals,
  colorVar,
  fallbackColor,
  themeKey,
  hoverRatio,
  onHoverRatioChange,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const top = useMemo(
    () => niceScale(Math.max(...values, setValue || 0, 0) * 1.25, minScale),
    [values, setValue, minScale]
  );
  const divVal = top / 5;
  const divDec = divVal < 0.1 ? 3 : divVal < 1 ? 2 : 1;

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth * dpr;
    const h = canvas.clientHeight * dpr;
    if (!w || !h) return;
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d');
    if (!g) return;

    const scopeColor = readCssToken(canvas, colorVar, fallbackColor);
    const bgToken = readCssToken(canvas, '--f-bg', '#0B0F17');
    const lineToken = readCssToken(canvas, '--f-line', '#2A3954');
    const textToken = readCssToken(canvas, '--f-text', '#F1F5F9');
    const lightBg = isLightColor(bgToken);
    const gridRgb = hexToRgbString(textToken, lightBg ? '#091B36' : '#FFFFFF');
    const bgRgb = hexToRgbString(bgToken, '#0B0F17');

    g.clearRect(0, 0, w, h);

    // Grid 10x5
    g.lineWidth = dpr;
    for (let x = 0; x <= 10; x++) {
      g.strokeStyle =
        x === 5
          ? `rgba(${gridRgb}, ${lightBg ? 0.16 : 0.17})`
          : `rgba(${gridRgb}, 0.07)`;
      g.beginPath();
      g.moveTo((x * w) / 10, 0);
      g.lineTo((x * w) / 10, h);
      g.stroke();
    }
    for (let y = 0; y <= 5; y++) {
      g.strokeStyle =
        y === 0 || y === 5
          ? `rgba(${gridRgb}, ${lightBg ? 0.08 : 0.07})`
          : `rgba(${gridRgb}, ${lightBg ? 0.11 : 0.1})`;
      g.beginPath();
      g.moveTo(0, (y * h) / 5);
      g.lineTo(w, (y * h) / 5);
      g.stroke();
    }

    // Dashed setpoint line
    if (setValue !== null) {
      g.strokeStyle = scopeColor;
      g.globalAlpha = 0.45;
      g.setLineDash([6 * dpr, 6 * dpr]);
      const y = h - (h * setValue) / top;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
    }

    // Waveform
    if (values.length > 0) {
      g.strokeStyle = scopeColor;
      g.lineWidth = 2.2 * dpr;
      g.shadowColor = scopeColor;
      g.shadowBlur = lightBg ? 3 * dpr : 8 * dpr;
      g.beginPath();
      values.forEach((d, idx) => {
        const x = (w * (idx + MAX_HISTORY_POINTS - values.length)) / (MAX_HISTORY_POINTS - 1);
        const y = h - 2 * dpr - (h - 4 * dpr) * Math.min(d / top, 1);
        if (idx === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      });
      g.stroke();
      g.shadowBlur = 0;
    }

    // Interactive hover/touch crosshair & tooltip
    if (hoverRatio !== null && values.length > 0) {
      const L = values.length;
      const i = Math.round(hoverRatio * (MAX_HISTORY_POINTS - 1)) - (MAX_HISTORY_POINTS - L);
      if (i >= 0 && i < L) {
        const x = (w * (i + MAX_HISTORY_POINTS - L)) / (MAX_HISTORY_POINTS - 1);
        const y = h - 2 * dpr - (h - 4 * dpr) * Math.min(values[i] / top, 1);
        g.strokeStyle = lightBg ? `rgba(${gridRgb}, 0.45)` : 'rgba(180,195,220,0.55)';
        g.lineWidth = dpr;
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, h);
        g.stroke();

        g.fillStyle = scopeColor;
        g.beginPath();
        g.arc(x, y, 3.5 * dpr, 0, Math.PI * 2);
        g.fill();

        const secAgo = Math.max(0, (Date.now() - (timestamps[i] || Date.now())) / 1000);
        const txt = `${fmtComma(values[i], decimals)} ${unit} · -${fmtComma(secAgo, 1)} s`;
        g.font = `600 ${11 * dpr}px Poppins, system-ui, sans-serif`;
        const tw = g.measureText(txt).width + 14 * dpr;
        const tx = Math.min(Math.max(4 * dpr, x - tw / 2), w - tw - 4 * dpr);
        g.fillStyle = lightBg ? `rgba(${gridRgb}, 0.92)` : `rgba(${bgRgb}, 0.95)`;
        g.strokeStyle = lightBg ? scopeColor : lineToken;
        g.lineWidth = dpr;
        g.beginPath();
        g.rect(tx, 4 * dpr, tw, 20 * dpr);
        g.fill();
        g.stroke();
        g.fillStyle = '#ffffff';
        g.fillText(txt, tx + 7 * dpr, 18 * dpr);
      }
    }
  }, [values, timestamps, setValue, top, colorVar, fallbackColor, themeKey, hoverRatio, unit, decimals]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const onResize = () => renderCanvas();
    window.addEventListener('resize', onResize);
    let observer: ResizeObserver | null = null;
    if (wrapper && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => renderCanvas());
      observer.observe(wrapper);
    }
    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [renderCanvas]);

  const setFromClientX = (clientX: number) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    if (!rect.width) return;
    onHoverRatioChange(clamp((clientX - rect.left) / rect.width, 0, 1));
  };

  return (
    <div className="h-full flex flex-col justify-between gap-1">
      <div
        ref={wrapperRef}
        className="relative flex-1 min-h-[96px] rounded-xl border overflow-hidden"
        style={{ backgroundColor: 'var(--f-bg)', borderColor: 'var(--f-line)' }}
      >
        <canvas
          ref={canvasRef}
          onMouseMove={(e) => setFromClientX(e.clientX)}
          onMouseLeave={() => onHoverRatioChange(null)}
          onTouchStart={(e) => {
            if (e.touches[0]) setFromClientX(e.touches[0].clientX);
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) setFromClientX(e.touches[0].clientX);
          }}
          onTouchEnd={() => onHoverRatioChange(null)}
          className="w-full h-full block cursor-crosshair"
        />
      </div>
      <div
        className="text-[10px] font-mono tabular-nums shrink-0 leading-4"
        style={{ color: 'var(--f-muted)' }}
      >
        {fmtComma(divVal, divDec)} {unit}/div · 6 s/div
      </div>
    </div>
  );
};

// ---------------- ThermalHistoryCanvas (5-min oscilloscope) ----------------

interface ThermalHistoryCanvasProps {
  points: TempLogSample[];
  connected: boolean;
  unit: 'C' | 'F';
  otpLimit: number | null;
  isAlert: boolean;
  themeKey: string;
}

const ThermalHistoryCanvas: React.FC<ThermalHistoryCanvasProps> = ({
  points,
  connected,
  unit,
  otpLimit,
  isAlert,
  themeKey,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);

  const { yMin, yMax, divVal } = useMemo(
    () => computeThermalRange(points, otpLimit, unit),
    [points, otpLimit, unit]
  );

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const g = canvas.getContext('2d');
    if (!g) return;

    const tempToken = readCssToken(canvas, '--f-temp', '#F59E0B');
    const errToken = readCssToken(canvas, '--f-err', '#DC2626');
    const mutedToken = readCssToken(canvas, '--f-muted', '#94A3B8');
    const textToken = readCssToken(canvas, '--f-text', '#F1F5F9');
    const scopeBg = readCssToken(canvas, '--f-scope-bg', '#0B1220');

    const strokeColor = isAlert ? errToken : tempToken;
    const fillRgb = hexToRgbString(strokeColor, '#F59E0B');
    const errRgb = hexToRgbString(errToken, '#DC2626');
    const mutedRgb = hexToRgbString(mutedToken, '#94A3B8');
    const scopeBgRgb = hexToRgbString(scopeBg, '#0B1220');
    const scopeIsLight = isLightColor(scopeBg);
    const gridRgb = scopeIsLight ? hexToRgbString(textToken, '#091B36') : '255, 255, 255';

    g.clearRect(0, 0, w, h);

    // Scope surface driven by scoped CSS variable
    g.fillStyle = scopeBg;
    g.fillRect(0, 0, w, h);

    // Grid: 5 vertical divisions (1 min/div over 5 min) x 4 horizontal divisions
    g.lineWidth = dpr;
    for (let x = 0; x <= 5; x++) {
      const gx = (x * w) / 5;
      g.strokeStyle = x === 0 || x === 5 ? `rgba(${gridRgb}, 0.06)` : `rgba(${gridRgb}, 0.1)`;
      g.beginPath();
      g.moveTo(gx, 0);
      g.lineTo(gx, h);
      g.stroke();
    }
    for (let y = 0; y <= 4; y++) {
      const gy = (y * h) / 4;
      g.strokeStyle = y === 0 || y === 4 ? `rgba(${gridRgb}, 0.07)` : `rgba(${gridRgb}, 0.11)`;
      g.beginPath();
      g.moveTo(0, gy);
      g.lineTo(w, gy);
      g.stroke();
    }

    const padX = 2 * dpr;
    const padY = 5 * dpr;
    const plotW = Math.max(1, w - padX * 2);
    const plotH = Math.max(1, h - padY * 2);
    const span = Math.max(0.001, yMax - yMin);

    const tempToY = (temp: number) =>
      padY + plotH * (1 - clamp((temp - yMin) / span, 0, 1));

    // OTP threshold dashed line if within or right near visible scale
    if (otpLimit !== null && Number.isFinite(otpLimit) && otpLimit >= yMin - divVal * 0.25 && otpLimit <= yMax + divVal * 0.25) {
      const yOtp = clamp(padY + plotH * (1 - (otpLimit - yMin) / span), 2 * dpr, h - 2 * dpr);
      g.save();
      g.strokeStyle = `rgba(${errRgb}, 0.72)`;
      g.lineWidth = dpr;
      g.setLineDash([5 * dpr, 5 * dpr]);
      g.beginPath();
      g.moveTo(0, yOtp);
      g.lineTo(w, yOtp);
      g.stroke();
      g.setLineDash([]);
      g.font = `600 ${9.5 * dpr}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const otpTag = `OTP ${fmtComma(otpLimit, 0)}°${unit}`;
      const tagW = g.measureText(otpTag).width;
      const tagY = yOtp > 14 * dpr ? yOtp - 4 * dpr : yOtp + 11 * dpr;
      g.fillStyle = `rgba(${errRgb}, 0.9)`;
      g.fillText(otpTag, w - tagW - 6 * dpr, tagY);
      g.restore();
    }

    // Empty / Waiting state
    if (!connected || points.length < 2) {
      g.save();
      g.font = `500 ${11 * dpr}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      g.fillStyle = `rgba(${mutedRgb}, 0.82)`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('Aguardando leitura térmica (5 min)...', w / 2, h / 2);
      g.restore();
      return;
    }

    const anchorNow = points[points.length - 1].timestamp;
    const windowStart = anchorNow - TEMP_WINDOW_MS;
    const coords = points.map((pt) => {
      const ratio = clamp((pt.timestamp - windowStart) / TEMP_WINDOW_MS, 0, 1);
      return {
        x: padX + ratio * plotW,
        y: tempToY(pt.temp),
        pt,
      };
    });

    // Translucent vertical gradient fill below thermal trace
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, `rgba(${fillRgb}, 0.28)`);
    grad.addColorStop(1, `rgba(${fillRgb}, 0.01)`);

    g.save();
    g.beginPath();
    g.moveTo(coords[0].x, h);
    for (let i = 0; i < coords.length; i++) {
      g.lineTo(coords[i].x, coords[i].y);
    }
    g.lineTo(coords[coords.length - 1].x, h);
    g.closePath();
    g.fillStyle = grad;
    g.fill();
    g.restore();

    // Smooth thermal waveform with subtle oscilloscope glow
    g.save();
    g.strokeStyle = strokeColor;
    g.lineWidth = 2.1 * dpr;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.shadowColor = strokeColor;
    g.shadowBlur = 6 * dpr;
    g.beginPath();
    g.moveTo(coords[0].x, coords[0].y);
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const mx = (prev.x + curr.x) / 2;
      const my = (prev.y + curr.y) / 2;
      g.quadraticCurveTo(prev.x, prev.y, mx, my);
    }
    const lastCoord = coords[coords.length - 1];
    g.lineTo(lastCoord.x, lastCoord.y);
    g.stroke();
    g.restore();

    // Live endpoint beacon
    g.save();
    g.fillStyle = strokeColor;
    g.beginPath();
    g.arc(lastCoord.x, lastCoord.y, 2.8 * dpr, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // Interactive crosshair + tooltip
    if (hoverRatio !== null) {
      const targetX = padX + clamp(hoverRatio, 0, 1) * plotW;
      let nearest = coords[0];
      let bestDist = Math.abs(coords[0].x - targetX);
      for (let i = 1; i < coords.length; i++) {
        const d = Math.abs(coords[i].x - targetX);
        if (d < bestDist) {
          bestDist = d;
          nearest = coords[i];
        }
      }

      g.save();
      g.strokeStyle = `rgba(${mutedRgb}, 0.65)`;
      g.lineWidth = dpr;
      g.beginPath();
      g.moveTo(nearest.x, 0);
      g.lineTo(nearest.x, h);
      g.stroke();

      g.fillStyle = strokeColor;
      g.beginPath();
      g.arc(nearest.x, nearest.y, 3.6 * dpr, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = scopeBg;
      g.lineWidth = 1.5 * dpr;
      g.stroke();

      const elapsedLabel = fmtElapsedAgo(anchorNow - nearest.pt.timestamp);
      const txt = `${fmtComma(nearest.pt.temp, 1)} °${unit} · ${elapsedLabel}`;
      g.font = `600 ${10.5 * dpr}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const tw = g.measureText(txt).width + 14 * dpr;
      const tx = Math.min(Math.max(4 * dpr, nearest.x - tw / 2), w - tw - 4 * dpr);
      const ty = 4 * dpr;
      g.fillStyle = `rgba(${scopeBgRgb}, 0.94)`;
      g.strokeStyle = strokeColor;
      g.lineWidth = dpr;
      g.beginPath();
      g.roundRect(tx, ty, tw, 19 * dpr, 5 * dpr);
      g.fill();
      g.stroke();
      g.fillStyle = scopeIsLight ? textToken : '#f8fafc';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(txt, tx + 7 * dpr, ty + 9.5 * dpr);
      g.restore();
    }
  }, [points, connected, yMin, yMax, divVal, otpLimit, unit, isAlert, themeKey, hoverRatio]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const onResize = () => renderCanvas();
    window.addEventListener('resize', onResize);
    let observer: ResizeObserver | null = null;
    if (wrapper && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => renderCanvas());
      observer.observe(wrapper);
    }
    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [renderCanvas]);

  const setFromClientX = (clientX: number) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    if (!rect.width) return;
    setHoverRatio(clamp((clientX - rect.left) / rect.width, 0, 1));
  };

  return (
    <div className="space-y-1">
      <div
        ref={wrapperRef}
        className="relative h-[86px] md:h-[78px] rounded-xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--f-scope-bg)',
          borderColor: 'var(--f-line)',
        }}
      >
        <canvas
          ref={canvasRef}
          onMouseMove={(e) => setFromClientX(e.clientX)}
          onMouseLeave={() => setHoverRatio(null)}
          onTouchStart={(e) => {
            if (e.touches[0]) setFromClientX(e.touches[0].clientX);
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) setFromClientX(e.touches[0].clientX);
          }}
          onTouchEnd={() => setHoverRatio(null)}
          className="w-full h-full block cursor-crosshair touch-none"
        />
      </div>
      <div
        className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums"
        style={{ color: 'var(--f-muted)' }}
      >
        <span>
          {fmtComma(divVal, 1)} °{unit}/div · 1 min/div · janela 5 min
        </span>
        <span className="hidden sm:inline opacity-75">-5m → agora</span>
      </div>
    </div>
  );
};

// ---------------- Main BenchPowerView ----------------

export const BenchPowerView: React.FC = () => {
  const {
    state,
    savePowerMemory,
    deletePowerMemory,
    upsertOrderPowerTest,
    attachTelemetryToOrder,
    setPowerSupplyTheme,
    setSystemTheme,
    setPowerSupplyStatus,
  } = useLabStore();

  const savedTheme = useMemo(
    () => resolveBenchThemeState(state.cfg.fonteTema),
    [state.cfg.fonteTema]
  );
  const unifiedTheme = useMemo(
    () => resolveUnifiedBenchTokens(state.cfg.fonteTema, state.cfg.sysTheme),
    [state.cfg.fonteTema, state.cfg.sysTheme]
  );
  const [showColorEditor, setShowColorEditor] = useState(false);
  const [draftTheme, setDraftTheme] = useState<PersistedBenchThemeV1 | null>(null);
  const colorTriggerRef = useRef<HTMLButtonElement | null>(null);
  const themeSaveTimerRef = useRef<number | null>(null);
  const pendingThemeRef = useRef<PersistedBenchThemeV1 | null>(null);

  // Connection & Hardware Refs
  const transportRef = useRef<ZkTransport | null>(null);
  const simTransportRef = useRef<ZkSimulatedTransport | null>(null);
  const clientRef = useRef<ModbusClient | null>(null);
  const trackerRef = useRef<ZkSessionTracker | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const confirmOnTimerRef = useRef<number | null>(null);
  const pollFailCountRef = useRef(0);

  const [connState, setConnState] = useState<ConnectionState>('disconnected');
  const [connMode, setConnMode] = useState<'none' | 'ble' | 'usb' | 'sim'>('none');
  const [connLabel, setConnLabel] = useState('Desconectado');
  const [connError, setConnError] = useState('');
  const [commLost, setCommLost] = useState(false);

  // Local device display preferences (Visor mode + current range)
  const [visorMode, setVisorMode] = useState<VisorMode>(() => readStoredVisorMode());
  const [currentRangePref, setCurrentRangePref] = useState<CurrentRangePref>(() =>
    readStoredCurrentRange()
  );
  const [autoCurrentRange, setAutoCurrentRange] = useState<ActiveCurrentRange>('mA');

  // Simulation load controls
  const [simAutoCycle, setSimAutoCycle] = useState(true);
  const [simResistanceOhms, setSimResistanceOhms] = useState(12);
  const simAutoCycleRef = useRef(true);
  simAutoCycleRef.current = simAutoCycle;

  // DH-670 Analog needle refs & spring physics state
  const needleVRef = useRef<SVGGElement | null>(null);
  const needleIRef = useRef<SVGGElement | null>(null);
  const needleWRef = useRef<SVGGElement | null>(null);
  const needleSpringRef = useRef({
    v: { a: -DH670_SWEEP_DEG, v: 0 },
    i: { a: -DH670_SWEEP_DEG, v: 0 },
    w: { a: -DH670_SWEEP_DEG, v: 0 },
  });
  const needleTargetRatiosRef = useRef({ v: 0, i: 0, w: 0 });

  // Modbus & Scale Settings
  const [modbusAddr, setModbusAddr] = useState(1);
  const [baudRate, setBaudRate] = useState(115200);
  const [iscale, setIscale] = useState<100 | 1000>(1000);
  const [showOptionsDrawer, setShowOptionsDrawer] = useState(false);

  // Live Telemetry & Session Feed
  const [sample, setSample] = useState<ZkTelemetrySample | null>(null);
  const [history, setHistory] = useState<ZkTelemetrySample[]>([]);
  const [tempLog, setTempLog] = useState<TempLogSample[]>([]);
  const [events, setEvents] = useState<EvidenceEvent[]>([]);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const lastTempSampleTsRef = useRef<number>(0);

  // Control & Safety Interlocks
  const [controlUnlocked, setControlUnlocked] = useState(false);
  const [confirmOutputOn, setConfirmOutputOn] = useState(false);
  const [targetVoltage, setTargetVoltage] = useState('5.00');
  const [targetCurrent, setTargetCurrent] = useState('1.000');
  const [cmdBusy, setCmdBusy] = useState(false);
  const [cmdFeedback, setCmdFeedback] = useState('');

  // Editable Persistent Memories (fonteMem)
  const [selectedMemId, setSelectedMemId] = useState<string>('');
  const [memNameInput, setMemNameInput] = useState('');
  const [confirmDeleteMemId, setConfirmDeleteMemId] = useState<string | null>(null);

  // Protection Group (M0..M10)
  const [protGroup, setProtGroup] = useState(0);
  const [otpUnit, setOtpUnit] = useState<'C' | 'F'>('C');
  const prevOtpUnitRef = useRef<'C' | 'F'>('C');
  const [protReadOk, setProtReadOk] = useState(false);
  const [protBusy, setProtBusy] = useState(false);
  const [protFeedback, setProtFeedback] = useState('');
  const [showWriteProtModal, setShowWriteProtModal] = useState(false);
  const [protValues, setProtValues] = useState<Record<ProtKey, string>>({
    ovp: '48.00',
    ocp: '8.200',
    opp: '150.0',
    lvp: '0.00',
    otp: '85.0',
  });

  // Session Report Modal (relat)
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportSnapshot, setReportSnapshot] = useState<ZkSessionSummary | null>(null);
  const [reportOrderId, setReportOrderId] = useState<string>('');
  const [reportModel, setReportModel] = useState('');
  const [reportNotes, setReportNotes] = useState('');
  const [reportStatusMsg, setReportStatusMsg] = useState('');
  const [copiedWpp, setCopiedWpp] = useState(false);
  const [wppFallbackText, setWppFallbackText] = useState('');

  // Dynamic refs for Modbus safety callbacks
  const protContextRef = useRef({
    connected: false,
    outputOn: false,
    controlUnlocked: false,
    protReadOk: false,
    group: 0,
    otpUnit: 'C' as 'C' | 'F',
    iscale: 1000 as 100 | 1000,
  });

  protContextRef.current = {
    connected: connState === 'connected',
    outputOn: Boolean(sample?.outputOn),
    controlUnlocked,
    protReadOk,
    group: protGroup,
    otpUnit,
    iscale,
  };

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const clearConfirmOn = useCallback(() => {
    setConfirmOutputOn(false);
    if (confirmOnTimerRef.current !== null) {
      window.clearTimeout(confirmOnTimerRef.current);
      confirmOnTimerRef.current = null;
    }
  }, []);

  const cleanupTransport = useCallback(
    async (reason?: string, emergency = false) => {
      stopPolling();
      clearConfirmOn();
      if (trackerRef.current) {
        trackerRef.current.markClosed(emergency);
        setEvents([...trackerRef.current.events]);
      }
      const t = transportRef.current;
      transportRef.current = null;
      simTransportRef.current = null;
      clientRef.current = null;
      if (t) {
        await t.close();
      }
      setConnState('disconnected');
      setConnMode('none');
      setConnLabel('Desconectado');
      setCommLost(false);
      setControlUnlocked(false);
      setProtReadOk(false);
      setSample(null);
      setAutoCurrentRange('mA');
      setTempLog([]);
      lastTempSampleTsRef.current = 0;
      if (reason) setConnError(reason);
    },
    [clearConfirmOn, stopPolling]
  );

  // Convert existing 5-min thermal buffer seamlessly if otpUnit switches between °C and °F
  useEffect(() => {
    const prevUnit = prevOtpUnitRef.current;
    if (prevUnit === otpUnit) return;
    prevOtpUnitRef.current = otpUnit;
    setTempLog((prev) =>
      prev.map((pt) => ({
        timestamp: pt.timestamp,
        temp: otpUnit === 'F' ? pt.temp * 1.8 + 32 : (pt.temp - 32) / 1.8,
      }))
    );
  }, [otpUnit]);

  // Report runtime power supply status for idle/logout/PWA update safety interlocks
  useEffect(() => {
    setPowerSupplyStatus({
      connected: connState === 'connected',
      outputOn: Boolean(sample?.outputOn),
    });
  }, [connState, sample?.outputOn, setPowerSupplyStatus]);

  useEffect(() => {
    return () => {
      setPowerSupplyStatus({ connected: false, outputOn: false });
      lastTempSampleTsRef.current = 0;
      if (pollTimerRef.current !== null) window.clearInterval(pollTimerRef.current);
      if (confirmOnTimerRef.current !== null) window.clearTimeout(confirmOnTimerRef.current);
      if (transportRef.current) {
        void transportRef.current.close();
      }
    };
  }, [setPowerSupplyStatus]);

  const startSessionWithTransport = useCallback(
    async (transport: ZkTransport, mode: 'ble' | 'usb' | 'sim') => {
      const client = createModbusClient(
        transport,
        () => {
          const ctx = protContextRef.current;
          return ctx.connected && !ctx.outputOn && ctx.controlUnlocked && ctx.protReadOk;
        },
        () => ({
          group: protContextRef.current.group,
          otpUnit: protContextRef.current.otpUnit,
          iscale: protContextRef.current.iscale,
        })
      );

      transportRef.current = transport;
      clientRef.current = client;
      trackerRef.current = new ZkSessionTracker(transport.label);
      pollFailCountRef.current = 0;
      lastTempSampleTsRef.current = 0;
      setHistory([]);
      setTempLog([]);
      setEvents([]);
      setCommLost(false);
      setProtReadOk(false);
      setControlUnlocked(false);
      setConnError('');

      const regs = await client.readRegisters(modbusAddr, 0, 24);
      const firstSample = parseZkRegisters(regs, iscale);
      const initialUnit: 'C' | 'F' = regs[0x13] === 1 ? 'F' : 'C';
      setOtpUnit(initialUnit);
      prevOtpUnitRef.current = initialUnit;

      trackerRef.current.feed(firstSample, iscale);
      setSample(firstSample);
      setAutoCurrentRange(firstSample.outputOn && firstSample.iOut > 1.0 ? 'A' : 'mA');
      setHistory([firstSample]);
      if (Number.isFinite(firstSample.tempC)) {
        const t0 = sampleTempInUnit(firstSample, initialUnit);
        lastTempSampleTsRef.current = firstSample.timestamp;
        setTempLog([{ timestamp: firstSample.timestamp, temp: t0 }]);
      }
      setEvents([...trackerRef.current.events]);
      setTargetVoltage(firstSample.vSet.toFixed(2));
      setTargetCurrent(firstSample.iSet.toFixed(iscale === 1000 ? 3 : 2));

      setConnState('connected');
      setConnMode(mode);
      setConnLabel(transport.label);
      setCmdFeedback('Conectado. Nada foi escrito na fonte.');

      pollTimerRef.current = window.setInterval(async () => {
        if (!clientRef.current || transportRef.current !== transport) return;
        try {
          const nextRegs = await clientRef.current.readRegisters(modbusAddr, 0, 24);
          pollFailCountRef.current = 0;
          setCommLost(false);
          const nextSample = parseZkRegisters(nextRegs, protContextRef.current.iscale);
          trackerRef.current?.feed(nextSample, protContextRef.current.iscale);
          setSample(nextSample);
          setAutoCurrentRange((prev) => {
            if (!nextSample.outputOn) return 'mA';
            if (prev === 'mA' && nextSample.iOut > 1.0) return 'A';
            if (prev === 'A' && nextSample.iOut < 0.9) return 'mA';
            return prev;
          });
          if (simTransportRef.current && simAutoCycleRef.current) {
            setSimResistanceOhms(simTransportRef.current.getLoadState().resistanceOhms);
          }
          setHistory((prev) => [...prev.slice(-(MAX_HISTORY_POINTS - 1)), nextSample]);
          if (
            Number.isFinite(nextSample.tempC) &&
            nextSample.timestamp - lastTempSampleTsRef.current >= 450
          ) {
            lastTempSampleTsRef.current = nextSample.timestamp;
            const activeUnit = protContextRef.current.otpUnit;
            const tempVal = sampleTempInUnit(nextSample, activeUnit);
            const cutoff = nextSample.timestamp - TEMP_WINDOW_MS;
            setTempLog((prev) => {
              const pruned = prev.filter((pt) => pt.timestamp >= cutoff);
              return [...pruned, { timestamp: nextSample.timestamp, temp: tempVal }];
            });
          }
          if (trackerRef.current) setEvents([...trackerRef.current.events]);
        } catch {
          pollFailCountRef.current += 1;
          if (pollFailCountRef.current >= 6) {
            setCommLost(true);
            setConnError(
              'Sem comunicação com a fonte: desconexão liberada. Confira no visor se a saída continua ligada.'
            );
          }
        }
      }, 500);
    },
    [iscale, modbusAddr]
  );

  const handleConnect = async (mode: 'ble' | 'usb' | 'sim') => {
    if (connState !== 'disconnected') return;
    setConnState('connecting');
    setConnError('');
    try {
      let transport: ZkTransport;
      const onUnexpectedDisconnect = () => {
        void cleanupTransport('Conexão física interrompida inesperadamente pela fonte ou cabo.', true);
      };
      if (mode === 'ble') {
        simTransportRef.current = null;
        transport = await connectWebBluetooth(onUnexpectedDisconnect);
      } else if (mode === 'usb') {
        simTransportRef.current = null;
        transport = await connectWebSerial(baudRate, onUnexpectedDisconnect);
      } else {
        const simTransport = createSimulatedTransport(iscale);
        simTransport.setLoadOptions({
          autoCycle: simAutoCycle,
          resistanceOhms: simResistanceOhms,
        });
        simTransportRef.current = simTransport;
        transport = simTransport;
      }
      await startSessionWithTransport(transport, mode);
    } catch (err) {
      await cleanupTransport(undefined, true);
      const msg = err instanceof Error ? err.message : 'Falha ao conectar com a fonte.';
      setConnError(msg);
    }
  };

  const handleDisconnect = async () => {
    if (sample?.outputOn && !commLost) {
      setConnError('Intertravamento ativo: desligue a saída (OUTPUT OFF) antes de desconectar.');
      return;
    }
    await cleanupTransport();
  };

  const vNum = parseFloat(targetVoltage) || 0;
  const iNum = parseFloat(targetCurrent) || 0;
  const pendingV = Boolean(sample && Math.abs(vNum - sample.vSet) > 0.004);
  const pendingI = Boolean(
    sample && Math.abs(iNum - sample.iSet) > (iscale === 1000 ? 0.0004 : 0.004)
  );

  const handleApplySetpoint = async (vOverride?: number, iOverride?: number) => {
    if (!clientRef.current || connState !== 'connected') return;
    if (!controlUnlocked) {
      setCmdFeedback('Libere o controle de bancada antes de alterar V-SET ou I-SET.');
      return;
    }
    const vVal = vOverride ?? vNum;
    const iVal = Math.round((iOverride ?? iNum) * iscale) / iscale;
    if (!(vVal >= ZK_LIMITS.vmin && vVal <= ZK_LIMITS.vmax) || !(iVal >= 0 && iVal <= ZK_LIMITS.imax)) {
      setCmdFeedback(
        `Valores fora do limite: tensão de ${fmtComma(ZK_LIMITS.vmin, 1)} a ${ZK_LIMITS.vmax} V e corrente de 0 a ${fmtComma(ZK_LIMITS.imax, 1)} A.`
      );
      return;
    }

    setCmdBusy(true);
    setCmdFeedback('');
    try {
      await clientRef.current.writeRegister(modbusAddr, 0, Math.round(vVal * 100));
      await clientRef.current.writeRegister(modbusAddr, 1, Math.round(iVal * iscale));
      setTargetVoltage(vVal.toFixed(2));
      setTargetCurrent(iVal.toFixed(iscale === 1000 ? 3 : 2));
      const d = iscale === 1000 ? 3 : 2;
      trackerRef.current?.recordCommand(
        'cmd',
        `Comando enviado: V-SET ${fmtComma(vVal, 2)} V · I-SET ${fmtComma(iVal, d)} A`
      );
      if (trackerRef.current) setEvents([...trackerRef.current.events]);
      const uInWarn =
        sample && sample.uIn > 0 && vVal > sample.uIn - 1
          ? ` Atenção: a entrada é ${fmtComma(sample.uIn, 2)} V e a saída pode não chegar a ${fmtComma(vVal, 2)} V.`
          : '';
      setCmdFeedback(
        `Aplicado: ${fmtComma(vVal, 2)} V e ${fmtComma(iVal, d)} A. Confira no visor da fonte.${uInWarn}`
      );
    } catch (err) {
      setCmdFeedback(err instanceof Error ? err.message : 'Erro ao gravar setpoint.');
    } finally {
      setCmdBusy(false);
    }
  };

  const handleToggleOutput = async () => {
    if (!clientRef.current || connState !== 'connected' || !sample) return;
    if (!controlUnlocked) {
      setCmdFeedback('Intertravamento: ative "Liberar Controle" antes de acionar a saída.');
      return;
    }

    if (sample.outputOn) {
      clearConfirmOn();
      setCmdBusy(true);
      try {
        await clientRef.current.writeRegister(modbusAddr, 0x12, 0);
        trackerRef.current?.recordCommand('cmd', 'Comando: desligar saída');
        if (trackerRef.current) setEvents([...trackerRef.current.events]);
        setCmdFeedback('Saída desligada.');
      } catch (err) {
        setCmdFeedback(err instanceof Error ? err.message : 'Erro ao desligar saída.');
      } finally {
        setCmdBusy(false);
      }
      return;
    }

    if (!confirmOutputOn) {
      setConfirmOutputOn(true);
      if (confirmOnTimerRef.current) window.clearTimeout(confirmOnTimerRef.current);
      confirmOnTimerRef.current = window.setTimeout(() => {
        setConfirmOutputOn(false);
      }, 6000);
      return;
    }

    clearConfirmOn();
    setCmdBusy(true);
    try {
      await clientRef.current.writeRegister(modbusAddr, 0x12, 1);
      trackerRef.current?.recordCommand('cmd', 'Comando: ligar saída');
      if (trackerRef.current) setEvents([...trackerRef.current.events]);
      setCmdFeedback('Saída ligada.');
    } catch (err) {
      setCmdFeedback(err instanceof Error ? err.message : 'Erro ao ligar saída.');
    } finally {
      setCmdBusy(false);
    }
  };

  // Memories CRUD (fonteMem)
  const handleSelectMemory = (mem: PowerSupplyMemory) => {
    setSelectedMemId(mem.id);
    setConfirmDeleteMemId(null);
    setTargetVoltage(mem.v.toFixed(2));
    setTargetCurrent(mem.i.toFixed(iscale === 1000 ? 3 : 2));
    setCmdFeedback(
      `Memória "${mem.nome}" carregada nos campos. Libere o controle e toque em "Aplicar V e I".`
    );
  };

  const handleSaveMemory = () => {
    const vToSave = sample ? sample.vSet : vNum;
    const iToSave = sample ? sample.iSet : iNum;
    const rawName = memNameInput.trim() || `${fmtComma(vToSave, 2)} V`;
    const created = savePowerMemory({ nome: rawName, v: vToSave, i: iToSave });
    if (!created) {
      setConnError(
        `Memória não salva: informe nome e valores dentro dos limites (${fmtComma(ZK_LIMITS.vmin, 1)}–${ZK_LIMITS.vmax} V e 0–${fmtComma(ZK_LIMITS.imax, 1)} A).`
      );
      return;
    }
    setMemNameInput('');
    setSelectedMemId(created.id);
    setCmdFeedback(
      `Memória "${created.nome}" salva (${sample ? 'valores atuais da fonte' : 'valores dos campos'}).`
    );
  };

  const handleConfirmDeleteMemory = (id: string) => {
    deletePowerMemory(id);
    if (selectedMemId === id) setSelectedMemId('');
    setConfirmDeleteMemId(null);
  };

  // Protections
  const handleReadProtections = async () => {
    if (!clientRef.current || connState !== 'connected') return;
    setProtBusy(true);
    setProtFeedback('');
    try {
      const nextVals: Record<ProtKey, string> = { ...protValues };
      for (const k of ZK_PROT_KEYS) {
        const reg = protRegAddress(k, protGroup);
        const [raw] = await clientRef.current.readRegisters(modbusAddr, reg, 1);
        const div = protDivisor(k, iscale);
        const def = protRange(k, otpUnit);
        const converted = raw / div;
        if (converted > def.readMaxPlausible) {
          throw new Error(`Leitura inconsistente em ${def.label} (M${protGroup}). Verifique escala/endereço.`);
        }
        nextVals[k] = converted.toFixed(k === 'ocp' && iscale === 100 ? 2 : def.decimals);
      }
      setProtValues(nextVals);
      setProtReadOk(true);
      setProtFeedback(`Proteções do grupo M${protGroup} lidas da fonte.`);
    } catch (err) {
      setProtReadOk(false);
      setProtFeedback(err instanceof Error ? err.message : 'Falha ao ler proteções.');
    } finally {
      setProtBusy(false);
    }
  };

  const canEditProtections =
    connState === 'connected' && !sample?.outputOn && controlUnlocked && protReadOk;

  const handleWriteProtectionsConfirmed = async () => {
    if (!clientRef.current || !canEditProtections) return;
    setShowWriteProtModal(false);
    setProtBusy(true);
    setProtFeedback('');
    try {
      const summaryParts: string[] = [];
      for (const k of ZK_PROT_KEYS) {
        const reg = protRegAddress(k, protGroup);
        const div = protDivisor(k, iscale);
        const def = protRange(k, otpUnit);
        const valNum = parseFloat(protValues[k]);
        const raw = Math.round(valNum * div);
        if (!isValidProtWrite(reg, raw, { group: protGroup, otpUnit, iscale })) {
          throw new Error(`${def.label} fora da faixa segura (${def.min} a ${def.max} ${def.unit}).`);
        }
        await clientRef.current.writeRegister(modbusAddr, reg, raw);
        summaryParts.push(`${def.label}: ${fmtComma(valNum, def.decimals)} ${def.unit}`);
      }
      trackerRef.current?.recordCommand(
        'cfg',
        `Proteções gravadas (grupo M${protGroup}): ${summaryParts.join(' · ')}`
      );
      if (trackerRef.current) setEvents([...trackerRef.current.events]);
      setProtFeedback(`Proteções gravadas na fonte (grupo M${protGroup}). Confira no visor.`);
    } catch (err) {
      setProtFeedback(err instanceof Error ? err.message : 'Erro ao gravar proteções.');
    } finally {
      setProtBusy(false);
    }
  };

  const buildWhatsappReportText = (sum: ZkSessionSummary, notesOverride?: string) => {
    const devModel = reportModel.trim() || selectedReportOrder?.device || 'não informado';
    const d = iscale === 1000 ? 3 : 2;
    const nf = (x: number | null, dec: number) => (x === null ? '--' : fmtComma(x, dec));
    const notesStr = (notesOverride !== undefined ? notesOverride : reportNotes).trim();
    return [
      '*MicroLab · Assistência técnica*',
      'Teste na fonte de bancada',
      `Aparelho: ${devModel}${selectedReportOrder ? ` (OS nº ${selectedReportOrder.id})` : ''}`,
      `Data: ${fmtDateBR(sum.ini)}`,
      '',
      'O que observamos:',
      ...(sum.evid.length > 0
        ? sum.evid.map((e) => `• ${e.cliText || e.text}`)
        : [
            '• O teste não apontou os indícios que monitoramos (consumo em espera, curto/sobrecarga e consumo alto sustentado).',
          ]),
      ...(sum.prots.length > 0
        ? [`• A fonte acionou proteção durante o teste: ${sum.prots.map((x) => x.nm).join(', ')}.`]
        : []),
      '',
      `Medições: corrente mínima ${nf(sum.imin, d)} A, média ${nf(sum.iavg, d)} A e pico ${nf(
        sum.ipk,
        d
      )} A; potência máxima ${nf(sum.pmax, 1)} W; tempo com a saída ligada ${fmtDur(sum.ms)}.`,
      ...(notesStr ? ['', `Observação do técnico: ${notesStr}`] : []),
      '',
      'Orçamento antes do serviço.',
      'WhatsApp (71) 99129-3552',
    ].join('\n');
  };

  // Session Report (relat + testeOS + docPrint + wppTxt)
  const buildTestEntry = (sum: ZkSessionSummary, notesText: string): PowerSupplyTestEntry => {
    const dg: string[] = [];
    if (sum.fugaA !== null) {
      dg.push(`consumo em espera de cerca de ${Math.round(sum.fugaA * 1000)} mA antes do boot`);
    }
    if (sum.evid.some((e) => e.kind === 'curto')) {
      dg.push('limite de corrente (CC) ou disparo de proteção');
    }
    if (sum.evid.some((e) => e.kind === 'alto')) {
      dg.push('consumo alto sustentado');
    }
    const evidencias = sum.evid
      .filter(
        (e): e is typeof e & { kind: 'fuga' | 'pulso' | 'curto' | 'alto' | 'prot' } =>
          e.kind === 'fuga' ||
          e.kind === 'pulso' ||
          e.kind === 'curto' ||
          e.kind === 'alto' ||
          e.kind === 'prot'
      )
      .map((e) => ({
        kind: e.kind,
        text: e.text,
        ...(e.cliText ? { cliText: e.cliText } : {}),
      }));
    return {
      sid: sum.ini,
      dt: fmtStamp(sum.ini),
      dur: fmtDur(sum.ms),
      fugaMa: sum.fugaA !== null ? Math.round(sum.fugaA * 1000) : null,
      bootA: sum.bootPk !== null ? Math.round(sum.bootPk * 1000) / 1000 : null,
      ipkA: sum.ipk !== null ? Math.round(sum.ipk * 1000) / 1000 : null,
      vavgV: sum.vavg !== null ? Math.round(sum.vavg * 100) / 100 : null,
      iminA: sum.imin !== null ? Math.round(sum.imin * 1000) / 1000 : null,
      iavgA: sum.iavg !== null ? Math.round(sum.iavg * 1000) / 1000 : null,
      pmaxW: sum.pmax !== null ? Math.round(sum.pmax * 100) / 100 : null,
      via: sum.via,
      prots: sum.prots.map((p) => p.nm),
      evidencias,
      cliResumo: buildWhatsappReportText(sum, notesText),
      diag: dg.length > 0 ? dg.join('; ') : 'nenhum indício detectado',
      nt: notesText.trim(),
    };
  };

  const syncReportToOs = (orderIdStr: string, notesText: string, sum: ZkSessionSummary) => {
    const orderIdNum = orderIdStr ? Number(orderIdStr) : null;
    const entry = buildTestEntry(sum, notesText);
    upsertOrderPowerTest(orderIdNum, entry);
    if (orderIdNum !== null) {
      const target = state.orders.find((o) => o.id === orderIdNum);
      attachTelemetryToOrder(orderIdNum, {
        voltage: Number((sum.vavg ?? sum.vset ?? 0).toFixed(2)),
        current: Number((sum.ipk ?? sum.iavg ?? 0).toFixed(3)),
        power: Number((sum.pmax ?? sum.pavg ?? 0).toFixed(2)),
        note: `[ZK-SK150C · ${entry.dur}] ${entry.diag}${notesText.trim() ? ` · ${notesText.trim()}` : ''}`,
        recordedAt: fmtStamp(sum.fim),
      });
      setReportStatusMsg(
        target ? `Cartão de Diagnóstico Elétrico salvo na OS nº ${target.id} (${target.code}).` : ''
      );
    } else {
      setReportStatusMsg('Vínculo removido: o resumo saiu da OS.');
    }
  };

  const handleOpenReport = () => {
    if (!trackerRef.current) {
      setConnError('Ainda não há sessão registrada. Conecte a fonte e faça o teste.');
      return;
    }
    const snap = trackerRef.current.getSummary();
    setReportSnapshot(snap);
    setReportStatusMsg('');
    setCopiedWpp(false);
    setWppFallbackText('');
    setShowReportModal(true);
  };

  const sortedOrders = useMemo(
    () => state.orders.slice().sort((a, b) => b.id - a.id),
    [state.orders]
  );

  const selectedReportOrder = useMemo(
    () => (reportOrderId ? state.orders.find((o) => o.id === Number(reportOrderId)) || null : null),
    [reportOrderId, state.orders]
  );

  const handleCopyReportWhatsapp = async () => {
    if (!reportSnapshot) return;
    if (reportOrderId) syncReportToOs(reportOrderId, reportNotes, reportSnapshot);
    const txt = buildWhatsappReportText(reportSnapshot);
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedWpp(true);
      setReportStatusMsg('Resumo copiado. Cole no WhatsApp.');
      window.setTimeout(() => setCopiedWpp(false), 2500);
    } catch {
      setWppFallbackText(txt);
      setReportStatusMsg('Não foi possível copiar automaticamente. Selecione e copie o texto abaixo.');
    }
  };

  const handlePrintA4Report = () => {
    if (!reportSnapshot) return;
    if (reportOrderId) syncReportToOs(reportOrderId, reportNotes, reportSnapshot);
    window.print();
  };

  const dec = iscale === 1000 ? 3 : 2;
  const disconnectBlocked = Boolean(sample?.outputOn && !commLost);
  const effectiveRange: ActiveCurrentRange =
    currentRangePref === 'ma' ? 'mA' : currentRangePref === 'a' ? 'A' : autoCurrentRange;

  const vArr = useMemo(() => history.map((s) => s.vOut), [history]);
  const iArr = useMemo(() => history.map((s) => s.iOut), [history]);
  const iScopeArr = useMemo(
    () => (effectiveRange === 'mA' ? iArr.map((v) => v * 1000) : iArr),
    [effectiveRange, iArr]
  );
  const pArr = useMemo(() => history.map((s) => s.pOut), [history]);
  const tArr = useMemo(() => history.map((s) => s.timestamp), [history]);

  // Persist visor mode & current range preference per device
  useEffect(() => {
    try {
      window.localStorage.setItem(VISOR_STORAGE_KEY, visorMode);
    } catch {
      // Ignore storage quota / private mode failures
    }
  }, [visorMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CURRENT_RANGE_STORAGE_KEY, currentRangePref);
    } catch {
      // Ignore storage quota / private mode failures
    }
  }, [currentRangePref]);

  // Update analog meter target ratios whenever telemetry or current range changes
  useEffect(() => {
    if (connState !== 'connected' || !sample?.outputOn) {
      needleTargetRatiosRef.current = { v: 0, i: 0, w: 0 };
      return;
    }
    const vRatio = clamp(sample.vOut / 50, 0, 1.06);
    const iRatio = clamp(
      effectiveRange === 'mA' ? sample.iOut / 1.0 : sample.iOut / 10,
      0,
      1.06
    );
    const wRatio = clamp(sample.pOut / 400, 0, 1.06);
    needleTargetRatiosRef.current = { v: vRatio, i: iRatio, w: wRatio };
  }, [connState, sample, effectiveRange]);

  // Delta-time damped spring RAF loop for DH-670 needles (paused in Digital mode or hidden tab)
  useEffect(() => {
    if (visorMode !== 'ana') return;

    const spring = needleSpringRef.current;
    const minDeg = -DH670_SWEEP_DEG - 2;
    const maxDeg = -DH670_SWEEP_DEG + DH670_SWEEP_DEG * 2 * 1.06;

    const applyNeedlesToDom = () => {
      if (needleVRef.current) {
        needleVRef.current.style.transform = `rotate(${spring.v.a.toFixed(2)}deg)`;
      }
      if (needleIRef.current) {
        needleIRef.current.style.transform = `rotate(${spring.i.a.toFixed(2)}deg)`;
      }
      if (needleWRef.current) {
        needleWRef.current.style.transform = `rotate(${spring.w.a.toFixed(2)}deg)`;
      }
    };

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId: number | null = null;
    let lastTs = 0;

    const stepChannel = (ch: { a: number; v: number }, targetRatio: number, dtRatio: number) => {
      const targetDeg = -DH670_SWEEP_DEG + clamp(targetRatio, 0, 1.06) * (DH670_SWEEP_DEG * 2);
      if (reducedMotion) {
        ch.a = targetDeg;
        ch.v = 0;
        return;
      }
      ch.v += (targetDeg - ch.a) * 0.09 * dtRatio;
      ch.v *= Math.pow(0.8, dtRatio);
      ch.a = clamp(ch.a + ch.v * dtRatio, minDeg, maxDeg);
    };

    const tick = (now: number) => {
      if (document.hidden) {
        rafId = null;
        return;
      }
      const dtRatio = lastTs ? clamp((now - lastTs) / 16.6667, 0.1, 3) : 1;
      lastTs = now;

      const targets = needleTargetRatiosRef.current;
      stepChannel(spring.v, targets.v, dtRatio);
      stepChannel(spring.i, targets.i, dtRatio);
      stepChannel(spring.w, targets.w, dtRatio);
      applyNeedlesToDom();

      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (document.hidden || rafId !== null) return;
      lastTs = 0;
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        startLoop();
      }
    };

    applyNeedlesToDom();
    startLoop();
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [visorMode]);

  const otpThreshold = useMemo(() => {
    const parsed = parseFloat(protValues.otp);
    return Number.isFinite(parsed) ? parsed : null;
  }, [protValues.otp]);

  const thermalStats = useMemo(() => {
    const current = sample ? sampleTempInUnit(sample, otpUnit) : null;
    if (tempLog.length === 0) {
      return {
        current,
        min: current,
        max: current,
        delta: null as number | null,
        trendKind: 'idle' as 'idle' | 'stable' | 'rising' | 'cooling',
      };
    }
    let min = tempLog[0].temp;
    let max = tempLog[0].temp;
    for (let i = 1; i < tempLog.length; i++) {
      if (tempLog[i].temp < min) min = tempLog[i].temp;
      if (tempLog[i].temp > max) max = tempLog[i].temp;
    }
    const latest = current ?? tempLog[tempLog.length - 1].temp;
    const oldest = tempLog[0].temp;
    const delta = tempLog.length >= 2 ? latest - oldest : 0;
    const stableThreshold = otpUnit === 'F' ? 0.54 : 0.3;
    const trendKind: 'stable' | 'rising' | 'cooling' =
      Math.abs(delta) <= stableThreshold ? 'stable' : delta > 0 ? 'rising' : 'cooling';
    return { current: latest, min, max, delta, trendKind };
  }, [tempLog, sample, otpUnit]);

  const isThermalAlert = useMemo(() => {
    if (thermalStats.current === null) return false;
    const hotLimit = otpUnit === 'F' ? 140 : 60;
    const otpMargin = otpUnit === 'F' ? 9 : 5;
    if (thermalStats.current >= hotLimit) return true;
    if (otpThreshold !== null && thermalStats.current >= otpThreshold - otpMargin) return true;
    return false;
  }, [thermalStats.current, otpUnit, otpThreshold]);

  const activeTheme = draftTheme ?? savedTheme.persisted;
  const activePresetId = unifiedTheme.presetId;
  const fonteTokens: BenchThemeTokens = useMemo(
    () => ({
      ...(draftTheme ? draftTheme.tokens : unifiedTheme.tokens),
      bg: unifiedTheme.tokens.bg,
      card: unifiedTheme.tokens.card,
      line: unifiedTheme.tokens.line,
      text: unifiedTheme.tokens.text,
      muted: unifiedTheme.tokens.muted,
      ok: unifiedTheme.tokens.ok,
      warn: unifiedTheme.tokens.warn,
      err: unifiedTheme.tokens.err,
    }),
    [draftTheme, unifiedTheme.tokens]
  );
  const fonteCssVars = useMemo(
    () => buildFonteCssVars(fonteTokens, unifiedTheme.sysState.tokens.accent),
    [fonteTokens, unifiedTheme.sysState.tokens.accent]
  );
  const themeKey = useMemo(() => JSON.stringify(fonteTokens), [fonteTokens]);
  const isLightTheme = useMemo(() => isLightColor(fonteTokens.bg), [fonteTokens.bg]);

  useEffect(() => {
    return () => {
      if (themeSaveTimerRef.current !== null) {
        window.clearTimeout(themeSaveTimerRef.current);
      }
      if (pendingThemeRef.current) {
        setPowerSupplyTheme(pendingThemeRef.current);
        pendingThemeRef.current = null;
      }
    };
  }, [setPowerSupplyTheme]);

  const commitTheme = useCallback(
    (next: PersistedBenchThemeV1, immediate: boolean) => {
      setDraftTheme(next);
      if (themeSaveTimerRef.current !== null) {
        window.clearTimeout(themeSaveTimerRef.current);
        themeSaveTimerRef.current = null;
      }
      if (immediate) {
        pendingThemeRef.current = null;
        setPowerSupplyTheme(next);
      } else {
        pendingThemeRef.current = next;
        themeSaveTimerRef.current = window.setTimeout(() => {
          themeSaveTimerRef.current = null;
          const payload = pendingThemeRef.current;
          pendingThemeRef.current = null;
          if (payload) setPowerSupplyTheme(payload);
        }, 120);
      }
    },
    [setPowerSupplyTheme]
  );

  const handleSelectColorPreset = useCallback(
    (presetId: string) => {
      const preset = getBenchPresetById(presetId);
      const sysPreset = getSysPresetById(presetId);
      if (sysPreset) {
        setSystemTheme({ v: 1, presetId: sysPreset.id, tokens: { ...sysPreset.tokens } });
      }
      if (preset) {
        commitTheme({ v: 1, presetId: preset.id, tokens: { ...preset.tokens } }, true);
      }
    },
    [commitTheme, setSystemTheme]
  );

  const handleTokenColorChange = useCallback(
    (
      key: BenchThemeTokenKey,
      nextHex: string,
      options: { commit: boolean; deriveSurfaces: boolean }
    ) => {
      const nextTokens: BenchThemeTokens = {
        ...activeTheme.tokens,
        [key]: nextHex,
      };
      if (options.deriveSurfaces && key === 'bg') {
        const derived = deriveSurfaceTokensFromBg(nextHex);
        nextTokens.card = derived.card;
        nextTokens.line = derived.line;
        nextTokens.muted = derived.muted;
      }
      const nextPresetId = detectMatchingPresetId(nextTokens);
      commitTheme({ v: 1, presetId: nextPresetId, tokens: nextTokens }, options.commit);
    },
    [activeTheme.tokens, commitTheme]
  );

  const handleRestoreColorToken = useCallback(
    (key: BenchThemeTokenKey, restoreDerivedSurfaces = false) => {
      const baseline = getBenchPresetById(activePresetId)?.tokens ?? DEFAULT_VISOR_TOKENS;
      const nextTokens: BenchThemeTokens = {
        ...activeTheme.tokens,
        [key]: baseline[key],
      };
      if (restoreDerivedSurfaces && key === 'bg') {
        nextTokens.card = baseline.card;
        nextTokens.line = baseline.line;
        nextTokens.muted = baseline.muted;
      }
      const nextPresetId = detectMatchingPresetId(nextTokens);
      commitTheme({ v: 1, presetId: nextPresetId, tokens: nextTokens }, true);
    },
    [activePresetId, activeTheme.tokens, commitTheme]
  );

  const handleRestoreAllColors = useCallback(() => {
    setSystemTheme({ v: 1, presetId: 'microlab', tokens: { ...DEFAULT_SYS_THEME_TOKENS } });
    commitTheme(
      { v: 1, presetId: 'microlab', tokens: { ...DEFAULT_VISOR_TOKENS } },
      true
    );
  }, [commitTheme, setSystemTheme]);

  const handleAutoFixWcag = useCallback(
    (fixedTokens: BenchThemeTokens) => {
      const nextPresetId = detectMatchingPresetId(fixedTokens);
      commitTheme({ v: 1, presetId: nextPresetId, tokens: fixedTokens }, true);
    },
    [commitTheme]
  );

  const handleCloseColorEditor = useCallback(() => {
    if (themeSaveTimerRef.current !== null) {
      window.clearTimeout(themeSaveTimerRef.current);
      themeSaveTimerRef.current = null;
    }
    if (pendingThemeRef.current) {
      setPowerSupplyTheme(pendingThemeRef.current);
      pendingThemeRef.current = null;
    }
    setShowColorEditor(false);
    setDraftTheme(null);
  }, [setPowerSupplyTheme]);

  const cardStyle: React.CSSProperties = {
    backgroundColor: 'var(--f-card)',
    borderColor: 'var(--f-line)',
    color: 'var(--f-text)',
  };
  const subCardStyle: React.CSSProperties = {
    backgroundColor: 'var(--f-bg)',
    borderColor: 'var(--f-line)',
    color: 'var(--f-text)',
  };
  const okContrastText = isLightColor(fonteTokens.ok) ? '#0B0F17' : '#FFFFFF';
  const errContrastText = isLightColor(fonteTokens.err) ? '#0B0F17' : '#FFFFFF';
  const memContrastText = isLightColor(fonteTokens.mem) ? '#0B0F17' : '#FFFFFF';

  const activeSession = trackerRef.current;

  return (
    <>
      <div
        className="fonte-page space-y-5 print:hidden"
        style={{ ...fonteCssVars, color: 'var(--f-text)' }}
      >
        {/* Top Hardware Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Zap className="w-5 h-5" style={{ color: 'var(--f-v)' }} />
              <h1
                className="text-lg sm:text-xl font-bold tracking-tight"
                style={{ color: 'var(--f-text)' }}
              >
                Fonte de bancada · ZK-SK150C · 48 V / 8,2 A
              </h1>
              {connState === 'disconnected' && (
                <span
                  className="px-2 py-0.5 rounded-md border text-[10px] font-bold"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--f-muted) 15%, var(--f-card))',
                    borderColor: 'var(--f-line)',
                    color: 'var(--f-muted)',
                  }}
                >
                  DESCONECTADO
                </span>
              )}
              {connState === 'connected' && (connMode === 'ble' || connMode === 'usb') && (
                <span
                  className="px-2 py-0.5 rounded-md border text-[10px] font-bold"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--f-ok) 18%, transparent)',
                    borderColor: 'color-mix(in srgb, var(--f-ok) 50%, transparent)',
                    color: 'var(--f-ok)',
                  }}
                >
                  CONECTADO · {connMode === 'ble' ? 'BLUETOOTH BLE' : 'USB SERIAL'}
                </span>
              )}
              {connState === 'connected' && connMode === 'sim' && (
                <span
                  className="px-2 py-0.5 rounded-md border text-[10px] font-bold"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--f-warn) 18%, transparent)',
                    borderColor: 'var(--f-warn)',
                    color: 'var(--f-warn)',
                  }}
                >
                  SIMULAÇÃO ATIVA
                </span>
              )}
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--f-muted)' }}>
              Modo: <strong>{!sample ? '--' : sample.isCC ? 'CC (corrente)' : 'CV (tensão)'}</strong> · Saída:{' '}
              <strong>{!sample ? '--' : sample.outputOn ? 'Ligada' : 'Desligada'}</strong> · Proteção:{' '}
              <strong>{sample ? sample.protLabel : '--'}</strong> · {connLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {connState === 'disconnected' ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleConnect('ble')}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
                  style={{ backgroundColor: 'var(--f-primary)', color: 'var(--f-primary-fg, #FFFFFF)' }}
                >
                  <Bluetooth className="w-4 h-4" />
                  <span>Conectar Bluetooth</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleConnect('usb')}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
                  style={
                    isLightTheme
                      ? {
                          backgroundColor: 'var(--f-card)',
                          borderColor: 'var(--f-line)',
                          color: 'var(--f-text)',
                        }
                      : {
                          backgroundColor: 'var(--f-card)',
                          borderColor: 'color-mix(in srgb, var(--f-v) 50%, transparent)',
                          color: 'var(--f-v)',
                        }
                  }
                >
                  <Usb className="w-4 h-4" />
                  <span>Conectar USB</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleConnect('sim')}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-warn)]"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--f-warn) 15%, transparent)',
                    borderColor: 'color-mix(in srgb, var(--f-warn) 60%, transparent)',
                    color: 'var(--f-warn)',
                  }}
                >
                  <FlaskConical className="w-4 h-4" />
                  <span>Simulação</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={disconnectBlocked}
                onClick={() => void handleDisconnect()}
                title={
                  disconnectBlocked
                    ? 'Desligue a saída antes de desconectar'
                    : 'Desconectar transporte'
                }
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold disabled:opacity-45 cursor-pointer hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
                style={{
                  backgroundColor: 'var(--f-card)',
                  borderColor: 'var(--f-line)',
                  color: 'var(--f-text)',
                }}
              >
                <Unplug className="w-4 h-4" />
                <span>
                  {disconnectBlocked
                    ? 'Desconectar (desligue a saída)'
                    : commLost
                      ? 'Desconexão Emergência'
                      : 'Desconectar'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowOptionsDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
              style={{
                backgroundColor: 'var(--f-card)',
                borderColor: 'var(--f-line)',
                color: 'var(--f-muted)',
              }}
            >
              <Settings2 className="w-4 h-4" style={{ color: 'var(--f-v)' }} />
              <span>Opções &amp; Proteções</span>
            </button>

            <div className="relative">
              <button
                ref={colorTriggerRef}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={showColorEditor}
                aria-controls="fonte-color-editor"
                onClick={() => {
                  if (showColorEditor) {
                    handleCloseColorEditor();
                  } else {
                    setShowColorEditor(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
                style={
                  showColorEditor
                    ? {
                        backgroundColor: 'color-mix(in srgb, var(--f-v) 15%, var(--f-card))',
                        borderColor: 'var(--f-v)',
                        color: 'var(--f-text)',
                      }
                    : {
                        backgroundColor: 'var(--f-card)',
                        borderColor: 'var(--f-line)',
                        color: 'var(--f-muted)',
                      }
                }
              >
                <Palette className="w-4 h-4" style={{ color: 'var(--f-v)' }} />
                <span>Cores</span>
              </button>

              <BenchColorEditor
                open={showColorEditor}
                tokens={fonteTokens}
                activePresetId={activePresetId}
                triggerRef={colorTriggerRef}
                onSelectPreset={handleSelectColorPreset}
                onTokenChange={handleTokenColorChange}
                onRestoreToken={handleRestoreColorToken}
                onRestoreAll={handleRestoreAllColors}
                onAutoFixWcag={handleAutoFixWcag}
                onClose={handleCloseColorEditor}
              />
            </div>

            {activeSession && (
              <button
                type="button"
                onClick={handleOpenReport}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-ok)]"
                style={{
                  backgroundColor: 'var(--f-ok)',
                  color: okContrastText,
                }}
              >
                <FileText className="w-4 h-4" />
                <span>Gerar Relatório</span>
              </button>
            )}
          </div>
        </div>

        {/* Simulation Warning */}
        {connState === 'connected' && connMode === 'sim' && (
          <div
            className="rounded-xl border px-4 py-2.5 flex items-center gap-2.5 text-xs font-semibold"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--f-warn) 15%, transparent)',
              borderColor: 'var(--f-warn)',
              color: 'var(--f-warn)',
            }}
          >
            <FlaskConical className="w-4 h-4 shrink-0" />
            <span>
              MODO DEMONSTRAÇÃO / SIMULAÇÃO ATIVO: Leituras fictícias para validação da bancada sem hardware físico.
            </span>
          </div>
        )}

        {/* Feedback / Alerts */}
        {(connError || cmdFeedback || (sample && sample.protCode !== 0)) && (
          <div className="space-y-2">
            {sample && sample.protCode !== 0 && (
              <div
                className="rounded-xl border px-4 py-2.5 text-xs font-bold flex items-center gap-2"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--f-err) 18%, transparent)',
                  borderColor: 'var(--f-err)',
                  color: 'var(--f-err)',
                }}
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Proteção acionada: {sample.protLabel}</span>
              </div>
            )}
            {(connError || cmdFeedback) && (
              <div
                className="rounded-xl px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2 border"
                style={
                  connError
                    ? {
                        backgroundColor: 'color-mix(in srgb, var(--f-err) 15%, transparent)',
                        borderColor: 'color-mix(in srgb, var(--f-err) 60%, transparent)',
                        color: 'var(--f-err)',
                      }
                    : {
                        backgroundColor: 'color-mix(in srgb, var(--f-v) 15%, transparent)',
                        borderColor: 'color-mix(in srgb, var(--f-v) 50%, transparent)',
                        color: 'var(--f-v)',
                      }
                }
              >
                <span className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{connError || cmdFeedback}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConnError('');
                    setCmdFeedback('');
                  }}
                  className="p-1 rounded hover:opacity-80 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Options & Protections Drawer */}
        {showOptionsDrawer && (
          <div className="rounded-2xl border p-5 space-y-4" style={cardStyle}>
            <div className="flex items-center justify-between">
              <h2
                className="text-xs font-bold uppercase tracking-wider"
                style={{ color: 'var(--f-v)' }}
              >
                Modbus RTU &amp; Proteções M0–M10 (Escrita bloqueada para resets/fábrica)
              </h2>
              <button
                type="button"
                onClick={() => setShowOptionsDrawer(false)}
                className="text-xs cursor-pointer hover:opacity-80"
                style={{ color: 'var(--f-muted)' }}
              >
                Fechar
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl border p-3" style={subCardStyle}>
                <label className="block text-[11px] mb-1" style={{ color: 'var(--f-muted)' }}>
                  Endereço Modbus
                </label>
                <input
                  type="number"
                  min={1}
                  max={247}
                  disabled={connState !== 'disconnected'}
                  value={modbusAddr}
                  onChange={(e) => setModbusAddr(clamp(parseInt(e.target.value, 10) || 1, 1, 247))}
                  className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 font-mono disabled:opacity-50"
                  style={{ borderColor: 'var(--f-line)', color: 'var(--f-text)' }}
                />
              </div>
              <div className="rounded-xl border p-3" style={subCardStyle}>
                <label className="block text-[11px] mb-1" style={{ color: 'var(--f-muted)' }}>
                  Baud (USB)
                </label>
                <select
                  disabled={connState !== 'disconnected'}
                  value={baudRate}
                  onChange={(e) => setBaudRate(Number(e.target.value))}
                  className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 font-mono disabled:opacity-50"
                  style={{ borderColor: 'var(--f-line)', color: 'var(--f-text)' }}
                >
                  {[115200, 9600, 19200, 38400, 57600].map((b) => (
                    <option key={b} value={b} className="bg-white text-slate-900">
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div className="rounded-xl border p-3" style={subCardStyle}>
                <label className="block text-[11px] mb-1" style={{ color: 'var(--f-muted)' }}>
                  Escala da corrente
                </label>
                <select
                  value={iscale}
                  onChange={(e) => {
                    const val = Number(e.target.value) as 100 | 1000;
                    setIscale(val);
                    setProtReadOk(false);
                    if (val !== 1000) {
                      setCmdFeedback(
                        'Atenção: nesta fonte (modelo 4008) a corrente usa 3 casas (÷1000). Confira o I-SET no visor da fonte.'
                      );
                    }
                  }}
                  className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 font-mono"
                  style={{ borderColor: 'var(--f-line)', color: 'var(--f-text)' }}
                >
                  <option value={1000} className="bg-white text-slate-900">
                    ÷1000 (0,001 A) · modelo 4008
                  </option>
                  <option value={100} className="bg-white text-slate-900">
                    ÷100 (0,01 A) · visor 2 casas
                  </option>
                </select>
              </div>
              <div className="rounded-xl border p-3" style={subCardStyle}>
                <label
                  htmlFor="fonte-faixa-corrente"
                  className="block text-[11px] mb-1"
                  style={{ color: 'var(--f-muted)' }}
                >
                  Faixa de corrente
                </label>
                <select
                  id="fonte-faixa-corrente"
                  value={currentRangePref}
                  onChange={(e) => setCurrentRangePref(e.target.value as CurrentRangePref)}
                  className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 font-mono"
                  style={{ borderColor: 'var(--f-line)', color: 'var(--f-text)' }}
                >
                  <option value="auto" className="bg-white text-slate-900">
                    Automática (mA ↔ A)
                  </option>
                  <option value="ma" className="bg-white text-slate-900">
                    Sempre mA (0–1000)
                  </option>
                  <option value="a" className="bg-white text-slate-900">
                    Sempre A (0–10)
                  </option>
                </select>
              </div>
            </div>

            <div className="rounded-xl border p-4 space-y-3" style={subCardStyle}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" style={{ color: 'var(--f-ok)' }} />
                  Proteções da fonte (M0–M10)
                </span>
                <div className="flex items-center gap-2">
                  <select
                    value={protGroup}
                    onChange={(e) => {
                      setProtGroup(Number(e.target.value));
                      setProtReadOk(false);
                    }}
                    className="rounded-lg border bg-transparent px-2.5 py-1 text-xs font-mono"
                    style={{ borderColor: 'var(--f-line)', color: 'var(--f-text)' }}
                  >
                    {Array.from({ length: ZK_PGRP_MAX + 1 }, (_, g) => (
                      <option key={g} value={g} className="bg-white text-slate-900">
                        M{g}
                      </option>
                    ))}
                  </select>
                  <select
                    value={otpUnit}
                    onChange={(e) => {
                      setOtpUnit(e.target.value as 'C' | 'F');
                      setProtReadOk(false);
                    }}
                    className="rounded-lg border bg-transparent px-2 py-1 text-xs font-mono"
                    style={{ borderColor: 'var(--f-line)', color: 'var(--f-text)' }}
                  >
                    <option value="C" className="bg-white text-slate-900">
                      °C
                    </option>
                    <option value="F" className="bg-white text-slate-900">
                      °F
                    </option>
                  </select>
                  <button
                    type="button"
                    disabled={connState !== 'connected' || protBusy}
                    onClick={() => void handleReadProtections()}
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-45 cursor-pointer hover:brightness-110 transition-all"
                    style={{ backgroundColor: 'var(--f-primary)', color: 'var(--f-primary-fg, #FFFFFF)' }}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${protBusy ? 'animate-spin' : ''}`} />
                    <span>Ler da fonte</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                {ZK_PROT_KEYS.map((k) => {
                  const def = protRange(k, otpUnit);
                  return (
                    <div key={k} className="space-y-1">
                      <label className="block text-[10px]" style={{ color: 'var(--f-muted)' }}>
                        {def.label} ({def.unit}) [{def.min}–{def.max}]
                      </label>
                      <input
                        type="number"
                        step={k === 'ocp' ? '0.001' : '0.1'}
                        disabled={!canEditProtections}
                        value={protValues[k]}
                        onChange={(e) => setProtValues((p) => ({ ...p, [k]: e.target.value }))}
                        className="w-full rounded-lg border bg-transparent px-2 py-1 font-mono disabled:opacity-50"
                        style={{ borderColor: 'var(--f-line)', color: 'var(--f-text)' }}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span style={{ color: 'var(--f-muted)' }}>
                  {protFeedback ||
                    (canEditProtections
                      ? 'Saída desligada e controle liberado: proteções liberadas para edição.'
                      : 'Desligue a saída e libere o controle para alterar proteções.')}
                </span>
                <button
                  type="button"
                  disabled={!canEditProtections || protBusy}
                  onClick={() => setShowWriteProtModal(true)}
                  className="rounded-lg px-3.5 py-1.5 text-xs font-bold disabled:opacity-40 cursor-pointer hover:brightness-110 transition-all"
                  style={{ backgroundColor: 'var(--f-ok)', color: okContrastText }}
                >
                  Gravar proteções
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Visor Switcher + 3 Synchronized Channels */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-end">
            <div
              role="group"
              aria-label="Tipo de visor"
              className="inline-flex rounded-xl border p-1 gap-1"
              style={{ backgroundColor: 'var(--f-card)', borderColor: 'var(--f-line)' }}
            >
              {(
                [
                  { id: 'dig', label: 'Digital' },
                  { id: 'ana', label: 'Analógico' },
                ] as const
              ).map((opt) => {
                const active = visorMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setVisorMode(opt.id)}
                    className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-v)]"
                    style={
                      active
                        ? {
                            backgroundColor: 'color-mix(in srgb, var(--f-v) 18%, var(--f-bg))',
                            color: 'var(--f-text)',
                          }
                        : {
                            backgroundColor: 'transparent',
                            color: 'var(--f-muted)',
                          }
                    }
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Channel 1: Voltage */}
            <div className="rounded-2xl border p-4 space-y-2.5" style={cardStyle}>
              <div className="min-h-[24px] flex items-center justify-between text-xs">
                <span className="font-semibold" style={{ color: 'var(--f-muted)' }}>
                  Tensão de saída
                </span>
                <span className="font-mono font-bold tabular-nums" style={{ color: 'var(--f-v)' }}>
                  V-SET {sample ? `${fmtComma(sample.vSet, 2)} V` : '--'}
                </span>
              </div>
              <div className="h-[172px] lg:h-[152px] xl:h-[188px]">
                {visorMode === 'dig' ? (
                  <OscilloscopeCanvas
                    values={vArr}
                    timestamps={tArr}
                    setValue={sample ? sample.vSet : null}
                    minScale={1}
                    unit="V"
                    decimals={2}
                    colorVar="--f-v"
                    fallbackColor={fonteTokens.v}
                    themeKey={themeKey}
                    hoverRatio={hoverRatio}
                    onHoverRatioChange={setHoverRatio}
                  />
                ) : (
                  <AnalogMeterDH670
                    channel="v"
                    label="Tensão de saída"
                    faceColor={fonteTokens.meterFace}
                    needleRef={needleVRef}
                  />
                )}
              </div>
              <div
                className={`h-9 flex items-baseline gap-1.5 font-mono tabular-nums ${
                  visorMode === 'ana' ? 'justify-center' : ''
                }`}
              >
                <span
                  className={`${visorMode === 'ana' ? 'text-2xl' : 'text-3xl'} font-bold leading-none`}
                  style={{ color: 'var(--f-v)' }}
                >
                  {sample ? fmtComma(sample.vOut, 2) : '--,--'}
                </span>
                <span className="text-sm font-semibold leading-none" style={{ color: 'var(--f-muted)' }}>
                  V
                </span>
              </div>
            </div>

            {/* Channel 2: Current */}
            <div className="rounded-2xl border p-4 space-y-2.5" style={cardStyle}>
              <div className="min-h-[24px] flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold" style={{ color: 'var(--f-muted)' }}>
                  Corrente de saída
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-0.5 font-mono text-[10px] font-bold">
                    <span
                      className="px-1.5 py-0.5 rounded border transition-colors"
                      style={
                        effectiveRange === 'mA'
                          ? {
                              backgroundColor: 'color-mix(in srgb, var(--f-a) 22%, var(--f-bg))',
                              borderColor: 'var(--f-a)',
                              color: 'var(--f-a)',
                            }
                          : {
                              backgroundColor: 'transparent',
                              borderColor: 'var(--f-line)',
                              color: 'var(--f-muted)',
                            }
                      }
                    >
                      mA
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded border transition-colors"
                      style={
                        effectiveRange === 'A'
                          ? {
                              backgroundColor: 'color-mix(in srgb, var(--f-a) 22%, var(--f-bg))',
                              borderColor: 'var(--f-a)',
                              color: 'var(--f-a)',
                            }
                          : {
                              backgroundColor: 'transparent',
                              borderColor: 'var(--f-line)',
                              color: 'var(--f-muted)',
                            }
                      }
                    >
                      A
                    </span>
                  </span>
                  <span className="font-mono font-bold tabular-nums" style={{ color: 'var(--f-a)' }}>
                    I-SET {sample ? `${fmtComma(sample.iSet, dec)} A` : '--'}
                  </span>
                </div>
              </div>
              <div className="h-[172px] lg:h-[152px] xl:h-[188px]">
                {visorMode === 'dig' ? (
                  <OscilloscopeCanvas
                    values={iScopeArr}
                    timestamps={tArr}
                    setValue={
                      effectiveRange === 'mA'
                        ? sample && sample.iSet <= 1.0
                          ? sample.iSet * 1000
                          : null
                        : sample
                          ? sample.iSet
                          : null
                    }
                    minScale={effectiveRange === 'mA' ? 10 : 0.1}
                    unit={effectiveRange === 'mA' ? 'mA' : 'A'}
                    decimals={effectiveRange === 'mA' ? 0 : dec}
                    colorVar="--f-a"
                    fallbackColor={fonteTokens.a}
                    themeKey={themeKey}
                    hoverRatio={hoverRatio}
                    onHoverRatioChange={setHoverRatio}
                  />
                ) : (
                  <AnalogMeterDH670
                    channel="i"
                    label="Corrente de saída"
                    activeRange={effectiveRange}
                    faceColor={fonteTokens.meterFace}
                    needleRef={needleIRef}
                  />
                )}
              </div>
              <div
                className={`h-9 flex items-baseline gap-1.5 font-mono tabular-nums ${
                  visorMode === 'ana' ? 'justify-center' : ''
                }`}
              >
                <span
                  className={`${visorMode === 'ana' ? 'text-2xl' : 'text-3xl'} font-bold leading-none`}
                  style={{ color: 'var(--f-a)' }}
                >
                  {effectiveRange === 'mA'
                    ? sample
                      ? fmtComma(sample.iOut * 1000, 0)
                      : '---'
                    : sample
                      ? fmtComma(sample.iOut, dec)
                      : iscale === 1000
                        ? '-,---'
                        : '-,--'}
                </span>
                <span className="text-sm font-semibold leading-none" style={{ color: 'var(--f-muted)' }}>
                  {effectiveRange === 'mA' ? 'mA' : 'A'}
                </span>
              </div>
            </div>

            {/* Channel 3: Power */}
            <div className="rounded-2xl border p-4 space-y-2.5" style={cardStyle}>
              <div className="min-h-[24px] flex items-center justify-between text-xs">
                <span className="font-semibold" style={{ color: 'var(--f-muted)' }}>
                  Potência
                </span>
                <span
                  className="font-mono tabular-nums text-[11px] flex items-center gap-1"
                  style={{ color: isThermalAlert ? 'var(--f-err)' : 'var(--f-muted)' }}
                >
                  <Thermometer
                    className="w-3.5 h-3.5"
                    style={{ color: isThermalAlert ? 'var(--f-err)' : 'var(--f-temp)' }}
                  />
                  {thermalStats.current !== null
                    ? `${fmtComma(thermalStats.current, 1)} °${otpUnit}`
                    : `-- °${otpUnit}`}
                </span>
              </div>
              <div className="h-[172px] lg:h-[152px] xl:h-[188px]">
                {visorMode === 'dig' ? (
                  <OscilloscopeCanvas
                    values={pArr}
                    timestamps={tArr}
                    setValue={null}
                    minScale={1}
                    unit="W"
                    decimals={1}
                    colorVar="--f-w"
                    fallbackColor={fonteTokens.w}
                    themeKey={themeKey}
                    hoverRatio={hoverRatio}
                    onHoverRatioChange={setHoverRatio}
                  />
                ) : (
                  <AnalogMeterDH670
                    channel="w"
                    label="Potência"
                    faceColor={fonteTokens.meterFace}
                    needleRef={needleWRef}
                  />
                )}
              </div>
              <div
                className={`h-9 flex items-baseline gap-1.5 font-mono tabular-nums ${
                  visorMode === 'ana' ? 'justify-center' : ''
                }`}
              >
                <span
                  className={`${visorMode === 'ana' ? 'text-2xl' : 'text-3xl'} font-bold leading-none`}
                  style={{ color: 'var(--f-w)' }}
                >
                  {sample ? fmtComma(sample.pOut, 1) : '---,-'}
                </span>
                <span className="text-sm font-semibold leading-none" style={{ color: 'var(--f-muted)' }}>
                  W
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Secondary Telemetry Strip with Integrated 5-Min Thermal Oscilloscope */}
        <div
          className="rounded-2xl border p-3.5 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center text-xs"
          style={cardStyle}
        >
          {/* Other 5 Secondary Readouts */}
          <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-3 gap-x-4 gap-y-2.5">
            <div>
              <span className="block text-[10px] uppercase tracking-wider" style={{ color: 'var(--f-muted)' }}>
                Entrada
              </span>
              <strong className="font-mono text-sm tabular-nums">
                {sample ? `${fmtComma(sample.uIn, 2)} V` : '-- V'}
              </strong>
            </div>
            <div>
              <span className="block text-[10px] uppercase tracking-wider" style={{ color: 'var(--f-muted)' }}>
                Capacidade
              </span>
              <strong className="font-mono text-sm tabular-nums">
                {sample ? `${fmtComma(sample.ah, 3)} Ah` : '-- Ah'}
              </strong>
            </div>
            <div>
              <span className="block text-[10px] uppercase tracking-wider" style={{ color: 'var(--f-muted)' }}>
                Energia
              </span>
              <strong className="font-mono text-sm tabular-nums">
                {sample ? `${fmtComma(sample.wh, 3)} Wh` : '-- Wh'}
              </strong>
            </div>
            <div>
              <span className="block text-[10px] uppercase tracking-wider" style={{ color: 'var(--f-muted)' }}>
                Tempo ligada
              </span>
              <strong className="font-mono text-sm tabular-nums">
                {sample ? sample.durationStr : '--:--:--'}
              </strong>
            </div>
            <div className="col-span-2 sm:col-span-1 lg:col-span-2">
              <span className="block text-[10px] uppercase tracking-wider" style={{ color: 'var(--f-muted)' }}>
                Modelo / firmware
              </span>
              <strong className="font-mono text-sm tabular-nums">
                {sample ? `${sample.model} / ${sample.firmware}` : '-- / --'}
              </strong>
            </div>
          </div>

          {/* Temperature Readout + 5-Min Statistics + Thermal Oscilloscope */}
          <div
            className="lg:col-span-7 flex flex-col md:flex-row md:items-center gap-3 pt-3 border-t lg:pt-0 lg:border-t-0 lg:border-l lg:pl-4"
            style={{ borderColor: 'var(--f-line)' }}
          >
            <div className="md:w-44 shrink-0 flex flex-row md:flex-col justify-between items-start gap-2">
              <div>
                <span
                  className="flex items-center gap-1 text-[10px] uppercase tracking-wider"
                  style={{ color: 'var(--f-muted)' }}
                >
                  <Thermometer
                    className="w-3 h-3"
                    style={{ color: isThermalAlert ? 'var(--f-err)' : 'var(--f-temp)' }}
                  />
                  <span>Temperatura</span>
                </span>
                <strong
                  className="font-mono text-xl font-bold tabular-nums leading-tight block mt-0.5"
                  style={{
                    color:
                      thermalStats.current === null
                        ? 'var(--f-text)'
                        : isThermalAlert
                          ? 'var(--f-err)'
                          : 'var(--f-text)',
                  }}
                >
                  {thermalStats.current !== null
                    ? `${fmtComma(thermalStats.current, 1)} °${otpUnit}`
                    : `-- °${otpUnit}`}
                </strong>
              </div>

              <div className="space-y-0.5 text-[11px] font-mono tabular-nums text-right md:text-left">
                <div style={{ color: 'var(--f-muted)' }}>
                  {thermalStats.min !== null && thermalStats.max !== null
                    ? `Mín ${fmtComma(thermalStats.min, 1)}° · Máx ${fmtComma(thermalStats.max, 1)}°`
                    : 'Mín -- · Máx --'}
                </div>
                <div
                  className="font-semibold"
                  style={{
                    color:
                      thermalStats.trendKind === 'idle'
                        ? 'var(--f-muted)'
                        : thermalStats.trendKind === 'stable'
                          ? 'var(--f-ok)'
                          : thermalStats.trendKind === 'rising'
                            ? isThermalAlert
                              ? 'var(--f-err)'
                              : 'var(--f-temp)'
                            : 'var(--f-v)',
                  }}
                >
                  {thermalStats.trendKind === 'idle' || thermalStats.delta === null ? (
                    <span>ΔT (5m): --</span>
                  ) : thermalStats.trendKind === 'stable' ? (
                    <span>● Estável (5m)</span>
                  ) : thermalStats.trendKind === 'rising' ? (
                    <span>
                      ▲ +{fmtComma(thermalStats.delta, 1)} °{otpUnit} (5m)
                    </span>
                  ) : (
                    <span>
                      ▼ {fmtComma(thermalStats.delta, 1)} °{otpUnit} (5m)
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex-1 min-w-0 w-full">
              <ThermalHistoryCanvas
                points={tempLog}
                connected={connState === 'connected'}
                unit={otpUnit}
                otpLimit={otpThreshold}
                isAlert={isThermalAlert}
                themeKey={themeKey}
              />
            </div>
          </div>
        </div>

        {/* Memories & Rotary Control Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Persistent Memories (fonteMem) */}
          <div className="lg:col-span-5 rounded-2xl border p-5 space-y-4" style={cardStyle}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--f-mem)' }}
                />
                <h2 className="text-sm font-bold" style={{ color: 'var(--f-text)' }}>
                  Memórias salvas
                </h2>
              </div>
              <span
                className="text-[11px] font-mono px-2 py-0.5 rounded-md border"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--f-mem) 12%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--f-mem) 35%, transparent)',
                  color: 'var(--f-muted)',
                }}
              >
                {(state.fonteMem || []).length} presets
              </span>
            </div>

            {(state.fonteMem || []).length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--f-muted)' }}>
                Nenhuma memória salva. Ajuste a tensão e a corrente e toque em &quot;Salvar como memória&quot;.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {(state.fonteMem || []).map((mem) => {
                  const active = selectedMemId === mem.id;
                  return (
                    <button
                      key={mem.id}
                      type="button"
                      onClick={() => handleSelectMemory(mem)}
                      className="rounded-xl border p-2.5 text-left transition-colors cursor-pointer hover:border-[var(--f-mem)]"
                      style={
                        active
                          ? {
                              backgroundColor: 'color-mix(in srgb, var(--f-mem) 15%, transparent)',
                              borderColor: 'var(--f-mem)',
                              color: 'var(--f-text)',
                            }
                          : subCardStyle
                      }
                    >
                      <span className="block text-xs font-bold truncate">{mem.nome}</span>
                      <span
                        className="block text-[11px] font-mono tabular-nums mt-0.5"
                        style={{ color: 'var(--f-muted)' }}
                      >
                        {fmtComma(mem.v, 2)} V · {fmtComma(mem.i, 3)} A
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <input
                type="text"
                maxLength={30}
                value={memNameInput}
                onChange={(e) => setMemNameInput(e.target.value)}
                placeholder="Nome da memória (ex.: Boot Placa 4,2V)"
                className="w-full rounded-xl border px-3 py-2 text-xs placeholder:text-[var(--f-muted)]"
                style={subCardStyle}
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveMemory}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer hover:brightness-110 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--f-mem)]"
                  style={{ backgroundColor: 'var(--f-mem)', color: memContrastText }}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar como memória</span>
                </button>
                {selectedMemId && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteMemId(selectedMemId)}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer hover:brightness-110 transition-all"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--f-err) 14%, transparent)',
                      borderColor: 'color-mix(in srgb, var(--f-err) 35%, transparent)',
                      color: 'var(--f-err)',
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir selecionada</span>
                  </button>
                )}
              </div>

              {confirmDeleteMemId && (
                <div
                  className="rounded-xl border px-3 py-2 text-xs flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--f-err) 14%, var(--f-card))',
                    borderColor: 'color-mix(in srgb, var(--f-err) 45%, transparent)',
                    color: 'var(--f-text)',
                  }}
                >
                  <span className="font-semibold" style={{ color: 'var(--f-err)' }}>
                    Excluir esta memória salva?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleConfirmDeleteMemory(confirmDeleteMemId)}
                      className="rounded-lg px-2.5 py-1 font-bold cursor-pointer hover:brightness-110"
                      style={{ backgroundColor: 'var(--f-err)', color: errContrastText }}
                    >
                      Excluir
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteMemId(null)}
                      className="rounded-lg border px-2.5 py-1 font-semibold cursor-pointer"
                      style={{
                        backgroundColor: 'var(--f-card)',
                        borderColor: 'var(--f-line)',
                        color: 'var(--f-text)',
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              <p className="text-[11px]" style={{ color: 'var(--f-muted)' }}>
                Tocar em uma memória só preenche os campos de controle. Nada é enviado à fonte e a saída não liga sozinha.
              </p>
            </div>
          </div>

          {/* Rotary Knobs & Output Interlocks */}
          <div className="lg:col-span-7 rounded-2xl border p-5 space-y-4" style={cardStyle}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold">Controle da Fonte</h2>
              <button
                type="button"
                disabled={connState !== 'connected'}
                onClick={() => {
                  clearConfirmOn();
                  setControlUnlocked((u) => !u);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold border cursor-pointer disabled:opacity-45 hover:brightness-110 transition-all"
                style={
                  controlUnlocked
                    ? {
                        backgroundColor: 'color-mix(in srgb, var(--f-ok) 15%, transparent)',
                        borderColor: 'var(--f-ok)',
                        color: 'var(--f-ok)',
                      }
                    : {
                        backgroundColor: 'color-mix(in srgb, var(--f-warn) 15%, transparent)',
                        borderColor: 'color-mix(in srgb, var(--f-warn) 60%, transparent)',
                        color: 'var(--f-warn)',
                      }
                }
              >
                {controlUnlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{controlUnlocked ? 'Controle liberado' : 'Liberar controle'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Knob V-SET */}
              <div className="rounded-2xl border p-4 space-y-3" style={subCardStyle}>
                <div className="flex items-center justify-between text-xs">
                  <strong style={{ color: 'var(--f-v)' }}>V-SET</strong>
                  <span style={{ color: 'var(--f-muted)' }}>0–48 V</span>
                </div>
                <RotaryKnob
                  label="Tensão V-SET"
                  value={clamp(vNum, 0, ZK_LIMITS.vmax)}
                  min={ZK_LIMITS.vmin}
                  max={ZK_LIMITS.vmax}
                  ticksCount={40}
                  tickStep={ZK_LIMITS.vmax / 40}
                  decimals={2}
                  colorVar="--f-v"
                  fallbackColor={fonteTokens.v}
                  themeKey={themeKey}
                  disabled={!controlUnlocked && connState === 'connected'}
                  onChange={(next) => setTargetVoltage(next.toFixed(2))}
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Diminuir tensão"
                    disabled={!controlUnlocked && connState === 'connected'}
                    onClick={() =>
                      setTargetVoltage(clamp(vNum - 0.1, ZK_LIMITS.vmin, ZK_LIMITS.vmax).toFixed(2))
                    }
                    className="w-8 h-8 rounded-lg border font-bold text-sm cursor-pointer disabled:opacity-45"
                    style={{ borderColor: 'var(--f-line)', color: 'var(--f-text)' }}
                  >
                    −
                  </button>
                  <input
                    type="number"
                    step="0.01"
                    min={ZK_LIMITS.vmin}
                    max={ZK_LIMITS.vmax}
                    disabled={!controlUnlocked && connState === 'connected'}
                    value={targetVoltage}
                    onChange={(e) => setTargetVoltage(e.target.value)}
                    className="flex-1 min-w-0 rounded-lg border bg-transparent px-2.5 py-1.5 text-center font-mono text-sm font-bold disabled:opacity-45"
                    style={{ borderColor: 'var(--f-line)', color: 'var(--f-v)' }}
                  />
                  <button
                    type="button"
                    aria-label="Aumentar tensão"
                    disabled={!controlUnlocked && connState === 'connected'}
                    onClick={() =>
                      setTargetVoltage(clamp(vNum + 0.1, ZK_LIMITS.vmin, ZK_LIMITS.vmax).toFixed(2))
                    }
                    className="w-8 h-8 rounded-lg border font-bold text-sm cursor-pointer disabled:opacity-45"
                    style={{ borderColor: 'var(--f-line)', color: 'var(--f-text)' }}
                  >
                    +
                  </button>
                  <span
                    title={pendingV ? 'Valor ainda não aplicado na fonte' : 'Sincronizado com V-SET'}
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${pendingV ? 'animate-pulse' : ''}`}
                    style={{
                      backgroundColor: pendingV
                        ? 'var(--f-warn)'
                        : 'color-mix(in srgb, var(--f-muted) 30%, transparent)',
                    }}
                  />
                </div>
                <p className="text-[10px] text-center" style={{ color: 'var(--f-muted)' }}>
                  Roda do mouse · Arrastar · Setas
                </p>
              </div>

              {/* Knob I-SET */}
              <div className="rounded-2xl border p-4 space-y-3" style={subCardStyle}>
                <div className="flex items-center justify-between text-xs">
                  <strong style={{ color: 'var(--f-a)' }}>I-SET</strong>
                  <span style={{ color: 'var(--f-muted)' }}>0–8,2 A</span>
                </div>
                <RotaryKnob
                  label="Corrente I-SET"
                  value={clamp(iNum, 0, ZK_LIMITS.imax)}
                  min={0}
                  max={ZK_LIMITS.imax}
                  ticksCount={41}
                  tickStep={0.2}
                  decimals={3}
                  colorVar="--f-a"
                  fallbackColor={fonteTokens.a}
                  themeKey={themeKey}
                  disabled={!controlUnlocked && connState === 'connected'}
                  onChange={(next) => setTargetCurrent(next.toFixed(3))}
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Diminuir corrente"
                    disabled={!controlUnlocked && connState === 'connected'}
                    onClick={() =>
                      setTargetCurrent(clamp(iNum - 0.05, 0, ZK_LIMITS.imax).toFixed(3))
                    }
                    className="w-8 h-8 rounded-lg border font-bold text-sm cursor-pointer disabled:opacity-45"
                    style={{ borderColor: 'var(--f-line)', color: 'var(--f-text)' }}
                  >
                    −
                  </button>
                  <input
                    type="number"
                    step={iscale === 1000 ? '0.001' : '0.01'}
                    min={0}
                    max={ZK_LIMITS.imax}
                    disabled={!controlUnlocked && connState === 'connected'}
                    value={targetCurrent}
                    onChange={(e) => setTargetCurrent(e.target.value)}
                    className="flex-1 min-w-0 rounded-lg border bg-transparent px-2.5 py-1.5 text-center font-mono text-sm font-bold disabled:opacity-45"
                    style={{ borderColor: 'var(--f-line)', color: 'var(--f-a)' }}
                  />
                  <button
                    type="button"
                    aria-label="Aumentar corrente"
                    disabled={!controlUnlocked && connState === 'connected'}
                    onClick={() =>
                      setTargetCurrent(clamp(iNum + 0.05, 0, ZK_LIMITS.imax).toFixed(3))
                    }
                    className="w-8 h-8 rounded-lg border font-bold text-sm cursor-pointer disabled:opacity-45"
                    style={{ borderColor: 'var(--f-line)', color: 'var(--f-text)' }}
                  >
                    +
                  </button>
                  <span
                    title={pendingI ? 'Valor ainda não aplicado na fonte' : 'Sincronizado com I-SET'}
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${pendingI ? 'animate-pulse' : ''}`}
                    style={{
                      backgroundColor: pendingI
                        ? 'var(--f-warn)'
                        : 'color-mix(in srgb, var(--f-muted) 30%, transparent)',
                    }}
                  />
                </div>
                <p className="text-[10px] text-center" style={{ color: 'var(--f-muted)' }}>
                  Roda do mouse · Arrastar · Setas
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={connState !== 'connected' || !controlUnlocked || cmdBusy}
                onClick={() => void handleApplySetpoint()}
                className="flex-1 min-w-[160px] rounded-xl py-2.5 px-4 text-xs font-bold disabled:opacity-40 cursor-pointer hover:brightness-110 transition-all"
                style={{ backgroundColor: 'var(--f-primary)', color: 'var(--f-primary-fg, #FFFFFF)' }}
              >
                Aplicar V e I
              </button>

              {!confirmOutputOn ? (
                <button
                  type="button"
                  disabled={connState !== 'connected' || !controlUnlocked || cmdBusy}
                  onClick={() => void handleToggleOutput()}
                  className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-4 text-xs font-bold disabled:opacity-40 cursor-pointer hover:brightness-110 transition-all"
                  style={
                    sample?.outputOn
                      ? { backgroundColor: 'var(--f-ok)', color: okContrastText }
                      : { backgroundColor: 'var(--f-err)', color: errContrastText }
                  }
                >
                  <Power className="w-4 h-4" />
                  <span>{sample?.outputOn ? 'Desligar saída' : 'Ligar saída'}</span>
                </button>
              ) : (
                <div
                  className="flex-1 min-w-[220px] inline-flex items-center gap-1.5 border rounded-xl p-1"
                  style={{ backgroundColor: 'var(--f-bg)', borderColor: 'var(--f-warn)' }}
                >
                  <button
                    type="button"
                    onClick={() => void handleToggleOutput()}
                    className="flex-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer hover:brightness-110"
                    style={{ backgroundColor: 'var(--f-ok)', color: okContrastText }}
                  >
                    Confirmar: ligar {sample ? fmtComma(sample.vSet, 2) : targetVoltage} V ·{' '}
                    {sample ? fmtComma(sample.iSet, dec) : targetCurrent} A
                  </button>
                  <button
                    type="button"
                    onClick={clearConfirmOn}
                    className="rounded-lg px-2.5 py-1.5 text-xs cursor-pointer hover:opacity-80"
                    style={{ color: 'var(--f-muted)' }}
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
            <p className="text-[11px]" style={{ color: 'var(--f-muted)' }}>
              Ligar a saída pede uma segunda confirmação no próprio botão (expira em 6 segundos).
            </p>
          </div>
        </div>

        {/* Electrical Signature Detector Feed (sesFeed) */}
        <div className="rounded-2xl border p-5 space-y-3" style={cardStyle}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4" style={{ color: 'var(--f-v)' }} />
              <h2 className="text-sm font-bold">Detector de assinatura elétrica da sessão</h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono" style={{ color: 'var(--f-muted)' }}>
                {events.length} eventos
              </span>
              {activeSession && (
                <button
                  type="button"
                  onClick={handleOpenReport}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer hover:brightness-110 transition-all"
                  style={{ backgroundColor: 'var(--f-primary)', color: 'var(--f-primary-fg, #FFFFFF)' }}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Relatório &amp; Vincular OS</span>
                </button>
              )}
            </div>
          </div>

          <div
            className="rounded-xl border p-3 max-h-48 overflow-y-auto space-y-1.5 text-xs"
            style={subCardStyle}
          >
            {events.length === 0 ? (
              <p style={{ color: 'var(--f-muted)' }}>
                Conecte a fonte (Bluetooth, USB ou Simulação) para detectar automaticamente fuga de corrente (&gt;20 mA),
                pulso de boot (&ge;150 mA), disparo de curto/CC e consumo sustentado elevado (&ge;800 mA).
              </p>
            ) : (
              [...events].reverse().map((ev, idx) => {
                const badgeStyle: React.CSSProperties =
                  ev.kind === 'curto' || ev.kind === 'prot'
                    ? {
                        backgroundColor: 'color-mix(in srgb, var(--f-err) 20%, transparent)',
                        color: 'var(--f-err)',
                      }
                    : ev.kind === 'fuga' || ev.kind === 'alto'
                      ? {
                          backgroundColor: 'color-mix(in srgb, var(--f-warn) 20%, transparent)',
                          color: 'var(--f-warn)',
                        }
                      : ev.kind === 'pulso'
                        ? {
                            backgroundColor: 'color-mix(in srgb, var(--f-v) 20%, transparent)',
                            color: 'var(--f-v)',
                          }
                        : {
                            backgroundColor: 'color-mix(in srgb, var(--f-muted) 22%, transparent)',
                            color: 'var(--f-muted)',
                          };
                return (
                  <div key={`${ev.timestamp}-${idx}`} className="flex items-start gap-2">
                    <span
                      className="font-mono text-[10px] shrink-0 mt-0.5"
                      style={{ color: 'var(--f-muted)' }}
                    >
                      {fmtHms(new Date(ev.timestamp))}
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0"
                      style={badgeStyle}
                    >
                      {ev.kind}
                    </span>
                    <span className="leading-snug">{ev.text}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Simulation Load Control Bar (only when Simulação is active) */}
        {connState === 'connected' && connMode === 'sim' && (
          <div
            className="rounded-2xl border border-dashed px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--f-card) 85%, transparent)',
              borderColor: 'var(--f-line)',
            }}
          >
            <span className="font-semibold shrink-0" style={{ color: 'var(--f-muted)' }}>
              Carga simulada
            </span>
            <div className="flex items-center gap-3 flex-1 min-w-[220px]">
              <label
                htmlFor="sim-resistance-slider"
                className="text-[11px] shrink-0"
                style={{ color: 'var(--f-muted)' }}
              >
                Resistência
              </label>
              <input
                id="sim-resistance-slider"
                type="range"
                min={0}
                max={1000}
                value={resistanceToSlider(simResistanceOhms)}
                onChange={(e) => {
                  const nextR = sliderToResistance(Number(e.target.value));
                  setSimAutoCycle(false);
                  setSimResistanceOhms(nextR);
                  simTransportRef.current?.setLoadOptions({
                    autoCycle: false,
                    resistanceOhms: nextR,
                  });
                }}
                className="flex-1 min-w-[120px] cursor-pointer accent-[var(--f-a)]"
              />
              <span
                className="font-mono font-bold tabular-nums w-16 text-right shrink-0"
                style={{ color: 'var(--f-text)' }}
              >
                {fmtResistance(simResistanceOhms)}
              </span>
            </div>
            <label
              className="inline-flex items-center gap-2 cursor-pointer select-none shrink-0"
              style={{ color: 'var(--f-muted)' }}
            >
              <input
                type="checkbox"
                checked={simAutoCycle}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setSimAutoCycle(checked);
                  simTransportRef.current?.setLoadOptions({
                    autoCycle: checked,
                    resistanceOhms: simResistanceOhms,
                  });
                }}
                className="rounded cursor-pointer accent-[var(--f-v)]"
              />
              <span>Ciclo automático (50 mA a 6 A)</span>
            </label>
          </div>
        )}

        {/* Protections Write Confirmation Modal */}
        {showWriteProtModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar gravação de proteções"
            className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-xs p-4"
            style={{ backgroundColor: 'color-mix(in srgb, var(--f-bg) 78%, transparent)' }}
          >
            <div className="w-full max-w-md rounded-2xl border p-5 space-y-4 shadow-2xl" style={cardStyle}>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold" style={{ color: 'var(--f-warn)' }}>
                  Gravar proteções no grupo M{protGroup}?
                </h3>
                <button
                  type="button"
                  onClick={() => setShowWriteProtModal(false)}
                  className="cursor-pointer hover:opacity-80"
                  style={{ color: 'var(--f-muted)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="rounded-xl border p-3 font-mono text-xs space-y-1" style={subCardStyle}>
                {ZK_PROT_KEYS.map((k) => {
                  const def = protRange(k, otpUnit);
                  return (
                    <div key={k} className="flex justify-between">
                      <span style={{ color: 'var(--f-muted)' }}>{def.label}:</span>
                      <strong>
                        {protValues[k]} {def.unit}
                      </strong>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px]" style={{ color: 'var(--f-muted)' }}>
                Confira os valores no visor da fonte após a gravação.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowWriteProtModal(false)}
                  className="rounded-xl border px-4 py-2 text-xs cursor-pointer"
                  style={{ borderColor: 'var(--f-line)', color: 'var(--f-muted)' }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleWriteProtectionsConfirmed()}
                  className="rounded-xl px-4 py-2 text-xs font-bold cursor-pointer hover:brightness-110"
                  style={{ backgroundColor: 'var(--f-ok)', color: okContrastText }}
                >
                  Confirmar gravação
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Session Report Modal (relat) */}
        {showReportModal && reportSnapshot && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Relatório da sessão da fonte"
            className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-xs p-4 overflow-y-auto"
            style={{ backgroundColor: 'color-mix(in srgb, var(--f-bg) 78%, transparent)' }}
          >
            <div
              className="w-full max-w-2xl rounded-2xl border p-5 sm:p-6 shadow-2xl space-y-4 my-auto"
              style={cardStyle}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-bold" style={{ color: 'var(--f-text)' }}>
                  Relatório da sessão · Fonte de bancada
                </h2>
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="p-1.5 rounded-lg cursor-pointer hover:opacity-80"
                  style={{ color: 'var(--f-muted)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold mb-1" style={{ color: 'var(--f-text)' }}>
                    Vincular a uma OS (opcional)
                  </label>
                  <select
                    value={reportOrderId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setReportOrderId(nextId);
                      const found = nextId
                        ? state.orders.find((o) => o.id === Number(nextId))
                        : undefined;
                      if (found && !reportModel.trim()) {
                        setReportModel(found.device || '');
                      }
                      syncReportToOs(nextId, reportNotes, reportSnapshot);
                    }}
                    className="w-full rounded-xl border px-3 py-2 text-xs"
                    style={subCardStyle}
                  >
                    <option value="" className="bg-white text-slate-900">
                      Sem vínculo
                    </option>
                    {sortedOrders.map((o) => (
                      <option key={o.id} value={String(o.id)} className="bg-white text-slate-900">
                        #{o.id} · {o.clientName || 'sem cliente'} · {o.device}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold mb-1" style={{ color: 'var(--f-text)' }}>
                    Modelo do aparelho
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={reportModel}
                    onChange={(e) => setReportModel(e.target.value)}
                    placeholder="Ex.: iPhone 13 Pro / Galaxy A54"
                    className="w-full rounded-xl border px-3 py-2 text-xs placeholder:text-[var(--f-muted)]"
                    style={subCardStyle}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: 'var(--f-text)' }}>
                  Notas do técnico
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={reportNotes}
                  onChange={(e) => setReportNotes(e.target.value)}
                  onBlur={() => {
                    if (reportOrderId) syncReportToOs(reportOrderId, reportNotes, reportSnapshot);
                  }}
                  placeholder="Observações da inspeção na bancada..."
                  className="w-full rounded-xl border px-3 py-2 text-xs placeholder:text-[var(--f-muted)]"
                  style={subCardStyle}
                />
              </div>

              <div>
                <h3
                  className="text-xs font-bold uppercase mb-1.5"
                  style={{ color: 'var(--f-muted)' }}
                >
                  Resumo da sessão
                </h3>
                <div
                  className="rounded-xl border overflow-hidden text-xs"
                  style={{ borderColor: 'var(--f-line)' }}
                >
                  <table className="w-full">
                    <tbody>
                      <tr className="border-b" style={{ borderColor: 'var(--f-line)' }}>
                        <td className="px-3 py-2" style={{ color: 'var(--f-muted)' }}>
                          Período
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold text-right">
                          {fmtStamp(reportSnapshot.ini)} a {fmtStamp(reportSnapshot.fim)}
                        </td>
                      </tr>
                      <tr className="border-b" style={{ borderColor: 'var(--f-line)' }}>
                        <td className="px-3 py-2" style={{ color: 'var(--f-muted)' }}>
                          V-SET · I-SET (últimos)
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold text-right">
                          {reportSnapshot.vset !== null ? fmtComma(reportSnapshot.vset, 2) : '--'} V ·{' '}
                          {reportSnapshot.iset !== null ? fmtComma(reportSnapshot.iset, dec) : '--'} A
                        </td>
                      </tr>
                      <tr className="border-b" style={{ borderColor: 'var(--f-line)' }}>
                        <td className="px-3 py-2" style={{ color: 'var(--f-muted)' }}>
                          Corrente mín. / média / pico
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold text-right">
                          {reportSnapshot.imin !== null ? fmtComma(reportSnapshot.imin, dec) : '--'} /{' '}
                          {reportSnapshot.iavg !== null ? fmtComma(reportSnapshot.iavg, dec) : '--'} /{' '}
                          {reportSnapshot.ipk !== null ? fmtComma(reportSnapshot.ipk, dec) : '--'} A
                        </td>
                      </tr>
                      <tr className="border-b" style={{ borderColor: 'var(--f-line)' }}>
                        <td className="px-3 py-2" style={{ color: 'var(--f-muted)' }}>
                          Tensão média / pico
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold text-right">
                          {reportSnapshot.vavg !== null ? fmtComma(reportSnapshot.vavg, 2) : '--'} /{' '}
                          {reportSnapshot.vpk !== null ? fmtComma(reportSnapshot.vpk, 2) : '--'} V
                        </td>
                      </tr>
                      <tr className="border-b" style={{ borderColor: 'var(--f-line)' }}>
                        <td className="px-3 py-2" style={{ color: 'var(--f-muted)' }}>
                          Potência média / máxima
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold text-right">
                          {reportSnapshot.pavg !== null ? fmtComma(reportSnapshot.pavg, 1) : '--'} /{' '}
                          {reportSnapshot.pmax !== null ? fmtComma(reportSnapshot.pmax, 1) : '--'} W
                        </td>
                      </tr>
                      <tr className="border-b" style={{ borderColor: 'var(--f-line)' }}>
                        <td className="px-3 py-2" style={{ color: 'var(--f-muted)' }}>
                          Tempo com a saída ligada
                        </td>
                        <td className="px-3 py-2 font-mono font-semibold text-right">
                          {fmtDur(reportSnapshot.ms)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2" style={{ color: 'var(--f-muted)' }}>
                          Proteções disparadas
                        </td>
                        <td className="px-3 py-2 font-semibold text-right">
                          {reportSnapshot.prots.length > 0
                            ? reportSnapshot.prots.map((x) => `${fmtHms(new Date(x.t))} ${x.nm}`).join('; ')
                            : 'Nenhuma'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3
                  className="text-xs font-bold uppercase mb-1.5"
                  style={{ color: 'var(--f-muted)' }}
                >
                  Evidências detectadas
                </h3>
                {reportSnapshot.evid.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--f-muted)' }}>
                    Nenhuma evidência detectada nesta sessão.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {reportSnapshot.evid.map((e, idx) => (
                      <div
                        key={`${e.timestamp}-${idx}`}
                        className="rounded-lg border px-3 py-2 text-xs"
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--f-warn) 12%, var(--f-bg))',
                          borderColor: 'color-mix(in srgb, var(--f-warn) 35%, transparent)',
                          color: 'var(--f-text)',
                        }}
                      >
                        <strong className="font-mono">{fmtHms(new Date(e.timestamp))}</strong> · {e.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {reportStatusMsg && (
                <p role="status" className="text-xs font-semibold" style={{ color: 'var(--f-ok)' }}>
                  {reportStatusMsg}
                </p>
              )}

              {wppFallbackText && (
                <textarea
                  readOnly
                  rows={5}
                  value={wppFallbackText}
                  className="w-full rounded-xl border p-2.5 text-xs font-mono"
                  style={subCardStyle}
                />
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handlePrintA4Report}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer hover:brightness-110"
                  style={{ backgroundColor: 'var(--f-primary)', color: 'var(--f-primary-fg, #FFFFFF)' }}
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir / Salvar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyReportWhatsapp()}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer hover:brightness-110"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--f-primary) 14%, var(--f-card))',
                    borderColor: 'color-mix(in srgb, var(--f-primary) 35%, transparent)',
                    color: isLightTheme ? 'var(--f-primary)' : 'var(--f-v)',
                  }}
                >
                  {copiedWpp ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedWpp ? 'Copiado!' : 'Copiar resumo para WhatsApp'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="ml-auto rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--f-line)', color: 'var(--f-muted)' }}
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Printable A4 Report Layout (docPrint v17) */}
      {showReportModal && reportSnapshot && (
        <div className="hidden print:block print-force-light text-black bg-white text-xs leading-relaxed space-y-4">
          <div className="flex items-start justify-between border-b-2 border-[#091b36] pb-3">
            <div className="flex items-center gap-3">
              <img
                src={state.cfg.logoL || '/pwa-192x192.png'}
                alt="MicroLab"
                className="w-12 h-12 rounded-lg object-contain"
              />
              <div>
                <h2 className="text-base font-bold">MicroLab · Assistência Técnica</h2>
                <p className="text-[11px]">Manutenção Especializada em Smartphones e Tablets</p>
              </div>
            </div>
            <div className="text-right text-[11px]">
              <p>WhatsApp (71) 99129-3552</p>
              <p>Instagram @microlabssa</p>
              <p>Impresso em {new Date().toLocaleDateString('pt-BR')}</p>
            </div>
          </div>

          <h1 className="text-center text-sm font-bold tracking-wide uppercase py-1 border-y border-slate-300">
            RELATÓRIO DE TESTE NA FONTE DE BANCADA
          </h1>

          <div className="space-y-1">
            <h3 className="font-bold uppercase text-[11px] border-b border-slate-300 pb-0.5">
              Identificação
            </h3>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <span className="text-[10px] text-slate-600 block">Aparelho / modelo</span>
                <strong>{reportModel.trim() || selectedReportOrder?.device || 'Não informado'}</strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-600 block">Ordem de serviço</span>
                <strong>{selectedReportOrder ? `Nº ${selectedReportOrder.id}` : 'Sem vínculo'}</strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-600 block">Cliente</span>
                <strong>{selectedReportOrder?.clientName || '—'}</strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-600 block">Período do teste</span>
                <strong>
                  {fmtStamp(reportSnapshot.ini)} a {fmtStamp(reportSnapshot.fim)}
                </strong>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold uppercase text-[11px] border-b border-slate-300 pb-0.5">
              Resumo das medições
            </h3>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <span className="text-[10px] text-slate-600 block">V-SET · I-SET (últimos)</span>
                <strong>
                  {reportSnapshot.vset !== null ? fmtComma(reportSnapshot.vset, 2) : '--'} V ·{' '}
                  {reportSnapshot.iset !== null ? fmtComma(reportSnapshot.iset, dec) : '--'} A
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-600 block">Tempo com a saída ligada</span>
                <strong>{fmtDur(reportSnapshot.ms)}</strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-600 block">Corrente mínima / média / pico</span>
                <strong>
                  {reportSnapshot.imin !== null ? fmtComma(reportSnapshot.imin, dec) : '--'} /{' '}
                  {reportSnapshot.iavg !== null ? fmtComma(reportSnapshot.iavg, dec) : '--'} /{' '}
                  {reportSnapshot.ipk !== null ? fmtComma(reportSnapshot.ipk, dec) : '--'} A
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-600 block">Tensão média / pico</span>
                <strong>
                  {reportSnapshot.vavg !== null ? fmtComma(reportSnapshot.vavg, 2) : '--'} /{' '}
                  {reportSnapshot.vpk !== null ? fmtComma(reportSnapshot.vpk, 2) : '--'} V
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-600 block">Potência média / máxima</span>
                <strong>
                  {reportSnapshot.pavg !== null ? fmtComma(reportSnapshot.pavg, 1) : '--'} /{' '}
                  {reportSnapshot.pmax !== null ? fmtComma(reportSnapshot.pmax, 1) : '--'} W
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-600 block">Proteções disparadas</span>
                <strong>
                  {reportSnapshot.prots.length > 0
                    ? reportSnapshot.prots.map((x) => `${fmtHms(new Date(x.t))} ${x.nm}`).join('; ')
                    : 'Nenhuma'}
                </strong>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold uppercase text-[11px] border-b border-slate-300 pb-0.5">
              Evidências detectadas (ordem cronológica)
            </h3>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-slate-400 text-left">
                  <th className="py-1 w-24">Horário</th>
                  <th className="py-1">Evidência</th>
                </tr>
              </thead>
              <tbody>
                {reportSnapshot.evid.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-1">
                      Nenhuma evidência detectada nesta sessão.
                    </td>
                  </tr>
                ) : (
                  reportSnapshot.evid.map((e, idx) => (
                    <tr key={`pev-${idx}`} className="border-b border-slate-200">
                      <td className="py-1 font-mono">{fmtHms(new Date(e.timestamp))}</td>
                      <td className="py-1">{e.text}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="space-y-1">
            <h3 className="font-bold uppercase text-[11px] border-b border-slate-300 pb-0.5">
              Registro de comandos e eventos
            </h3>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-slate-400 text-left">
                  <th className="py-1 w-24">Horário</th>
                  <th className="py-1">Evento</th>
                </tr>
              </thead>
              <tbody>
                {reportSnapshot.tl.slice(-60).map((e, idx) => (
                  <tr key={`ptl-${idx}`} className="border-b border-slate-200">
                    <td className="py-1 font-mono">{fmtHms(new Date(e.timestamp))}</td>
                    <td className="py-1">{e.text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {reportNotes.trim() && (
            <div className="space-y-1">
              <h3 className="font-bold uppercase text-[11px] border-b border-slate-300 pb-0.5">
                Notas do técnico
              </h3>
              <p className="pt-1 whitespace-pre-wrap">{reportNotes.trim()}</p>
            </div>
          )}

          <div className="border border-slate-300 rounded p-2.5 text-[10px] text-slate-700">
            Os valores são leituras da fonte de bancada durante o teste e indicam o comportamento do aparelho naquele
            momento. Os limites de alerta usados (consumo em espera acima de{' '}
            {Math.round(TELEMETRY_THRESHOLDS.fugaA * 1000)} mA; consumo sustentado acima de{' '}
            {fmtComma(TELEMETRY_THRESHOLDS.altoA, 3)} A) são critérios internos da MicroLab, e cada indício precisa de
            avaliação do técnico. Este relatório não é um orçamento.
          </div>
          <p className="text-center font-bold text-[11px]">Orçamento antes do serviço.</p>
        </div>
      )}
    </>
  );
};
