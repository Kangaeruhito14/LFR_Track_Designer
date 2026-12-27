/** Shows SVG text as a picture. Inside an image element it cannot run anything or load anything. */
import { memo, useEffect, useRef, useState } from 'react';

function useAddress(svg: string | null): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!svg) {
      setUrl(undefined);
      return;
    }
    const made = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [svg]);
  return url;
}

export const Picture = memo(function Picture({ svg, alt, ratio }: { svg: string; alt: string; ratio: number }) {
  const url = useAddress(svg || null);
  return <span className="picture" style={{ aspectRatio: String(ratio) }}>{url ? <img src={url} alt={alt} draggable={false} /> : null}</span>;
});

/** Draws its picture only when it comes into view. For long lists of heavy pictures. */
export function LatePicture({ make, alt, ratio }: { make: () => string; alt: string; ratio: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: '400px' });
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => { if (near) setSvg(make()); }, [near, make]);
  const url = useAddress(svg);
  return <span ref={ref} className="picture" style={{ aspectRatio: String(ratio) }}>{url && <img src={url} alt={alt} draggable={false} />}</span>;
}
