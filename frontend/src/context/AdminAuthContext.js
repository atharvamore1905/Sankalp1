import { createContext, useState, useContext, useEffect } from 'react';
import axios from 'axios';
import { API, configureApiInterceptors, ensureCsrfCookie, setInMemoryCsrfToken } from '../lib/api';

configureApiInterceptors();

const AdminAuthContext = createContext();

export const AdminAuthProvider = ({ children }) => {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    ensureCsrfCookie();
    checkAdminAuth();
  }, []);

  const checkAdminAuth = async () => {
    try {
      const res = await axios.get(`${API}/admin/me`, {
        withCredentials: true
      });
      setAdmin(res.data.admin);
    } catch (error) {
      setAdmin(null);
    }
    setLoading(false);
  };

  const adminLogin = async (email, password) => {
    const res = await axios.post(`${API}/admin/login`, { email, password }, { withCredentials: true });
    if (res.data?.csrf_token) {
      setInMemoryCsrfToken(res.data.csrf_token);
    }
    setAdmin(res.data.admin);
    return res.data;
  };

  const adminLogout = async () => {
    try {
      await ensureCsrfCookie();
      await axios.post(`${API}/admin/logout`, {}, {
        withCredentials: true
      });
    } catch (err) {
      console.warn('Logout notification error:', err);
    }
    setAdmin(null);
  };

  return (
    <AdminAuthContext.Provider value={{ admin, loading, adminLogin, adminLogout, checkAdminAuth }}>
      {children}
    </AdminAuthContext.Provider>
  );
};

export const useAdminAuth = () => {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within AdminAuthProvider');
  }
  return context;
};
