import { useSyncExternalStore } from 'react';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { getInstallPrompt, installBunkus, subscribeToInstallPrompt } from '../../pwa';

export default function InstallAppButton({ className }) {
  const canInstall = useSyncExternalStore(subscribeToInstallPrompt, getInstallPrompt);
  if (!canInstall) return null;

  return (
    <button type="button" className={className} onClick={() => {
      installBunkus().catch(() => toast.error('Open the browser menu to install Bunkus.'));
    }}>
      <Download size={16} aria-hidden="true" /> Install Bunkus
    </button>
  );
}
