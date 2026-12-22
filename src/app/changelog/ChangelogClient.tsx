'use client';

import React, { useEffect, useRef, useState } from 'react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { ChangelogData, ChangelogRelease, ReleaseItem } from '@/lib/changelog';
import { Check, ArrowUpRight, ArrowLeft, ArrowRight, Hash } from 'lucide-react';

interface Props {
  changelog: ChangelogData;
}

function FormattedText({ text }: { text: string }) {
  // Regex matches `code`, **bold**, *italic*, and [link](url)
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, index) => {
        if (!part) return null;
        if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
          return (
            <code
              key={index}
              className="px-1.5 py-0.5 text-[12px] font-mono rounded bg-black/[0.04] dark:bg-white/[0.08] text-[var(--text-primary)] font-medium"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
          return (
            <strong key={index} className="font-semibold text-[var(--text-primary)]">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
          return (
            <em key={index} className="italic text-[var(--text-secondary)]">
              {part.slice(1, -1)}
            </em>
          );
        }
        const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (linkMatch) {
          const [, label, href] = linkMatch;
          return (
            <a
              key={index}
              href={href}
              target={href.startsWith('http') ? '_blank' : undefined}
              rel={href.startsWith('http') ? 'noopener noreferrer' : undefined}
              className="text-[var(--accent)] hover:underline decoration-1 underline-offset-2 font-medium"
            >
              {label}
            </a>
          );
        }
        return <span key={index}>{part}</span>;
      })}
    </>
  );
}

function ChangelogItemView({ item }: { item: ReleaseItem }) {
  return (
    <li className="flex items-start gap-3 text-[14px] leading-6 text-[var(--text-secondary)]">
      <span className="w-1 h-1 rounded-full bg-[var(--text-tertiary)]/60 mt-[10px] shrink-0" />
      <div className="flex-1">
        {item.title ? (
          <>
            <span className="font-semibold text-[var(--text-primary)] mr-1">
              <FormattedText text={item.title} />:
            </span>{' '}
            <FormattedText text={item.description} />
          </>
        ) : (
          <FormattedText text={item.description} />
        )}
      </div>
    </li>
  );
}

