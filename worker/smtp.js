// Dialogue SMTP avec Gmail (port 465, chiffré).
const b64 = s => { let bin = ''; for (const c of new TextEncoder().encode(s)) bin += String.fromCharCode(c); return btoa(bin); };
export async function send(connect, { user, pass, to, subject, html }) {
  const socket = connect({ hostname: 'smtp.gmail.com', port: 465 }, { secureTransport: 'on', allowHalfOpen: false });
  const reader = socket.readable.getReader(), writer = socket.writable.getWriter();
  const decoder = new TextDecoder(), encoder = new TextEncoder();
  let buffer = '';
  async function expect(code) {
    // Une réponse SMTP se termine par une ligne « 250 texte » (les lignes « 250-… » continuent).
    let m;
    while (!(m = buffer.match(/^(?:\d{3}-.*\r\n)*(\d{3})(?: .*)?\r\n/))) {
      const { value, done } = await reader.read();
      if (done) throw new Error('connexion fermée');
      buffer += decoder.decode(value, { stream: true });
    }
    buffer = buffer.slice(m[0].length);
    if (m[1] !== code) throw new Error('smtp ' + m[1]);
  }
  const say = async (line, code) => { await writer.write(encoder.encode(line + '\r\n')); await expect(code); };
  try {
    await expect('220');
    await say('EHLO bouanby.local', '250');
    await say('AUTH PLAIN ' + b64('\0' + user + '\0' + pass), '235');
    await say(`MAIL FROM:<${user}>`, '250');
    await say(`RCPT TO:<${to}>`, '250');
    await say('DATA', '354');
    // Une version texte accompagne la version mise en forme : les filtres anti-spam la demandent.
    const text = html.replace(/<a href="([^"]+)">([^<]*)<\/a>/g, '$2 : $1').replace(/<\/(p|h2)>/g, '\n\n').replace(/<[^>]+>/g, '').trim();
    const limit = 'bm-' + crypto.randomUUID();
    const part = (type, content) => [`--${limit}`, `Content-Type: ${type}; charset=UTF-8`, 'Content-Transfer-Encoding: base64', '', b64(content).replace(/.{76}/g, '$&\r\n')];
    // Gmail ajoute lui-même l'identifiant du message.
    await say([`From: Bouanby Multiservices <${user}>`, `To: <${to}>`, `Reply-To: <${user}>`, `Subject: =?UTF-8?B?${b64(subject)}?=`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
      'MIME-Version: 1.0', `Content-Type: multipart/alternative; boundary="${limit}"`, '', ...part('text/plain', text), ...part('text/html', html), `--${limit}--`, '.'].join('\r\n'), '250');
    await writer.write(encoder.encode('QUIT\r\n'));
  } finally {
    await socket.close().catch(() => {});
  }
}
