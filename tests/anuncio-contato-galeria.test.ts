import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  formatarTelefoneBR,
  lerContato,
  lerFotoEnviada,
  limparGaleria,
  limparVideos,
  linkWhatsappAnuncio,
  motivoVideoInvalido,
  normalizarLink,
  normalizarTelefone,
  normalizarWhatsapp,
  videoReel,
} from '../api/_lib/anuncio-midia.ts';
import { aplicarCorrecaoAnuncio, REVISAO_ANUNCIO_SYSTEM } from '../api/_lib/anuncio-revisao.ts';

test('WhatsApp e telefone: aceitam o jeito que as pessoas digitam, recusam número errado', () => {
  assert.equal(normalizarWhatsapp('(24) 99812-3456'), '5524998123456');
  assert.equal(normalizarWhatsapp('+55 24 99812-3456'), '5524998123456');
  assert.equal(normalizarWhatsapp('024998123456'), '5524998123456');
  assert.equal(normalizarWhatsapp(''), '');
  assert.equal(normalizarWhatsapp('12345'), null);
  assert.equal(normalizarWhatsapp('0800 123 4567'), null);
  assert.equal(normalizarTelefone('24 3371-1234'), '2433711234');
  assert.equal(normalizarTelefone('0800 123 4567'), '08001234567');
  assert.equal(normalizarTelefone('(24) 89812-3456'), null);
  assert.equal(formatarTelefoneBR('5524998123456'), '(24) 99812-3456');
  assert.equal(formatarTelefoneBR('2433711234'), '(24) 3371-1234');
  assert.equal(formatarTelefoneBR('08001234567'), '0800 123 4567');
});

test('Link de divulgação: só https público, nada perigoso', () => {
  assert.equal(normalizarLink('instagram.com/escunasol'), 'https://instagram.com/escunasol');
  assert.equal(normalizarLink('http://escunasol.com.br'), 'https://escunasol.com.br/');
  assert.equal(normalizarLink(''), '');
  assert.equal(normalizarLink('javascript:alert(1)'), null);
  assert.equal(normalizarLink('https://localhost/x'), null);
  assert.equal(normalizarLink('https://192.168.0.1/'), null);
  assert.equal(normalizarLink('https://user:senha@site.com'), null);
  assert.equal(normalizarLink('ftp://site.com'), null);
});

test('Vídeos estilo reels: Instagram, TikTok e YouTube Shorts por link (no máximo 3)', () => {
  assert.deepEqual(videoReel('https://www.instagram.com/reel/C8xYzAbCdEf/?igsh=abc'), {
    plataforma: 'instagram',
    id: 'C8xYzAbCdEf',
    url: 'https://www.instagram.com/reel/C8xYzAbCdEf/',
    embed: 'https://www.instagram.com/reel/C8xYzAbCdEf/embed',
  });
  assert.equal(videoReel('instagram.com/p/C8xYzAbCdEf')?.plataforma, 'instagram');
  assert.equal(videoReel('https://www.tiktok.com/@escunasol/video/7350012345678901234')?.embed, 'https://www.tiktok.com/embed/v2/7350012345678901234');
  assert.equal(videoReel('https://youtube.com/shorts/dQw4w9WgXcQ')?.url, 'https://www.youtube.com/shorts/dQw4w9WgXcQ');
  assert.equal(videoReel('https://youtu.be/dQw4w9WgXcQ')?.id, 'dQw4w9WgXcQ');
  assert.equal(videoReel('https://www.youtube.com/watch?v=dQw4w9WgXcQ')?.plataforma, 'youtube');
  assert.equal(videoReel('https://vm.tiktok.com/ZMabc123/'), null);
  assert.match(motivoVideoInvalido('https://vm.tiktok.com/ZMabc123/'), /Link curto do TikTok/);
  assert.equal(videoReel('https://vimeo.com/123'), null);
  const r = limparVideos([
    'https://youtube.com/shorts/dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ',
    '',
    'https://www.instagram.com/reel/AAAAAAA/',
    'https://www.instagram.com/reel/BBBBBBB/',
    'https://www.instagram.com/reel/CCCCCCC/',
  ]);
  assert.equal(r.videos.length, 3);
  assert.deepEqual(r.invalidos, []);
  assert.deepEqual(limparVideos(['https://site.com/video.mp4']).invalidos, ['https://site.com/video.mp4']);
});

