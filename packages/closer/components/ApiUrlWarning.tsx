const ApiUrlWarning = () => {
  // Literal reads, so Next inlines them at build time.
  const missing = [
    !process.env.NEXT_PUBLIC_API_URL && 'NEXT_PUBLIC_API_URL',
    !process.env.NEXT_PUBLIC_TRPC_URL && 'NEXT_PUBLIC_TRPC_URL',
  ].filter(Boolean);
  if (missing.length === 0) return null;

  return (
    <div
      className="bg-amber-100 border-b border-amber-300 px-4 py-2 text-center text-sm text-amber-900"
      role="alert"
    >
      {missing.join(' and ')} {missing.length > 1 ? 'are' : 'is'} not set. API
      requests may fail. Set it in your environment to connect to the backend.
    </div>
  );
};

export default ApiUrlWarning;
