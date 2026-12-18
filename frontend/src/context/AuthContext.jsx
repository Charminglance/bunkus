import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authAPI, studentAPI } from '../api';

const AuthContext = createContext(null);

const COLLEGE_KEY = 'superAdminCollegeId';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      return localStorage.getItem('token') ? JSON.parse(localStorage.getItem('user')) : null;
    } catch { return null; }
  });
  const [loading, setLoading] = useState(true);
  const [studentProfile, setStudentProfile] = useState(null);
  const [selectedCollegeId, setSelectedCollegeId] = useState(() => {
    try { return localStorage.getItem(COLLEGE_KEY) || ''; } catch { return ''; }
  });

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      authAPI.me()
        .then(res => setUser(res.data.user))
        .catch(() => { localStorage.removeItem('token'); localStorage.removeItem('user'); setUser(null); })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const refreshStudentProfile = useCallback(async () => {
    try {
      const res = await studentAPI.me();
      setStudentProfile(res.data.data);
      return res.data.data;
    } catch {
      setStudentProfile(null);
      return null;
    }
  }, []);

  // Load the student profile (and completion %) whenever a student is logged in.
  useEffect(() => {
    if (user?.user_type === 'student') refreshStudentProfile();
    else setStudentProfile(null);
  }, [user, refreshStudentProfile]);

  const login = useCallback(async (email, password) => {
    const res = await authAPI.login({ email, password });
    localStorage.setItem('token', res.data.token);
    localStorage.setItem('user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    if (res.data.user?.user_type !== 'super_admin') {
      setSelectedCollegeId('');
      localStorage.removeItem(COLLEGE_KEY);
    }
    return res.data.user;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem(COLLEGE_KEY);
    setUser(null);
    setStudentProfile(null);
    setSelectedCollegeId('');
  }, []);

  // Super admin picks one college for scoped pages. Empty means all colleges.
  const chooseCollege = useCallback((id) => {
    setSelectedCollegeId(id || '');
    if (id) localStorage.setItem(COLLEGE_KEY, id);
    else localStorage.removeItem(COLLEGE_KEY);
  }, []);

  const isRole = (...roles) => roles.includes(user?.user_type);

  const profileCompletion = studentProfile?.completion || null;

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, isRole, studentProfile, profileCompletion, refreshStudentProfile, selectedCollegeId, chooseCollege }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
