export default function Loading() {
  return (
    <div className="fixed inset-0 z-50 flex min-h-screen flex-col items-center justify-center bg-white">
      {/* Logo */}
      <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-600 text-3xl font-bold text-white shadow-lg">
        C
      </div>

      {/* Brand */}
      <h1 className="mb-8 text-2xl font-bold text-gray-900">Car Rental</h1>

      {/* Spinner */}
      <div className="h-12 w-12 animate-spin rounded-full border-4 border-gray-200 border-t-blue-600" />

      {/* Loading text */}
      <p className="mt-6 animate-pulse text-sm font-medium text-gray-600">
        Loading your experience...
      </p>

      {/* Progress bar */}
      <div className="mt-6 h-1 w-48 overflow-hidden rounded-full bg-gray-200">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-blue-600" />
      </div>

      <p className="mt-4 text-xs text-gray-400">Please wait while we prepare everything.</p>
    </div>
  );
}
