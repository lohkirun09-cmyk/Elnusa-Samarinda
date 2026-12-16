import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { DailySchedulePlan, ScheduleRow, StandbyCrewMember } from '../utils/types';
import { OperationType, db, handleFirestoreError } from './client';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

function sanitizeId(raw: string, fallback: string, maxLen: number): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, maxLen);
  return cleaned && ID_PATTERN.test(cleaned) ? cleaned : fallback;
}

function sanitizeText(raw: string, maxLen: number): string {
  return (raw || '').trim().slice(0, maxLen);
}

/**
 * Ensures the parent /users/{uid} profile document exists before writing schedules
 * (required by the Firestore Master Gate security rule).
 */
export async function ensureUserProfile(uid: string, displayName: string): Promise<void> {
  const safeUid = sanitizeId(uid, '', 128);
  if (!safeUid) return;
  const userPath = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);
  try {
    const snap = await getDoc(ref);
    const safeName = sanitizeText(displayName || 'Dispatcher FT Samarinda', 120);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: safeUid,
        displayName: safeName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: safeName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

/**
 * Saves an H-1 DailySchedulePlan into /users/{uid}/schedules/{scheduleId},
 * strictly respecting firebase-blueprint.json volumetric bounds and regex patterns.
 */
export async function saveScheduleToCloud(
  uid: string,
  plan: DailySchedulePlan,
): Promise<void> {
  const safeUid = sanitizeId(uid, '', 128);
  const safeDate = DATE_PATTERN.test(plan.targetDate) ? plan.targetDate : '2026-12-16';
  const scheduleId = sanitizeId(`plan-${safeDate}`, 'plan-default', 64);
  const docPath = `users/${safeUid}/schedules/${scheduleId}`;
  const ref = doc(db, 'users', safeUid, 'schedules', scheduleId);

  const boundedRows: ScheduleRow[] = plan.rows.slice(0, 100);
  const boundedStandby: StandbyCrewMember[] = plan.standbyPool.slice(0, 200);
  const safeDayNumber = Math.max(1, Math.min(31, Number(plan.rosterDayNumber) || 2));

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: scheduleId,
        ownerId: safeUid,
        targetDate: safeDate,
        rosterDayNumber: safeDayNumber,
        rosterTitle: sanitizeText(plan.rosterTitle, 160),
        documentTitle: sanitizeText(plan.documentTitle, 160),
        rows: boundedRows,
        standbyPool: boundedStandby,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        targetDate: safeDate,
        rosterDayNumber: safeDayNumber,
        rosterTitle: sanitizeText(plan.rosterTitle, 160),
        documentTitle: sanitizeText(plan.documentTitle, 160),
        rows: boundedRows,
        standbyPool: boundedStandby,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

/**
 * Attaches an authenticated, owner-scoped, bounded realtime onSnapshot listener
 * on /users/{uid}/schedules for cross-device sync.
 */
export function subscribeToUserSchedules(
  uid: string,
  onPlans: (plans: DailySchedulePlan[]) => void,
): () => void {
  const safeUid = sanitizeId(uid, '', 128);
  const colPath = `users/${safeUid}/schedules`;
  const q = query(
    collection(db, 'users', safeUid, 'schedules'),
    where('ownerId', '==', safeUid),
    limit(30),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const plans: DailySchedulePlan[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (data && typeof data.targetDate === 'string' && Array.isArray(data.rows)) {
          plans.push({
            id: String(data.id || docSnap.id),
            targetDate: data.targetDate,
            rosterDayNumber: Number(data.rosterDayNumber) || 2,
            rosterTitle: String(data.rosterTitle || 'JADWAL KERJA AMT FT SAMARINDA'),
            documentTitle: String(data.documentTitle || ''),
            rows: data.rows as ScheduleRow[],
            standbyPool: Array.isArray(data.standbyPool)
              ? (data.standbyPool as StandbyCrewMember[])
              : [],
            updatedAtIso:
              data.updatedAt && typeof data.updatedAt.toDate === 'function'
                ? data.updatedAt.toDate().toISOString()
                : new Date().toISOString(),
          });
        }
      });
      onPlans(plans);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, colPath);
    },
  );
}
