import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import type { FeedSection, Post } from '../../api/types';
import { BladeHero, selectHeroPosts } from './BladeHero';

afterEach(() => cleanup());

function post(id: string, title: string, score = 3, createdAt = '2026-06-15T12:00:00Z'): Post {
  return {
    id,
    authorUserId: 'u1',
    authorDisplayName: 'Ada',
    title,
    body: 'Deck copy for the feature card',
    linkUrl: null,
    previewTitle: null,
    previewDescription: null,
    previewImageUrl: null,
    previewSiteName: null,
    upvotes: 4,
    downvotes: 1,
    score,
    commentCount: 0,
    myVote: 0,
    createdAt,
    updatedAt: createdAt,
  };
}

describe('selectHeroPosts', () => {
  it('features the newest post and the highest scores, at most four', () => {
    const sections: FeedSection[] = [
      {
        kind: 'top',
        posts: [
          post('high', 'Highest', 20, '2026-06-10T12:00:00Z'),
          post('mid', 'Middle', 8, '2026-06-12T12:00:00Z'),
          post('low', 'Low', 2, '2026-06-13T12:00:00Z'),
          post('fourth', 'Fourth', 1, '2026-06-14T12:00:00Z'),
          post('newest', 'Newest', 0, '2026-06-15T12:00:00Z'),
          post('skipped', 'Skipped', 0, '2026-06-11T12:00:00Z'),
        ],
      },
      { kind: 'older', label: 'Earlier', posts: [post('archive', 'Archive', 99, '2026-01-01T12:00:00Z')] },
    ];
    expect(selectHeroPosts(sections).map((item) => item.id)).toEqual(['newest', 'high', 'mid', 'low']);
  });
});

describe('BladeHero', () => {
  it('features the first top story and moves to the next card', () => {
    render(
      <MemoryRouter>
        <BladeHero posts={[post('a', 'Lead story'), post('b', 'Second story')]} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: 'Lead story' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', { name: 'Lead story' }).querySelector('.blade-card__timer-fill')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next story' }));

    expect(screen.getByRole('button', { name: 'Second story' })).toHaveAttribute('aria-current', 'true');
  });

  it('renders a linked preview image across the hero', () => {
    const lead = post('a', 'Lead story');
    lead.previewImageUrl = 'https://cdn.example/hero.jpg';
    const { container } = render(
      <MemoryRouter>
        <BladeHero posts={[lead]} />
      </MemoryRouter>,
    );
    const image = container.querySelector('.blade-card__image');
    expect(image).toHaveAttribute('src', 'https://cdn.example/hero.jpg');
    expect(image?.closest('.blade-card')).toHaveClass('blade-card--has-image');
  });
});
