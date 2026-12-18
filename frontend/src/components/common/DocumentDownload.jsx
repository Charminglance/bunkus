import React, { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import { studentAPI } from '../../api';

export default function DocumentDownload({ file }) {
  const [downloading, setDownloading] = useState(false);

  async function download() {
    setDownloading(true);
    try {
      const { data } = await studentAPI.downloadDoc(file._id);
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.original_name || 'document';
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('Failed to download document');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <button type="button" onClick={download} disabled={downloading}
      className="flex w-full items-center gap-2.5 rounded-xl bg-slate-50 p-3 text-left hover:bg-slate-100 disabled:opacity-60">
      <FileText size={16} className="shrink-0 text-primary-600" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold capitalize text-slate-700">{file.doc_type?.replaceAll('_', ' ')}</span>
        <span className="block truncate text-xs text-slate-500">{file.original_name || 'Document'}</span>
      </span>
      <span className="sr-only">{downloading ? 'Downloading' : 'Download'}</span>
      <Download size={16} className="shrink-0 text-slate-600" aria-hidden="true" />
    </button>
  );
}
