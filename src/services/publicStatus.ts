import { LabConfig, OrderStatus, ServiceOrder } from '../types/lab';
import { ensureFirebaseIdToken, loadAuthState } from './firebaseSync';
import {
  STATUS_HASH_KEY_REGEX,
  generateRandomStatusCode,
  hashStatusCodeSha256,
  isValidStatusCode,
  normalizeStatusCode,
} from './statusWords';

export const PUBLIC_STATUS_DEFAULT_EXPIRY_DAYS = 120; // 90 de garantia + 30 de margem
export const PUBLIC_STATUS_NOT_FOUND_MESSAGE =
  'Código não encontrado. Confira e tente de novo.';

export type PublicStatusLabel =
  | 'Em orçamento'
  | 'Em análise'
  | 'Na fila'
  | 'Aguardando peça'
  | 'Em reparo'
  | 'Pronto'
  | 'Entregue'
  | 'Cancelado';

export const PUBLIC_STATUS_LABELS: readonly PublicStatusLabel[] = [
  'Em orçamento',
  'Em análise',
  'Na fila',
  'Aguardando peça',
  'Em reparo',
  'Pronto',
  'Entregue',
  'Cancelado',
] as const;

export interface PublicStatusDocument {
  chave: string;
  ownerUid: string;
  modelo: string;
  situacao: PublicStatusLabel;
  atualizadoEm: string;
  expiraEm: string | null;
}

type FsScalarValue =
  | { stringValue: string }
  | { timestampValue: string }
  | { nullValue: null };

function readFsString(v?: Record<string, unknown>): string {
  return typeof v?.stringValue === 'string' ? v.stringValue : '';
}

function readFsTimestamp(v?: Record<string, unknown>): string | null {
  return typeof v?.timestampValue === 'string' ? v.timestampValue : null;
}

/**
 * Converte a situação interna da OS para o rótulo público definido no contrato.
 */
export function mapOrderStatusToPublicStatus(
  status: OrderStatus | string
): PublicStatusLabel {
  const raw = String(status || '').trim();
  switch (raw) {
    case 'Orçamento':
      return 'Em orçamento';
    case 'Em Triagem':
      return 'Em análise';
    case 'Aprovado':
    case 'Aprovado / Fila':
      return 'Na fila';
    case 'Aguardando Peça':
      return 'Aguardando peça';
    case 'Em reparo':
    case 'Em Reparo SMD':
      return 'Em reparo';
    case 'Pronto':
    case 'Pronto Retirada':
      return 'Pronto';
    case 'Entregue':
      return 'Entregue';
    case 'Cancelado':
      return 'Cancelado';
    default:
      return 'Em orçamento';
  }
}

export function isFinalPublicStatus(situacao: PublicStatusLabel): boolean {
  return situacao === 'Entregue' || situacao === 'Cancelado';
}

export function resolvePublicStatusExpiryDays(cfgOrDays?: Pick<LabConfig, 'publicStatusDays'> | number): number {
  const raw =
    typeof cfgOrDays === 'number'
      ? cfgOrDays
      : cfgOrDays && typeof cfgOrDays.publicStatusDays === 'number'
      ? cfgOrDays.publicStatusDays
      : PUBLIC_STATUS_DEFAULT_EXPIRY_DAYS;
  if (!Number.isFinite(raw) || raw < 1) {
    return PUBLIC_STATUS_DEFAULT_EXPIRY_DAYS;
  }
  return Math.min(3650, Math.round(raw));
}

/**
 * Calcula `expiraEm` em ISO-8601 (UTC) apenas quando a OS está em `Entregue` ou `Cancelado`.
 * Se a OS voltar para qualquer outra situação, retorna `null`.
 */
export function computePublicStatusExpiresAtIso(
  status: OrderStatus | string,
  expiryDays = PUBLIC_STATUS_DEFAULT_EXPIRY_DAYS,
  nowMs = Date.now()
): string | null {
  const publicStatus = mapOrderStatusToPublicStatus(status);
  if (!isFinalPublicStatus(publicStatus)) {
    return null;
  }
  const days = resolvePublicStatusExpiryDays(expiryDays);
  const expiresMs = nowMs + days * 86_400_000;
  return new Date(expiresMs).toISOString();
}

export function buildPublicStatusModelLabel(order: Pick<ServiceOrder, 'device' | 'brand' | 'model'>): string {
  const joined = [order.brand, order.model].filter((p) => Boolean(p && p.trim())).join(' ').trim();
  const raw = (order.device || joined || 'Aparelho').trim();
  return raw.slice(0, 160);
}

export function buildPublicStatusFirestoreFields(input: {
  ownerUid: string;
  modelo: string;
  situacao: PublicStatusLabel;
  expiraEmIso: string | null;
}): Record<string, FsScalarValue> {
  return {
    ownerUid: { stringValue: input.ownerUid },
    modelo: { stringValue: input.modelo.trim().slice(0, 160) || 'Aparelho' },
    situacao: { stringValue: input.situacao },
    expiraEm: input.expiraEmIso
      ? { timestampValue: input.expiraEmIso }
      : { nullValue: null },
  };
}

