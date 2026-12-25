"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="wrap flex min-h-[70vh] flex-col justify-center py-16">
      <h1 className="text-4xl font-bold sm:text-6xl">Something went wrong on our side.</h1>
      <p className="mt-4 max-w-md text-lg text-muted-deep">Your shipments and payments are not affected. Try loading the page again.</p>
      <button type="button" onClick={reset} className="btn btn-ink mt-8 self-start">Try again</button>
    </main>
  );
}
