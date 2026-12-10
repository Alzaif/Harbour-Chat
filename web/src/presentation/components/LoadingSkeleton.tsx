export function LoadingSkeleton({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="board-skeleton" role="status" aria-label={label}>
      <span className="board-skeleton__bar" />
      <span className="board-skeleton__bar board-skeleton__bar--short" />
      <span className="board-skeleton__bar" />
    </div>
  );
}