function ReleaseCard({
  release,
  isLatest,
  newerRelease,
  olderRelease,
  onSelectVersion,
}: {
  release: ChangelogRelease;
  isLatest: boolean;
  newerRelease?: ChangelogRelease;
  olderRelease?: ChangelogRelease;
  onSelectVersion: (version: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/changelog#${release.version}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article id={release.version} className="release-panel scroll-mt-28">
      <header className="group flex flex-wrap items-center justify-between gap-3 pb-5 mb-6 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[26px] sm:text-[30px] font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
            <a href={`#${release.version}`}>{release.version}</a>
          </h2>
          {isLatest && (
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
              Latest
            </span>
          )}
          <button
            onClick={copyLink}
            aria-label={`Copy link to ${release.version}`}
            className={`p-1.5 rounded-md text-[var(--text-tertiary)] hover:text-[var(--accent)] transition-opacity cursor-pointer focus-visible:opacity-100 ${
              copied ? 'opacity-100 text-[var(--accent)]' : 'opacity-35 group-hover:opacity-100'
            }`}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Hash className="w-3.5 h-3.5" />}
          </button>
        </div>
        <time dateTime={release.date} className="text-[13px] tabular-nums text-[var(--text-tertiary)]">
          {release.displayDate}
        </time>
      </header>

      <div className="max-w-[65ch]">
        {release.intro && (
          <p className="text-[15px] leading-[1.7] text-[var(--text-primary)] mb-7">
            <FormattedText text={release.intro} />
          </p>
        )}
        <div className="space-y-7">
          {release.sections
            .filter((section) => section.items.length || section.paragraphs?.length)
            .map((section, index) => (
              <section key={index}>
                <h3 className="text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] mb-3">
                  {section.title}
                </h3>
                {section.paragraphs?.map((paragraph, i) => (
                  <p key={i} className="text-[14px] leading-6 text-[var(--text-secondary)] mb-3">
                    <FormattedText text={paragraph} />
                  </p>
                ))}
                {section.items.length > 0 && (
                  <ul className="space-y-2.5">
                    {section.items.map((item, i) => (
                      <ChangelogItemView key={i} item={item} />
                    ))}
                  </ul>
                )}
              </section>
            ))}
        </div>
      </div>

      <footer className="mt-9 pt-5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-4">
        <a
          href={`https://github.com/ganeshmshetty/openclip/releases/tag/${release.tag}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[12.5px] text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
        >
          Release on GitHub <ArrowUpRight className="w-3.5 h-3.5" />
        </a>

        <div className="flex items-center gap-4 text-[12.5px] tabular-nums">
          {newerRelease && (
            <button
              type="button"
              onClick={() => onSelectVersion(newerRelease.version)}
              className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{newerRelease.version}</span>
            </button>
          )}
          {olderRelease && (
            <button
              type="button"
              onClick={() => onSelectVersion(olderRelease.version)}
              className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <span>{olderRelease.version}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </footer>
    </article>
  );
}

export default function ChangelogClient({ changelog }: Props) {
  const [activeVersion, setActiveVersion] = useState(changelog.releases[0]?.version);
  const navigatorRef = useRef<HTMLElement>(null);
  const selectedIndex = Math.max(
    0,
    changelog.releases.findIndex((release) => release.version === activeVersion)
  );
  const selectedRelease = changelog.releases[selectedIndex] ?? changelog.releases[0];
  const newerRelease = selectedIndex > 0 ? changelog.releases[selectedIndex - 1] : undefined;
  const olderRelease =
    selectedIndex < changelog.releases.length - 1 ? changelog.releases[selectedIndex + 1] : undefined;

  useEffect(() => {
    const readHash = () => {
      const version = window.location.hash.slice(1);
      if (changelog.releases.some((release) => release.version === version)) setActiveVersion(version);
      else setActiveVersion(changelog.releases[0]?.version);
    };
    const frame = requestAnimationFrame(readHash);
    window.addEventListener('hashchange', readHash);
    window.addEventListener('popstate', readHash);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', readHash);
      window.removeEventListener('popstate', readHash);
    };
  }, [changelog]);

  useEffect(() => {
    navigatorRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }, [activeVersion]);

  const selectVersion = (version: string) => {
    setActiveVersion(version);
    window.history.pushState(null, '', `#${version}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-app)]">
      <Navbar />
      <main className="flex-1 max-w-5xl w-full mx-auto px-5 sm:px-8 pt-10 sm:pt-12 pb-16">
        <header className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-[var(--text-primary)] mb-1.5">
              Changelog
            </h1>
            <p className="text-[14px] leading-6 text-[var(--text-secondary)]">
              {changelog.description}
            </p>
          </div>
          <a
            href="https://github.com/ganeshmshetty/openclip/releases"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-[13px] text-[var(--text-secondary)] hover:text-[var(--accent)] inline-flex items-center gap-1 transition-colors"
          >
            All releases on GitHub <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-[164px_minmax(0,1fr)] gap-6 lg:gap-8 items-start">
          <aside className="lg:sticky lg:top-28 min-w-0">
            <h2 className="text-[11.5px] font-medium tracking-[0.01em] text-[var(--text-tertiary)] px-2.5 mb-2.5">
              Release history
            </h2>
            <nav
              ref={navigatorRef}
              aria-label="Release versions"
              className="flex lg:block gap-1.5 overflow-x-auto lg:overflow-y-auto lg:max-h-[calc(100vh-180px)] pb-2 lg:pb-0 lg:pr-2"
            >
              {changelog.releases.map((release) => {
                const isActive = selectedRelease?.version === release.version;
                return (
                  <a
                    key={release.version}
                    href={`#${release.version}`}
                    onClick={(event) => {
                      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                      event.preventDefault();
                      selectVersion(release.version);
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    aria-controls="release-content"
                    className={`shrink-0 flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg lg:mb-0.5 text-[13px] whitespace-nowrap tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2 ${
                      isActive
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{release.version}</span>
                    <span
                      className={`hidden lg:inline text-[11px] font-normal ${
                        isActive ? 'opacity-75' : 'text-[var(--text-tertiary)]'
                      }`}
                    >
                      {release.date.slice(5)}
                    </span>
                  </a>
                );
              })}
            </nav>
          </aside>

          <div
            id="release-content"
            className="min-w-0 rounded-2xl bg-[var(--bg-surface)] p-6 sm:p-9 border border-[var(--border-subtle)] shadow-[var(--shadow-sm)]"
          >
            {!selectedRelease && (
              <p className="text-[var(--text-secondary)]">
                Release notes are temporarily unavailable.{' '}
                <a
                  href="https://github.com/ganeshmshetty/openclip/releases"
                  className="text-[var(--accent)]"
                >
                  View releases on GitHub.
                </a>
              </p>
            )}
            {selectedRelease && (
              <ReleaseCard
                key={selectedRelease.version}
                release={selectedRelease}
                isLatest={selectedRelease.version === changelog.releases[0]?.version}
                newerRelease={newerRelease}
                olderRelease={olderRelease}
                onSelectVersion={selectVersion}
              />
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
