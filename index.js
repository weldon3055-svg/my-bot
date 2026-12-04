
const {
  default: makeWASocket,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  DisconnectReason
} = require('@whiskeysockets/baileys');

const pino = require('pino');

const PHONE_NUMBER = '254700557016';

let reconnecting = false;

async function start() {
  if (reconnecting) return;
  reconnecting = true;

  try {
    const { state, saveCreds } =
      await useMultiFileAuthState('./session_new');

    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }),
      printQRInTerminal: false,
      browser: ['CYPHER-X', 'Chrome', '1.0.0']
    });

    sock.ev.on('creds.update', saveCreds);

    // Request pairing code only once
    if (!state.creds.registered) {
      try {
        await new Promise(resolve => setTimeout(resolve, 3000));

        const code = await sock.requestPairingCode(PHONE_NUMBER);

        console.log('YOUR PAIRING CODE:', code);
        console.log('Enter this code on WhatsApp.');
      } catch (error) {
        console.log('PAIRING ERROR:', error.message);
      }
    }

    sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {

      if (connection === 'open') {
        console.log('CYPHER-X CONNECTED SUCCESSFULLY 🔥');
        reconnecting = false;
      }

      if (connection === 'close') {
        const statusCode =
          lastDisconnect?.error?.output?.statusCode;

        console.log('Connection closed:', statusCode);

        reconnecting = false;

        if (statusCode !== DisconnectReason.loggedOut) {
          console.log('Reconnecting in 5 seconds...');

          setTimeout(() => {
            start().catch(console.error);
          }, 5000);
        } else {
          console.log('Logged out. Pair again.');
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;

      for (const msg of messages) {
        if (!msg.message) continue;

        const text =
          msg.message.conversation ||
          msg.message.extendedTextMessage?.text ||
          '';

        const from = msg.key.remoteJid;

        if (text.toLowerCase() === 'ping') {
          await sock.sendMessage(from, {
            text: 'Pong! 🏓 CYPHER-X is active!'
          });
        }

        if (text.toLowerCase() === 'hi' ||
            text.toLowerCase() === 'hello') {
          await sock.sendMessage(from, {
            text: 'Hello! CYPHER-X is online 🔥'
          });
        }
      }
    });

    console.log('CYPHER-X is starting...');

  } catch (error) {
    reconnecting = false;
    console.log('START ERROR:', error.message);
  }
}

start();
