import React, { useEffect, useState } from 'react';
import { Calendar, Camera, CheckCircle2, FileText, Image as ImageIcon, Send, Shield, ShieldCheck, UserCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { IdentityPublic } from '../types.ts';

/** Formata enquanto digita: 000.000.000-00 */
export function formatCpfInput(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2');
}

/** Mesmo cálculo do servidor (dígitos verificadores), para avisar antes de enviar. */
export function isValidCpfClient(value: string): boolean {
  const cpf = value.replace(/\D/g, '');
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digit = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

/** Lado maior da foto enviada (px). */
const LADO_MAX = 1280;

/** Abre a foto já reduzida quando o navegador permite: gasta bem menos memória no celular
 * (fotos de 12-50 MP abertas inteiras podem fechar a aba e "resetar" o cadastro). */
async function abrirReduzida(file: File): Promise<{ fonte: CanvasImageSource; w: number; h: number; liberar: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { resizeWidth: LADO_MAX, resizeQuality: 'high', imageOrientation: 'from-image' } as ImageBitmapOptions);
      if (bmp.width > 0 && bmp.height > 0) return { fonte: bmp, w: bmp.width, h: bmp.height, liberar: () => bmp.close() };
    } catch {
      /* navegador antigo: usa o caminho abaixo */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('Não foi possível abrir a foto. Use uma foto JPG ou PNG (fotos HEIC do iPhone: tire pela câmera).'));
      el.src = url;
    });
    return { fonte: img, w: img.naturalWidth || img.width, h: img.naturalHeight || img.height, liberar: () => URL.revokeObjectURL(url) };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

/** Reduz a foto no navegador (máx. 1280px, JPEG) para caber no envio e não gastar internet. */
async function compressImage(file: File): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) throw new Error('Escolha um arquivo de foto (JPG ou PNG).');
  const { fonte, w, h, liberar } = await abrirReduzida(file);
  try {
    const scale = Math.min(1, LADO_MAX / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Navegador sem suporte a fotos.');
    ctx.drawImage(fonte, 0, 0, canvas.width, canvas.height);
    for (const q of [0.8, 0.7, 0.6, 0.5, 0.4]) {
      const data = canvas.toDataURL('image/jpeg', q);
      if (data.length < 650_000) return data;
    }
    throw new Error('Foto muito pesada. Tire outra com menos zoom.');
  } finally {
    liberar();
  }
}

/** Rascunho do formulário na aba atual: se o celular recarregar a página ao abrir a câmera, nada se perde. */
const RASCUNHO = 'froc_kyc_rascunho_v1';
function lerRascunho(): { fullName?: string; cpf?: string; birthDate?: string } {
  try {
    return JSON.parse(sessionStorage.getItem(RASCUNHO) || '{}') || {};
  } catch {
    return {};
  }
}
function salvarRascunho(r: { fullName: string; cpf: string; birthDate: string }) {
  try {
    sessionStorage.setItem(RASCUNHO, JSON.stringify(r));
  } catch {
    /* sem armazenamento: segue normal */
  }
}
export function apagarRascunhoIdentidade() {
  try {
    sessionStorage.removeItem(RASCUNHO);
  } catch {
    /* nada */
  }
}

const STATUS_TEXT: Record<IdentityPublic['status'], { title: string; tone: string }> = {
  none: { title: 'Verificação pendente', tone: '#FFD700' },
  pending: { title: 'Analisando suas fotos...', tone: '#FFD700' },
  approved: { title: 'Identidade verificada', tone: '#39FF14' },
  rejected: { title: 'Verificação não aprovada', tone: '#FF1493' },
  manual_review: { title: 'Em análise pela equipe', tone: '#FFD700' },
};

interface Props {
  /** Texto curto do motivo (ex.: "para reservar"). */
  purpose?: string;
  onApproved?: () => void;
  compact?: boolean;
}

