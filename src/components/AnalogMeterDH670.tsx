import React, { useId, useMemo } from 'react';
import { hexToRgbString, isLightColor, normalizeHex } from '../services/benchPowerTheme';

export type Dh670Channel = 'v' | 'i' | 'w';

export interface Dh670ScaleDef {
  id: 'V' | 'A' | 'mA' | 'W';
  unit: string;
  max: number;
  major: number;
  mid: number;
  step: number;
  redFrom?: number;
}

const PX = 160;
const PY = 158;
const R = 124;
export const DH670_SWEEP_DEG = 56;

const arcPoint = (r: number, deg: number): [number, number] => {
  const rad = (deg * Math.PI) / 180;
  return [PX + r * Math.sin(rad), PY - r * Math.cos(rad)];
};

const CHANNEL_SCALES: Record<Dh670Channel, readonly Dh670ScaleDef[]> = {
  v: [{ id: 'V', unit: 'V', max: 50, major: 10, mid: 5, step: 1, redFrom: 48 }],
  i: [
    { id: 'A', unit: 'A', max: 10, major: 2, mid: 1, step: 0.5, redFrom: 8.2 },
    { id: 'mA', unit: 'mA', max: 1000, major: 200, mid: 100, step: 50 },
  ],
  w: [{ id: 'W', unit: 'W', max: 400, major: 100, mid: 50, step: 10, redFrom: 393.6 }],
};

interface AnalogMeterDH670Props {
  channel: Dh670Channel;
  label: string;
  activeRange?: 'mA' | 'A';
  faceColor: string;
  needleRef: React.RefObject<SVGGElement | null>;
}

interface ScaleLayerProps {
  scale: Dh670ScaleDef;
  active: boolean;
  inkColor: string;
}

