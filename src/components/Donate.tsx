/**
 * "Me pague um café": doações em Bitcoin, Lightning e Monero, com QR code gerado no navegador.
 * Os endereços ficam em src/config/donations.ts.
 */
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { DONATIONS } from '../config/donations';
import { usePalette } from '../lib/palette';
import { t } from '../i18n';

interface Coin {
  id: string;
  name: string;
  address: string;
  uri: string; // o que o QR carrega: carteiras reconhecem o prefixo bitcoin:/monero:/lightning:
  note: string;
}

function QR({ text, label }: { text: string; label: string }) {
  const pal = usePalette();
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    // cores fixas (preto no branco) para qualquer carteira conseguir ler, inclusive no modo escuro
    QRCode.toString(text, { type: 'svg', margin: 2, errorCorrectionLevel: 'M', color: { dark: '#111111', light: '#ffffff' } })
      .then((s) => alive && setSvg(s))
      .catch(() => alive && setSvg(null));
    return () => {
      alive = false;
    };
  }, [text, pal.ink]);
  if (!svg) return <div className="qr qr-empty" aria-hidden />;
  // SVG gerado localmente pela biblioteca a partir do endereço configurado (não vem de usuários)
  return <div className="qr" role="img" aria-label={`QR code ${label}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}

function CopyButton({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      className="btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setOk(true);
          setTimeout(() => setOk(false), 2000);
        } catch {
          setOk(false);
        }
      }}
    >
      {ok ? t('Copiado', 'Copied') : t('Copiar endereço', 'Copy address')}
    </button>
  );
}

export function Donate() {
  const coins: Coin[] = [
    {
      id: 'btc',
      name: 'Bitcoin',
      address: DONATIONS.btc,
      uri: `bitcoin:${DONATIONS.btc}`,
      note: t('Rede Bitcoin (on-chain). Envie só BTC para este endereço.', 'Bitcoin network (on-chain). Send only BTC to this address.'),
    },
    {
      id: 'ln',
      name: t('Bitcoin via Lightning', 'Bitcoin via Lightning'),
      address: DONATIONS.lightning,
      uri: `lightning:${DONATIONS.lightning}`,
      note: t('Pagamento instantâneo e com taxa baixa, bom para valores pequenos.', 'Instant, low-fee payment, good for small amounts.'),
    },
    {
      id: 'xmr',
      name: 'Monero',
      address: DONATIONS.monero,
      uri: `monero:${DONATIONS.monero}`,
      note: t('Rede Monero. Envie só XMR para este endereço.', 'Monero network. Send only XMR to this address.'),
    },
  ].filter((c) => c.address.trim() !== '');

  if (!coins.length) return null;

  return (
    <section className="section" id="apoie">
      <div className="kicker">{t('Me pague um café', 'Buy me a coffee')}</div>
      <h2>{t('Apoie o Maré BTC', 'Support Tide BTC')}</h2>
      <p style={{ maxWidth: '64ch' }}>
        {t(
          'O Maré BTC é gratuito e sem anúncios. Se ele te ajuda a entender o ciclo do Bitcoin, você pode apoiar o projeto com qualquer valor. A doação é voluntária e não dá acesso a nada a mais: o app continua igual para todo mundo.',
          'Tide BTC is free and ad-free. If it helps you understand the Bitcoin cycle, you can support the project with any amount. Donations are voluntary and unlock nothing extra: the app stays the same for everyone.',
        )}
      </p>
      <div className="donate-grid">
        {coins.map((c) => (
          <div key={c.id} className="donate-card">
            <h3>{c.name}</h3>
            <QR text={c.uri} label={c.name} />
            <code className="addr">{c.address}</code>
            <div className="row gap">
              <CopyButton text={c.address} />
              <a className="btn" href={c.uri}>
                {t('Abrir na carteira', 'Open in wallet')}
              </a>
            </div>
            <p className="xsmall muted">{c.note} {t('Confira os primeiros e os últimos caracteres do endereço antes de enviar.', 'Check the first and last characters of the address before sending.')}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
