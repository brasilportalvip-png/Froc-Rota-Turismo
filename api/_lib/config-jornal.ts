/**
 * Chave do Jornal Diário (Painel Admin → Jornal). Desligada, nenhuma matéria automática é criada:
 * nem pela rotina diária da Vercel (cron), nem pelo botão "Completar posts de hoje".
 * As matérias já publicadas continuam no site; posts escritos à mão pela equipe continuam liberados.
 */
import { adminDb } from './firebase-admin.js';
import { interpretarConfigJornal, type ConfigJornal } from './config-jornal-regra.js';

export { interpretarConfigJornal, type ConfigJornal };

const REF = () => adminDb.collection('site_settings').doc('jornal');

export async function lerConfigJornal(): Promise<ConfigJornal> {
  const snap = await REF().get();
  return interpretarConfigJornal(snap.exists ? (snap.data() as Record<string, unknown>) : null);
}

/** Como foi a última rodada do jornal (aparece no Painel Admin, para o dono saber por que faltou matéria). */
export interface RodadaJornal {
  data: string;
  quando: string;
  publicadas: number;
  emRevisao: number;
  motivo: string | null;
}

export async function salvarRodadaJornal(r: RodadaJornal): Promise<void> {
  await adminDb.collection('site_settings').doc('jornal_rodada').set(r);
}

export async function lerRodadaJornal(): Promise<RodadaJornal | null> {
  const s = await adminDb.collection('site_settings').doc('jornal_rodada').get();
  return s.exists ? (s.data() as RodadaJornal) : null;
}

export async function salvarConfigJornal(postsDiariosAtivos: boolean, email: string): Promise<ConfigJornal> {
  const dados = { postsDiariosAtivos, atualizadoEm: new Date().toISOString(), atualizadoPor: email };
  await REF().set(dados, { merge: true });
  return dados;
}
