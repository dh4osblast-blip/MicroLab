import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Smartphone,
  Wrench,
} from 'lucide-react';
import {
  PUBLIC_STATUS_NOT_FOUND_MESSAGE,
  PublicStatusDocument,
  PublicStatusLabel,
  fetchPublicStatusDoc,
  resolvePublicFirebaseProjectId,
} from '../services/publicStatus';
import { APP_VERSION_TAG } from '../utils/pricing';

interface PublicStatusViewProps {
  rawCode: string;
  normalizedCode: string;
  isValidFormat: boolean;
  projectId: string;
}

const WHATSAPP_E164 = '5571991293552';

const STATUS_BADGE_META: Record<
  PublicStatusLabel,
  {
    pillClass: string;
    dotClass: string;
    pulse: boolean;
    step: number;
    cancelled?: boolean;
  }
> = {
  'Em orçamento': {
    pillClass: 'bg-amber-100 text-amber-800',
    dotClass: 'bg-amber-500',
    pulse: true,
    step: 2,
  },
  'Em análise': {
    pillClass: 'bg-sky-100 text-sky-800',
    dotClass: 'bg-sky-500',
    pulse: true,
    step: 1,
  },
  'Na fila': {
    pillClass: 'bg-[#EAF2FD] text-[#1B6FD1]',
    dotClass: 'bg-[#1B6FD1]',
    pulse: false,
    step: 2,
  },
  'Aguardando peça': {
    pillClass: 'bg-amber-100 text-amber-800',
    dotClass: 'bg-amber-500',
    pulse: true,
    step: 3,
  },
  'Em reparo': {
    pillClass: 'bg-[#1B6FD1]/10 text-[#1B6FD1]',
    dotClass: 'bg-[#1B6FD1]',
    pulse: true,
    step: 3,
  },
  Pronto: {
    pillClass: 'bg-emerald-100 text-emerald-800',
    dotClass: 'bg-emerald-600',
    pulse: true,
    step: 4,
  },
  Entregue: {
    pillClass: 'bg-emerald-100 text-emerald-800',
    dotClass: 'bg-emerald-600',
    pulse: false,
    step: 4,
  },
  Cancelado: {
    pillClass: 'bg-red-100 text-red-800',
    dotClass: 'bg-red-500',
    pulse: false,
    step: 0,
    cancelled: true,
  },
};

const PROGRESS_STEPS = [
  { id: 1, label: 'Análise' },
  { id: 2, label: 'Fila / Orç.' },
  { id: 3, label: 'Bancada' },
  { id: 4, label: 'Pronto' },
] as const;

