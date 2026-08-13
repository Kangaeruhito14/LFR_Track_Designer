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
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        className="relative w-full max-w-md bg-[#0A0F1C] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
          <h2 className="text-sm font-semibold text-white">Share "{projectName}"</h2>
          <button onClick={onClose} className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-500 hover:text-white hover:bg-white/5 transition-all">✕</button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-white/5">
          {(['link', 'publish'] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 px-4 py-2.5 text-xs font-medium transition-all ${
                tab === t ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-gray-500 hover:text-gray-300'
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
                    className="flex-1 px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-xs font-mono outline-none"
                  />
                  <button
                    onClick={copyLink}
                    className={`px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                      copied ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-white/5 text-gray-300 border border-white/10 hover:bg-white/10'
                    }`}
                  >
                    {copied ? '✓ Copied' : 'Copy'}
                  </button>
                </div>
              </div>
              <p className="text-[10px] text-gray-600">Anyone with this link can view the project if it's set to public.</p>
            </div>
          )}

          {tab === 'publish' && !published && (
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-medium text-gray-500 uppercase mb-1.5">Title</label>
                <input
                  type="text" value={publishTitle} onChange={e => setPublishTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-xs outline-none focus:border-emerald-500/30"
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-gray-500 uppercase mb-1.5">Description</label>
                <textarea
                  value={publishDesc} onChange={e => setPublishDesc(e.target.value)} rows={3}
                  className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-xs outline-none focus:border-emerald-500/30 resize-none"
                  placeholder="Describe your track design..."
                />
              </div>
              <div>
                <label className="block text-[10px] font-medium text-gray-500 uppercase mb-1.5">Tags (comma-separated)</label>
                <input
                  type="text" value={publishTags} onChange={e => setPublishTags(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-xs outline-none focus:border-emerald-500/30"
                  placeholder="lfr, competition, advanced"
                />
              </div>
              <button
                onClick={publishToCommunity} disabled={publishing || !publishTitle}
                className="w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-white text-xs font-semibold shadow-lg shadow-emerald-500/20 transition-all disabled:opacity-50"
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
              <h3 className="text-sm font-semibold text-white mb-1">Published!</h3>
              <p className="text-xs text-gray-400">Your track is now visible in the community gallery.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
