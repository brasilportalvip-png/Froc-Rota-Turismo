import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import { auth } from '../lib/firebase.ts';
import { AppCurrency, AppLanguage, DbUser, IdentityPublic, Merchant } from '../types.ts';
import { avisosDisponiveis, desligarAvisos, ligarAvisos } from '../lib/avisosCelular.ts';
import { AuthModal } from '../components/AuthModal.tsx';

/** Erro da API com o código do servidor (ex.: IDENTITY_REQUIRED) para a tela reagir certo. */
export class ApiError extends Error {
  code?: string;
  status: number;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

interface ToastMessage {
  id: number;
  text: string;
  type: 'info' | 'success' | 'error';
}

interface AppContextValue {
  firebaseUser: FirebaseUser | null;
  dbUser: DbUser | null;
  merchant: Merchant | null;
  adminPermissions: string[];
  hasAdminPermission: (perm: string) => boolean;
  isAnyAdmin: boolean;
  authLoading: boolean;
  language: AppLanguage;
  currency: AppCurrency;
  setLanguage: (lang: AppLanguage) => void;
  setCurrency: (curr: AppCurrency) => void;
  /** Abre a janela de login (e-mail e senha ou Google). */
  requestLogin: () => Promise<void>;
  logout: () => Promise<void>;
  emailVerified: boolean;
  identity: IdentityPublic | null;
  resendVerificationEmail: () => Promise<void>;
  /** Depois de clicar no link do e-mail: recarrega a conta e o token. */
  recheckEmailVerified: () => Promise<boolean>;
  refreshProfile: () => Promise<void>;
  apiFetch: <T>(url: string, options?: RequestInit) => Promise<T>;
  notify: (text: string, type?: 'info' | 'success' | 'error') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [dbUser, setDbUser] = useState<DbUser | null>(null);
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [adminPermissions, setAdminPermissions] = useState<string[]>([]);
  const [authLoading, setAuthLoading] = useState(true);
  const [language, setLanguageState] = useState<AppLanguage>('pt');
  const [currency, setCurrencyState] = useState<AppCurrency>('BRL');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [identity, setIdentity] = useState<IdentityPublic | null>(null);