export async function checkPublicStatusKeyExists(
  projectId: string,
  chave: string
): Promise<boolean> {
  const cleanProject = projectId.trim();
  const cleanKey = chave.trim().toLowerCase();
  if (!cleanProject || !STATUS_HASH_KEY_REGEX.test(cleanKey)) {
    return false;
  }

  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cleanProject
  )}/databases/(default)/documents/public_status/${encodeURIComponent(cleanKey)}`;

  const res = await fetch(docUrl, { method: 'GET' });
  if (res.status === 200) return true;
  if (res.status === 404) return false;
  // Quando o documento já existe (inclusive expirado) ou está protegido, 403 indica que a chave pode existir:
  // por segurança em caso de 403, assumimos possível colisão para sortear outro código.
  if (res.status === 403) return true;
  return false;
}

/**
 * Sorteia um código inédito de 3 palavras verificando colisão antes de gravar.
 */
export async function allocateUniqueStatusCode(
  projectId: string,
  maxAttempts = 6
): Promise<{ codigoConsulta: string; chave: string }> {
  for (let i = 0; i < maxAttempts; i++) {
    const candidate = generateRandomStatusCode();
    const chave = await hashStatusCodeSha256(candidate);
    const exists = await checkPublicStatusKeyExists(projectId, chave);
    if (!exists) {
      return { codigoConsulta: candidate, chave };
    }
  }
  throw new Error('Não foi possível sortear um código único no momento.');
}

/**
 * Cria ou atualiza `public_status/{chave}` via REST `:commit` garantindo `atualizadoEm == request.time`.
 * Opcionalmente remove a chave anterior no mesmo commit (ex.: ao clicar em "Gerar novo código").
 */
export async function upsertPublicStatusDoc(input: {
  order: Pick<ServiceOrder, 'device' | 'brand' | 'model' | 'status' | 'codigoConsulta'>;
  codigoConsulta: string;
  previousCodigoConsulta?: string;
  expiryDays?: number;
  nowMs?: number;
}): Promise<{ codigoConsulta: string; chave: string; situacao: PublicStatusLabel; expiraEm: string | null }> {
  const authState = loadAuthState();
  if (!authState.apiKey || !authState.projectId || !authState.refreshToken || !authState.uid) {
    throw new Error('Sessão Firebase não autenticada para publicar status público.');
  }

  const { token: idToken, auth } = await ensureFirebaseIdToken(authState);
  const normalizedCode = normalizeStatusCode(input.codigoConsulta);
  const chave = await hashStatusCodeSha256(normalizedCode);

  const situacao = mapOrderStatusToPublicStatus(input.order.status);
  const expiraEmIso = computePublicStatusExpiresAtIso(
    input.order.status,
    input.expiryDays,
    input.nowMs
  );
  const modelo = buildPublicStatusModelLabel(input.order);
  const fields = buildPublicStatusFirestoreFields({
    ownerUid: auth.uid,
    modelo,
    situacao,
    expiraEmIso,
  });

  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: `projects/${auth.projectId}/databases/(default)/documents/public_status/${chave}`,
        fields,
      },
      updateTransforms: [
        { fieldPath: 'atualizadoEm', setToServerValue: 'REQUEST_TIME' },
      ],
    },
  ];

  const prevCode = input.previousCodigoConsulta
    ? normalizeStatusCode(input.previousCodigoConsulta)
    : '';
  if (prevCode && prevCode !== normalizedCode) {
    const prevKey = await hashStatusCodeSha256(prevCode);
    writes.push({
      delete: `projects/${auth.projectId}/databases/(default)/documents/public_status/${prevKey}`,
    });
  }

  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    auth.projectId
  )}/databases/(default)/documents:commit`;

  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ writes }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      res.status === 403
        ? 'Permissão negada no Firestore ao gravar public_status.'
        : `Falha ao gravar status público (${res.status}): ${errText.slice(0, 140)}`
    );
  }

  return {
    codigoConsulta: normalizedCode,
    chave,
    situacao,
    expiraEm: expiraEmIso,
  };
}

