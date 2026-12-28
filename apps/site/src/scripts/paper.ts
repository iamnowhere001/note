const root = document.documentElement;
root.classList.add('js');

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');

const header = document.querySelector<HTMLElement>('[data-header]');
const mobileNav = document.querySelector<HTMLDetailsElement>('.mobile-nav');

const updateHeader = (): void => {
  if (!header) return;
  const menuOpen = mobileNav?.open === true;
  header.classList.toggle('is-scrolled', window.scrollY > 48 || menuOpen);
};

updateHeader();
window.addEventListener('scroll', updateHeader, { passive: true });

if (mobileNav) {
  const summary = mobileNav.querySelector<HTMLElement>('summary');

  mobileNav.addEventListener('toggle', () => {
    updateHeader();
    if (!mobileNav.open) return;
    const first = mobileNav.querySelector<HTMLElement>('.mobile-panel a, .mobile-panel button');
    first?.focus();
  });

  mobileNav.addEventListener('click', (event: MouseEvent) => {
    const target = event.target;
    if (target instanceof Element && target.closest('a')) mobileNav.open = false;
  });

  document.addEventListener('pointerdown', (event: PointerEvent) => {
    if (!mobileNav.open) return;
    const target = event.target;
    if (target instanceof Node && !mobileNav.contains(target)) mobileNav.open = false;
  });

  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (!mobileNav.open) return;
    if (event.key === 'Escape') {
      mobileNav.open = false;
      summary?.focus();
      return;
    }
    if (event.key !== 'Tab') return;

    const items = Array.from(
      mobileNav.querySelectorAll<HTMLElement>('.mobile-panel a, .mobile-panel button'),
    );
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}

type NavScrollTarget = { el: HTMLElement; href: string | null };

const navTargetDefs: Array<{ selector: string; href: string | null }> = [
  { selector: '#chapter-capture', href: '#chapter-capture' },
  { selector: '#chapter-find', href: '#chapter-capture' },
  { selector: '#chapter-look', href: '#chapter-look' },
  { selector: '#chapter-write', href: '#chapter-write' },
  { selector: '#thinking-tools', href: '#thinking-tools' },
  { selector: '#trust', href: '#trust' },
  { selector: '#start', href: null },
  { selector: '#updates', href: '#updates' },
];
const navScrollTargets: NavScrollTarget[] = [];
for (const def of navTargetDefs) {
  const el = document.querySelector<HTMLElement>(def.selector);
  if (el) navScrollTargets.push({ el, href: def.href });
}
const navLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.nav-link[href^="#"]'));
let activeNavHref = '';

const updateNavCurrent = (): void => {
  const marker = window.innerHeight * 0.34;
  let href: string | null = null;
  for (const target of navScrollTargets) {
    if (target.el.getBoundingClientRect().top <= marker) href = target.href;
  }
  const next = href ?? '';
  if (next === activeNavHref) return;
  activeNavHref = next;
  for (const link of navLinks) {
    const on = next !== '' && link.getAttribute('href') === next;
    link.classList.toggle('is-current', on);
    if (on) {
      link.setAttribute('aria-current', 'location');
    } else {
      link.removeAttribute('aria-current');
    }
  }
};

let navFrame = 0;
const onNavScroll = (): void => {
  if (navFrame) return;
  navFrame = window.requestAnimationFrame(() => {
    navFrame = 0;
    updateNavCurrent();
  });
};

updateNavCurrent();
window.addEventListener('scroll', onNavScroll, { passive: true });
window.addEventListener('resize', updateNavCurrent);

type ChapterEntry = { id: string; link: HTMLElement; el: HTMLElement };

const desktopQuery = window.matchMedia('(min-width: 1024px)');
const paperStage = document.querySelector<HTMLElement>('.loop-paper .paper-stage');
const panels = Array.from(document.querySelectorAll<HTMLElement>('.loop-paper .paper-panel'));
const chapterLinks = Array.from(document.querySelectorAll<HTMLElement>('.index-link[data-chapter]'));
const indexList = document.querySelector<HTMLElement>('.index-list');
const chapterEntries: ChapterEntry[] = [];

