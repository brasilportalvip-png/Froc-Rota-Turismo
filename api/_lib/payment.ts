import crypto from 'node:crypto';

export function getPaymentGatewayStatus() {
  const mpConfigured = Boolean(
    process.env.MERCADOPAGO_ACCESS_TOKEN &&
      process.env.MERCADOPAGO_ACCESS_TOKEN.trim().length > 10
  );
  const mpWebhookConfigured = Boolean(
    process.env.MERCADOPAGO_WEBHOOK_SECRET &&
      process.env.MERCADOPAGO_WEBHOOK_SECRET.trim().length > 10
  );
  const mpPublicKey =
    process.env.VITE_MERCADOPAGO_PUBLIC_KEY || process.env.MERCADOPAGO_PUBLIC_KEY || null;
  const mpOauthConfigured = Boolean(
    process.env.MERCADOPAGO_CLIENT_ID && process.env.MERCADOPAGO_CLIENT_SECRET
  );

  return {
    mercadopago: {
      configured: mpConfigured,
      webhookSecretConfigured: mpWebhookConfigured,
      publicKeyConfigured: Boolean(mpPublicKey),
      publicKey: mpPublicKey,
      oauthSplitConfigured: mpOauthConfigured,
      mode: mpConfigured ? 'live_api' : 'awaiting_credentials',
      supportedFlows: [
        'Checkout Pro',
        'Checkout Transparente (Bricks)',
        'Marketplace Split 1:1 (via OAuth vendedor)',
        'Webhooks HMAC-SHA256',
        'Reembolso & Conciliação',
      ],
      splitComplianceNote:
        'O Split de Pagamentos no Mercado Pago exige autorização OAuth prévia da conta do vendedor (1:1 por pedido). Split 1:N simultâneo depende de aprovação comercial específica junto ao Mercado Pago.',
      docsUrl: 'https://www.mercadopago.com.br/developers/pt/docs/checkout-pro/landing',
      requiredEnvVars: [
        'MERCADOPAGO_ACCESS_TOKEN',
        'MERCADOPAGO_WEBHOOK_SECRET',
        'VITE_MERCADOPAGO_PUBLIC_KEY',
        'MERCADOPAGO_CLIENT_ID',
        'MERCADOPAGO_CLIENT_SECRET',
      ],
    },
  };
}

