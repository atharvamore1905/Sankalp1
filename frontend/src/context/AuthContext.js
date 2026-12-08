import { createContext, useState, useContext, useEffect } from 'react';
import axios from 'axios';
import { API, configureApiInterceptors, ensureCsrfCookie, setInMemoryCsrfToken } from '../lib/api';

configureApiInterceptors();

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    ensureCsrfCookie();
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const res = await axios.get(`${API}/auth/me`, { withCredentials: true });
      setUser(res.data.user);
    } catch (error) {
      setUser(null);
    }
    setLoading(false);
  };

  const login = async (email, password) => {
    const res = await axios.post(`${API}/auth/login`, { email, password }, { withCredentials: true });
    if (res.data?.csrf_token) {
      setInMemoryCsrfToken(res.data.csrf_token);
    }
    setUser(res.data.user);
    return res.data;
  };

  const signup = async (name, email, phone_no, password, confirm_password) => {
    const res = await axios.post(
      `${API}/auth/signup`,
      { name, email, phone_no, password, confirm_password },
      { withCredentials: true }
    );
    if (res.data?.csrf_token) {
      setInMemoryCsrfToken(res.data.csrf_token);
    }
    setUser(res.data.user);
    return res.data;
  };

  const guestLogin = async () => {
    const res = await axios.post(`${API}/auth/guest`, {}, { withCredentials: true });
    if (res.data?.csrf_token) {
      setInMemoryCsrfToken(res.data.csrf_token);
    }
    setUser(res.data.user);
    return res.data;
  };

  const logout = async () => {
    try {
      await ensureCsrfCookie();
      await axios.post(`${API}/auth/logout`, {}, { withCredentials: true });
    } catch (e) {
      // Ignore logout errors if backend unreachable
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, guestLogin, logout, checkAuth }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
