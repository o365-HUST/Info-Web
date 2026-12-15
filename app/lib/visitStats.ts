import {
  addDoc,
  collection,
  getDocs,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { db, isFirebaseConfigured } from "./firebase";

const VISITOR_KEY = "o365_visitor_id";
const VISIT_COLLECTION = "analytics_visits";
const VISITOR_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type VisitRecord = {
  path: string;
  visitorId: string;
  day: string;
};

export type VisitDayPoint = {
  day: string;
  label: string;
  views: number;
};

export type VisitPageStat = {
  path: string;
  views: number;
};

export type VisitStats = {
  views7: number;
  views28: number;
  visitors7: number;
  returningRate: number | null;
  series: VisitDayPoint[];
  topPages: VisitPageStat[];
};

export function dayString(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function shiftDay(day: string, delta: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, date));
  utc.setUTCDate(utc.getUTCDate() + delta);
  const yyyy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(utc.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getVisitorId(): string {
  const existing = localStorage.getItem(VISITOR_KEY);
  if (existing && VISITOR_ID_PATTERN.test(existing)) return existing;
  const id = crypto.randomUUID();
  localStorage.setItem(VISITOR_KEY, id);
  return id;
}

export function isTrackablePath(path: string): boolean {
  return path.startsWith("/") && !path.startsWith("/admin") && !path.includes("?") && !path.includes("#");
}

export async function recordVisit(path: string): Promise<void> {
  if (typeof window === "undefined" || !isFirebaseConfigured() || !db) return;
  if (!isTrackablePath(path)) return;

  try {
    await addDoc(collection(db, VISIT_COLLECTION), {
      path: path.slice(0, 180),
      visitorId: getVisitorId(),
      day: dayString(new Date()),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn("Failed to record page visit:", error);
  }
}

export function aggregateVisits(visits: VisitRecord[], today = dayString(new Date())): VisitStats {
  const start7 = shiftDay(today, -6);
  const start14 = shiftDay(today, -13);
  const in7 = visits.filter((visit) => visit.day >= start7 && visit.day <= today);

  const visitors7 = new Set(in7.map((visit) => visit.visitorId));

  const daysByVisitor = new Map<string, Set<string>>();
  for (const visit of visits) {
    const days = daysByVisitor.get(visit.visitorId) ?? new Set<string>();
    days.add(visit.day);
    daysByVisitor.set(visit.visitorId, days);
  }

  let eligible = 0;
  let returned = 0;
  for (const days of daysByVisitor.values()) {
    const sorted = [...days].sort();
    if (sorted[0] >= today) continue;
    eligible += 1;
    if (sorted.length >= 2) returned += 1;
  }

  const viewsByDay = new Map<string, number>();
  const viewsByPath = new Map<string, number>();
  for (const visit of visits) {
    if (visit.day >= start14 && visit.day <= today) {
      viewsByDay.set(visit.day, (viewsByDay.get(visit.day) ?? 0) + 1);
    }
    viewsByPath.set(visit.path, (viewsByPath.get(visit.path) ?? 0) + 1);
  }

  const series: VisitDayPoint[] = [];
  for (let offset = -13; offset <= 0; offset += 1) {
    const day = shiftDay(today, offset);
    series.push({
      day,
      label: day.slice(8),
      views: viewsByDay.get(day) ?? 0,
    });
  }

  const topPages = [...viewsByPath.entries()]
    .map(([path, views]) => ({ path, views }))
    .sort((a, b) => b.views - a.views || a.path.localeCompare(b.path))
    .slice(0, 5);

  return {
    views7: in7.length,
    views28: visits.length,
    visitors7: visitors7.size,
    returningRate: eligible === 0 ? null : returned / eligible,
    series,
    topPages,
  };
}

export async function loadVisitStats(): Promise<VisitStats | null> {
  if (!isFirebaseConfigured() || !db) return null;
  const today = dayString(new Date());
  const start = shiftDay(today, -27);
  const snap = await getDocs(
    query(collection(db, VISIT_COLLECTION), where("day", ">=", start)),
  );
  const visits: VisitRecord[] = snap.docs.flatMap((entry) => {
    const data = entry.data();
    if (
      typeof data.path !== "string" ||
      typeof data.visitorId !== "string" ||
      typeof data.day !== "string" ||
      data.day < start ||
      data.day > today
    ) {
      return [];
    }
    return [{ path: data.path, visitorId: data.visitorId, day: data.day }];
  });
  return aggregateVisits(visits, today);
}