  const notify = useCallback((text: string, type: 'info' | 'success' | 'error' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const syncProfile = useCallback(async (token: string, fbUser: FirebaseUser) => {
    try {
      const res = await fetch('/api/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          user: DbUser;
          merchant: Merchant | null;
          adminPermissions?: string[];
          emailVerified?: boolean;
          identity?: IdentityPublic;
        };
        setDbUser(data.user);
        setMerchant(data.merchant);
        setAdminPermissions(data.adminPermissions || []);
        setEmailVerified(data.emailVerified ?? fbUser.emailVerified);
        setIdentity(data.identity ?? null);
        if (data.user.preferredLang) setLanguageState(data.user.preferredLang);
        if (data.user.preferredCurrency) setCurrencyState(data.user.preferredCurrency);

        if (
          fbUser.emailVerified &&
          (data.user.role === 'admin' || data.user.role === 'subadmin')
        ) {
          const tokenResult = await fbUser.getIdTokenResult();
          if (tokenResult.claims.frocAdmin !== true) {
            const refreshedToken = await fbUser.getIdToken(true);
            setIdToken(refreshedToken);
          }
        }
      }
    } catch (err) {
      console.error('Profile sync error:', err);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        const token = await user.getIdToken();
        setIdToken(token);
        await syncProfile(token, user);
      } else {
        setIdToken(null);
        setDbUser(null);
        setMerchant(null);
        setAdminPermissions([]);
        setEmailVerified(false);
        setIdentity(null);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, [syncProfile]);

  const apiFetch = useCallback(
    async <T,>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      if (!headers.has('Content-Type') && options.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (firebaseUser) {
        const freshToken = await firebaseUser.getIdToken();
        setIdToken(freshToken);
        headers.set('Authorization', `Bearer ${freshToken}`);
      } else if (idToken) {
        headers.set('Authorization', `Bearer ${idToken}`);
      }

      let res = await fetch(url, { ...options, headers });
      let data = await res.json().catch(() => ({}));
      // Confirmou o e-mail agora? O token antigo ainda diz "não confirmado" por até 1 hora:
      // renova o token uma vez e repete a mesma ação, sem a pessoa precisar sair e entrar.
      if (res.status === 403 && (data as { code?: string }).code === 'EMAIL_NOT_VERIFIED' && firebaseUser) {
        await firebaseUser.reload().catch(() => undefined);
        if ((auth.currentUser ?? firebaseUser).emailVerified) {
          const renewed = await (auth.currentUser ?? firebaseUser).getIdToken(true);
          setIdToken(renewed);
          setEmailVerified(true);
          headers.set('Authorization', `Bearer ${renewed}`);
          res = await fetch(url, { ...options, headers });
          data = await res.json().catch(() => ({}));
        }
      }
      if (!res.ok) {
        const d = data as { error?: string; code?: string };
        throw new ApiError(d.error || `Erro HTTP ${res.status}`, res.status, d.code);
      }
      return data as T;
    },
    [firebaseUser, idToken]
  );

  const requestLogin = useCallback(async () => {
    setAuthModalOpen(true);
  }, []);

  const handleAuthenticated = useCallback(
    async (user: FirebaseUser, message: string) => {
      setAuthModalOpen(false);
      const token = await user.getIdToken(true);
      setIdToken(token);
      await syncProfile(token, user);
      notify(message, 'success');
    },
    [notify, syncProfile]
  );

  const resendVerificationEmail = useCallback(async () => {
    const u = auth.currentUser;
    if (!u) return;
    try {
      await sendEmailVerification(u);
      notify(`Enviamos um novo link para ${u.email}. Veja também a caixa de spam.`, 'success');
    } catch {
      notify('Aguarde alguns minutos antes de pedir outro e-mail.', 'error');
    }
  }, [notify]);

  const recheckEmailVerified = useCallback(async () => {
    const u = auth.currentUser;
    if (!u) return false;
    await u.reload();
    const fresh = auth.currentUser ?? u;
    // o token precisa ser renovado para o servidor enxergar o e-mail confirmado
    const token = await fresh.getIdToken(true);
    setIdToken(token);
    await syncProfile(token, fresh);
    if (!fresh.emailVerified) notify('Ainda não confirmado. Clique no link que enviamos por e-mail.', 'info');
    return fresh.emailVerified;
  }, [notify, syncProfile]);

  // Aparelho já autorizado: garante que os avisos vão para quem está na conta agora.
  const uidAtual = dbUser?.uid;
  useEffect(() => {
    if (!uidAtual || !firebaseUser || !avisosDisponiveis() || Notification.permission !== 'granted') return;
    ligarAvisos(apiFetch).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uidAtual]);

  const logout = useCallback(async () => {
    await desligarAvisos(apiFetch).catch(() => undefined);
    await signOut(auth);
    setIdToken(null);
    setDbUser(null);
    setMerchant(null);
    setAdminPermissions([]);
    setEmailVerified(false);
    setIdentity(null);
    notify('Você saiu da sua conta.', 'info');
  }, [apiFetch, notify]);

  const refreshProfile = useCallback(async () => {
    if (firebaseUser) {
      const token = await firebaseUser.getIdToken();
      await syncProfile(token, firebaseUser);
    }
  }, [firebaseUser, syncProfile]);

  const setLanguage = useCallback(
    async (lang: AppLanguage) => {
      setLanguageState(lang);
      if (firebaseUser) {
        await apiFetch('/api/me', {
          method: 'PATCH',
          body: JSON.stringify({ preferredLang: lang }),
        }).catch(() => {});
      }
    },
    [apiFetch, firebaseUser]
  );

  const setCurrency = useCallback(
    async (curr: AppCurrency) => {
      setCurrencyState(curr);
      if (firebaseUser) {
        await apiFetch('/api/me', {
          method: 'PATCH',
          body: JSON.stringify({ preferredCurrency: curr }),
        }).catch(() => {});
      }
    },
    [apiFetch, firebaseUser]
  );

  const isAnyAdmin = dbUser?.role === 'admin' || dbUser?.role === 'subadmin';
  const hasAdminPermission = useCallback(
    (perm: string) => {
      if (!dbUser) return false;
      if (dbUser.role === 'admin' || adminPermissions.includes('*')) return true;
      return dbUser.role === 'subadmin' && adminPermissions.includes(perm);
    },
    [dbUser, adminPermissions]
  );

  return (
    <AppContext.Provider
      value={{
        firebaseUser,
        dbUser,
        merchant,
        adminPermissions,
        hasAdminPermission,
        isAnyAdmin,
        authLoading,
        language,
        currency,
        setLanguage,
        setCurrency,
        requestLogin,
        logout,
        emailVerified,
        identity,
        resendVerificationEmail,
        recheckEmailVerified,
        refreshProfile,
        apiFetch,
        notify,
      }}
    >
      {children}
      {authModalOpen && (
        <AuthModal onClose={() => setAuthModalOpen(false)} onAuthenticated={handleAuthenticated} />
      )}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-[96] flex flex-col gap-2 max-w-sm">
          {toasts.map((t) => (
            <div
              key={t.id}
              role="status"
              className={`px-4 py-3 rounded-xl border-2 shadow-xl text-sm font-bold froc-animate-popup ${
                t.type === 'error'
                  ? 'bg-[#FFFFFF] border-[#FF1493] text-[#111111]'
                  : t.type === 'success'
                  ? 'bg-[#111111] border-[#39FF14] text-[#FFFFFF]'
                  : 'bg-[#FFFFFF] border-[#111111] text-[#111111]'
              }`}
            >
              <span
                className="inline-block w-2 h-2 rounded-full mr-2 align-middle"
                style={{
                  backgroundColor:
                    t.type === 'error' ? '#FF1493' : t.type === 'success' ? '#39FF14' : '#FFD700',
                }}
              />
              {t.text}
            </div>
          ))}
        </div>
      )}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
