let installPrompt = null;
const listeners = new Set();

function setInstallPrompt(event) {
  installPrompt = event;
  listeners.forEach(listener => listener());
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  setInstallPrompt(event);
});

window.addEventListener('appinstalled', () => setInstallPrompt(null));

export function subscribeToInstallPrompt(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getInstallPrompt() {
  return installPrompt;
}

export async function installBunkus() {
  if (!installPrompt) return;
  const event = installPrompt;
  setInstallPrompt(null);
  await event.prompt();
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(error => {
    console.warn('Bunkus offline support could not start.', error);
  });
}