const ScaleLayer: React.FC<ScaleLayerProps> = ({ scale, active, inkColor }) => {
  const { totalSteps, majorEvery, midEvery, arcPath, redArcPath, ticks, labels } = useMemo(() => {
    const n = Math.round(scale.max / scale.step);
    const mj = Math.round(scale.major / scale.step);
    const md = Math.round(scale.mid / scale.step);
    const valToDeg = (v: number) => -DH670_SWEEP_DEG + (v / scale.max) * 2 * DH670_SWEEP_DEG;

    const [x1, y1] = arcPoint(R, -DH670_SWEEP_DEG);
    const [x2, y2] = arcPoint(R, DH670_SWEEP_DEG);
    const mainArc = `M${x1.toFixed(2)} ${y1.toFixed(2)}A${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;

    let redArc: string | null = null;
    if (scale.redFrom !== undefined && scale.redFrom < scale.max) {
      const [rx1, ry1] = arcPoint(R - 2.5, valToDeg(scale.redFrom));
      const [rx2, ry2] = arcPoint(R - 2.5, DH670_SWEEP_DEG);
      redArc = `M${rx1.toFixed(2)} ${ry1.toFixed(2)}A${R - 2.5} ${R - 2.5} 0 0 1 ${rx2.toFixed(2)} ${ry2.toFixed(2)}`;
    }

    const tickItems: Array<{ d: string; major: boolean }> = [];
    const labelItems: Array<{ x: number; y: number; text: string }> = [];

    for (let j = 0; j <= n; j++) {
      const a = -DH670_SWEEP_DEG + (j / n) * 2 * DH670_SWEEP_DEG;
      const isMajor = j % mj === 0;
      const isMid = !isMajor && j % md === 0;
      const len = isMajor ? 12 : isMid ? 8 : 5;
      const [tx0, ty0] = arcPoint(R, a);
      const [tx1, ty1] = arcPoint(R - len, a);
      tickItems.push({
        d: `M${tx0.toFixed(2)} ${ty0.toFixed(2)}L${tx1.toFixed(2)} ${ty1.toFixed(2)}`,
        major: isMajor,
      });
      if (isMajor) {
        const [lx, ly] = arcPoint(R + 11, a);
        labelItems.push({
          x: lx,
          y: ly,
          text: String(Math.round(j * scale.step * 1000) / 1000),
        });
      }
    }

    return {
      totalSteps: n,
      majorEvery: mj,
      midEvery: md,
      arcPath: mainArc,
      redArcPath: redArc,
      ticks: tickItems,
      labels: labelItems,
    };
  }, [scale]);

  // Suppress unused variable warnings cleanly while keeping clarity
  void totalSteps;
  void majorEvery;
  void midEvery;

  return (
    <g
      style={{
        opacity: active ? 1 : 0,
        transition: 'opacity 300ms ease',
      }}
      aria-hidden={!active}
    >
      <path d={arcPath} fill="none" stroke={inkColor} strokeWidth="1.5" />
      {redArcPath && (
        <path d={redArcPath} fill="none" stroke="#c4161b" strokeWidth="4" />
      )}
      {ticks.map((t, idx) => (
        <path
          key={`tk-${scale.id}-${idx}`}
          d={t.d}
          stroke={inkColor}
          strokeWidth={t.major ? 1.8 : 0.9}
        />
      ))}
      {labels.map((lb, idx) => (
        <text
          key={`lb-${scale.id}-${idx}`}
          x={lb.x.toFixed(2)}
          y={lb.y.toFixed(2)}
          fontSize="11"
          fontFamily="Arial, system-ui, sans-serif"
          textAnchor="middle"
          dominantBaseline="central"
          fill={inkColor}
        >
          {lb.text}
        </text>
      ))}
      <text
        x="160"
        y="106"
        fontSize={scale.unit.length > 1 ? 26 : 32}
        fontWeight="700"
        fontFamily="Arial, system-ui, sans-serif"
        textAnchor="middle"
        fill={inkColor}
      >
        {scale.unit}
      </text>
      {/* Simbolo IEC de corrente continua (barra continua + barra tracejada) */}
      <path d="M146 116H174" stroke={inkColor} strokeWidth="1.6" />
      <path d="M146 121H174" stroke={inkColor} strokeWidth="1.6" strokeDasharray="4 3" />
      <text
        x="300"
        y="148"
        fontSize="8.5"
        fontFamily="Arial, system-ui, sans-serif"
        textAnchor="end"
        fill={inkColor}
      >
        C.T. DC {scale.max} {scale.unit}
      </text>
    </g>
  );
};

export const AnalogMeterDH670: React.FC<AnalogMeterDH670Props> = ({
  channel,
  label,
  activeRange = 'A',
  faceColor,
  needleRef,
}) => {
  const uid = useId().replace(/:/g, '');
  const scales = CHANNEL_SCALES[channel];

  const cleanFace = normalizeHex(faceColor, '#EEF3FC');
  const faceIsLight = isLightColor(cleanFace);
  const inkColor = faceIsLight ? '#161616' : '#F1F5F9';
  const faceBottomTint = useMemo(() => {
    const rgb = hexToRgbString(cleanFace, '#EEF3FC');
    return faceIsLight ? `color-mix(in srgb, rgb(${rgb}) 88%, #CBD5E1)` : `color-mix(in srgb, rgb(${rgb}) 84%, #000000)`;
  }, [cleanFace, faceIsLight]);

  return (
    <div className="h-full w-full flex items-center justify-center">
      <div
        className="h-full max-w-full aspect-[4/3] rounded-[3%] overflow-hidden select-none"
        style={{
          boxShadow: '0 10px 20px rgba(0, 0, 0, 0.55), 0 2px 0 rgba(0, 0, 0, 0.75)',
        }}
      >
        <svg
          viewBox="0 0 320 240"
          role="img"
          aria-label={`${label} analógico`}
          className="w-full h-full block"
        >
          <defs>
            <linearGradient id={`fc-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--f-meter-face)" />
              <stop offset="1" stopColor={faceBottomTint} />
            </linearGradient>
            <linearGradient id={`gl-${uid}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.45" />
              <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.08" />
              <stop offset="0.51" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <clipPath id={`cp-${uid}`}>
              <rect x="10" y="10" width="300" height="150" rx="2" />
            </clipPath>
          </defs>

          {/* Moldura externa retangular DH-670 */}
          <rect width="320" height="240" rx="9" fill="#0b0b0c" />
          <rect x="5" y="5" width="310" height="156" rx="4" fill="#c9d1de" stroke="#6b7280" />
          <rect x="10" y="10" width="300" height="150" rx="2" fill={`url(#fc-${uid})`} />

          {/* Escalas, inscricoes e ponteiro recortados pela janela 300x150 */}
          <g clipPath={`url(#cp-${uid})`}>
            {scales.map((sc) => {
              const isActive =
                channel !== 'i' || (activeRange === 'mA' ? sc.id === 'mA' : sc.id === 'A');
              return (
                <ScaleLayer
                  key={sc.id}
                  scale={sc}
                  active={isActive}
                  inkColor={inkColor}
                />
              );
            })}

            <text
              x="22"
              y="128"
              fontSize="13"
              fontWeight="700"
              fontStyle="italic"
              fontFamily="Arial, system-ui, sans-serif"
              fill={inkColor}
            >
              MICROLAB<tspan fontSize="6" dy="-5">®</tspan>
            </text>
            <text
              x="22"
              y="146"
              fontSize="8.5"
              fontFamily="Arial, system-ui, sans-serif"
              fill={inkColor}
            >
              MODEL ML-670
            </text>
            <text
              x="300"
              y="130"
              fontSize="9"
              fontFamily="Arial, system-ui, sans-serif"
              textAnchor="end"
              fill={inkColor}
            >
              CE&nbsp;&nbsp;&nbsp;CLASS 1.5
            </text>

            {/* Ponteiro animado exclusivamente por transform */}
            <g
              ref={needleRef}
              style={{
                transformOrigin: `${PX}px ${PY}px`,
                transform: `rotate(-${DH670_SWEEP_DEG}deg)`,
                willChange: 'transform',
              }}
            >
              <path
                d="M158.9 168L160 32L161.1 168Z"
                fill="#000000"
                opacity="0.22"
                transform="translate(3 3)"
              />
              <path
                d="M158.9 168L160 32L161.1 168Z"
                fill="var(--f-meter-needle)"
              />
            </g>

            {/* Reflexo do visor acrilico */}
            <path d="M10 10H210L120 160H10Z" fill={`url(#gl-${uid})`} />
          </g>

          {/* Base inferior preta e parafuso de ajuste de zero */}
          <path d="M134 160L146 146H174L186 160Z" fill="#0b0b0c" />
          <path d="M0 160.5H320" stroke="#2c2d31" />
          <circle cx="160" cy="205" r="11" fill="#020202" stroke="#2f3034" strokeWidth="1.5" />
          <path d="M153 205H167" stroke="#1c1d20" strokeWidth="2" />
        </svg>
      </div>
    </div>
  );
};
