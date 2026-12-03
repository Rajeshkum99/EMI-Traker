import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { BottomNav } from './components/BottomNav';
import { CalendarTab } from './components/CalendarTab';
import { DashboardTab } from './components/DashboardTab';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoansTab } from './components/LoansTab';
import { ProfileKycDrawer } from './components/ProfileKycDrawer';
import { ScheduleTab } from './components/ScheduleTab';
import { SettingsDrawer } from './components/SettingsDrawer';
import { SimulatorTab } from './components/SimulatorTab';
import { ToastBanner, ToastMessage } from './components/ToastBanner';
import { TopBar } from './components/TopBar';
import { auth, googleProvider } from './firebase';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { AlertPreferences, AppTab, Loan, UserProfile } from './types/loan';
import {
  deleteUserLoan,
  replaceCloudLoans,
  seedCloudIfEmpty,
  subscribeUserAlerts,
  subscribeUserLoans,
  subscribeUserProfile,
  updateLoanPaidEmis,
  upsertUserAlerts,
  upsertUserLoan,
  upsertUserProfile,
} from './utils/firestoreService';
import { formatINR, getTodayIso } from './utils/formatters';
import { summarizeLoan } from './utils/loanEngine';
import {
  dispatchDueEmiNotifications,
  getBrowserNotificationState,
  getDueSoonLoans,
  requestBrowserNotificationPermission,
  sendBrowserEmiNotification,
  triggerEmailAlertService,
} from './utils/notifications';
import {
  createSampleLoans,
  loadAlertPreferences,
  loadLoansFromStorage,
  saveAlertPreferences,
  saveLoansToStorage,
} from './utils/storage';

function RupeeLedgerApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loans, setLoans] = useState<Loan[]>(() => loadLoansFromStorage());
  const [alertPrefs, setAlertPrefs] = useState<AlertPreferences>(() => loadAlertPreferences());
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [simulatorLoanId, setSimulatorLoanId] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [loanFormOpenSignal, setLoanFormOpenSignal] = useState(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const localLoansSnapshotRef = useRef<Loan[]>(loans);
  const isOnline = useOnlineStatus();

  localLoansSnapshotRef.current = loans;

  const showToast = useCallback(
    (
      text: string,
      tone: 'success' | 'error' = 'success',
      actionLabel?: string,
      onAction?: () => void
    ) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), text, tone, actionLabel, onAction });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 4500);
    },
    []
  );

  // Sync localStorage when running offline/signed out
  useEffect(() => {
    if (!user) {
      saveLoansToStorage(loans);
    }
  }, [loans, user]);

  useEffect(() => {
    saveAlertPreferences(alertPrefs);
  }, [alertPrefs]);

  // Listen to Firebase Auth state & attach Firestore listeners when signed in
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setLoans(loadLoansFromStorage());
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!user) return;
    let unsubProfile: (() => void) | null = null;
    let unsubAlerts: (() => void) | null = null;
    let unsubLoans: (() => void) | null = null;
    let cancelled = false;

    const initCloudSync = async () => {
      try {
        await seedCloudIfEmpty(user.uid, localLoansSnapshotRef.current);
      } catch (err) {
        console.error('Seed cloud loans failed:', err);
      }
      if (cancelled) return;

      unsubProfile = subscribeUserProfile(user.uid, (cloudProfile) => {
        setProfile(cloudProfile);
      });

      unsubAlerts = subscribeUserAlerts(user.uid, (cloudAlerts) => {
        if (cloudAlerts) {
          setAlertPrefs(cloudAlerts);
        }
      });

      unsubLoans = subscribeUserLoans(user.uid, (cloudLoans) => {
        setLoans(cloudLoans);
      });
    };

    void initCloudSync();

    return () => {
      cancelled = true;
      unsubProfile?.();
      unsubAlerts?.();
      unsubLoans?.();
    };
  }, [user]);

  const todayIso = getTodayIso();
  const summaries = useMemo(
    () => loans.map((loan) => summarizeLoan(loan, todayIso)),
    [loans, todayIso]
  );

  const totalMonthlyEmi = useMemo(
    () => summaries.filter((s) => !s.isClosed).reduce((sum, s) => sum + s.monthlyEmi, 0),
    [summaries]
  );

  const persistAlerts = useCallback(
    (next: AlertPreferences) => {
      setAlertPrefs(next);
      if (user) {
        void upsertUserAlerts(user.uid, next);
      }
    },
    [user]
  );

  // Trigger daily browser notification + mock email alert service once per day when due EMIs exist
  useEffect(() => {
    if (!alertPrefs.browserNotificationsEnabled && !alertPrefs.emailAlertsEnabled) return;
    if (alertPrefs.lastNotifiedDate === todayIso) return;

    const dueSoon = getDueSoonLoans(summaries, alertPrefs.daysBeforeDue);
    if (dueSoon.length === 0) return;

    let cancelled = false;
    const runDispatch = async () => {
      const { browserSent, emailResult } = await dispatchDueEmiNotifications(
        alertPrefs,
        summaries,
        user?.email
      );
      if (cancelled) return;
      if (browserSent || emailResult?.dispatched) {
        persistAlerts({ ...alertPrefs, lastNotifiedDate: todayIso });
      }
    };

    void runDispatch();
    return () => {
      cancelled = true;
    };
  }, [alertPrefs, persistAlerts, summaries, todayIso, user?.email]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      if (!alertPrefs.alertEmail && credential.user.email) {
        persistAlerts({ ...alertPrefs, alertEmail: credential.user.email });
      }
      showToast(`Signed in as ${credential.user.displayName || credential.user.email}`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sign-in cancelled';
      showToast(msg.includes('popup-closed') ? 'Sign-in cancelled' : 'Could not sign in with Google', 'error');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setIsProfileOpen(false);
    showToast('Signed out to local storage mode');
  };

  const handleSaveProfile = async (nextProfile: UserProfile) => {
    if (!user) return;
    await upsertUserProfile(user.uid, nextProfile);
    showToast('Profile & KYC details saved');
  };

  const handleToggleBrowserNotifications = async () => {
    if (alertPrefs.browserNotificationsEnabled) {
      persistAlerts({ ...alertPrefs, browserNotificationsEnabled: false });
      showToast('Browser EMI notifications turned off');
      return;
    }

    const currentState = getBrowserNotificationState();
    if (currentState === 'unsupported') {
      showToast('Browser notifications are not supported on this device.', 'error');
      return;
    }

    const permission =
      currentState === 'granted' ? 'granted' : await requestBrowserNotificationPermission();

    if (permission === 'granted') {
      persistAlerts({ ...alertPrefs, browserNotificationsEnabled: true });
      const dueSoon = getDueSoonLoans(summaries, alertPrefs.daysBeforeDue);
      sendBrowserEmiNotification(dueSoon, true);
      showToast('Browser EMI notifications enabled');
    } else {
      persistAlerts({ ...alertPrefs, browserNotificationsEnabled: false });
      showToast('Notification permission denied in browser settings.', 'error');
    }
  };

  const handleTestBrowserNotification = () => {
    const dueSoon = getDueSoonLoans(summaries, alertPrefs.daysBeforeDue);
    const activeFallback = summaries.filter((s) => !s.isClosed);
    const sent = sendBrowserEmiNotification(
      dueSoon.length > 0 ? dueSoon : activeFallback.slice(0, 1),
      true
    );
    if (sent) {
      showToast('Test EMI notification sent');
    } else {
      showToast('Unable to send notification. Check browser permission.', 'error');
    }
  };

  const handleTestEmailService = async () => {
    const dueSoon = getDueSoonLoans(summaries, alertPrefs.daysBeforeDue);
    const activeFallback = summaries.filter((s) => !s.isClosed);
    const targetLoans = dueSoon.length > 0 ? dueSoon : activeFallback;
    if (targetLoans.length === 0) {
      showToast('No active loans to alert on.', 'error');
      return;
    }
    const recipient = alertPrefs.alertEmail.trim() || user?.email || 'you@example.com';
    const res = await triggerEmailAlertService(recipient, targetLoans);
    showToast(
      `Email alert queued for ${res.recipient} (${formatINR(res.totalEmiNeeded)})`
    );
  };

  const handleUpdateAlertPrefs = (patch: Partial<AlertPreferences>) => {
    persistAlerts({ ...alertPrefs, ...patch });
  };

  const handleMarkPaid = (loanId: string) => {
    const target = loans.find((l) => l.id === loanId);
    if (!target || target.paidEmis >= target.tenureMonths) return;

    const previousPaid = target.paidEmis;
    const nextPaid = Math.min(target.tenureMonths, previousPaid + 1);

    if (user) {
      void updateLoanPaidEmis(user.uid, loanId, nextPaid);
    } else {
      setLoans((prev) =>
        prev.map((loan) => (loan.id === loanId ? { ...loan, paidEmis: nextPaid } : loan))
      );
    }

    showToast(`Logged EMI #${nextPaid} for ${target.lenderName}`, 'success', 'Undo', () => {
      if (user) {
        void updateLoanPaidEmis(user.uid, loanId, previousPaid);
      } else {
        setLoans((prev) =>
          prev.map((loan) => (loan.id === loanId ? { ...loan, paidEmis: previousPaid } : loan))
        );
      }
    });
  };

  const handleSaveLoan = (savedLoan: Loan, isNew: boolean) => {
    if (user) {
      void upsertUserLoan(user.uid, savedLoan, isNew);
    } else {
      setLoans((prev) =>
        isNew
          ? [savedLoan, ...prev]
          : prev.map((loan) => (loan.id === savedLoan.id ? savedLoan : loan))
      );
    }
    showToast(isNew ? `Added ${savedLoan.lenderName} loan` : `Updated ${savedLoan.lenderName} loan`);
  };

  const handleDeleteLoan = (loanId: string) => {
    const removed = loans.find((l) => l.id === loanId);
    if (!removed) return;

    if (user) {
      void deleteUserLoan(user.uid, loanId);
    } else {
      setLoans((prev) => prev.filter((l) => l.id !== loanId));
    }

    showToast(`Deleted ${removed.lenderName}`, 'success', 'Undo', () => {
      if (user) {
        void upsertUserLoan(user.uid, removed, true);
      } else {
        setLoans((prev) => [removed, ...prev]);
      }
    });
  };

  const handleImportLoans = (imported: Loan[]) => {
    if (user) {
      void replaceCloudLoans(user.uid, imported);
    } else {
      setLoans(imported);
    }
    showToast(`Imported ${imported.length} ${imported.length === 1 ? 'loan' : 'loans'}`);
  };

  const handleResetSample = () => {
    const previous = loans;
    const samples = createSampleLoans();
    if (user) {
      void replaceCloudLoans(user.uid, samples);
    } else {
      setLoans(samples);
    }
    showToast('Restored sample Home & Car loans', 'success', 'Undo', () => {
      if (user) {
        void replaceCloudLoans(user.uid, previous);
      } else {
        setLoans(previous);
      }
    });
  };

  const handleClearAll = () => {
    const previous = loans;
    if (user) {
      void replaceCloudLoans(user.uid, []);
    } else {
      setLoans([]);
    }
    showToast('Cleared all loans', 'success', 'Undo', () => {
      if (user) {
        void replaceCloudLoans(user.uid, previous);
      } else {
        setLoans(previous);
      }
    });
  };

  const handleOpenAddLoan = () => {
    setActiveTab('loans');
    setLoanFormOpenSignal((n) => n + 1);
  };

  return (
    <div className="min-h-dvh bg-[#EEF2F6]">
      <div className="max-w-md mx-auto min-h-dvh bg-slate-50 border-x border-slate-200/90 shadow-[0_0_50px_-12px_rgba(15,23,42,0.08)] flex flex-col relative">
        <TopBar
          activeTab={activeTab}
          user={user}
          onOpenProfile={() => setIsProfileOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />

        {!isOnline && (
          <div
            role="status"
            className="bg-amber-50 border-b border-amber-200 px-4 py-1.5 text-[11px] font-medium text-amber-900 text-center"
          >
            Offline mode — cached data and local storage active
          </div>
        )}

        <main className="flex-1 pb-24">
          {activeTab === 'dashboard' && (
            <DashboardTab
              summaries={summaries}
              alertPrefs={alertPrefs}
              onMarkPaid={handleMarkPaid}
              onNavigateTab={setActiveTab}
              onSimulateLoan={(loanId) => {
                setSimulatorLoanId(loanId);
                setActiveTab('simulate');
              }}
              onOpenAddLoan={handleOpenAddLoan}
              onResetSample={handleResetSample}
              onOpenAlertSettings={() => setIsSettingsOpen(true)}
            />
          )}

          {activeTab === 'loans' && (
            <LoansTab
              summaries={summaries}
              onSaveLoan={handleSaveLoan}
              onDeleteLoan={handleDeleteLoan}
              formOpenSignal={loanFormOpenSignal}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarTab
              summaries={summaries}
              onMarkPaid={handleMarkPaid}
              onOpenAddLoan={handleOpenAddLoan}
            />
          )}

          {activeTab === 'simulate' && (
            <SimulatorTab
              summaries={summaries}
              initialLoanId={simulatorLoanId}
              onOpenAddLoan={handleOpenAddLoan}
            />
          )}

          {activeTab === 'schedule' && (
            <ScheduleTab summaries={summaries} onOpenAddLoan={handleOpenAddLoan} />
          )}
        </main>

        <BottomNav activeTab={activeTab} onChangeTab={setActiveTab} />

        <ProfileKycDrawer
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
          user={user}
          authLoading={authLoading}
          profile={profile}
          totalMonthlyEmi={totalMonthlyEmi}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onSaveProfile={handleSaveProfile}
        />

        <SettingsDrawer
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          loans={loans}
          summaries={summaries}
          alertPrefs={alertPrefs}
          onToggleBrowserNotifications={handleToggleBrowserNotifications}
          onTestBrowserNotification={handleTestBrowserNotification}
          onTestEmailService={handleTestEmailService}
          onUpdateAlertPrefs={handleUpdateAlertPrefs}
          onImportLoans={handleImportLoans}
          onResetSample={handleResetSample}
          onClearAll={handleClearAll}
          onNotify={(text, tone) => showToast(text, tone)}
        />

        <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RupeeLedgerApp />
    </ErrorBoundary>
  );
}
