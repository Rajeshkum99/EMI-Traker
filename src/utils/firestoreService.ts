import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { AlertPreferences, Loan, UserProfile } from '../types/loan';

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function sanitizeProfileForFirestore(
  uid: string,
  profile: UserProfile
): Omit<UserProfile, 'uid'> & { uid: string } {
  const cleanPan = profile.panNumber.trim().toUpperCase().slice(0, 10);
  const cleanAadhaar = profile.aadhaarLast4.replace(/\D/g, '').slice(0, 4);
  const cleanPhone = profile.phone.replace(/[^0-9+\-\s]/g, '').slice(0, 20);
  const cleanDob = /^\d{4}-\d{2}-\d{2}$/.test(profile.dob) ? profile.dob : '';
  const income = Number.isFinite(profile.monthlyIncome)
    ? Math.max(0, Math.min(100000000, Math.round(profile.monthlyIncome)))
    : 0;

  return {
    uid,
    email: clampString(profile.email, 254),
    displayName: clampString(profile.displayName, 120),
    fullName: clampString(profile.fullName, 120),
    phone: cleanPhone,
    dob: cleanDob,
    city: clampString(profile.city, 80),
    monthlyIncome: income,
    panNumber: /^([A-Z]{5}[0-9]{4}[A-Z])?$/.test(cleanPan) ? cleanPan : '',
    aadhaarLast4: /^(\d{4})?$/.test(cleanAadhaar) ? cleanAadhaar : '',
    address: clampString(profile.address, 300),
    kycStatus: profile.kycStatus === 'submitted' ? 'submitted' : 'not_submitted',
  };
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
): () => void {
  const path = `users/${uid}/private/profile`;
  const ref = doc(db, 'users', uid, 'private', 'profile');

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        uid: String(d.uid ?? uid),
        email: String(d.email ?? ''),
        displayName: String(d.displayName ?? ''),
        fullName: String(d.fullName ?? ''),
        phone: String(d.phone ?? ''),
        dob: String(d.dob ?? ''),
        city: String(d.city ?? ''),
        monthlyIncome: Number(d.monthlyIncome ?? 0),
        panNumber: String(d.panNumber ?? ''),
        aadhaarLast4: String(d.aadhaarLast4 ?? ''),
        address: String(d.address ?? ''),
        kycStatus: d.kycStatus === 'submitted' ? 'submitted' : 'not_submitted',
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function upsertUserProfile(uid: string, profile: UserProfile): Promise<void> {
  const path = `users/${uid}/private/profile`;
  const ref = doc(db, 'users', uid, 'private', 'profile');
  const clean = sanitizeProfileForFirestore(uid, profile);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email: clean.email,
        displayName: clean.displayName,
        fullName: clean.fullName,
        phone: clean.phone,
        dob: clean.dob,
        city: clean.city,
        monthlyIncome: clean.monthlyIncome,
        panNumber: clean.panNumber,
        aadhaarLast4: clean.aadhaarLast4,
        address: clean.address,
        kycStatus: clean.kycStatus,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserAlerts(
  uid: string,
  onData: (alerts: AlertPreferences | null) => void
): () => void {
  const path = `users/${uid}/private/alerts`;
  const ref = doc(db, 'users', uid, 'private', 'alerts');

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        browserNotificationsEnabled: Boolean(d.browserNotificationsEnabled),
        emailAlertsEnabled: Boolean(d.emailAlertsEnabled),
        alertEmail: String(d.alertEmail ?? ''),
        daysBeforeDue:
          typeof d.daysBeforeDue === 'number' ? Math.max(0, Math.min(30, d.daysBeforeDue)) : 3,
        lastNotifiedDate: typeof d.lastNotifiedDate === 'string' && d.lastNotifiedDate ? d.lastNotifiedDate : null,
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function upsertUserAlerts(uid: string, alerts: AlertPreferences): Promise<void> {
  const path = `users/${uid}/private/alerts`;
  const ref = doc(db, 'users', uid, 'private', 'alerts');

  const payload = {
    uid,
    browserNotificationsEnabled: Boolean(alerts.browserNotificationsEnabled),
    emailAlertsEnabled: Boolean(alerts.emailAlertsEnabled),
    alertEmail: clampString(alerts.alertEmail, 254),
    daysBeforeDue: Math.max(0, Math.min(30, Math.round(alerts.daysBeforeDue))),
    lastNotifiedDate:
      alerts.lastNotifiedDate && /^\d{4}-\d{2}-\d{2}$/.test(alerts.lastNotifiedDate)
        ? alerts.lastNotifiedDate
        : '',
  };

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        browserNotificationsEnabled: payload.browserNotificationsEnabled,
        emailAlertsEnabled: payload.emailAlertsEnabled,
        alertEmail: payload.alertEmail,
        daysBeforeDue: payload.daysBeforeDue,
        lastNotifiedDate: payload.lastNotifiedDate,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserLoans(
  uid: string,
  onData: (loans: Loan[]) => void
): () => void {
  const path = `users/${uid}/loans`;
  const q = query(collection(db, 'users', uid, 'loans'), where('uid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: Loan[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id ?? docSnap.id),
          lenderName: String(d.lenderName ?? ''),
          loanType: d.loanType,
          principalAmount: Number(d.principalAmount ?? 0),
          annualInterestRate: Number(d.annualInterestRate ?? 0),
          tenureMonths: Number(d.tenureMonths ?? 1),
          startDate: String(d.startDate ?? ''),
          emiDueDay: Number(d.emiDueDay ?? 1),
          paidEmis: Number(d.paidEmis ?? 0),
          createdAt:
            d.createdAt && typeof d.createdAt.toDate === 'function'
              ? d.createdAt.toDate().toISOString()
              : new Date().toISOString(),
        };
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function upsertUserLoan(uid: string, loan: Loan, isNew: boolean): Promise<void> {
  const cleanId = loan.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || crypto.randomUUID();
  const path = `users/${uid}/loans/${cleanId}`;
  const ref = doc(db, 'users', uid, 'loans', cleanId);

  const tenure = Math.max(1, Math.min(480, Math.round(loan.tenureMonths)));
  const paid = Math.max(0, Math.min(tenure, Math.round(loan.paidEmis)));

  try {
    if (isNew) {
      await setDoc(ref, {
        id: cleanId,
        uid,
        lenderName: clampString(loan.lenderName, 120),
        loanType: loan.loanType,
        principalAmount: Math.max(1000, Math.min(1000000000, Math.round(loan.principalAmount))),
        annualInterestRate: Math.max(0, Math.min(60, Number(loan.annualInterestRate.toFixed(2)))),
        tenureMonths: tenure,
        startDate: loan.startDate,
        emiDueDay: Math.max(1, Math.min(31, Math.round(loan.emiDueDay))),
        paidEmis: paid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        lenderName: clampString(loan.lenderName, 120),
        loanType: loan.loanType,
        principalAmount: Math.max(1000, Math.min(1000000000, Math.round(loan.principalAmount))),
        annualInterestRate: Math.max(0, Math.min(60, Number(loan.annualInterestRate.toFixed(2)))),
        tenureMonths: tenure,
        startDate: loan.startDate,
        emiDueDay: Math.max(1, Math.min(31, Math.round(loan.emiDueDay))),
        paidEmis: paid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function updateLoanPaidEmis(
  uid: string,
  loanId: string,
  paidEmis: number
): Promise<void> {
  const path = `users/${uid}/loans/${loanId}`;
  const ref = doc(db, 'users', uid, 'loans', loanId);
  try {
    await updateDoc(ref, {
      paidEmis: Math.max(0, Math.round(paidEmis)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserLoan(uid: string, loanId: string): Promise<void> {
  const path = `users/${uid}/loans/${loanId}`;
  const ref = doc(db, 'users', uid, 'loans', loanId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function replaceCloudLoans(uid: string, nextLoans: Loan[]): Promise<void> {
  const path = `users/${uid}/loans`;
  try {
    const q = query(collection(db, 'users', uid, 'loans'), where('uid', '==', uid));
    const existingSnap = await getDocs(q);
    const batch = writeBatch(db);

    existingSnap.docs.forEach((d) => {
      batch.delete(d.ref);
    });

    for (const loan of nextLoans) {
      const cleanId = loan.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || crypto.randomUUID();
      const tenure = Math.max(1, Math.min(480, Math.round(loan.tenureMonths)));
      const paid = Math.max(0, Math.min(tenure, Math.round(loan.paidEmis)));
      const ref = doc(db, 'users', uid, 'loans', cleanId);
      batch.set(ref, {
        id: cleanId,
        uid,
        lenderName: clampString(loan.lenderName, 120),
        loanType: loan.loanType,
        principalAmount: Math.max(1000, Math.min(1000000000, Math.round(loan.principalAmount))),
        annualInterestRate: Math.max(0, Math.min(60, Number(loan.annualInterestRate.toFixed(2)))),
        tenureMonths: tenure,
        startDate: loan.startDate,
        emiDueDay: Math.max(1, Math.min(31, Math.round(loan.emiDueDay))),
        paidEmis: paid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedCloudIfEmpty(uid: string, localLoans: Loan[]): Promise<void> {
  const path = `users/${uid}/loans`;
  try {
    const q = query(collection(db, 'users', uid, 'loans'), where('uid', '==', uid));
    const snap = await getDocs(q);
    if (snap.empty && localLoans.length > 0) {
      await replaceCloudLoans(uid, localLoans);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
