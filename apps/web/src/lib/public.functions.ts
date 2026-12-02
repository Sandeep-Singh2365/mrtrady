// Client stubs. The implementation runs in the API: apps/api/src/app/lib/public.functions.ts
// (served at /api/fn/public.<name>). Regenerate with: node scripts/port-web.mjs
import { serverFn } from "@/compat/server-fn";
import type * as impl from "./fn-types/public.functions";

export const getPublicQuote = serverFn<typeof impl.getPublicQuote>("public.getPublicQuote", "GET");
export const askQuoteQuestion = serverFn<typeof impl.askQuoteQuestion>("public.askQuoteQuestion", "POST");
export const respondToQuote = serverFn<typeof impl.respondToQuote>("public.respondToQuote", "POST");
export const getPortal = serverFn<typeof impl.getPortal>("public.getPortal", "GET");
export const getFeedbackJob = serverFn<typeof impl.getFeedbackJob>("public.getFeedbackJob", "GET");
export const submitFeedback = serverFn<typeof impl.submitFeedback>("public.submitFeedback", "POST");
export const getBookingPage = serverFn<typeof impl.getBookingPage>("public.getBookingPage", "GET");
export const submitBooking = serverFn<typeof impl.submitBooking>("public.submitBooking", "POST");
export const getTracking = serverFn<typeof impl.getTracking>("public.getTracking", "GET");
