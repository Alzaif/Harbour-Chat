import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { FeedSection, Post } from '../../api/types';

export const HERO_LIMIT = 4;
export const HERO_DWELL_MS = 6000;

function byNewest(a: Post, b: Post): number {
  const time = Date.parse(b.createdAt) - Date.parse(a.createdAt);
  if (time !== 0 && !Number.isNaN(time)) return time;
  return b.score - a.score;
}

function byScore(a: Post, b: Post): number {
  if (b.score !== a.score) return b.score - a.score;
  return byNewest(a, b);
}

/** Newest story first, then the highest scores, capped at {@link HERO_LIMIT}. */
export function selectHeroPosts(sections: FeedSection[]): Post[] {
  const top = sections.find((section) => section.kind === 'top')?.posts ?? [];
  const source = top.length > 0 ? top : sections.flatMap((section) => section.posts);
  if (source.length === 0) return [];

  const newest = [...source].sort(byNewest)[0];
  const ranked = [...source].sort(byScore);
  const picked: Post[] = [];
  const seen = new Set<string>();
  for (const post of [newest, ...ranked]) {
    if (seen.has(post.id)) continue;
    seen.add(post.id);
    picked.push(post);
    if (picked.length === HERO_LIMIT) break;
  }
  return picked;
}

function headline(post: Post): string {
  if (post.title?.trim()) return post.title.trim();
  const body = post.body.trim();
  if (body.length <= 90) return body;
  return `${body.slice(0, 89)}…`;
}

function excerpt(post: Post): string | null {
  if (!post.title?.trim()) return null;
  const body = post.body.trim();
  if (!body) return null;
  if (body.length <= 110) return body;
  return `${body.slice(0, 109)}…`;
}

export function BladeHero({ posts }: { posts: Post[] }) {
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [autoplay, setAutoplay] = useState(posts.length > 1);
  const count = posts.length;

  useEffect(() => {
    if (count < 2 || typeof window.matchMedia !== 'function') {
      setAutoplay(count > 1);
      return;
    }
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setAutoplay(!media.matches);
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [count]);

  if (count === 0) return null;

  const active = index % count;
  const post = posts[active];
  const image = post?.previewImageUrl?.trim() || null;

  const go = (delta: number) => {
    setIndex((current) => (current + delta + count) % count);
  };

  if (!post) return null;

  return (
    <section
      className="blade-hero"
      aria-roledescription="carousel"
      aria-label="Top stories"
      style={{ ['--blade-dwell' as string]: `${HERO_DWELL_MS}ms` }}
    >
      <div className="blade-hero__stage">
        <button
          type="button"
          className={`blade-card blade-card--active${image ? ' blade-card--has-image' : ''}`}
          aria-current="true"
          aria-label={headline(post)}
          onClick={() => navigate(`/feed/${post.id}`)}
        >
          {image && <img className="blade-card__image" src={image} alt="" />}
          <span className="blade-card__copy">
            <span className="blade-card__kicker">
              {post.previewSiteName ?? 'Top'}
              <span className="blade-card__score">{post.score}</span>
            </span>
            <span className="blade-card__title">{headline(post)}</span>
            {excerpt(post) && <span className="blade-card__excerpt">{excerpt(post)}</span>}
            <span className="blade-card__byline">
              {post.authorDisplayName ?? post.authorUserId}
            </span>
          </span>
          <span className="blade-card__timer" aria-hidden="true">
            {autoplay && (
              <span
                key={active}
                className="blade-card__timer-fill"
                onAnimationEnd={() => go(1)}
              />
            )}
          </span>
        </button>
      </div>
      {count > 1 && (
        <div className="blade-hero__controls">
          <button type="button" onClick={() => go(-1)} aria-label="Previous story">
            ‹
          </button>
          <span>
            {active + 1} / {count}
          </span>
          <button type="button" onClick={() => go(1)} aria-label="Next story">
            ›
          </button>
        </div>
      )}
    </section>
  );
}
