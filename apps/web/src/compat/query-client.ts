import { QueryClient } from "@tanstack/react-query";

// One QueryClient for the browser session (same defaults as the original router setup).
export const queryClient = new QueryClient();
