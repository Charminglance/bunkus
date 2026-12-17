import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authAPI, studentAPI } from '../api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
  });
  const [loading, setLoading] = useState(true);
  const [studentProfile, setStudentProfile] = useState(null);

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
    return res.data.user;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setStudentProfile(null);
  }, []);

  const isRole = (...roles) => roles.includes(user?.user_type);

  const profileCompletion = studentProfile?.completion || null;

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, isRole, studentProfile, profileCompletion, refreshStudentProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