export async function deletePublicStatusDoc(codigoConsulta: string): Promise<void> {
  const normalizedCode = normalizeStatusCode(codigoConsulta);
  if (!normalizedCode) return;

  const authState = loadAuthState();
  if (!authState.apiKey || !authState.projectId || !authState.refreshToken || !authState.uid) {
    throw new Error('Sessão Firebase não autenticada para remover status público.');
  }

  const { token: idToken, auth } = await ensureFirebaseIdToken(authState);
  const chave = await hashStatusCodeSha256(normalizedCode);

  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    auth.projectId
  )}/databases/(default)/documents:commit`;

  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      writes: [
        {
          delete: `projects/${auth.projectId}/databases/(default)/documents/public_status/${chave}`,
        },
      ],
    }),
  });

  if (!res.ok && res.status !== 404) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      res.status === 403
        ? 'Permissão negada no Firestore ao excluir public_status.'
        : `Falha ao excluir status público (${res.status}): ${errText.slice(0, 140)}`
    );
  }
}

export async function fetchPublicStatusDoc(
  projectId: string,
  rawCode: string
): Promise<PublicStatusDocument | null> {
  const cleanProject = projectId.trim();
  const normalizedCode = normalizeStatusCode(rawCode);
  if (!cleanProject || !normalizedCode) return null;

  let chave: string;
  try {
    chave = await hashStatusCodeSha256(normalizedCode);
  } catch {
    return null;
  }

  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cleanProject
  )}/databases/(default)/documents/public_status/${encodeURIComponent(chave)}`;

  const res = await fetch(docUrl, { method: 'GET' });
  if (res.status === 404 || res.status === 403) {
    return null;
  }
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Falha ao consultar status (${res.status}): ${errBody.slice(0, 120)}`);
  }

  const json = (await res.json()) as { fields?: Record<string, Record<string, unknown>> };
  const f = json?.fields;
  if (!f) return null;

  const situacaoRaw = readFsString(f.situacao) as PublicStatusLabel;
  if (!PUBLIC_STATUS_LABELS.includes(situacaoRaw)) {
    return null;
  }

  return {
    chave,
    ownerUid: readFsString(f.ownerUid),
    modelo: readFsString(f.modelo),
    situacao: situacaoRaw,
    atualizadoEm: readFsTimestamp(f.atualizadoEm) || '',
    expiraEm: readFsTimestamp(f.expiraEm),
  };
}

export function getEnvPublicFirebaseProjectId(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, unknown> })?.env;
    const raw = env?.VITE_PUBLIC_FIREBASE_PROJECT_ID;
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function resolvePublicFirebaseProjectId(urlProjectId?: string): string {
  const envProjectId = getEnvPublicFirebaseProjectId();
  if (envProjectId) return envProjectId;
  const paramProjectId = String(urlProjectId || '').trim();
  if (paramProjectId) return paramProjectId;
  return (loadAuthState().projectId || '').trim();
}

export interface ParsedPublicStatusRoute {
  rawCode: string;
  normalizedCode: string;
  isValidFormat: boolean;
  projectId: string;
}

export function parsePublicStatusParamsFromLocation(): ParsedPublicStatusRoute | null {
  try {
    if (typeof window === 'undefined') return null;
    const hash = (window.location.hash || '').trim();
    const match = hash.match(/^#\/?status(?:\/([^?]*))?(?:\?(.*))?$/i);
    if (!match) return null;

    let rawCode = '';
    if (match[1]) {
      try {
        rawCode = decodeURIComponent(match[1]);
      } catch {
        rawCode = match[1];
      }
    }
    const normalizedCode = normalizeStatusCode(rawCode);
    const hashQuery = new URLSearchParams(match[2] || '');
    const searchParams = new URLSearchParams(window.location.search || '');
    const urlProjectId = (hashQuery.get('p') || searchParams.get('p') || '').trim();
    const projectId = resolvePublicFirebaseProjectId(urlProjectId);

    return {
      rawCode,
      normalizedCode,
      isValidFormat: isValidStatusCode(normalizedCode),
      projectId,
    };
  } catch {
    return null;
  }
}

export function buildPublicStatusUrl(codigoConsulta: string, projectId?: string): string {
  const normalized = normalizeStatusCode(codigoConsulta);
  const origin =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
  const resolvedProject =
    String(projectId || '').trim() ||
    getEnvPublicFirebaseProjectId() ||
    (loadAuthState().projectId || '').trim();
  const suffix = resolvedProject ? `?p=${encodeURIComponent(resolvedProject)}` : '';
  return `${origin}#/status/${normalized}${suffix}`;
}

export async function syncOrderPublicStatusIfPossible(input: {
  order: Pick<ServiceOrder, 'device' | 'brand' | 'model' | 'status' | 'codigoConsulta'>;
  codigoConsulta?: string;
  previousCodigoConsulta?: string;
  expiryDays?: number;
}): Promise<{ synced: boolean; reason?: string; error?: string }> {
  const code = normalizeStatusCode(input.codigoConsulta ?? input.order.codigoConsulta ?? '');
  if (!code || !isValidStatusCode(code)) {
    return { synced: false, reason: 'invalid_or_missing_code' };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { synced: false, reason: 'offline' };
  }
  const authState = loadAuthState();
  if (!authState.apiKey || !authState.projectId || !authState.refreshToken || !authState.uid) {
    return { synced: false, reason: 'unauthenticated' };
  }
  try {
    await upsertPublicStatusDoc({
      order: input.order,
      codigoConsulta: code,
      previousCodigoConsulta: input.previousCodigoConsulta,
      expiryDays: input.expiryDays,
    });
    return { synced: true };
  } catch (err) {
    return {
      synced: false,
      reason: 'error',
      error: err instanceof Error ? err.message : 'Falha ao sincronizar public_status.',
    };
  }
}