for (const link of chapterLinks) {
  const id = link.dataset.chapter;
  const el = id ? document.getElementById(id) : null;
  if (id && el) chapterEntries.push({ id, link, el });
}

let activeChapterId = '';
let paperFrame = 0;

const positionIndexMarker = (id: string): void => {
  if (!indexList) return;
  const entry = chapterEntries.find((item) => item.id === id);
  if (!entry) return;
  const size = Math.max(12, Math.min(20, entry.link.offsetHeight - 24));
  const center = entry.link.offsetTop + entry.link.offsetHeight / 2;
  indexList.style.setProperty('--marker-y', `${center}px`);
  indexList.style.setProperty('--marker-h', `${size}px`);
  indexList.classList.add('has-marker');
};

const setActiveChapter = (id: string): void => {
  if (!id || id === activeChapterId) return;
  activeChapterId = id;

  for (const entry of chapterEntries) {
    const on = entry.id === id;
    entry.link.classList.toggle('is-active', on);
    if (on) {
      entry.link.setAttribute('aria-current', 'location');
    } else {
      entry.link.removeAttribute('aria-current');
    }
  }

  for (const panel of panels) {
    const on = panel.dataset.panel === id;
    panel.classList.toggle('is-active', on);
    if (on) {
      panel.removeAttribute('aria-hidden');
    } else {
      panel.setAttribute('aria-hidden', 'true');
    }
  }

  positionIndexMarker(id);
};

const updateActiveChapter = (): void => {
  const marker = window.innerHeight * 0.44;
  let current = chapterEntries[0]?.id ?? '';
  for (const entry of chapterEntries) {
    if (entry.el.getBoundingClientRect().top <= marker) current = entry.id;
  }
  setActiveChapter(current);
};

const onPaperScroll = (): void => {
  if (paperFrame) return;
  paperFrame = window.requestAnimationFrame(() => {
    paperFrame = 0;
    updateActiveChapter();
  });
};

const enablePaperSwitching = (): void => {
  if (!paperStage || panels.length === 0 || chapterEntries.length === 0) return;
  activeChapterId = '';
  root.classList.add('paper-ready');
  updateActiveChapter();
  window.addEventListener('scroll', onPaperScroll, { passive: true });
  window.addEventListener('resize', updateActiveChapter);
};

const disablePaperSwitching = (): void => {
  root.classList.remove('paper-ready');
  window.removeEventListener('scroll', onPaperScroll);
  window.removeEventListener('resize', updateActiveChapter);
  activeChapterId = '';
  for (const panel of panels) {
    panel.classList.remove('is-active');
    panel.removeAttribute('aria-hidden');
  }
  for (const entry of chapterEntries) {
    entry.link.classList.remove('is-active');
    entry.link.removeAttribute('aria-current');
  }
  if (indexList) {
    indexList.classList.remove('has-marker');
    indexList.style.removeProperty('--marker-y');
    indexList.style.removeProperty('--marker-h');
  }
};

const applyPaperBreakpoint = (): void => {
  if (desktopQuery.matches) {
    enablePaperSwitching();
  } else {
    disablePaperSwitching();
  }
};

applyPaperBreakpoint();
desktopQuery.addEventListener('change', applyPaperBreakpoint);

