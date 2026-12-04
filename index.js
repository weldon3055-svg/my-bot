const {
  default: makeWASocket,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  DisconnectReason
} = require('@whiskeysockets/baileys');

const pino = require('pino');

let presenceInterval;
let pairingRequested = false;
const PHONE_NUMBER = '254700557016';

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('./session_new');
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' })
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, qr, lastDisconnect } = update;

    if (qr && !sock.authState.creds.registered && !pairingRequested) {
      pairingRequested = true;
      try {
        const code = await sock.requestPairingCode(PHONE_NUMBER);
        console.log('Pairing Code yako:', code);
      } catch(e) {
        pairingRequested = false;
        console.log('Pairing failed:', e.message);
      }
    }

    if (connection === 'open') {
      console.log('Bot connected successfully 🔥');
      if (presenceInterval) clearInterval(presenceInterval);
      await sock.sendPresenceUpdate('available');
      presenceInterval = setInterval(async () => {
        try { await sock.sendPresenceUpdate('available'); } catch(e) {}
      }, 10000);
    }

    if (connection === 'close') {
      if (presenceInterval) { clearInterval(presenceInterval); presenceInterval = null; }
      const code = lastDisconnect?.error?.output?.statusCode;
      console.log('Connection closed:', code);
      if (code !== DisconnectReason.loggedOut) {
        console.log('Reconnecting...');
        pairingRequested = false;
        start();
      }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      if (!msg.message) continue;
      if (!sock.user) continue;
      const me = sock.user.id.split(':')[0] + '@s.whatsapp.net';

      if (msg.key.remoteJid === 'status@broadcast') {
        try {
          await sock.readMessages([msg.key]);
          await sock.sendMessage('status@broadcast', { react: { key: msg.key, text: '❤️' } });
        } catch(e) {}
        continue;
      }

      const protocol = msg.message.protocolMessage;
      if (protocol?.editedMessage) {
        const edited = protocol.editedMessage;
        const inner = edited.message || edited;
        const newText = inner.conversation || inner.extendedTextMessage?.text || 'Media / Sticker';
        const from = protocol.key?.remoteJid || msg.key.remoteJid;
        await sock.sendMessage(me, { text: `✏️ MESSAGE EDITED\n\nFrom: ${from}\nNew: ${newText}` });
        continue;
      }
      if (protocol?.type === 0 && protocol.revokeMessage) {
        const deleted = protocol.revokeMessage;
        const isStatus = deleted.key.remoteJid === 'status@broadcast';
        const deletedText = deleted.message?.conversation || deleted.message?.extendedTextMessage?.text || deleted.message?.imageMessage?.caption || 'Media';
        const fromUser = deleted.key.participant || deleted.key.remoteJid;
        await sock.sendMessage(me, { text: isStatus ? `🚨 STATUS DELETED\n\nFrom: ${fromUser}\n${deletedText}` : `🚨 MESSAGE DELETED\n\nFrom: ${fromUser}\n${deletedText}` });
        continue;
      }

      const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
      const from = msg.key.remoteJid;
      console.log('New message:', text);
      if (text.toLowerCase() === 'hi' || text.toLowerCase() === 'hello') {
        await sock.sendMessage(from, { text: 'Hello! Bot yako iko online 🔥' });
      }
      if (text.toLowerCase() === 'ping') {
        await sock.sendMessage(from, { text: 'Pong! 🏓' });
      }
    }
  });

  console.log('Bot inaanza...');
}

start().catch(console.error);