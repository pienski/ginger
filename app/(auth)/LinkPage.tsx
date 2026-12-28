export function LinkPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-12 space-y-6">
      <h1 className="text-center text-3xl font-bold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

export function InvalidLink() {
  return (
    <LinkPage title="This link doesn't work">
      <p className="text-center text-gray-600 dark:text-gray-400">
        It may have expired or been used already. Ask Marcin for a new one.
      </p>
    </LinkPage>
  );
}
