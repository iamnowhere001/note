/** 文档图片（M67-01）：附件图片本地解析+缺失重试；外链图点击后加载（不泄露访问）；data: 等拒绝。 */
import { useState, type ReactNode } from 'react';
import { classifyImage } from '../../domain/docs/markdown.ts';
import { imagePhase } from '../../domain/docs/imageState.ts';
import { DOCS_COPY } from '../../design/docsCopy.ts';
import { useAttachmentUrl } from '../../hooks/useAttachmentUrl.ts';

function AttachmentImage({ id, alt }: { id: string; alt: string }) {
  const { url, error, blocked, load } = useAttachmentUrl(id, 'orig');
  const phase = imagePhase({ url, error, blocked });
  if (phase === 'ready' && url) {
    return <img className="docs-image-el" src={url} alt={alt} loading="lazy" decoding="async" />;
  }
  if (phase === 'error' || phase === 'blocked') {
    return (
      <button type="button" className="docs-image-placeholder" onClick={load}>
        {phase === 'error' ? DOCS_COPY.imageLoadFailed : DOCS_COPY.imageBlocked}
      </button>
    );
  }
  return (
    <span className="docs-image-placeholder" role="status">
      {DOCS_COPY.imageLoading}
    </span>
  );
}

function ExternalImage({ href, domain, alt }: { href: string; domain: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  if (!loaded) {
    return (
      <button type="button" className="docs-image-placeholder docs-image-external" onClick={() => setLoaded(true)}>
        {DOCS_COPY.imageExternal(domain)}
      </button>
    );
  }
  return (
    <img
      className="docs-image-el"
      src={href}
      alt={alt}
      title={domain}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
    />
  );
}

interface Props {
  src: string;
  alt: string;
  title?: string | null;
}

export function DocImage({ src, alt, title }: Props) {
  const info = classifyImage(src);
  let content: ReactNode;
  if (info.kind === 'attachment') content = <AttachmentImage id={info.id} alt={alt} />;
  else if (info.kind === 'external') content = <ExternalImage href={info.href} domain={info.domain} alt={alt} />;
  else
    content = (
      <span className="docs-image-placeholder" role="img" aria-label={alt || DOCS_COPY.imageRejected}>
        {alt || DOCS_COPY.imageRejected}
      </span>
    );
  if (title && title.trim().length > 0) {
    return (
      <figure className="docs-figure">
        {content}
        <figcaption>{title}</figcaption>
      </figure>
    );
  }
  return <span className="docs-image">{content}</span>;
}