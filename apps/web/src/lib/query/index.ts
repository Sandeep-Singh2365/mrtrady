// The app's data cache (replaces @tanstack/react-query). See client.ts for the behaviour it guarantees.
export { QueryClient, type Query, type QueryFilters, type InvalidateFilters, type QueryFunctionContext } from "./client";
export { QueryClientProvider, useQuery, useQueryClient, type UseQueryOptions, type UseQueryResult } from "./react";
export { hashKey, partialMatchKey, replaceEqualDeep, type QueryKey } from "./keys";