test('Galeria: até 10 fotos, sem repetir e só endereços seguros', () => {
  const muitas = Array.from({ length: 14 }, (_, i) => `/api/fotos/anuncio/${'a'.repeat(23)}${i.toString(16)}.jpg`);
  assert.equal(limparGaleria(muitas).length, 10);
  assert.deepEqual(limparGaleria(['/api/fotos/anuncio/abc.jpg', 'javascript:x', '/api/fotos/anuncio/../x.jpg', muitas[0], muitas[0]]), [muitas[0]]);
  assert.equal(lerFotoEnviada('data:image/jpeg;base64,' + 'A'.repeat(5000))?.mime, 'image/jpeg');
  assert.equal(lerFotoEnviada('data:image/svg+xml;base64,' + 'A'.repeat(5000)), null);
  assert.equal(lerFotoEnviada('data:image/jpeg;base64,' + 'A'.repeat(800_000)), null);
});

test('Contato: erro claro em português e WhatsApp com mensagem pronta', () => {
  assert.equal(lerContato({ whatsapp: '123' }).erro, 'WhatsApp inválido: use DDD + número, ex.: (24) 99812-3456.');
  assert.match(String(lerContato({ externalUrl: 'javascript:x' }).erro), /Link inválido/);
  assert.deepEqual(lerContato({}), { ok: true, whatsapp: undefined, contactPhone: undefined, externalUrl: undefined });
  const link = linkWhatsappAnuncio('5524998123456', 'Passeio de escuna');
  assert.ok(link.startsWith('https://wa.me/5524998123456?text='));
  assert.match(decodeURIComponent(link), /Vi o anúncio "Passeio de escuna" na Froc Rota Turismo/);
});

test('IA corrige o anúncio e libera; só bloqueia o que é grave; contato é permitido', () => {
  assert.match(REVISAO_ANUNCIO_SYSTEM, /grave=true SOMENTE/);
  assert.match(REVISAO_ANUNCIO_SYSTEM, /Telefone, WhatsApp, site e redes sociais do anunciante são PERMITIDOS/);
  assert.doesNotMatch(REVISAO_ANUNCIO_SYSTEM, /fechar fora da plataforma/);
  const atual = { title: 'PASSEIO DE ESCUNA EM PARATI', summary: 'passeio top', description: 'Saida as 10h com paradas em 4 praias e frutas a bordo.' };
  const c = aplicarCorrecaoAnuncio(atual, {
    titulo: 'Passeio de escuna em Paraty',
    resumo: 'Passeio top',
    descricao: 'Saída às 10h, com paradas em 4 praias e frutas a bordo.',
  });
  assert.deepEqual(c, {
    title: 'Passeio de escuna em Paraty',
    summary: 'Passeio top',
    description: 'Saída às 10h, com paradas em 4 praias e frutas a bordo.',
  });
  // IA não pode apagar o conteúdo nem devolver vazio ou script
  assert.deepEqual(aplicarCorrecaoAnuncio(atual, { titulo: '', resumo: 'ok', descricao: 'curta' }), { summary: 'ok' });
  assert.deepEqual(aplicarCorrecaoAnuncio(atual, { titulo: '<script>x</script> Passeio', resumo: '', descricao: '' }), {});
  const job = fs.readFileSync('api/_lib/agent-jobs.ts', 'utf8');
  assert.match(job, /await liberar\(corrigido\)/);
  assert.match(job, /refreshMerchantListingsVisibility\(merchantId\)/);
});

test('Nunca "seja o primeiro a anunciar" (nem variações) no site', () => {
  const arquivos = [
    'api/seo.ts',
    'api/_lib/prospects.ts',
    'src/components/VitrinePremium.tsx',
    'src/components/AdminRadarPanel.tsx',
    'src/components/MerchantPortal.tsx',
    'src/App.tsx',
  ];
  for (const f of arquivos) {
    const s = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /seja o primeiro (a|e) (anunciar|saia)|primeir[oa] a anunciar|quem entra primeiro|Seja o primeiro e saia/i, f);
  }
});
