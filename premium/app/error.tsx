"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="wrap py-24">
      <h2>We couldn't load this page.</h2>
      <button className="btn" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
