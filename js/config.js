// Adresse des Servers (Cloudflare Worker).
// Lokal beim Testen läuft er auf Port 8787, online auf workers.dev.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
export const API_URL = LOCAL ? 'http://127.0.0.1:8787' : 'https://lernapp-server.lernapp-server.workers.dev';