export const IdentityVerification: React.FC<Props> = ({ purpose = 'para reservar e anunciar', onApproved, compact }) => {
  const {
    apiFetch,
    dbUser,
    emailVerified,
    identity,
    notify,
    recheckEmailVerified,
    refreshProfile,
    requestLogin,
    resendVerificationEmail,
  } = useApp();
  const [fullName, setFullName] = useState(() => lerRascunho().fullName || dbUser?.name || '');
  const [cpf, setCpf] = useState(() => formatCpfInput(lerRascunho().cpf || ''));
  const [birthDate, setBirthDate] = useState(() => lerRascunho().birthDate || '');
  const [docPreview, setDocPreview] = useState<string | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState<'document' | 'selfie' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (fullName || cpf || birthDate) salvarRascunho({ fullName, cpf, birthDate });
  }, [fullName, cpf, birthDate]);

  useEffect(() => {
    if (identity?.status === 'approved') apagarRascunhoIdentidade();
  }, [identity?.status]);

  if (!dbUser) {
    return (
      <div className="p-4 rounded-2xl border-2 border-[#111111] bg-white space-y-2">
        <p className="text-sm font-bold text-[#111111]">Entre na sua conta {purpose}.</p>
        <button type="button" onClick={() => void requestLogin()} className="min-h-[44px] px-4 rounded-xl froc-btn-neon text-xs font-extrabold">
          Entrar ou criar conta
        </button>
      </div>
    );
  }

  if (dbUser.role === 'admin' || dbUser.role === 'subadmin') return null;

  if (!emailVerified) {
    return (
      <div className="p-4 rounded-2xl border-2 border-[#111111] bg-white space-y-3">
        <div className="flex items-start gap-2.5">
          <Send className="w-5 h-5 shrink-0 text-[#111111]" />
          <div>
            <p className="text-sm font-extrabold text-[#111111]">Confirme seu e-mail</p>
            <p className="text-xs text-[#111111]/75">
              Enviamos um link para <strong>{dbUser.email}</strong>. Clique nele e depois toque em "Já confirmei".
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              if (await recheckEmailVerified()) notify('E-mail confirmado!', 'success');
            }}
            className="min-h-[44px] px-4 rounded-xl froc-btn-neon text-xs font-extrabold"
          >
            Já confirmei
          </button>
          <button
            type="button"
            onClick={() => void resendVerificationEmail()}
            className="min-h-[44px] px-4 rounded-xl border border-[#111111]/25 text-xs font-bold text-[#111111]"
          >
            Reenviar e-mail
          </button>
        </div>
      </div>
    );
  }

  const status = identity?.status ?? 'none';
  const info = STATUS_TEXT[status];

  if (status === 'approved') {
    return compact ? null : (
      <div className="p-3.5 rounded-2xl border-2 border-[#111111] bg-[#39FF14]/15 flex items-center gap-2.5">
        <CheckCircle2 className="w-5 h-5 text-[#111111]" />
        <div className="text-xs text-[#111111]">
          <strong>Identidade verificada</strong>
          {identity?.cpfMasked ? <> · CPF {identity.cpfMasked}</> : null}
        </div>
      </div>
    );
  }

  if (status === 'manual_review' || status === 'pending') {
    return (
      <div className="p-4 rounded-2xl border-2 border-[#111111] bg-white space-y-2">
        <div className="flex items-center gap-2">
          <Calendar className="w-5 h-5 text-[#111111]" />
          <p className="text-sm font-extrabold text-[#111111]">{info.title}</p>
        </div>
        <p className="text-xs text-[#111111]/75">
          Nossa equipe vai conferir suas fotos. Você recebe uma notificação quando terminar.
        </p>
        <button
          type="button"
          onClick={() => void refreshProfile()}
          className="min-h-[40px] px-3 rounded-xl border border-[#111111]/25 text-xs font-bold text-[#111111]"
        >
          Atualizar situação
        </button>
      </div>
    );
  }

  const upload = async (kind: 'document' | 'selfie', file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploading(kind);
    try {
      const data = await compressImage(file);
      await apiFetch('/api/identity/image', { method: 'POST', body: JSON.stringify({ kind, image: data }) });
      if (kind === 'document') setDocPreview(data);
      else setSelfiePreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao enviar a foto.');
    } finally {
      setUploading(null);
    }
  };

  const hasDoc = Boolean(docPreview || identity?.hasDocumentImage);
  const hasSelfie = Boolean(selfiePreview || identity?.hasSelfieImage);
  const cpfOk = isValidCpfClient(cpf);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!cpfOk) {
      setError('CPF inválido. Confira os números.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ identity: IdentityPublic }>('/api/identity/submit', {
        method: 'POST',
        body: JSON.stringify({ fullName, cpf, birthDate }),
      });
      await refreshProfile();
      if (res.identity.status !== 'rejected') apagarRascunhoIdentidade();
      if (res.identity.status === 'approved') {
        notify('Identidade verificada! Você já pode continuar.', 'success');
        onApproved?.();
      } else if (res.identity.status === 'rejected') {
        setError(res.identity.reason || 'Não aprovado. Tire fotos novas e tente de novo.');
        setDocPreview(null);
        setSelfiePreview(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na verificação.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="p-4 rounded-2xl border-2 border-[#111111] bg-white space-y-3">
      <div className="flex items-start gap-2.5">
        {status === 'rejected' ? (
          <Shield className="w-5 h-5 shrink-0 text-[#FF1493]" />
        ) : (
          <ShieldCheck className="w-5 h-5 shrink-0 text-[#111111]" />
        )}
        <div>
          <p className="text-sm font-extrabold text-[#111111]">
            {status === 'rejected' ? info.title : `Verifique sua identidade ${purpose}`}
          </p>
          <p className="text-xs text-[#111111]/75">
            {status === 'rejected' && identity?.reason
              ? identity.reason
              : 'Obrigatório: CPF verdadeiro, foto do documento (RG ou CNH) e uma selfie. A IA confere na hora.'}
          </p>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label htmlFor="kyc-name" className="block text-xs font-bold text-[#111111] mb-1">
            Nome completo (igual ao documento)
          </label>
          <input
            id="kyc-name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            autoComplete="name"
            required
            className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border border-[#111111]/25 text-sm"
          />
        </div>
        <div>
          <label htmlFor="kyc-cpf" className="block text-xs font-bold text-[#111111] mb-1">
            CPF
          </label>
          <input
            id="kyc-cpf"
            inputMode="numeric"
            value={cpf}
            onChange={(e) => setCpf(formatCpfInput(e.target.value))}
            placeholder="000.000.000-00"
            required
            aria-invalid={cpf.length === 14 && !cpfOk}
            className={`w-full px-3 py-2.5 min-h-[44px] rounded-xl border text-sm ${
              cpf.length === 14 && !cpfOk ? 'border-[#FF1493]' : 'border-[#111111]/25'
            }`}
          />
          {cpf.length === 14 && !cpfOk && (
            <p className="text-[11px] font-semibold text-[#FF1493] mt-1">CPF inválido.</p>
          )}
        </div>
        <div>
          <label htmlFor="kyc-birth" className="block text-xs font-bold text-[#111111] mb-1">
            Data de nascimento
          </label>
          <input
            id="kyc-birth"
            type="date"
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
            required
            className="w-full px-3 py-2.5 min-h-[44px] rounded-xl border border-[#111111]/25 text-sm"
          />
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        {(
          [
            { kind: 'document' as const, label: 'Foto do documento', hint: 'RG ou CNH, frente com foto', icon: FileText, done: hasDoc, preview: docPreview, capture: 'environment' as const },
            { kind: 'selfie' as const, label: 'Selfie', hint: 'Rosto de frente, boa luz', icon: UserCheck, done: hasSelfie, preview: selfiePreview, capture: 'user' as const },
          ]
        ).map((f) => (
          <div
            key={f.kind}
            data-testid={`foto-${f.kind}`}
            className={`flex flex-col items-center text-center gap-1.5 p-3 rounded-xl border-2 border-dashed ${
              f.done ? 'border-[#111111] bg-[#39FF14]/10' : 'border-[#111111]/30'
            }`}
          >
            {f.preview ? (
              <img src={f.preview} alt={f.label} className="w-full h-24 object-cover rounded-lg" />
            ) : (
              <f.icon className="w-6 h-6 text-[#111111]" aria-hidden="true" />
            )}
            <span className="text-xs font-bold text-[#111111]">
              {uploading === f.kind ? 'Enviando...' : f.done ? `${f.label} ✓` : f.label}
            </span>
            <span className="text-[10px] text-[#111111]/65">{f.hint}</span>
            <div className="w-full grid grid-cols-2 gap-1.5 mt-1">
              <label
                className={`min-h-[44px] px-2 rounded-lg bg-[#111111] text-[#39FF14] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
                  uploading ? 'opacity-50 pointer-events-none' : ''
                }`}
              >
                <Camera className="w-4 h-4" aria-hidden="true" /> Tirar foto
                <input
                  type="file"
                  accept="image/*"
                  capture={f.capture}
                  className="sr-only"
                  aria-label={`${f.label}: tirar foto com a câmera`}
                  onChange={(e) => {
                    void upload(f.kind, e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
              <label
                className={`min-h-[44px] px-2 rounded-lg border-2 border-[#111111] bg-white text-[#111111] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
                  uploading ? 'opacity-50 pointer-events-none' : ''
                }`}
              >
                <ImageIcon className="w-4 h-4" aria-hidden="true" /> Galeria / arquivo
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/*"
                  className="sr-only"
                  aria-label={`${f.label}: escolher da galeria ou do computador`}
                  onChange={(e) => {
                    void upload(f.kind, e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-[#111111]/70 leading-relaxed" data-testid="dica-memoria">
        💡 Se o celular fechar a página ao abrir a câmera (aviso de “memória insuficiente”), tire as fotos antes
        pelo app de câmera do celular e use <strong>Galeria / arquivo</strong>. O que você já digitou fica salvo.
      </p>

      {error && (
        <p role="alert" className="text-xs font-semibold text-[#FF1493]">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting || !!uploading || !hasDoc || !hasSelfie || !cpfOk || !birthDate || fullName.trim().split(/\s+/).length < 2}
        className="w-full min-h-[46px] py-3 rounded-xl froc-btn-neon text-sm font-extrabold disabled:opacity-50"
      >
        {submitting ? 'A IA está conferindo...' : 'Enviar para verificação'}
      </button>
      <p className="text-[11px] text-[#111111]/60 leading-relaxed">
        Seus dados ficam protegidos (LGPD): o CPF é guardado mascarado e as fotos só são vistas pela análise
        anti-fraude. As fotos são apagadas assim que a análise termina, ou em 7 dias se você não concluir o envio.
      </p>
    </form>
  );
};
