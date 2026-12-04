
const {
  default: makeWASocket,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  DisconnectReason
} = require('@whiskeysockets/baileys');

const pino = require('pino');
const qrcode = require('qrcode-terminal');

let presenceInterval;

async function start() {
  const { state, saveCreds } =
    await useMultiFileAuthState('./session');

  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' })
  });

  // SAVE SESSION
  sock.ev.on('creds.update', saveCreds);

  // CONNECTION
  sock.ev.on('connection.update', async (update) => {
    const { connection, qr, lastDisconnect } = update;

    if (qr) {
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'open') {
      console.log('Bot connected successfully 🔥');

      if (presenceInterval) clearInterval(presenceInterval);

      await sock.sendPresenceUpdate('available');

      presenceInterval = setInterval(async () => {
        try {
          await sock.sendPresenceUpdate('available');
        } catch (err) {
          console.log('Presence update failed');
        }
      }, 10000);
    }

    if (connection === 'close') {
      if (presenceInterval) {
        clearInterval(presenceInterval);
        presenceInterval = null;
      }

      const code = lastDisconnect?.error?.output?.statusCode;
      const reconnect = code !== DisconnectReason.loggedOut;

      console.log('Connection closed:', code);

      if (reconnect) {
        console.log('Reconnecting...');
        start();
      } else {
        console.log('Logged out. Scan a new QR code.');
      }
    }
  });

  // MESSAGE HANDLER
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;

    for (const msg of messages) {
      if (!msg.message) continue;

      // STATUS VIEW AND REACTION
      if (msg.key.remoteJid === 'status@broadcast') {
        try {
          await sock.readMessages([msg.key]);

          await sock.sendMessage('status@broadcast', {
            react: {
              key: msg.key,
              text: '❤️'
            }
          });
        } catch (err) {
          console.log('Status action failed:', err.message);
        }

        continue;
      }

      // ANTI-EDIT NOTIFICATION
      if (msg.message.protocolMessage?.editedMessage) {
        const edited = msg.message.protocolMessage.editedMessage;

        const newText =
          edited.conversation ||
          edited.extendedTextMessage?.text ||
          'Media / Sticker';

        const from =
          msg.message.protocolMessage.key?.remoteJid ||
          msg.key.remoteJid;

        await sock.sendMessage(sock.user.id, {
          text: `✏️ MESSAGE EDITED\n\nFrom: ${from}\nNew: ${newText}`
        });

        continue;
      }

      // NORMAL MESSAGES
      const text =
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        '';

      const from = msg.key.remoteJid;

      console.log('New message:', text);

      if (text.toLowerCase() === 'hi' ||
          text.toLowerCase() === 'hello') {
        await sock.sendMessage(from, {
          text: 'Hello! Bot yako iko online 🔥'
        });
      }

      if (text.toLowerCase() === 'ping') {
        await sock.sendMessage(from, {
          text: 'Pong! 🏓'
        });
      }
    }
  });

  console.log('Bot inaanza... subiri QR code');
}

start().catch(console.error);
