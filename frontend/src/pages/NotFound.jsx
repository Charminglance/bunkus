import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Home, AlertTriangle } from 'lucide-react';
import { WorkspaceArtwork } from '../components/common/UI';

export default function NotFound() {
  const navigate = useNavigate();
  return (
    <main className="min-h-svh bg-mesh grid place-items-center p-4 sm:p-6">
      <div className="workspace-heading w-full max-w-3xl">
        <div className="workspace-heading-copy">
          <h1>Page not found</h1>
          <p className="workspace-heading-detail">The page you're looking for doesn't exist or you don't have access to it.</p>
          <div className="workspace-heading-actions">
            <button type="button" onClick={() => navigate('/dashboard')} className="btn-secondary">
              <Home size={16} aria-hidden="true" /> Go to Dashboard
            </button>
          </div>
        </div>
        <WorkspaceArtwork icon={AlertTriangle} />
      </div>
    </main>
  );
}
