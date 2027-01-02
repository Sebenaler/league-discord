export function PageTitle({ children, note }: { children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="wide text-4xl sm:text-5xl">{children}</h1>
      {note && <p className="mt-3 max-w-xl text-muted">{note}</p>}
    </div>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-4 text-xl font-bold">{children}</h2>;
}

// For pages with nothing to show.
export const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-2xl glass p-6 text-muted">{children}</p>
);

export const buttonClass = "inline-grid min-h-11 cursor-pointer place-items-center rounded-full bg-bill px-6 font-semibold text-on-bill transition-[filter] hover:brightness-95";
export const linkClass = "font-semibold underline decoration-line decoration-2 underline-offset-4 hover:decoration-foreground";