function formatUpdatedAtPtBr(iso: string): string {
  if (!iso) return 'Não informada';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Não informada';
  return dt.toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export const PublicStatusView: React.FC<PublicStatusViewProps> = ({
  normalizedCode,
  isValidFormat,
  projectId,
}) => {
  const resolvedProjectId = resolvePublicFirebaseProjectId(projectId);
  const [loading, setLoading] = useState(true);
  const [doc, setDoc] = useState<PublicStatusDocument | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [networkError, setNetworkError] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    setNetworkError('');

    if (!isValidFormat || !normalizedCode || !resolvedProjectId) {
      setDoc(null);
      setNotFound(true);
      setLoading(false);
      return;
    }

    try {
      const fetched = await fetchPublicStatusDoc(resolvedProjectId, normalizedCode);
      if (!fetched) {
        setDoc(null);
        setNotFound(true);
      } else {
        setDoc(fetched);
      }
    } catch {
      setDoc(null);
      setNetworkError('Não foi possível consultar agora. Verifique sua conexão e tente novamente.');
    } finally {
      setLoading(false);
    }
  }, [isValidFormat, normalizedCode, resolvedProjectId]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const whatsappUrl = `https://wa.me/${WHATSAPP_E164}?text=${encodeURIComponent(
    normalizedCode
      ? `Olá! Gostaria de informações sobre meu aparelho (código de consulta: ${normalizedCode}).`
      : 'Olá! Gostaria de acompanhar meu aparelho na MicroLab.'
  )}`;

  const badge = doc ? STATUS_BADGE_META[doc.situacao] : null;

  return (
    <div
      className="min-h-screen bg-[#F3F6FB] text-[#1E293B] py-5 px-4 sm:py-10 flex items-center justify-center font-sans"
      style={{ colorScheme: 'light' }}
    >
      <div className="w-full max-w-[460px] space-y-4">
        {/* Cabeçalho Institucional */}
        <header className="bg-[#102040] text-white rounded-[16px] p-4 shadow-md">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/pwa-192x192.png"
                alt="MicroLab Assistência Técnica"
                className="w-11 h-11 rounded-xl object-cover shrink-0 border border-white/15"
              />
              <div className="min-w-0">
                <h1 className="text-[14px] sm:text-[15px] font-semibold leading-tight truncate">
                  MicroLab Assistência Técnica
                </h1>
                <p className="text-[11px] text-slate-300 leading-snug truncate">
                  Consulta Rápida de Status
                </p>
              </div>
            </div>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Falar com a MicroLab no WhatsApp"
              className="shrink-0 inline-flex items-center gap-1.5 bg-[#16A34A] hover:bg-green-700 text-white text-[11px] font-medium px-3 py-1.5 rounded-full transition-colors"
            >
              <svg aria-hidden="true" className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.516.078-1.172.109-1.891-.125-.438-.141-1-.328-1.719-.641-3.016-1.313-4.984-4.359-5.141-4.563-.156-.203-1.234-1.641-1.234-3.125s.781-2.219 1.063-2.516c.281-.297.609-.375.813-.375.203 0 .406.016.578.016.188 0 .438-.078.688.516.25.609.859 2.094.938 2.25.078.156.125.344.031.547-.094.203-.141.328-.281.5-.141.172-.297.375-.422.5-.141.141-.281.297-.125.578.156.281.703 1.156 1.516 1.875 1.047.922 1.922 1.219 2.203 1.359.281.141.438.125.609-.063.172-.188.703-.828.891-1.109.188-.281.375-.234.625-.141.25.094 1.609.766 1.891.906.281.141.469.203.531.313.063.109.063.641-.188 1.344z" />
              </svg>
              <span>WhatsApp</span>
            </a>
          </div>
        </header>

        {/* Cartão Principal (Somente Leitura: Modelo, Situação, Data de Atualização) */}
        <main className="bg-white rounded-[16px] shadow-[0_2px_10px_rgba(16,32,64,0.05)] border border-slate-100 p-5">
          {loading ? (
            <div className="py-6 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-xl bg-[#EAF2FD] text-[#1B6FD1] flex items-center justify-center mx-auto animate-pulse">
                <Wrench className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-[#102040]">Consultando situação...</p>
              <p className="text-xs text-slate-500">Buscando informações atualizadas da bancada</p>
            </div>
          ) : networkError ? (
            <div className="py-4 text-center space-y-3">
              <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[#102040]">Falha na conexão</h2>
                <p className="text-xs text-slate-600 leading-relaxed">{networkError}</p>
              </div>
              <button
                type="button"
                onClick={() => void loadStatus()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B6FD1] hover:bg-[#1558AA] text-white text-xs font-semibold px-4 py-2 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tentar novamente</span>
              </button>
            </div>
          ) : notFound || !doc || !badge ? (
            <div className="py-4 text-center space-y-3">
              <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                <Search className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[#102040]">
                  {PUBLIC_STATUS_NOT_FOUND_MESSAGE}
                </h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Verifique se as 3 palavras foram digitadas corretamente ou fale conosco pelo WhatsApp.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Situação */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Situação Atual
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full ${badge.pillClass}`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${badge.dotClass} ${
                      badge.pulse ? 'animate-pulse' : ''
                    }`}
                  />
                  <span>{doc.situacao}</span>
                </span>
              </div>

              {/* Barra visual simplificada de etapas */}
              {badge.cancelled ? (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800">
                  Atendimento encerrado como cancelado. Em caso de dúvida, fale pelo WhatsApp acima.
                </div>
              ) : (
                <div aria-label="Etapa do atendimento" className="grid grid-cols-4 gap-1.5 text-center">
                  {PROGRESS_STEPS.map((st) => {
                    const reached = badge.step >= st.id;
                    const isDone = badge.step === 4 && st.id === 4;
                    return (
                      <div key={st.id} className="flex flex-col items-center">
                        <div
                          className={`w-full h-1.5 rounded-full mb-1.5 transition-colors ${
                            isDone ? 'bg-[#16A34A]' : reached ? 'bg-[#1B6FD1]' : 'bg-slate-200'
                          }`}
                        />
                        <span
                          className={`text-[10px] leading-tight ${
                            isDone
                              ? 'font-bold text-[#16A34A]'
                              : reached
                              ? 'font-semibold text-[#1B6FD1]'
                              : 'font-medium text-slate-400'
                          }`}
                        >
                          {st.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Modelo + Data da Última Atualização */}
              <div className="space-y-2.5 pt-1">
                <div className="bg-[#F8FAFC] rounded-xl p-3 border border-slate-100 flex items-start gap-2.5">
                  <Smartphone className="w-4 h-4 text-[#1B6FD1] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Modelo
                    </span>
                    <span className="text-[13px] font-semibold text-[#102040] break-words">
                      {doc.modelo}
                    </span>
                  </div>
                </div>

                <div className="bg-[#F8FAFC] rounded-xl p-3 border border-slate-100 flex items-start gap-2.5">
                  {doc.situacao === 'Pronto' || doc.situacao === 'Entregue' ? (
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="w-4 h-4 text-[#1B6FD1] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Última atualização
                    </span>
                    <span className="text-[13px] font-semibold text-slate-800 tabular-nums">
                      {formatUpdatedAtPtBr(doc.atualizadoEm)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>

        <footer className="text-center">
          <p className="text-[10px] text-slate-400">
            MicroLab OS · {APP_VERSION_TAG} · Consulta Pública Somente Leitura
          </p>
        </footer>
      </div>
    </div>
  );
};
