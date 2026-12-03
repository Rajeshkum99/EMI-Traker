import { FormEvent, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { CheckCircle2, LogIn, LogOut, ShieldCheck, UserCheck, X } from 'lucide-react';
import { UserProfile } from '../types/loan';
import { formatDateDDMMYYYY, formatINR } from '../utils/formatters';

interface ProfileKycDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  authLoading: boolean;
  profile: UserProfile | null;
  totalMonthlyEmi: number;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveProfile: (profile: UserProfile) => Promise<void>;
}

export function ProfileKycDrawer({
  isOpen,
  onClose,
  user,
  authLoading,
  profile,
  totalMonthlyEmi,
  onSignIn,
  onSignOut,
  onSaveProfile,
}: ProfileKycDrawerProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');
  const [city, setCity] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [aadhaarLast4, setAadhaarLast4] = useState('');
  const [address, setAddress] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setImgError(false);
    if (profile) {
      setFullName(profile.fullName || profile.displayName || '');
      setPhone(profile.phone || '');
      setDob(profile.dob || '');
      setCity(profile.city || '');
      setMonthlyIncome(profile.monthlyIncome > 0 ? String(profile.monthlyIncome) : '');
      setPanNumber(profile.panNumber || '');
      setAadhaarLast4(profile.aadhaarLast4 || '');
      setAddress(profile.address || '');
    } else if (user) {
      setFullName(user.displayName || '');
      setPhone('');
      setDob('');
      setCity('');
      setMonthlyIncome('');
      setPanNumber('');
      setAadhaarLast4('');
      setAddress('');
    }
  }, [isOpen, profile, user]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();
    const cleanPan = panNumber.trim().toUpperCase();
    const cleanAadhaar = aadhaarLast4.replace(/\D/g, '');
    const cleanAddress = address.trim();
    const incomeNum = monthlyIncome.trim() ? Number(monthlyIncome) : 0;

    if (!cleanName) {
      setFormError('Please enter your full name.');
      return;
    }
    if (cleanPhone && !/^[0-9+\-\s]{7,20}$/.test(cleanPhone)) {
      setFormError('Please enter a valid mobile number.');
      return;
    }
    if (cleanPan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      setFormError('PAN must be 10 characters (e.g., ABCDE1234F).');
      return;
    }
    if (cleanAadhaar && !/^\d{4}$/.test(cleanAadhaar)) {
      setFormError('Enter exactly the last 4 digits of your Aadhaar.');
      return;
    }
    if (!Number.isFinite(incomeNum) || incomeNum < 0) {
      setFormError('Monthly income cannot be negative.');
      return;
    }

    const hasCompleteKyc = Boolean(cleanPan && cleanAadhaar.length === 4 && cleanAddress);

    setFormError(null);
    setIsSaving(true);
    try {
      await onSaveProfile({
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || cleanName,
        fullName: cleanName,
        phone: cleanPhone,
        dob,
        city: city.trim(),
        monthlyIncome: Math.round(incomeNum),
        panNumber: cleanPan,
        aadhaarLast4: cleanAadhaar,
        address: cleanAddress,
        kycStatus: hasCompleteKyc ? 'submitted' : 'not_submitted',
      });
      onClose();
    } catch {
      setFormError('Could not save profile right now. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const incomeValue = Number(monthlyIncome) || 0;
  const emiRatioPct =
    incomeValue > 0 ? Math.min(999, Math.round((totalMonthlyEmi / incomeValue) * 100)) : null;

  const initials = (user?.displayName || user?.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-kyc-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white rounded-t-3xl shadow-2xl max-h-[92dvh] flex flex-col">
        <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3 mb-1 shrink-0" />

        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div>
            <h2 id="profile-kyc-title" className="font-display text-base font-bold text-slate-900">
              Account, Profile &amp; KYC
            </h2>
            <p className="text-xs text-slate-500">
              {user ? 'Synced securely with your account' : 'Sign in to sync profile & KYC'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account drawer"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-4 pb-6">
          {!user ? (
            <div className="space-y-4 py-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Private Borrower Profile &amp; Cloud Sync
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Sign in with Google to save your borrower profile, PAN and masked Aadhaar KYC
                  details, loans, and EMI alert settings securely across devices.
                </p>
              </div>

              <button
                type="button"
                disabled={authLoading}
                onClick={onSignIn}
                className="min-h-[48px] w-full rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                <LogIn className="w-4 h-4" />
                {authLoading ? 'Signing in...' : 'Sign in with Google'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Signed-In User Banner */}
              <div className="rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {user.photoURL && !imgError ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'User avatar'}
                      referrerPolicy="no-referrer"
                      onError={() => setImgError(true)}
                      className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-emerald-600 text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {user.displayName || 'Borrower'}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{user.email}</p>
                    <p className="text-[11px] mt-0.5 flex items-center gap-1">
                      {profile?.kycStatus === 'submitted' ? (
                        <span className="text-emerald-700 font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          KYC Details Saved
                        </span>
                      ) : (
                        <span className="text-amber-700 font-medium flex items-center gap-1">
                          <UserCheck className="w-3 h-3" />
                          KYC Pending Details
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onSignOut}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700"
                >
                  {formError}
                </div>
              )}

              {/* Borrower Profile Fields */}
              <div className="space-y-3">
                <h3 className="font-display text-xs font-bold text-slate-500 tracking-wide">
                  Personal Profile
                </h3>

                <div className="space-y-1">
                  <label htmlFor="kyc-full-name" className="block text-xs font-semibold text-slate-700">
                    Full Name (as per PAN)
                  </label>
                  <input
                    id="kyc-full-name"
                    type="text"
                    required
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Aarav Sharma"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="kyc-phone" className="block text-xs font-semibold text-slate-700">
                      Mobile Number
                    </label>
                    <input
                      id="kyc-phone"
                      type="tel"
                      maxLength={20}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 font-mono tabular-nums text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="kyc-dob" className="block text-xs font-semibold text-slate-700">
                      Date of Birth
                    </label>
                    <input
                      id="kyc-dob"
                      type="date"
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    {dob && (
                      <p className="text-[10px] text-slate-500 tabular-nums">
                        {formatDateDDMMYYYY(dob)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="kyc-city" className="block text-xs font-semibold text-slate-700">
                      City
                    </label>
                    <input
                      id="kyc-city"
                      type="text"
                      maxLength={80}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g., Bengaluru"
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="kyc-income" className="block text-xs font-semibold text-slate-700">
                      Monthly Income (₹)
                    </label>
                    <input
                      id="kyc-income"
                      type="number"
                      min="0"
                      step="1000"
                      value={monthlyIncome}
                      onChange={(e) => setMonthlyIncome(e.target.value)}
                      placeholder="150000"
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    {emiRatioPct !== null && (
                      <p
                        className={`text-[10px] font-medium tabular-nums ${
                          emiRatioPct > 50 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        EMI/Income: {emiRatioPct}% ({formatINR(totalMonthlyEmi)}/mo)
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Indian KYC Details */}
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <h3 className="font-display text-xs font-bold text-slate-500 tracking-wide">
                  KYC Details (India)
                </h3>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="kyc-pan" className="block text-xs font-semibold text-slate-700">
                      PAN Number
                    </label>
                    <input
                      id="kyc-pan"
                      type="text"
                      maxLength={10}
                      value={panNumber}
                      onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                      placeholder="ABCDE1234F"
                      className="w-full h-11 px-3 rounded-xl border border-slate-200 font-mono uppercase text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="kyc-aadhaar" className="block text-xs font-semibold text-slate-700">
                      Aadhaar (Last 4)
                    </label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3 font-mono text-xs text-slate-400 pointer-events-none">
                        XXXX-
                      </span>
                      <input
                        id="kyc-aadhaar"
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={aadhaarLast4}
                        onChange={(e) => setAadhaarLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="1234"
                        className="w-full h-11 pl-14 pr-3 rounded-xl border border-slate-200 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="kyc-address" className="block text-xs font-semibold text-slate-700">
                    Residential Address
                  </label>
                  <textarea
                    id="kyc-address"
                    rows={2}
                    maxLength={300}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Flat / Street, Locality, PIN Code"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 resize-none"
                  />
                </div>
              </div>

              <div className="pt-1 flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[46px] flex-1 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="min-h-[46px] flex-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : 'Save Profile & KYC'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