const heroVisual = document.querySelector<HTMLElement>('.hero-visual');
if (heroVisual) {
  let bounds: DOMRect | null = null;
  let tiltFrame = 0;
  let pointerX = 0;
  let pointerY = 0;

  const canTilt = (): boolean => finePointerQuery.matches && !reducedMotionQuery.matches;

  const resetTilt = (): void => {
    if (tiltFrame) {
      window.cancelAnimationFrame(tiltFrame);
      tiltFrame = 0;
    }
    bounds = null;
    heroVisual.classList.remove('is-tilting');
    for (const name of ['--tilt-x', '--tilt-y', '--tilt-r', '--stamp-x', '--stamp-y']) {
      heroVisual.style.removeProperty(name);
    }
  };

  const applyTilt = (): void => {
    tiltFrame = 0;
    if (!bounds) return;
    const rawX = (pointerX - (bounds.left + bounds.width / 2)) / (bounds.width / 2);
    const rawY = (pointerY - (bounds.top + bounds.height / 2)) / (bounds.height / 2);
    const nx = Math.max(-1, Math.min(1, rawX));
    const ny = Math.max(-1, Math.min(1, rawY));
    heroVisual.style.setProperty('--tilt-x', `${(nx * 3).toFixed(2)}px`);
    heroVisual.style.setProperty('--tilt-y', `${(ny * 2.4).toFixed(2)}px`);
    heroVisual.style.setProperty('--tilt-r', `${(nx * 1.05).toFixed(2)}deg`);
    heroVisual.style.setProperty('--stamp-x', `${(nx * -4).toFixed(2)}px`);
    heroVisual.style.setProperty('--stamp-y', `${(ny * -3).toFixed(2)}px`);
  };

  heroVisual.addEventListener('pointerenter', (event: PointerEvent) => {
    if (!canTilt() || event.pointerType === 'touch') return;
    bounds = heroVisual.getBoundingClientRect();
    heroVisual.classList.add('is-tilting');
  });

  heroVisual.addEventListener('pointermove', (event: PointerEvent) => {
    if (!bounds || !canTilt()) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!tiltFrame) tiltFrame = window.requestAnimationFrame(applyTilt);
  });

  heroVisual.addEventListener('pointerleave', resetTilt);
  heroVisual.addEventListener('pointercancel', resetTilt);
  window.addEventListener('blur', resetTilt);
  reducedMotionQuery.addEventListener('change', () => {
    if (reducedMotionQuery.matches) resetTilt();
  });
  finePointerQuery.addEventListener('change', () => {
    if (!finePointerQuery.matches) resetTilt();
  });
}

type RevealItem = { el: HTMLElement; delay: number };
const revealItems: RevealItem[] = [];
const addReveal = (el: Element | null, delay: number): void => {
  if (el instanceof HTMLElement) revealItems.push({ el, delay });
};
const addRevealGroup = (selector: string, step: number, maxStep = 2): void => {
  document.querySelectorAll<HTMLElement>(selector).forEach((el, index) => {
    addReveal(el, Math.min(index, maxStep) * step);
  });
};

addRevealGroup('.stance-title, .stance-sub, .stance-note', 60, 2);
for (const chapter of document.querySelectorAll<HTMLElement>('.chapter')) {
  addReveal(chapter.querySelector('.chapter-copy'), 0);
  addReveal(chapter.querySelector('.chapter-shot'), 60);
}
addReveal(document.querySelector('.book-copy'), 0);
addReveal(document.querySelector('.book-sheet'), 80);
addRevealGroup('.trust-title, .trust-lead, .trust-grid', 55, 2);
addRevealGroup('.audiences .eyebrow, .audiences-title, .audience-col', 65, 2);
addRevealGroup('.start-head, .start-row, .start-footnote', 55, 2);
addRevealGroup('.updates-col, .faq-col', 85, 1);

if (revealItems.length > 0 && 'IntersectionObserver' in window && !reducedMotionQuery.matches) {
  for (const { el, delay } of revealItems) {
    el.setAttribute('data-reveal', '');
    if (delay > 0) el.style.setProperty('--reveal-delay', `${delay}ms`);
  }
  root.classList.add('reveal-ready');
  const revealObserver = new IntersectionObserver(
    (entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-inview');
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
  );
  for (const { el } of revealItems) revealObserver.observe(el);
  reducedMotionQuery.addEventListener('change', () => {
    if (!reducedMotionQuery.matches) return;
    for (const { el } of revealItems) el.classList.add('is-inview');
  });
}

const diagram = document.querySelector<HTMLElement>('.trust-diagram');
if (diagram) {
  const revealDiagram = (): void => diagram.classList.add('is-visible');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            revealDiagram();
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.25, rootMargin: '0px 0px -6% 0px' },
    );
    observer.observe(diagram);
  } else {
    revealDiagram();
  }
}