import type { Analytics, EventParams } from "firebase/analytics";
import type { FirebaseApp } from "firebase/app";
import { app, isFirebaseConfigured } from "./firebase";

const measurementId = process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID;

let analyticsPromise: Promise<Analytics | null> | null = null;

function canUseAnalytics(): boolean {
  return (
    typeof window !== "undefined" &&
    isFirebaseConfigured() &&
    Boolean(measurementId) &&
    app !== null
  );
}

async function createAnalytics(firebaseApp: FirebaseApp): Promise<Analytics | null> {
  const { isSupported, initializeAnalytics, getAnalytics } = await import("firebase/analytics");
  if (!(await isSupported())) return null;

  const config = {
    send_page_view: false,
    ...(process.env.NODE_ENV === "development" ? { debug_mode: true } : {}),
  };

  try {
    return initializeAnalytics(firebaseApp, { config });
  } catch (error) {
    try {
      return getAnalytics(firebaseApp);
    } catch {
      console.warn("Failed to initialize Firebase Analytics:", error);
      return null;
    }
  }
}

function getAnalyticsInstance(): Promise<Analytics | null> {
  if (!canUseAnalytics() || !app) return Promise.resolve(null);
  if (!analyticsPromise) {
    const firebaseApp = app;
    analyticsPromise = createAnalytics(firebaseApp).catch((error) => {
      console.warn("Failed to initialize Firebase Analytics:", error);
      return null;
    });
  }
  return analyticsPromise;
}

export async function logAnalyticsEvent(
  name: string,
  params?: EventParams,
): Promise<void> {
  const analytics = await getAnalyticsInstance();
  if (!analytics) return;
  const { logEvent } = await import("firebase/analytics");
  logEvent(analytics, name, params);
}
