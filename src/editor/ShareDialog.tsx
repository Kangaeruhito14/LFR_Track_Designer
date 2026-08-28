/**
 * ShareDialog — Share project via link, email, or publish to community
 */
import React, { useState, useEffect } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectName: string;
}

export default function ShareDialog({ open, onClose, projectId, projectName }: Props) {
  const [tab, setTab] = useState<'link' | 'publish'>('link');
  const [copied, setCopied] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(false);
  const [publishTitle, setPublishTitle] = useState('');
  const [publishDesc, setPublishDesc] = useState('');
  const [publishTags, setPublishTags] = useState('');

  useEffect(() => {
    if (open) {
      setPublishTitle(projectName);
      setCopied(false);
      setPublished(false);
    }
  }, [open, projectName]);

  if (!open) return null;

  const shareUrl = `${window.location.origin}/app/editor/${projectId}`;

  async function copyLink() {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function publishToCommunity() {
    setPublishing(true);
    try {
      const { createClient } = await import('@supabase/supabase-js');
      const supabase = createClient(
        (import.meta as any).env?.PUBLIC_SUPABASE_URL || '',
        (import.meta as any).env?.PUBLIC_SUPABASE_ANON_KEY || ''
      );
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const resp = await fetch('/api/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          action: 'publish',
          projectId,
          title: publishTitle,
          description: publishDesc,
          tags: publishTags.split(',').map(t => t.trim()).filter(Boolean),
        }),
      });

      if (resp.ok) setPublished(true);
    } catch { /* silent */ }
    setPublishing(false);
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-white/50 dark:bg-black/60 backdrop-blur-sm transition-colors" />
      <div
        className="relative w-full max-w-md bg-white dark:bg-[#0A0F1C] border border-gray-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden transition-colors"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-white/5">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Share Project</h3>
            <p className="text-[10px] text-gray-500 dark:text-gray-500 mt-1">Manage who has access to {projectName}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/5 transition-colors">✕</button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-200 dark:border-white/5">
          {(['link', 'publish'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 px-4 py-2.5 text-xs font-medium transition-all ${
                tab === t ? 'text-emerald-500 border-b-2 border-emerald-500' : 'text-gray-500 hover:text-gray-900 dark:hover:text-gray-300'
              }`}
            >
              {t === 'link' ? '🔗 Share Link' : '🌍 Publish to Community'}
            </button>
          ))}
        </div>

        <div className="p-5">
          {tab === 'link' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-medium text-gray-500 uppercase mb-1.5">Project Link</label>
                <div className="flex gap-2">
                  <input
                    type="text" readOnly value={shareUrl}
                    className="flex-1 px-3 py-2 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white text-xs font-mono outline-none"
                  />
                  <button
                    onClick={copyLink}
                    className={`px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                      copied ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-white/10 hover:bg-gray-200 dark:hover:bg-white/10'
                    }`}
                  >
                    {copied ? '✓ Copied' : 'Copy'}
                  </button>
                </div>
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-500 mt-2 leading-relaxed">Anyone with this link can view the project if it's set to public.</p>
            </div>
          )}

          {tab === 'publish' && !published && (
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-medium text-gray-500 uppercase mb-1.5">Title</label>
                <input
                  type="text" value={publishTitle} onChange={e => setPublishTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white text-xs outline-none focus:border-emerald-500/30"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-gray-500 uppercase mb-1.5">Description</label>
                <textarea
                  value={publishDesc} onChange={e => setPublishDesc(e.target.value)} rows={3}
                  className="w-full px-3 py-2 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white text-xs outline-none focus:border-emerald-500/30 resize-none"
                  placeholder="Describe your track design..."
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-gray-500 uppercase mb-1.5">Tags (comma-separated)</label>
                <input
                  type="text" value={publishTags} onChange={e => setPublishTags(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white text-xs outline-none focus:border-emerald-500/30"
                  placeholder="lfr, competition, advanced"
                />
              </div>
              <button
                onClick={publishToCommunity} disabled={publishing || !publishTitle}
                className="w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-gray-900 dark:text-white text-xs font-semibold shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-50"
              >
                {publishing ? 'Publishing...' : '🌍 Publish to Community'}
              </button>
            </div>
          )}

          {tab === 'publish' && published && (
            <div className="text-center py-6">
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-emerald-500/10 flex items-center justify-center">
                <span className="text-2xl">🎉</span>
              </div>
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white mb-1">Published!</h3>
              <p className="text-xs text-gray-600 dark:text-gray-400">Your track is now visible in the community gallery.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
