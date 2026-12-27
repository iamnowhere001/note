const root = document.documentElement;
root.classList.add('js');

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

type ChapterEntry = { id: string; link: HTMLElement; el: HTMLElement };

const desktopQuery = window.matchMedia('(min-width: 1024px)');
const paperStage = document.querySelector<HTMLElement>('.loop-paper .paper-stage');
const panels = Array.from(document.querySelectorAll<HTMLElement>('.loop-paper .paper-panel'));
const chapterLinks = Array.from(document.querySelectorAll<HTMLElement>('.index-link[data-chapter]'));
const chapterEntries: ChapterEntry[] = [];

for (const link of chapterLinks) {
  const id = link.dataset.chapter;
  const el = id ? document.getElementById(id) : null;
  if (id && el) chapterEntries.push({ id, link, el });
}

let activeChapterId = '';
let paperFrame = 0;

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