export async function createMercadoPagoPreference(params: {
  bookingCode: string;
  title: string;
  amountCents: number;
  marketplaceFeeCents?: number;
  sellerAccessToken?: string | null;
  payerEmail: string;
  appUrl: string;
  /** Prazo para pagar (o link e o Pix vencem; as vagas seguradas são liberadas depois). */
  expiresAt?: string;
}) {
  const token = params.sellerAccessToken || process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token) {
    return null;
  }

  const bodyPayload: Record<string, unknown> = {
    external_reference: params.bookingCode,
    payer: { email: params.payerEmail },
    items: [
      {
        title: params.title,
        quantity: 1,
        currency_id: 'BRL',
        unit_price: Number((params.amountCents / 100).toFixed(2)),
      },
    ],
    notification_url: `${params.appUrl}/api/webhooks/mercadopago`,
    back_urls: {
      success: `${params.appUrl}/?booking=${params.bookingCode}&payment=pending_verification`,
      failure: `${params.appUrl}/?booking=${params.bookingCode}&payment=failed`,
      pending: `${params.appUrl}/?booking=${params.bookingCode}&payment=pending`,
    },
    auto_return: 'approved',
    statement_descriptor: 'FROC ROTA',
  };
  if (params.expiresAt) {
    bodyPayload.expires = true;
    bodyPayload.expiration_date_from = new Date().toISOString();
    bodyPayload.expiration_date_to = params.expiresAt;
    bodyPayload.date_of_expiration = params.expiresAt; // Pix/boleto também vencem
  }

  if (params.sellerAccessToken && params.marketplaceFeeCents && params.marketplaceFeeCents > 0) {
    bodyPayload.marketplace_fee = Number((params.marketplaceFeeCents / 100).toFixed(2));
  }

  const response = await fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(bodyPayload),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Mercado Pago preference error: ${response.status} ${errText}`);
  }

  return (await response.json()) as {
    id: string;
    init_point: string;
    sandbox_init_point: string;
  };
}

export function verifyMercadoPagoWebhookSignature(params: {
  xSignatureHeader?: string;
  xRequestIdHeader?: string;
  dataId?: string;
  enforceReplayWindow?: boolean;
  maxSkewSeconds?: number;
}): boolean {
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (!secret) {
    return false;
  }
  if (!params.xSignatureHeader || !params.dataId) {
    return false;
  }

  const parts = Object.fromEntries(
    params.xSignatureHeader.split(',').map((kv) => {
      const [k, v] = kv.trim().split('=');
      return [k, v];
    })
  );

  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return false;

  if (params.enforceReplayWindow) {
    const tsRaw = Number(ts);
    if (!Number.isFinite(tsRaw) || tsRaw <= 0) return false;
    // Mercado Pago may emit seconds or milliseconds; normalize to seconds
    const tsSec = tsRaw > 1e12 ? Math.floor(tsRaw / 1000) : tsRaw;
    const nowSec = Math.floor(Date.now() / 1000);
    const maxSkew = params.maxSkewSeconds ?? 900; // 15 minutes
    if (Math.abs(nowSec - tsSec) > maxSkew) {
      return false;
    }
  }

  // Documentação do Mercado Pago: id alfanumérico vai em minúsculas; sem x-request-id, o trecho sai do manifesto.
  const idPart = /^[0-9]+$/.test(params.dataId) ? params.dataId : params.dataId.toLowerCase();
  const manifest = params.xRequestIdHeader
    ? `id:${idPart};request-id:${params.xRequestIdHeader};ts:${ts};`
    : `id:${idPart};ts:${ts};`;
  const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  try {
    const bufExpected = Buffer.from(expected, 'utf8');
    const bufProvided = Buffer.from(v1, 'utf8');
    if (bufExpected.length !== bufProvided.length) return false;
    return crypto.timingSafeEqual(bufExpected, bufProvided);
  } catch {
    return false;
  }
}

/** Comissão da Froc Rota sobre reservas: zero (regra do dono, dez/2026). O anunciante paga só o plano. */
export const COMISSAO_RESERVA_BPS = 0;

export function calculateCommissionSplit(params: {
  grossAmountCents: number;
  discountPercent: number;
  commissionBps: number;
}) {
  const discountCents = Math.round((params.grossAmountCents * params.discountPercent) / 100);
  const netChargedCents = Math.max(0, params.grossAmountCents - discountCents);
  const commissionCents = Math.round((netChargedCents * params.commissionBps) / 10000);
  const netMerchantCents = Math.max(0, netChargedCents - commissionCents);

  return {
    discountCents,
    netChargedCents,
    commissionCents,
    netMerchantCents,
  };
}


/** Prazo para pagar uma reserva antes de as vagas voltarem para venda. */
export const PRAZO_PAGAMENTO_MIN = 60;

/**
 * Devolve o dinheiro de um pagamento no Mercado Pago (total). Com split, a comissão também volta.
 * Idempotente pela chave do pagamento. Retorna true se o MP confirmou o reembolso.
 */
export async function refundMercadoPagoPayment(paymentId: string, token: string): Promise<boolean> {
  if (!paymentId || !token) return false;
  try {
    const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}/refunds`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': `froc-refund-${paymentId}`,
      },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(15000),
    });
    if (r.ok) return true;
    // Já reembolsado antes = ok
    const txt = await r.text();
    return /already refunded|payment_already_refunded/i.test(txt);
  } catch (err) {
    console.error('refund error:', err);
    return false;
  }
}
