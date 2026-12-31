import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ask } from '@/components/Ask';
import { TOOLS } from '@/config/tools';
import { apiClient } from '@/lib/api';
import { draftPaths, drafts, stayedNotice } from '@/lib/drafts.mjs';
import { signInPath } from '@/lib/nextPath.mjs';
import { pendingRecovery } from '@/lib/recoveryPending.mjs';

const AuthContext = createContext(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

// Who was last signed in here. It decides whose drafts to show, and whether a server that cannot
// answer should be taken to mean "signed out" (it should not, for someone who was signed in).
const ACCOUNT_KEY = 'apollo.account';
const readMarker = () => {
  try { return JSON.parse(localStorage.getItem(ACCOUNT_KEY)); } catch { return null; }
};
const writeMarker = (marker) => {
  try {
    if (marker) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(marker));
    else localStorage.removeItem(ACCOUNT_KEY);
  } catch { /* A blocked browser only loses these conveniences. */ }
};

const NO_SERVICE = { accounts: false, shop: false, panel: false };
// The names of the tools those unsaved changes are in.
const toolNames = (keys) => {
  const paths = draftPaths(keys);
  return TOOLS.filter((tool) => paths.includes(tool.path)).map((tool) => tool.name);
};
const unsavedQuestion = (keys) => {
  const names = toolNames(keys);
  return {
    title: 'Sign out without saving?',
    text: `You have changes you have not saved${names.length ? ` in ${names.join(', ')}` : ''}. Signing out removes them from this browser.`,
    yes: 'Sign out',
    no: 'Stay signed in',
  };
};
// Screens that may be open while a new recovery code still needs saving.
const RECOVERY_SCREENS = new Set(['/login', '/terms', '/privacy']);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [service, setService] = useState(NO_SERVICE);
  const [authError, setAuthError] = useState(null);
  const [marker, setMarker] = useState(readMarker);
  const authRequestVersion = useRef(0);
  const navigate = useNavigate();
  const location = useLocation();

  const remember = useCallback((next) => {
    writeMarker(next);
    setMarker(next);
  }, []);

  // The server says nobody is signed in, though someone was. Their drafts stay.
  const endSession = useCallback(() => {
    const last = readMarker();
    if (last?.active) remember({ ...last, active: false });
    apiClient.setSession('device');
    setUser(null);
    setAuthError(null);
  }, [remember]);

  const signedIn = useCallback((account) => {
    remember({ user_id: account.user_id, email: account.email, active: true });
    apiClient.setSession('account');
    setUser(account);
    setAuthError(null);
  }, [remember]);

  const checkService = useCallback(async () => {
    try {
      const status = await apiClient.getServerStatus();
      const next = status?.status === 'healthy'
        ? { accounts: true, shop: Boolean(status.features?.shop), panel: Boolean(status.features?.panel) }
        : NO_SERVICE;
      setService(next);
    } catch {
      setService(NO_SERVICE);
    }
  }, []);

  const checkAuth = useCallback(async () => {
    const requestVersion = ++authRequestVersion.current;
    const serviceCheck = checkService();
    try {
      const userData = await apiClient.getCurrentUser();
      if (requestVersion === authRequestVersion.current) signedIn(userData);
    } catch (error) {
      if (requestVersion !== authRequestVersion.current) return;
      if (error.status === 401) {
        endSession();
      } else {
        console.warn('Auth check unavailable:', error.message);
        const last = readMarker();
        apiClient.setSession(last?.active ? 'unreachable' : 'device');
        setAuthError(last?.active ? 'We could not reach the server.' : null);
        setUser(null);
      }
    } finally {
      await serviceCheck;
      setLoading(false);
    }
  }, [checkService, signedIn, endSession]);

  useEffect(() => {
    apiClient.onSessionEnded = () => {
      authRequestVersion.current += 1;
      endSession();
    };
    checkAuth();
  }, [checkAuth, endSession]);

  // The account's session is over because of something done on this screen (signing out, deleting).
  const forgetUser = useCallback(() => {
    authRequestVersion.current += 1;
    const id = user?.user_id || readMarker()?.user_id;
    if (id) drafts.clear(id);
    pendingRecovery.clear();
    remember(null);
    apiClient.setSession('device');
    setUser(null);
    setAuthError(null);
  }, [user, remember]);

  // Signing out or in on another tab shows here at once, so this tab cannot bring back cleared drafts.
  useEffect(() => {
    const follow = (event) => {
      if (event.key !== ACCOUNT_KEY) return;
      const next = readMarker();
      if (!next) forgetUser();
      else if (next.active && next.user_id !== user?.user_id) checkAuth();
    };
    window.addEventListener('storage', follow);
    return () => window.removeEventListener('storage', follow);
  }, [user, forgetUser, checkAuth]);

  useEffect(() => {
    const pending = pendingRecovery.get();
    if (!user || pending?.userId !== user.user_id) return;
    if (!RECOVERY_SCREENS.has(location.pathname) && location.pathname !== pending.screen) {
      navigate('/login', { replace: true });
    }
  }, [user, location.pathname, navigate]);

  // Sign in, then come back to where you were.
  const login = () => {
    navigate(signInPath(location.pathname + location.search));
  };

  // takeDrafts: the person said the unsaved work on this device is theirs, or there is none to ask about.
  const completeSignIn = useCallback((authenticatedUser, { takeDrafts = false } = {}) => {
    authRequestVersion.current += 1;
    const stayed = takeDrafts ? drafts.move('device', authenticatedUser.user_id) : [];
    signedIn(authenticatedUser);
    setLoading(false);
    // Say so, or what was typed while signed out would seem to be gone.
    if (stayed.length) {
      const notice = stayedNotice(toolNames(stayed));
      toast.warning(notice.title, { description: notice.text, duration: 20000 });
    }
  }, [signedIn]);

  // False when still signed in: the person changed their mind, or the server did not hear us.
  const logout = async () => {
    const unsaved = user ? drafts.unsaved(user.user_id) : [];
    if (unsaved.length && !await ask(unsavedQuestion(unsaved))) return false;
    try {
      await apiClient.logout();
    } catch (error) {
      console.warn('Logout request failed:', error.message);
      toast.error('You are still signed in', { description: 'We could not sign you out. Check your connection and try again.' });
      return false;
    }
    forgetUser();
    toast.success('You are signed out');
    return true;
  };

  const value = {
    user,
    loading,
    service,
    authError,
    // Signed in here before, and the session ran out or was ended from another device.
    sessionEnded: !loading && !user && marker?.active === false,
    // Whose drafts to show. After a session ends by itself they are kept, but not shown until that
    // person signs in again. While the server cannot be reached, they are still signed in.
    draftOwner: user?.user_id || (marker?.active && marker.user_id) || 'device',
    // Who was last signed in here, so that erasing this device reaches their unsaved changes too.
    lastOwner: marker?.user_id,
    login,
    logout,
    checkAuth,
    completeSignIn,
    forgetUser,
    isAuthenticated: !!user
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;
