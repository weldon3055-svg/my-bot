
const http = require('http');

const {
  default: makeWASocket,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  DisconnectReason
} = require('@whiskeysockets/baileys');

const pino = require('pino');

const PORT = process.env.PORT || 10000;
const PHONE_NUMBER = '254700557016';

const server = http.createServer((req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/plain'
  });

  res.end('CYPHER-X WhatsApp Bot is running!');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('CYPHER-X server running on port ' + PORT);
});

let starting = false;
let reconnectTimer;

async function start() {
  if (starting) return;
  starting = true;

  try {
    const { state, saveCreds } =
      await useMultiFileAuthState('./session_new');

    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: ['CYPHER-X', 'Chrome', '1.0.0']
    });

    sock.ev.on('creds.update', saveCreds);

    let pairingRequested = false;

    sock.ev.on('connection.update', async (update) => {
      const { connection, qr, lastDisconnect } = update;

      if (qr && !state.creds.registered && !pairingRequested) {
        pairingRequested = true;

        try {
          const code = await sock.requestPairingCode(PHONE_NUMBER);
          console.log('YOUR PAIRING CODE:', code);
        } catch (error) {
          pairingRequested = false;
          console.log('PAIRING ERROR:', error.message);
        }
      }

      if (connection === 'open') {
        console.log('CYPHER-X CONNECTED SUCCESSFULLY!');
        starting = false;
      }

      if (connection === 'close') {
        const statusCode =
          lastDisconnect?.error?.output?.statusCode;

        console.log('Connection closed:', statusCode);
        starting = false;

        if (statusCode === DisconnectReason.loggedOut) {
          console.log('WhatsApp logged out. Pair again.');
          return;
        }

        clearTimeout(reconnectTimer);

        reconnectTimer = setTimeout(() => {
          start().catch(console.error);
        }, 10000);
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;

      for (const msg of messages) {
        if (!msg.message || msg.key.fromMe) continue;

        const text =
          msg.message.conversation ||
          msg.message.extendedTextMessage?.text ||
          '';

        const from = msg.key.remoteJid;

        if (!from || from === 'status@broadcast') continue;

        if (text.toLowerCase() === 'ping') {
          await sock.sendMessage(from, {
            text: 'Pong! 🏓 CYPHER-X is active!'
          });
        }

        if (['hi', 'hello'].includes(text.toLowerCase())) {
          await sock.sendMessage(from, {
            text: 'Hello! CYPHER-X is online 🔥'
          });
        }
      }
    });

    console.log('CYPHER-X is starting...');

  } catch (error) {
    console.log('START ERROR:', error.message);
    starting = false;

    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(start, 15000);
  }
}

start().catch(console.error);
